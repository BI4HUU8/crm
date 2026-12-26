/*
 * «Завдання»: клік по рядку відкриває «Редагувати», згоди з форми сайту не видно, але вона лишається в базі,
 * із завдання створюється замовлення, видно телефон контакта, масові дії міняють лише вибране, випадаючий список відкривається після повного кліку, а не від натискання кнопки миші.
 *   node tests/tasks.mjs
 */
import { site, page, br, ok, result } from "./crm-page.mjs";

const CONSENT = "Згода на обробку даних: Згода на обробку персональних даних, щоб відповісти на звернення. Напис на сайті: «Згоден»";
const s = await site("later");
await s.api("POST", "/api/activities", { type: "note", subject: "Лист", notes: "Є фара?\n" + CONSENT + "\nУ формі вказано: Оля" });
const p = await page(s);
const mouse = (type, x, y) => p.tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
const at = (sel) => p.run(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
const opened = () => p.run('document.querySelector("#modal").open');
try {
	await p.go("activities");
	const text = await p.run('document.querySelector("tr[data-task]").textContent');
	ok("у списку згоди немає, решта тексту є", !text.includes("Згода") && text.includes("Є фара?") && text.includes("У формі вказано: Оля"), text);

	await p.run('document.querySelector("tr[data-task] summary").click()');
	ok("«показати все» форму не відкриває", !await opened());
	await p.run('document.querySelector("tr[data-task] td").click()');
	ok("клік поруч із «Готово» форму не відкриває", !await opened());
	await p.run('document.querySelector("tr[data-task] td:nth-child(3)").click()');
	ok("клік по рядку відкриває «Редагувати»", await opened() && await p.run('document.querySelector("#formTitle").textContent') === "Редагувати: Завдання");
	const notes = await p.run('document.querySelector("#f_notes").value');
	ok("у формі згоди немає", notes === "Є фара?\nУ формі вказано: Оля", notes);

	await p.run('(() => { window.pickers = 0; HTMLSelectElement.prototype.showPicker = function () { window.pickers++; }; })()');
	const [x, y] = await at("#f_contact_id");
	await mouse("mousePressed", x, y);
	const down = await p.run('[window.pickers, document.querySelector("#f_contact_id").matches(":open")]');
	await mouse("mouseReleased", x, y);
	const up = await p.run('window.pickers');
	ok("список відкривається після відпускання кнопки", down[0] === 0 && !down[1] && up === 1, { down, up });

	await p.run('(() => { document.querySelector("#f_notes").value = "Відповіли"; document.querySelector("#saveBtn").click(); })()');
	await p.until('!document.querySelector("#modal").open');
	const [row] = await s.rows("SELECT notes FROM activities");
	ok("після правки нотаток згода лишилася в базі", row.notes === "Відповіли\n" + CONSENT, row);

	for (const subject of ["А", "Б", "В"]) await s.api("POST", "/api/activities", { subject });
	await s.api("PUT", "/api/settings", { delete_buttons: "1" });
	const q = await page(s);
	const click = (sel) => q.run(`document.querySelector(${JSON.stringify(sel)}).click()`);
	const count = () => q.run('document.querySelector("#pickCount").textContent');
	await q.go("activities");
	ok("нічого не вибрано — кнопок немає", await q.run('[...document.querySelectorAll("[data-bulk]")].every((b) => b.hidden)'));
	await click("#pickAll");
	ok("«Вибрати всі»", await count() === "Вибрано: 4", await count());
	await click('[data-bulk="done"]');
	await q.until('state.data.activities.every((a) => a.done) && !document.querySelector("#pickCount").textContent');
	const done = await s.rows("SELECT done FROM activities");
	ok("«Готово» для всіх", done.length === 4 && done.every((r) => r.done === 1), done);
	const log = await s.rows("SELECT changes FROM audit_log WHERE entity = 'activities' AND action = 'update' AND changes LIKE '%done%'");
	ok("у журналі запис на кожне завдання", log.length === 4 && log.every((r) => r.changes === '{"done":[0,1]}'), log);

	const [a, b] = (await s.rows("SELECT id FROM activities WHERE subject IN ('А', 'Б') ORDER BY id")).map((r) => r.id);
	await click(`[data-pick="${a}"]`);
	await click(`[data-pick="${b}"]`);
	await q.run(`(() => { const i = document.querySelector("#q"); i.value = "Б"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
	ok("сховане пошуком випадає з вибраного", await count() === "Вибрано: 1", await count());
	await click('[data-bulk="delete"]');
	await click('dialog.ask button[value=""]');
	ok("«Скасувати» нічого не видаляє", (await s.rows("SELECT id FROM activities")).length === 4);
	await click('[data-bulk="delete"]');
	await click('dialog.ask button[value="1"]');
	await q.until('state.data.activities.length === 3');
	const left = (await s.rows("SELECT id FROM activities")).map((r) => r.id);
	ok("видалено лише вибране", left.length === 3 && !left.includes(b) && await q.run("state.data.activities.length") === 3, left);
	const wrong = await Promise.all([{ ids: [] , action: "done" }, { ids: ["1"], action: "done" }, { ids: [a], action: "drop" }].map((x) => s.api("POST", "/api/activities/bulk", x)));
	ok("некоректний запит — 400", wrong.every((r) => r.status === 400), wrong);

	const [client] = await s.rows("SELECT id FROM contacts LIMIT 1");
	const task = (await s.api("POST", "/api/activities", { type: "note", subject: "Лист із сайту", notes: "Потрібна фара\n" + CONSENT, contact_id: client.id })).body;
	const t = await page(s);
	const has = (sel) => t.run(`!!document.querySelector(${JSON.stringify(sel)})`);
	const press = (sel) => t.run(`document.querySelector(${JSON.stringify(sel)}).click()`);
	const open = () => press(`tr[data-task="${task.id}"] td:nth-child(3)`);
	await t.go("activities");
	const tel = `tr[data-task="${task.id}"] a.tel[href="tel:0501112233"]`;
	ok("телефон контакта в списку", await has(tel));
	await t.run(`(() => { const a = document.querySelector(${JSON.stringify(tel)}); a.addEventListener("click", (e) => e.preventDefault()); a.click(); })()`);
	ok("клік по телефону форму не відкриває", !await t.run('document.querySelector("#modal").open'));
	await open();
	ok("телефон контакта в картці", await has('#taskTel a[href="tel:0501112233"]'));
	await t.run('(() => { const c = document.querySelector("#f_contact_id"); c.value = ""; c.onchange(); })()');
	ok("контакт знято — телефону немає", !await has("#taskTel a"));
	await press("#cancelBtn");
	await open();
	await t.run('(() => { const n = document.querySelector("#f_subject"); n.value = "Інше"; n.dispatchEvent(new Event("input", { bubbles: true })); })()');
	await press("#createDealBtn");
	ok("незбережене в завданні — CRM перепитує", await has("dialog.ask"));
	await press('dialog.ask button[value=""]');
	await t.until('!document.querySelector("dialog.ask")');
	ok("«Скасувати» лишає завдання відкритим", await t.run('document.querySelector("#f_subject").value') === "Інше");
	await press("#cancelBtn");
	await open();
	await press("#createDealBtn");
	const form = await t.run('["title", "contact_id", "notes"].map((k) => document.querySelector("#f_" + k).value)');
	ok("замовлення має контакт і текст, без згоди", JSON.stringify(form) === JSON.stringify(["", String(client.id), "Потрібна фара"]), form);
	const before = (await s.rows("SELECT id FROM deals")).length;
	await t.run('(() => { document.querySelector("#f_title").value = "Фара з листа"; document.querySelector("#saveBtn").click(); })()');
	await t.until('state.data.deals.some((d) => d.title === "Фара з листа")');
	const made = await s.rows("SELECT id, contact_id FROM deals WHERE title = 'Фара з листа'");
	const linked = await s.rows("SELECT deal_id, notes FROM activities WHERE id = " + task.id);
	ok("одне замовлення, привʼязане до завдання", made.length === 1 && (await s.rows("SELECT id FROM deals")).length === before + 1 && made[0].contact_id === client.id
		&& linked[0].deal_id === made[0].id && linked[0].notes.includes(CONSENT), { made, linked });
	ok("помилок на сторінці немає", !p.tab.errors.length && !q.tab.errors.length && !t.tab.errors.length, [p.tab.errors, q.tab.errors, t.tab.errors]);
} finally { await br.close(); }
process.exit(result.bad ? 1 : 0);
