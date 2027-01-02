/*
 * Картка показує ту розмову, куди піде ТТН; мінімум у «Складі», змінений деінде; власна сума, доки в іншому замовленні ще зберігається товар;
 * завдання замовлення, старіші за показані; вибрані у «Звітах» дати; «Тест» у Telegram двічі; «Додати» товар із розкритим списком; видалення компанії; «ID 5» у «Складі».
 *   node tests/right-chat.mjs
 */
import { site, page, tools, br, net, ok, result } from "./crm-page.mjs";

const sent = []; // message_id у кожного повідомлення свій: друге з тим самим CRM вважає повтором і не записує
let call = 0;
net.other = (url) => {
	if (url.host === "api.telegram.org") { sent.push(url.pathname.split("/").pop()); return Response.json({ ok: true, result: { username: "b", url: "", message_id: ++call } }); }
	return /instagram|facebook/.test(url.host) ? Response.json({ message_id: "m" + Math.random(), recipient_id: "1" }) : null;
};
const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);

try {
	const s = await site("later"), make = async (path, body) => (await s.api("POST", "/api/" + path, body)).body, put = (path, body) => s.api("PUT", "/api/" + path, body);
	const a = s.deal.id, olia = s.deal.contact_id, petro = (await make("contacts", { first_name: "Петро", phone: "0671234567" })).id;
	const b = (await make("deals", { title: "Бампер", contact_id: petro })).id;
	const talk = (id, ch, name, contact, phone, day) => s.DB.prepare(`INSERT INTO conversations (channel, external_id, name, contact_id, phone, last_message, last_at, subscribed, unread) VALUES ('${ch}', '${id}', '${name}', ${contact}, ${phone}, 'привіт', '2026-12-${day} 10:00:00', 1, 0)`).run();
	await talk(1, "telegram", "Оля ТГ", olia, "NULL", 20);
	await talk(2, "instagram", "olia_ig", olia, "NULL", 22);
	await talk(3, "telegram", "Петро ТГ", "NULL", "'380671234567'", 19);
	await put("settings", { tgc_token: "1:a", ig_token: "A", tg_token: "1:b", tg_chat_id: "5", companies: "1", delete_buttons: "1" });
	const lamp = await make("products", { name: "Фара", slug: "1", price_minor: 10000, stock: 50, min_stock: 1, track: 1 });
	await make("products", { name: "Бампер", slug: "2", price_minor: 25000, stock: 50 });
	const p = await page(s), js = await tools(p);
	await js(`Object.assign(window, { shut: async () => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); await rest(60); },
		card: async (id) => { await shut(); await pollNewOrders(); openDealCard(id); await till(() => one("#dcLink")); await rest(100); },
		auto: async (id) => { dealChat.deal = dealChat.conv = null; state.conv.old = true; await card(id); return one("#dcLink").options[0].textContent.replace(/^— за контактом: | —$/g, ""); },
		asked: async () => { await till(() => one("dialog.ask[open]")); return text("dialog.ask[open]"); },
		answer: async (yes) => { one(yes ? "dialog.ask[open] .primary" : 'dialog.ask[open] button[value=""]').click(); await rest(250); } }); return 1`);

	/* ---------- розмова картки = куди піде ТТН ---------- */
	let n = 0;
	/* Номер вносять у вікні «Посилка»: яку розмову обіцяла картка і хто справді отримав ТТН */
	const ttn = async (id) => {
		const number = "2045000000001" + n++, label = await js(`return auto(${id})`);
		await js(`openNpModal(${id}); await rest(50); if (one("#npSecond")) one("#npSecond").click(); put("#npNumber", "${number}"); one("#npSaveBtn").click(); await till(() => !one("#npModal").open || text("#npErr")); await rest(100); await shut(); return 1`);
		const to = await s.rows(`SELECT c.name FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE m.direction = 'out' AND instr(m.text, '${number}') > 0`);
		return [label, to.map((r) => r.name).join()];
	};
	same("у клієнта Telegram і новіший Instagram: картка показує Telegram, туди йде й ТТН", await ttn(a), ["TG · Оля ТГ", "Оля ТГ"]);
	same("розмова знайдена за номером телефону: ТТН іде в неї ж", await ttn(b), ["TG · Петро ТГ", "Петро ТГ"]);
	await put("settings", { client_ttn_tg: "0", client_ttn_other: "1" });
	same("ТТН увімкнено лише для Instagram: картка показує Instagram", await ttn(a), ["IG · olia_ig", "olia_ig"]);
	await put("settings", { client_ttn_tg: "1" });
	await s.DB.prepare("UPDATE conversations SET subscribed = 0 WHERE id = 1").run();
	same("бота заблоковано: і картка, і ТТН — Instagram", await ttn(a), ["IG · olia_ig", "olia_ig"]);
	await s.DB.prepare("UPDATE conversations SET subscribed = 1, last_at = '2026-12-20 10:00:00' WHERE id = 1").run();
	await put("settings", { client_ttn_other: "0" });
	await talk(4, "telegram", "Оля нова", olia, "NULL", 21);
	same("дві розмови в Telegram: обидва беруть ту, де писали останньою", await ttn(a), ["TG · Оля нова", "Оля нова"]);
	same("розмова з Telegram старіша за показані: картка бере її з бази", await js(`await loadConversations(); state.conv.list = state.conv.list.filter((c) => c.id === 2); state.conv.full = false; dealChat.deal = dealChat.conv = null;
		await shut(); openDealCard(${a}); await till(() => dealChat.conv); const r = dealChat.conv.name; state.conv.old = true; await loadConversations(); await shut(); return r`), "Оля нова");

	/* ---------- «Склад» ---------- */
	const min = async () => (await s.rows("SELECT min_stock FROM products WHERE id = " + lamp.id))[0].min_stock, field = `one("#p-min_stock-${lamp.id}")`;
	await js(`openTab("products"); await pollNewOrders(); await rest(100); return 1`);
	await put("products/" + lamp.id, { min_stock: 20 });
	const no = await js(`pick(${field}, "3"); const q = await asked(); await answer(false); return [q, ${field}.value, toasts().includes("Збережено")]`);
	ok("мінімум змінили деінде: CRM перепитує й називає товар", no[0].includes("«Фара»: мінімальний залишок") && no[0].includes("20 шт."), no[0]);
	same("… «Скасувати» лишає чуже", [no[1], no[2], await min()], ["20", false, 20]);
	await put("products/" + lamp.id, { min_stock: 30 });
	same("… «Замінити» записує своє", [await js(`pick(${field}, "4"); await asked(); await answer(true); return ${field}.value`), await min()], ["4", 4]);
	const own = await js(`lag = 80; for (const v of ["5", "6", "7"]) { pick(${field}, v); await rest(30); } await rest(500); pick(${field}, "8"); pick(one("#p-track-${lamp.id}"), ""); one("#p-track-${lamp.id}").click(); await rest(500); lag = 5; return document.querySelectorAll("dialog.ask").length`);
	same("… власні зміни поспіль — без запитань", [own, await min()], [0, 8]);
	await make("products", { name: "Лампа 12 В, 1 шт.", slug: "31", price_minor: 100, stock: 5 });
	await make("products", { name: "Фара VW ID 4", slug: "12", price_minor: 100, stock: 5 });
	same("пошук «ID 1» — лише товар із цим ID, хоч «1» є й в інших; «ID 3» — ще не дописаний; «ID 4» — і в назві", await js(`await pollNewOrders(); const out = [];
		for (const q of ["ID 1", "id1", "Фара · ID 1", "Лампа ID 1", "ID 3", "ID 7", "ID 4", "1"]) { put("#q", q); await rest(300); out.push([...document.querySelectorAll("#view [data-prod-row] .c-name")].map((x) => x.innerText[0] + x.innerText.length).join()); } put("#q", ""); await rest(300); return out`),
	["Ф4", "Ф4", "Ф4", "", "Л17", "", "Ф12", "Л17,Ф4,Ф12"]);

	/* ---------- сума, доки зберігається інше замовлення ---------- */
	const ia = (await make("deal_items", { deal_id: a, slug: "1", quantity: 1 })).id, ib = (await make("deal_items", { deal_id: b, slug: "2", quantity: 1 })).id;
	const sum = await js(`openTab("deals"); await card(${a}); lag = 250; pick(one('[data-item="${ia}"]'), "2"); await rest(40); one("#modal").close(); await rest(20); openDealCard(${b}); await rest(30); pick(one('[data-item="${ib}"]'), "3"); await rest(20);
		const el = one("#cardSum"); el.focus(); put("#cardSum", "600"); pick(el, "600"); await rest(2800); lag = 5; const q = text("dialog.ask[open]"); await shut(); return q`);
	same("своя кількість і сума, доки в іншому замовленні зберігається товар, — без запитань", [sum, (await s.rows("SELECT amount FROM deals WHERE id = " + b))[0].amount], ["", 600]);
	await js(`await card(${b}); return 1`);
	await put("deals/" + b, { amount: 777 });
	const theirs = await js(`const el = one("#cardSum"); el.focus(); put("#cardSum", "650"); pick(el, "650"); const q = await asked(); await answer(false); await shut(); return q`);
	ok("… а суму, змінену деінде, перепитує й далі", theirs.includes("777"), theirs);

	/* ---------- «Додати» товар і розкритий список ---------- */
	await js(`await card(${a}); put("#itemProduct", "2"); lag = 250; one("#itemAdd").click(); return 1`);
	const at = await js(`const el = one("#cardStage"); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.left + 20, r.top + r.height / 2]`);
	for (const type of ["mousePressed", "mouseReleased"]) await p.tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
	const state = `[!!one("#fields select:open"), one("#itemAdd").disabled, document.querySelectorAll("#fields [data-item]").length]`;
	same("доки додавали товар, розкрили «Статус»: список не закрився, «Додати» знову діє", await js(`await rest(1300); lag = 5; return ${state}`), [true, false, 1]);
	for (const type of ["keyDown", "keyUp"]) await p.tab.send("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
	same("… закрили без вибору — товар одразу в картці", await js(`await rest(800); const r = ${state}; await shut(); return r`), [false, false, 2]);

	/* ---------- «Звіти» ---------- */
	await js(`openTab("reports"); await till(() => one("#repFrom") && state.report.data); await rest(100); put("#repFrom", "2026-01-01"); return 1`);
	await make("deals", { title: "Нове", amount: 5 });
	same("вибрана дата лишається після нового замовлення", await js(`await pollNewOrders(); await rest(200); return [one("#repFrom").value, state.report.from === "2026-01-01"]`), ["2026-01-01", false]);
	same("… «Показати» бере її, а «7 днів» — замінює", await js(`one("#repApply").click(); await till(() => state.report.data); await rest(50); const out = [state.report.from, one("#repFrom").value]; put("#repFrom", "2026-02-02");
		one('[data-rep-preset="7d"]').click(); await till(() => state.report.data); await rest(50); return [...out, one("#repFrom").value === state.report.from && state.report.from > "2026-12-01"]`), ["2026-01-01", "2026-01-01", true]);

	/* ---------- «Тест» двічі ---------- */
	await js(`openTab("settings"); await till(() => one("#tgTest")); await rest(150); return 1`);
	const twice = async (q) => { sent.length = 0; const off = await js(`lag = 200; const el = one("${q}"); el.click(); await rest(60); el.click(); await rest(700); lag = 5; return el.disabled`); return [sent.filter((m) => m === "sendMessage").length, off]; };
	same("«Тест» і «Тест замовлення» натиснули двічі — по одному повідомленню, і кнопка знову діє", [await twice("#tgTest"), await twice("#tgTestOrder")], [[1, false], [1, false]]);
	same("… після збою — теж діє", await js(`broken = "/telegram/test"; one("#tgTest").click(); await rest(200); broken = ""; return [one("#tgTest").disabled, text("#tgMsg").includes("Помилка")]`), [false, true]);

	/* ---------- компанія ---------- */
	const firm = (await make("companies", { name: "ТОВ Ромашка" })).id, empty = (await make("companies", { name: "Порожня" })).id;
	await put("contacts/" + olia, { company_id: firm });
	for (const id of [a, b]) await put("deals/" + id, { company_id: firm });
	const ask = (id, yes) => js(`await pollNewOrders(); openTab("companies"); await rest(100); one('[data-del="companies:${id}"]').click(); const q = await asked(); await answer(${yes}); return q`);
	const firmAsk = await ask(firm, false);
	ok("видалення компанії каже, скільки контактів і замовлень лишаться без неї", firmAsk.includes("контактів — 1, замовлень — 2"), firmAsk);
	const emptyAsk = await ask(empty, true);
	ok("… а про порожню — лише питає", emptyAsk.includes("«Порожня»") && !emptyAsk.includes("лишаться"), emptyAsk);
	same("… видалено саме її", (await s.rows("SELECT name FROM companies")).map((r) => r.name), ["ТОВ Ромашка"]);

	/* ---------- завдання, що не вмістилися в ліміт ---------- */
	await make("activities", { type: "task", subject: "Передзвонити Олі", deal_id: a, done: 1 });
	await make("activities", { type: "task", subject: "Без терміну", deal_id: a });
	await s.DB.prepare("WITH RECURSIVE t(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM t WHERE n < 101) INSERT INTO activities (type, subject, due_date, done) SELECT 'task', 'Т' || n, '2026-12-30', 0 FROM t").run();
	await put("settings", { list_limit: "100" });
	const inCard = `[...document.querySelectorAll("#fields [data-card-task]")].map((x) => x.textContent)`;
	same("у картці всі завдання замовлення, навіть поза «Скільки записів показувати»", await js(`await pollNewOrders(); await card(${a}); const r = ${inCard}; await shut(); return [settings.list_limit, state.data.activities.length, r]`), ["100", 102, ["Без терміну", "Передзвонити Олі"]]);
	same("… і коли перечитали самі завдання", await js(`await loadLists(["activities"]); await card(${a}); const r = ${inCard}; await shut(); return r`), ["Без терміну", "Передзвонити Олі"]);

	/* ---------- вкладення без адреси: Instagram її не завжди дає ---------- */
	await s.DB.prepare(`INSERT INTO messages (conversation_id, direction, attachments) VALUES (2, 'in', '[{"type":"share","url":""}]'), (2, 'in', '[{"type":"image","url":"https://x.test/1.jpg"}]')`).run();
	same("вкладення без адреси — словами, а не порожня бульбашка; з адресою — як було", await js(`openTab("messages"); await openConversation(2); await till(() => document.querySelectorAll("#convMsgs .bub").length > 1);
		return [...document.querySelectorAll("#convMsgs .bub")].slice(-2).map((b) => [b.firstElementChild.textContent, !!b.querySelector("a"), !!b.querySelector("img")])`), [["📎 допис", false, false], ["", true, true]]);

	same("помилок на сторінці немає", p.tab.errors, []);
} catch (e) { ok("тест дійшов до кінця", false, String(e.stack || e)); }
await br.close();
console.log(result.bad ? "Не пройшло: " + result.bad : "Усе гаразд");
process.exit(result.bad ? 1 : 0);
