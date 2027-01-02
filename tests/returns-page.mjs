/*
 * Повернення й обмін у картці замовлення: сума зі знижкою, гроші клієнту, обмін, збій мережі, подвійний клік, прибрати помилкове, «Звіти», телефон.
 *
 *   node tests/returns-page.mjs        SHOTS=тека — зі знімками екрана
 */
import { writeFileSync } from "node:fs";
import { site, page, br, ok, result, tools } from "./crm-page.mjs";

try {
	const s = await site("later"), one = async (...a) => (await s.api(...a)).body;
	const lamp = await one("POST", "/api/products", { name: "Фара ліва", price_minor: 50000, stock: 10 }), mirror = await one("POST", "/api/products", { name: "Дзеркало", price_minor: 20000, stock: 5 });
	const id = (await one("POST", "/api/deals", { title: "Замовлення", amount: 900, stage: "contacted", payment_method: "Картка", items: [{ slug: lamp.slug, quantity: 2 }] })).id; // знижка 100
	await one("POST", "/api/deal_payments", { deal_id: id, amount_minor: 90000 });
	const p = await page(s), js = await tools(p), flat = (x) => JSON.parse(JSON.stringify(x).replace(/\u00a0/g, " "));
	const shot = async (name) => { if (process.env.SHOTS) { const { data } = await p.tab.send("Page.captureScreenshot", { format: "png" }); writeFileSync(process.env.SHOTS + "/" + name + ".png", Buffer.from(data, "base64")); } };
	const same = (name, got, want) => ok(name, JSON.stringify(flat(got)) === JSON.stringify(want), got);
	const open = `openDealCard(${id}); await rest(50); one("#returnBtn").click(); await till(() => one("#retWhy"));`;

	same("у «Новому» повернення не пропонується", await js(`openDealCard(${s.deal.id}); const r = !!one("#returnBtn"); one("#cancelBtn").click(); return r;`), false);
	same("сума — зі знижкою, яку клієнт мав; видно, скільки йому віддати", await js(`${open} put("[data-ret]", "1"); await rest(30); return [one("#retSum").value, text("#retHint"), one("#retMoneyBox").hidden, text("#retMoneyBox span")];`),
		["450", "Сума замовлення: 900 ₴ → 450 ₴.", false, "Клієнту вже повернено 450 ₴ — записати в «Оплати»"]);
	await shot("return");
	same("без причини не зберігає, зайву кількість не приймає", await js(`one("#saveBtn").click(); await till(() => text("#formErr")); const a = text("#formErr"); put("[data-ret]", "3"); put("#retWhy", "Не підійшов"); one("#form").noValidate = true; one("#saveBtn").click(); await rest(60); return [a, text("#formErr")];`),
		["Вкажіть причину повернення", "Повернути можна від 1 штуки й не більше, ніж є в замовленні"]);
	same("збій мережі: вікно й набране на місці", await js('put("[data-ret]", "1"); lose = "/return"; one("#saveBtn").click(); await till(() => /обрив|звʼяз|зв.яз|мереж/i.test(text("#formErr"))); return [one("#retWhy").value, one("[data-ret]").value, one("#saveBtn").disabled];'), ["Не підійшов", "1", false]);
	same("подвійний клік «Зберегти» — одне повернення, картка вже з ним", await js(`one("#saveBtn").click(); one("#saveBtn").click(); await till(() => one("#returnsBox")); await rest(100);
		return [state.data.deal_returns.length, one("#cardSum").value, one("[data-item]").value, /Фара ліва × 1/.test(text("#returnsBox")), /Не підійшов · на склад/.test(text("#returnsBox")), text("#payBox .pay-line .pay-st"), state.data.products.find((x) => x.id === ${lamp.id}).stock];`), [1, "450", "1", true, true, "Оплачено", 9]);
	await js('one("#returnsBox").scrollIntoView({ block: "center" }); return 1;');
	await shot("return-card");
	same("обмін: «Додати» не натиснули — товар однаково додано, клієнт доплачує", await js(`one("#returnBtn").click(); await till(() => one("#retWhy")); const pre = one("[data-ret]").value; put("#retWhy", "Не той товар"); pick(one("#retWhere"), "0"); put("#itemProduct", "Дзеркало"); put("#itemQty", "3"); one("#saveBtn").click(); await till(() => !one("#retWhy")); await rest(100);
		return [pre, state.data.deal_items.filter((i) => i.deal_id === ${id}).map((i) => i.name + " " + i.quantity), one("#cardSum").value, text("#payBox .pay-line .pay-st"), ["${lamp.id}", "${mirror.id}"].map((x) => state.data.products.find((g) => g.id === Number(x)).stock)];`),
		["1", ["Дзеркало 3"], "600", "Оплачено 450 ₴, залишок 150 ₴", [9, 2]]);
	same("гроші ще не віддали — «Повернути клієнту», і фільтр це замовлення знаходить", await js(`one("#payAll").click(); await till(() => /^Оплачено$/.test(text("#payBox .pay-line .pay-st"))); one("#returnBtn").click(); await till(() => one("#retWhy")); put("[data-ret]", "1"); put("#retWhy", "Передумали"); one("#retMoney").checked = false; one("#saveBtn").click();
		await till(() => /Повернути/.test(text("#payBox .pay-line .pay-st"))); const st = text("#payBox .pay-line .pay-st"); one("#cancelBtn").click(); pick(one('[data-filter="deals.paid"]'), "back"); await rest(50); const n = document.querySelectorAll("#view tbody tr").length; pick(one('[data-filter="deals.paid"]'), "all"); return [st, n];`), ["Повернути клієнту 200 ₴", 1]);
	same("питання каже, чи зміниться склад: «Облік» вимкнено — ні", await js(`openDealCard(${id}); await rest(50); const p = state.data.products.find((x) => x.id === ${mirror.id}), r = []; for (const on of [1, 0]) { p.track = on; [...document.querySelectorAll("[data-return-del]")].at(-1).click(); await till(() => one("dialog.ask")); r.push(/а зі складу спишеться 1 шт/.test(text("dialog.ask p"))); one('dialog.ask button[value=""]').click(); await till(() => !one("dialog.ask")); } p.track = 1; return r;`), [true, false]);
	same("помилкове повернення прибирається", await js(`openDealCard(${id}); await rest(50); const b = [...document.querySelectorAll("[data-return-del]")].at(-1); b.click(); await till(() => one("dialog.ask")); one("dialog.ask .primary").click(); await till(() => state.data.deal_returns.length === 2); await rest(100);
		return [one("#cardSum").value, one("[data-item]").value, text("#payBox .pay-line .pay-st")];`), ["600", "3", "Оплачено"]);
	same("вписане й не збережене — перепитує", await js('one("#returnBtn").click(); await till(() => one("#retWhy")); put("#retWhy", "Брак"); one("#retWhy").focus(); one("#modal").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true })); await till(() => one("dialog.ask")); const q = !!one("dialog.ask"); one("dialog.ask .primary").click(); await till(() => one("#returnBtn")); return q;'), true);
	await js('one("#cancelBtn").click(); return 1;');

	await p.go("reports");
	await p.until('document.querySelector("#spAdd")');
	same("«Звіти» мають причини повернень", await js('state.report.from = "2020-01-01"; state.report.to = "2030-01-01"; await loadReport(); return state.report.data.returns.map((r) => [r.reason, r.qty, r.sum_minor]);'), [["Не підійшов", 1, 45000], ["Не той товар", 1, 45000]]);

	await p.tab.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
	for (const [name, code] of [["картка", `openTab("deals"); openDealCard(${id});`], ["вікно повернення", 'one("#returnBtn").click(); await till(() => one("#retWhy"));']]) {
		const wide = await js(`${code} await rest(100); const box = one("#modal .sheet"); return [box.scrollWidth - box.clientWidth, document.documentElement.scrollWidth - innerWidth];`);
		ok("телефон, " + name + ": без прокрутки вбік", wide.every((n) => n <= 0), wide);
		await shot("phone-" + name);
	}
	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} finally { await br.close(); }
console.log(result.bad ? `\nПомилок: ${result.bad}` : "\nУсе гаразд");
process.exit(result.bad ? 1 : 0);
