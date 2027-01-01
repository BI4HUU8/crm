/*
 * Пішли з розділу й повернулися: листування, яке тим часом прочитала картка; збій «Налаштувань», коли їх уже закрили; недописаний залишок у «Складі»,
 * доки список оновлюється; стара розмова поза першими 300. І «Доставка → Змінити»: місто, виправлене не для Нової Пошти, та адреса курʼєра одним рядком;
 * позначка нового після «Редагувати»; довгий телефон.
 *   node tests/come-back.mjs
 */
import { site, page, tools, br, net, ok, result } from "./crm-page.mjs";

let tgDown = false, sent = 0;
net.other = (url) => url.host === "api.telegram.org" ? Response.json(tgDown ? { ok: false, error_code: 401, description: "Unauthorized" } : { ok: true, result: { message_id: ++sent, username: "bot" } }) : null;

try {
	const s = await site("later"), make = async (path, body) => (await s.api("POST", "/api/" + path, body)).body, put = (path, body) => s.api("PUT", "/api/" + path, body);
	const a = s.deal.id, lamp = (await make("products", { name: "Лампа", slug: "lamp", price_minor: 10000, stock: 20, track: 1 })).id, door = (await make("products", { name: "Двері", slug: "door", price_minor: 50000, stock: 7, track: 1 })).id;
	await put("settings", { tgc_token: "1:x" });
	await s.rows(`INSERT INTO conversations (id, channel, external_id, name, last_message, last_at, unread) VALUES
		(11, 'telegram', '1011', 'Оля TG', 'перше', '2026-12-23 09:05:00', 0), (12, 'instagram', 'x12', 'Степан', 'є?', '2026-12-22 10:00:00', 0)`);
	const say = async (conv, text) => {
		await s.rows(`INSERT INTO messages (conversation_id, direction, text) VALUES (${conv}, 'in', '${text}')`);
		await s.rows(`UPDATE conversations SET unread = unread + 1, last_message = '${text}', last_at = datetime('now') WHERE id = ${conv}`);
	};
	await say(11, "перше");
	const linked = (await make("deals", { title: "З чатом", amount: 500 })).id;
	await put("deals/" + linked, { conversation_id: 11 });
	const p = await page(s), js = await tools(p);
	await js(`window.card = async (id) => { openDealCard(id); await till(() => dealChat.deal === id); await rest(150); };
		window.type = (el, v) => { el.focus(); el.select(); document.execCommand("insertText", false, v); };
		window.calm = () => document.querySelectorAll(".toast").forEach((t) => t.remove());
		window.log = []; const f = window.fetch; window.fetch = (u, i) => { if (i?.method) log.push(i.method + " " + u + " " + (i.body || "")); return f(u, i); }; return 1`);

	/* 324: листування, відкрите в «Повідомленнях», не відстає від списку */
	await js(`openTab("messages"); await till(() => one('[data-conv="11"]')); await openConversation(11); openTab("deals"); return 1`);
	await say(11, "НОВЕ ПИТАННЯ");
	const back = await js(`await pollNewOrders(); await card(${a}); closeForm(); openTab("messages"); return [await till(() => text("#convMsgs").includes("НОВЕ ПИТАННЯ")), text('[data-conv="11"] .nav-badge')]`);
	ok("нове повідомлення видно в розмові, хоч список уже оновила картка іншого замовлення", back[0] && !back[1], back);
	const reply = await js(`openTab("deals"); await card(${linked}); put("#dcText", "відповідь із картки"); one("#dcSend").click(); await till(() => text("#dcMsgs").includes("відповідь із картки")); closeForm(); openTab("messages"); return till(() => text("#convMsgs").includes("відповідь із картки"))`);
	ok("відповідь із картки видно в «Повідомленнях»", reply, reply);
	const over = await js(`put("#convText", "чернетка"); await card(${a}); closeForm(); await card(${linked}); const moved = one("#dcText").value; put("#dcText", "поверх повідомлень"); one("#dcSend").click(); await till(() => text("#dcMsgs").includes("поверх повідомлень")); await rest(150); closeForm(); return [moved, text("#convMsgs").includes("поверх повідомлень"), text('[data-conv="11"] .cl')]`);
	ok("… і коли картка — поверх «Повідомлень»: одразу, разом зі списком", over.join("|") === "чернетка|true|поверх повідомлень", over);
	const calls = await js(`openTab("deals"); await rest(50); openTab("messages"); await rest(150); const f = window.fetch; let n = 0; window.fetch = (...a) => { n++; return f(...a); }; openTab("deals"); await rest(50); openTab("messages"); await rest(150); window.fetch = f; return n`);
	ok("нічого не змінилося — зайвих запитів при поверненні немає", calls === 0, calls);

	/* 331: понад 300 розмов, відкрита — не серед них */
	await s.rows(`WITH RECURSIVE n(i) AS (SELECT 100 UNION ALL SELECT i + 1 FROM n WHERE i < 400) INSERT INTO conversations (id, channel, external_id, name, last_message, last_at, unread) SELECT i, 'telegram', 'n' || i, 'Клієнт ' || i, 'текст', '2026-12-23 10:00:00', 0 FROM n`);
	await s.rows("UPDATE conversations SET last_at = '2026-01-01 10:00:00' WHERE id = 11");
	const old = await js(`await openConversation(11); put("#convText", "пишу"); one("#convText").focus(); await refreshMessages(); const out = [state.conv.list.length, state.conv.full, one("#convThread").dataset.thread, one("#convText")?.value, document.activeElement.id, text("#convMsgs").includes("перше")];
		await refreshMessages(); out.push(state.conv.list.filter((c) => c.id === 11).length); return out`);
	ok("розмову витіснили новіші — вона лишається відкритою разом із набраним", old.join("|") === "301|false|11|пишу|convText|true|1", old);
	await s.rows("DELETE FROM messages WHERE conversation_id = 11");
	await s.rows("DELETE FROM conversations WHERE id = 11");
	const gone = await js(`calm(); await refreshMessages(); return [state.conv.list.some((c) => c.id === 11), state.conv.active, text("#convThread").includes("Оберіть розмову"), toasts().some((t) => t.includes("вже видалено"))]`);
	ok("… а видалену в іншій вкладці список не тримає", gone.join("|") === "false||true|true", gone);
	await s.rows("DELETE FROM conversations WHERE id >= 100");

	/* 325: «Зберегти» й одразу інший розділ */
	const SAVE = { ocSave: ["#ocText", "Пишіть", "Кнопки звʼязку"], tplSave: ["#tplText", "Назва\\nТекст", "Готові тексти"], igSave: ["#igToken", "IGAA", "Instagram"], tgcSave: ["#tgcWelcome", "Вітаємо", "Бот для клієнтів"], tgChatSave: ["#tgChatInput", "123", "Telegram"], tgTokenSave: ["#tgTokenInput", "1:a", "Telegram"] };
	const leave = (btn, field, value, fail) => js(`calm(); openTab("settings"); await rest(40); put("${field}", "${value}"); broken = "${fail ? "PUT /api/settings" : ""}"; lag = 120; one("#${btn}").click(); await rest(20); openTab("deals"); await rest(500); broken = ""; lag = 5; return toasts()`);
	for (const [btn, [field, value, where]] of Object.entries(SAVE)) {
		const bad = await leave(btn, field, value, true);
		ok(where + " (" + btn + "): збій видно й після виходу з «Налаштувань»", bad.length === 1 && bad[0].includes("Налаштування → " + where) && bad[0].includes("збій бази"), bad);
		const good = await leave(btn, field, value, false);
		ok("… а вдале збереження помилкою не лякає", good.length === 0, good);
	}
	tgDown = true;
	const check = await js(`calm(); openTab("settings"); await rest(40); lag = 120; one("#tgCheck").click(); await rest(20); openTab("deals"); await rest(500); lag = 5; return toasts()`);
	ok("перевірка бота не вдалася — теж", check.length === 1 && check[0].includes("Токен не підійшов"), check);
	tgDown = false;
	const stay = await js(`calm(); openTab("settings"); await rest(40); put("#ocText", "Ще"); broken = "PUT /api/settings"; one("#ocSave").click(); await till(() => text("#ocMsg").includes("збій")); broken = ""; const out = [text("#ocMsg"), toasts().length]; one("#ocSave").click(); await till(() => text("#ocMsg").includes("Збережено")); out.push(text("#ocMsg")); openTab("deals"); return out`);
	ok("у самих «Налаштуваннях» відповідь — під кнопкою, як і була", stay.join("|") === "Помилка: збій бази|0|Збережено.", stay);

	/* 326, 328: «Доставка → Змінити» */
	const buyer = { name: "Іван Мороз", phone: "0671112233" };
	const change = async (delivery, code) => {
		const id = (await make("deals", { title: "Доставка", amount: 5, delivery: { ...buyer, ...delivery }, notes: "Доставка: стара" })).id;
		const place = await js(`await sync(); openDealCard(${id}); await rest(60); one("#recipientBtn").click(); await rest(60); ${code} one("#saveBtn").click(); await till(() => currentDealId); await rest(80); const t = text(".card-to span"); closeForm(); return t`);
		const [d] = await s.rows("SELECT delivery, notes FROM deals WHERE id = " + id);
		return { place, ...JSON.parse(d.delivery), notes: d.notes };
	};
	for (const [type, method] of [["ukrposhta", "Укрпошта"], ["carrier", "Інший перевізник"]]) {
		const r = await change({ type, method, city: "Львив", branch: "79000, вул. Словацького 1" }, `put("#rc_city", "Львів");`);
		ok(method + ": виправили місто — відділення лишилося", r.place === method + ", Львів, 79000, вул. Словацького 1" && r.notes === "Доставка: " + r.place, r);
	}
	const np = await change({ type: "np_branch", method: "Нова Пошта — відділення", city: "Умань", cityRef: "c1", branch: "Відділення №3", branchRef: "w3" }, `put("#rc_city", "Львів");`);
	ok("Нова Пошта: інше місто — відділення стирається, як і раніше", np.city === "Львів" && !np.branch && !np.branchRef, np);
	const swap = await change({ type: "np_courier", method: "Нова Пошта — кур'єр", city: "Умань", cityRef: "c1", street: "вул. Мала", streetRef: "s1" }, `pick(one("#rc_type"), "address"); put("#rc_city", "Львів"); pick(one("#rc_type"), "np_courier");`);
	ok("… і вулиця старого міста, хоч місто змінили під іншим способом", swap.city === "Львів" && !swap.street && !swap.streetRef, swap);
	const courier = { type: "np_courier", method: "Нова Пошта — кур'єр", city: "Львів", address: "вул. Шевченка, буд. 5" };
	const phone = await change(courier, `put("#rc_phone", "0671112244");`);
	ok("курʼєр, адреса одним рядком: змінили телефон — адреса на місці", phone.phone === "0671112244" && phone.place.endsWith("Львів, вул. Шевченка, буд. 5"), phone);
	const street = await change(courier, `put("#rc_street", "вул. Нова"); put("#rc_building", "7");`);
	ok("… вписали вулицю — адреса з неї", street.address === "вул. Нова, буд. 7", street);
	const usual = await js(`openDealCard(${(await make("deals", { title: "Кошик", amount: 5, delivery: { ...buyer, ...courier, street: "вул. Мала", building: "1", address: "вул. Мала, буд. 1" } })).id}); return 1`).catch(() => 0);
	const shownAddress = await js(`await sync(); openDealCard(Math.max(...state.data.deals.map((d) => d.id))); await rest(60); one("#recipientBtn").click(); await rest(60); const out = [one('[data-rc="address"]').style.display, one("#rc_street").value]; closeForm(); return out`);
	ok("… а із замовлення з кошика зайвого поля «Адреса» немає", usual === 1 && shownAddress.join("|") === "none|вул. Мала", shownAddress);

	/* 327: «Склад» */
	const half = await js(`openTab("products"); await rest(50); openForm("products", state.data.products.find((x) => x.id === ${lamp})); put("#f_name", "Лампа 2"); lag = 150; log.length = 0; one("#saveBtn").click(); await till(() => !one("#modal").open);
		const el = one("#p-stock-${door}"); type(el, "5"); await rest(600); const early = log.filter((x) => x.includes("/products/${door}")), same = el === one("#p-stock-${door}") && document.activeElement === el, before = text("#view").includes("Лампа 2");
		document.execCommand("insertText", false, "0"); el.blur(); await rest(900); lag = 5; return [early.length, same, before, log.filter((x) => x.includes("/products/${door}")).length, one("#p-stock-${door}").value, text("#view").includes("Лампа 2")]`);
	const stock = async () => (await s.rows("SELECT stock FROM products WHERE id = " + door))[0].stock;
	ok("залишок дописують, доки список оновлюється: у базу йде лише ціле число, а список оновлюється потім", half.join("|") === "0|true|false|1|50|true" && await stock() === 50, half);
	const report = await js(`lag = 200; log.length = 0; openTab("reports"); await till(() => reportsUi.ready && state.report.busy); openTab("products"); await rest(30); const el = one("#p-stock-${door}"); type(el, "3"); await rest(700); const out = [el.isConnected, log.length]; el.value = el.defaultValue; el.blur(); lag = 5;
		openTab("reports"); out.push(await till(() => state.report.data && one("#view .chart"))); openTab("deals"); return out`);
	ok("звіт дорахувався, коли відкрито вже «Склад», — поле на місці; сам звіт показується", report.join("|") === "true|0|true" && await stock() === 50, report);

	/* 329: нове замовлення й «⋯ → Редагувати» */
	await js(`openTab("contacts"); await pollNewOrders(); clearNewOrders(); return 1`);
	const fresh = (await make("deals", { title: "З сайту", amount: 1 })).id;
	const seen = await js(`await pollNewOrders(); await rest(50); const out = [state.newOrders]; editRecord("deals", ${fresh}); await rest(50); pick(one("#f_stage"), "contacted"); one("#saveBtn").click(); await till(() => !one("#modal").open); await rest(100); out.push(state.newOrders, document.title.startsWith("(")); return out`);
	ok("статус змінили через «Редагувати» — позначка нового гасне", seen.join("|") === "1|0|false", seen);

	/* 330: довгий телефон */
	const long = "+380 (67) 123-45-67 (дзвонити після 18:00), 050 111-22-33";
	const wordy = (await make("contacts", { first_name: "Іван", phone: long })).id, call = (await make("deals", { title: "Дзвінок", amount: 1, contact_id: wordy })).id;
	for (const width of [1280, 375]) {
		await p.tab.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: false });
		const over = await js(`await sync(); window.out = (box) => [...document.querySelectorAll(box + " .tel")].filter((e) => e.getClientRects().length && e.textContent.startsWith("+380")).map((e) => Math.round(e.getBoundingClientRect().right - e.closest(box).getBoundingClientRect().right));
			await card(${call}); const inCard = out(".sheet .field"); closeForm(); openTab("contacts"); await rest(50); const inList = out("#view td"); openTab("deals"); return [inCard, inList]`);
		ok(`довгий телефон — у межах картки й списку, ${width} px`, over.every((x) => x.length && x.every((d) => d <= 0)), over);
	}

	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} finally { await br.close(); }
process.exit(result.bad ? 1 : 0);
