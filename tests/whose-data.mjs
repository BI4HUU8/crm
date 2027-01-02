/*
 * Чиї дані: адреса в контакті — з одного замовлення, а не складена з двох; видалення персональних даних не зачіпає посилки й листування іншого клієнта;
 * сповіщення про повідомлення з емодзі на межі обрізання; номер накладної, схожий на суму чи телефон у листуванні.
 *
 *   node --test tests/whose-data.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { d1, limiter, context, network, fresh } from "./worker-env.mjs";
import { SignJWT, exportJWK, generateKeyPair } from "jose";

const TEAM = "https://team.cloudflareaccess.com", keys = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(keys.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const jwt = await new SignJWT({ email: "owner@example.com" }).setProtectedHeader({ alg: "RS256", kid: "k1" }).setIssuer(TEAM).setAudience(["aud"]).setIssuedAt().setExpirationTime("1h").sign(keys.privateKey);
let sent = [], last = 0; // що пішло в Telegram; номер останнього повідомлення
network.net = (url, init) => url.host === "team.cloudflareaccess.com" ? Response.json({ keys: [jwk] })
	: url.host === "api.telegram.org" ? (sent.push(JSON.parse(init.body).text), Response.json({ ok: true, result: { message_id: ++last, date: 1 } })) : null;

async function crm() {
	const DB = d1(), copy = await fresh("worker.js"), env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: "aud", DB, API_LIMIT: limiter(1e9) };
	const fetched = async (path, init) => { const ctx = context(), res = await copy.default.fetch(new Request("https://crm.test" + path, init), env, ctx), text = await res.text(); await ctx.settle(); return { status: res.status, text }; };
	const api = async (method, path, body) => { const r = await fetched("/api" + path, { method, headers: { "cf-access-jwt-assertion": jwt }, body: body && JSON.stringify(body) }); return { status: r.status, body: JSON.parse(r.text) }; };
	const rows = async (sql) => (await DB.prepare(sql).all()).results;
	const made = async (path, body) => { const r = await api("POST", path, body); assert.equal(r.status, 201, JSON.stringify(r.body)); return r.body; };
	await api("GET", "/shell");
	await rows("INSERT INTO settings (key, value) VALUES ('tgc_token', '1:A'), ('tgc_secret', 'sss'), ('tg_token', '2:B'), ('tg_chat_id', '5')");
	const orders = new copy.Orders(context(), env);
	const say = (message_id, text) => fetched("/webhook/telegram", { method: "POST", headers: { "x-telegram-bot-api-secret-token": "sss" }, body: JSON.stringify({ message: { message_id, date: 1, text, chat: { id: 88, type: "private" }, from: { id: 88, first_name: "Оля" } } }) });
	const saved = async (id) => Object.values((await rows("SELECT delivery_city, delivery_warehouse, delivery_recipient, delivery_phone FROM contacts WHERE id = " + id))[0]);
	sent = [];
	return { api, rows, made, orders, say, saved };
}

test("замовлення із сайту: до міста з одного не дописується відділення з іншого, до чужого телефону — імʼя покупця", async () => {
	const s = await crm(), p = await s.made("/products", { name: "Фара", price_minor: 1000, stock: 9 });
	const order = async (o) => assert.equal((await s.orders.place({ orderRef: null, name: "Оля Коваль", firstName: "Оля", lastName: "Коваль", phone: "0671234567", email: null, city: null, branch: null, delivery: null, payMethod: null, notes: "", consent: "так",
		items: [{ crmId: p.slug, quantity: 1, fullSlug: null, name: "Фара", clientPriceMinor: 1000 }], ...o })).status, 201);
	await order({ city: "Київ" }); // курʼєром: відділення немає
	await order({ city: "Львів", branch: "Відділення №5" });
	assert.deepEqual(await s.saved(1), ["Київ", null, "Оля Коваль", "0671234567"]);
	const bare = await s.made("/contacts", { first_name: "Ян", phone: "0931112233", delivery_phone: "0509998877" });
	await order({ name: "Ян Лис", firstName: "Ян", lastName: "Лис", phone: "0931112233", city: "Львів", branch: "Відділення №5" });
	assert.deepEqual(await s.saved(bare.id), ["Львів", "Відділення №5", null, "0509998877"], "порожня адреса заповнюється, а чужий телефон без імені лишається як був");
});

test("обʼєднання контактів: адреса переходить цілою або йде в нотатки", async () => {
	const s = await crm(), two = async (phone, mine, his) => {
		const a = await s.made("/contacts", { first_name: "А", phone, ...mine }), b = await s.made("/contacts", { first_name: "А", phone, ...his, allow_duplicate: true });
		assert.equal((await s.api("POST", "/contacts/" + a.id + "/merge", { from: b.id })).status, 200);
		return [...(await s.saved(a.id)), (await s.rows("SELECT notes FROM contacts WHERE id = " + a.id))[0].notes];
	};
	const lviv = { delivery_city: "Львів", delivery_warehouse: "Відділення №5" };
	assert.deepEqual(await two("0661112233", { delivery_city: "Київ" }, lviv), ["Київ", null, null, null, "З контакту №2: Львів, Відділення №5"]);
	assert.deepEqual(await two("0661112244", {}, { ...lviv, delivery_phone: "0501112233" }), ["Львів", "Відділення №5", null, "0501112233", null]);
});

test("посилка: нове місто без відділення не лишає в контакті старого відділення; невказане не чіпає", async () => {
	const s = await crm(), c = await s.made("/contacts", { first_name: "К", phone: "0661112244", delivery_city: "Київ", delivery_warehouse: "Відділення №1", delivery_recipient: "Іван", delivery_phone: "0661112244" });
	const d = await s.made("/deals", { title: "x", amount: 1, contact_id: c.id }), ship = (number, o) => s.made("/shipments", { deal_id: d.id, contact_id: c.id, number, ...o });
	await ship("20450000000001", { city: "Львів", warehouse: "" });
	assert.deepEqual(await s.saved(c.id), ["Львів", null, "Іван", "0661112244"]);
	await ship("20450000000002", { recipient: "Петро", phone: "" });
	assert.deepEqual(await s.saved(c.id), ["Львів", null, "Петро", null]);
});

test("видалення даних: посилка замовлення, переведеного на іншого клієнта, лишається; нічия посилка — стирається", async () => {
	const s = await crm(), a = await s.made("/contacts", { first_name: "Старий", phone: "0671110001" }), b = await s.made("/contacts", { first_name: "Новий", phone: "0671110002" });
	const order = async (number, to) => {
		const d = await s.made("/deals", { title: "y", amount: 1, contact_id: a.id });
		await s.made("/shipments", { deal_id: d.id, contact_id: a.id, number, city: "Одеса", warehouse: "Відділення №9", recipient: "Хтось", phone: "0671110002" });
		await s.api("PUT", "/deals/" + d.id, { contact_id: to });
	};
	await order("20450000000001", b.id);
	await order("20450000000002", null);
	assert.deepEqual((await s.api("POST", "/contacts/" + a.id + "/erase")).body, { ok: true });
	assert.deepEqual(await s.rows("SELECT recipient, phone, city, warehouse FROM shipments ORDER BY id"), [{ recipient: "Хтось", phone: "0671110002", city: "Одеса", warehouse: "Відділення №9" }, { recipient: null, phone: null, city: null, warehouse: null }]);
});

test("видалення даних: розмова, привʼязана й до замовлення іншого клієнта, лишається, і про це сказано", async () => {
	const s = await crm();
	await s.say(1, "Питання");
	const order = async (phone) => { const c = await s.made("/contacts", { first_name: "М", phone }); return [c.id, (await s.made("/deals", { title: "m", amount: 1, contact_id: c.id, stage: "won", conversation_id: 1 })).id]; };
	const [a] = await order("0671110003"), [b, his] = await order("0671110004");
	assert.deepEqual((await s.api("POST", "/contacts/" + a + "/erase")).body, { ok: true, shared_deal: his });
	assert.deepEqual([await s.rows("SELECT conversation_id AS id FROM deals ORDER BY id"), (await s.rows("SELECT id FROM messages")).length], [[{ id: null }, { id: 1 }], 1]);
	assert.deepEqual((await s.api("POST", "/contacts/" + b + "/erase")).body, { ok: true }, "більше нічия — зникає");
	assert.deepEqual(await s.rows("SELECT id FROM conversations"), []);
});

test("довге повідомлення з емодзі на межі: сповіщення не розрізає його навпіл", async () => {
	const s = await crm();
	await s.say(1, "а".repeat(199) + "😀" + "б".repeat(298) + "😀 кінець");
	assert.equal(sent.length, 1);
	assert.ok(sent[0].isWellFormed() && sent[0].endsWith("😀 …"), sent[0].slice(-5));
	assert.equal((await s.rows("SELECT last_message FROM conversations"))[0].last_message, "а".repeat(199) + "😀");
});

test("накладна іншого перевізника: номер, схожий на частину суми чи телефону, клієнту надсилається, той самий — удруге ні", async () => {
	const s = await crm();
	await s.say(1, "Питання");
	const c = await s.made("/contacts", { first_name: "О", phone: "0671234567" });
	await s.api("PUT", "/conversations/1", { contact_id: c.id });
	await s.api("POST", "/conversations/1/messages", { text: "Сума 112345 грн, телефон 0671234567" });
	sent = [];
	const save = async (number) => (await s.made("/shipments", { deal_id: (await s.made("/deals", { title: "o", amount: 1, contact_id: c.id })).id, contact_id: c.id, number, carrier: "Delivery" })).client;
	assert.deepEqual(await save("12345"), { sent: true, channel: "telegram" });
	assert.ok(sent.some((t) => t.includes("Номер накладної: 12345")), sent.join("\n"));
	await s.rows("DELETE FROM shipments");
	assert.equal(await save("12345"), null, "цей номер клієнт уже має");
	assert.deepEqual(await save("AB-12/3"), { sent: true, channel: "telegram" });
});
