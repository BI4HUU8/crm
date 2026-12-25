/*
 * API для інтерфейсу CRM: видалення статусу разом із замовленнями, посилка, внесена вже отриманою, вебхук Telegram,
 * список розмов, замовлення й контакти, створені в CRM, CSP сторінок адмінки.
 *
 *   node --test tests/api.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { d1, limiter, context, network } from "./worker-env.mjs";
import { SignJWT, exportJWK, generateKeyPair } from "jose";

const crm = (await import("../worker.js")).default;
const TEAM = "https://team.cloudflareaccess.com", HOST = "https://crm.test";
const keys = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(keys.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const jwt = await new SignJWT({ email: "owner@example.com" }).setProtectedHeader({ alg: "RS256", kid: "k1" })
	.setIssuer(TEAM).setAudience(["aud"]).setIssuedAt().setExpirationTime("1h").sign(keys.privateKey);

/* Сторінка адмінки — справжня; ASSETS відповідає 304, якщо браузер уже має її */
const page = readFileSync(new URL("../admin/index.html", import.meta.url), "utf8");
const assets = { fetch: async (r) => {
	const path = new URL(r.url).pathname;
	if (path === "/") return r.headers.get("if-none-match") ? new Response(null, { status: 304 }) : new Response(page, { headers: { "content-type": "text/html" } });
	return path === "/base.json" ? new Response("{}", { headers: { "content-type": "application/json" } }) : new Response("", { status: 404 });
} };
const DB = d1(), env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: "aud", PUBLIC_ORIGIN: "https://pub.test", NOVA_POSHTA: "on", DB, ASSETS: assets, API_LIMIT: limiter(1e9) };
const sent = []; // тексти в Telegram
let ttn = {}; // номер → код статусу Нової Пошти
network.net = async (url, init) => {
	if (url.host === "team.cloudflareaccess.com") return Response.json({ keys: [jwk] });
	const body = JSON.parse(init.body);
	if (url.host === "api.novaposhta.ua") return Response.json({ success: true, data: body.methodProperties.Documents.map((d) => ({ Number: d.DocumentNumber, Status: "Статус", StatusCode: ttn[d.DocumentNumber] || "3" })) });
	if (url.host === "api.telegram.org") { sent.push(body.text); return Response.json({ ok: true, result: { message_id: 1 } }); }
};
async function call(method, path, body, headers = {}) {
	const ctx = context();
	const res = await crm.fetch(new Request(HOST + path, { method, headers: { "cf-access-jwt-assertion": jwt, "cf-connecting-ip": "192.0.2.1", ...headers }, body: body && JSON.stringify(body) }), env, ctx);
	await ctx.settle();
	const text = await res.text();
	return { status: res.status, headers: res.headers, text, body: /^[[{]/.test(text) ? JSON.parse(text) : null };
}
const rows = async (sql) => (await DB.prepare(sql).all()).results;
const run = (sql, ...args) => DB.prepare(sql).bind(...args).run();
const set = (values) => call("PUT", "/api/settings", values);
const stageOf = async (id) => (await rows("SELECT stage FROM deals WHERE id = " + id))[0].stage;
assert.equal((await call("GET", "/api/shell")).status, 200); // база готова

/* ---------- статуси ---------- */
test("видалення статусу переводить усі його замовлення, а не лише завантажені, і повертає товар на склад", async () => {
	await run("INSERT INTO products (slug, name, price_minor, stock, track) VALUES ('1', 'Фара', 100, 10, 1), ('2', 'Капот', 100, 7, 0)");
	await run("INSERT INTO deals (title, amount, stage, stock_applied) SELECT 'Замовлення', 1, 'qualified', 1 FROM (WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1500) SELECT i FROM n)");
	await run("INSERT INTO deals (id, title, amount, stage, stock_applied) VALUES (5000, 'Інше', 1, 'won', 1)");
	await run("INSERT INTO deal_items (deal_id, slug, name, quantity, unit_price_minor) VALUES (1, '1', 'Фара', 2, 100), (1500, '1', 'Фара', 3, 100), (2, '2', 'Капот', 4, 100), (5000, '1', 'Фара', 1, 100)");

	const { body } = await call("GET", "/api/stages/qualified");
	assert.deepEqual(body, { orders: 1500, to: { key: "new", label: "Новий" }, restock: true });
	const del = await call("DELETE", "/api/stages/qualified");
	assert.deepEqual([del.status, del.body.moved, del.body.stages.map((s) => s.key)], [200, 1500, ["new", "contacted", "proposal", "won", "lost"]]);
	assert.deepEqual(await rows("SELECT stage, stock_applied, COUNT(*) AS n FROM deals GROUP BY 1, 2 ORDER BY 1"), [{ stage: "new", stock_applied: 0, n: 1500 }, { stage: "won", stock_applied: 1, n: 1 }]);
	assert.deepEqual(await rows("SELECT slug, stock FROM products ORDER BY slug"), [{ slug: "1", stock: 15 }, { slug: "2", stock: 7 }], "без обліку залишок не чіпаємо");
	assert.deepEqual(JSON.parse((await rows("SELECT value FROM settings WHERE key = 'stages'"))[0].value).length, 5);
	const log = await rows("SELECT entity, COUNT(*) AS n, MAX(changes) AS changes FROM audit_log WHERE action = 'update' GROUP BY entity ORDER BY entity");
	assert.deepEqual(log, [{ entity: "deals", n: 1500, changes: '{"stage":["Пакування","new"]}' }, { entity: "settings", n: 1, changes: '{"stages":["Пакування","Новий"],"moved":[null,1500]}' }]);
});

test("обовʼязковий статус не видаляється, невідомий — 404, порожній зникає без змін у замовленнях", async () => {
	for (const key of ["new", "won", "lost"]) assert.equal((await call("DELETE", "/api/stages/" + key)).status, 400, key);
	assert.equal((await call("DELETE", "/api/stages/qualified")).status, 404);
	assert.deepEqual([(await call("DELETE", "/api/stages/contacted")).body.moved, (await rows("SELECT COUNT(*) AS n FROM deals WHERE stage = 'new'"))[0].n], [0, 1500]);
});

/* ---------- посилки ---------- */
test("ТТН, внесена вже отриманою, одразу міняє статус замовлення", async () => {
	await set({ np_token: "np", stages: JSON.stringify([["new", "Новий"], ["qualified", "Пакування"], ["proposal", "Відправлені"], ["won", "Виконані"], ["lost", "Відмовлено"]].map(([key, label]) => ({ key, label }))) });
	for (const [id, code, stage] of [[10, "9", "won"], [11, "102", "lost"], [12, "5", "proposal"], [13, "1", "new"]]) {
		const number = "2045000000000" + id;
		ttn[number] = code;
		const { status, body } = await call("POST", "/api/shipments", { deal_id: id, number });
		assert.deepEqual([status, body.shipment.status_code, await stageOf(id)], [201, code, stage], code);
	}
	const log = await rows("SELECT changes FROM audit_log WHERE entity = 'deals' AND entity_id = '10' ORDER BY id DESC LIMIT 1");
	assert.deepEqual(JSON.parse(log[0].changes), { stage: ["new", "won"], number: [null, "204500000000010"] });
});

test("та сама ТТН удруге не перебиває статус, зміненого руками; інше замовлення — рухає", async () => {
	await call("PUT", "/api/deals/12", { stage: "new" });
	await call("POST", "/api/shipments", { deal_id: 12, number: "204500000000012", city: "Київ" });
	assert.equal(await stageOf(12), "new");
	await call("POST", "/api/shipments", { deal_id: 14, number: "204500000000012" });
	assert.equal(await stageOf(14), "proposal");
});

test("автостатус вимкнено або посилка без замовлення — статуси не чіпаємо", async () => {
	await set({ np_auto_stage: "0" });
	ttn["20450000000015"] = "9";
	await call("POST", "/api/shipments", { deal_id: 15, number: "20450000000015" });
	assert.equal(await stageOf(15), "new");
	await set({ np_auto_stage: "1" });
	ttn["20450000000016"] = "9";
	assert.equal((await call("POST", "/api/shipments", { number: "20450000000016" })).status, 201);
});

test("поштомати шукаємо окремо: серед перших 50 точок міста їх може не бути", async () => {
	const was = network.net, asked = [];
	network.net = async (url, init) => url.host !== "api.novaposhta.ua" ? was(url, init) : (asked.push(JSON.parse(init.body).methodProperties), Response.json({ success: true, data: [] }));
	try {
		for (const q of ["city=c1&q=5&kind=postomat", "city=c1&q=5", "ref=r1"]) assert.deepEqual((await call("GET", "/api/np/warehouses?" + q)).body, { warehouses: [] });
	} finally { network.net = was; }
	const base = { CityRef: "c1", FindByString: "5", Limit: 50, Page: 1 };
	assert.deepEqual(asked, [{ ...base, TypeOfWarehouseRef: "f9316480-5f2d-425d-bc2c-ac7cd29decf0" }, base, { Ref: "r1" }]);
});

/* ---------- Telegram і розмови ---------- */
test("повідомлення від будь-кого з отримувачів сповіщень — не розмова клієнта", async () => {
	await run("INSERT INTO settings (key, value) VALUES ('tgc_token', '1:a'), ('tgc_secret', 'sss'), ('tg_chat_id', '5, 77;-100') ON CONFLICT(key) DO UPDATE SET value = excluded.value");
	const from = (id) => call("POST", "/webhook/telegram", { message: { message_id: id, chat: { id, type: "private" }, from: { id, first_name: "Хтось" }, text: "Привіт" } }, { "x-telegram-bot-api-secret-token": "sss" });
	for (const id of [5, 77, 7]) assert.equal((await from(id)).status, 200);
	assert.deepEqual(await rows("SELECT external_id FROM conversations"), [{ external_id: "7" }]);
});

test("розмов — скільки попросили; старішу за показані видно із замовлення", async () => {
	await run("INSERT INTO conversations (channel, external_id, name, contact_id, last_at) SELECT 'telegram', 'c' || i, 'Клієнт', NULL, '2020-01-01' FROM (WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 400) SELECT i FROM n)");
	const size = async (q) => (await call("GET", "/api/conversations" + q)).body.length;
	assert.deepEqual([await size(""), await size("?limit=350"), await size("?limit=600"), await size("?limit=-1")], [300, 350, 401, 1]);
	const [old] = await rows("SELECT id FROM conversations ORDER BY last_at, id LIMIT 1");
	assert.ok(!(await call("GET", "/api/conversations")).body.some((c) => c.id === old.id));
	assert.deepEqual((await call("GET", "/api/conversations?contact=0&id=" + old.id)).body.map((c) => c.id), [old.id]);
});

test("замовлення одного статусу: нові видно, навіть коли після них сотні інших; решта списків параметра не помічає", async () => {
	await run("DELETE FROM deals");
	await run("INSERT INTO deals (id, title, amount, stage) VALUES (1, 'Давнє нове', 1, 'new'), (2, 'Ще нове', 1, 'new')");
	await run("INSERT INTO deals (title, amount, stage) SELECT 'Виконане', 1, 'won' FROM (WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 600) SELECT i FROM n)");
	const list = async (q) => (await call("GET", "/api/" + q)).body;
	assert.deepEqual((await list("deals?stage=new&limit=5")).map((d) => d.id), [2, 1]);
	assert.deepEqual((await list("deals?stage=new&limit=1&offset=1")).map((d) => d.id), [1]);
	assert.deepEqual([(await list("deals?stage=won&limit=1000")).length, (await list("deals?limit=1000")).length, (await list("deals?stage=" + encodeURIComponent("' OR 1=1 --"))).length], [600, 602, 0]);
	assert.deepEqual((await call("GET", "/api/products?stage=new")).status, 200);
});

/* ---------- замовлення, створене в CRM ---------- */
const orders = () => sent.filter((t) => t.includes("Нове замовлення"));
async function shop() {
	for (const t of ["deal_items", "deals", "products", "contacts", "activities"]) await run("DELETE FROM " + t);
	await run("INSERT INTO products (slug, name, price_minor, stock, track) VALUES ('1', 'Фара', 15050, 5, 1), ('01', 'Стара фара', 100, 5, 1)");
	await set({ tg_token: "1:a", tg_chat_id: "5" });
	sent.length = 0;
}

test("нове замовлення з товарами: запис одним разом, сума з товарів, у Telegram — товари й сума", async () => {
	await shop();
	const { status, body } = await call("POST", "/api/deals", { title: "Фара для Ніссана", amount: "", stage: "new", items: [{ slug: "1", quantity: 2 }, { slug: "01", name: "Стара фара", quantity: 1, unit_price_minor: 5000 }] });
	assert.deepEqual([status, body.amount], [201, 351]);
	assert.deepEqual(await rows("SELECT deal_id, slug, name, quantity, unit_price_minor FROM deal_items ORDER BY id"), [
		{ deal_id: body.id, slug: "1", name: "Фара", quantity: 2, unit_price_minor: 15050 }, { deal_id: body.id, slug: "01", name: "Стара фара", quantity: 1, unit_price_minor: 5000 }]);
	assert.equal(orders().length, 1);
	for (const part of ["Фара × 2 — 301 ₴", "Стара фара × 1 — 50 ₴", "351 ₴"]) assert.ok(orders()[0].includes(part), part);
	assert.deepEqual(await rows("SELECT slug, stock FROM products ORDER BY id"), [{ slug: "1", stock: 5 }, { slug: "01", stock: 5 }], "«Новий» склад не чіпає");
	assert.deepEqual((await rows("SELECT entity FROM audit_log ORDER BY id DESC LIMIT 3")).map((r) => r.entity).sort(), ["deal_items", "deal_items", "deals"]);
	const own = await call("POST", "/api/deals", { title: "Зі знижкою", amount: "300", currency: "USD", items: [{ slug: "1", quantity: 2 }] });
	assert.equal(own.body.currency, "UAH", "угоди — завжди в гривнях");
	assert.equal(own.body.amount, 300, "вписана руками сума лишається");
});

test("порожнє замовлення: сповіщення чекає на перший товар або суму і йде один раз", async () => {
	await shop();
	const { body } = await call("POST", "/api/deals", { title: "Порожнє", amount: "", stage: "new" });
	assert.equal(orders().length, 0);
	await call("POST", "/api/deal_items", { deal_id: body.id, slug: "1", quantity: 1 });
	assert.equal(orders().length, 1);
	assert.ok(orders()[0].includes("Фара × 1") && orders()[0].includes("150.5 ₴"));
	await call("POST", "/api/deal_items", { deal_id: body.id, slug: "01", quantity: 1 });
	await call("PUT", "/api/deals/" + body.id, { amount: 90 });
	assert.equal(orders().length, 1);
	const sum = await call("POST", "/api/deals", { title: "Послуга", amount: "" });
	await call("PUT", "/api/deals/" + sum.body.id, { amount: "500" });
	assert.ok(orders().length === 2 && orders()[1].includes("500 ₴"));
	assert.ok((await call("POST", "/api/deals", { title: "Одразу із сумою", amount: "70" })).status === 201 && orders().length === 3);
});

test("нове замовлення не в статусі «Новий» списує товар; коли його не вистачає — не створюється нічого", async () => {
	await shop();
	const { status, body } = await call("POST", "/api/deals", { title: "Одразу пакуємо", stage: "contacted", items: [{ slug: "1", quantity: 4 }] });
	assert.deepEqual([status, body.stock_applied, (await rows("SELECT stock FROM products WHERE slug = '1'"))[0].stock], [201, 1, 1]);
	const no = await call("POST", "/api/deals", { title: "Забагато", stage: "new", items: [{ slug: "1", quantity: 2 }] });
	assert.equal(no.status, 409);
	assert.match(no.body.error, /Недостатньо товару.*Фара — є 1, потрібно 2/);
	for (const items of ["x", [1], [{}], Array(201).fill({ slug: "1" })]) assert.equal((await call("POST", "/api/deals", { title: "Х", items })).status, 400);
	assert.deepEqual([(await rows("SELECT COUNT(*) AS n FROM deals"))[0].n, (await rows("SELECT COUNT(*) AS n FROM deal_items"))[0].n], [1, 1]);
});

test("отримувача й адресу замовлення можна виправити: лише відомі поля, контакт не змінюється, у журналі — без значень", async () => {
	await shop();
	const c = (await call("POST", "/api/contacts", { first_name: "Іван", phone: "0671234567" })).body;
	const d = (await call("POST", "/api/deals", { title: "Фара", amount: 1, contact_id: c.id })).body;
	const res = await call("PUT", "/api/deals/" + d.id, { delivery: { city: " Умань ", name: "Оля  Коваль", phone: "0501112233", evil: "x", branch: "", type: "np_branch" } });
	assert.deepEqual([res.status, res.body.delivery], [200, '{"name":"Оля Коваль","phone":"0501112233","type":"np_branch","city":"Умань"}']);
	assert.deepEqual(await rows("SELECT first_name, phone FROM contacts"), [{ first_name: "Іван", phone: "0671234567" }]);
	assert.equal((await rows("SELECT changes FROM audit_log ORDER BY id DESC LIMIT 1"))[0].changes, '{"delivery":null}');
	for (const delivery of ["не json", [1], 5]) assert.equal((await call("PUT", "/api/deals/" + d.id, { delivery })).status, 400);
	assert.equal((await rows("SELECT delivery FROM deals"))[0].delivery, res.body.delivery, "погані дані нічого не стерли");
	assert.equal((await call("PUT", "/api/deals/" + d.id, { stage: "contacted" })).body.delivery, res.body.delivery);
	assert.equal((await call("PUT", "/api/deals/" + d.id, { delivery: {} })).body.delivery, null);
});

test("телефон уже є в іншому контакті — попередження; з allow_duplicate контакт зберігається", async () => {
	await shop();
	const add = (o) => call("POST", "/api/contacts", { first_name: "Оля", phone: "+38 (067) 123-45-67", ...o });
	const first = (await add({ first_name: "Іван", last_name: "Петренко" })).body;
	const dup = await add({ phone: "0671234567" });
	assert.deepEqual([dup.status, dup.body.duplicate], [409, { id: first.id, name: "Іван Петренко" }]);
	assert.match(dup.body.error, /уже є в контакті «Іван Петренко»/);
	assert.equal((await rows("SELECT COUNT(*) AS n FROM contacts"))[0].n, 1);
	const second = await add({ phone: "0671234567", allow_duplicate: true });
	assert.equal(second.status, 201);
	assert.equal((await call("PUT", "/api/contacts/" + second.body.id, { title: "Дружина", phone: "067 123 45 67" })).status, 200, "свій незмінений номер не заважає правити решту");
	const third = (await add({ phone: "0509998877" })).body;
	assert.equal((await call("PUT", "/api/contacts/" + third.id, { phone: "0671234567" })).status, 409);
	assert.deepEqual([(await add({ phone: "" })).status, (await add({ phone: "" })).status], [201, 201], "без телефону порівнювати ні з чим");
});

test("повідомлення з форми сайту видно в поллері й каркасі, доки його не позначили виконаним", async () => {
	await shop();
	await run("INSERT INTO activities (type, subject) VALUES ('task', 'Звичайне завдання'), ('note', 'Лист із сайту')");
	const [note] = await rows("SELECT id FROM activities WHERE type = 'note'");
	const seen = async () => { const p = (await call("GET", "/api/poll")).body, s = (await call("GET", "/api/shell")).body.stats; return [p.open_notes, p.last_note_id, s.open_notes, s.last_note_id]; };
	assert.deepEqual(await seen(), [1, note.id, 1, note.id]);
	await call("PUT", "/api/activities/" + note.id, { done: true });
	assert.deepEqual(await seen(), [0, 0, 0, 0]);
});

/* ---------- адмінка сайту ---------- */
test("IndexNow: адреси йдуть одним запитом, відповідь пошуковика видно, чужі адреси не проходять", async () => {
	const was = network.net, got = [];
	let status = 200;
	network.net = async (url, init) => url.host === "api.indexnow.org" ? (got.push([url.href, JSON.parse(init.body)]), new Response("", { status })) : was(url, init);
	try {
		const key = "a".repeat(32), site = "https://shop.test/sub/", urls = ["https://shop.test/sub/", "https://shop.test/sub/shop/"];
		const send = (o) => call("POST", "/api/indexnow", { site, key, urls, ...o });
		const count = async () => (await rows("SELECT COUNT(*) AS n FROM audit_log"))[0].n, before = await count();
		assert.deepEqual((await send()).body, { sent: 2, status: 200 });
		assert.deepEqual(got, [["https://api.indexnow.org/indexnow", { host: "shop.test", key, keyLocation: `https://shop.test/sub/${key}.txt`, urlList: urls }]]);
		for (const [code, text] of [[403, /ключ не підійшов.*403/], [429, /пізніше/], [500, /помилкою \(500\)/]]) {
			status = code;
			const r = await send();
			assert.equal(r.status, 502);
			assert.match(r.body.error, text);
		}
		got.length = 0;
		for (const o of [{ urls: ["https://evil.test/"] }, { urls: [] }, { urls: "x" }, { key: "../x" }, { site: "ftp://shop.test" }, { site: "" }]) assert.equal((await send(o)).status, 400, JSON.stringify(o));
		assert.equal(got.length, 0);
		assert.equal(await count(), before, "у журнал дій не пишеться: даних не змінено");
		assert.notEqual((await call("GET", "/api/indexnow")).status, 200);
	} finally { network.net = was; }
});

test("сторінка адмінки виконує лише власні скрипти — і свіжа, і з памʼяті браузера (304)", async () => {
	const codes = [...page.matchAll(/<script(?: type="module")?>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
	assert.equal(codes.length, 2);
	for (const headers of [{}, { "if-none-match": '"x"' }]) {
		const res = await call("GET", "/admin/", null, headers);
		assert.equal(res.status, headers["if-none-match"] ? 304 : 200);
		const src = /script-src ([^;]+)/.exec(res.headers.get("content-security-policy"))[1].split(" ");
		assert.deepEqual(src, [HOST + "/admin/", ...codes.map((c) => "'sha256-" + createHash("sha256").update(c).digest("base64") + "'")]);
	}
	assert.doesNotMatch(page, /\son(click|load|error|input|change)=["']/, "обробник атрибутом CSP не пустить");
	assert.equal((await call("GET", "/admin/base.json")).headers.get("content-security-policy"), "frame-ancestors 'self'");
	assert.match((await call("GET", "/admin/nema")).headers.get("content-security-policy"), /script-src https:\/\/crm\.test\/admin\/ ;/);
});
