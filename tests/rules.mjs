/*
 * Правила CRM, які рахує сервер: порядок і завершальні статуси, обʼєднання контактів і що лишиться без контакта, історія клієнта,
 * CSV лише вибраних замовлень, колишні ID товарів, нагадування про завдання, остання невдала спроба Telegram.
 *
 *   node --test tests/rules.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { d1, limiter, context, network } from "./worker-env.mjs";
import { SignJWT, exportJWK, generateKeyPair } from "jose";

const crm = (await import("../worker.js")).default;
const { remindTasks } = await import("../tasks.js");
const TEAM = "https://team.cloudflareaccess.com", HOST = "https://crm.test";
const keys = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(keys.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const jwt = await new SignJWT({ email: "owner@example.com" }).setProtectedHeader({ alg: "RS256", kid: "k1" })
	.setIssuer(TEAM).setAudience(["aud"]).setIssuedAt().setExpirationTime("1h").sign(keys.privateKey);
const DB = d1(), env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: "aud", PUBLIC_ORIGIN: "https://pub.test", NOVA_POSHTA: "later", DB, API_LIMIT: limiter(1e9) };
let sent = [], down = false;
network.net = async (url, init) => {
	if (url.host === "team.cloudflareaccess.com") return Response.json({ keys: [jwk] });
	if (url.host !== "api.telegram.org") return null;
	if (down) return Response.json({ ok: false, description: "chat not found" }, { status: 400 });
	sent.push(JSON.parse(init.body).text);
	return Response.json({ ok: true, result: { message_id: 1 } });
};
async function call(method, path, body) {
	const ctx = context();
	const res = await crm.fetch(new Request(HOST + path, { method, headers: { "cf-access-jwt-assertion": jwt, "cf-connecting-ip": "192.0.2.1" }, body: body && JSON.stringify(body) }), env, ctx);
	const text = await res.text();
	await ctx.settle();
	return { status: res.status, text, body: /^[[{]/.test(text) ? JSON.parse(text) : null };
}
const rows = async (sql) => (await DB.prepare(sql).all()).results;
const made = async (path, body) => { const r = await call("POST", path, body); assert.ok(r.status < 300, path + ": " + r.text); return r.body; };
await call("GET", "/api/shell");

test("новий статус стає перед завершальними, завершальний — перед «Відмовлено»; порядок міняється", async () => {
	const names = (r) => r.body.stages.map((s) => s.label).join();
	await call("POST", "/api/stages", { label: "Пакуємо" });
	const r = await call("POST", "/api/stages", { label: "Повернено", closed: true });
	assert.equal(names(r), "Новий,Обговорення,Пакування,Відправлені,Пакуємо,Виконані,Повернено,Відмовлено");
	const key = r.body.stages.find((s) => s.label === "Пакуємо").key;
	assert.equal(names(await call("PUT", "/api/stages/" + key, { move: -1 })), "Новий,Обговорення,Пакування,Пакуємо,Відправлені,Виконані,Повернено,Відмовлено");
	assert.equal(names(await call("PUT", "/api/stages/new", { move: -1 })).startsWith("Новий,Обговорення"), true, "вище першого — нікуди");
	assert.deepEqual([(await call("PUT", "/api/stages/" + key, { move: 5 })).status, (await call("PUT", "/api/stages/nema", { move: 1 })).status], [400, 404]);
	const s = (await rows("SELECT value FROM settings WHERE key = 'stages'"))[0].value;
	assert.deepEqual(JSON.parse(s).find((x) => x.key === key), { key, label: "Пакуємо", menu: false, closed: false }, "пересування нічого в статусі не міняє");
});

test("власний завершальний статус — «Виконано» у звіті й у CSV контактів, а не «У роботі»", async () => {
	const back = JSON.parse((await rows("SELECT value FROM settings WHERE key = 'stages'"))[0].value).find((s) => s.label === "Повернено").key;
	const c = await made("/api/contacts", { first_name: "Ганна", phone: "0931112233" });
	for (const [stage, amount] of [["won", 100], [back, 20], ["lost", 3], ["new", 4]]) await made("/api/deals", { title: stage, amount, contact_id: c.id, stage });
	const { totals } = (await call("GET", "/api/reports")).body;
	assert.deepEqual([totals.won_count, totals.won_sum, totals.open_count, totals.open_sum, totals.lost_count], [2, 120, 1, 4, 1]);
	const line = (await call("GET", "/api/export?resource=contacts")).text.split("\r\n").find((l) => l.includes("Ганна"));
	assert.ok(/[;,]"?4"?[;,]"?2"?[;,]"?1"?[;,]/.test(line), line);
});

test("CSV лише вибраних замовлень: ті самі колонки, решти немає, у журналі один запис", async () => {
	const ids = (await rows("SELECT id FROM deals ORDER BY id LIMIT 2")).map((d) => d.id);
	const before = (await rows("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'export'"))[0].n;
	const csv = await call("POST", "/api/export?resource=deals", { ids }), more = await call("POST", "/api/export?resource=deals&after=1", { ids: [ids[0]] });
	const all = await call("GET", "/api/export?resource=deals&all=1");
	assert.equal(csv.text.split("\r\n")[0], all.text.split("\r\n")[0]);
	assert.deepEqual([csv.text.trim().split("\r\n").length, more.text.trim().split("\r\n").length], [3, 1], "друга частина — без шапки");
	assert.equal((await rows("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'export'"))[0].n, before + 2);
	assert.deepEqual((await rows("SELECT action, entity, entity_id FROM audit_log WHERE action = 'export' ORDER BY id LIMIT 1 OFFSET 1")), [{ action: "export", entity: "deals", entity_id: null }]);
	const bad = [{ ids: "1" }, { ids: ["1; DROP"] }, { ids: Array(5001).fill(1) }];
	for (const b of bad) assert.equal((await call("POST", "/api/export?resource=deals", b)).status, 400);
	assert.equal((await call("POST", "/api/export?resource=audit_log", { ids: [1] })).status, 404);
});

test("CSV вибраного — і для контактів, посилок і товарів", async () => {
	const d = await made("/api/deals", { title: "Для посилок", amount: 1 });
	for (const n of ["31", "32", "33"]) {
		await made("/api/contacts", { first_name: "Вибір" + n });
		await made("/api/shipments", { deal_id: d.id, number: "204500000000" + n });
		await made("/api/products", { name: "Вибір" + n, slug: "v" + n, price_minor: 100 });
	}
	for (const [resource, where, name] of [["contacts", "first_name LIKE 'Вибір%'", "Вибір"], ["shipments", "number LIKE '2045000000003%'", "2045000000003"], ["products", "slug LIKE 'v3%'", "Вибір3"]]) {
		const ids = (await rows(`SELECT id FROM ${resource} WHERE ${where} ORDER BY id`)).map((r) => r.id).slice(1);
		const csv = (await call("POST", "/api/export?resource=" + resource, { ids })).text.trim().split("\r\n"), all = (await call("GET", "/api/export?resource=" + resource)).text.split("\r\n");
		assert.equal(ids.length, 2);
		assert.equal(csv.length, 3, resource);
		assert.equal(csv[0], all[0]);
		assert.ok(csv.slice(1).every((l) => l.includes(name) && all.includes(l)), csv.join("|"));
	}
});

test("запис змінили деінде: was не збігся — 409 із нинішнім, і так у кожному розділі", async () => {
	const c = await made("/api/contacts", { first_name: "Анна", notes: "перша" }), t = await made("/api/activities", { subject: "Т", due_date: "2026-12-24" }), p = await made("/api/products", { name: "П", slug: "w1", price_minor: 100, stock: 3 });
	for (const [path, k, was, now, mine] of [["contacts/" + c.id, "notes", "перша", "чужа", "моя"], ["activities/" + t.id, "due_date", "2026-12-24", "2026-12-25", "2026-12-26"], ["products/" + p.id, "price_minor", 100, 200, 300]]) {
		assert.equal((await call("PUT", "/api/" + path, { [k]: now })).status, 200);
		const no = await call("PUT", "/api/" + path, { [k]: mine, was: { [k]: was } });
		assert.deepEqual([no.status, no.body.changed, no.body.now], [409, k, now]);
		assert.equal((await call("PUT", "/api/" + path, { [k]: mine, was: { [k]: now } })).body[k], mine);
	}
});

test("дві посилки замовлення — обидва номери в CSV, а отримувач посилки без даних — із замовлення", async () => {
	const d = await made("/api/deals", { title: "Дві посилки", amount: 1, delivery: { name: "Олег Сом", phone: "0661112233", city: "Ніжин", branch: "Відділення №2" } });
	for (const number of ["20450000000011", "20450000000012"]) await made("/api/shipments", { deal_id: d.id, number });
	const line = (await call("POST", "/api/export?resource=deals", { ids: [d.id] })).text;
	assert.ok(line.includes("20450000000011, 20450000000012"), line);
	const ship = (await call("GET", "/api/export?resource=shipments")).text.split("\r\n").find((l) => l.includes("20450000000012"));
	for (const x of ["Олег Сом", "Ніжин", "Відділення №2"]) assert.ok(ship.includes(x), ship);
});

test("контакти з одним телефоном обʼєднуються: усе переходить, порожнє заповнюється, інше — в нотатки", async () => {
	const a = await made("/api/contacts", { first_name: "Оля", phone: "0671234567", status: "lead", notes: "Дзвонити зранку" });
	const b = await made("/api/contacts", { first_name: "Ольга", last_name: "Коваль", phone: "+38 067 123-45-67", email: "o@example.com", delivery_city: "Умань", status: "customer", allow_duplicate: true });
	const d = await made("/api/deals", { title: "Б", amount: 1, contact_id: b.id }), t = await made("/api/activities", { subject: "Т", contact_id: b.id });
	await DB.prepare("INSERT INTO conversations (channel, external_id, contact_id) VALUES ('telegram', '77', ?)").bind(b.id).run();
	assert.deepEqual((await call("GET", `/api/contacts/${a.id}/usage`)).body, { orders: 0, services: 0, nameless: [], same: [{ id: b.id, name: "Ольга Коваль" }] });
	const other = await made("/api/contacts", { first_name: "Чужий", phone: "0509998877" });
	assert.equal((await call("POST", `/api/contacts/${a.id}/merge`, { from: other.id })).status, 409, "різні телефони — різні люди");
	assert.deepEqual([(await call("POST", `/api/contacts/${a.id}/merge`, { from: a.id })).status, (await call("POST", `/api/contacts/${a.id}/merge`, { from: 9999 })).status], [400, 404]);
	const r = await call("POST", `/api/contacts/${a.id}/merge`, { from: b.id });
	assert.deepEqual([r.status, r.body.orders], [200, 1]);
	const [c] = await rows("SELECT first_name, last_name, email, delivery_city, status, notes FROM contacts WHERE id = " + a.id);
	assert.deepEqual({ ...c, notes: 0 }, { first_name: "Оля", last_name: "Коваль", email: "o@example.com", delivery_city: "Умань", status: "customer", notes: 0 });
	assert.ok(c.notes.startsWith("Дзвонити зранку") && c.notes.includes("Ольга Коваль"), c.notes);
	assert.deepEqual([await rows("SELECT id FROM contacts WHERE id = " + b.id), (await rows("SELECT contact_id FROM deals WHERE id = " + d.id))[0], (await rows("SELECT contact_id FROM activities WHERE id = " + t.id))[0], (await rows("SELECT contact_id FROM conversations"))[0]],
		[[], { contact_id: a.id }, { contact_id: a.id }, { contact_id: a.id }]);
	const log = await rows("SELECT action, entity, changes FROM audit_log ORDER BY id DESC LIMIT 1");
	assert.deepEqual(log, [{ action: "merge", entity: "contacts", changes: JSON.stringify({ contact_id: [b.id, a.id] }) }], "без імен і телефонів");
});

test("обʼєднання контактів: інша компанія — в нотатки, порожня — заповнюється, та сама — не повторюється", async () => {
	const firm = async (name) => (await made("/api/companies", { name })).id, A = await firm("Альфа"), B = await firm("Бета");
	const merged = async (phone, mine, his) => {
		const a = await made("/api/contacts", { first_name: "Ірина", phone, company_id: mine }), b = await made("/api/contacts", { first_name: "Ірина", phone, company_id: his, allow_duplicate: true });
		assert.equal((await call("POST", `/api/contacts/${a.id}/merge`, { from: b.id })).status, 200);
		const [c] = await rows("SELECT company_id, notes FROM contacts WHERE id = " + a.id);
		return [c.company_id, c.notes && c.notes.replace(String(b.id), "N")];
	};
	assert.deepEqual(await merged("0661110001", A, B), [A, "З контакту №N: компанія «Бета»"]);
	assert.deepEqual(await merged("0661110002", null, B), [B, null]);
	assert.deepEqual(await merged("0661110003", A, A), [A, null]);
	assert.deepEqual(await merged("0661110004", A, null), [A, null]);
});

test("що лишиться без контакта: лише замовлення без власних даних отримувача; історія — всі його замовлення", async () => {
	const c = await made("/api/contacts", { first_name: "Марко", phone: "0635554433" });
	const own = await made("/api/deals", { title: "Із сайту", amount: 1, contact_id: c.id, delivery: { name: "Марко", phone: "0635554433" } });
	const bare = await made("/api/deals", { title: "Із CRM", amount: 2, contact_id: c.id });
	assert.deepEqual((await call("GET", `/api/contacts/${c.id}/usage`)).body, { orders: 2, services: 0, nameless: [bare.id], same: [] });
	assert.deepEqual((await call("GET", `/api/deals?contact=${c.id}`)).body.map((d) => d.id), [bare.id, own.id]);
});

test("зміна ID товару в CRM: старий памʼятаємо, повернули назад — уже ні, товар видалили — теж", async () => {
	const p = await made("/api/products", { slug: "k-1", name: "Капот", price_minor: 100 });
	await call("PUT", "/api/products/" + p.id, { slug: "k-2" });
	await call("PUT", "/api/products/" + p.id, { slug: "k-3" });
	assert.deepEqual((await call("GET", "/api/catalog")).body.renamed, { "k-1": "k-3", "k-2": "k-3" });
	await call("PUT", "/api/products/" + p.id, { slug: "k-1" });
	assert.deepEqual((await call("GET", "/api/catalog")).body.renamed, { "k-2": "k-1", "k-3": "k-1" });
	await DB.prepare("PRAGMA foreign_keys = ON").run();
	await call("DELETE", "/api/products/" + p.id);
	assert.deepEqual((await call("GET", "/api/catalog")).body.renamed, {});
});

test("новий товар не отримує ID, який уже був в іншого: видаленого, перейменованого, проданого; від штрихкоду не рахуємо", async () => {
	const add = (more) => made("/api/products", { name: "Товар", price_minor: 100, ...more }), no = async () => Number((await add()).slug);
	const first = await add(), n = Number(first.slug);
	await call("DELETE", "/api/products/" + first.id); // ні замовлень, ні залишку: сайт його ще продає
	const second = await add({ stock: 2 });
	assert.equal(Number(second.slug), n + 1, "ID видаленого");
	await call("PUT", "/api/products/" + second.id, { slug: "BMP-1" });
	assert.equal(await no(), n + 2, "ID перейменованого");
	assert.equal((await call("GET", "/api/catalog")).body.renamed[second.slug], "BMP-1", "сайт і далі знаходить товар за старим ID");
	await call("DELETE", "/api/products/" + second.id); // разом із ним зникає й product_aliases
	assert.equal(await no(), n + 3);
	// Журнал дій зберігається рік: далі видалений товар памʼятають його замовлення
	await made("/api/deals", { title: "Давнє", items: [{ slug: String(n + 40), name: "Двері", quantity: 1, unit_price_minor: 1 }] });
	assert.equal(await no(), n + 41);
	await add({ slug: "4820000000017" });
	assert.equal(await no(), n + 42, "штрихкод — не черга");
	assert.deepEqual((await Promise.all([no(), no(), no()])).sort((a, b) => a - b), [n + 43, n + 44, n + 45], "водночас");
});

test("нагадування: раз на день після 9:00, сьогоднішні й прострочені; збій — ще спроба", async () => {
	await DB.prepare("DELETE FROM activities").run();
	const c = await made("/api/contacts", { first_name: "Ірина <b>", last_name: "Лис", phone: "0971112233" }), d = await made("/api/deals", { title: "З", amount: 1 });
	for (const [subject, due_date, done] of [["Сьогодні", "2026-12-28", 0], ["Учорашнє", "2026-12-27", 0], ["Завтрашнє", "2026-12-29", 0], ["Зроблене", "2026-12-27", 1], ["Без терміну", "", 0]])
		await made("/api/activities", { subject, due_date, done, contact_id: c.id, deal_id: d.id });
	const at = (h, day = 28) => Date.parse(`2026-12-${day}T${h}:00Z`); // Київ — +2 години
	sent = [];
	await remindTasks(env, at("08:00"));
	assert.equal(sent.length, 0, "Telegram не підключено");
	await call("PUT", "/api/settings", { tg_token: "1:a", tg_chat_id: "5" });
	await remindTasks(env, at("06:30"));
	assert.equal(sent.length, 0, "ще немає девʼятої");
	down = true;
	await remindTasks(env, at("07:00"));
	down = false;
	const s = (await call("GET", "/api/settings")).body;
	assert.deepEqual([JSON.parse(s.tg_last).ok, JSON.parse(s.tg_fail).kind], [false, "tasks"]);
	await remindTasks(env, at("07:30"));
	await remindTasks(env, at("12:00"));
	assert.equal(sent.length, 1);
	assert.ok(sent[0].includes("Завдання: 2") && sent[0].indexOf("Сьогодні") < sent[0].indexOf("27.12 — Учорашнє") && !/Завтрашнє|Зроблене|Без терміну/.test(sent[0]), sent[0]);
	assert.ok(sent[0].includes("Ірина &lt;b&gt; Лис, 0971112233") && sent[0].includes("замовлення №" + d.id), sent[0]);
	const later = (await call("GET", "/api/settings")).body;
	assert.deepEqual([JSON.parse(later.tg_last).ok, JSON.parse(later.tg_fail).error], [true, "5: chat not found"], "вдала спроба не стирає невдалої");
	await call("PUT", "/api/settings", { tg_notify_tasks: "0" });
	await remindTasks(env, at("08:00", 29));
	assert.equal(sent.length, 1, "вимкнено");
	await call("PUT", "/api/settings", { tg_notify_tasks: "1" });
	await DB.prepare("INSERT INTO activities (subject, due_date) SELECT 'Довге завдання ' || i || ' ' || hex(zeroblob(100)), '2026-12-20' FROM (WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 80) SELECT i FROM n)").run();
	await remindTasks(env, at("08:00", 29));
	assert.ok(sent[1].length <= 4096 && sent[1].includes("Завдання: 83") && sent[1].includes("і ще 53"), sent[1].length + sent[1].slice(-80));
});

test("завдання без терміну — після тих, що мають термін", async () => {
	await DB.prepare("DELETE FROM activities").run();
	for (const due_date of ["", "2026-12-30", "2026-12-28", ""]) await made("/api/activities", { subject: "x", due_date });
	assert.deepEqual((await call("GET", "/api/activities")).body.map((t) => t.due_date || ""), ["2026-12-28", "2026-12-30", "", ""]);
});

test("термін завдання — лише справжня дата, порожній — без терміну", async () => {
	for (const due_date of ["завтра", "2026-02-31", "2026-12-25T10:00", "25.12.2026", 20261225, ["2026-12-25"]])
		assert.equal((await call("POST", "/api/activities", { subject: "x", due_date })).status, 400, String(due_date));
	const t = await made("/api/activities", { subject: "x", due_date: "2026-12-25" });
	assert.equal((await call("PUT", "/api/activities/" + t.id, { due_date: "колись" })).status, 400);
	assert.equal((await rows("SELECT due_date FROM activities WHERE id = " + t.id))[0].due_date, "2026-12-25");
	assert.equal((await call("PUT", "/api/activities/" + t.id, { due_date: "" })).body.due_date, null);
	await DB.prepare("UPDATE activities SET due_date = 'колись' WHERE id = ?").bind(t.id).run();
	assert.equal((await call("PUT", "/api/activities/" + t.id, { done: 1 })).status, 200, "давнє хибне значення не заважає правити решту");
});

test("статус замовлення — лише з наявних; видалений давно не заважає правити решту", async () => {
	const count = async () => (await rows("SELECT COUNT(*) AS n FROM deals"))[0].n, before = await count();
	const r = await call("POST", "/api/deals", { title: "З", amount: 1, stage: "nema" });
	assert.deepEqual([r.status, r.body.error, await count()], [400, "Такого статусу немає. Оновіть сторінку", before]);
	const own = (await call("POST", "/api/stages", { label: "Свій" })).body.stages.find((s) => s.label === "Свій").key;
	const d = await made("/api/deals", { title: "З", amount: 1, stage: own });
	assert.deepEqual([d.stage, (await made("/api/deals", { title: "Без статусу", amount: 1 })).stage], [own, "new"]);
	assert.equal((await call("PUT", "/api/deals/" + d.id, { stage: "nema" })).status, 400);
	assert.equal((await rows("SELECT stage FROM deals WHERE id = " + d.id))[0].stage, own);
	await DB.prepare("UPDATE deals SET stage = 'колишній' WHERE id = ?").bind(d.id).run();
	assert.equal((await call("PUT", "/api/deals/" + d.id, { stage: "колишній", amount: 2 })).body.amount, 2);
	assert.equal((await call("PUT", "/api/deals/" + d.id, { stage: "won" })).body.stage, "won");
});
