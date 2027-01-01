/*
 * Щоденна робота зі списками й карткою: новий день без змін, «Новий» окремим пунктом меню, статус і назва нового замовлення, адреса з контакта,
 * історія клієнта, відстеження, знижка, «Закрити» повертає в картку, розкритий список під час збереження, власна зміна суми,
 * фільтри «Завдань», пошук розмов і замовлень за статусом та датою, фільтри на телефоні. --shots тека — зі знімками.
 *   node tests/daily.mjs
 */
import { writeFileSync } from "node:fs";
import { site, page, tools, br, ok, result } from "./crm-page.mjs";

const shots = process.argv.includes("--shots") && process.argv[process.argv.indexOf("--shots") + 1];
try {
	const s = await site("later"), make = async (path, body) => (await s.api("POST", "/api/" + path, body)).body, a = s.deal.id;
	const lis = await make("contacts", { first_name: "Іван", last_name: "Мороз", phone: "0671112233", delivery_city: "Львів", delivery_warehouse: "Відділення №7", delivery_recipient: "Петро Лис", delivery_phone: "0931112233" });
	const lamp = await make("products", { name: "Лампа", slug: "lamp", price_minor: 10000, stock: 50, track: 1 });
	const b = (await make("deals", { title: "Двері", amount: 500, contact_id: lis.id })).id;
	await s.rows(`INSERT INTO conversations (id, channel, external_id, name, username, last_message, last_at, unread, contact_id) VALUES
		(11, 'telegram', 'x11', 'Оля TG', 'olya', 'дякую', '2026-12-23 09:05:00', 1, ${s.deal.contact_id}), (12, 'instagram', 'x12', 'Степан', NULL, 'є в наявності?', '2024-03-05 10:00:00', 0, NULL)`);
	await s.rows("INSERT INTO messages (conversation_id, direction, text) VALUES (11, 'in', 'дякую'), (12, 'in', 'є в наявності?')");
	await s.rows("UPDATE deals SET created_at = '2026-12-23 09:00:00'"); // годинник сторінки в тестах стоїть на цьому дні (chrome.mjs), а база живе за справжнім
	const p = await page(s), js = await tools(p), today = await js("return ymd(Date.now())");
	const shot = async (name) => { if (shots) writeFileSync(`${shots}/${name}.png`, Buffer.from((await p.tab.send("Page.captureScreenshot", { format: "png" })).data, "base64")); };
	const width = (w, h = 800) => p.tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
	await js(`window.agree = async (yes = true) => { const t = await till(() => one("dialog.ask")) ? text("dialog.ask p") : ""; one('dialog.ask button[value="' + (yes ? 1 : "") + '"]')?.click(); await rest(60); return t; };
		window.card = async (id) => { openDealCard(id); await till(() => dealChat.deal === id && one("#dealChatBox")?.innerHTML); await rest(60); }; return 1`);

	/* Заголовок вкладки */
	ok("непрочитані повідомлення — у заголовку вкладки", await js("return document.title") === "✉ 1 · CRM", await js("return document.title"));

	/* 305: настав новий день, а змін немає */
	await make("activities", { type: "task", subject: "Подзвонити", due_date: today });
	const day = await js(`await sync(); openTab("activities"); const body = () => text("#view tbody"), out = [body().includes("сьогодні")];
		const now = Date.now; Date.now = () => now() + 864e5; await pollNewOrders(); out.push(body().includes("прострочено"));
		openTab("deals"); state.f.deals.period = "today"; render(); out.push(document.querySelectorAll("tr[data-open]").length);
		Date.now = now; await pollNewOrders(); out.push(document.querySelectorAll("tr[data-open]").length); state.f.deals.period = "all"; render(); return out`);
	ok("новий день без змін: «прострочено» й фільтр «Сьогодні» оновлюються самі", day.join("|") === "true|true|0|2", day);

	/* 306: адреса з контакта */
	const to = await js(`let copied = ""; window.copyText = async (t) => { copied = t; }; await card(${b}); const out = [text(".card-to span")]; one("#copyToBtn").click(); await rest(30); out.push(copied.split("\\n").join("|"));
		one("#recipientBtn").click(); await rest(60); out.push(["firstName", "lastName", "phone", "city", "branch", "type"].map((k) => one("#rc_" + k).value).join("|"), dirty(one("#modal"))); return out`);
	ok("адреса з контакта: видно ту саму, що копіюється й відкривається для зміни", to[0].includes("Петро Лис, 0931112233, Львів, Відділення №7") && to[0].includes("з контакта")
		&& to[1] === "Петро Лис|0931112233|Львів|Відділення №7" && to[2] === "Петро|Лис|0931112233|Львів|Відділення №7|np_branch" && to[3] === false, to);

	/* 263: «Закрити», «×» і Esc повертають у картку */
	const back = await js(`const at = () => [one("#modal").open, currentDealId].join(), out = []; one("#cancelBtn").click(); await rest(30); out.push(at());
		one("#createTaskBtn").click(); one("#closeX").click(); await rest(30); out.push(at());
		one("#clientBtn").click(); await rest(200); out.push(text("#formTitle")); one("#modal").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await rest(60); out.push(at());
		one("#cancelBtn").click(); await rest(30); out.push(one("#modal").open); return out`);
	ok("вікно, відкрите з картки, закривається в картку, а картка — зовсім", back.join("|") === `true,${b}|true,${b}|Редагувати: Контакт|true,${b}|false`, back);

	/* Історія клієнта */
	const first = await js(`await card(${b}); return text("#clientBtn")`);
	for (const stage of ["won", "won", "lost"]) await make("deals", { title: "Давнє", amount: 1, stage, contact_id: lis.id });
	const past = await js(`await pollNewOrders(); await card(${b}); return text("#clientBtn")`);
	ok("історія клієнта в картці", first === "Перше замовлення клієнта" && past === "Замовлень клієнта: 4 · успішних: 2 · відмов: 1", [first, past]);

	/* ТТН: відстеження лише там, де адреса відома */
	for (const [carrier, number] of [["", "20450000000001"], ["Укрпошта", "0500000000001"], ["Meest", "MG 1"], ["SAT", "77"]]) await s.rows(`INSERT INTO shipments (deal_id, number, carrier) VALUES (${b}, '${number}', ${carrier ? `'${carrier}'` : "NULL"})`);
	const track = await js(`await loadLists(); await card(${b}); return [...document.querySelectorAll(".card-ttn")].map((x) => x.querySelector("[data-ship]").textContent + " " + (x.querySelector("a")?.href || "—")).sort()`);
	ok("ТТН: посилання на відстеження перевізника, невідомому — без нього", track.join("|") === ["0500000000001 https://track.ukrposhta.ua/tracking_UA.html?barcode=0500000000001",
		"20450000000001 https://novaposhta.ua/tracking/?cargo_number=20450000000001", "77 —", "MG 1 https://ua.meest.com/parcel-track?parcel_number=MG1"].join("|"), track);

	/* Знижка й 312: сума відразу після кількості */
	await make("deal_items", { deal_id: b, slug: lamp.slug, quantity: 1 });
	const sum = await js(`await pollNewOrders(); await card(${b}); const out = [one("#cardSum").value, text(".sum-note")]; lag = 150;
		one("[data-item]").focus(); put("[data-item]", "3"); pick(one("[data-item]"), "3"); one("#cardSum").focus(); await rest(40); put("#cardSum", "250"); pick(one("#cardSum"), "250");
		await rest(1500); out.push(text("dialog.ask p")); await agree(); await till(() => one("#cardSum").value === "250"); await rest(300); lag = 5; out.push(one("#cardSum").value, text(".sum-note")); return out`);
	ok("своя зміна кількості й відразу суми — без «тим часом змінено»", sum[2] === "" && sum[3] === "250" && (await s.rows("SELECT amount FROM deals WHERE id = " + b))[0].amount === 250, sum);
	ok("різницю суми й товарів пояснено", sum[1] === "" && sum[4] === "Знижка 50 ₴, сума замовлення — 250 ₴", sum);
	const late = await js(`lag = 150; one("[data-item]").focus(); put("[data-item]", "4"); pick(one("[data-item]"), "4"); one("#cardSum").focus(); put("#cardSum", "360"); await rest(1200); const typed = one("#cardSum").value;
		pick(one("#cardSum"), "360"); await rest(900); lag = 5; const t = text("dialog.ask p"); await agree(); return [typed, t, one("#cardSum").value]`);
	ok("… і коли суму ще вписували, поки кількість зберігалась", late.join("|") === "360||360", late);
	await s.api("PUT", "/api/deals/" + b, { amount: 999 });
	const alien = await js(`put("#cardSum", "300"); pick(one("#cardSum"), "300"); const t = await agree(false); return t`);
	ok("чужа зміна суми — питає, як і раніше", alien.includes("суму тим часом змінено") && alien.includes("999"), alien);

	/* 311: розмову обрали й одразу відкрили іншу картку */
	const chat = await js(`await card(${b}); lag = 200; pick(one("#dcLink"), "12"); await rest(40); openDealCard(${a}); await rest(1500); lag = 5; const out = [dealChat.deal, dealChat.conv?.id, !!one("#dcText")];
		await card(${b}); out.push(dealChat.conv?.id); closeForm(); return out`);
	ok("розмову обрали й відкрили іншу картку: там своє листування, вибір збережено", chat.join("|") === `${a}|11|true|12`, chat);

	/* 310: у списку вже відкрили інше меню, коли зберігся статус */
	await width(1280);
	const menu = await js(`openTab("deals"); lag = 120; pick(one('[data-stage="${a}"]'), "contacted"); await rest(30); const m = one('tr[data-open="${b}"] .menu'); m.showPopover(); await rest(900);
		const out = [m.isConnected && m.matches(":popover-open"), state.stale]; m.hidePopover(); lag = 5; await till(() => !state.stale); out.push(one('[data-stage="${a}"]').value, m.isConnected); return out`);
	ok("відкрите меню рядка переживає збереження статусу в іншому, а список оновлюється, щойно його закрили", menu.join("|") === "true|true|contacted|false", menu);

	/* Пошук замовлень: статус і дата */
	await s.rows(`UPDATE deals SET created_at = '2024-12-30 23:30:00' WHERE id = ${b}`); // у Києві вже 31.12
	const find = (q) => js(`await loadLists(); openTab("deals"); put("#q", ${JSON.stringify(q)}); const r = [...document.querySelectorAll("tr[data-open]")].map((x) => Number(x.dataset.open)).sort((x, y) => x - y); put("#q", ""); return r`);
	const byDate = [await find("31.12.2024"), await find("31.12.24"), await find("31.12 мороз"), await find("31.12.23"), await find("30.12.2024")];
	ok("пошук за датою створення — за часом CRM, з роком і без", JSON.stringify(byDate) === JSON.stringify([[b], [b], [b], [], []]), byDate);
	const won = (await s.rows("SELECT id FROM deals WHERE stage = 'won' ORDER BY id")).map((r) => r.id), byStage = [await find("виконані"), await find("мороз викон"), await find("від")];
	ok("пошук за статусом, але не з трьох літер", JSON.stringify(byStage.slice(0, 2)) === JSON.stringify([won, won]) && !byStage[2].some((id) => id !== a && id !== b), byStage);

	/* «Завдання»: фільтри */
	await make("activities", { type: "task", subject: "Учорашнє", due_date: "2024-01-01" });
	const note = (await s.rows("INSERT INTO activities (type, subject, notes) VALUES ('note', 'Лист', 'Вітаю') RETURNING id"))[0].id;
	const tasks = await js(`await loadLists(); openTab("activities"); const out = []; for (const k of ["today", "late", "site", "all"]) { pick(one('[data-filter="tasks.kind"]'), k); out.push([...document.querySelectorAll("tr[data-task] .c-subject")].map((x) => x.textContent.split("\\n")[0]).join()); }
		pick(one('[data-filter="tasks.kind"]'), "site"); one('[data-done="${note}"]').checked = true; await api("/activities/${note}", { method: "DELETE" }); await pollNewOrders(); out.push(text("#view .empty"), !!one('[data-filter="tasks.kind"]')); pick(one('[data-filter="tasks.kind"]'), "all"); return out`);
	ok("фільтри завдань; порожній не ховає самого фільтра", tasks[0] === "Подзвонити" && tasks[1] === "Учорашнє" && tasks[2].startsWith("Лист") && tasks[3].split(",").length === 3 && tasks[4].includes("за цим фільтром") && tasks[5], tasks);

	/* «Повідомлення»: час і пошук */
	const conv = await js(`openTab("messages"); await till(() => state.conv.loaded && one("[data-conv]")); const names = () => [...document.querySelectorAll("[data-conv]")].map((x) => x.dataset.conv).join(), out = [[...document.querySelectorAll(".conv .ct span:first-child")].map((x) => x.textContent)];
		await openConversation(12); put("#convText", "пишу"); for (const q of ["коваль", "@olya", "0501112233", "наявн", "немає такого", ""]) { put("#q", q); out.push(names()); if (q === "немає такого") out.push(text("#convList"), one("#convText").value); } return out`);
	ok("розмови: сьогодні — година, торік — із роком", /^\d\d:\d\d$/.test(conv[0][0]) && conv[0][1] === "05.03.24", conv[0]);
	ok("пошук розмов: контакт, нік, телефон, текст; листування й набране на місці", conv.slice(1, 5).join("|") === "11|11|11|12" && conv[5] === "" && conv[6].includes("Немає розмов") && conv[7] === "пишу" && conv[8] === "11,12", conv);
	await js(`put("#convText", ""); return 1`);

	/* Телефон: фільтри згорнуто */
	await width(375);
	const phone = await js(`openTab("deals"); await rest(60); const seen = () => one('[data-filter="deals.period"]').getClientRects().length > 0, out = [seen(), text("#fltBtn")]; one("#fltBtn").click(); out.push(seen(), one("#fltBtn").getAttribute("aria-expanded"));
		pick(one('[data-filter="deals.ttn"]'), "with"); out.push(seen(), text("#fltBtn"), document.documentElement.scrollWidth <= innerWidth); return out`);
	await shot("phone-filters");
	ok("телефон: фільтри під кнопкою з їх кількістю, відкриті лишаються відкритими", phone.join("|") === "false|Фільтри|true|true|true|Фільтри1|true", phone);
	await js(`one("#fltBtn").click(); pick(one('[data-filter="deals.ttn"]'), "all"); await card(${b}); return 1`);
	await shot("phone-card");
	ok("картка на телефоні вміщується", await js(`return one("#modal").scrollWidth <= innerWidth`));
	await js("closeForm(); return 1");
	await width(1280);
	ok("ширший екран: фільтри видно, кнопки немає", await js(`render(); return one('[data-filter="deals.period"]').getClientRects().length > 0 && !one("#fltBtn").getClientRects().length`));
	await js(`await card(${b}); return 1`);
	await shot("card");
	await js(`closeForm(); openTab("messages"); await rest(60); return 1`);
	await shot("messages");
	await js(`openTab("activities"); await rest(60); return 1`);
	await shot("tasks");

	/* Нове замовлення: назва з товарів */
	const form = await js(`openTab("deals"); openForm("deals", null); one("#saveBtn").click(); await rest(100); const out = [text("#formErr")];
		put("#itemProduct", "Лампа"); one("#itemAdd").click(); await rest(60); one("#saveBtn").click(); await till(() => currentDealId); out.push(text("#formTitle")); closeForm(); return out`);
	ok("назва: без неї й без товарів — пояснення, з товаром — складається сама", form[0].includes("Вкажіть назву замовлення або додайте товар") && form[1].endsWith("· Лампа"), form);
	const api = [await s.api("POST", "/api/deals", { items: [{ slug: "lamp", quantity: 1 }, { name: "Друге", unit_price_minor: 100 }] }), await s.api("POST", "/api/deals", { title: " ", items: [] }), await s.api("POST", "/api/deals", { amount: 5 })];
	ok("сервер: назва з товарів; без товарів обовʼязкова", api[0].status === 201 && api[0].body.title === "Замовлення (2 позиції)" && api[1].status === 400 && api[2].status === 400, api);

	/* 309: статус нового замовлення */
	for (let i = 0; i < 5; i++) await s.api("PUT", "/api/stages/lost", { move: -1 });
	ok("«Відмовлено» перше у списку — нове замовлення все одно «Новий»", await js(`await pollNewOrders(); openForm("deals", null); const v = one("#f_stage").value, top = stages[0].key; closeForm(); return top + " " + v`) === "lost new");
	for (let i = 0; i < 5; i++) await s.api("PUT", "/api/stages/lost", { move: 1 });

	/* 308: «Новий» не завершальний */
	const refuse = await s.api("PUT", "/api/stages/new", { label: "Новий", menu: false, closed: true });
	const old = (await s.rows("SELECT value FROM settings WHERE key = 'stages'"))[0].value;
	await s.rows(`UPDATE settings SET value = '${old.replace(/("key":"new"[^}]*"closed":)false/, "$1true")}' WHERE key = 'stages'`);
	const sold = (await s.api("GET", "/api/reports?from=2024-01-01&to=" + (await s.rows("SELECT date('now') AS d"))[0].d)).body;
	const box = await js(`await load(); openTab("settings"); editStage("new"); const r = [!!one("[data-stage-closed]")]; editStage("contacted"); r.push(!!one("[data-stage-closed]")); editStage(null); return r.concat(closedStageKeys().includes("new"), nextStage("new")?.key)`);
	ok("«Новий» завершальним не зробити, а записане раніше не діє", refuse.status === 400 && box.join("|") === "false|true|false|contacted" && JSON.stringify(sold).includes('"won_count":2'), [refuse, box, sold]);

	/* 307: «Новий» — окремий пункт меню */
	await s.api("PUT", "/api/stages/new", { label: "Новий", menu: true });
	const own = await js(`openTab("deals"); clearNewOrders(); await pollNewOrders(); return Object.keys(state.stats).length > 0`);
	const c = await make("deals", { title: "Ззовні", amount: 10 });
	const tab = await js(`await pollNewOrders(); const badge = (k) => text('#nav [data-tab="' + k + '"] .nav-badge'), line = () => text("#view").includes("Нових замовлень сховано"), out = [badge("deals"), badge("stage:new"), line()];
		one('#nav [data-tab="deals"]').click(); out.push(badge("stage:new")); put("#q", "немає такого"); one('#nav [data-tab="stage:new"]').click(); out.push(badge("stage:new"), line()); one("#showNew").click();
		out.push(state.tab, badge("stage:new"), !!one('tr[data-open="${c.id}"]'), document.body.classList.contains("new-orders"), document.title.startsWith("(")); return out`);
	ok("«Новий» у меню: лічильник на ньому й гасне, коли його відкрили", own && tab.join("|") === "|1|false|1|1|true|stage:new||true|false|false", tab);

	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} finally { await br.close(); }
process.exit(result.bad ? 1 : 0);
