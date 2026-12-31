/*
 * Перевірка й оновлення бази на перших запитах (schema.js): обірваний запит, одночасні запити, стара база, збій.
 *
 *   node --test tests/schema.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { d1, fresh } from "./worker-env.mjs";

const { default: SQL } = await import("../schema.sql");
const { SCHEMA_VERSION } = await import("../schema.js");
const never = new Promise(() => {});

/* База очима одного запиту: step(n) каже, чим закінчиться його n-те звернення; без відповіді від step звернення звичайне */
function watched(db, step = () => {}) {
	const seen = { n: 0 };
	const via = (f) => async (...a) => { await step(seen.n++); return f(...a); };
	const st = (s) => ({ exec: () => s.exec(), bind: (...a) => st(s.bind(...a)), run: via(() => s.run()), all: via(() => s.all()), first: via(() => s.first()) });
	return { seen, prepare: (sql) => st(db.prepare(sql)), batch: via((list) => db.batch(list)) };
}
const cut = (db, from = 0) => watched(db, (n) => n >= from ? never : null); // запит обірвали: далі відповідей не буде
const check = (copy, DB) => copy.ensureSchema({ DB }, SQL);

async function ready() {
	const db = d1();
	await check(await fresh("schema.js"), db);
	return db;
}
/* База версії 12: бракує полів, артикул старий, а нове замовлення вже списало 3 фари з 13 */
const LATER = [["deal_items", "client_name"], ["deal_items", "client_price_minor"], ["shipments", "cod_amount"], ["shipments", "carrier"], ["deals", "consent_at"], ["deals", "consent_text"], ["deals", "notified"], ["deal_items", "taken"], ["service_entries", "undo"], ["media", "conversation_id"]];
async function old() {
	const db = await ready();
	for (const [table, col] of LATER) await db.prepare("ALTER TABLE " + table + " DROP COLUMN " + col).run();
	await db.batch([
		"INSERT INTO products (slug, name, stock, track) VALUES ('AS-0001', 'Фара', 10, 1)",
		"INSERT INTO deals (id, title, stage, stock_applied) VALUES (1, 'Замовлення', 'new', 1)",
		"INSERT INTO deal_items (deal_id, slug, name, quantity) VALUES (1, 'AS-0001', 'Фара', 3)",
		"UPDATE settings SET value = '12' WHERE key = 'schema_version'",
	].map((sql) => db.prepare(sql)));
	return db;
}
async function updated(db, copy, why) {
	const rows = async (sql) => (await db.prepare(sql).all()).results;
	assert.equal(copy.schemaError(), "", why);
	assert.deepEqual(await rows("SELECT slug, stock FROM products"), [{ slug: "01", stock: 13 }], why);
	assert.deepEqual(await rows("SELECT value FROM settings WHERE key = 'schema_version'"), [{ value: String(SCHEMA_VERSION) }], why);
	for (const [table, col] of LATER) assert.ok((await rows("PRAGMA table_info(" + table + ")")).some((c) => c.name === col), why + ": " + table + "." + col);
}

test("перший запит обірвали — решта на нього не чекає", { timeout: 5000 }, async () => {
	const db = await ready(), copy = await fresh("schema.js");
	check(copy, cut(db));
	await Promise.all([check(copy, db), check(copy, db)]);
	assert.equal(copy.schemaError(), "");
});

test("базу перевірено — далі її не читаємо", async () => {
	const DB = watched(await ready()), copy = await fresh("schema.js");
	await Promise.all([check(copy, DB), check(copy, DB), check(copy, DB)]);
	assert.ok(DB.seen.n <= 3, "на кожен із перших запитів — одне звернення");
	const { n } = DB.seen;
	await check(copy, DB);
	assert.equal(DB.seen.n, n);
});

test("стару базу оновлюють кілька запитів водночас — залишок повертається один раз", async () => {
	for (const count of [1, 2, 5]) {
		const db = await old(), copy = await fresh("schema.js");
		await Promise.all(Array.from({ length: count }, () => check(copy, watched(db, () => new Promise(setImmediate)))));
		await updated(db, copy, "запитів: " + count);
	}
});

test("оновлення обірвали на будь-якому кроці — доробляє наступний запит", { timeout: 5000 }, async () => {
	const whole = watched(await old());
	await check(await fresh("schema.js"), whole);
	assert.ok(whole.seen.n > 10);
	for (let step = 0; step < whole.seen.n; step++) {
		const db = await old(), copy = await fresh("schema.js"), lost = cut(db, step);
		check(copy, lost);
		while (lost.seen.n <= step) await new Promise(setImmediate);
		await check(copy, db);
		await updated(db, copy, "крок " + step);
	}
});

test("збій бази: CRM працює далі, помилку видно, за хвилину — нова спроба", async (t) => {
	t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
	const db = await old(), copy = await fresh("schema.js"), broken = watched(db, () => { throw new Error("D1 не відповідає"); });
	await check(copy, broken);
	assert.equal(copy.schemaError(), "D1 не відповідає");
	await check(copy, broken);
	assert.equal(broken.seen.n, 1, "протягом хвилини базу не смикаємо");
	t.mock.timers.tick(60001);
	await check(copy, db);
	await updated(db, copy, "за хвилину");
});

test("один із перших запитів упав, інший базу перевірив — помилки в CRM не видно", async () => {
	const db = await ready(), copy = await fresh("schema.js");
	const late = watched(db, async () => { await new Promise((r) => setTimeout(r, 20)); throw new Error("обірвалося"); });
	await Promise.all([check(copy, late), check(copy, db)]);
	assert.equal(copy.schemaError(), "");
});

test("«AS-0001» стає «01» і не стикається зі звичайним «1»; зайнятий номер не валить оновлення", async () => {
	const db = await old(), copy = await fresh("schema.js");
	await db.batch([
		"INSERT INTO products (slug, name) VALUES ('1', 'Капот'), ('AS-0012', 'Дзеркало'), ('AS-0007', 'Бампер'), ('07', 'Інший бампер'), ('AS-1-B', 'Не номер')",
		"INSERT INTO deal_items (deal_id, slug, crm_id, name) VALUES (1, 'AS-0012', 'AS-0012', 'Дзеркало'), (1, 'AS-0007', 'AS-0007', 'Бампер'), (1, '1', '1', 'Капот'), (1, 'AS-0099', 'AS-0099', 'Уже немає на складі')",
	].map((sql) => db.prepare(sql)));
	await check(copy, db);
	assert.equal(copy.schemaError(), "");
	const all = async (sql) => (await db.prepare(sql).all()).results.map((r) => Object.values(r).join(" "));
	assert.deepEqual(await all("SELECT slug, name FROM products ORDER BY id"), ["01 Фара", "1 Капот", "012 Дзеркало", "AS-0007 Бампер", "07 Інший бампер", "AS-1-B Не номер"]);
	assert.deepEqual(await all("SELECT slug, COALESCE(crm_id, '-') FROM deal_items ORDER BY id"), ["01 -", "012 012", "AS-0007 AS-0007", "1 1", "099 099"], "позиція лишається зі своїм товаром");
});

test("помилку в типовій назві статусу виправлено, власні назви — як були", async () => {
	const db = await old(), copy = await fresh("schema.js");
	const stages = (label) => JSON.stringify([{ key: "proposal", label }, { key: "s1", label: "Відправленні сьогодні" }]);
	await db.prepare("INSERT INTO settings (key, value) VALUES ('stages', ?)").bind(stages("Відправленні")).run();
	await check(copy, db);
	assert.equal((await db.prepare("SELECT value FROM settings WHERE key = 'stages'").first()).value, stages("Відправлені"));
});

test("списане раніше: за позицією з обліком — уся кількість, без обліку — нуль, а в «Новому» — нічого", async () => {
	const db = await old(), copy = await fresh("schema.js");
	await db.batch([
		"INSERT INTO products (slug, name, track) VALUES ('5', 'Без обліку', 0)",
		"INSERT INTO deals (id, title, stage, stock_applied) VALUES (2, 'У роботі', 'contacted', 1)",
		"INSERT INTO deal_items (deal_id, slug, name, quantity) VALUES (2, 'AS-0001', 'Фара', 4), (2, '5', 'Без обліку', 2)",
	].map((sql) => db.prepare(sql)));
	await check(copy, db);
	assert.equal(copy.schemaError(), "");
	assert.deepEqual((await db.prepare("SELECT deal_id, slug, taken FROM deal_items ORDER BY id").all()).results, [{ deal_id: 1, slug: "01", taken: 0 }, { deal_id: 2, slug: "01", taken: 4 }, { deal_id: 2, slug: "5", taken: 0 }]);
});

test("ключі телефонів перераховано, старі тригери їх більше не псують", async () => {
	const db = await old(), copy = await fresh("schema.js");
	await db.batch([
		"CREATE TRIGGER trg_contacts_phone_key_ins AFTER INSERT ON contacts BEGIN UPDATE contacts SET phone_key = substr(NEW.phone, -9) WHERE id = NEW.id; END",
		"INSERT INTO contacts (first_name, phone) VALUES ('Олена', '0671234567 (Олена)'), ('Іван', '0501112233'), ('Без номера', NULL), ('Код', 'дод. 12')",
	].map((sql) => db.prepare(sql)));
	await Promise.all([check(copy, db), check(copy, db)]);
	assert.equal(copy.schemaError(), "");
	const keys = async () => (await db.prepare("SELECT phone_key FROM contacts ORDER BY id").all()).results.map((c) => c.phone_key);
	assert.deepEqual(await keys(), ["671234567", "501112233", null, null]);
	assert.deepEqual((await db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND name LIKE '%phone%'").all()).results, []);
});

test("колишні ID товарів беруться з журналу: найновіша зміна, лише для наявних товарів", async () => {
	const db = await old(), copy = await fresh("schema.js");
	await db.prepare("DROP TABLE product_aliases").run();
	const log = (id, was, now) => db.prepare("INSERT INTO audit_log (actor, action, entity, entity_id, changes) VALUES ('x', 'update', 'products', ?, ?)").bind(String(id), JSON.stringify({ slug: [was, now] }));
	await db.batch([
		db.prepare("INSERT INTO products (id, slug, name) VALUES (20, 'b', 'Капот'), (21, 'd', 'Двері')"),
		log(20, "a", "b"), log(21, "c", "a"), log(21, "a", "d"), log(21, "b", "x"), log(99, "z", "y"),
		db.prepare("INSERT INTO audit_log (actor, action, entity, entity_id, changes) VALUES ('x', 'update', 'products', '20', '{\"name\":null}')"),
	]);
	await Promise.all([check(copy, db), check(copy, db)]);
	assert.equal(copy.schemaError(), "");
	assert.deepEqual((await db.prepare("SELECT slug, product_id FROM product_aliases ORDER BY slug").all()).results, [{ slug: "a", product_id: 21 }, { slug: "c", product_id: 21 }]);
});
