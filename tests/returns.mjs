/*
 * Повернення й обмін на сервері: частина товарів, знижка, брак, обмін, гроші клієнту, повтор запиту, скасування, звіт, новий ID товару.
 *
 *   node --test tests/returns.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { d1, limiter, context, network, fresh } from "./worker-env.mjs";
import { SignJWT, exportJWK, generateKeyPair } from "jose";

const TEAM = "https://team.cloudflareaccess.com", keys = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(keys.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const jwt = await new SignJWT({ email: "owner@example.com" }).setProtectedHeader({ alg: "RS256", kid: "k1" }).setIssuer(TEAM).setAudience(["aud"]).setIssuedAt().setExpirationTime("1h").sign(keys.privateKey);
network.net = (url) => url.host === "team.cloudflareaccess.com" ? Response.json({ keys: [jwk] }) : null;

async function crm() {
	const DB = d1(), worker = (await fresh("worker.js")).default;
	const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: "aud", DB, API_LIMIT: limiter(1e9) };
	const raw = async (method, path, body) => {
		const ctx = context(), res = await worker.fetch(new Request("https://crm.test/api" + path, { method, headers: { "cf-access-jwt-assertion": jwt }, body: body && JSON.stringify(body) }), env, ctx);
		const text = await res.text();
		await ctx.settle();
		return { status: res.status, text };
	};
	const api = async (...a) => { const r = await raw(...a); return { status: r.status, body: JSON.parse(r.text) }; };
	const rows = async (sql) => (await DB.prepare(sql).all()).results;
	await api("GET", "/shell");
	return { DB, raw, api, rows, moves: async () => (await api("GET", "/products/moves")).body.reverse().map((m) => [m.what, m.qty, m.stock].join(" ")), made: async (path, body) => { const r = await api("POST", path, body); assert.equal(r.status, 201, JSON.stringify(r.body)); return r.body; } };
}


/* Виконане замовлення: 2 фари по 500 і дзеркало за 100 зі знижкою 110 → 990 грн, сплачено */
async function sold() {
	const s = await crm(), lamp = await s.made("/products", { name: "Фара", price_minor: 50000, cost_minor: 30000, stock: 10 }), mirror = await s.made("/products", { name: "Дзеркало", price_minor: 10000, cost_minor: 4000, stock: 5 });
	const deal = await s.made("/deals", { title: "Замовлення", amount: 990, stage: "won", items: [{ slug: lamp.slug, quantity: 2 }, { slug: mirror.slug }] });
	const [two, one] = await s.rows("SELECT * FROM deal_items ORDER BY id");
	await s.made("/deal_payments", { deal_id: deal.id, amount_minor: 99000 });
	const back = (body) => s.api("POST", "/deals/" + deal.id + "/return", { reason: "Не підійшов", refund_minor: 0, ...body });
	const now = async () => ({ amount: (await s.rows("SELECT amount FROM deals"))[0].amount, items: (await s.rows("SELECT name, quantity, taken FROM deal_items ORDER BY id")).map((i) => [i.name, i.quantity, i.taken].join(" ")), stock: (await s.rows("SELECT stock FROM products ORDER BY id")).map((p) => p.stock) });
	return { ...s, lamp, mirror, deal, two, one, back, now };
}

test("частина товару — назад на склад, сума менша, гроші клієнту записано, у журналі причина", async () => {
	const s = await sold();
	assert.deepEqual(await s.now(), { amount: 990, items: ["Фара 2 2", "Дзеркало 1 1"], stock: [8, 4] });
	const r = await s.back({ items: [{ id: s.two.id, n: 1, was: 2 }], refund_minor: 45000, money_back: true, method: "Картка" });
	assert.equal(r.status, 201, JSON.stringify(r.body));
	assert.deepEqual(await s.now(), { amount: 540, items: ["Фара 1 1", "Дзеркало 1 1"], stock: [9, 4] });
	assert.deepEqual(r.body.payments.map((p) => [p.amount_minor, p.method]), [[-45000, "Картка"]]);
	assert.deepEqual((await s.rows("SELECT name, qty, amount_minor, taken, restocked, reason FROM deal_returns")), [{ name: "Фара", qty: 1, amount_minor: 45000, taken: 1, restocked: 1, reason: "Не підійшов" }]);
	const last = (await s.api("GET", "/products/moves")).body[0];
	assert.deepEqual([last.what, last.qty, last.stock, last.note, last.actor], ["Повернення із замовлення №" + s.deal.id, 1, 9, "Не підійшов", "owner@example.com"]);
	assert.deepEqual((await s.rows("SELECT entity FROM audit_log ORDER BY id DESC LIMIT 2")).map((a) => a.entity).sort(), ["deal_payments", "deal_returns"]);
});

test("усе замовлення: позицій не лишається, копійки поділено без втрат; «Відмовлено» потім нічого не повертає вдруге", async () => {
	const s = await sold(), r = await s.back({ items: [{ id: s.two.id, n: 2, was: 2 }, { id: s.one.id, n: 1, was: 1 }], refund_minor: 98999 });
	assert.equal(r.status, 201);
	assert.deepEqual(await s.now(), { amount: 0.01, items: [], stock: [10, 5] });
	assert.equal(r.body.returns.reduce((n, x) => n + x.amount_minor, 0), 98999);
	assert.deepEqual(r.body.payments, [], "гроші ще не віддали — не записано");
	await s.api("PUT", "/deals/" + s.deal.id, { stage: "lost" });
	assert.deepEqual((await s.now()).stock, [10, 5]);
});

test("той самий запит удруге, зайва кількість, чужа позиція, «Новий» і «Відмовлено» — відмова без жодної зміни", async () => {
	const s = await sold(), body = { items: [{ id: s.two.id, n: 1, was: 2 }], refund_minor: 100 };
	assert.equal((await s.back(body)).status, 201);
	const was = await s.now();
	assert.equal((await s.back(body)).status, 409);
	for (const [b, status, why] of [[{ items: [] }, 400, /скільки штук/], [{ items: [{ id: s.two.id, n: 2, was: 1 }] }, 400, /не більше/], [{ items: [{ id: 999, n: 1, was: 1 }] }, 409, /тим часом/], [{ items: [{ id: s.two.id, n: 1, was: 1 }], reason: " " }, 400, /причину/],
		[{ items: [{ id: s.two.id, n: 1, was: 1 }], refund_minor: 98901 }, 400, /більша за суму/], [{ items: [{ id: s.two.id, n: 1, was: 1 }], refund_minor: -1 }, 400, /від 0/], [{ items: [{ id: s.two.id, n: 1, was: 1 }, { id: s.two.id, n: 1, was: 1 }] }, 400, /не більше/],
		[{ items: [{ id: s.two.id, n: 1, was: 1 }], swap: [{ slug: "немає", quantity: 1 }] }, 409, /немає у «Складі»/]]) {
		const r = await s.back(b);
		assert.equal(r.status, status, JSON.stringify(b) + JSON.stringify(r.body));
		assert.match(r.body.error, why);
	}
	for (const stage of ["lost", "new"]) {
		await s.api("PUT", "/deals/" + s.deal.id, { stage });
		assert.equal((await s.back({ items: [{ id: s.two.id, n: 1, was: 1 }] })).status, 409, stage);
	}
	await s.api("PUT", "/deals/" + s.deal.id, { stage: "won" });
	assert.deepEqual(await s.now(), was);
	assert.equal((await s.api("POST", "/deals/999/return", { items: [{ id: 1, n: 1, was: 1 }], reason: "x", refund_minor: 0 })).status, 404);
	assert.equal((await s.api("POST", "/deal_returns", { deal_id: s.deal.id })).status, 405);
});

test("два однакові запити водночас — повертається один раз", async () => {
	const s = await sold(), body = { items: [{ id: s.one.id, n: 1, was: 1 }], refund_minor: 9000 };
	const all = await Promise.all([s.back(body), s.back(body), s.back(body)]);
	assert.deepEqual(all.map((r) => r.status).sort(), [201, 409, 409]);
	assert.deepEqual(await s.now(), { amount: 900, items: ["Фара 2 2"], stock: [8, 5] });
	assert.equal((await s.rows("SELECT COUNT(*) AS n FROM deal_returns"))[0].n, 1);
});

test("обмін: нове списано, сума перерахована; товару не вистачає — не змінюється нічого", async () => {
	const s = await sold(), items = [{ id: s.one.id, n: 1, was: 1 }], was = await s.now(), moves = (await s.moves()).length;
	const no = await s.back({ items, refund_minor: 9000, swap: [{ slug: s.lamp.slug, quantity: 9 }] });
	assert.equal(no.status, 409);
	assert.match(no.body.error, /Недостатньо товару на складі: Фара — є 8, потрібно 9/);
	assert.deepEqual([await s.now(), (await s.moves()).length], [was, moves]);
	const r = await s.back({ items, refund_minor: 9000, swap: [{ slug: s.lamp.slug, quantity: 1, unit_price_minor: 45000 }], money_back: true });
	assert.equal(r.status, 201, JSON.stringify(r.body));
	assert.deepEqual(await s.now(), { amount: 1350, items: ["Фара 2 2", "Фара 1 1"], stock: [7, 5] });
	assert.deepEqual([r.body.items.length, r.body.payments], [1, []], "клієнт має доплатити, а не отримати гроші");
	assert.deepEqual((await s.rows("SELECT cost_minor FROM deal_items ORDER BY id DESC LIMIT 1")), [{ cost_minor: 30000 }]);
	// Останню штуку міняють на таку саму: повернута йде на склад раніше, ніж береться нова
	await s.api("PUT", "/products/" + s.lamp.id, { stock: 0 });
	assert.equal((await s.back({ items: [{ id: s.two.id, n: 1, was: 2 }], refund_minor: 0, swap: [{ slug: s.lamp.slug, quantity: 1, unit_price_minor: 0 }] })).status, 201);
	assert.equal((await s.now()).stock[0], 0);
});

test("брак на склад не йде, а його собівартість — збиток; звіт рахує причини", async () => {
	const s = await sold(), profit = async () => (await s.api("GET", "/reports")).body;
	assert.equal((await profit()).profit.total, 99000 - 64000);
	await s.back({ items: [{ id: s.two.id, n: 1, was: 2 }], refund_minor: 45000, restock: false, reason: "Брак" });
	await s.back({ items: [{ id: s.one.id, n: 1, was: 1 }], refund_minor: 9000 });
	assert.deepEqual(await s.now(), { amount: 450, items: ["Фара 1 1"], stock: [8, 5] });
	const r = await profit();
	assert.deepEqual([r.profit.revenue, r.profit.cost, r.profit.written, r.profit.total], [45000, 30000, 30000, -15000]);
	assert.deepEqual(r.returns, [{ reason: "Брак", qty: 1, sum_minor: 45000 }, { reason: "Не підійшов", qty: 1, sum_minor: 9000 }]);
	const csv = (await s.raw("GET", "/export?resource=deal_returns")).text;
	assert.match(csv, /Фара;1;1;450;Брак;не на склад/);
	assert.match(csv, /Дзеркало;2;1;90;Не підійшов;на склад/);
});

test("помилкове повернення прибирають: товар, сума й склад — як були, навіть коли позиції вже немає; удруге — нічого", async () => {
	const s = await sold(), was = await s.now();
	const ids = [];
	for (const [n, left, restock] of [[1, 2, true], [1, 1, false]]) ids.push((await s.back({ items: [{ id: s.two.id, n, was: left }], refund_minor: 30000, restock })).body.returns[0].id);
	assert.deepEqual(await s.now(), { amount: 390, items: ["Дзеркало 1 1"], stock: [9, 4] });
	for (const id of [ids[0], ids[0], ids[1]]) assert.equal((await s.api("DELETE", "/deal_returns/" + id)).status, 200);
	assert.deepEqual(await s.now(), was);
	assert.deepEqual(await s.rows("SELECT unit_price_minor, cost_minor FROM deal_items ORDER BY id LIMIT 1"), [{ unit_price_minor: 50000, cost_minor: 30000 }]);
	const again = (await s.back({ items: [{ id: s.one.id, n: 1, was: 1 }], refund_minor: 0 })).body.returns[0].id;
	await s.api("PUT", "/products/" + s.mirror.id, { stock: 0 });
	const no = await s.api("DELETE", "/deal_returns/" + again);
	assert.equal(no.status, 409);
	assert.match(no.body.error, /не вистачає/);
	assert.equal((await s.rows("SELECT COUNT(*) AS n FROM deal_returns"))[0].n, 1);
	await s.api("PUT", "/deals/" + s.deal.id, { stage: "lost" });
	assert.equal((await s.api("DELETE", "/deal_returns/" + again)).status, 409);
});

test("«Облік» вмикали чи вимикали між поверненням і його скасуванням: зі складу йде рівно те, що туди повернулося", async () => {
	for (const [during, after] of [[0, 1], [1, 0], [0, 0], [1, 1]]) for (const n of [1, 2]) { // n = 2 — повернули всю позицію
		const s = await sold(), track = (v) => s.api("PUT", "/products/" + s.lamp.id, { track: v }), was = await s.now(), why = `облік ${during} → ${after}, ${n} шт.`;
		await track(during);
		const { id } = (await s.back({ items: [{ id: s.two.id, n, was: 2 }], refund_minor: 1000 })).body.returns[0];
		assert.equal((await s.now()).stock[0], during ? 8 + n : 8, why);
		await track(after);
		assert.equal((await s.api("DELETE", "/deal_returns/" + id)).status, 200);
		await track(1);
		const now = await s.now();
		assert.deepEqual([now.amount, now.stock[0]], [was.amount, during && !after ? 8 + n : 8], why);
		await s.api("PUT", "/deals/" + s.deal.id, { stage: "lost" });
		assert.equal((await s.now()).stock[0], 10, why + ": після відмови на складі знову все");
	}
});

test("решту позиції перевели на інший товар: прибране повернення стає окремою позицією, а не штуками чужого товару", async () => {
	const s = await sold(), { id } = (await s.back({ items: [{ id: s.two.id, n: 1, was: 2 }] })).body.returns[0];
	await s.api("PUT", "/deal_items/" + s.two.id, { slug: s.mirror.slug, name: "Дзеркало" });
	assert.deepEqual((await s.now()).stock, [10, 3]);
	assert.equal((await s.api("DELETE", "/deal_returns/" + id)).status, 200);
	const now = await s.now();
	assert.deepEqual([now.items, now.stock], [["Дзеркало 1 1", "Дзеркало 1 1", "Фара 1 1"], [9, 3]]);
});

test("повернення, записане до v26 (без stocked), скасовується, як і раніше", async () => {
	const s = await sold(), was = await s.now(), { id } = (await s.back({ items: [{ id: s.two.id, n: 1, was: 2 }], refund_minor: 1000 })).body.returns[0];
	await s.DB.prepare("UPDATE deal_returns SET stocked = NULL").run();
	await s.api("DELETE", "/deal_returns/" + id);
	assert.deepEqual(await s.now(), was);
});

test("повернули все, а доплата лишилась: новий товар до неї додається, а не замінює її", async () => {
	const s = await sold(), all = [s.one, s.two].map((i) => ({ id: i.id, n: i.quantity, was: i.quantity }));
	const goods = s.one.quantity * s.one.unit_price_minor + s.two.quantity * s.two.unit_price_minor;
	await s.api("PUT", "/deals/" + s.deal.id, { amount: goods / 100 + 50 });
	assert.equal((await s.back({ items: all, refund_minor: goods })).body.deal.amount, 50);
	const item = (await s.api("POST", "/deal_items", { deal_id: s.deal.id, name: "Фара", quantity: 2, unit_price_minor: 10000 })).body;
	assert.equal((await s.now()).amount, 250);
	await s.api("PUT", "/deal_items/" + item.id, { quantity: 1 });
	assert.equal((await s.now()).amount, 150);
	await s.api("DELETE", "/deal_items/" + item.id);
	assert.equal((await s.now()).amount, 50, "додали не той товар і прибрали — доплата лишається");
});

test("товар без обліку залишку не міняє; новий ID товару й пізніша собівартість доходять і до повернень; разом із замовленням вони зникають", async () => {
	const s = await crm(), p = await s.made("/products", { name: "Кріплення", price_minor: 1000, track: 0 }), d = await s.made("/deals", { title: "К", stage: "contacted", items: [{ slug: p.slug, quantity: 2 }] });
	const [i] = await s.rows("SELECT * FROM deal_items");
	assert.equal((await s.api("POST", `/deals/${d.id}/return`, { items: [{ id: i.id, n: 2, was: 2 }], refund_minor: 2000, reason: "Передумали" })).status, 201);
	await s.api("PUT", "/products/" + p.id, { slug: "kr", cost_minor: 700 });
	await s.api("PUT", "/products/" + p.id, { cost_minor: 800 });
	assert.deepEqual(await s.rows("SELECT slug, cost_minor, taken FROM deal_returns"), [{ slug: "kr", cost_minor: 700, taken: 0 }]);
	assert.deepEqual(await s.rows("SELECT stock FROM products"), [{ stock: 0 }]);
	await s.api("DELETE", "/deals/" + d.id);
	assert.equal((await s.rows("SELECT COUNT(*) AS n FROM deal_returns"))[0].n, 0);
});

test("інша вкладка дізнається про повернення без перечитування всього, і залишок поверненого теж приходить", async () => {
	const s = await sold(), at = (await s.api("GET", "/poll")).body.last_change_id;
	await s.back({ items: [{ id: s.one.id, n: 1, was: 1 }], refund_minor: 9000 });
	const { changes } = (await s.api("GET", `/poll?since=${at}&deal=${s.deal.id}&note=0`)).body;
	assert.equal(changes.full, undefined);
	assert.deepEqual([changes.rows.deal_returns.length, changes.rows.deals[0].amount, changes.rows.deal_items.length, changes.rows.products.find((p) => p.id === s.mirror.id).stock], [1, 900, 1, 5]);
});

test("база v25: у таблицю повернень додається stocked, записане лишається", async () => {
	const s = await sold(), { default: SQL } = await import("../schema.sql");
	await s.back({ items: [{ id: s.one.id, n: 1, was: 1 }], refund_minor: 9000 });
	for (const sql of ["ALTER TABLE deal_returns DROP COLUMN stocked", "UPDATE settings SET value = '25' WHERE key = 'schema_version'"]) await s.DB.prepare(sql).run();
	const copies = [await fresh("schema.js"), await fresh("schema.js")];
	await Promise.all(copies.map((c) => c.ensureSchema({ DB: s.DB }, SQL)));
	assert.deepEqual(copies.map((c) => c.schemaError()), ["", ""]);
	assert.deepEqual(await s.rows("SELECT name, taken, stocked FROM deal_returns"), [{ name: "Дзеркало", taken: 1, stocked: null }]);
});

test("база v23: таблиця повернень додається, тригер собівартості — новий", async () => {
	const s = await crm(), { default: SQL } = await import("../schema.sql");
	for (const sql of ["DROP TRIGGER trg_cost_filled", "DROP TABLE deal_returns", "CREATE TRIGGER trg_cost_known AFTER UPDATE OF cost_minor ON products BEGIN UPDATE deal_items SET cost_minor = 1; END", "UPDATE settings SET value = '23' WHERE key = 'schema_version'"]) await s.DB.prepare(sql).run();
	const copies = [await fresh("schema.js"), await fresh("schema.js")];
	await Promise.all(copies.map((c) => c.ensureSchema({ DB: s.DB }, SQL)));
	assert.deepEqual(copies.map((c) => c.schemaError()), ["", ""]);
	assert.deepEqual(await s.rows("SELECT name FROM sqlite_master WHERE name LIKE 'trg_cost%' OR name = 'deal_returns' ORDER BY name"), [{ name: "deal_returns" }, { name: "trg_cost_filled" }]);
});

test("суму замовлення змінили деінде: повернення від старої суми не записується", async () => {
	const s = await sold(), was = await s.now(), items = [{ id: s.two.id, n: 1, was: 2 }];
	await s.api("PUT", "/deals/" + s.deal.id, { amount: 500 });
	const no = await s.back({ items, refund_minor: 45000, amount_was: 99000 });
	assert.equal(no.status, 409);
	assert.equal(no.body.amount, 500);
	assert.match(no.body.error, /зараз 500/);
	assert.deepEqual(await s.now(), { ...was, amount: 500 }, "нічого не змінилося");
	assert.equal((await s.back({ items, refund_minor: 22500, amount_was: 50000 })).status, 201);
	assert.equal((await s.now()).amount, 275);
});
