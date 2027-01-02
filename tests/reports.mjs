/*
 * CSV «Замовлення»: ті самі отримувач і адреса, що в CRM, і телефони, які таблиця не псує; довгий список — частинами, без втрат.
 * «Топ товарів» показує нинішню назву товару.
 *
 *   node --test tests/reports.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { d1, context } from "./worker-env.mjs";

const { Orders } = await import("../worker.js");
const { exportCsv, report } = await import("../reports.js");
const { AUDIT_ACTIONS, AUDIT_ENTITIES } = await import("../audit.js");
const { CONTACT_STATUS } = await import("../shared.js");
const DB = d1();
await new Orders(context(), { DB }).catalog("GET", "", ""); // перший виклик мігрує базу

const run = (sql, ...args) => DB.prepare(sql).bind(...args).run();
await run("INSERT INTO contacts (id, first_name, last_name, phone, email) VALUES (1, 'Іван', 'Петренко', '0671234567', 'i@p.ua'), (2, '=1+1', NULL, '+48123456789', NULL)");
const deal = (id, contact, delivery, notes = null) =>
	run("INSERT INTO deals (id, title, contact_id, amount, stage, delivery, notes) VALUES (?, 'Фара', ?, 100, 'new', ?, ?)", id, contact, delivery && JSON.stringify(delivery), notes);
const site = { name: "Оля Коваль", phone: "+380501112233", city: "Умань", region: "Черкаська обл.", branch: "Відділення №3" };
await deal(1, 1, site);
await deal(2, 1, site);
await run("INSERT INTO shipments (deal_id, number, city, recipient) VALUES (2, '20450000000001', 'Київ', 'Оля')");
await deal(3, 1, { name: "Оля Коваль", phone: "+380501112233", city: "Львів", address: "Зелена, буд. 1" });
await deal(4, 1, null);
await deal(5, 2, null, "+1+1");

const table = async (resource) => {
	const text = await (await exportCsv({ DB }, new URL("https://crm.test/api/export?all=1&resource=" + resource))).text();
	const [head, ...rows] = text.replace(/^\uFEFF/, "").trimEnd().split("\r\n").map((l) => l.split(";"));
	return new Map(rows.map((r) => [r[0], Object.fromEntries(head.map((h, i) => [h, r[i]]))]));
};
const deals = await table("deals");
const buyer = (id) => ["Клієнт", "Телефон", "Email", "Місто", "Відділення / адреса"].map((k) => deals.get(id)[k]);

test("отримувач і адреса — із замовлення, а не з контакта", () => {
	assert.deepEqual(buyer("1"), ["Оля Коваль", "+380 50 111 22 33", "i@p.ua", "Умань, Черкаська обл.", "Відділення №3"]);
	assert.deepEqual(buyer("3").slice(3), ["Львів", "Зелена, буд. 1"]);
});

test("є посилка — адреса лише з неї, без відділення з іншого міста", () => {
	assert.deepEqual(buyer("2"), ["Оля Коваль", "+380 50 111 22 33", "i@p.ua", "Київ", ""]);
});

test("замовлення, створене в CRM, — дані контакта", () => {
	assert.deepEqual(buyer("4"), ["Іван Петренко", "+380 67 123 45 67", "i@p.ua", "", ""]);
});

test("захист від формул лишився для всього, крім українських номерів", async () => {
	assert.deepEqual([buyer("5")[0], buyer("5")[1], deals.get("5")["Нотатки"]], ["'=1+1", "'+48123456789", "'+1+1"]);
	assert.equal((await table("contacts")).get("1")["Телефон"], "+380 67 123 45 67");
});

test("примітка біля телефону в CSV лишається", async () => {
	await run("INSERT INTO contacts (id, first_name, phone) VALUES (70, 'Ніна', '0671234567 (Олена)'), (71, 'Ада', '067-123-45-67')");
	const people = await table("contacts");
	assert.deepEqual([people.get("70")["Телефон"], people.get("71")["Телефон"]], ["0671234567 (Олена)", "+380 67 123 45 67"]);
	await run("DELETE FROM contacts WHERE id IN (70, 71)");
});

test("CSV контактів і журналу — українською, тими самими словами, що й на екрані", async () => {
	await run("UPDATE contacts SET status = 'customer' WHERE id = 1");
	await run("INSERT INTO audit_log (actor, action, entity, entity_id) VALUES ('t', 'export', 'contacts', NULL), ('t', 'create', 'deals', '7'), ('t', 'login', 'session', '1')");
	assert.equal((await table("contacts")).get("1")["Статус"], "Клієнт");
	const log = [...(await table("audit_log")).values()].slice(0, 3).map((r) => [r["Дія"], r["Розділ"]]);
	assert.deepEqual(log, [["Вхід у CRM", ""], ["Створено", "замовлення"], ["Вивантажено CSV", "контакт"]]);
	const page = readFileSync(new URL("../index.html", import.meta.url), "utf8"), shown = (name) => new Function("return " + new RegExp("const " + name + " = (\\{[^}]*\\})").exec(page)[1])();
	assert.deepEqual([shown("AUDIT_ACTIONS"), shown("AUDIT_ENTITIES"), shown("CONTACT_STATUS_LABELS")], [AUDIT_ACTIONS, AUDIT_ENTITIES, CONTACT_STATUS]);
});

test("понад 5000 рядків — частинами: шапка одна, нічого не загублено й не повторено", async () => {
	const many = "(WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 10007) SELECT i FROM n)";
	await run("INSERT INTO products (slug, name, price_minor, stock, track) SELECT 'p' || i, 'Товар ' || (i % 7), 100, 1, 1 FROM " + many);
	await run("INSERT INTO contacts (first_name) SELECT 'К' || i FROM " + many);
	for (const resource of ["products", "contacts"]) {
		const texts = [], env = { DB, audit: { actor: "я" } }, skips = [];
		let after = "";
		do {
			const res = await exportCsv(env, new URL("https://crm.test/api/export?resource=" + resource + (after && "&after=" + after)));
			texts.push(new TextDecoder("utf-8", { ignoreBOM: true }).decode(await res.arrayBuffer()));
			after = res.headers.get("x-csv-next") || "";
			skips.push(!!env.audit.skip);
		} while (after);
		const lines = texts.join("").split("\r\n").slice(0, -1);
		const [{ n }] = (await DB.prepare("SELECT COUNT(*) AS n FROM " + resource).all()).results;
		assert.deepEqual([texts.length, lines.length, new Set(lines.map((l) => l.split(";")[0])).size], [3, n + 1, n + 1], resource);
		assert.equal(texts.join("").split("\uFEFF").length, 2);
		assert.deepEqual(skips, [false, true, true], "у журналі — одне вивантаження");
	}
});

test("топ товарів: назва зі «Складу», а без нього — з найновішого замовлення", async () => {
	await run("INSERT INTO products (slug, name, price_minor, stock, track) VALUES ('1', 'Фара ліва LED', 100, 5, 1)");
	await run("INSERT INTO deal_items (deal_id, slug, name, quantity, unit_price_minor) VALUES (1, '1', 'Яскрава фара', 1, 300), (2, '1', 'Фара', 1, 300), (1, 'x', 'Яблуко', 1, 100), (3, 'x', 'Апельсин', 1, 100), (3, NULL, 'Послуга', 1, 50)");
	const { top_products } = await report({ DB }, new URL("https://crm.test/api/reports"));
	assert.deepEqual(top_products.map((p) => [p.k, p.name, p.qty, p.sum_minor]), [["1", "Фара ліва LED", 2, 600], ["x", "Апельсин", 2, 200], ["Послуга", "Послуга", 1, 50]]);
});
