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

test("статуси з двох вкладок: додане й змінене поруч не зникає, навіть водночас", async () => {
	const before = await rows("SELECT value FROM settings WHERE key = 'stages'"), keys = async () => JSON.parse((await rows("SELECT value FROM settings WHERE key = 'stages'"))[0].value);
	await run("DELETE FROM settings WHERE key = 'stages'"); // статусів ще не міняли: у базі їх немає
	const made = await Promise.all(["Перша вкладка", "Друга вкладка", "Третя"].map((label) => call("POST", "/api/stages", { label, menu: true })));
	assert.deepEqual(made.map((r) => r.status), [200, 200, 200]);
	const list = await keys();
	const added = list.slice(4, 7); // нові — перед завершальними: за порядком іде «→» у картці
	assert.deepEqual([...list.slice(0, 4), ...list.slice(7)].map((s) => s.key), ["new", "contacted", "qualified", "proposal", "won", "lost"]);
	assert.deepEqual(added.map((s) => s.label).sort(), ["Друга вкладка", "Перша вкладка", "Третя"]);
	assert.equal(new Set(list.map((s) => s.key)).size, 9);
	const [one, two] = added;
	await Promise.all([call("PUT", "/api/stages/" + one.key, { label: "Перейменовано", closed: true }), call("PUT", "/api/stages/contacted", { label: "Розмова" })]);
	await call("DELETE", "/api/stages/" + two.key);
	assert.deepEqual((await keys()).find((s) => s.key === one.key), { key: one.key, label: "Перейменовано", menu: false, closed: true });
	assert.equal((await keys()).find((s) => s.key === "contacted").label, "Розмова");
	assert.deepEqual([(await call("PUT", "/api/stages/nema", { label: "Х" })).status, (await call("POST", "/api/stages", { label: " " })).status], [404, 400]);
	assert.equal((await call("GET", "/api/poll?since=0&deal=0&note=0")).body.changes.settings, true, "інші вкладки про зміну дізнаються");
	await run("DELETE FROM settings WHERE key = 'stages'");
	for (const { value } of before) await run("INSERT INTO settings (key, value) VALUES ('stages', ?)", value);
});

test("обовʼязковий статус не видаляється, невідомий — 404, порожній зникає без змін у замовленнях", async () => {
	for (const key of ["new", "won", "lost"]) assert.equal((await call("DELETE", "/api/stages/" + key)).status, 400, key);
	assert.equal((await call("DELETE", "/api/stages/qualified")).status, 404);
	assert.deepEqual([(await call("DELETE", "/api/stages/contacted")).body.moved, (await rows("SELECT COUNT(*) AS n FROM deals WHERE stage = 'new'"))[0].n], [0, 1500]);
});

/* ---------- посилки ---------- */
test("ТТН, внесена вже отриманою, одразу міняє статус замовлення", async () => {
	await set({ np_token: "np", stages: JSON.stringify([["new", "Новий"], ["contacted", "Обговорення"], ["qualified", "Пакування"], ["proposal", "Відправлені"], ["won", "Виконані"], ["lost", "Відмовлено"]].map(([key, label]) => ({ key, label }))) });
	for (const [id, code, stage] of [[10, "9", "won"], [11, "102", "lost"], [12, "5", "proposal"], [13, "1", "new"]]) {
		const number = "204500000000" + id;
		ttn[number] = code;
		const { status, body } = await call("POST", "/api/shipments", { deal_id: id, number });
		assert.deepEqual([status, body.shipment.status_code, await stageOf(id)], [201, code, stage], code);
	}
	const log = await rows("SELECT changes FROM audit_log WHERE entity = 'deals' AND entity_id = '10' ORDER BY id DESC LIMIT 1");
	assert.deepEqual(JSON.parse(log[0].changes), { stage: ["new", "won"], number: [null, "20450000000010"] });
});

test("та сама ТТН удруге не перебиває статус, зміненого руками; інше замовлення — рухає", async () => {
	await call("PUT", "/api/deals/12", { stage: "new" });
	await call("POST", "/api/shipments", { deal_id: 12, number: "20450000000012", city: "Київ" });
	assert.equal(await stageOf(12), "new");
	await call("POST", "/api/shipments", { deal_id: 14, number: "20450000000012", move: true });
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

test("поштомати й відділення шукаємо окремо: серед перших 50 точок міста їх може не бути", async () => {
	const was = network.net, asked = [];
	network.net = async (url, init) => url.host !== "api.novaposhta.ua" ? was(url, init) : (asked.push(JSON.parse(init.body).methodProperties), Response.json({ success: true, data: [] }));
	try {
		for (const q of ["city=c1&q=5&kind=postomat", "city=c1&q=5&kind=branch", "city=c1&q=5", "ref=r1"]) assert.deepEqual((await call("GET", "/api/np/warehouses?" + q)).body, { warehouses: [] });
	} finally { network.net = was; }
	const base = { CityRef: "c1", FindByString: "5", Limit: 50, Page: 1 };
	assert.deepEqual(asked, [{ ...base, TypeOfWarehouseRef: "f9316480-5f2d-425d-bc2c-ac7cd29decf0" },
		{ ...base, TypeOfWarehouseRef: "841339c7-591a-42e2-8233-7a0a00f0ed6f" }, { ...base, TypeOfWarehouseRef: "9a68df70-0267-42a8-bb5c-37f427e36ee4" }, base, { Ref: "r1" }]);
});

/* ---------- Telegram і розмови ---------- */
test("повідомлення від будь-кого з отримувачів сповіщень — не розмова клієнта", async () => {
	await run("INSERT INTO settings (key, value) VALUES ('tgc_token', '1:a'), ('tgc_secret', 'sss'), ('tg_chat_id', '5, 77;-100') ON CONFLICT(key) DO UPDATE SET value = excluded.value");
	const from = (id) => call("POST", "/webhook/telegram", { message: { message_id: id, chat: { id, type: "private" }, from: { id, first_name: "Хтось" }, text: "Привіт" } }, { "x-telegram-bot-api-secret-token": "sss" });
	for (const id of [5, 77, 7]) assert.equal((await from(id)).status, 200);
	assert.deepEqual(await rows("SELECT external_id FROM conversations"), [{ external_id: "7" }]);
});

test("новий бот нумерує повідомлення з початку: жодне не зникає, а повтор вебхука — не дубль", async () => {
	const say = (message_id, date, text) => call("POST", "/webhook/telegram", { message: { message_id, date, chat: { id: 7, type: "private" }, from: { id: 7, first_name: "Хтось" }, text } }, { "x-telegram-bot-api-secret-token": "sss" });
	await say(1, 1000, "Старому боту");
	await run("UPDATE settings SET value = '2:b' WHERE key = 'tgc_token'");
	await say(1, 2000, "Новому боту");
	await say(1, 2000, "Новому боту"); // Telegram надіслав ще раз
	assert.deepEqual((await rows("SELECT text FROM messages WHERE conversation_id = (SELECT id FROM conversations WHERE external_id = '7') ORDER BY id")).map((r) => r.text), ["Привіт", "Старому боту", "Новому боту"]);
});

test("кнопки бота: відповідь, розмова й сповіщення; власнику відповідає без розмови; імʼя міняється лише раз", async () => {
	const was = network.net, asked = [];
	let n = 100, name = "стара назва";
	network.net = async (url, init) => {
		if (url.host !== "api.telegram.org") return was(url, init);
		const method = url.pathname.split("/").pop(), body = JSON.parse(init.body);
		asked.push([method, body]);
		if (method === "setMyName") name = body.name;
		return Response.json({ ok: true, result: method === "getMyName" ? { name } : method === "sendMessage" ? { message_id: n++, date: 1 } : {} });
	};
	const say = (id, message_id, more) => call("POST", "/webhook/telegram", { message: { message_id, date: 5000, chat: { id, type: "private" }, from: { id, first_name: "Оля" }, ...more } }, { "x-telegram-bot-api-secret-token": "sss" });
	const answers = (id) => asked.filter(([m, b]) => m === "sendMessage" && String(b.chat_id) === String(id)).map(([, b]) => b);
	try {
		await call("PUT", "/api/settings", { tgc_buttons: "Замовити сайт\nНапишіть про справу.\nДругий рядок\n\nПідтримка\nОпишіть проблему.\n\nБез відповіді", tgc_title: "Business Website" });
		await say(55, 1, { text: "/start" });
		await say(55, 2, { text: "Замовити сайт" });
		await say(55, 2, { text: "Замовити сайт" }); // повтор вебхука
		await say(55, 3, { contact: { phone_number: "380500000055", user_id: 55 } });
		await say(55, 4, { text: "Звичайне питання" });
		const got = answers(55);
		assert.deepEqual(got.map((b) => b.text), ["Оберіть, що вас цікавить, або просто напишіть сюди.", "Напишіть про справу.\nДругий рядок", "Дякуємо, номер отримали."]);
		const texts = (b) => b.reply_markup.keyboard.map((r) => r.map((k) => k.text));
		assert.deepEqual(texts(got[0]), [["Замовити сайт", "Підтримка"], ["📱 Поділитися номером телефону"]]);
		assert.deepEqual([texts(got[2]), got[2].reply_markup.is_persistent], [[["Замовити сайт", "Підтримка"]], true]);
		assert.deepEqual((await rows("SELECT direction FROM messages WHERE conversation_id = (SELECT id FROM conversations WHERE external_id = '55') ORDER BY id")).map((r) => r.direction), ["in", "out", "in", "out", "in", "out", "in"]);
		await say(5, 1, { text: "/start" }); // 5 — отримувач сповіщень
		await say(5, 2, { text: "Підтримка" });
		await say(5, 3, { text: "Привіт" });
		assert.equal(answers(5).filter((b) => b.reply_markup).length, 2);
		assert.deepEqual(await rows("SELECT id FROM conversations WHERE external_id = '5'"), []);
		for (let i = 0; i < 2; i++) assert.deepEqual((await call("POST", "/api/messengers/telegram/profile", {})).body, { ok: true });
		assert.deepEqual(asked.filter(([m]) => m === "setMyName").map(([, b]) => b.name), ["Business Website"]);
	} finally {
		network.net = was;
		await run("DELETE FROM settings WHERE key IN ('tgc_buttons', 'tgc_title')");
		await run("DELETE FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE external_id = '55')");
		await run("DELETE FROM conversations WHERE external_id = '55'");
	}
});

test("опис бота: вписаний у CRM іде в Telegram, стертий — зникає й там; вписаного в @BotFather не чіпаємо", async () => {
	const was = network.net, bot = { description: "", short_description: "" }, asked = [];
	let down = false;
	network.net = async (url, init) => {
		if (url.host !== "api.telegram.org") return was(url, init);
		const method = url.pathname.split("/").pop(), body = JSON.parse(init.body);
		asked.push(method);
		if (down) return Response.json({ ok: false, error_code: 429, description: "Too Many Requests" }, { status: 429 });
		if (/^setMy.*Description$/.test(method)) Object.assign(bot, body);
		return Response.json({ ok: true, result: { ...bot } });
	};
	const save = async (about) => { await set({ tgc_about: about }); return (await call("POST", "/api/messengers/telegram/profile", {})).body.ok; }, both = (v) => ({ description: v, short_description: v });
	try {
		assert.deepEqual([await save("Пишіть нам"), bot], [true, both("Пишіть нам")]);
		down = true;
		assert.equal(await save(""), false);
		down = false;
		assert.deepEqual([await save(""), bot], [true, both("")], "Telegram не відповів — стирається наступного разу");
		asked.length = 0;
		assert.deepEqual([await save(""), asked], [true, []], "удруге не питаємо");
		await save("Пишіть нам");
		Object.assign(bot, both("Інший, з @BotFather"));
		assert.deepEqual([await save(""), bot], [true, both("Інший, з @BotFather")]);
		await set({ tgc_about_was: "Інший, з @BotFather" }); // веде лише сервер
		assert.deepEqual([await save(""), bot], [true, both("Інший, з @BotFather")]);
		const log = (await rows("SELECT changes FROM audit_log WHERE entity = 'settings' ORDER BY id DESC LIMIT 20")).map((r) => r.changes).join();
		assert.ok(log.includes("tgc_about") && !log.includes("tgc_about_was"), log);
	} finally {
		network.net = was;
		await run("DELETE FROM settings WHERE key LIKE 'tgc_about%'");
	}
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

/* ---------- склад, сума, ТТН і персональні дані ---------- */
const amountOf = async (id) => (await rows("SELECT amount FROM deals WHERE id = " + id))[0].amount;
const stockOf = async (slug) => (await rows("SELECT stock FROM products WHERE slug = '" + slug + "'"))[0].stock;

test("вписана руками знижка чи доплата лишається після зміни товарів", async () => {
	await shop();
	const { body: d } = await call("POST", "/api/deals", { title: "Зі знижкою", amount: "250", items: [{ slug: "1", quantity: 2 }] }); // товарів на 301
	const { body: added } = await call("POST", "/api/deal_items", { deal_id: d.id, slug: "01", quantity: 1, unit_price_minor: 5000 });
	assert.equal(await amountOf(d.id), 300);
	await call("PUT", "/api/deal_items/" + added.id, { quantity: 3 });
	assert.equal(await amountOf(d.id), 400);
	await call("DELETE", "/api/deal_items/" + added.id);
	assert.equal(await amountOf(d.id), 250);
	const [first] = await rows("SELECT id FROM deal_items WHERE deal_id = " + d.id);
	await call("DELETE", "/api/deal_items/" + first.id);
	assert.equal(await amountOf(d.id), 0, "без позицій знижувати нічого");
	const { body: plain } = await call("POST", "/api/deals", { title: "Попередня сума", amount: "500" });
	await call("POST", "/api/deal_items", { deal_id: plain.id, slug: "1", quantity: 1 });
	assert.equal(await amountOf(plain.id), 150.5, "перший товар замінює попередню суму");
	await call("PUT", "/api/deals/" + plain.id, { amount: 10 });
	await call("PUT", "/api/deal_items/" + (await rows("SELECT id FROM deal_items WHERE deal_id = " + plain.id))[0].id, { unit_price_minor: 1000 });
	assert.equal(await amountOf(plain.id), 0, "сума не йде в мінус");
});

test("новий ID товару: замовлення списує й повертає той самий товар; зайнятий ID — 409", async () => {
	await shop();
	const { body: d } = await call("POST", "/api/deals", { title: "Фара", items: [{ slug: "1", quantity: 2 }] });
	const [p] = await rows("SELECT id FROM products WHERE slug = '1'");
	const taken = await call("PUT", "/api/products/" + p.id, { slug: "01" });
	assert.deepEqual([taken.status, taken.body.error], [409, "Товар із таким ID уже є"]);
	assert.deepEqual(await rows("SELECT slug FROM deal_items"), [{ slug: "1" }]);
	assert.equal((await call("PUT", "/api/products/" + p.id, { slug: "F-1" })).status, 200);
	await call("PUT", "/api/deals/" + d.id, { stage: "contacted" });
	assert.equal(await stockOf("F-1"), 3);
	await call("PUT", "/api/products/" + p.id, { slug: "F-2" });
	await call("PUT", "/api/deals/" + d.id, { stage: "lost" });
	assert.equal(await stockOf("F-2"), 5);
});

test("ту саму позицію видалили двічі водночас: товар повертається один раз, у журналі один запис", async () => {
	await shop();
	const stockOf = async () => (await rows("SELECT stock FROM products WHERE slug = '1'"))[0].stock, was = await stockOf();
	const { body: d } = await call("POST", "/api/deals", { title: "Двоє", stage: "contacted", items: [{ slug: "1", quantity: 2 }] });
	const [item] = await rows("SELECT id FROM deal_items WHERE deal_id = " + d.id);
	assert.equal(await stockOf(), was - 2);
	const both = await Promise.all([1, 2, 3].map(() => call("DELETE", "/api/deal_items/" + item.id)));
	assert.deepEqual(both.map((r) => r.status), [200, 200, 200]);
	assert.equal(await stockOf(), was);
	assert.deepEqual(await rows("SELECT amount FROM deals WHERE id = " + d.id), [{ amount: 0 }]);
	assert.equal((await rows("SELECT COUNT(*) AS n FROM audit_log WHERE entity = 'deal_items' AND action = 'delete' AND entity_id = " + item.id))[0].n, 1);
	// У новому замовленні товар не списано — повертати нічого
	const { body: fresh } = await call("POST", "/api/deals", { title: "Нове", items: [{ slug: "1", quantity: 2 }] });
	await call("DELETE", "/api/deal_items/" + (await rows("SELECT id FROM deal_items WHERE deal_id = " + fresh.id))[0].id);
	assert.equal(await stockOf(), was);
});

test("«Облік» увімкнули після списання: повертається лише те, що справді списано", async () => {
	await shop();
	await run("UPDATE products SET track = 0 WHERE slug = '1'");
	const { body: d } = await call("POST", "/api/deals", { title: "Фара", stage: "contacted", items: [{ slug: "1", quantity: 2 }, { slug: "01", quantity: 1 }] });
	assert.deepEqual([await stockOf("1"), await stockOf("01")], [5, 4]);
	const [p] = await rows("SELECT id FROM products WHERE slug = '1'");
	await call("PUT", "/api/products/" + p.id, { track: 1 });
	const [item] = await rows("SELECT id FROM deal_items WHERE slug = '1'");
	await call("PUT", "/api/deal_items/" + item.id, { quantity: 3 });
	assert.equal(await stockOf("1"), 4, "списано лише додану штуку");
	await call("PUT", "/api/deals/" + d.id, { stage: "new" });
	assert.deepEqual([await stockOf("1"), await stockOf("01")], [5, 5]);
	await call("PUT", "/api/deals/" + d.id, { stage: "contacted" });
	assert.equal(await stockOf("1"), 2);
	await call("DELETE", "/api/deals/" + d.id);
	assert.deepEqual([await stockOf("1"), await stockOf("01")], [5, 5]);
});

test("видалення замовлення: збій бази — не зникає ні воно, ні товар; далі товар на складі, а проданий — ні", async () => {
	const p = (await call("POST", "/api/products", { slug: "del-1", name: "Фільтр", price_minor: 100, stock: 9 })).body, batch = DB.batch;
	const stock = async () => (await rows("SELECT stock FROM products WHERE id = " + p.id))[0].stock;
	const order = async (stage) => (await call("POST", "/api/deals", { title: "Видалити", stage, items: [{ slug: "del-1", quantity: 3 }] })).body.id;
	const id = await order("contacted"), left = () => rows("SELECT (SELECT COUNT(*) FROM deals WHERE id = " + id + ") AS deals, (SELECT COUNT(*) FROM shipments WHERE deal_id = " + id + ") AS ships");
	await run("INSERT INTO shipments (deal_id, number) VALUES (?, '20450000009991')", id);
	let fails = 0;
	DB.batch = (list) => list.some((x) => /^UPDATE products SET stock = stock \+/.test(x.sql)) && ++fails ? Promise.reject(new Error("D1_ERROR: Network connection lost")) : batch(list);
	try { assert.equal((await call("DELETE", "/api/deals/" + id)).status, 500); } finally { DB.batch = batch; }
	assert.deepEqual([fails, await stock(), (await left())[0]], [1, 6, { deals: 1, ships: 1 }]);
	const all = await Promise.all([1, 2].map(() => call("DELETE", "/api/deals/" + id))); // двоє водночас
	assert.deepEqual([all.map((r) => r.status), await stock(), (await left())[0]], [[200, 200], 9, { deals: 0, ships: 0 }]);
	const [move] = await rows("SELECT qty, reason, deal_id, note, actor FROM stock_moves ORDER BY id DESC LIMIT 1");
	assert.deepEqual(move, { qty: 3, reason: "order", deal_id: id, note: "Замовлення видалено", actor: "owner@example.com" });
	assert.ok((await rows("SELECT changes FROM audit_log WHERE entity = 'deals' AND action = 'delete' ORDER BY id LIMIT 1")).length);
	await call("DELETE", "/api/deals/" + await order("won"));
	assert.equal(await stock(), 6, "проданий товар уже в клієнта");
	await call("DELETE", "/api/deals/" + await order("new"));
	assert.equal(await stock(), 6, "«Новий» нічого не списував");
	assert.deepEqual(await rows("SELECT * FROM stock_context"), []);
	await call("DELETE", "/api/products/" + p.id);
});

test("залишок, який менеджер уже не бачить актуальним, не перезаписується", async () => {
	await shop();
	const [p] = await rows("SELECT id FROM products WHERE slug = '1'");
	await run("UPDATE products SET stock = 3 WHERE slug = '1'");
	const no = await call("PUT", "/api/products/" + p.id, { stock: 10, stock_was: "5" });
	assert.deepEqual([no.status, no.body.stock, await stockOf("1")], [409, 3, 3]);
	assert.equal((await call("PUT", "/api/products/" + p.id, { stock: 10, stock_was: "3" })).status, 200);
	assert.equal(await stockOf("1"), 10);
});

test("ТТН: лише 14 цифр; виправлений номер не створює другої посилки", async () => {
	await shop();
	await run("DELETE FROM shipments");
	const [a, b] = [await call("POST", "/api/deals", { title: "А", amount: 1 }), await call("POST", "/api/deals", { title: "Б", amount: 1 })].map((r) => r.body.id);
	const save = (o) => call("POST", "/api/shipments", { deal_id: a, ...o });
	for (const number of ["тест помилка", "2045000000006", "204500000000633", "2045000000006O"]) assert.equal((await save({ number })).status, 400, number);
	assert.equal((await rows("SELECT COUNT(*) AS n FROM shipments"))[0].n, 0);
	const { body: { shipment } } = await save({ number: "2045 0000 0000 63" });
	assert.equal(shipment.number, "20450000000063");
	const fixed = await save({ number: "20450000000064", replace: shipment.id });
	assert.deepEqual([fixed.status, fixed.body.shipment.id], [201, shipment.id]);
	assert.deepEqual(JSON.parse((await rows("SELECT changes FROM audit_log WHERE entity = 'shipments' ORDER BY id DESC LIMIT 1"))[0].changes), { number: ["20450000000063", "20450000000064"] });
	await save({ number: "20450000000065", deal_id: b });
	assert.equal((await save({ number: "20450000000065", replace: shipment.id })).status, 409, "номер іншого замовлення");
	await save({ number: "20450000000066" });
	assert.deepEqual((await rows("SELECT deal_id, number FROM shipments ORDER BY id")), [{ deal_id: a, number: "20450000000064" }, { deal_id: b, number: "20450000000065" }, { deal_id: a, number: "20450000000066" }]);
	await call("DELETE", "/api/deals/" + a);
	assert.deepEqual(await rows("SELECT deal_id FROM shipments"), [{ deal_id: b }], "посилки зникають разом із замовленням");
});

test("ТТН з іншого замовлення: без згоди не переходить, а перенесена зберігає адресу й лишає чужого клієнта", async () => {
	await run("DELETE FROM shipments");
	const contact = async (first_name, phone) => (await call("POST", "/api/contacts", { first_name, phone })).body.id;
	const [ca, cb] = [await contact("Ася", "0660000001"), await contact("Богдан", "0660000002")];
	const [a, b] = [await call("POST", "/api/deals", { title: "А", amount: 1, contact_id: ca }), await call("POST", "/api/deals", { title: "Б", amount: 1, contact_id: cb })].map((r) => r.body.id);
	const number = "20450000000081", blank = { city: "", warehouse: "", recipient: "", phone: "" };
	const ship = async () => (await rows("SELECT deal_id, contact_id, city, recipient FROM shipments"))[0];
	await call("POST", "/api/shipments", { deal_id: a, contact_id: ca, number, city: "Умань", recipient: "Ася Коваль" });

	const no = await call("POST", "/api/shipments", { deal_id: b, contact_id: cb, number, ...blank });
	assert.deepEqual([no.status, no.body.taken], [409, a]);
	assert.deepEqual(await ship(), { deal_id: a, contact_id: ca, city: "Умань", recipient: "Ася Коваль" });

	assert.equal((await call("POST", "/api/shipments", { deal_id: b, contact_id: cb, number, ...blank, move: true })).status, 201);
	assert.deepEqual(await ship(), { deal_id: b, contact_id: cb, city: "Умань", recipient: "Ася Коваль" });
	assert.deepEqual(await rows("SELECT delivery_city, delivery_recipient FROM contacts WHERE id = " + cb), [{ delivery_city: null, delivery_recipient: null }], "адреса чужого клієнта в контакт не йде");
	assert.deepEqual(JSON.parse((await rows("SELECT changes FROM audit_log WHERE entity = 'shipments' ORDER BY id DESC LIMIT 1"))[0].changes), { deal_id: [a, b] });

	await call("POST", "/api/shipments", { deal_id: b, contact_id: cb, number, ...blank, recipient: "Богдан" });
	assert.deepEqual(await ship(), { deal_id: b, contact_id: cb, city: null, recipient: "Богдан" }, "у своєму замовленні порожнє поле — стерти");
	await call("POST", "/api/shipments", { deal_id: b, number });
	assert.equal((await ship()).recipient, "Богдан", "про поле не сказано — лишається");
});

test("накладна іншого перевізника: свій формат номера, Нову Пошту не питаємо, клієнт читає про свого перевізника", async () => {
	await run("DELETE FROM shipments");
	const c = (await call("POST", "/api/contacts", { first_name: "Віра", phone: "0660000003" })).body.id;
	const id = (await call("POST", "/api/deals", { title: "Двигун", amount: 1, contact_id: c })).body.id;
	const save = (o) => call("POST", "/api/shipments", { deal_id: id, contact_id: c, ...o }), ship = async () => (await rows("SELECT number, carrier, status, status_code FROM shipments ORDER BY id DESC LIMIT 1"))[0];
	const log = async () => JSON.parse((await rows("SELECT changes FROM audit_log WHERE entity = 'shipments' ORDER BY id DESC LIMIT 1"))[0].changes);
	const old = await rows("SELECT key, value FROM settings WHERE key IN ('np_token', 'tgc_token', 'client_ttn_text')");
	await run("INSERT INTO settings (key, value) VALUES ('np_token', 'np'), ('tgc_token', '1:a') ON CONFLICT(key) DO UPDATE SET value = excluded.value");
	await run("INSERT INTO conversations (channel, external_id, contact_id) VALUES ('telegram', '900', ?)", c);
	ttn["0012345678"] = "9"; // у Нової Пошти статус «отримано»: він про чужу посилку

	for (const number of ["123", "накладна", "12 34 <b>", "1".repeat(41)]) assert.equal((await save({ number, carrier: "Delivery" })).status, 400, number);
	assert.equal((await save({ number: "0012345678" })).status, 400, "без перевізника — Нова Пошта: 14 цифр");
	assert.equal((await save({ number: "0012345678", carrier: "нова пошта" })).status, 400);

	sent.length = 0;
	const made = await save({ number: "0012 345 678", carrier: " Delivery ", city: "Полтава", warehouse: "Склад №2" });
	assert.deepEqual([made.status, made.body.client], [201, { sent: true, channel: "telegram" }]);
	assert.deepEqual(await ship(), { number: "0012345678", carrier: "Delivery", status: null, status_code: null });
	assert.deepEqual(await log(), { number: [null, "0012345678"], deal_id: [null, id], carrier: [null, "Delivery"] });
	assert.equal(sent.length, 1);
	assert.ok(/Delivery/.test(sent[0]) && /0012345678/.test(sent[0]) && !/Нов\S+ Пошт|novaposhta/i.test(sent[0]), sent[0]);
	assert.notEqual(await stageOf(id), "won");
	assert.deepEqual(await rows("SELECT delivery_city, delivery_warehouse FROM contacts WHERE id = " + c), [{ delivery_city: null, delivery_warehouse: null }], "у контакті — відділення Нової Пошти");
	assert.equal((await call("PUT", "/api/shipments/" + made.body.shipment.id)).status, 400, "статус Нової Пошти не питаємо");

	// Свій текст власника: без {carrier} він про Нову Пошту
	await run("INSERT INTO settings (key, value) VALUES ('client_ttn_text', 'Їде Новою Поштою: {ttn}') ON CONFLICT(key) DO UPDATE SET value = excluded.value");
	await save({ number: "CV-777/1", carrier: "Meest" });
	assert.ok(/Meest/.test(sent[1]) && !/Новою/.test(sent[1]), sent[1]);
	await set({ client_ttn_text: "{carrier}: {ttn}" });
	await save({ number: "888-9", carrier: "SAT" });
	assert.equal(sent[2], "SAT: 888-9");

	// Виправлення: інший перевізник і номер у тій самій посилці
	const last = (await rows("SELECT id FROM shipments ORDER BY id DESC LIMIT 1"))[0].id;
	await run("UPDATE shipments SET status = 'Старий', status_code = '5' WHERE id = ?", last);
	await save({ number: "888-9", carrier: "Delivery", replace: last });
	assert.deepEqual(await ship(), { number: "888-9", carrier: "Delivery", status: null, status_code: null }, "статус попереднього перевізника не лишається");
	await save({ number: "20450000000099", replace: last });
	const np = await ship();
	assert.deepEqual([np.number, np.carrier], ["20450000000099", null]);
	assert.deepEqual(await log(), { number: ["888-9", "20450000000099"], carrier: ["Delivery", "Нова Пошта"] });
	const csv = (await call("GET", "/api/export?resource=shipments")).text.split("\r\n");
	assert.ok(csv[0].includes("Перевізник") && csv.find((l) => l.includes("CV-777/1")).includes("Meest") && csv.find((l) => l.includes("20450000000099")).includes("Нова Пошта"), csv.join("\n"));

	await run("DELETE FROM shipments");
	await run("DELETE FROM conversations WHERE contact_id = ?", c);
	await run("DELETE FROM settings WHERE key IN ('np_token', 'tgc_token', 'client_ttn_text')");
	for (const { key, value } of old) await run("INSERT INTO settings (key, value) VALUES (?, ?)", key, value);
});

test("кілька змін кількості водночас: зі складу пішло рівно стільки, скільки в замовленні", async () => {
	await shop();
	const { body: d } = await call("POST", "/api/deals", { title: "Швидкі", stage: "contacted", items: [{ slug: "1", quantity: 1 }] });
	const item = async () => (await rows("SELECT id, slug, quantity, taken FROM deal_items WHERE deal_id = " + d.id))[0], { id } = await item();
	const put = (o) => call("PUT", "/api/deal_items/" + id, o), qty = (list) => Promise.all(list.map((quantity) => put({ quantity })));
	const even = async (say) => { const i = await item(); assert.deepEqual([i.taken, await stockOf("1")], [i.quantity, 5 - i.quantity], say); };
	assert.deepEqual((await qty([2, 3, 4, 5])).map((r) => r.status), [200, 200, 200, 200], "застаріла кількість не дає хибної відмови");
	await even("▲▲▲▲");
	await qty([4, 3, 2, 1]);
	await even("▼▼▼▼");
	await qty([5, 1, 4, 2]);
	await even("упереміш");
	await put({ quantity: 2 });
	const over = await put({ quantity: 6 });
	assert.deepEqual([over.status, over.body.error], [409, "Недостатньо товару на складі: Фара — є 3, потрібно 4"]);
	await even("відмова нічого не змінила");
	assert.deepEqual(await rows("SELECT amount FROM deals WHERE id = " + d.id), [{ amount: (await rows("SELECT SUM(quantity * unit_price_minor) / 100.0 AS s FROM deal_items WHERE deal_id = " + d.id))[0].s }]);
	// Інший товар у тій самій позиції: попередній повертається, новий списується
	const before = await stockOf("01");
	assert.equal((await put({ slug: "01", quantity: 3 })).status, 200);
	assert.deepEqual([await stockOf("1"), await stockOf("01"), (await item()).taken], [5, before - 3, 3]);
	await call("PUT", "/api/deals/" + d.id, { stage: "lost" });
	assert.deepEqual([await stockOf("1"), await stockOf("01")], [5, before]);
	// В інше замовлення позиція не переходить: списане лишилося б у попередньому
	const { body: other } = await call("POST", "/api/deals", { title: "Інше" });
	assert.equal((await put({ deal_id: other.id })).status, 400);
	await put({ deal_id: other.id, quantity: 2 });
	assert.deepEqual(await rows("SELECT deal_id, quantity FROM deal_items WHERE id = " + id), [{ deal_id: d.id, quantity: 2 }]);
});
test("персональні дані: назва замовлення складається заново з товарів, вписаного руками імені не лишається", async () => {
	await shop();
	const c = (await call("POST", "/api/contacts", { first_name: "Олена", last_name: "Шевчук", phone: "0509990011", allow_duplicate: true })).body.id;
	const deal = async (title, items) => (await call("POST", "/api/deals", { title, contact_id: c, stage: "won", amount: 10, items })).body.id;
	const ids = [await deal("Олена Шевчук, фара", [{ slug: "1", quantity: 1, name: "Фара" }]), await deal("для Олени", [{ slug: "1", quantity: 1, name: "Фара" }, { slug: "01", quantity: 1 }]), await deal("Шевчук 0509990011")];
	await run("UPDATE deals SET order_id = 'web-1', title = 'Замовлення з сайту (2 позиції) — Олена' WHERE id = ?", await deal("x", [{ slug: "1", quantity: 1 }, { slug: "01", quantity: 1 }]));
	const { body: stranger } = await call("POST", "/api/deals", { title: "Олена, чуже замовлення", stage: "won" });
	assert.equal((await call("POST", "/api/contacts/" + c + "/erase")).status, 200);
	assert.deepEqual((await rows("SELECT title FROM deals WHERE contact_id = " + c + " ORDER BY id")).map((r) => r.title), ["Фара", "Замовлення (2 позиції)", "Дані видалено", "Замовлення з сайту (2 позиції)"]);
	assert.deepEqual(await rows("SELECT title FROM deals WHERE id = " + stranger.id), [{ title: "Олена, чуже замовлення" }]);
	assert.equal(ids.length, 3);
});
test("кількість у новому замовленні — не понад залишок; зменшити можна завжди", async () => {
	await run("INSERT INTO products (slug, name, price_minor, stock, track) VALUES ('q1', 'Капот', 100, 5, 1), ('q2', 'Скло', 100, 0, 0)");
	const { body: d } = await call("POST", "/api/deals", { title: "К", items: [{ slug: "q1", quantity: 2 }, { slug: "q1", quantity: 1 }, { slug: "q2", quantity: 1 }] });
	const [one, , free] = (await rows("SELECT id FROM deal_items WHERE deal_id = " + d.id + " ORDER BY id")).map((r) => r.id);
	const set = async (id, o) => (await call("PUT", "/api/deal_items/" + id, o)).status;
	const over = await call("PUT", "/api/deal_items/" + one, { quantity: 5 });
	assert.deepEqual([over.status, over.body.error], [409, "Недостатньо товару на складі: Капот — є 5, потрібно 6"]);
	assert.deepEqual([await set(one, { quantity: 4 }), await set(free, { quantity: 50 })], [200, 200], "рівно залишок і товар без обліку");
	await run("UPDATE products SET stock = 1 WHERE slug = 'q1'"); // решту продали
	assert.deepEqual([await set(one, { quantity: 5 }), await set(one, { quantity: 3 }), await set(one, { unit_price_minor: 90 })], [409, 200, 200]);
	await call("PUT", "/api/deals/" + d.id, { stage: "lost" });
	assert.equal(await set(one, { quantity: 9 }), 200, "відмовлене товару не потребує");
});

test("замовлення на 200 різних товарів: створюється, списується й повертається", async () => {
	await run("INSERT INTO products (slug, name, price_minor, stock, min_stock, track) SELECT 'big' || i, 'Товар ' || i, 100, 5, 4, 1 FROM (WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 200) SELECT i FROM n)");
	const items = Array.from({ length: 200 }, (_, i) => ({ slug: "big" + (i + 1), quantity: 1 }));
	const left = async () => (await rows("SELECT SUM(stock) AS n FROM products WHERE slug LIKE 'big%'"))[0].n;
	const made = await call("POST", "/api/deals", { title: "Велике", items });
	assert.deepEqual([made.status, await left()], [201, 1000]);
	assert.deepEqual([(await call("PUT", "/api/deals/" + made.body.id, { stage: "contacted" })).status, await left()], [200, 800]);
	assert.deepEqual([(await call("PUT", "/api/deals/" + made.body.id, { stage: "new" })).status, await left()], [200, 1000]);
	const short = await call("POST", "/api/deals", { title: "Забагато", items: items.map((i) => ({ ...i, quantity: 6 })) });
	assert.equal(short.status, 409);
});

test("телефон із приміткою, довгим тире чи невидимими знаками — той самий клієнт", async () => {
	await shop();
	const add = (phone) => call("POST", "/api/contacts", { first_name: "Оля", phone });
	const same = [["0671234567 (Олена)", "0671234567"], ["+380 67 222–33–44", "0672223344"], ["0673334455 дод. 12", "0673334455"], ["0674445566 (Іван, після 18:00)", "+380674445566"],
		["\u202a+380675556677\u202c", "067 555 66 77"], ["Олена: 067,666,77,88", "0676667788"], ["0677778899 / 0501112233", "0677778899"], ["+48 600 123 456", "0048600123456"]];
	for (const [first, again] of same) {
		const c = await add(first);
		assert.equal(c.status, 201, first);
		assert.equal((await add(again)).body.duplicate?.id, c.body.id, first + " → " + again);
	}
	const [c] = (await rows("SELECT id FROM contacts WHERE phone_key = '671234567'"));
	await call("PUT", "/api/contacts/" + c.id, { phone: "0631110022 (новий)" });
	assert.deepEqual(await rows("SELECT phone_key FROM contacts WHERE id = " + c.id), [{ phone_key: "631110022" }]);
	const log = (await rows("SELECT changes FROM audit_log WHERE entity = 'contacts' ORDER BY id DESC LIMIT 1"))[0].changes;
	assert.equal(log, '{"phone":null}', "у журналі номера немає");
	await call("PUT", "/api/contacts/" + c.id, { title: "Без зміни номера" });
	assert.equal((await rows("SELECT phone_key FROM contacts WHERE id = " + c.id))[0].phone_key, "631110022");
	await call("POST", "/api/contacts/" + c.id + "/erase");
	assert.deepEqual(await rows("SELECT phone, phone_key FROM contacts WHERE id = " + c.id), [{ phone: null, phone_key: null }], "стертий контакт за номером не знайти");
	assert.deepEqual([(await add("дод. 12")).status, (await add("дод. 12")).status], [201, 201], "примітка без номера — не дубль");
});

test("персональні дані: ТТН у виконаному замовленні не заважає; фото й розмова з тим самим номером зникають", async () => {
	await shop();
	for (const t of ["shipments", "conversations", "messages", "media"]) await run("DELETE FROM " + t);
	env.NOVA_POSHTA = "later";
	try {
		const client = async (phone) => (await call("POST", "/api/contacts", { first_name: "Оля", phone, allow_duplicate: true })).body.id;
		const c = await client("+38 (067) 123-45-67"), twin = await client("0509998877"), twin2 = await client("050 999 88 77");
		const deal = (await call("POST", "/api/deals", { title: "Фара", amount: 1, contact_id: c, stage: "contacted" })).body.id;
		await call("POST", "/api/shipments", { deal_id: deal, contact_id: c, number: "20450000000070", recipient: "Оля", phone: "0671234567" });
		await run("INSERT INTO conversations (id, channel, external_id, phone) VALUES (901, 'telegram', '901', '380671234567'), (902, 'telegram', '902', '0509998877'), (903, 'telegram', '903', '0631112233')");
		const uuid = (n) => "00000000-0000-4000-8000-00000000000" + n;
		await run("INSERT INTO media (id, data, conversation_id) VALUES (?, 'x', 901), (?, 'x', NULL), (?, 'x', 902)", uuid(1), uuid(2), uuid(3));
		await run("INSERT INTO messages (conversation_id, direction, text, attachments) VALUES (901, 'out', '', ?)", JSON.stringify([{ type: "image", url: "https://pub.test/webhook/media/" + uuid(2) + ".jpeg" }]));
		assert.equal((await call("POST", "/api/contacts/" + c + "/erase")).status, 409, "замовлення ще в роботі");
		await call("PUT", "/api/deals/" + deal, { stage: "won" });
		assert.deepEqual((await call("POST", "/api/contacts/" + c + "/erase")).body, { ok: true });
		assert.deepEqual(await rows("SELECT id FROM conversations ORDER BY id"), [{ id: 902 }, { id: 903 }]);
		assert.deepEqual(await rows("SELECT id FROM media"), [{ id: uuid(3) }], "і нові фото, і надіслані до появи conversation_id");
		assert.deepEqual(await rows("SELECT number, recipient, phone FROM shipments"), [{ number: "20450000000070", recipient: null, phone: null }]);
		assert.deepEqual((await call("POST", "/api/contacts/" + twin + "/erase")).body, { ok: true, shared_with: twin2 }, "номер є ще в когось — розмова лишається, і про це сказано");
		await call("DELETE", "/api/conversations/902");
		assert.deepEqual([(await rows("SELECT id FROM conversations")).length, (await rows("SELECT id FROM media")).length], [1, 0]);
	} finally { env.NOVA_POSHTA = "on"; }
});

test("зміну з іншої вкладки видно в поллері, а вхід і вивантаження CSV — не зміна", async () => {
	await shop();
	const seen = async () => (await call("GET", "/api/poll")).body.last_change_id;
	const { body: d } = await call("POST", "/api/deals", { title: "Х", amount: 1 }), a = await seen();
	assert.equal((await call("GET", "/api/shell")).body.stats.last_change_id, a);
	await call("GET", "/api/export?resource=deals");
	assert.equal(await seen(), a);
	await call("PUT", "/api/deals/" + d.id, { notes: "інша вкладка" });
	assert.ok(await seen() > a);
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

test("останню одиницю додали двічі водночас: друга — відмова, а не позиція, якої немає на складі", async () => {
	await shop();
	const { body: d } = await call("POST", "/api/deals", { title: "Списане", stage: "contacted", items: [{ slug: "1", quantity: 4 }] });
	assert.equal(await stockOf("1"), 1);
	const both = await Promise.all([1, 2].map(() => call("POST", "/api/deal_items", { deal_id: d.id, slug: "1", quantity: 1 })));
	assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
	assert.match(both.find((r) => r.status === 409).body.error, /^Недостатньо товару на складі/);
	assert.deepEqual([await stockOf("1"), await rows("SELECT quantity, taken FROM deal_items WHERE deal_id = " + d.id + " ORDER BY id")], [0, [{ quantity: 4, taken: 4 }, { quantity: 1, taken: 1 }]]);
	assert.deepEqual(await rows("SELECT amount FROM deals WHERE id = " + d.id), await rows("SELECT SUM(quantity * unit_price_minor) / 100.0 AS amount FROM deal_items WHERE deal_id = " + d.id));
	// Порожнє замовлення вже не «Новий»: перша позиція списується, друга — теж і лише раз; у «Новому» склад не чіпається
	const before = await stockOf("01"), { body: e } = await call("POST", "/api/deals", { title: "Порожнє", stage: "contacted" });
	for (const quantity of [1, 2]) assert.equal((await call("POST", "/api/deal_items", { deal_id: e.id, slug: "01", quantity })).status, 201);
	assert.deepEqual([await stockOf("01"), (await rows("SELECT SUM(taken) AS n FROM deal_items WHERE deal_id = " + e.id))[0].n], [before - 3, 3]);
	const { body: n } = await call("POST", "/api/deals", { title: "Нове" });
	assert.equal((await call("POST", "/api/deal_items", { deal_id: n.id, slug: "01", quantity: 1 })).status, 201);
	assert.deepEqual([await stockOf("01"), (await rows("SELECT stock_applied FROM deals WHERE id = " + n.id))[0].stock_applied], [before - 3, 0]);
	await call("PUT", "/api/deals/" + e.id, { stage: "lost" });
	assert.equal(await stockOf("01"), before);
});

/* ---------- перевірка полів ---------- */
test("хибні числа й порожні обовʼязкові поля: 400 українською, у базі нічого не змінилося", async () => {
	const { id } = (await call("POST", "/api/deals", { title: "Перевірка", amount: 10 })).body;
	const p = (await call("POST", "/api/products", { name: "Перевірка", price_minor: 100, stock: 9 })).body;
	const i = (await call("POST", "/api/deal_items", { deal_id: id, slug: p.slug })).body; // порожні кількість і ціна — 1 шт. зі складу
	assert.deepEqual([i.quantity, i.unit_price_minor], [1, 100]);
	const state = () => Promise.all(["deals", "products", "deal_items", "contacts", "activities", "companies"].map((t) => rows("SELECT * FROM " + t)));
	const before = await state();
	for (const [method, path, body, text] of [
		["POST", "deals", { title: "x", amount: -100 }, "Сума"], ["PUT", "deals/" + id, { amount: "-0.01" }, "Сума"], ["PUT", "deals/" + id, { amount: "сто" }, "Сума"],
		["POST", "deals", { title: "x", items: [{ slug: p.slug, quantity: 1.5 }] }, "Кількість"], ["POST", "deals", { title: "x", items: [{ slug: p.slug, unit_price_minor: -1 }] }, "Ціна"],
		["POST", "deal_items", { deal_id: id, slug: p.slug, quantity: 0 }, "Кількість"],
		...[1.5, 0, -2, "", null, "багато"].map((quantity) => ["PUT", "deal_items/" + i.id, { quantity }, "Кількість"]),
		["PUT", "deal_items/" + i.id, { unit_price_minor: null }, "Ціна"],
		["PUT", "products/" + p.id, { stock: -3 }, "Залишок"], ["PUT", "products/" + p.id, { stock: 2.5 }, "Залишок"], ["PUT", "products/" + p.id, { min_stock: -1 }, "Мінімальний"], ["PUT", "products/" + p.id, { price_minor: -5 }, "Ціна"],
		...["", null].map((price_minor) => ["PUT", "products/" + p.id, { price_minor }, "Ціна"]),
		["POST", "deals", { amount: 1 }, "назву замовлення"], ["PUT", "deals/" + id, { title: "  " }, "назву замовлення"],
		["POST", "contacts", { phone: "0990001122" }, "імʼя"], ["POST", "activities", { subject: "" }, "тему"], ["POST", "companies", { name: null }, "назву компанії"],
		["PUT", "deals/" + id, { contact_id: 987654 }, "вже немає"], ["PUT", "deals/" + id, { stage: "" }, "обовʼязкові"],
		["PUT", "deals/" + id, { close_date: "31 лютого" }, "Дата закриття"], ["PUT", "deals/" + id, { close_date: "2026-02-31" }, "Дата закриття"],
		["POST", "contacts", { first_name: { a: 1 } }, "Некоректний запит"], ["PUT", "deals/" + id, { title: ["x"] }, "Некоректний запит"], ["POST", "contacts", { first_name: "x", status: "vip" }, "статусу контакту"],
	]) {
		const r = await call(method, "/api/" + path, body);
		assert.deepEqual([r.status, r.body.error.includes(text), /[a-z]/i.test(r.body.error)], [400, true, false], method + " " + path + " " + JSON.stringify(body) + " → " + r.text);
	}
	assert.deepEqual(await state(), before);
	assert.equal((await call("GET", "/api/deals/" + id)).body.title, "Перевірка", "один запис, а не весь список");
	const conv = (await rows("INSERT INTO conversations (channel, external_id) VALUES ('telegram', 'check') RETURNING id"))[0].id;
	for (const [path, body, method = "POST"] of [["shipments", { number: "20450000000099", deal_id: 987654 }], ["conversations/" + conv, { contact_id: 987654 }, "PUT"]]) {
		const r = await call(method, "/api/" + path, body);
		assert.deepEqual([r.status, /немає/.test(r.body.error)], [404, true], path + " → " + r.text);
	}
	assert.deepEqual([await rows("SELECT id FROM shipments WHERE number = '20450000000099'"), await rows("SELECT contact_id FROM conversations WHERE id = " + conv)], [[], [{ contact_id: null }]]);
	await run("DELETE FROM conversations WHERE id = " + conv);
	for (const [method, path, status] of [["GET", "/api/deals/987654", 404], ["GET", "/api/deals/abc", 404], ["GET", "/api/nothing", 404], ["PUT", "/api/deals/987654", 404], ["PUT", "/api/deals", 400], ["DELETE", "/api/settings", 405]]) {
		const r = await call(method, path, method === "PUT" ? { title: "x" } : undefined);
		assert.deepEqual([r.status, /[a-z]/i.test(r.body.error)], [status, false], r.text);
	}
	for (const [method, path, body, status] of [["GET", "/api/stages/%E0%A4%A", undefined, 404], ["POST", "/api/deals", { title: "x", items: [{ name: "x", unit_price_minor: 9e18 }] }, 400], ["PUT", "/api/products/" + p.id, { price_minor: 9e18 }, 400],
		["PUT", "/api/settings", { services_name: { a: 1 } }, 400], ["PUT", "/api/settings", { list_limit: "-5" }, 400], ["PUT", "/api/settings", { list_limit: "" }, 400]]) {
		const r = await call(method, path, body);
		assert.deepEqual([r.status, /[a-z]/i.test(r.body.error)], [status, false], path + " " + JSON.stringify(body) + " → " + r.text);
	}
	assert.equal((await call("PUT", "/api/settings", { list_limit: "all" })).status, 200);
	assert.equal((await call("PUT", "/api/settings", { list_limit: "500" })).status, 200);
	assert.equal((await call("PUT", "/api/products/" + p.id, { stock: "" })).body.stock, 0); // порожній залишок у формі — 0
	assert.equal((await call("PUT", "/api/products/" + p.id, { price_minor: 0 })).body.price_minor, 0, "безплатний товар — лише вписаним нулем");
});

test("поллер із since: лише змінені записи; без нього й без змін — нічого", async () => {
	const p = (await call("GET", "/api/poll")).body;
	assert.equal(p.changes, null);
	const from = (x) => "/api/poll?since=" + x.last_change_id + "&deal=" + x.last_deal_id + "&note=" + x.last_note_id;
	assert.equal((await call("GET", from(p))).body.changes, null);
	const a = (await call("POST", "/api/deals", { title: "Зміна", amount: 1 })).body;
	const c = (await call("GET", from(p))).body;
	assert.deepEqual([c.changes.ids.deals, c.changes.rows.deals.map((d) => d.id), c.changes.lists, c.changes.settings], [[a.id], [a.id], [], false]);
	await call("DELETE", "/api/deals/" + a.id);
	const d = (await call("GET", from(c))).body.changes;
	assert.deepEqual([d.ids.deals, d.rows.deals, d.rows.deal_items], [[a.id], [], []]);
	await run("INSERT INTO deals (title) VALUES ('З сайту')"); // замовлення вже є, а запису в журналі ще немає
	assert.equal((await call("GET", from(c))).body.changes.rows.deals[0].title, "З сайту");
});
