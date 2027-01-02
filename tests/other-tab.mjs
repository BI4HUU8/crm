/*
 * Змінене в іншій вкладці: розмову привʼязали до клієнта чи видалили, перемикачі, списки й Chat ID у «Налаштуваннях».
 * Разом із цим: дзвінок, коли вхід не підтверджено; «№1» у «Завданнях»; шлях назад у картку; збій адрес вебхуків; чернетка давньої розмови;
 * галочки під час масової дії; «Додати товари з замовлень» після збою; фокус у списку статусів; відділення Нової Пошти без поштоматів.
 *   node tests/other-tab.mjs
 */
import { site, page, tools, br, net, ok, result } from "./crm-page.mjs";

/* Місто, де серед перших 50 точок — 48 поштоматів, як в Умані: решту відділень видно, лише коли питають за типом */
const TYPES = { post: "841339c7-591a-42e2-8233-7a0a00f0ed6f", cargo: "9a68df70-0267-42a8-bb5c-37f427e36ee4", box: "f9316480-5f2d-425d-bc2c-ac7cd29decf0" };
const point = (type, category, n, name = "Відділення") => ({ type: TYPES[type], Ref: "w" + n, Number: String(n), Description: name + " №" + n, CategoryOfWarehouse: category, WarehouseStatus: "Working" });
const points = [point("cargo", "Branch", 1), point("post", "Branch", 3), ...Array.from({ length: 60 }, (_, i) => point("box", "Postomat", 100 + i, "Поштомат")), point("cargo", "Branch", 700), point("cargo", "Fulfillment", 2, "Склад"), point("cargo", "OtherOperating", 4, "Склад"), point("post", "DropOff", 50080, "Пункт")];
net.other = (url, init) => {
	if (url.host === "api.telegram.org") return Response.json({ ok: true, result: { message_id: 1, username: "bot" } });
	if (url.host !== "api.novaposhta.ua") return null;
	const { methodProperties: q } = JSON.parse(init.body);
	return Response.json({ success: true, data: points.filter((w) => !q.TypeOfWarehouseRef || w.type === q.TypeOfWarehouseRef).filter((w) => w.Description.includes(q.FindByString || "")).slice(0, 50) });
};

try {
	const s = await site("later"), make = async (path, body) => (await s.api("POST", "/api/" + path, body)).body, put = (path, body) => s.api("PUT", "/api/" + path, body);
	const a = s.deal.id, client = s.deal.contact_id;
	await s.rows(`INSERT INTO conversations (id, channel, external_id, name, last_message, last_at, unread) VALUES (11, 'telegram', '1011', 'Петро Сидор', 'привіт', '2026-12-23 09:05:00', 0), (12, 'telegram', '1012', 'Марія', 'ок', '2026-12-23 09:00:00', 0)`);
	await s.rows(`INSERT INTO messages (conversation_id, direction, text) VALUES (12, 'in', 'ок'), (11, 'in', 'привіт')`);
	const p = await page(s), js = await tools(p);
	const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);
	const contacts = async () => (await s.rows("SELECT COUNT(*) AS n FROM contacts"))[0].n;
	const settingsOf = async (k) => (await s.api("GET", "/api/settings")).body[k];
	await js(`await pollNewOrders(); return 1`);

	/* Розмова */
	await js(`openTab("messages"); await till(() => state.conv.loaded); await openConversation(11); await rest(100); return 1`);
	await put("conversations/11", { contact_id: client });
	const was = await contacts();
	same("розмову вже привʼязали деінде — «Створити контакт» віддає того самого клієнта", await js(`one("#convMkContact").click(); await rest(400); return [one("#convContact").value, !!one("#convMkContact"), toasts().some((t) => t.includes("вже привʼязано"))]`), [String(client), false, true]);
	same("… і дубля немає", [await contacts(), (await s.rows("SELECT contact_id FROM conversations WHERE id = 11"))[0].contact_id], [was, client]);
	await put("conversations/11", { contact_id: null });
	same("відвʼязали деінде — видно після перевірки", await js(`await pollNewOrders(); await rest(100); return [one("#convContact").value, !!one("#convMkContact")]`), ["", true]);
	await put("conversations/11", { contact_id: client });
	same("… привʼязали — теж", await js(`await pollNewOrders(); await rest(100); return [one("#convContact").value, !!one("#convMkContact")]`), [String(client), false]);
	same("… а далі список без потреби не перечитуємо", await js(`await pollNewOrders(); let n = 0; const f = window.fetch; window.fetch = (u, o) => { if (String(u).includes("/conversations")) n++; return f(u, o); }; await pollNewOrders(); window.fetch = f; return n`), 0);
	await s.api("DELETE", "/api/conversations/12");
	same("видалена деінде розмова зникає, хоч вона й не найновіша", await js(`await pollNewOrders(); await rest(100); return [...document.querySelectorAll("[data-conv]")].map((x) => x.dataset.conv)`), ["11"]);
	const other = await make("contacts", { first_name: "Інший", phone: "0677777777" });
	await js(`openTab("deals"); openDealCard(${a}); await till(() => dealChat.conv); return 1`);
	await put("conversations/11", { contact_id: other.id });
	same("відкрита картка не лишає розмову, яку віддали іншому клієнтові", await js(`await pollNewOrders(); await rest(300); const r = [dealChat.conv, !!one("#dcText")]; closeForm(); return r`), [null, false]);
	await put("conversations/11", { contact_id: client });

	/* Дзвінок */
	same("вхід не підтверджено — дзвонимо раз, а не щоперевірки", await js(`
		let rings = 0; const real = window.playDrop, f = window.fetch; window.playDrop = () => { rings++; };
		window.fetch = async () => Response.json({ error: "unauthorized" }, { status: 403 });
		for (let i = 0; i < 4; i++) await pollNewOrders();
		const r = [rings, one("#netBanner button").innerText, one("#netBanner").hidden];
		window.fetch = f; await pollNewOrders(); r.push(one("#netBanner").hidden);
		window.fetch = async () => Response.json({ error: "unauthorized" }, { status: 403 }); await pollNewOrders(); r.push(rings);
		window.fetch = f; window.playDrop = real; await pollNewOrders(); return r`), [1, "Увійти знову", false, true, 2]);

	/* «Налаштування» */
	const shown = `[one('[data-setting="delete_buttons"]').checked, one('[data-setting-value="timezone"]').value, one('[data-setting-value="list_limit"]').value, one('[data-setting="tg_notify_tasks"]').checked]`;
	await js(`openTab("settings"); await rest(100); return 1`);
	await put("settings", { delete_buttons: "1", timezone: "Europe/Warsaw", tg_notify_tasks: "0", list_limit: "700" });
	same("перемикачі й списки показують змінене деінде", await js(`await pollNewOrders(); await rest(150); return ${shown}`), [true, "Europe/Warsaw", "700", false]);
	same("… і далі зберігають натиснуте", [await js(`one('[data-setting="delete_buttons"]').click(); pick(one('[data-setting-value="timezone"]'), "Europe/Kyiv"); await rest(500); return ${shown}`), await settingsOf("delete_buttons"), await settingsOf("timezone")], [[false, "Europe/Kyiv", "700", false], "0", "Europe/Kyiv"]);
	same("список не зберігся — у полі лишається те, що в базі", await js(`broken = "PUT /api/settings"; pick(one('[data-setting-value="timezone"]'), "Europe/Rome"); await rest(300); broken = ""; return one('[data-setting-value="timezone"]').value`), "Europe/Kyiv");
	await put("settings", { services: "1" });
	same("«Послуги» увімкнули деінде — зʼявляється і їхня панель", await js(`await pollNewOrders(); await till(() => one("#svcSet_name")); return [one('[data-setting="services"]').checked, !!one("#svcSet_name")]`), [true, true]);
	await put("settings", { services: "0", list_limit: "500", tg_notify_tasks: "1" });
	same("… вимкнули — зникає", await js(`await pollNewOrders(); await rest(150); return [one('[data-setting="services"]').checked, !!one("#svcSet_name")]`), [false, false]);

	/* Панель «Послуг»: у базу — лише змінене тут */
	await put("settings", { services: "1", services_steps: "Заявка\nРобота" });
	await js(`await pollNewOrders(); await till(() => one("#svcSet_name")); await rest(100); return 1`);
	await put("settings", { services_steps: "Заявка\nЗаміри", services_deadline_days: "20" });
	same("«Послуги»: своє збережено, змінене деінде не стерто", [await js(`put("#svcSet_name", "Абонементи"); one("#svcSetSave").click(); await till(() => toasts().includes("Збережено")); await rest(100); return [one("#svcSet_steps").value, one("#svcDeadlineDays").value, settings.services_name, settingsTyped()]`),
		await settingsOf("services_steps"), await settingsOf("services_deadline_days"), await settingsOf("services_checklist")], [["Заявка\nЗаміри", "20", "Абонементи", false], "Заявка\nЗаміри", "20", undefined].map((x) => x ?? null));
	await js(`put("#svcSet_steps", "Моє"); return 1`);
	await put("settings", { services_steps: "Чуже" });
	same("… те саме поле змінили й тут, і деінде — CRM перепитує й без згоди не стирає", [await js(`one("#svcSetSave").click(); await till(() => one("dialog.ask")); const q = one("dialog.ask").innerText; [...document.querySelectorAll("dialog.ask button")].find((b) => b.innerText !== "Замінити").click(); await rest(200); return [q.includes("Чуже"), one("#svcSet_steps").value, one("#svcSetSave").disabled]`), await settingsOf("services_steps")], [[true, "Моє", false], "Чуже"]);
	same("… зі згодою — замінює", [await js(`one("#svcSetSave").click(); await till(() => one("dialog.ask")); [...document.querySelectorAll("dialog.ask button")].find((b) => b.innerText === "Замінити").click(); await rest(300); return settingsTyped()`), await settingsOf("services_steps")], [false, "Моє"]);
	same("… порожні дні — звичні, і поле це показує", await js(`put("#svcDeadlineDays", ""); one("#svcSetSave").click(); await rest(300); return [one("#svcDeadlineDays").value, settingsTyped()]`), ["30", false]);
	await put("settings", { services: "0" });
	await js(`await pollNewOrders(); await rest(150); return 1`);

	await js(`put("#tgChatInput", "111"); return 1`);
	await put("settings", { tg_chat_id: "222, 333" });
	same("Chat ID змінили деінде — CRM перепитує", await js(`one("#tgChatSave").click(); await till(() => one("dialog.ask")); const q = one("dialog.ask").innerText; [...document.querySelectorAll("dialog.ask button")].find((b) => b.innerText !== "Замінити").click(); await rest(200); return [q.includes("222, 333"), one("#tgChatInput").value, text("#tgMsg").startsWith("Не збережено"), one("#tgChatSave").disabled]`), [true, "111", true, false]);
	same("… і без згоди нічого не стирає", await settingsOf("tg_chat_id"), "222, 333");
	same("… а зі згодою записує", [await js(`one("#tgChatSave").click(); await till(() => one("dialog.ask")); [...document.querySelectorAll("dialog.ask button")].find((b) => b.innerText === "Замінити").click(); await till(() => text("#tgMsg").includes("Додайте токен")); return settings.tg_chat_id`), await settingsOf("tg_chat_id")], ["111", "111"]);

	same("адреси вебхуків не завантажились — видно чому, і є «Повторити»", await js(`openTab("deals"); broken = "/messengers"; openTab("settings"); await rest(200); broken = ""; return [one("#hooksErr").hidden, text("#hooksErr").includes("збій бази"), one("#igVerify").value, one("#igHookUrl").value]`), [false, true, "не завантажено", "не завантажено"]);
	same("… яке їх завантажує", await js(`one("#hooksErr button").click(); await till(() => one("#hooksErr").hidden); return [one("#hooksErr").hidden, one("#igHookUrl").value.startsWith("https://"), one("#igVerify").value.length > 5]`), [true, true, true]);

	same("статус пересунули з клавіатури — фокус лишається на кнопці й після перевірки", await js(`const b = one('[data-stage-key="new"][data-stage-move="1"]'), at = () => document.activeElement.getAttribute("aria-label"); b.focus(); b.click(); await rest(500); const was = at(); await pollNewOrders(); await rest(200); return [was, at()]`), ["Нижче: Новий", "Нижче: Новий"]);

	/* «Завдання» */
	for (let i = 0; i < 11; i++) await make("deals", { title: "Т" + i, amount: 5, contact_id: client });
	const t1 = await make("activities", { subject: "перше", type: "task", deal_id: a }), t2 = await make("activities", { subject: "одинадцяте", type: "task", deal_id: 11 }), t3 = await make("activities", { subject: "Спитати про №1, оплата", type: "task" });
	same("«№1» у «Завданнях» — лише це замовлення", await js(`await pollNewOrders(); openTab("activities"); put("#q", "№1"); await rest(300); const r = [...document.querySelectorAll("tr[data-task]")].map((x) => Number(x.dataset.task)).sort(); put("#q", ""); await rest(300); return r`), [t1.id, t3.id]);
	same("галочка, поставлена під час масової дії, лишається", await js(`
		const on = (id) => { const b = one('[data-pick="' + id + '"]'); b.checked = true; b.onchange(); };
		on(${t2.id}); lag = 300; one('[data-bulk="done"]').click(); await rest(80); on(${t3.id}); await rest(1200); lag = 5; const r = [...picked]; picked = new Set(); render(); return r`), [t3.id]);

	/* Картка */
	const back = (button) => `closeForm(); openTab("deals"); openDealCard(${a}); await rest(100); one('[data-card-task="${t1.id}"]').click(); await rest(50); one("${button}").click(); await rest(80); const title = text("#formTitle"); one("#cancelBtn").click(); await rest(150); return [title, one("#modal").open, currentDealId]`;
	same("картка → завдання → нове замовлення → «Закрити» — знову картка", await js(back("#createDealBtn")), ["Новий: Замовлення", true, a]);
	same("… а збережене замовлення відкривається саме", await js(`one('[data-card-task="${t1.id}"]').click(); await rest(50); one("#createDealBtn").click(); await rest(50); put("#f_title", "З картки"); one("#saveBtn").click(); await till(() => currentDealId && currentDealId !== ${a}); const r = text("#formTitle").includes("З картки"); closeForm(); return r`), true);
	await put("settings", { services: "1" });
	same("… те саме з «Взяти в роботу»", (await js(`await pollNewOrders(); await till(() => svc); ${back("#createServiceBtn")}`)).slice(1), [true, a]);
	await js(`closeForm(); return 1`);

	/* Відділення Нової Пошти */
	/* Отримувача змінили деінде, доки відкрито вікно */
	const person = async () => { const [d] = await s.rows("SELECT delivery, notes FROM deals WHERE id = " + a); return [JSON.parse(d.delivery).name, JSON.parse(d.delivery).phone]; }, before = (await s.rows("SELECT delivery FROM deals WHERE id = " + a))[0].delivery;
	await js(`await pollNewOrders(); openRecipient(${a}); await rest(100); put("#rc_phone", "0509998877"); return 1`);
	await put("deals/" + a, { delivery: { ...JSON.parse(before), name: "Ганна Нова", firstName: "Ганна", lastName: "Нова" } });
	same("отримувача змінили деінде — CRM показує, хто там зараз, і без згоди не стирає", [await js(`one("#saveBtn").click(); await till(() => one("dialog.ask")); const q = text("dialog.ask"); [...document.querySelectorAll("dialog.ask button")].find((b) => b.innerText !== "Замінити").click(); await rest(200); return [q.includes("Ганна Нова"), one("#rc_phone").value, text("#formErr").startsWith("Не збережено"), one("#saveBtn").disabled]`), await person()], [[true, "0509998877", true, false], ["Ганна Нова", "0501112233"]]);
	same("… зі згодою — записує своє", [await js(`one("#saveBtn").click(); await till(() => one("dialog.ask")); [...document.querySelectorAll("dialog.ask button")].find((b) => b.innerText === "Замінити").click(); await till(() => toasts().includes("Отримувача збережено")); const r = currentDealId; closeForm(); return r`), await person()], [a, ["Оля Коваль", "0509998877"]]);
	await put("deals/" + a, { delivery: before });
	await js(`await pollNewOrders(); return 1`);
	same("«Доставка → Змінити»: видно всі відділення, хоч місто повне поштоматів", await js(`openRecipient(${a}); await rest(100); const el = one("#rc_branch"); el.focus(); put("#rc_branch", ""); await till(() => one("#rc_branchList").children.length); await rest(300); return [...one("#rc_branchList").children].map((x) => x.innerText.trim())`), ["Відділення №1", "Відділення №3", "Відділення №700", "Пункт №50080"]);
	same("… а для поштомата — лише поштомати", await js(`pick(one("#rc_type"), "np_postomat"); await rest(50); one("#rc_branch").focus(); put("#rc_branch", ""); await till(() => one("#rc_branchList").children.length); await rest(300); const r = [...one("#rc_branchList").children].map((x) => x.innerText); one("#modal").close(); return [r.length, r.every((x) => x.includes("Поштомат"))]`), [50, true]);

	/* Склад */
	same("«Додати товари з замовлень»: список не оновився — кнопка знову працює", await js(`openTab("products"); await rest(200); const b = one("[data-prod-import]"), f = window.fetch;
		window.fetch = async (u, o) => o?.method === "POST" ? f(u, o) : Response.json({ error: "збій" }, { status: 500 });
		b.click(); await rest(500); const during = one("[data-prod-import]").disabled; window.fetch = f; await pollNewOrders(); return during`), false);

	/* Чернетка */
	await s.rows(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 305) INSERT INTO conversations (id, channel, external_id, name, last_message, last_at, unread) SELECT 1000 + i, 'telegram', 'x' || i, 'К' || i, 'п', datetime('2026-12-24 10:00:00', '+' || i || ' minutes'), 0 FROM n`);
	same("чернетка розмови, старішої за показані, не губиться й рахується незбереженою", await js(`leaveConv(); state.conv.old = true; openTab("messages"); await pollNewOrders(); await rest(300); const before = state.conv.list.some((c) => c.id === 11);
		openTab("deals"); openDealCard(${a}); await till(() => dealChat.conv); await rest(150); put("#dcText", "набраний текст"); closeForm(); await rest(100);
		state.conv.old = true; await loadConversations(); return [before, unsavedWork(), state.conv.list.some((c) => c.id === 11), convDrafts.get(11)]`), [false, true, true, "набраний текст"]);
	await s.api("DELETE", "/api/conversations/11");
	same("… а розмову видалили — чернетки немає", await js(`await loadConversations(); return [unsavedWork(), convDrafts.has(11)]`), [false, false]);

	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
	await p.tab.close();
} catch (e) { result.bad++; console.log("✖ " + e.stack); }
await br.close();
console.log(result.bad ? "Не пройшло: " + result.bad : "Усе гаразд");
process.exit(result.bad ? 1 : 0);
