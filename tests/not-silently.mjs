/*
 * Нічого не зникає й не затирається мовчки: чернетка під час вибору іншої розмови; статус у списку, кількість і ціна товару, змінені деінде;
 * «ще одна посилка» з тим самим номером; товар без назви; друге «Видалити» статусу; ціна, набрана до вибору товару.
 * І показане — нинішнє: стан месенджерів після «Перевірити», підказки товарів у відкритій картці, бот, якого заблокував клієнт, кількість розмов;
 * емодзі на межі скороченого тексту, дата токена Instagram.
 *   node tests/not-silently.mjs
 */
import { site, page, tools, br, net, ok, result } from "./crm-page.mjs";

net.other = (url) => url.host === "api.telegram.org" ? Response.json({ ok: true, result: { username: "newbot", url: "", message_id: 1 } })
	: /instagram|facebook/.test(url.host) ? Response.json({ access_token: "B", expires_in: 5184000, username: "shop", id: "1" }) : null;
const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);

try {
	const s = await site("later"), make = async (path, body) => (await s.api("POST", "/api/" + path, body)).body, put = (path, body) => s.api("PUT", "/api/" + path, body);
	const a = s.deal.id, olia = s.deal.contact_id, ivan = (await make("contacts", { first_name: "Іван", phone: "0673112000" })).id;
	const talk = (id, name, contact) => s.DB.prepare(`INSERT INTO conversations (channel, external_id, name, contact_id, last_message, subscribed, unread) VALUES ('telegram', '${id}', '${name}', ${contact}, 'привіт', 1, 0)`).run();
	await talk(1, "Оля ТГ", olia);
	await talk(2, "Іван ТГ", ivan);
	await put("settings", { tgc_token: "1:a" });
	await s.DB.prepare("INSERT INTO settings (key, value) VALUES ('tgc_secret', 'sss') ON CONFLICT(key) DO UPDATE SET value = excluded.value").run();
	const lamp = await make("products", { name: "Фара", slug: "1", price_minor: 10000, stock: 10 });
	await make("products", { name: "Бампер", slug: "2", price_minor: 25000, stock: 10 });
	await make("products", { name: "Капот", slug: "12", price_minor: 50000, stock: 10 });
	const stock = async () => (await s.rows("SELECT stock FROM products WHERE slug = '1'"))[0].stock;
	const p = await page(s), js = await tools(p);
	await js(`Object.assign(window, {
		shut: async () => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); await rest(60); },
		card: async () => { await pollNewOrders(); openDealCard(${a}); await till(() => one("#dcLink")); await rest(100); },
		asked: async () => { await till(() => one("dialog.ask[open]")); return text("dialog.ask[open] p") || text("dialog.ask[open]"); },
		answer: async (yes) => { one(yes ? "dialog.ask[open] .primary" : 'dialog.ask[open] button[value=""]').click(); await rest(250); } }); return 1`);

	/* ---------- чернетка ---------- */
	const draft = await js(`await card(); put("#dcText", "Олю, ваш пароль 123"); pick(one("#dcLink"), "2"); await till(() => dealChat.conv?.id === 2 && one("#dcText")); await rest(100);
		const now = [one("#dcText").value, convDrafts.get(1) || "", convDrafts.get(2) || "", toasts().some((t) => t.includes("чернеткою в розмові «Оля ТГ»"))];
		pick(one("#dcLink"), "1"); await till(() => dealChat.conv?.id === 1 && one("#dcText")); await rest(100); return [...now, one("#dcText").value]`);
	same("вибрали іншу розмову: недописане лишається тій, у якій набрали, і повертається разом із нею", draft, ["", "Олю, ваш пароль 123", "", true, "Олю, ваш пароль 123"]);
	const auto = await js(`pick(one("#dcLink"), ""); await rest(300); const r = [dealChat.conv?.id, one("#dcText").value]; put("#dcText", ""); await shut(); return r`);
	same("… відвʼязали, а за контактом — та сама: набране на місці", auto, [1, "Олю, ваш пароль 123"]);

	/* ---------- статус у списку ---------- */
	const item = await make("deal_items", { deal_id: a, slug: "1", quantity: 2 });
	await js(`openTab("deals"); await pollNewOrders(); return 1`);
	await put("deals/" + a, { stage: "lost" });
	const no = await js(`pick(one('[data-stage="${a}"]'), "qualified"); const q = await asked(); await answer(false); return [q, state.data.deals[0].stage, one('[data-stage="${a}"]')?.value]`); // «Відмовлено» може мати свій пункт меню
	ok("статус у списку змінили деінде: CRM перепитує", no[0].includes("«Відмовлено»") && no[0].includes("«Пакування»"), no[0]);
	same("… «Скасувати» лишає чужий статус і склад", [no[1], no[2] || "lost", (await s.rows("SELECT stage FROM deals"))[0].stage, await stock()], ["lost", "lost", "lost", 10]);
	await put("deals/" + a, { stage: "new" });
	await js("await pollNewOrders(); return 1");
	await put("deals/" + a, { stage: "lost" });
	const yes = await js(`pick(one('[data-stage="${a}"]'), "qualified"); await asked(); await answer(true); await rest(200); return [one('[data-stage="${a}"]').value, toasts().includes("Статус: Пакування")]`);
	same("… «Перевести» міняє статус і списує товар", [...yes, await stock()], ["qualified", true, 8]);
	const quick = await js(`lag = 120; const el = one('[data-stage="${a}"]'); pick(el, "contacted"); await rest(30); pick(el, "new"); await rest(900); lag = 5; return [document.querySelectorAll("dialog.ask").length, one('[data-stage="${a}"]').value]`);
	same("… власні зміни поспіль — без запитань", [...quick, await stock()], [0, "new", 10]);

	/* ---------- кількість і ціна товару в картці ---------- */
	const row = async () => { const [i] = await s.rows("SELECT quantity, unit_price_minor FROM deal_items WHERE id = " + item.id); return [i.quantity, i.unit_price_minor]; };
	await js("await card(); return 1");
	await put("deal_items/" + item.id, { quantity: 5 });
	const qty = await js(`pick(one('[data-item="${item.id}"]'), "3"); const q = await asked(); await answer(false); return [q, one('[data-item="${item.id}"]').value]`);
	ok("кількість змінили деінде: CRM перепитує й називає товар", /«Фара»: кількість/.test(qty[0]) && qty[0].includes("5 шт."), qty[0]);
	same("… «Скасувати» лишає чужу", [qty[1], ...await row()], ["5", 5, 10000]);
	await put("deal_items/" + item.id, { unit_price_minor: 9000 });
	const cost = await js(`pick(one('[data-item-price="${item.id}"]'), "80"); const q = await asked(); await answer(true); return q`);
	ok("ціну змінили деінде: CRM перепитує, «Замінити» записує свою", cost.includes("90 ₴") && (await row())[1] === 8000, [cost, await row()]);
	const own = await js(`lag = 100; for (const v of ["6", "7", "8"]) { pick(one('[data-item="${item.id}"]'), v); await rest(40); } await rest(900); pick(one('[data-item="${item.id}"]'), "4"); await rest(600); lag = 5;
		const n = document.querySelectorAll("dialog.ask").length; return n`);
	same("… власні зміни поспіль — без запитань", [own, (await row())[0]], [0, 4]);

	/* ---------- товар, що додають ---------- */
	const price = await js(`const at = () => one("#itemPrice").value, out = []; put("#itemProduct", "1"); out.push(at()); put("#itemProduct", "12"); out.push(at()); put("#itemPrice", "70"); put("#itemProduct", "Бампер"); out.push(at());
		put("#itemPrice", ""); put("#itemProduct", ""); put("#itemPrice", "80"); put("#itemProduct", "1"); put("#itemProduct", "12"); out.push(at()); repaintCard(${a}); await rest(60); put("#itemProduct", "Фара"); out.push(at()); return out`);
	same("ціна йде за товаром, а набрана до нього лишається — і після перемальовування картки", price, ["100", "500", "250", "80", "80"]);
	await js(`put("#itemPrice", ""); put("#itemProduct", ""); return 1`);
	await put("products/" + lamp.id, { price_minor: 12000, stock: 3 });
	const hint = () => js(`await pollNewOrders(); await rest(80); return [...document.querySelectorAll("#itemProducts option")].find((o) => o.value.startsWith("Фара")).label`);
	same("підказки товарів у відкритій картці — з новою ціною й залишком", await hint(), "120 ₴ · залишок 3");
	await js(`await shut(); openForm("deals"); await rest(80); put("#itemProduct", "Фар"); return 1`);
	await put("products/" + lamp.id, { stock: 4 });
	same("… і у формі нового замовлення, а набране ціле", [await hint(), await js(`const v = one("#itemProduct").value; await shut(); return v`)], ["120 ₴ · залишок 4", "Фар"]);

	/* ---------- ще одна посилка ---------- */
	await make("shipments", { deal_id: a, contact_id: olia, number: "20450000000001", recipient: "Перший" });
	const ships = () => s.rows("SELECT number, recipient FROM shipments ORDER BY number");
	const second = await js(`await card(); openNpModal(${a}); await rest(50); const tick = one("#npSecond"), n = () => one("#npNumber").value, out = [n()]; tick.click(); out.push(n()); tick.click(); out.push(n()); tick.click();
		put("#npNumber", "2045 0000 0000 01"); put("#npRecipient", "Другий"); one("#npSaveBtn").click(); await till(() => text("#npErr")); return [...out, text("#npErr"), one("#npModal").open]`);
	ok("«Ще одна посилка»: номер першої зникає з поля, а без галочки повертається", second[0] === "20450000000001" && second[1] === "" && second[2] === second[0], second);
	ok("… з тим самим номером не зберігає й каже чому", second[3].includes("вже є") && second[4], second);
	same("… перша посилка ціла", await ships(), [{ number: "20450000000001", recipient: "Перший" }]);
	await js(`put("#npNumber", "20450000000002"); one("#npSaveBtn").click(); await till(() => !one("#npModal").open); await shut(); return 1`);
	same("… з новим — дві посилки", await ships(), [{ number: "20450000000001", recipient: "Перший" }, { number: "20450000000002", recipient: "Другий" }]);

	/* ---------- товар без назви ---------- */
	const empty = await js(`openTab("products"); await rest(50); one("#newBtn").click(); await rest(50); one("#saveBtn").click(); await rest(200); const open = one("#modal").open; put("#f_name", "   "); one("#saveBtn").click(); await rest(250); const r = [open, text("#formErr")]; await shut(); return r`);
	same("товар без назви не створюється", [...empty, (await s.rows("SELECT COUNT(*) AS n FROM products"))[0].n, (await s.api("POST", "/api/products", {})).status], [true, "Вкажіть назву товару", 3, 400]);
	same("… а залишок товару без назви, що вже є, міняється", (await s.DB.prepare("INSERT INTO products (slug, price_minor, stock) VALUES ('77', 100, 1)").run(), await put("products/" + (await s.rows("SELECT id FROM products WHERE slug = '77'"))[0].id, { stock: 2 })).status, 200);

	/* ---------- «Видалити» статус двічі ---------- */
	const del = await js(`openTab("settings"); await rest(200); const b = () => one('[data-stage-del="contacted"]'); lag = 120; b().click(); await rest(20); b().click(); await rest(500); const n = document.querySelectorAll("dialog.ask").length; await answer(false); lag = 5;
		b().click(); await asked(); const again = document.querySelectorAll("dialog.ask[open]").length; await answer(true); await rest(300); return [n, again, toasts().includes("Статус видалено"), toasts().some((t) => t.includes("Не вдалося"))]`);
	same("друге «Видалити» статусу не відкриває другого питання, а після «Скасувати» кнопка діє", del, [1, 1, true, false]);

	/* ---------- месенджери в «Налаштуваннях» ---------- */
	const back = `openTab("deals"); await rest(50); openTab("settings"); await rest(200);`;
	const bot = await js(`one("#tgcCheck").click(); await till(() => text("#tgcMsg").includes("✅")); ${back} return [settings.x.tgc_username, text("#view").includes("Підключено: @newbot")]`);
	same("«Перевірити» бота: вийшли з розділу й повернулись — він підключений", bot, ["newbot", true]);
	await put("settings", { ig_token: "A" });
	await s.DB.prepare("INSERT INTO settings (key, value) VALUES ('ig_account_name', 'shop') ON CONFLICT(key) DO UPDATE SET value = excluded.value").run();
	const ig = await js(`await pollNewOrders(); ${back} one("#igRefresh").click(); await till(() => text("#igMsg").includes("✅")); const said = text("#igMsg"); ${back} return [said, text("#view").match(/токен діє до (\\S+)/)?.[1]]`);
	ok("токен Instagram продовжено: новий строк видно й далі, дата — звичайна", /до \d\d\.\d\d\.\d{4}$/.test(ig[0]) && ig[0].endsWith(ig[1]), ig);
	const lost = await js(`broken = "GET /api/settings"; one("#tgcCheck").click(); await rest(400); broken = ""; return [text("#tgcMsg"), toasts().some((t) => t.includes("Налаштування на екрані не оновлено"))]`);
	ok("… перевірка вдалась, а оновлення ні: це дві різні новини", lost[0].includes("✅") && lost[1], lost);

	/* ---------- бота заблоковано ---------- */
	const member = (status) => s.call("POST", "/webhook/telegram", JSON.stringify({ my_chat_member: { chat: { id: 1, type: "private" }, new_chat_member: { status } } }), { "x-telegram-bot-api-secret-token": "sss" });
	await js(`await card(); put("#dcText", "пишу"); return 1`);
	await member("kicked");
	await member("kicked"); // Telegram надіслав ще раз
	const block = await js(`await pollNewOrders(); await rest(300); const r = [text("#dealChatBox").includes("заблокував"), one("#dcText").value]; put("#dcText", ""); await shut(); openTab("messages"); await rest(200); await openConversation(1); return [...r, text("#convHead").includes("заблокував")]`);
	same("клієнт заблокував бота: видно у відкритій картці й у «Повідомленнях», набране ціле", block, [true, "пишу", true]);
	await member("member");
	same("… розблокував — у відкритій розмові теж", await js(`await pollNewOrders(); await rest(200); return text("#convHead").includes("заблокував")`), false);
	same("… у журналі — обидві зміни, по одній", (await s.rows("SELECT actor, changes FROM audit_log WHERE entity = 'conversations' AND changes LIKE '%subscribed%' ORDER BY id")).map((r) => [r.actor, r.changes]),
		[["Система", '{"subscribed":[1,0]}'], ["Система", '{"subscribed":[0,1]}']]);
	same("… словами", await js(`return auditChange("conversations", "subscribed", [1, 0], "update")`), "Клієнт дозволяє писати: так → ні");

	/* ---------- скільки розмов ---------- */
	const count = () => js(`await pollNewOrders(); await rest(200); return [Number(state.stats.conversations), state.conv.list.length]`);
	const was = await count();
	await talk(9, "Новий", "NULL");
	await s.DB.prepare("UPDATE conversations SET unread = 1 WHERE external_id = '9'").run();
	const more = await count();
	await s.api("DELETE", "/api/conversations/2");
	same("нова й видалена розмови — в загальній кількості", [was, more, await count()], [[2, 2], [3, 3], [2, 2]]);

	/* ---------- емодзі ---------- */
	same("довгий текст завдання не розрізає емодзі, решта — далі", await js(`const t = "а".repeat(159) + "😀" + "б".repeat(40), box = document.createElement("div"); box.innerHTML = taskText(t); return [box.querySelector("summary").textContent.isWellFormed(), box.textContent === t]`), [true, true]);

	same("помилок на сторінці немає", p.tab.errors, []);
} catch (e) { ok("тест дійшов до кінця", false, String(e.stack || e)); }
await br.close();
console.log(result.bad ? "Не пройшло: " + result.bad : "Усе гаразд");
process.exit(result.bad ? 1 : 0);
