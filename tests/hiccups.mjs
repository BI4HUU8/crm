/*
 * Збої бази й одночасні дії на сервері: повідомлення клієнта, відповідь йому, налаштування, статус замовлення.
 *
 *   node --test tests/hiccups.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { d1, limiter, context, network, fresh } from "./worker-env.mjs";
import { SignJWT, exportJWK, generateKeyPair } from "jose";

const TEAM = "https://team.cloudflareaccess.com", keys = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(keys.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const jwt = await new SignJWT({ email: "owner@example.com" }).setProtectedHeader({ alg: "RS256", kid: "k1" }).setIssuer(TEAM).setAudience(["aud"]).setIssuedAt().setExpirationTime("1h").sign(keys.privateKey);
const LOST = "D1_ERROR: Network connection lost", SETTINGS = "SELECT key, value FROM settings";
let sent = []; // що пішло в Telegram
network.net = (url, init) => url.host === "team.cloudflareaccess.com" ? Response.json({ keys: [jwk] })
	: url.host === "api.telegram.org" ? (sent.push(JSON.parse(init.body).text), Response.json({ ok: true, result: { message_id: sent.length, date: 1 } })) : null;

/* hook(sql, пакет) — перед кожним запитом чи пакетом: кинути помилку або щось устигнути */
async function crm() {
	const DB = d1(), copy = await fresh("worker.js"), env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: "aud", DB, API_LIMIT: limiter(1e9) }, s = { hook: null };
	const { prepare, batch } = DB, watch = (st) => {
		const bind = st.bind.bind(st);
		st.bind = (...a) => watch(bind(...a));
		for (const k of ["all", "first", "run"]) { const real = st[k].bind(st); st[k] = async () => { await s.hook?.([st.sql]); return real(); }; }
		return st;
	};
	DB.prepare = (sql) => watch(prepare(sql));
	DB.batch = async (list) => { await s.hook?.(list.map((x) => x.sql)); return batch(list); };
	const fetched = async (path, init) => { const ctx = context(), res = await copy.default.fetch(new Request("https://crm.test" + path, init), env, ctx), text = await res.text(); await ctx.settle(); return { status: res.status, text }; };
	const api = async (method, path, body) => { const r = await fetched("/api" + path, { method, headers: { "cf-access-jwt-assertion": jwt }, body: body && JSON.stringify(body) }); return { status: r.status, body: JSON.parse(r.text) }; };
	const rows = async (sql) => batch([prepare(sql)]).then(([r]) => r.results);
	await api("GET", "/shell");
	await batch(["('tgc_token', '1:A')", "('tgc_secret', 'sss')", "('tg_token', '2:B')", "('tg_chat_id', '5')"].map((v) => prepare("INSERT INTO settings (key, value) VALUES " + v)));
	sent = [];
	const say = (message_id, text) => fetched("/webhook/telegram", { method: "POST", headers: { "x-telegram-bot-api-secret-token": "sss" }, body: JSON.stringify({ message: { message_id, date: 1, text, chat: { id: 88, type: "private" }, from: { id: 88, first_name: "Оля" } } }) });
	const once = (when, act) => { s.hook = async (list) => { if (!list.some((q) => q.includes(when))) return; s.hook = null; await act?.(); if (!act) throw new Error(LOST); }; };
	return Object.assign(s, { api, rows, say, once, copy, env, made: async (path, body) => { const r = await api("POST", path, body); assert.equal(r.status, 201, JSON.stringify(r.body)); return r.body; } });
}

test("база збилася, доки записувалось повідомлення клієнта: повтор вебхука показує його, а не губить; ще один повтор — не дубль", async () => {
	const s = await crm(), conv = async () => (await s.rows("SELECT unread, last_message, last_in_at IS NOT NULL AS came, (SELECT COUNT(*) FROM messages) AS n FROM conversations"))[0];
	for (const [i, when] of ["INSERT OR IGNORE INTO messages", "unread=unread+1"].entries()) {
		sent = [];
		s.once(when);
		assert.equal((await s.say(i + 1, "Питання " + i)).status, 500, "Telegram надішле ще раз");
		assert.deepEqual([(await conv()).n, sent], [i, []]);
		assert.equal((await s.say(i + 1, "Питання " + i)).status, 200);
		assert.deepEqual(await conv(), { unread: i + 1, last_message: "Питання " + i, came: 1, n: i + 1 });
		assert.equal(sent.length, 1, "власнику повідомлено");
		await s.say(i + 1, "Питання " + i);
		assert.deepEqual([(await conv()).unread, (await conv()).n, sent.length], [i + 1, i + 1, 1]);
	}
});

test("фото й файл від клієнта: у списку розмов і в сповіщенні — словами, а не «image»", async () => {
	const s = await crm(), from = { id: 88, first_name: "Оля" }, chat = { id: 88, type: "private" };
	for (const [i, [body, word]] of [[{ photo: [{ file_id: "a".repeat(20) }] }, "фото"], [{ document: { file_id: "b".repeat(20), file_name: "чек.pdf" } }, "файл"], [{ video: { file_id: "c".repeat(20) } }, "відео"]].entries()) {
		sent = [];
		const res = await s.copy.default.fetch(new Request("https://crm.test/webhook/telegram", { method: "POST", headers: { "x-telegram-bot-api-secret-token": "sss" }, body: JSON.stringify({ message: { message_id: i + 1, date: 1, chat, from, ...body } }) }), s.env, { waitUntil: (p) => p });
		assert.equal(res.status, 200);
		assert.equal((await s.rows("SELECT last_message FROM conversations"))[0].last_message, "📎 " + word);
	}
	assert.deepEqual((await s.rows("SELECT attachments FROM messages ORDER BY id")).map((m) => JSON.parse(m.attachments)[0].type), ["image", "file", "video"], "у базі — як було: за ними листування показує фото");
});

test("клієнт надіслав те, чого CRM не показує: видно, що саме, а не порожнє місце; закріплене повідомлення — не лист", async () => {
	const s = await crm(), from = { id: 88, first_name: "Оля" }, chat = { id: 88, type: "private" }, seen = [];
	const post = async (path, headers, raw) => { const ctx = context(), res = await s.copy.default.fetch(new Request("https://crm.test/webhook/" + path, { method: "POST", headers, body: raw }), s.env, ctx); await ctx.settle(); assert.equal(res.status, 200); };
	const last = async () => (await s.rows("SELECT text, (SELECT last_message FROM conversations WHERE id = conversation_id) AS list FROM messages ORDER BY id DESC LIMIT 1"))[0];
	for (const [i, body] of [{ poll: { question: "Коли?" } }, { dice: { emoji: "🎯", value: 1 } }, { story: { id: 1 } }, { checklist: {} }].entries()) {
		sent = [];
		await post("telegram", { "x-telegram-bot-api-secret-token": "sss" }, JSON.stringify({ message: { message_id: i + 1, date: 1, chat, from, ...body } }));
		const { text, list } = await last();
		assert.ok(text && list === text && sent.length === 1 && sent[0].endsWith("\n" + text), JSON.stringify([text, list, sent]));
		seen.push(text);
	}
	assert.deepEqual(seen, ["📊 Коли?", "🎯", "[історія Telegram]", "[повідомлення, якого CRM не показує]"]);
	sent = [];
	for (const body of [{ pinned_message: { message_id: 1 } }, { message_auto_delete_timer_changed: { message_auto_delete_time: 86400 } }]) await post("telegram", { "x-telegram-bot-api-secret-token": "sss" }, JSON.stringify({ message: { message_id: 50, date: 1, chat, from, ...body } }));
	assert.deepEqual([sent, (await s.rows("SELECT unread FROM conversations"))[0].unread], [[], 4], "службове не дзвонить і непрочитаним не стає");

	// Instagram сам не передає зникомих фото й опитувань — каже лише, що повідомлення було
	await s.rows("INSERT INTO settings (key, value) VALUES ('ig_app_secret', 'sec')");
	const ig = async (message, me = false) => {
		const raw = JSON.stringify({ object: "instagram", entry: [{ id: "1", messaging: [{ sender: { id: me ? "1" : "77" }, recipient: { id: me ? "77" : "1" }, message }] }] });
		const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("sec"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
		await post("instagram", { "x-hub-signature-256": "sha256=" + Buffer.from(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw))).toString("hex") }, raw);
	};
	await ig({ mid: "a", is_unsupported: true });
	assert.match((await last()).text, /Instagram не передає/);
	assert.equal(sent.length, 1, "власник дізнався");
	await ig({ mid: "b", is_unsupported: true, is_echo: true }, true);
	await ig({ mid: "a", is_deleted: true });
	assert.equal((await s.rows("SELECT COUNT(*) AS n FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE c.channel = 'instagram'"))[0].n, 1, "власне й видалене — ні");
});

test("відповідь клієнту пішла, а в базу не записалась: не помилка, а застереження; на мить — записується з другого разу", async () => {
	const s = await crm();
	await s.say(1, "Питання");
	sent = [];
	s.once("INSERT OR IGNORE INTO messages");
	assert.deepEqual(await s.api("POST", "/conversations/1/messages", { text: "Так, є" }), { status: 201, body: { ok: true } });
	assert.deepEqual(await s.rows("SELECT text FROM messages WHERE direction = 'out'"), [{ text: "Так, є" }]);
	s.hook = (list) => { if (list.some((q) => q.includes("INSERT OR IGNORE INTO messages"))) throw new Error(LOST); };
	assert.deepEqual(await s.api("POST", "/conversations/1/messages", { text: "Відправили" }), { status: 201, body: { ok: true, unsaved: true } });
	s.hook = null;
	assert.deepEqual(sent, ["Так, є", "Відправили"], "кожну — один раз");
	await s.rows("DELETE FROM settings WHERE key = 'tgc_token'");
	assert.equal((await s.api("POST", "/conversations/1/messages", { text: "Не піде" })).status, 502, "не пішло — помилка");
});

test("налаштування не прочитались: помилка, а не стандартні статуси; власні не затираються, продане не йде на склад", async () => {
	const s = await crm(), own = (await s.api("POST", "/stages", { label: "Віддано", closed: true })).body.stages.find((x) => x.label === "Віддано").key;
	const p = await s.made("/products", { name: "Фара", price_minor: 100, stock: 5 }), d = await s.made("/deals", { title: "A", stage: own, items: [{ slug: p.slug, quantity: 2 }] });
	const was = await s.rows("SELECT * FROM settings ORDER BY key");
	for (const [method, path, body] of [["GET", "/shell"], ["GET", "/settings"], ["DELETE", "/stages/contacted"], ["DELETE", "/deals/" + d.id], ["PUT", "/settings", { companies: "1" }], ["GET", "/reports"], ["GET", "/messengers"]]) {
		s.once(SETTINGS);
		assert.equal((await s.api(method, path, body)).status, 500, method + " " + path);
	}
	assert.deepEqual(await s.rows("SELECT * FROM settings ORDER BY key"), was);
	assert.deepEqual(await s.rows("SELECT stock, (SELECT stage FROM deals) AS stage FROM products"), [{ stock: 3, stage: own }]);
	assert.equal((await s.api("DELETE", "/deals/" + d.id)).status, 200);
	assert.equal((await s.rows("SELECT stock FROM products"))[0].stock, 3, "віддане клієнтові на склад не повертається");
});

test("налаштування збережено, а перечитати не вдалося: відповідь — зі збереженим", async () => {
	const s = await crm();
	let n = 0;
	s.hook = ([q]) => { if (q === SETTINGS && ++n === 2) throw new Error(LOST); };
	const r = await s.api("PUT", "/settings", { companies: "1", viber_phone: "380500000000" });
	assert.deepEqual([r.status, r.body.companies, r.body.viber_phone, r.body.tg_chat_id, r.body.tg_token, r.body.tg_token_set], [200, "1", "380500000000", "5", undefined, "1"]);
});

test("замовлення й спроба зламу приймаються і без налаштувань; сповіщення пробує двічі й каже справжню причину", async () => {
	const s = await crm(), p = await s.made("/products", { name: "Фара", price_minor: 100, stock: 5 }), ctx = context(), site = new s.copy.Orders(ctx, s.env);
	const order = { orderRef: "r1", name: "Оля", phone: "0671234567", email: null, city: null, branch: null, delivery: null, payMethod: null, notes: "", consent: "x", items: [{ crmId: p.slug, quantity: 1, fullSlug: "/a", name: "Фара", clientPriceMinor: 100 }] };
	s.once(SETTINGS);
	const r = await site.place(order);
	assert.deepEqual([r.status, r.body.chat], [201, null]);
	await ctx.settle();
	assert.match(sent.join(), /Нове замовлення/);
	s.hook = ([q]) => { if (q === SETTINGS) throw new Error(LOST); };
	assert.deepEqual([(await site.place(order)).body.duplicate, (await site.place({ ...order, orderRef: "r2" })).status], [true, 201]);
	await site.attack({ ip: "192.0.2.9", form: "order", fragment: "' OR 1=1" });
	await ctx.settle();
	s.hook = null;
	assert.equal((await s.rows("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'attack'"))[0].n, 1);
	assert.match((await s.rows("SELECT value FROM settings WHERE key = 'tg_fail'"))[0].value, /налаштування Telegram не прочитано/);
});

test("дві зміни статусу водночас: друга дізнається про першу, а склад відповідає статусу", async () => {
	const s = await crm(), p = await s.made("/products", { name: "Фара", price_minor: 100, stock: 100 });
	for (const from of ["new", "contacted", "won", "lost"]) for (const first of ["new", "contacted", "won", "lost"]) for (const then of ["new", "contacted", "won", "lost"]) {
		if (first === from || then === from) continue;
		const why = `${from}: ${first}, тоді ${then}`, d = await s.made("/deals", { title: "A", stage: from, items: [{ slug: p.slug, quantity: 2 }] }), put = (stage) => s.api("PUT", "/deals/" + d.id, { stage, was: { stage: from } });
		s.once("UPDATE deals SET stage", () => put(first)); // перша встигає між читанням і записом другої
		const r = await put(then), [now] = await s.rows("SELECT d.stage, d.stock_applied, i.taken, p.stock FROM deals d JOIN deal_items i ON i.deal_id = d.id JOIN products p ON p.slug = i.slug WHERE d.id = " + d.id), out = ["contacted", "won"].includes(first);
		assert.deepEqual([r.status, r.body.changed, r.body.now, now], [409, "stage", first, { stage: first, stock_applied: out ? 1 : 0, taken: out ? 2 : 0, stock: out ? 98 : 100 }], why);
		assert.equal((await s.api("PUT", "/deals/" + d.id, { stage: "new" })).status, 200);
		assert.deepEqual(await s.rows("SELECT stock FROM products"), [{ stock: 100 }], why);
		await s.api("DELETE", "/deals/" + d.id);
	}
	assert.deepEqual(await s.rows("SELECT * FROM stock_context"), []);
});

test("статус той самий, а товар списав інший запит, — перехід рахує від нинішнього; замовлення видалили — 404", async () => {
	const s = await crm(), p = await s.made("/products", { name: "Фара", price_minor: 100, stock: 10 }), d = await s.made("/deals", { title: "Порожнє", stage: "contacted" });
	s.once("UPDATE deals SET stage", () => s.api("POST", "/deal_items", { deal_id: d.id, slug: p.slug, quantity: 3 })); // перший товар списує замовлення
	assert.equal((await s.api("PUT", "/deals/" + d.id, { stage: "lost", lost_reason: "Дорого" })).status, 200);
	assert.deepEqual(await s.rows("SELECT stage, stock_applied, lost_reason, (SELECT stock FROM products) AS stock FROM deals"), [{ stage: "lost", stock_applied: 0, lost_reason: "Дорого", stock: 10 }]);
	s.once("UPDATE deals SET stage", () => s.api("DELETE", "/deals/" + d.id));
	assert.equal((await s.api("PUT", "/deals/" + d.id, { stage: "won" })).status, 404);
});

test("повернення скасовують, а замовлення саме відмовляють: зайвого зі складу не списано", async () => {
	const s = await crm(), p = await s.made("/products", { name: "Фара", price_minor: 100, stock: 10 }), d = await s.made("/deals", { title: "A", stage: "won", items: [{ slug: p.slug, quantity: 2 }] }), [i] = await s.rows("SELECT id FROM deal_items");
	const { returns: [r] } = await s.made("/deals/" + d.id + "/return", { items: [{ id: i.id, n: 1, was: 2 }], refund_minor: 0, reason: "Брак", restock: true });
	s.once("DELETE FROM deal_returns", () => s.api("PUT", "/deals/" + d.id, { stage: "lost" }));
	const no = await s.api("DELETE", "/deal_returns/" + r.id);
	assert.equal(no.status, 409);
	assert.match(no.body.error, /статус замовлення щойно змінили/);
	assert.deepEqual(await s.rows("SELECT stock, (SELECT COUNT(*) FROM deal_returns) AS n FROM products"), [{ stock: 10, n: 1 }]);
});

test("автоматичний статус (setDealStage), коли його саме змінюють: склад за останнім", async () => {
	const s = await crm(), { setDealStage } = await import("../stock.js"), p = await s.made("/products", { name: "Фара", price_minor: 100, stock: 10 }), d = await s.made("/deals", { title: "A", stage: "contacted", items: [{ slug: p.slug, quantity: 2 }] });
	s.once("UPDATE deals SET stage", () => s.api("PUT", "/deals/" + d.id, { stage: "new" }));
	assert.equal((await setDealStage(s.env, context(), d.id, "won")).stage, "won");
	assert.deepEqual(await s.rows("SELECT stage, stock_applied, (SELECT stock FROM products) AS stock FROM deals"), [{ stage: "won", stock_applied: 1, stock: 8 }]);
});

test("видалене в іншій вкладці: поллер каже, скільки записів лишилося; без видалення не рахує", async () => {
	const s = await crm(), d = await s.made("/deals", { title: "A", amount: 1 }), e = await s.made("/deals", { title: "B", amount: 1 }), tasks = [];
	for (let i = 0; i < 3; i++) tasks.push((await s.made("/activities", { subject: "Т" })).id);
	await s.made("/shipments", { deal_id: d.id, number: "20450000000001" });
	const at = async () => (await s.api("GET", "/poll")).body.last_change_id, since = async (n) => (await s.api("GET", `/poll?since=${n}&deal=${e.id}&note=0`)).body.changes;
	let from = await at();
	await s.api("PUT", "/deals/" + d.id, { title: "А2" });
	assert.equal((await since(from)).counts, undefined);
	from = await at();
	await s.api("DELETE", "/deals/" + d.id);
	await s.api("POST", "/activities/bulk", { ids: tasks.slice(0, 2), action: "delete" });
	assert.deepEqual((await since(from)).counts, { deals: 1, shipments: 0, activities: 1 });
});

test("статус видаляють, а в іншій вкладці саме додали новий: новий лишається, замовлення видаленого переходять", async () => {
	const s = await crm(), add = async (label) => { const r = await s.api("POST", "/stages", { label }); return r.body.stages.find((x) => x.label === label).key; };
	const gone = await add("Зайвий"), deal = await s.made("/deals", { title: "Фара", amount: 100, stage: gone });
	s.once("SELECT COUNT(*) AS orders FROM deals WHERE stage = ?", () => add("Новенький"));
	const r = await s.api("DELETE", "/stages/" + gone), labels = JSON.parse((await s.rows("SELECT value FROM settings WHERE key = 'stages'"))[0].value).map((x) => x.label);
	assert.deepEqual([r.status, r.body.moved, labels.includes("Новенький"), labels.includes("Зайвий")], [200, 1, true, false], labels.join());
	assert.deepEqual([(await s.rows("SELECT stage FROM deals WHERE id = " + deal.id))[0].stage, (await s.rows("SELECT COUNT(*) AS n FROM stock_context"))[0].n], ["new", 0]);
	assert.equal((await s.rows("SELECT COUNT(*) AS n FROM audit_log WHERE entity = 'deals' AND action = 'update'"))[0].n, 1, "відхилена спроба сліду не лишає");
});

test("новий токен Instagram — кнопка після замовлення не веде в чат попереднього акаунта, доки не натиснули «Перевірити»; той самий токен — на місці", async () => {
	const s = await crm();
	await s.rows("INSERT INTO settings (key, value) VALUES ('ig_token', 'IGAA1'), ('ig_username', 'old_shop'), ('ig_account_name', '@old_shop')");
	const name = async (body) => { const r = (await s.api("PUT", "/settings", body)).body; return [r.ig_username, r.ig_account_name].join(); };
	assert.equal(await name({ ig_token: "IGAA1" }), "old_shop,@old_shop");
	assert.equal(await name({ ig_app_secret: "x" }), "old_shop,@old_shop");
	assert.equal(await name({ ig_token: "IGAA2" }), ",");
});
