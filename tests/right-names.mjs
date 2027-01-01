/*
 * Контакт із посадою — за іменем, а не за посадою; готовий текст — той, що на кнопці, хоч список текстів тим часом змінили деінде;
 * товар, чий ID сам починається з «ID», і «ID», після якого номер ще не дописали.
 *   node tests/right-names.mjs
 */
import { site, page, tools, br, ok, result } from "./crm-page.mjs";

const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);

try {
	const s = await site("later"), make = async (path, body) => (await s.api("POST", "/api/" + path, body)).body, put = (path, body) => s.api("PUT", "/api/" + path, body);
	const id = s.deal.id, texts = (...names) => put("settings", { msg_templates: names.map((n) => n + "\nтекст " + n).join("\n\n") });
	await put("settings", { tgc_token: "1:a", delete_buttons: "1" });
	await texts("Перший", "Другий");
	await s.DB.prepare(`INSERT INTO conversations (channel, external_id, name, contact_id, last_message, last_at, subscribed, unread) VALUES ('telegram', '1', 'Оля ТГ', ${s.deal.contact_id}, 'привіт', '2026-12-20 10:00:00', 1, 0)`).run();
	const boss = await make("contacts", { first_name: "Іван", last_name: "Петренко", phone: "0671234567", title: "Менеджер" });
	for (const [name, slug] of [["Ручка", "ID-100"], ["Фара", "5"], ["Бампер", "15"]]) await make("products", { name, slug, price_minor: 100, stock: 5 });
	const p = await page(s), js = await tools(p);

	/* ---------- контакт із посадою ---------- */
	await p.go("contacts");
	same("видалення контакта з посадою питає про людину", await js(`one('[data-del="contacts:${boss.id}"]').click(); await till(() => one("dialog.ask[open]")); const t = text("dialog.ask[open] p");
		one('dialog.ask[open] button[value=""]').click(); await rest(60); return t`), "Видалити «Іван Петренко»?");
	same("новий контакт із посадою — теж за іменем", await js(`one("#newBtn").click(); put("#f_full_name", "Ганна Нова"); put("#f_title", "Бухгалтер"); one("#saveBtn").click(); await till(() => toasts().length); return toasts()`), ["Створено: Ганна Нова"]);

	/* ---------- «Склад»: ID, що сам починається з «ID» ---------- */
	await p.go("products");
	same("пошук за ID у «Складі»", await js(`const out = {}; for (const q of ["ID-100", "id-1", "Ручка ID-100", "Ручка · ID ID-100", "100", "ID 5", "id5", "Фара · ID", "Фара · ID 5", "ID"]) {
		put("#q", q); await rest(60); out[q] = [...document.querySelectorAll("#view [data-prod-row] .c-name")].map((x) => x.innerText.trim()).join(); } put("#q", ""); await rest(60); return out`),
	{ "ID-100": "Ручка", "id-1": "Ручка", "Ручка ID-100": "Ручка", "Ручка · ID ID-100": "Ручка", "100": "Ручка", "ID 5": "Фара", "id5": "Фара", "Фара · ID": "Фара", "Фара · ID 5": "Фара", "ID": "Бампер,Ручка,Фара" });

	/* ---------- готові тексти змінили в іншій вкладці ---------- */
	const names = (box) => `[...document.querySelectorAll("${box} button")].map((b) => b.textContent)`;
	/* Натиснути кожну кнопку по черзі: що вона вставила й чи не сталося помилки */
	const press = (box, field, err) => `const got = []; for (const b of document.querySelectorAll("${box} button")) { put("${field}", ""); b.click(); await rest(40); got.push(b.textContent + " → " + one("${field}").value); } put("${field}", ""); return [got, text("${err}")]`;
	await p.go("messages");
	await js(`await till(() => one("[data-conv]")); one("[data-conv]").click(); await till(() => one("#convTpl button")); one("#convText").focus(); return 1`);
	await texts("Другий");
	same("«Повідомлення», у полі пишуть: кнопка вставляє свій текст", await js(`await pollNewOrders(); await rest(60); ${press("#convTpl", "#convText", "#convErr")}`), [["Перший → текст Перший", "Другий → текст Другий"], ""]);
	await p.go("deals");
	await js(`openDealCard(${id}); await till(() => one("#dcTpl button")); put("#dcText", "недописане"); return 1`);
	await texts("Третій", "Другий");
	same("картка, у якій пишуть листа: кнопка вставляє свій текст", await js(`await pollNewOrders(); await rest(60); ${press("#dcTpl", "#dcText", "#dcErr")}`), [["Другий → текст Другий"], ""]);
	same("… а нічого не пишуть — кнопки вже нові", await js(`await pollNewOrders(); await till(() => document.querySelectorAll("#dcTpl button").length === 2); return ${names("#dcTpl")}`), ["Третій", "Другий"]);

	same("помилок на сторінці немає", p.tab.errors, []);
} catch (e) { ok("тест дійшов до кінця", false, String(e.stack || e)); }
await br.close();
console.log(result.bad ? "Не пройшло: " + result.bad : "Усе гаразд");
process.exit(result.bad ? 1 : 0);
