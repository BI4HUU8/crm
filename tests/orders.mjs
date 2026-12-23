/*
 * Що crm-public може зробити з базою через binding CRM_ORDERS (клас Orders у worker.js).
 *
 *   node --test tests/orders.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { d1, context, network } from "./worker-env.mjs";

const { Orders } = await import("../worker.js");
const DB = d1(), ctx = context(), orders = new Orders(ctx, { DB }), sent = [];
network.net = (url, init) => { sent.push(JSON.parse(init.body).text); return Response.json({ ok: true, result: {} }); };
await orders.catalog("GET", "", ""); // перший виклик мігрує базу
await DB.prepare("INSERT INTO products (slug, name, price_minor, stock, min_stock, track) VALUES ('1', 'Фара', 150050, 5, 1, 1)").run();
await DB.prepare("INSERT INTO settings (key, value) VALUES ('tg_token', '1:a'), ('tg_chat_id', '5')").run();

const rows = async (sql) => (await DB.prepare(sql).all()).results;
const order = (x) => ({
	orderRef: null, name: "Іван Петренко", phone: "0671234567", email: null, city: null, branch: null, delivery: "{}", payMethod: null,
	notes: "Website order", consent: "Згоден", checkPrices: false, ...x,
	items: [{ crmId: "1", quantity: 1, fullSlug: null, name: "Фара", clientPriceMinor: 0, ...x?.item }],
});

test("назовні — лише чотири вузькі методи, без бази й довільних запитів", () => {
	assert.deepEqual(Object.getOwnPropertyNames(Orders.prototype).sort(), ["catalog", "constructor", "created", "message", "place"]);
});

test("замовлення: ціна зі складу, журнал і Telegram — від CRM, склад не змінюється", async () => {
	const { status, body, ...rest } = await orders.place(order({ orderRef: "A1", item: { quantity: 2, clientPriceMinor: 1 } }));
	await ctx.settle();
	assert.deepEqual([status, body.amountMinor, rest], [201, 300100, {}]);
	assert.deepEqual(await rows("SELECT amount, stage, consent_text FROM deals"), [{ amount: 3001, stage: "new", consent_text: "Згоден" }]);
	assert.deepEqual(await rows("SELECT actor, action, entity FROM audit_log"), [{ actor: "Сайт", action: "create", entity: "deals" }]);
	assert.deepEqual(await rows("SELECT stock FROM products"), [{ stock: 5 }]);
	assert.equal(sent.length, 1);
});

test("той самий orderId — без дубля, навіть коли запити одночасні", async () => {
	assert.equal((await orders.place(order({ orderRef: "A1" }))).body.duplicate, true);
	const both = await Promise.all([orders.place(order({ orderRef: "B1" })), orders.place(order({ orderRef: "B1" }))]);
	assert.deepEqual(both.map((r) => r.status).sort(), [200, 201]);
	assert.deepEqual(await rows("SELECT COUNT(*) AS n FROM deals"), [{ n: 2 }]);
});

test("немає товару, залишку або змінилась ціна — 409 і нічого не записано", async () => {
	assert.deepEqual((await orders.place(order({ item: { crmId: "9' OR 1=1 --" } }))).body.unknown_items, ["9' OR 1=1 --"]);
	assert.deepEqual((await orders.place(order({ item: { quantity: 6 } }))).body.out_of_stock, [{ crmId: "1", available: 5 }]);
	assert.deepEqual((await orders.place(order({ checkPrices: true, item: { clientPriceMinor: 5 } }))).body.price_changed, [{ index: 0, crmId: "1", unitPriceMinor: 150050 }]);
	assert.deepEqual(await rows("SELECT COUNT(*) AS n FROM deals"), [{ n: 2 }]);
});

test("чужий номер телефону не переписує збережений контакт", async () => {
	await orders.place(order({ name: "Хтось Інший", phone: "+38 (067) 123-45-67", email: "x@y.ua" }));
	assert.deepEqual(await rows("SELECT first_name, email FROM contacts"), [{ first_name: "Іван", email: "x@y.ua" }]);
});

test("повідомлення з форми — контакт і завдання", async () => {
	const { status, body } = await orders.message({ name: "Оля", email: "a@b.co", phone: null, subject: "Тема", notes: "Привіт", details: "Привіт\nЗгода" });
	assert.equal(status, 201);
	assert.deepEqual(await rows("SELECT subject, notes, contact_id FROM activities"), [{ subject: "Тема", notes: "Привіт\nЗгода", contact_id: body.contact_id }]);
});

test("склад за токеном: залишок лише за збігом, зміна — в журналі", async () => {
	const save = (p) => orders.catalog("POST", "", JSON.stringify({ products: [{ slug: "1", name: "Фара", price_minor: 100, ...p }] }));
	assert.deepEqual((await save({ stock: 9, expected_stock: 4 })).body.conflicts, [{ slug: "1", expected: 4, actual: 5 }]);
	assert.equal((await save({ stock: 4, expected_stock: 5 })).body.products[0].stock, 4);
	assert.deepEqual((await orders.catalog("GET", "?slugs=1", "")).body.products.map((p) => p.stock), [4]);
	assert.equal((await orders.catalog("POST", "", "не json")).status, 400);
	await ctx.settle();
	assert.deepEqual((await rows("SELECT actor FROM audit_log WHERE action = 'sync'")).map((r) => r.actor), ["Токен складу", "Токен складу"]);
});
