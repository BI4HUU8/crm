/*
 * CSV «Замовлення»: ті самі отримувач і адреса, що в CRM, і телефони, які таблиця не псує.
 *
 *   node --test tests/reports.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { d1, context } from "./worker-env.mjs";

const { Orders } = await import("../worker.js");
const { exportCsv } = await import("../reports.js");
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
