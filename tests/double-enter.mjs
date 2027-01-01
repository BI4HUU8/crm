/*
 * Подвійний Enter у товарі картки; розмова замовлення, старіша за показані; «Налаштування», які тим часом змінили деінде;
 * хибне «незбережене» у списках; фокус після закриття картки; звук до першого кліку; пробіли в оплаті.
 *   node tests/double-enter.mjs
 */
import { site, page, tools, br, net, ok, result } from "./crm-page.mjs";

net.other = (url) => url.host === "api.telegram.org" ? Response.json({ ok: true, result: { message_id: 1, username: "bot" } }) : null;

try {
	const s = await site("later"), make = async (path, body) => (await s.api("POST", "/api/" + path, body)).body, put = (path, body) => s.api("PUT", "/api/" + path, body);
	const a = s.deal.id, client = s.deal.contact_id;
	await make("products", { name: "Лампа", slug: "L1", price_minor: 10000, stock: 50, track: 1 });
	await make("products", { name: "Скло", slug: "S1", price_minor: 5000, stock: 50, track: 1 });
	const p = await page(s), js = await tools(p);
	const press = async (k, code, text) => { for (const type of ["keyDown", "keyUp"]) await p.tab.send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: code, ...(text && type === "keyDown" ? { text } : {}) }); };
	const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);
	await js(`window.card = async (id) => { openDealCard(id); await till(() => dealChat.deal === id); await rest(150); };
		window.enter = (q) => one(q).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
		window.choose = (q, v) => { const el = one(q); el.value = v; for (const t of ["input", "change"]) el.dispatchEvent(new Event(t, { bubbles: true })); };
		window.goods = (id) => state.data.deal_items.filter((i) => i.deal_id === id).map((i) => i.slug + "×" + i.quantity); return 1`);

	/* Товар */
	const count = async () => (await s.rows(`SELECT slug, quantity FROM deal_items WHERE deal_id = ${a} ORDER BY id`)).map((i) => i.slug + "×" + i.quantity);
	await js(`await card(${a}); lag = 300; put("#itemProduct", "Лампа · ID L1"); put("#itemQty", "2"); enter("#itemProduct"); await rest(60); enter("#itemProduct"); enter("#itemQty"); await till(() => goods(${a}).length); await rest(900); lag = 5; return 1`);
	same("Enter кілька разів поспіль — одна позиція", [await count(), await js(`return [one("#itemProduct").value, one("#itemAdd").disabled, one("#cardSum").value]`)], [["L1×2"], ["", false, "200"]]);
	await js(`put("#itemProduct", "Лампа · ID L1"); put("#itemQty", "2"); enter("#itemProduct"); await till(() => goods(${a}).length === 2); await rest(150); return 1`);
	same("… а вписаний ще раз потім — додається", await count(), ["L1×2", "L1×2"]);
	await js(`lag = 250; put("#itemProduct", "Лампа · ID L1"); enter("#itemProduct"); await rest(40); put("#itemProduct", "Скло · ID S1"); enter("#itemProduct"); await till(() => goods(${a}).length === 4); await rest(900); lag = 5; return 1`);
	same("… і два різні поспіль — обидва", (await count()).slice(2), ["L1×1", "S1×1"]);
	same("товар не додано — Enter пробує ще раз", await js(`lose = "POST /api/deal_items"; put("#itemProduct", "Скло · ID S1"); put("#itemQty", "3"); enter("#itemQty"); await rest(300); const was = [text("#itemErr") !== "", goods(${a}).length]; enter("#itemQty"); await till(() => goods(${a}).length === 5); await rest(150); closeForm(); return [was, goods(${a}).length]`), [[true, 4], 5]);
	same("товар у формі нового замовлення — теж раз", await js(`openForm("deals", null); await rest(50); put("#itemProduct", "Лампа · ID L1"); enter("#itemProduct"); const one1 = draft.length; await rest(30); put("#itemProduct", "Лампа · ID L1"); enter("#itemProduct"); await rest(30); const r = [one1, draft.length]; draft = []; closeForm(); return r`), [1, 2]);

	/* «Незбережене» у списках */
	same("у списку повернули «—» — нічого не набрано", await js(`openForm("activities", null); const was = []; choose("#f_contact_id", "${client}"); was.push(dirty(one("#modal"))); choose("#f_contact_id", ""); was.push(dirty(one("#modal"))); closeForm(); return was`), [true, false]);
	const task = await make("activities", { subject: "Подзвонити", contact_id: client, type: "task" });
	same("… а прибрали вибраний контакт — набрано", await js(`await pollNewOrders(); openForm("activities", state.data.activities.find((t) => t.id === ${task.id})); const was = []; choose("#f_contact_id", ""); was.push(dirty(one("#modal"))); choose("#f_contact_id", "${client}"); was.push(dirty(one("#modal"))); closeForm(); return was`), [true, false]);

	/* Розмова замовлення */
	await s.rows(`INSERT INTO conversations (id, channel, external_id, name, last_message, last_at, unread) VALUES (11, 'telegram', '1011', 'Петро', 'п', '2026-12-23 09:05:00', 0)`);
	same("розмову не привʼязано через збій — у вікні нічого незбереженого", await js(`state.conv.old = true; await card(${a}); await till(() => one("#dcLink")); lose = "PUT /api/deals/${a}"; choose("#dcLink", "11"); await rest(300); return [text("#dcErr") !== "", one("#dcLink").value, dirty(one("#modal"))]`), [true, "", false]);
	await put("deals/" + a, { title: "Змінено деінде" });
	same("… і картка далі оновлюється", await js(`await pollNewOrders(); await rest(200); const t = text("#formTitle"); closeForm(); return t.includes("Змінено деінде")`), true);
	await s.rows(`INSERT INTO conversations (id, channel, external_id, name, last_message, last_at, unread, contact_id) VALUES (5, 'instagram', '1005', 'Потрібна', 'а', '2026-01-02 09:00:00', 0, ${client}), (6, 'telegram', '1006', 'Не та', 'б', '2026-12-23 10:00:00', 0, ${client})`);
	await s.rows(`INSERT INTO conversations (id, channel, external_id, name, last_message, last_at, unread) VALUES ` + Array.from({ length: 320 }, (_, i) => `(${1000 + i}, 'telegram', 'x${i}', 'Інший ${i}', 'т', '2026-12-22 10:00:00', 0)`).join(","));
	await put("deals/" + a, { conversation_id: 5 });
	const open = `state.conv.old = true; state.conv.list = []; await pollNewOrders(); await card(${a}); await till(() => dealChat.conv || dealChat.err); await rest(100);`;
	same("картка відкриває привʼязану розмову, хоч вона й старіша за показані", await js(`${open} const r = [dealChat.conv?.id, one("#dcLink").value, state.conv.list.length > 300]; closeForm(); return r`), [5, "5", true]);
	same("… уже відкрита лишається й тоді, коли список не дочитався", await js(`broken = "/conversations?id=5"; ${open} broken = ""; const r = [dealChat.conv?.id, one("#dcLink").value]; closeForm(); return r`), [5, "5"]);
	same("… не завантажилась — каже про це, а не показує іншу", await js(`dealChat.deal = dealChat.conv = null; broken = "/conversations?id=5"; ${open} broken = ""; return [dealChat.conv, !!one("#dcText"), text("#dealChatBox").includes("не завантажено"), one("#dcLink").selectedOptions[0].text]`), [null, false, true, "— привʼязану розмову не завантажено —"]);
	same("… «Повторити» — відкриває її", await js(`one("#dcRetry").click(); await till(() => dealChat.conv); await rest(100); const r = dealChat.conv.id; closeForm(); return r`), 5);
	await put("deals/" + a, { conversation_id: null });
	same("без привʼязки — розмова контакта, як і було", await js(`${open} const r = dealChat.conv?.id; closeForm(); return r`), 6);

	/* «Налаштування» змінили деінде */
	const saved = async (...keys) => { const x = (await s.api("GET", "/api/settings")).body; return keys.map((k) => x[k] || ""); };
	const GROUPS = [["tplSave", "tplMsg", "tplTtn", "client_ttn_text", "ТТН {ttn}", "msg_templates", "Нова\nТекст"], ["ocSave", "ocMsg", "ocText", "order_chat_text", "Пишіть", "viber_phone", "+380501112233"], ["tgcSave", "tgcMsg", "tgcWelcome", "tgc_welcome", "Вітаємо", "tgc_about", "Про нас"]];
	for (const [button, msg, field, key, mine, other, theirs] of GROUPS) {
		await js(`openTab("deals"); openTab("settings"); await rest(80); return 1`);
		await put("settings", { [other]: theirs });
		await js(`put("#${field}", ${JSON.stringify(mine)}); one("#${button}").click(); await till(() => text("#${msg}").includes("Збережено")); return 1`);
		same(`${button}: збережено своє, чуже не стерто`, await saved(key, other), [mine, theirs]);
		same("… і воно вже на екрані, незбереженого немає", await js(`return [one("#" + SETTING_FIELDS["${other}"]).value, settingsTyped()]`), [theirs, false]);
	}
	await put("settings", { order_chat_text: "Чуже" });
	same("те саме поле змінили деінде — питає", await js(`put("#ocText", "Моє"); one("#ocSave").click(); await till(() => one("dialog.ask")); const q = text("dialog.ask p"); one("dialog.ask .btn").click(); await till(() => text("#ocMsg").includes("Не збережено")); return [q.includes("Чуже"), one("#ocText").value, settingsTyped()]`), [true, "Моє", true]);
	same("… відмовились — лишилося чуже", await saved("order_chat_text"), ["Чуже"]);
	await js(`one("#ocSave").click(); await till(() => one("dialog.ask")); one("dialog.ask .primary").click(); await till(() => text("#ocMsg").startsWith("Збережено")); return 1`);
	same("… погодились — записалося своє", [await saved("order_chat_text"), await js(`return settingsTyped()`)], [["Моє"], false]);
	await put("settings", { order_chat_text: "Ще чуже", tg_chat_id: "77" });
	same("незаймані поля оновлюються самі, набране лишається", await js(`put("#ocWelcome", "Пишу"); await pollNewOrders(); await rest(150); return [one("#ocText").value, one("#tgChatInput").value, one("#ocWelcome").value, settingsTyped()]`), ["Ще чуже", "77", "Пишу", true]);
	same("дописане, доки зберігається, — ще не збережене", await js(`lag = 200; one("#ocMsg").textContent = ""; one("#ocSave").click(); await rest(300); put("#ocWelcome", "Пишу далі"); await till(() => text("#ocMsg").includes("Збережено")); await rest(50); lag = 5; const r = [one("#ocWelcome").value, settingsTyped()]; put("#ocWelcome", "Пишу"); r.push(settingsTyped()); openTab("deals"); return r`), ["Пишу далі", true, false]);
	same("… у базі — те, що пішло", await saved("order_chat_welcome"), ["Пишу"]);

	/* Фокус клавіатури */
	await js(`await rest(50); document.activeElement.blur(); one("#q").focus(); return 1`);
	await press("Tab", 9);
	await js(`one('[data-no="${a}"]').focus(); return 1`);
	await press("Enter", 13, "\r");
	same("картку відкрито з клавіатури", await js(`await till(() => one("#modal").open && currentDealId === ${a}); await rest(150); return one("#modal").open`), true);
	await js(`choose("#cardNotes", "нотатка"); await till(() => state.data.deals.find((d) => d.id === ${a}).notes === "нотатка"); await rest(200); render(); return 1`);
	await press("Escape", 27);
	same("після закриття картки фокус — знову на її рядку", await js(`await till(() => !one("#modal").open); await rest(100); return document.activeElement.dataset.no`), String(a));

	await make("activities", { subject: "Ще раз", deal_id: a, type: "task" });
	await put("activities/" + task.id, { deal_id: a });
	same("… і в «Завданнях»: у замовлення їх кілька — на тому самому рядку", await js(`await pollNewOrders(); openTab("activities"); await rest(50); const at = () => [...document.querySelectorAll('[data-deal="${a}"]')]; at()[1].focus(); return at().length`), 2);
	await press("Enter", 13, "\r");
	await js(`await till(() => one("#modal").open); await rest(150); render(); return 1`);
	await press("Escape", 27);
	same("… після закриття", await js(`await till(() => !one("#modal").open); await rest(100); const r = [...document.querySelectorAll('[data-deal="${a}"]')].indexOf(document.activeElement); openTab("deals"); return [r]`), [1]);

	/* Оплата */
	same("оплата у формі — без пробілів по краях", await js(`openForm("deals", state.data.deals.find((d) => d.id === ${a})); put("#f_payment_method", "  Картка "); one("#saveBtn").click(); await till(() => !one("#modal").open); await till(() => state.data.deals.find((d) => d.id === ${a}).payment_method); return 1`) && (await s.rows(`SELECT payment_method FROM deals WHERE id = ${a}`))[0].payment_method, "Картка");

	/* Звук: нова вкладка, у якій ще не клацали */
	const p2 = await page(s), js2 = await tools(p2);
	const before = await js2(`window.drops = 0; const real = AudioContext.prototype.createOscillator; AudioContext.prototype.createOscillator = function () { drops++; return real.call(this); };
		for (let i = 0; i < 4; i++) playDrop(); await rest(1300); return [audioCtx.state, drops]`);
	same("до першого кліку дзвінки мовчать", before, ["suspended", 0]);
	for (const type of ["mousePressed", "mouseReleased"]) await p2.tab.send("Input.dispatchMouseEvent", { type, x: 5, y: 5, button: "left", clickCount: 1 });
	same("… і з кліком не зіграли всі разом", await js2(`await till(() => audioCtx.state === "running"); await rest(200); return [audioCtx.state, drops]`), ["running", 0]);
	same("… а далі дзвонить", await js2(`playDrop(); await rest(100); return drops`), 1);

	ok("помилок на сторінці немає", !p.tab.errors.length && !p2.tab.errors.length, [p.tab.errors, p2.tab.errors]);
} finally { await br.close(); }
console.log(result.bad ? "Не пройшло: " + result.bad : "Усе гаразд");
process.exit(result.bad ? 1 : 0);
