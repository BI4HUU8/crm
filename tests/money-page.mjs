/*
 * Гроші й склад в інтерфейсі CRM: оплати в картці та списку, фільтр боржників, прихід і журнал складу, собівартість, прибуток і витрати у «Звітах»,
 * згорнуті розділи «Налаштувань», телефон без прокрутки вбік.
 *
 *   node tests/money-page.mjs        SHOTS=тека — зі знімками екрана
 */
import { writeFileSync } from "node:fs";
import { site, page, br, ok, result, tools } from "./crm-page.mjs";

try {
	const s = await site("later"), id = s.deal.id, one = async (...a) => (await s.api(...a)).body;
	const goods = await one("POST", "/api/products", { name: "Фара ліва", price_minor: 90000, stock: 3 });
	// Годинник браузера в тестах — 23.12.2026. «Борг» — виконане замовлення, уже за обліку оплат; «Давнє» — ще до нього, тож не борг
	await one("POST", "/api/deals", { title: "Борг", amount: 500, stage: "won" });
	await one("POST", "/api/deals", { title: "Давнє", amount: 300, stage: "won" });
	await s.DB.prepare("UPDATE deals SET created_at = CASE title WHEN 'Давнє' THEN '2026-11-01 10:00:00' ELSE '2026-12-20 10:00:00' END").run();
	await s.DB.prepare("UPDATE settings SET value = '2026-12-01 00:00:00' WHERE key = 'payments_since'").run();
	const p = await page(s, true), js = await tools(p);
	const shot = async (name) => { if (process.env.SHOTS) { const { data } = await p.tab.send("Page.captureScreenshot", { format: "png" }); writeFileSync(process.env.SHOTS + "/" + name + ".png", Buffer.from(data, "base64")); } };
	const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);

	/* ---------- Оплати ---------- */
	same("список: не оплачено", await js('return text("#view .pay-st");'), "Не оплачено");
	same("картка: передоплата частиною", await js(`openDealCard(${id}); put("#paySum", "200"); put("#payHow", "Картка"); one("#payAdd").click(); await till(() => one("[data-pay-del]"));
		return [text("#payBox .pay-line .pay-st"), text("#payAll"), one("#paySum").value, state.data.deal_payments.length];`).then((r) => r.map((x) => typeof x === "string" ? x.replace(/\s/g, " ") : x)), ["Оплачено 200 ₴, залишок 700 ₴", "Оплачено решту 700 ₴", "", 1]);
	await js(`one("#payBox").scrollIntoView(); return 1;`); await shot("card");
	same("порожня сума не записується, про неї сказано в картці", await js('one("#payAdd").click(); await rest(50); return [text("#payErr"), state.data.deal_payments.length];'), ["Вкажіть суму оплати", 1]);
	same("збій мережі: оплата не зникає з поля", await js('put("#paySum", "50"); lose = "POST /api/deal_payments"; one("#payAdd").click(); await till(() => text("#payErr")); return [!!text("#payErr"), one("#paySum").value, one("#payAdd").disabled];'), [true, "50", false]);
	same("вписана оплата чекає, доки відкрито іншу форму", await js('one("#createTaskBtn").click(); one("#cancelBtn").click(); await rest(50); const v = one("#paySum").value; put("#paySum", ""); return v;'), "50");
	same("подвійний клік «Оплачено решту» — одна оплата", await js('one("#payAll").click(); one("#payAll")?.click(); await till(() => /^Оплачено$/.test(text("#payBox .pay-line .pay-st"))); await rest(150); return [text("#payBox .pay-line .pay-st"), state.data.deal_payments.map((x) => x.amount_minor).sort(), !!one("#payAll")];'), ["Оплачено", [20000, 70000], false]);
	same("зайве прибирається", await js('one("[data-pay-del]").click(); await till(() => one("dialog.ask")); one("dialog.ask .primary").click(); await till(() => state.data.deal_payments.length === 1); return state.data.deal_payments.length;'), 1);
	same("відмова з грошима клієнта — «Повернути»", await js(`pick(one("#cardStage"), "lost"); await till(() => one("dialog.ask")); one("dialog.ask [data-yes]").click(); await till(() => /Повернути/.test(text("#payBox"))); one("#payAll").click(); await till(() => !/Повернути/.test(text("#payBox"))); return state.data.deal_payments.reduce((n, x) => n + x.amount_minor, 0);`), 0);
	const cod = await one("POST", "/api/deals", { title: "Післяплата", amount: 300, payment_method: "Накладений платіж" });
	await one("POST", "/api/deal_payments", { deal_id: cod.id, amount_minor: 10000, method: "Картка" });
	await one("PUT", "/api/deals/" + cod.id, { stage: "lost" });
	same("передоплату за накладеним платежем повертають не «накладеним платежем»", await js(`one("#cancelBtn").click(); await sync(); openDealCard(${cod.id}); one("#payAll").click(); await till(() => !/Повернути/.test(text("#payBox"))); return state.data.deal_payments.filter((x) => x.deal_id === ${cod.id}).map((x) => [x.amount_minor, x.method]);`), [[-10000, null], [10000, "Картка"]]);
	await js('one("#cancelBtn").click(); return 1;');
	same("фільтр «Не оплачено» — з сумою боргу", await js('pick(one(\'[data-filter="deals.paid"]\'), "debt"); await rest(50); return [document.querySelectorAll("#view tbody tr").length, /500/.test(text("#view .np-hint"))];'), [1, true]);
	await js('pick(one(\'[data-filter="deals.paid"]\'), "all"); return 1;');

	/* ---------- Склад ---------- */
	await p.go("products");
	same("прихід: залишок, собівартість і історія", await js(`openMoves(${goods.id}); await till(() => one("#movesBox table")); const first = text("#movesBox"); put("#mvQty", "7"); put("#mvCost", "600"); put("#mvNote", "Накладна 5"); one("#saveBtn").click();
		await till(() => !one("#modal").open); await rest(100); const row = text('[data-prod-row="${goods.id}"] .c-name').replace(/\\s+/g, " "); openMoves(${goods.id}); await till(() => one("#movesBox table"));
		return [/Початковий залишок/.test(first), one('#p-stock-${goods.id}').value, row, /Прихід по 600/.test(text("#movesBox").replace(/\\s+/g, " ")), /Накладна 5/.test(text("#movesBox"))];`), [true, "10", "Фара ліва собівартість 600 ₴", true, true]);
	await shot("moves");
	same("списати більше, ніж є, не можна", await js('pick(one("#mvKind"), "defect"); put("#mvQty", "99"); one("#saveBtn").click(); await till(() => text("#formErr")); const t = text("#formErr"); put("#mvQty", ""); one("#cancelBtn").click(); return t;'), "На складі лише 10 шт.");
	same("журнал усього складу — без «Зберегти»", await js('openMoves(); await till(() => one("#movesBox table")); const r = [/Фара ліва/.test(text("#movesBox")), one("#saveBtn").style.display]; one("#cancelBtn").click(); return r;'), [true, "none"]);
	same("собівартість правиться у формі товару, порожня — невідома", await js(`editRecord("products", ${goods.id}); const was = one("#f_cost").value; put("#f_cost", ""); one("#saveBtn").click(); await till(() => !one("#modal").open); await rest(100); return [was, state.data.products[0].cost_minor];`), ["600", null]);

	/* ---------- Звіти ---------- */
	await p.go("reports");
	await p.until('document.querySelector("#spAdd")');
	same("витрата зменшує прибуток", await js(`put("#spWhat", "Реклама"); put("#spSum", "120"); one("#spAdd").click(); await till(() => one("[data-spend-del]")); return [text(".profit tr:last-child").replace(/\\s+/g, " ").trim(), state.report.data.expenses.count];`), ["Прибуток 380 ₴", 1]);
	same("наступного дня нова витрата — з новою датою, хоч вкладку не закривали", await js(`const today = one("#spDay").value, now = Date.now; Date.now = () => now() + 864e5; openTab("deals"); openTab("reports"); await till(() => one("#spDay"));
		const next = one("#spDay").value; Date.now = now; return [today === ymd(now()), next === addDays(today, 1)];`), [true, true]);
	same("… а минулий день лишається для кількох витрат поспіль", await js(`openTab("reports"); await till(() => one("#spDay")); const past = addDays(ymd(Date.now()), -3); put("#spDay", past); put("#spWhat", "Оренда"); put("#spSum", "1"); one("#spAdd").click();
		await till(() => state.report.data?.expenses.count === 2); await rest(50); const r = one("#spDay").value === past; const mine = state.report.data.expenses.rows.find((x) => x.category === "Оренда"); await api("/expenses/" + mine.id, { method: "DELETE" }); openTab("deals"); openTab("reports"); await till(() => one("#spAdd")); return r;`), true);
	await js('one(".profit").scrollIntoView(); return 1;');
	await shot("reports");

	/* ---------- Налаштування ---------- */
	await p.go("settings");
	same("усі розділи згорнуто, відкрите лишається відкритим", await js(`const all = [...document.querySelectorAll("#view > .fold, #view > div > .fold")], loose = [...document.querySelectorAll("#view .panel")].filter((x) => !x.matches(".fold")).length, closed = all.every((d) => !d.open);
		one('[data-fold="general"] > summary').click(); await rest(50); openTab("deals"); openTab("settings"); await rest(50); return [all.length, loose, closed, one('[data-fold="general"]').open, one('[data-fold="tg"]').open];`), [7, 0, true, true, false]);
	same("журнал дій вантажиться, коли його розгорнули", await js(`one('[data-fold="audit"] > summary').click(); await till(() => one("#auditBox table")); return [!!one("#auditBox table"), /витрата/.test(text("#auditBox")), /amount_minor|paid_at|cost_minor|deal_payments/.test(text("#auditBox"))];`), [true, true, false]);
	same("готові тексти — у своїй частині «Месенджерів»", await js(`one('[data-fold="msg"] > summary').click(); one('[data-fold="msg_texts"] > summary').click(); await rest(50); return [one("#tplText").checkVisibility(), one("#igToken").checkVisibility()];`), [true, false]);
	await js("window.scrollTo(0, 0); return 1;");
	await shot("settings");

	/* ---------- Телефон ---------- */
	await p.tab.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
	for (const [name, code] of [["картка", `openTab("deals"); openDealCard(${id});`], ["рух товару", `one("#cancelBtn").click(); openTab("products"); openMoves(${goods.id}); await till(() => one("#movesBox table"));`], ["звіти", 'one("#cancelBtn").click(); openTab("reports"); await till(() => one("#spAdd"));'], ["налаштування", 'openTab("settings");']]) {
		const wide = await js(`${code} await rest(100); const box = document.querySelector("dialog[open] .sheet") || document.documentElement; return [box.scrollWidth - box.clientWidth, document.documentElement.scrollWidth - innerWidth];`);
		ok("телефон, " + name + ": без прокрутки вбік", wide.every((n) => n <= 0), wide);
		await shot("phone-" + name);
	}
	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} finally { await br.close(); }
console.log(result.bad ? `\nПомилок: ${result.bad}` : "\nУсе гаразд");
process.exit(result.bad ? 1 : 0);
