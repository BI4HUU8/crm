/*
 * Картка, листування й «Налаштування», доки вони відкриті, а навколо щось міняється: готовий текст із нинішньою сумою, контакт, виправлений деінде,
 * сума 0 нового замовлення, помилка «Додати товар» на видноті, збережене поле налаштувань, «⋯» і прокручений ряд меню, виділене в листуванні,
 * Esc під час збереження, «Доставка → Не вказано», клавіатура в шапці розмови.
 *   node tests/while-open.mjs
 */
import { site, page, tools, br, ok, result } from "./crm-page.mjs";

try {
	const s = await site("later"), make = async (path, body) => (await s.api("POST", "/api/" + path, body)).body, put = (path, body) => s.api("PUT", "/api/" + path, body);
	const a = s.deal.id, client = s.deal.contact_id;
	await make("products", { name: "Лампа", slug: "lamp", price_minor: 10000, stock: 20, track: 1 });
	const b = (await make("deals", { title: "Двері", amount: 500, contact_id: client })).id;
	await s.rows(`INSERT INTO conversations (id, channel, external_id, name, username, last_message, last_at, unread, contact_id) VALUES
		(11, 'telegram', 'x11', 'Оля TG', 'olya', 'дякую', '2026-12-23 09:05:00', 0, ${client}), (12, 'instagram', 'x12', 'Степан', NULL, 'є?', '2026-12-22 10:00:00', 0, NULL)`);
	const say = (conv, text) => s.rows(`INSERT INTO messages (conversation_id, direction, text) VALUES (${conv}, 'in', '${text}')`);
	for (let i = 0; i < 12; i++) await say(11, "повідомлення " + i);
	for (const label of ["Чекаємо оплату", "На складі", "Передзвонити завтра", "Повернення", "Гарантія", "Очікує товар"]) await make("stages", { label, menu: true });
	const p = await page(s), js = await tools(p);
	const width = (w, h = 800) => p.tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
	await js(`window.card = async (id) => { openDealCard(id); await till(() => dealChat.deal === id && one("#dealChatBox")?.innerHTML); await rest(80); };
		window.agree = async (yes = true) => { const t = await till(() => one("dialog.ask")) ? text("dialog.ask p") : ""; one('dialog.ask button[value="' + (yes ? 1 : "") + '"]')?.click(); await rest(60); return t; };
		window.seen = (q) => { const r = one(q).getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; };
		window.mark = (q, n) => { const r = document.createRange(); r.selectNodeContents(document.querySelectorAll(q + " .bub")[n].firstChild); getSelection().removeAllRanges(); getSelection().addRange(r); return String(getSelection()); };
		window.esc2 = () => one("#modal").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return 1`);

	/* 313: лист пишуть, а суму змінили деінде */
	await js(`await card(${b}); put("#dcText", "Вітаю"); return 1`);
	await put("deals/" + b, { amount: 777 });
	const letter = await js(`await pollNewOrders(); await rest(100); const t = msgTemplates().findIndex((x) => x.text.includes("{sum}")); one('#dcTpl [data-tpl="' + t + '"]').click(); await rest(50); const out = one("#dcText").value; put("#dcText", ""); closeForm(); return out`);
	ok("готовий текст — з нинішньою сумою, хоч картку відкрили раніше", letter.startsWith("Вітаю\n") && letter.includes("777") && !letter.includes("500"), letter);

	/* 314: контакт виправили деінде */
	await put("contacts/" + client, { delivery_city: "Львів", delivery_warehouse: "Відділення №7" });
	await js(`await sync(); window.copied = ""; window.copyText = async (t) => { copied = t; }; await card(${b}); return 1`);
	await put("contacts/" + client, { phone: "0939998877", delivery_city: "Одеса", delivery_warehouse: "Відділення №20" });
	const fresh = await js(`await pollNewOrders(); await rest(150); const out = [text("#fields").includes("0939998877"), text(".card-to span").includes("Одеса")]; one("#copyToBtn").click(); await rest(50); out.push(copied.includes("Одеса") && copied.includes("0939998877"));
		put("#cardNotes", "пишу"); return out`);
	ok("телефон і адреса з контакта в картці й у «Копіювати» — нинішні", fresh.every(Boolean), fresh);
	await put("contacts/" + client, { phone: "0507776655" });
	const form = await js(`await pollNewOrders(); await rest(100); const out = [one("#cardNotes").value]; one("#clientBtn").click(); await rest(200); out.push(one("#f_phone").value); closeForm(); return out`);
	ok("у картці набирають — її не чіпають, а контакт відкривається нинішній", form.join("|") === "пишу|0507776655", form);
	await js(`await card(${b}); return 1`);
	for (const stage of ["won", "lost"]) await make("deals", { title: "Ще", amount: 1, stage, contact_id: client });
	const past = await js(`await pollNewOrders(); await rest(150); const t = text("#clientBtn"); closeForm(); return t`);
	ok("історія клієнта у відкритій картці оновлюється", past === "Замовлень клієнта: 4 · успішних: 1 · відмов: 1", past);

	/* 315: сума нового замовлення */
	const sums = [];
	for (const typed of ["0", "", "250"]) sums.push(await js(`openForm("deals", null); await rest(30); put("#f_amount", "${typed}"); put("#itemProduct", "lamp"); one("#saveBtn").click(); await till(() => currentDealId); await rest(80); const v = one("#cardSum").value; closeForm(); return v`));
	ok("сума нового замовлення: вписаний 0 — це 0, порожня — сума товарів, своя — своя", sums.join("|") === "0|100|250", sums);
	const bare = await s.api("POST", "/api/deals", { title: "Без суми" });
	ok("без товару й без суми — 0", bare.status === 201 && bare.body.amount === 0, bare);

	/* 316: помилку товарів видно без прокрутки */
	for (const [w, h] of [[1280, 800], [375, 700]]) {
		await width(w, h);
		const err = await js(`await card(${a}); one("#itemAdd").scrollIntoView({ block: "end" }); put("#itemProduct", "немає такого"); one("#itemAdd").click(); await rest(80); const out = [text("#itemErr"), seen("#itemErr"), document.activeElement.id];
			put("#itemProduct", "lamp"); put("#itemQty", "50"); one("#itemAdd").scrollIntoView({ block: "end" }); one("#itemAdd").click(); await rest(250); out.push(text("#itemErr"), seen("#itemErr")); return out`);
		await put("deals/" + a, { title: "Фара " + w });
		const kept = await js(`for (const q of ["#itemProduct", "#itemQty"]) put(q, one(q).defaultValue); await pollNewOrders(); await rest(150); const out = [text("#formTitle").includes("Фара ${w}"), text("#itemErr")]; put("#itemProduct", "lamp"); one("#itemAdd").click(); await rest(300); out.push(text("#itemErr")); closeForm(); return out`);
		ok(`помилка «Додати товар» — під полями й на видноті, ${w}×${h}`, err[0].startsWith("Оберіть товар") && err[1] && err[2] === "itemProduct" && err[3].startsWith("Недостатньо") && err[4], err);
		ok("… фонове оновлення її не стирає, а додали товар — зникла", kept[0] && kept[1] === err[3] && kept[2] === "", kept);
	}
	await width(1280);
	const row = (await s.rows("SELECT id FROM deal_items WHERE deal_id = " + a))[0].id;
	const gone = await js(`await card(${a}); broken = "DELETE /api/deal_items/"; one('[data-item-del="${row}"]').click(); await agree(); await rest(200); broken = ""; const out = [text("#itemErr"), seen("#itemErr")]; closeForm(); return out`);
	ok("товар не прибрано — про це теж під товарами", gone[0].includes("збій бази") && gone[1], gone);

	/* 317: «Налаштування» після збереження */
	const sets = await js(`openTab("settings"); await rest(100); const out = []; put("#ocText", "Пишіть нам"); out.push(settingsTyped()); one("#ocSave").click(); await till(() => text("#ocMsg").includes("Збережено")); out.push(settingsTyped());
		put("#ocText", "інше"); out.push(settingsTyped()); put("#ocText", "Пишіть нам"); out.push(settingsTyped()); put("#ocText", ""); out.push(settingsTyped()); one('#nav [data-tab="deals"]').click(); out.push((await agree(false)).includes("без збереження"), state.tab);
		put("#ocText", "А"); lag = 200; one("#ocSave").click(); await rest(40); put("#ocText", "А і Б"); await till(() => text("#ocMsg").includes("Збережено")); await rest(250); lag = 5; out.push(one("#ocText").value, settingsTyped()); put("#ocText", "А"); out.push(settingsTyped()); return out`);
	ok("збережене поле налаштувань: питає лише про справді незбережене", sets.join("|") === "true|false|true|false|true|true|settings|А і Б|true|false", sets);
	const tpl = await js(`put("#tplText", ""); one("#tplSave").click(); await till(() => text("#tplMsg").includes("Збережено")); const out = [one("#tplText").value.trim() !== "", settingsTyped()]; openTab("deals"); return out`);
	ok("стерті готові тексти — знову типові, і це вже збережено", tpl[0] && !tpl[1], tpl);
	const svc = await js(`await api("/settings", { method: "PUT", body: JSON.stringify({ services: "1" }) }); await load(); openTab("settings"); await till(() => one("#svcSet_name")); await rest(50); const was = one("#svcSet_name").value; put("#svcSet_name", "Абонементи"); const out = [settingsTyped()];
		one("#svcSetSave").click(); await till(() => toasts().includes("Збережено")); await rest(50); out.push(settingsTyped()); put("#svcSet_name", was); out.push(settingsTyped()); put("#svcSet_name", "Абонементи"); out.push(settingsTyped());
		await api("/settings", { method: "PUT", body: JSON.stringify({ services: "0" }) }); await load(); openTab("deals"); return out`);
	ok("панель «Послуг» — так само", svc.join("|") === "true|false|true|false", svc);

	/* 318: «⋯» і ряд меню, прокручений убік */
	await width(820);
	for (const left of [0, 9999]) {
		await js(`openTab("deals"); render(); await rest(80); [...one("#nav").children][1].scrollLeft = ${left}; await rest(80); one('tr[data-open="${b}"] .menu').showPopover(); return 1`);
		await make("deals", { title: "Ззовні", amount: 1 });
		const menu = await js(`const at = one("#nav").children[1].scrollLeft; await pollNewOrders(); await rest(150); const open = !!one(".menu:popover-open"); dispatchEvent(new Event("scroll")); document.dispatchEvent(new Event("scroll")); await rest(50); const out = [at > 0, open, !!one(".menu:popover-open")]; closeMenus(); await rest(50); return out`);
		ok(`«⋯» фонове оновлення не закриває (ряд меню прокручено: ${left ? "так" : "ні"}), а прокрутка сторінки — закриває`, menu.join("|") === (left > 0) + "|true|false", menu);
	}
	await width(1280);

	/* 319: виділене в листуванні */
	const open = { "«Повідомлення»": ["#convMsgs", `openTab("messages"); await till(() => one('[data-conv="11"]')); await openConversation(11); await rest(80);`], "картка": ["#dcMsgs", `openTab("deals"); await card(${b});`] };
	for (const [name, [q, go]] of Object.entries(open)) {
		const was = await js(`${go} return mark("${q}", 3)`);
		await say(12, "чуже"); await say(11, "нове, " + name);
		await s.rows("UPDATE conversations SET unread = 1, last_at = datetime('now') WHERE id IN (11, 12)");
		const now = await js(`await pollNewOrders(); ${q === "#dcMsgs" ? "await refreshDealChat();" : ""} await rest(200); return [String(getSelection()), text("${q}").includes("нове, ${name}"), document.querySelectorAll("${q} .bub").length]`);
		const all = (await s.rows("SELECT COUNT(*) AS n FROM messages WHERE conversation_id = 11"))[0].n;
		ok(name + ": виділене лишається, нове повідомлення видно", was === "повідомлення 3" && now[0] === was && now[1] && now[2] === all, [was, now, all]);
		await s.rows(`UPDATE messages SET text = 'інакше: ${name}' WHERE id = (SELECT MIN(id) FROM messages WHERE conversation_id = 11)`);
		const late = await js(`${q === "#dcMsgs" ? "await refreshDealChat();" : "await refreshMessages();"} const out = [String(getSelection()), text("${q}").includes("інакше: ${name}")]; getSelection().removeAllRanges(); await rest(60); out.push(text("${q}").includes("інакше: ${name}")); return out`);
		ok("… змінилося давнє — оновлюється, щойно виділення зняли", late.join("|") === "повідомлення 3|false|true", late);
	}
	await js("closeForm(); return 1");

	/* 321: Esc, доки зберігається */
	const task = (await make("activities", { type: "task", subject: "Дзвінок", deal_id: b })).id;
	const link = await js(`await sync(); await card(${b}); lag = 250; const l = one("#dcLink"); l.focus(); l.value = "12"; for (const t of ["input", "change"]) l.dispatchEvent(new Event(t, { bubbles: true })); await rest(30); esc2(); await rest(80); const out = [text("dialog.ask p"), one("#modal").open]; await rest(700); lag = 5; return out`);
	const tick = await js(`await card(${b}); lag = 250; one('[data-card-done="${task}"]').click(); await rest(30); esc2(); await rest(80); const out = [text("dialog.ask p"), one("#modal").open]; await rest(900); lag = 5; return out`);
	const saved = [(await s.rows("SELECT conversation_id FROM deals WHERE id = " + b))[0].conversation_id, (await s.rows("SELECT done FROM activities WHERE id = " + task))[0].done];
	ok("Esc, доки зберігаються розмова чи галочка завдання: картка закривається без питання, зміну записано", [link, tick, saved].join("|") === ",false|,false|12,1", [link, tick, saved]);

	/* 322: «Доставка → Не вказано» */
	const place = { name: "Іван Мороз", phone: "0671112233", type: "np_branch", method: "Нова Пошта — відділення", city: "Львів", branch: "Відділення №7" }, line = "Доставка: Нова Пошта — відділення, Львів, Відділення №7";
	const clear = async (notes, delivery) => {
		const id = (await make("deals", { title: "З сайту", amount: 5, delivery, notes })).id;
		await js(`await sync(); openDealCard(${id}); await rest(60); one("#recipientBtn").click(); await rest(60); pick(one("#rc_type"), ""); if (!one("#rc_firstName").value) put("#rc_firstName", "Іван"); one("#saveBtn").click(); await till(() => currentDealId); await rest(80); closeForm(); return 1`);
		return (await s.rows("SELECT notes FROM deals WHERE id = " + id))[0].notes;
	};
	const notes = [await clear("перше\n" + line + "\nпередзвонити", place), await clear("перше\n" + line, place), await clear(line + "\nпередзвонити", place), await clear(line + "\nпередзвонити", undefined)];
	ok("доставку прибрано — рядок «Доставка» теж; якщо адреса була лише в ньому — лишається", notes.join("|") === "перше\nпередзвонити|перше|передзвонити|" + line + "\nпередзвонити", notes);

	/* 323: клавіатура в шапці розмови */
	const keys = await js(`openTab("messages"); await till(() => one('[data-conv="11"]')); await openConversation(11); const out = []; for (const q of ["#convNewDeal", "#convUser", "#convContact", '#convTpl [data-tpl="1"]']) { one(q).focus({ focusVisible: true }); await refreshMessages(); out.push(document.activeElement === one(q)); }
		one("#convText").focus(); await refreshMessages(); out.push(document.activeElement.id); return out`);
	ok("клавіатура після оновлення розмови лишається на тій самій кнопці", keys.join("|") === "true|true|true|true|convText", keys);

	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} finally { await br.close(); }
process.exit(result.bad ? 1 : 0);
