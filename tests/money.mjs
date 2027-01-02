/*
 * Гроші й склад на сервері: оплати замовлень, журнал складу (кожна зміна залишку — з причиною), собівартість у продажах, витрати й прибуток,
 * оновлення бази v22 → v23.
 *
 *   node --test tests/money.mjs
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

test("оплати: частинами, повернення, помилки, видалення разом із замовленням", async () => {
	const s = await crm(), d = await s.made("/deals", { title: "Фара", amount: 900 });
	const p = await s.made("/deal_payments", { deal_id: d.id, amount_minor: 20000, paid_at: "2026-12-20", method: " Картка " });
	assert.deepEqual([p.amount_minor, p.paid_at, p.method], [20000, "2026-12-20", "Картка"]);
	assert.match((await s.made("/deal_payments", { deal_id: d.id, amount_minor: 5000 })).paid_at, /^\d{4}-\d\d-\d\d$/, "без дати — сьогодні");
	for (const [body, why] of [[{ deal_id: d.id, amount_minor: 0 }, /суму/], [{ deal_id: d.id }, /суму/], [{ deal_id: d.id, amount_minor: "abc" }, /Сума|суму/], [{ amount_minor: 100 }, /замовлення/], [{ deal_id: 999, amount_minor: 100 }, /вже немає/],
		[{ deal_id: d.id, amount_minor: 100, paid_at: "20.12.2026" }, /Дата/], [{ deal_id: d.id, amount_minor: 100, paid_at: "2099-01-01" }, /не пізніше/], [{ deal_id: d.id, amount_minor: -25001 }, /не більше, ніж оплачено: 250/]]) {
		const r = await s.api("POST", "/deal_payments", body);
		assert.equal(r.status, 400, JSON.stringify(body));
		assert.match(r.body.error, why);
	}
	await s.made("/deal_payments", { deal_id: d.id, amount_minor: -25000 });
	assert.equal((await s.api("PUT", "/deal_payments/" + p.id, { amount_minor: 1 })).status, 405);
	assert.equal((await s.rows("SELECT SUM(amount_minor) AS n FROM deal_payments"))[0].n, 0);
	await s.api("DELETE", "/deals/" + d.id);
	assert.equal((await s.rows("SELECT COUNT(*) AS n FROM deal_payments"))[0].n, 0);
});

test("оплати: записана деінде — перепитати (409), а оплату без її повернення не прибрати", async () => {
	const s = await crm(), d = await s.made("/deals", { title: "Фара", amount: 900 }), add = (body) => s.api("POST", "/deal_payments", { deal_id: d.id, amount_minor: 90000, ...body });
	const sums = async () => (await s.rows("SELECT amount_minor FROM deal_payments ORDER BY id")).map((p) => p.amount_minor);
	const both = await Promise.all([add({ paid_was: 0 }), add({ paid_was: 0 })]);
	assert.deepEqual(both.map((r) => r.status).sort(), [201, 409], "двоє водночас — одна оплата");
	assert.equal(both.find((r) => r.status === 409).body.paid, 90000);
	assert.equal((await add({ paid_was: "0" })).status, 400);
	assert.deepEqual(await sums(), [90000]);
	const back = (await add({ amount_minor: -90000, paid_was: 90000 })).body, first = both.find((r) => r.status === 201).body;
	const no = await s.api("DELETE", "/deal_payments/" + first.id);
	assert.equal(no.status, 409);
	assert.match(no.body.error, /приберіть повернення/);
	assert.deepEqual(await sums(), [90000, -90000]);
	for (const id of [back.id, first.id, first.id]) assert.equal((await s.api("DELETE", "/deal_payments/" + id)).status, 200);
	assert.deepEqual(await sums(), []);
	assert.equal((await s.rows("SELECT COUNT(*) AS n FROM audit_log WHERE entity = 'deal_payments' AND action = 'delete'"))[0].n, 2, "невдале й повторне — не в журналі");
});

test("опитування віддає оплати зміненого замовлення, а витрата списків не перечитує", async () => {
	const s = await crm(), d = await s.made("/deals", { title: "Фара", amount: 900 });
	const at = (await s.api("GET", "/poll")).body.last_change_id, poll = async (since) => (await s.api("GET", `/poll?since=${since}&deal=${d.id}&note=0`)).body;
	await s.made("/deal_payments", { deal_id: d.id, amount_minor: 20000 });
	const one = await poll(at);
	assert.equal(one.changes.full, undefined);
	assert.deepEqual(one.changes.rows.deal_payments.map((p) => p.amount_minor), [20000]);
	await s.made("/expenses", { category: "Реклама", amount_minor: 100 });
	const two = (await poll(one.last_change_id)).changes;
	assert.ok(!two.full && !two.lists.length && !Object.keys(two.rows).length, JSON.stringify(two));
});

test("журнал складу: кожен шлях зміни залишку має рядок, причину й того, хто змінив", async () => {
	const s = await crm(), p = await s.made("/products", { name: "Фара", price_minor: 50000, stock: 10 });
	const d = await s.made("/deals", { title: "Фара", amount: 0 }), item = await s.made("/deal_items", { deal_id: d.id, slug: p.slug, quantity: 2 });
	assert.deepEqual(await s.moves(), ["Початковий залишок 10 10"], "нове замовлення склад не чіпає");
	const put = (path, body) => s.api("PUT", path, body).then((r) => assert.equal(r.status, 200, JSON.stringify(r.body)));
	await put("/deals/" + d.id, { stage: "contacted" });
	await put("/deal_items/" + item.id, { quantity: 5 });
	await put("/deals/" + d.id, { stage: "proposal" });
	await put("/products/" + p.id, { stock: 7, stock_was: 5 });
	await put("/products/" + p.id, { name: "Фара ліва", price_minor: 51000 });
	await s.api("POST", "/catalog", { products: [{ slug: p.slug, name: "Фара ліва", price_minor: 51000, stock: 8, expected_stock: 7 }] });
	await put("/deals/" + d.id, { stage: "lost" });
	const two = await s.made("/deals", { title: "Ще", stage: "contacted", items: [{ slug: p.slug, quantity: 3 }] });
	const more = await s.made("/deal_items", { deal_id: two.id, slug: p.slug, quantity: 1 });
	await s.api("DELETE", "/deal_items/" + more.id);
	await s.api("DELETE", "/deals/" + two.id);
	const no = " №" + d.id, no2 = " №" + two.id;
	assert.deepEqual((await s.moves()).slice(1), ["Замовлення" + no + " -2 8", "Замовлення" + no + " -3 5", "Змінено вручну 2 7", "З адмінки сайту 1 8", "Повернення із замовлення" + no + " 5 13",
		"Замовлення" + no2 + " -3 10", "Замовлення" + no2 + " -1 9", "Повернення із замовлення" + no2 + " 1 10", "Повернення із замовлення" + no2 + " 3 13"]);
	assert.deepEqual(await s.rows("SELECT DISTINCT actor FROM stock_moves"), [{ actor: "owner@example.com" }]);
	assert.deepEqual(await s.rows("SELECT * FROM stock_context"), [], "причина живе лише в межах пакета");
	assert.equal((await s.rows("SELECT SUM(qty) AS n FROM stock_moves"))[0].n, (await s.rows("SELECT stock AS n FROM products"))[0].n, "сума рухів — це залишок");
});

test("відхилене списання нічого не пише, видалений статус повертає товар із записом", async () => {
	const s = await crm(), p = await s.made("/products", { name: "Фара", stock: 1 }), d = await s.made("/deals", { title: "Фара", stage: "contacted", items: [{ slug: p.slug }] });
	assert.equal((await s.api("POST", "/deal_items", { deal_id: d.id, slug: p.slug, quantity: 1 })).status, 409);
	assert.equal((await s.moves()).length, 2);
	assert.deepEqual(await s.rows("SELECT * FROM stock_context"), []);
	assert.equal((await s.api("DELETE", "/stages/contacted")).status, 200);
	assert.equal((await s.moves())[2], "Повернення із замовлень 1 1");
});

test("прихід, брак, інвентаризація: залишок, середня собівартість, відмови", async () => {
	const s = await crm(), p = await s.made("/products", { name: "Фара", stock: 0 }), move = (body) => s.api("POST", "/products/" + p.id + "/move", body), now = async () => (await s.rows("SELECT stock, cost_minor FROM products"))[0];
	assert.equal(p.cost_minor, null);
	assert.equal((await move({ kind: "in", qty: 10, cost_minor: 10000, note: "Накладна 5" })).status, 200);
	await move({ kind: "in", qty: 10, cost_minor: 20000 });
	assert.deepEqual(await now(), { stock: 20, cost_minor: 15000 });
	await move({ kind: "in", qty: 5 });
	assert.deepEqual(await now(), { stock: 25, cost_minor: 15000 }, "без ціни собівартість та сама");
	await move({ kind: "defect", qty: 2 });
	await move({ kind: "count", qty: 20, stock_was: 23 });
	assert.deepEqual(await now(), { stock: 20, cost_minor: 15000 });
	assert.deepEqual(await s.moves(), ["Прихід 10 10", "Прихід 10 20", "Прихід 5 25", "Брак -2 23", "Інвентаризація -3 20"]);
	assert.deepEqual((await s.rows("SELECT note, cost_minor FROM stock_moves ORDER BY id LIMIT 2")), [{ note: "Накладна 5", cost_minor: 10000 }, { note: null, cost_minor: 20000 }]);
	for (const [body, status] of [[{ kind: "out", qty: 21 }, 409], [{ kind: "count", qty: 5, stock_was: 23 }, 409], [{ kind: "in", qty: 0 }, 400], [{ kind: "in", qty: 1.5 }, 400], [{ kind: "in" }, 400], [{ kind: "x", qty: 1 }, 400], [{ kind: "in", qty: 1, cost_minor: -5 }, 400], [{ kind: "count", qty: "" }, 400]])
		assert.equal((await move(body)).status, status, JSON.stringify(body));
	assert.equal((await now()).stock, 20);
	assert.equal((await s.api("POST", "/products/999/move", { kind: "in", qty: 1 })).status, 404);
});

test("собівартість: у продажу — та, що була; вписана пізніше — заповнює порожні; новий ID товару її не міняє", async () => {
	const s = await crm(), p = await s.made("/products", { name: "Фара", price_minor: 50000, stock: 9 }), sell = () => s.made("/deals", { title: "Ф", items: [{ slug: p.slug }] }), costs = async () => (await s.rows("SELECT cost_minor AS c FROM deal_items ORDER BY id")).map((r) => r.c);
	await sell();
	assert.deepEqual(await costs(), [null]);
	await s.api("PUT", "/products/" + p.id, { cost_minor: 30000 });
	await sell();
	await s.api("PUT", "/products/" + p.id, { cost_minor: 40000 });
	await sell();
	assert.deepEqual(await costs(), [30000, 30000, 40000]);
	await s.api("PUT", "/products/" + p.id, { slug: "far-1" });
	assert.deepEqual(await costs(), [30000, 30000, 40000]);
	assert.equal((await s.api("PUT", "/products/" + p.id, { cost_minor: null })).body.cost_minor, null);
	assert.equal((await s.api("PUT", "/products/" + p.id, { cost_minor: -1 })).status, 400);
	assert.ok(!JSON.stringify((await s.api("GET", "/catalog")).body).includes("cost"), "адмінка й сайт собівартості не бачать");
});

test("звіт: отримано, борги, прибуток", async () => {
	const s = await crm(), p = await s.made("/products", { name: "Фара", price_minor: 50000, stock: 20, cost_minor: 30000 }), x = await s.made("/products", { name: "Без собівартості", price_minor: 10000, stock: 5 });
	const won = await s.made("/deals", { title: "A", amount: 1050, stage: "won", items: [{ slug: p.slug, quantity: 2 }, { slug: x.slug }] }); // знижка 50
	await s.made("/deals", { title: "B", amount: 500, items: [{ slug: p.slug }] });
	await s.made("/deals", { title: "C", amount: 70, stage: "won" });
	await s.made("/deals", { title: "D", amount: 999, stage: "lost" });
	await s.made("/deal_payments", { deal_id: won.id, amount_minor: 100000 });
	await s.api("POST", "/products/" + p.id + "/move", { kind: "defect", qty: 1 });
	await s.made("/expenses", { category: "Реклама", amount_minor: 12000, note: "Instagram" });
	await s.made("/expenses", { category: "Пакування", amount_minor: 3000, spent_at: "2020-01-01" });
	assert.equal((await s.api("POST", "/expenses", { category: " ", amount_minor: 5 })).status, 400);
	assert.equal((await s.api("POST", "/expenses", { category: "Реклама", amount_minor: -5 })).status, 400);
	const r = (await s.api("GET", "/reports")).body;
	assert.deepEqual(r.paid, { sum_minor: 100000, cnt: 1 });
	assert.deepEqual(r.debt, { cnt: 3, sum_minor: 5000 + 50000 + 7000 });
	assert.deepEqual(r.profit, { revenue: 112000, cost: 60000, written: 30000, expenses: 12000, total: 10000, unknown: 1, bare: 1 });
	assert.deepEqual([r.expenses.by_category, r.expenses.count, r.expenses.rows.length], [[{ category: "Реклама", sum_minor: 12000, cnt: 1 }], 1, 1]);
	for (const [q, has] of [["deal_payments", /;1000;/], ["expenses", /Реклама;120;Instagram/], ["stock_moves", /Брак;-1;17;300/], ["deals", /1000/], ["products", /Собівартість/], ["deal_items", /300/]]) {
		const csv = await s.raw("GET", "/export?resource=" + q);
		assert.equal(csv.status, 200, q);
		assert.match(csv.text, has, q);
	}
	assert.ok(!(await s.raw("GET", "/export?resource=expenses")).text.includes("Пакування"));
	assert.ok((await s.raw("GET", "/export?resource=expenses&all=1")).text.includes("Пакування"));
});

test("база v22: журнал починається з нинішнього залишку, давно виконані замовлення — не борг; повтор нічого не додає", async () => {
	const s = await crm(), { default: SQL } = await import("../schema.sql");
	for (const sql of ["DROP TRIGGER trg_stock_move", "DROP TRIGGER trg_stock_start", "DROP TRIGGER trg_item_cost", "DROP TRIGGER trg_cost_filled", "DROP TABLE stock_moves", "DROP TABLE stock_context", "DROP TABLE deal_payments", "DROP TABLE expenses",
		"ALTER TABLE products DROP COLUMN cost_minor", "ALTER TABLE deal_items DROP COLUMN cost_minor", "DELETE FROM settings WHERE key = 'payments_since'", "UPDATE settings SET value = '22' WHERE key = 'schema_version'",
		"INSERT INTO products (slug, name, stock) VALUES ('1', 'Фара', 4), ('2', 'Капот', 0)", "INSERT INTO deals (title, amount, stage, created_at) VALUES ('Старе', 100, 'won', datetime('now', '-1 day')), ('У роботі', 200, 'new', datetime('now', '-1 day'))"]) await s.DB.prepare(sql).run();
	const copies = [await fresh("schema.js"), await fresh("schema.js")];
	await Promise.all(copies.map((c) => c.ensureSchema({ DB: s.DB }, SQL)));
	assert.deepEqual(copies.map((c) => c.schemaError()), ["", ""]);
	assert.deepEqual(await s.moves(), ["Початковий залишок 4 4"]);
	assert.deepEqual((await s.api("GET", "/reports")).body.debt, { cnt: 1, sum_minor: 20000 });
	assert.equal((await s.api("PUT", "/settings", { payments_since: "2000" })).status, 200);
	assert.notEqual((await s.rows("SELECT value FROM settings WHERE key = 'payments_since'"))[0].value, "2000");
});
