/*
 * Одразу після правки й після обриву: «Оплачено», повернення й готовий текст чекають, доки збережеться щойно змінене поле картки;
 * відповідь на збереження загубилась — CRM каже, що зміна могла записатись, і сама показує, чи записалась; чужу причину відмови мовчки
 * не затирають; число, набране в «Складі», не зникає разом із вкладкою.
 *
 *   node tests/right-away.mjs
 */
import { site, page, br, ok, result, tools, net } from "./crm-page.mjs";

try {
	const sent = [];
	net.other = (url, init) => { if (String(url).includes("sendMessage")) sent.push(JSON.parse(init.body).text); return Response.json({ ok: true, result: { message_id: 100 + sent.length } }); };
	const s = await site("later"), one = async (...a) => (await s.api(...a)).body, clean = (x) => JSON.parse(JSON.stringify(x ?? null).replace(/\u00a0/g, " "));
	const same = (name, got, want) => ok(name, JSON.stringify(clean(got)) === JSON.stringify(want), clean(got));
	const lamp = await one("POST", "/api/products", { name: "Фара", price_minor: 90000, cost_minor: 30000, stock: 500, min_stock: 2 }), client = s.deal.contact_id;
	await one("PUT", "/api/settings", { tgc_token: "1:AA" });
	await s.rows(`INSERT INTO conversations (id, channel, external_id, name, last_message, last_at, contact_id) VALUES (1, 'telegram', '77', 'Оля', 'Привіт', datetime('now'), ${client}) RETURNING id`);
	const order = async (more) => (await one("POST", "/api/deals", { contact_id: client, stage: "contacted", payment_method: "Накладений платіж", items: [{ slug: lamp.slug, quantity: 1 }], ...more })).id;
	const ids = []; for (let i = 0; i < 12; i++) ids.push(await order());
	const [A, B, C, D, E, F, G, H, I, J, K, L] = ids, X = await order({ contact_id: null });
	const paid = async (id) => (await s.rows("SELECT amount_minor, method FROM deal_payments WHERE deal_id = " + id + " ORDER BY id")).map((x) => [x.amount_minor / 100, x.method]);
	const p = await page(s), js = await tools(p);
	const close = 'lag = 5; for (let i = 0; i < 8 && one("dialog[open]"); i++) { (one("dialog.ask .primary") || one("#cancelBtn")).click(); await rest(40); }';
	// edit — як у браузері: з поля вийшли натисканням на кнопку, тож зміна ще зберігається, коли кнопка вже спрацювала
	await js(`window.edit = (q, v) => { const el = one(q); put(q, v); el.dispatchEvent(new Event("change", { bubbles: true })); };
		const wrapped = window.fetch; window.loseAfter = ""; // сервер усе записав, а відповідь не дійшла
		window.fetch = async (url, init) => { const r = await wrapped(url, init); if (loseAfter && ((init?.method || "GET") + " " + url).includes(loseAfter)) { loseAfter = ""; throw new TypeError("обрив"); } return r; }; return 1;`);
	const card = (id, slow = 120) => `${close} openDealCard(${id}); await rest(80); lag = ${slow};`, line = 'text("#payBox .pay-line .pay-st")';
	const asked = 'await till(() => one("dialog.ask"));', yes = 'one("dialog.ask .primary").click();', no = 'one("dialog.ask").querySelector("button:not(.primary)").click();';

	/* ---------- Кнопка одразу після правки ---------- */
	same("спосіб змінили й одразу «Оплачено»: в оплаті — новий, без питань", [await js(`${card(A)} edit("#cardPay", "Готівка"); one("#payAll").click(); await till(() => /^Оплачено$/.test(${line})); return [${line}, !!one("dialog.ask")];`), await paid(A)], [["Оплачено", false], [[900, "Готівка"]]]);
	same("суму змінили й одразу «Оплачено 900 ₴»: питає про нинішню", [await js(`${card(B)} edit("#cardSum", "700"); one("#payAll").click(); ${asked} const q = text("dialog.ask p"); ${yes} await till(() => /^Оплачено$/.test(${line})); return [q, ${line}];`), await paid(B)],
		[["Замовлення №" + B + " тим часом змінили. Записати оплату 700 ₴?", "Оплачено"], [[700, "Накладений платіж"]]]);
	same("кількість змінили, а на питання — «Скасувати»: оплати немає, кнопка вже з новою сумою", [await js(`${card(C)} edit("[data-item]", "2"); one("#payAll").click(); ${asked} const q = /1 800 ₴/.test(text("dialog.ask p").replace(/\\s/g, " ")); ${no} await till(() => /1 800/.test(text("#payAll").replace(/\\s/g, " "))); return [q, text("#payAll")];`), await paid(C)], [[true, "Оплачено 1 800 ₴"], []]);
	same("поле не збереглося — оплату не записано, і про це сказано", [await js(`${card(D)} lose = "PUT /api/deals/${D}"; edit("#cardSum", "700"); one("#payAll").click(); await till(() => text("#payErr")); return [text("#payErr"), one("#cardSum").value];`), await paid(D)], [["Зміну в картці не збережено, тож і оплату не записано. Перевірте замовлення й натисніть ще раз", "900"], []]);
	same("…з другого разу — записує", [await js(`one("#payAll").click(); await till(() => /^Оплачено$/.test(${line})); return ${line};`), await paid(D)], ["Оплачено", [[900, "Накладений платіж"]]]);
	same("своя сума: спосіб, якого не чіпали, — нинішній; вписаний — свій", [await js(`${card(E)} edit("#cardPay", "Картка"); put("#paySum", "100"); one("#payAdd").click(); await till(() => /Оплачено 100/.test(${line})); await rest(200);
		edit("#cardPay", "Готівка"); put("#paySum", "50"); put("#payHow", "Переказ"); one("#payAdd").click(); await till(() => /Оплачено 150/.test(${line})); return [one("#paySum").value, one("#payHow").value];`), await paid(E)], [["", "Готівка"], [[100, "Картка"], [50, "Переказ"]]]);
	same("повернення одразу після зміни суми рахує від нової", await js(`${card(F)} edit("#cardSum", "800"); one("#returnBtn").click(); await till(() => one("#retSum")); return [one("#retSum").value, /800 ₴ → 0 ₴/.test(text("#retHint").replace(/\\s/g, " "))];`), ["800", true]);
	const tpl = `await till(() => one('#dcTpl [data-tpl="0"]'));`;
	same("готовий текст одразу після зміни суми — з новою", await js(`${card(G, 5)} ${tpl} lag = 120; edit("#cardSum", "700"); one('#dcTpl [data-tpl="0"]').click(); await till(() => one("#dcText")?.value); const v = one("#dcText").value; await rest(500); return [/на суму 700 грн/.test(v), one("#dcText").value === v];`), [true, true]);
	same("сума не збереглася — тексту зі старою немає", await js(`put("#dcText", ""); lose = "PUT /api/deals/${G}"; edit("#cardSum", "650"); one('#dcTpl [data-tpl="0"]').click(); await till(() => text("#dcErr")); return [/текст узяв би старі дані/.test(text("#dcErr")), one("#dcText").value];`), [true, ""]);
	same("картку тим часом закрили й відкрили іншу — текст туди не потрапляє", await js(`${card(H, 5)} ${tpl} lag = 150; edit("#cardSum", "600"); one('#dcTpl [data-tpl="0"]').click(); await rest(20); one("#cancelBtn").click(); openDealCard(${G}); await rest(900); return [currentDealId === ${G}, one("#dcText").value];`), [true, ""]);

	/* ---------- Відповідь на збереження загубилась ---------- */
	const may = /^немає звʼязку з CRM\. Можливо, зміну вже збережено: перевірте, перш ніж повторити$/.source;
	same("нове замовлення: попереджає, і за мить воно вже у списку під формою", await js(`${close} const n = state.data.deals.length; openForm("deals", null); put("#f_title", "Дзвінок"); loseAfter = "POST /api/deals"; one("#saveBtn").click(); await till(() => text("#formErr")); const e = new RegExp("${may}").test(text("#formErr")); await till(() => state.data.deals.length > n); return [e, state.data.deals.length - n, one("#modal").open && one("#f_title").value];`), [true, 1, "Дзвінок"]);
	same("товар у картці: попереджає й показує, що він уже є; вписане лишається", await js(`${card(I, 5)} put("#itemProduct", "Фара"); put("#itemQty", "3"); loseAfter = "POST /api/deal_items"; one("#itemAdd").click(); await till(() => text("#itemErr")); const e = new RegExp("${may}").test(text("#itemErr")), before = document.querySelectorAll("[data-item]").length; await till(() => document.querySelectorAll("[data-item]").length > before);
		return [e, before, document.querySelectorAll("[data-item]").length, one("#itemQty").value, !!text("#itemErr")];`), [true, 1, 2, "3", true]);
	same("прихід: попереджає, а історія в тому самому вікні його вже показує", await js(`${close} openMoves(${lamp.id}); await rest(80); put("#mvQty", "7"); loseAfter = "/move"; one("#saveBtn").click(); await till(() => text("#formErr")); await till(() => /Прихід/.test(text("#movesBox"))); return [new RegExp("${may}").test(text("#formErr")), /^Прихід/.test(text("#movesBox").trim()), one("#mvQty").value];`), [true, true, "7"]);
	same("лист клієнту: попереджає, і надіслане вже в листуванні", [await js(`${card(I, 5)} await till(() => one("#dcText")); put("#dcText", "Відправили!"); loseAfter = "/messages"; one("#dcSend").click(); await till(() => text("#dcErr")); const e = new RegExp("${may}").test(text("#dcErr")); await till(() => /Відправили!/.test(text("#dcMsgs"))); return [e, /Відправили!/.test(text("#dcMsgs"))];`), sent], [[true, true], ["Відправили!"]]);
	same("мережі немає зовсім — запит не пішов, тож і попереджати нема про що", await js(`${card(J, 5)} Object.defineProperty(navigator, "onLine", { get: () => false, configurable: true }); down = true; put("#itemProduct", "Фара"); one("#itemAdd").click(); await till(() => text("#itemErr")); const e = text("#itemErr"); down = false; delete navigator.onLine; put("#itemProduct", ""); return [e, navigator.onLine];`), ["немає звʼязку з CRM", true]);

	/* ---------- Причину відмови вже записали деінде ---------- */
	const why = async (id) => (await s.rows("SELECT stage, lost_reason AS why FROM deals WHERE id = " + id)).map((d) => [d.stage, d.why])[0];
	await js(`${card(J, 5)} return 1;`);
	await one("PUT", "/api/deals/" + J, { stage: "lost", lost_reason: "Дорого" });
	same("картка: чужу причину видно, «Скасувати» її лишає", [await js(`pick(one("#cardStage"), "lost"); ${asked} one('dialog.ask [data-why="Передумали"]').click(); await till(() => /Дорого/.test(text("dialog.ask p"))); const q = text("dialog.ask"); ${no} await till(() => one("#cardWhy")); return [/уже перевели у «Відмовлено». Причина там: «Дорого». Замінити на «Передумали»\\?/.test(q), /Замінити\\s*$/.test(q), one("#cardStage").value, one("#cardWhy").value];`), await why(J)], [[true, true, "lost", "Дорого"], ["lost", "Дорого"]]);
	await js(`${close} one('#nav [data-tab="deals"]').click(); return 1;`);
	await one("PUT", "/api/deals/" + K, { stage: "lost", lost_reason: "Дорого" });
	same("список: «Замінити» — замінює", [await js(`pick(one('[data-stage="${K}"]'), "lost"); ${asked} one('dialog.ask [data-why="Передумали"]').click(); await till(() => /Дорого/.test(text("dialog.ask p"))); ${yes} await till(() => state.data.deals.find((d) => d.id === ${K}).lost_reason === "Передумали"); return 1;`), await why(K)], [1, ["lost", "Передумали"]]);
	await one("PUT", "/api/deals/" + L, { stage: "lost", lost_reason: "Дорого" });
	same("без причини чи з тією самою — питати нема про що, чужа лишається", [await js(`pick(one('[data-stage="${L}"]'), "lost"); ${asked} one("dialog.ask [data-yes]").click(); await till(() => state.data.deals.find((d) => d.id === ${L}).stage === "lost"); return !!one("dialog.ask");`), await why(L)], [false, ["lost", "Дорого"]]);
	await one("PUT", "/api/deals/" + X, { stage: "qualified" });
	same("статус змінили деінде, але не на «Відмовлено» — питає про статус, як і раніше", [await js(`pick(one('[data-stage="${X}"]'), "lost"); ${asked} one('dialog.ask [data-why="Дорого"]').click(); await till(() => /Статус тим часом/.test(text("dialog.ask p"))); const b = text("dialog.ask .primary"); ${yes} await till(() => state.data.deals.find((d) => d.id === ${X}).stage === "lost"); return b;`), await why(X)], ["Перевести", ["lost", "Дорого"]]);

	/* ---------- «Склад» ---------- */
	await js(`${close} convDrafts.clear(); one('#nav [data-tab="products"]').click(); return 1;`); // лист, надісланий вище «без відповіді», лишився чернеткою
	same("число, набране в «Складі»: закриття вкладки перепитає, а збережене — ні", await js(`const q = "#p-min_stock-${lamp.id}", was = unsavedWork(); one(q).focus(); put(q, "5"); const typing = unsavedWork(); const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); one(q).dispatchEvent(new Event("change", { bubbles: true })); await till(() => state.data.products.find((x) => x.id === ${lamp.id}).min_stock === 5); await rest(60); return [was, typing, e.defaultPrevented, unsavedWork()];`), [false, true, true, false]);
	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} finally { await br.close(); }
console.log(result.bad ? `\nПомилок: ${result.bad}` : "\nУсе гаразд");
process.exit(result.bad ? 1 : 0);
