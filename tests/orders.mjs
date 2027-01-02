/*
 * Що crm-public може зробити з базою через binding CRM_ORDERS (клас Orders у worker.js).
 *
 *   node --test tests/orders.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { d1, context, network, fresh } from "./worker-env.mjs";

const { Orders } = await import("../worker.js");
const DB = d1(), ctx = context(), orders = new Orders(ctx, { DB }), sent = [];
network.net = (url, init) => { sent.push(JSON.parse(init.body).text); return Response.json({ ok: true, result: {} }); };
await orders.catalog("GET", "", ""); // перший виклик мігрує базу
await DB.prepare("INSERT INTO products (slug, name, price_minor, stock, min_stock, track) VALUES ('1', 'Фара', 150050, 5, 1, 1)").run();
await DB.prepare("INSERT INTO settings (key, value) VALUES ('tg_token', '1:a'), ('tg_chat_id', '5')").run();

const rows = async (sql) => (await DB.prepare(sql).all()).results;
const order = (x) => ({
	orderRef: null, name: "Іван Петренко", phone: "0671234567", email: null, city: null, branch: null, delivery: "{}", payMethod: null,
	notes: "Замовлення з сайту", consent: "Згоден", checkPrices: false, ...x,
	items: [{ crmId: "1", quantity: 1, fullSlug: null, name: "Фара", clientPriceMinor: 0, ...x?.item }],
});

test("назовні — лише чотири вузькі методи, без бази й довільних запитів", () => {
	assert.deepEqual(Object.getOwnPropertyNames(Orders.prototype).sort(), ["attack", "catalog", "constructor", "message", "place"]);
});

test("замовлення: ціна зі складу, журнал і Telegram — від CRM, склад не змінюється", async () => {
	const { status, body, ...rest } = await orders.place(order({ orderRef: "A1", item: { quantity: 2, clientPriceMinor: 1 } }));
	await ctx.settle();
	assert.deepEqual([status, body.amountMinor, rest], [201, 300100, {}]);
	assert.ok(!("contact_id" in body), "номер контакта видав би, чи є телефон у базі");
	assert.deepEqual(await rows("SELECT amount, stage, consent_text FROM deals"), [{ amount: 3001, stage: "new", consent_text: "Згоден" }]);
	assert.deepEqual(await rows("SELECT actor, action, entity FROM audit_log"), [{ actor: "Сайт", action: "create", entity: "deals" }]);
	assert.deepEqual(await rows("SELECT stock FROM products"), [{ stock: 5 }]);
	assert.equal(sent.length, 1);
});

test("той самий orderId — без дубля, навіть коли запити одночасні", async () => {
	const again = (await orders.place(order({ orderRef: "A1" }))).body;
	assert.deepEqual([again.duplicate, "contact_id" in again], [true, false]);
	const both = await Promise.all([orders.place(order({ orderRef: "B1" })), orders.place(order({ orderRef: "B1" }))]);
	assert.deepEqual(both.map((r) => r.status).sort(), [200, 201]);
	assert.deepEqual(await rows("SELECT COUNT(*) AS n FROM deals"), [{ n: 2 }]);
});

test("товар з артикулом «AS-7», заведений руками: crm-public надсилає його як «07», і замовлення проходить", async () => {
	await DB.prepare("INSERT INTO products (slug, name, price_minor, stock, track) VALUES ('AS-7', 'Сумка', 20000, 2, 1), ('AS-7-B', 'Інша', 1, 2, 1)").run();
	const place = (crmId, quantity = 1) => orders.place(order({ item: { crmId, quantity, name: "Сумка" } }));
	const { status, body } = await place("07");
	assert.deepEqual([status, body.amountMinor], [201, 20000]);
	assert.deepEqual(await rows("SELECT slug FROM deal_items WHERE deal_id = " + body.deal_id), [{ slug: "AS-7" }]);
	assert.deepEqual((await place("07", 3)).body.out_of_stock, [{ crmId: "07", available: 2 }]);
	await DB.prepare("INSERT INTO products (slug, name, price_minor, stock) VALUES ('07', 'Давній', 5, 2)").run();
	assert.equal((await place("07")).body.amountMinor, 5, "справжній «07» важливіший");
	assert.equal((await place("08")).status, 409);
	await ctx.settle();
	await DB.batch(["DELETE FROM deals WHERE id >= " + body.deal_id, "DELETE FROM products WHERE slug IN ('07', 'AS-7', 'AS-7-B')"].map((q) => DB.prepare(q)));
	sent.length = 0;
});

test("кошик чи форму надіслали двічі водночас — контакт один", async () => {
	const people = async (where) => (await rows("SELECT id FROM contacts WHERE " + where)).length;
	const both = await Promise.all([1, 2].map(() => orders.place(order({ orderRef: "C1", phone: "0971110001" }))));
	assert.deepEqual([both.map((r) => r.status).sort(), await people("phone_key = '971110001'")], [[200, 201], 1]);
	const letter = { name: "Ада Ко", email: "ada@example.com", phone: "0971110002", subject: "Лист", notes: "Форма", details: "Текст" };
	await Promise.all([1, 2].map(() => orders.message(letter)));
	await Promise.all([1, 2].map(() => orders.message({ ...letter, phone: null, email: "Only@example.com" })));
	assert.deepEqual([await people("phone_key = '971110002'"), await people("email = 'Only@example.com'")], [1, 1]);
	assert.equal((await rows("SELECT id FROM activities WHERE subject = 'Лист' AND contact_id IN (SELECT id FROM contacts)")).length, 4, "самі листи лишаються обидва");
	await ctx.settle();
	await DB.prepare("DELETE FROM deals WHERE id = " + both[0].body.deal_id).run();
	for (const t of ["activities WHERE subject = 'Лист'", "contacts WHERE phone_key LIKE '97111000_' OR email = 'Only@example.com'"]) await DB.prepare("DELETE FROM " + t).run();
	sent.length = 0;
});

test("немає товару, залишку або змінилась ціна — 409 і нічого не записано", async () => {
	assert.deepEqual((await orders.place(order({ item: { crmId: "9' OR 1=1 --" } }))).body.unknown_items, ["9' OR 1=1 --"]);
	assert.deepEqual((await orders.place(order({ item: { quantity: 6 } }))).body.out_of_stock, [{ crmId: "1", available: 5 }]);
	assert.deepEqual((await orders.place(order({ checkPrices: true, item: { clientPriceMinor: 5 } }))).body.price_changed, [{ index: 0, crmId: "1", unitPriceMinor: 150050 }]);
	assert.deepEqual(await rows("SELECT COUNT(*) AS n FROM deals"), [{ n: 2 }]);
});

test("ціну у «Складі» стерто: замовлення задарма не створюється, і кошик 0 собі не бере", async () => {
	await DB.prepare("INSERT INTO products (slug, name, price_minor, stock, track) VALUES ('Z', 'Без ціни', 0, 5, 1)").run();
	const { status, body } = await orders.place(order({ checkPrices: true, item: { crmId: "Z", clientPriceMinor: 100000 } }));
	assert.deepEqual([status, body.unpriced_items, "price_changed" in body, /Без ціни/.test(body.error)], [409, ["Z"], false, true]);
	assert.deepEqual(await rows("SELECT COUNT(*) AS n FROM deals"), [{ n: 2 }]);
	await DB.prepare("DELETE FROM products WHERE slug = 'Z'").run();
});

test("розміри одного товару: кожен зі свого залишку й зі своєю ціною", async () => {
	await DB.prepare("INSERT INTO products (slug, name, price_minor, stock, min_stock, track) VALUES ('F-S', 'Футболка, розмір S', 40000, 2, 0, 1), ('F-M', 'Футболка, розмір M', 45000, 0, 0, 1)").run();
	const size = (s, price, quantity = 1) => ({ crmId: "F-" + s, quantity, fullSlug: "/shop/futbolka/", name: "Футболка, розмір " + s, clientPriceMinor: price });
	const place = (items) => orders.place({ ...order({ phone: "0990000002", name: "Ія", checkPrices: true }), items });
	assert.deepEqual((await place([size("S", 40000), size("M", 45000)])).body.out_of_stock, [{ crmId: "F-M", available: 0 }]);
	const { status, body } = await place([size("S", 40000, 2)]);
	assert.deepEqual([status, body.amountMinor], [201, 80000]);
	const [{ contact_id }] = await rows("SELECT contact_id FROM deals WHERE id = " + body.deal_id);
	assert.deepEqual(await rows("SELECT name, quantity FROM deal_items WHERE deal_id = " + body.deal_id), [{ name: "Футболка, розмір S", quantity: 2 }]);
	await DB.batch(["deal_items WHERE deal_id = " + body.deal_id, "deals WHERE id = " + body.deal_id, "contacts WHERE id = " + contact_id, "products WHERE slug LIKE 'F-%'"].map((t) => DB.prepare("DELETE FROM " + t)));
});

test("назва замовлення й контакт — українською, з правильним відмінком", async () => {
	const two = await orders.place({ ...order({ phone: "0990000001", name: "Ян" }), items: [1, 2].map(() => ({ crmId: "1", quantity: 1, fullSlug: null, name: "Фара", clientPriceMinor: 0 })) });
	assert.deepEqual(await rows("SELECT title, notes FROM deals WHERE id = " + two.body.deal_id), [{ title: "Замовлення з сайту (2 позиції)", notes: "Замовлення з сайту" }]);
	const [{ contact_id }] = await rows("SELECT contact_id FROM deals WHERE id = " + two.body.deal_id);
	assert.deepEqual(await rows("SELECT notes FROM contacts WHERE id = " + contact_id), [{ notes: "Створено із замовлення на сайті" }]);
	await DB.batch(["deal_items WHERE deal_id", "deals WHERE id"].map((t) => DB.prepare("DELETE FROM " + t + " = " + two.body.deal_id)));
	await DB.prepare("DELETE FROM contacts WHERE id = " + contact_id).run();
});

test("чужий номер телефону не переписує збережений контакт", async () => {
	await orders.place(order({ name: "Хтось Інший", phone: "+38 (067) 123-45-67", email: "x@y.ua" }));
	assert.deepEqual(await rows("SELECT first_name, email FROM contacts"), [{ first_name: "Іван", email: "x@y.ua" }]);
});

test("номер із приміткою в контакті чи в кошику — той самий клієнт, а не другий контакт", async () => {
	const count = async () => (await rows("SELECT COUNT(*) AS n FROM contacts"))[0].n, before = await count();
	const contactOf = async (r) => (await rows("SELECT contact_id FROM deals WHERE id = " + r.body.deal_id))[0].contact_id;
	const a = await contactOf(await orders.place(order({ name: "Олена", phone: "068 444–55–66 (Олена, після 18)" })));
	const b = await contactOf(await orders.place(order({ name: "Олена", phone: "+380684445566" })));
	assert.deepEqual([b, await count()], [a, before + 1]);
	await DB.prepare("DELETE FROM deals WHERE contact_id = " + a).run();
	await DB.prepare("DELETE FROM contacts WHERE id = " + a).run();
});

test("повідомлення з форми — контакт і завдання", async () => {
	const { status, body } = await orders.message({ name: "Оля", email: "a@b.co", phone: null, subject: "Тема", notes: "Привіт", details: "Привіт\nЗгода" });
	assert.deepEqual([status, body], [201, { ok: true }], "відповідь однакова для нової людини й для наявного контакта");
	assert.deepEqual(await rows("SELECT subject, notes, contact_id FROM activities"), [{ subject: "Тема", notes: "Привіт\nЗгода", contact_id: (await rows("SELECT MAX(id) AS id FROM contacts"))[0].id }]);
});

const letter = (x) => ({ name: "Оля", email: null, phone: null, subject: "Питання", notes: "Чи є фара?", details: "Чи є фара?\nЗгода", ...x });
const total = async (table) => (await rows("SELECT COUNT(*) AS n FROM " + table))[0].n;
/* Надіслати лист і дочекатися фонових робіт: відповідь, скільки додалося контактів, останнє завдання й нові тексти в Telegram */
async function write(x) {
	await ctx.settle();
	const before = await total("contacts"), from = sent.length;
	const { status, body, ...rest } = await orders.message(letter(x));
	await ctx.settle();
	assert.deepEqual(body, { ok: true });
	const [task] = await rows("SELECT type, subject, notes, contact_id, done FROM activities ORDER BY id DESC LIMIT 1");
	return { status, id: task.contact_id, rest, added: (await total("contacts")) - before, tg: sent.slice(from), task };
}

test("лист від нової людини: контакт, завдання й сповіщення в Telegram", async () => {
	const r = await write({ name: "Марія <b> Коваль", phone: "+38 (050) 111-22-33", email: "maria@b.co" });
	assert.deepEqual([r.status, r.added, r.rest], [201, 1, {}]);
	assert.deepEqual(await rows("SELECT first_name, last_name, status, notes, phone_key FROM contacts WHERE id = " + r.id),
		[{ first_name: "Марія", last_name: "<b> Коваль", status: "lead", notes: "Чи є фара?", phone_key: "501112233" }]);
	assert.deepEqual(r.task, { type: "note", subject: "Питання", notes: "Чи є фара?\nЗгода", contact_id: r.id, done: 0 });
	assert.equal(r.tg.length, 1);
	for (const part of ["Питання", "Марія &lt;b&gt; Коваль", "+38 (050) 111-22-33", "maria@b.co", "Чи є фара?"]) assert.ok(r.tg[0].includes(part), part);
	assert.ok(!r.tg[0].includes("у контактах"));
});

test("лист із відомим телефоном: завдання в наявного контакта, сам контакт не змінено", async () => {
	await DB.prepare("INSERT INTO contacts (first_name, last_name, phone, phone_key, status, notes) VALUES ('Петро', 'Сидоренко', '0932223344', '932223344', 'customer', 'Постійний клієнт')").run();
	const saved = () => rows("SELECT * FROM contacts WHERE phone_key = '932223344'");
	const before = await saved();
	const r = await write({ name: "Хтось Інший", phone: "+380 93 222 33 44", email: "new@b.co" });
	assert.deepEqual([r.status, r.added, r.id, r.task.contact_id], [201, 0, before[0].id, before[0].id]);
	assert.deepEqual(await saved(), before);
	assert.equal(r.task.notes, "Чи є фара?\nЗгода\nУ формі вказано: Хтось Інший, +380 93 222 33 44, new@b.co");
	assert.ok(r.tg[0].includes("Хтось Інший (у контактах: Петро Сидоренко)"));
});

test("лист без телефону: контакт за email, регістр не важливий; з іншим телефоном — нова людина", async () => {
	const [maria] = await rows("SELECT * FROM contacts WHERE email = 'maria@b.co'");
	const r = await write({ name: "Марійка", email: "Maria@B.co" });
	assert.deepEqual([r.added, r.task.contact_id], [0, maria.id]);
	assert.deepEqual(await rows("SELECT * FROM contacts WHERE id = " + maria.id), [maria]);
	assert.equal((await write({ email: "maria@b.co", phone: "0509998877" })).added, 1);
	assert.equal((await write({})).added, 1, "ні телефону, ні email — шукати ні за чим");
});

test("збій Telegram не зриває збереження листа", async () => {
	const net = network.net;
	for (const broken of [() => { throw new Error("немає звʼязку"); }, () => Response.json({ ok: false, description: "Forbidden" }, { status: 403 })]) {
		network.net = broken;
		const tasks = await total("activities");
		const r = await write({ phone: "0932223344" }).finally(() => { network.net = net; });
		assert.deepEqual([r.status, r.tg.length, await total("activities")], [201, 0, tasks + 1]);
		assert.equal(JSON.parse((await rows("SELECT value FROM settings WHERE key = 'tg_last'"))[0].value).ok, false);
	}
});

test("довгий лист уміщується в ліміт Telegram, а в CRM лежить повністю", async () => {
	const long = "Ж".repeat(4000);
	const r = await write({ phone: "0932223344", notes: long, details: long });
	assert.ok(r.tg[0].length <= 4096 && r.tg[0].includes("Повний текст — у CRM"));
	assert.ok(r.task.notes.startsWith(long));
});

test("довге замовлення вміщується в ліміт Telegram: є сума, покупець і скільки позицій не показано", async () => {
	await DB.prepare("INSERT INTO products (slug, name, price_minor, stock, track) SELECT 'L' || i, 'Дуже довга назва запчастини <' || i || '> ' || replace(hex(zeroblob(60)), '0', 'я'), 100, 5, 0 FROM (WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 50) SELECT i FROM n)").run();
	const items = Array.from({ length: 50 }, (_, i) => ({ crmId: "L" + (i + 1), quantity: 1, fullSlug: null, name: "Інша назва " + "ж".repeat(250), clientPriceMinor: 5 }));
	await ctx.settle();
	const from = sent.length;
	const { status, body } = await orders.place({ ...order({ notes: "Замовлення з сайту\n" + "Коментар ".repeat(220) }), items });
	await ctx.settle();
	assert.equal(status, 201);
	const [text] = sent.slice(from), plain = text.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
	assert.ok(plain.length <= 4096 && plain.length > 3000, String(plain.length));
	const shown = plain.split("\n").filter((l) => l.startsWith("• ")).length;
	assert.ok(shown > 3 && text.includes("…і ще " + (50 - shown) + " — повний список у CRM"));
	for (const part of ["#" + body.deal_id, "Іван Петренко", "… (повністю — у CRM)", "💰 <b>50 ₴</b>", "Замовлення з сайту (50 позицій)"]) assert.ok(text.includes(part), part);
	assert.ok(!text.includes("Замовлення з сайту\n"), "службовий перший рядок примітки не показуємо");
});

test("сповіщення про повідомлення вимкнено в налаштуваннях — лист лише зберігається", async () => {
	await DB.prepare("INSERT INTO settings (key, value) VALUES ('tg_notify_messages', '0')").run();
	const r = await write({ phone: "0932223344" });
	await DB.prepare("DELETE FROM settings WHERE key = 'tg_notify_messages'").run();
	assert.deepEqual([r.status, r.tg], [201, []]);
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

test("ID товару змінили в CRM: замовлення й синхронізація за старим ID потрапляють у той самий товар", async () => {
	await DB.prepare("INSERT INTO products (slug, name, price_minor, stock, track) VALUES ('new-9', 'Дзеркало', 20000, 3, 1)").run();
	const { id } = (await rows("SELECT id FROM products WHERE slug = 'new-9'"))[0];
	await DB.prepare("INSERT INTO product_aliases (slug, product_id) VALUES ('old-9', ?)").bind(id).run();
	const got = await orders.place(order({ orderRef: "R1", item: { crmId: "old-9", quantity: 2 } }));
	await ctx.settle();
	assert.deepEqual([got.status, got.body.amountMinor, got.body.items.map((i) => i.crmId)], [201, 40000, ["old-9"]], "сайту — той ID, який він знає");
	assert.deepEqual(await rows("SELECT slug, crm_id, name FROM deal_items ORDER BY id DESC LIMIT 1"), [{ slug: "new-9", crm_id: "old-9", name: "Дзеркало" }]);
	const both = { ...order({ orderRef: "R2" }), items: [{ crmId: "old-9", quantity: 2 }, { crmId: "new-9", quantity: 2 }].map((x) => ({ fullSlug: null, name: "Дзеркало", clientPriceMinor: 0, ...x })) };
	const short = await orders.place(both);
	assert.deepEqual([short.status, short.body.out_of_stock.map((x) => x.crmId).sort()], [409, ["new-9", "old-9"]], "старий і новий ID ділять один залишок");
	const get = (await orders.catalog("GET", "?slugs=old-9", "")).body;
	assert.deepEqual([get.renamed, get.products.map((p) => p.slug)], [{ "old-9": "new-9" }, ["new-9"]]);
	const post = (await orders.catalog("POST", "", JSON.stringify({ products: [{ slug: "old-9", name: "Дзеркало ліве", price_minor: 20000 }] }))).body;
	assert.deepEqual([post.added, post.updated, post.renamed], [[], ["new-9"], { "old-9": "new-9" }], "другий товар зі старим ID не зʼявляється");
	await DB.prepare("INSERT INTO products (slug, name, price_minor, stock, track) VALUES ('old-9', 'Інший товар', 500, 1, 1)").run();
	const other = await orders.place(order({ orderRef: "R3", item: { crmId: "old-9" } }));
	assert.equal(other.body.amountMinor, 500, "старий ID отримав інший товар — це вже він");
});

test("перший запит до щойно запущеної CRM обірвали — замовлення й лист усе одно проходять", { timeout: 5000 }, async () => {
	const { Orders } = await fresh("worker.js"), next = new Orders(ctx, { DB });
	new Orders(context(), { DB: { ...DB, batch: () => new Promise(() => {}) } }).catalog("GET", "", ""); // сторінку закрили: відповіді вже не буде
	assert.equal((await next.place(order({ orderRef: "C1" }))).status, 201);
	assert.equal((await next.message(letter({ phone: "0932223344" }))).status, 201);
	await ctx.settle();
});

test("імʼя й прізвище окремо: контакт записано з ними, а не поділом за пробілом", async () => {
	await orders.place(order({ name: "Анна Марія Коваль", firstName: "Анна Марія", lastName: "Коваль", phone: "0990000777" }));
	assert.deepEqual(await rows("SELECT first_name, last_name, delivery_recipient FROM contacts WHERE phone = '0990000777'"), [{ first_name: "Анна Марія", last_name: "Коваль", delivery_recipient: "Анна Марія Коваль" }]);
});

test("повідомлення з імʼям і прізвищем окремо: новий контакт записано з ними", async () => {
	await orders.message(letter({ name: "Анна Марія Коваль", firstName: "Анна Марія", lastName: "Коваль", phone: "0990000888" }));
	assert.deepEqual(await rows("SELECT first_name, last_name FROM contacts WHERE phone = '0990000888'"), [{ first_name: "Анна Марія", last_name: "Коваль" }]);
});

/* Відхилені спроби зламати форму */
const attack = async (x) => {
	const from = sent.length;
	await orders.attack({ form: "order", from: "не зі сторінки сайту", fragment: "' OR 1=1", ip: "203.0.113.1", country: "UA", provider: "Kyivstar", ...x });
	await ctx.settle();
	return sent.slice(from);
};
const attacks = () => rows("SELECT ip, entity, changes FROM audit_log WHERE action = 'attack' ORDER BY id");
/* Журнал не дає правити записів, тож «минув час» — це ті самі записи з давнішою датою, вставлені наново */
const hoursPass = async (h) => {
	const old = await rows("SELECT * FROM audit_log WHERE action = 'attack' ORDER BY id");
	const triggers = await rows("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'audit_log'");
	for (const t of triggers) await DB.prepare("DROP TRIGGER " + t.name).run();
	for (const r of old) await DB.prepare("UPDATE audit_log SET created_at = datetime(created_at, ?) WHERE id = ?").bind("-" + h + " hours", r.id).run();
	for (const t of triggers) await DB.prepare(t.sql).run();
};

test("спроба зламу: у журналі й Telegram — IP, країна, провайдер і фрагмент; розмітка з фрагмента не діє", async () => {
	const [text, ...more] = await attack({ form: "contact", fragment: "<b>' OR 1=1" });
	assert.deepEqual(more, []);
	for (const part of ["Спроба зламати сайт", "Форма: звʼязок", "Надіслано: не зі сторінки сайту", "<code>&lt;b&gt;' OR 1=1</code>", "<code>203.0.113.1</code>", "Країна: Україна", "Провайдер: Kyivstar"]) assert.ok(text.includes(part), part + "\n" + text);
	assert.deepEqual(await attacks(), [{ ip: "203.0.113.1", entity: "form_contact",
		changes: '{"from":[null,"не зі сторінки сайту"],"fragment":[null,"<b>\' OR 1=1"],"country":[null,"Україна"],"provider":[null,"Kyivstar"],"telegram":null}' }]);
});

test("спроби зламу: Telegram — раз на годину про одну IP, у журнал — кожна, але не більше 20 за годину", async () => {
	assert.deepEqual(await attack(), [], "та сама IP щойно була");
	assert.equal((await attack({ ip: "203.0.113.2" })).length, 1, "інша IP — окреме сповіщення");
	assert.equal((await Promise.all([1, 2, 3].map(() => attack({ ip: "203.0.113.3" })))).flat().filter((t) => t.includes("203.0.113.3")).length > 0, true);
	assert.equal(sent.filter((t) => t.includes("203.0.113.3")).length, 1, "одночасні спроби — теж одне");
	for (let i = 0; i < 30; i++) await attack();
	assert.equal((await attacks()).filter((r) => r.ip === "203.0.113.1").length, 20);
	await hoursPass(2);
	const [text] = await attack();
	assert.ok(text.includes("203.0.113.1") && !text.includes("Спроб із цієї IP"), "минула година — сповіщає знову");
});

test("спроби зламу з багатьох IP: не більше 10 сповіщень за годину й 200 записів за добу", async () => {
	await hoursPass(30);
	const from = sent.length;
	for (let i = 0; i < 230; i++) await attack({ ip: "2001:db8::" + i, country: i % 2 ? "T1" : "XX", provider: undefined });
	assert.equal(sent.length - from, 10);
	assert.ok(sent.at(-1).includes("Країна: мережа Tor") && sent.at(-2).includes("Країна: невідома") && sent.at(-1).includes("Провайдер: невідомий"));
	assert.equal((await attacks()).filter((r) => r.ip.startsWith("2001:")).length, 200);
	await hoursPass(30);
});

test("сповіщення про спроби вимкнено або Telegram не підключено — лишається запис у журналі", async () => {
	for (const [off, on] of [["INSERT INTO settings (key, value) VALUES ('tg_notify_attacks', '0')", "DELETE FROM settings WHERE key = 'tg_notify_attacks'"],
		["UPDATE settings SET value = '' WHERE key = 'tg_chat_id'", "UPDATE settings SET value = '5' WHERE key = 'tg_chat_id'"]]) {
		const before = (await attacks()).length;
		await DB.prepare(off).run();
		assert.deepEqual(await attack({ ip: "198.51.100.1" }), []);
		await DB.prepare(on).run();
		const log = await attacks();
		assert.deepEqual([log.length, "telegram" in JSON.parse(log.at(-1).changes)], [before + 1, false]);
	}
	assert.equal((await attack({ ip: "198.51.100.1" })).length, 1, "увімкнули — сповіщає");
});

test("спроба зламу не змушує CRM перечитувати дані", async () => {
	const { NOT_CHANGE } = await import("../changes.js");
	const last = async () => (await rows("SELECT MAX(id) AS id FROM audit_log WHERE " + NOT_CHANGE))[0].id, before = await last();
	await attack({ ip: "198.51.100.9" });
	assert.equal(await last(), before);
});

test("номер для Viber, вписаний по-старому чи з приміткою, — той самий робочий номер", async () => {
	const button = async (phone) => {
		await DB.prepare("INSERT INTO settings (key, value) VALUES ('viber_phone', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(phone).run();
		const { body } = await orders.place(order());
		return (/%2B(\d+)$/.exec((body.chat?.links || []).find((l) => l.channel === "viber")?.url) || [])[1];
	};
	for (const phone of ["0635685378", "+38 (063) 568-53-78", "8 063 568 53 78", "00380635685378", "0635685378 (Viber, до 18)"]) assert.equal(await button(phone), "380635685378", phone);
	assert.equal(await button("+48 501 222 333"), "48501222333", "іноземний — як є");
	assert.equal(await button("12345"), undefined);
	await DB.prepare("DELETE FROM settings WHERE key = 'viber_phone'").run();
});
