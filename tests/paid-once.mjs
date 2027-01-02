/*
 * Оплата й повернення, доки навколо щось міняється: оплату вже записали деінде, картку залишили посеред запису, суму змінили поверх вікна повернення,
 * нове замовлення складають, доки повернення зберігається; журнал складу без повторів; «Сповіщення в Telegram» кажуть нинішній стан.
 *
 *   node tests/paid-once.mjs
 */
import { site, page, br, ok, result, tools } from "./crm-page.mjs";

try {
	const s = await site("later"), one = async (...a) => (await s.api(...a)).body, clean = (x) => JSON.parse(JSON.stringify(x).replace(/\u00a0/g, " "));
	const same = (name, got, want) => ok(name, JSON.stringify(clean(got)) === JSON.stringify(want), got);
	const lamp = await one("POST", "/api/products", { name: "Фара", price_minor: 50000, stock: 500 });
	const order = async () => (await one("POST", "/api/deals", { title: "Замовлення", amount: 900, stage: "contacted", payment_method: "Картка", items: [{ slug: lamp.slug, quantity: 2 }] })).id; // знижка 100
	const pay = (id, sum) => one("POST", "/api/deal_payments", { deal_id: id, amount_minor: sum * 100 });
	const paid = async (id) => (await s.rows("SELECT amount_minor FROM deal_payments WHERE deal_id = " + id + " ORDER BY id")).map((x) => x.amount_minor / 100);
	const [A, B, C, D, E, F, G, H] = [await order(), await order(), await order(), await order(), await order(), await order(), await order(), await order()];
	for (let i = 0; i < 60; i++) await one("POST", `/api/products/${lamp.id}/move`, { kind: "in", qty: 1 });
	const p = await page(s), js = await tools(p);
	const close = 'lag = 5; for (let i = 0; i < 6 && one("dialog[open]"); i++) { (one("dialog.ask .primary") || one("#cancelBtn")).click(); await rest(60); }';
	const card = (id) => `${close} openDealCard(${id}); await rest(50);`, state = 'text("#payBox .pay-line .pay-st")';
	const answer = (yes) => `await till(() => one("dialog.ask")); const q = text("dialog.ask"); ${yes ? 'one("dialog.ask .primary").click();' : 'one("dialog.ask").querySelector("button:not(.primary)").click();'} await rest(300);`;

	/* ---------- Оплати ---------- */
	await js(card(A) + " return 1;");
	await pay(A, 900);
	const asked = await js(`one("#payAll").click(); ${answer(false)} return [/№${A} тим часом змінили: зараз записано 900/.test(q.replace(/\\s/g, " ")), ${state}, !!one("#payAll")];`);
	same("оплату вже записали деінде — перепитує, а картка показує нинішнє", [asked, await paid(A)], [[true, "Оплачено", false], [900]]);
	await js(card(B) + " return 1;");
	await pay(B, 200);
	await js(`put("#paySum", "300"); one("#payAdd").click(); ${answer(true)} return 1;`);
	same("…а як справді ще одна — записує", [await js(`return [${state}, one("#paySum").value];`), await paid(B)], [["Оплачено 500 ₴, залишок 400 ₴", ""], [200, 300]]);

	const left = await js(`${card(C)} lag = 250; put("#paySum", "200"); one("#payAdd").click(); await rest(20); one("#createTaskBtn").click(); await rest(900); lag = 5; one("#cancelBtn").click(); await rest(80); return [one("#paySum").value, ${state}, unsavedWork()];`);
	same("доки записувалась, відкрили завдання: удруге її не пропонує", left, ["", "Оплачено 200 ₴, залишок 700 ₴", false]);
	same("повернулись у картку, доки перша ще записується: друга не піде", [await js(`put("#paySum", "100"); lag = 300; one("#payAdd").click(); await rest(20); one("#createTaskBtn").click(); await rest(20); one("#cancelBtn").click(); await rest(20);
		const v = one("#paySum").value; one("#payAdd").click(); const say = text("#payErr"); await rest(1300); lag = 5; return [v, /ще записується/.test(say), one("#paySum").value, text("#payErr")];`), await paid(C)], [["100", true, "", ""], [200, 100]]);
	same("збій, доки відкрито завдання: оплата лишається в полі", [await js(`put("#paySum", "70"); lag = 150; lose = "POST /api/deal_payments"; one("#payAdd").click(); await rest(20); one("#createTaskBtn").click(); await rest(500); lag = 5; one("#cancelBtn").click(); await rest(80); const v = one("#paySum").value; put("#paySum", ""); return v;`), await paid(C)], ["70", [200, 100]]);
	same("вписане тим часом в іншому замовленні лишається", await js(`${card(D)} lag = 250; put("#paySum", "100"); one("#payAdd").click(); await rest(20); one("#cancelBtn").click(); await rest(30); openDealCard(${E}); await rest(20); put("#paySum", "555"); put("#payHow", "Готівка"); await rest(900); lag = 5;
		const r = [text("#formTitle").includes("№${E}"), one("#paySum").value, one("#payHow").value]; put("#paySum", ""); put("#payHow", "Картка"); return r;`), [true, "555", "Готівка"]);
	same("і наступна оплата в тій самій картці — теж", await js(`${card(D)} lag = 250; put("#paySum", "100"); one("#payAdd").click(); await rest(20); put("#paySum", "333"); await rest(900); lag = 5; const v = one("#paySum").value; put("#paySum", ""); return [v, ${state}];`), ["333", "Оплачено 200 ₴, залишок 700 ₴"]);

	const first = await pay(F, 900), back = await pay(F, -900);
	same("оплату, яку повернули клієнту, окремо не прибрати", await js(`${close} await sync(); ${card(F)} one('[data-pay-del="${first.id}"]').click(); ${answer(true)} return [/приберіть повернення/.test(text("#payErr")), ${state}, text("#payAll")];`), [true, "Не оплачено", "Оплачено 900 ₴"]);
	same("спершу повернення, тоді оплату — можна", [await js(`for (const id of [${back.id}, ${first.id}]) { one('[data-pay-del="' + id + '"]').click(); ${answer(true).replace("const q", "var q")} } return text("#payErr");`), await paid(F)], ["", []]);
	await js('lose = "POST /api/deal_payments"; one("#payAll").click(); await till(() => text("#payErr")); return 1;');
	await one("PUT", "/api/deals/" + F, { notes: "чуже" });
	same("помилка під оплатами лишається після чужої зміни", await js('await pollNewOrders(); await rest(100); return [!!text("#payErr"), one("#cardNotes").value];'), [true, "чуже"]);

	/* ---------- Повернення ---------- */
	await js(`${card(G)} one("#returnBtn").click(); await till(() => one("#retWhy")); put("[data-ret]", "1"); put("#retWhy", "Передумали"); return 1;`);
	await one("PUT", "/api/deals/" + G, { amount: 500 });
	same("суму змінили, доки вікно повернення відкрите: рахує від нинішньої, набране на місці", await js('one("#saveBtn").click(); await till(() => text("#formErr")); return [/зараз 500/.test(text("#formErr")), one("#retSum").value, one("#retWhy").value, /500 ₴ → 250 ₴/.test(text("#retHint").replace(/\\s/g, " "))];'), [true, "250", "Передумали", true]);
	same("…і зберігає з другого разу", await js(`one("#saveBtn").click(); await till(() => one("#returnsBox")); return one("#cardSum").value;`), "250");
	await js(`${card(H)} one("#returnBtn").click(); await till(() => one("#retWhy")); put("[data-ret]", "1"); put("#retWhy", "Передумали"); return 1;`);
	await one("POST", "/api/deal_items", { deal_id: H, slug: lamp.slug, quantity: 1 });
	same("змінили й товари — відкрити вікно ще раз", await js(`for (let i = 0; i < 2; i++) { one("#saveBtn").click(); await rest(250); } return [/Товари замовлення тим часом змінили/.test(text("#formErr")), state.data.deal_returns.filter((r) => r.deal_id === ${H}).length];`), [true, 0]);

	const shown = await js(`${card(E)} one("#returnBtn").click(); await till(() => one("#retWhy")); put("[data-ret]", "1"); put("#retWhy", "Брак"); lag = 300; one("#saveBtn").click(); await rest(20); one("#cancelBtn").click(); await rest(20); one("#cancelBtn").click(); await rest(20);
		one("#newBtn").click(); await rest(20); put("#f_title", "Нове з товаром"); put("#itemProduct", "Фара"); put("#itemQty", "3"); one("#itemAdd").click(); await rest(1100); lag = 5; const has = /3 × 500/.test(text("#draftItems").replace(/\\s/g, " ")); one("#saveBtn").click(); await till(() => one("#payBox")); return has;`);
	same("нове замовлення, яке складали, доки зберігалось повернення, має свої товари", [shown, (await s.rows("SELECT d.title, d.amount, (SELECT SUM(quantity) FROM deal_items WHERE deal_id = d.id) AS n FROM deals d ORDER BY id DESC LIMIT 1"))[0], (await s.rows("SELECT COUNT(*) AS n FROM deal_returns WHERE deal_id = " + E))[0].n],
		[true, { title: "Нове з товаром", amount: 1500, n: 3 }, 1]);

	/* ---------- Журнал складу ---------- */
	same("«Показати ще» двічі — без повторів", await js(`${close} openTab("products"); lag = 150; openMoves(${lamp.id}); await till(() => one("#movesMore")); const n = moves.rows.length, b = one("#movesMore"); b.click(); const off = b.disabled; loadMoves(); await rest(700); lag = 5; return [n, off, moves.rows.length > 50, moves.rows.length === new Set(moves.rows.map((m) => m.id)).size];`), [50, true, true, true]);
	same("збій «Показати ще» — кнопка знову діє", await js(`${close} openMoves(${lamp.id}); await till(() => one("#movesMore")); lose = "/products/moves"; one("#movesMore").click(); await rest(200); const on = !one("#movesMore").disabled; one("#movesMore").click(); await rest(200); return [on, moves.rows.length > 50];`), [true, true]);
	same("журнал іншого товару відкривається, доки перший ще вантажиться", await js(`${close} lag = 200; openMoves(${lamp.id}); await rest(20); openMoves(); await rest(600); lag = 5; return [moves.product, moves.rows.length];`), [null, 50]);
	same("посилання на замовлення не стирає вписаного приходу без питання", await js(`${close} openMoves(${lamp.id}); await till(() => one("#movesMore")); one("#movesMore").click(); await till(() => one("[data-move-deal]")); put("#mvQty", "7"); one("[data-move-deal]").click(); ${answer(false)}
		const stay = one("#mvQty")?.value; put("#mvQty", ""); one("[data-move-deal]").click(); await rest(80); return [/зникне/.test(q), stay, !!one("#payBox")];`), [true, "7", true]);
	const before = (await s.rows("SELECT stock FROM products"))[0].stock;
	await js(`${close} openMoves(${lamp.id}); await rest(80); return 1;`);
	await one("POST", `/api/products/${lamp.id}/move`, { kind: "out", qty: 3 });
	same("прихід рівно стількох, скільки тим часом продали, — не «збігається»", await js('put("#mvQty", "3"); one("#saveBtn").click(); await till(() => !one("#modal").open); await rest(50); return toasts().at(-1);'), `Залишок тепер ${before} шт.`);
	same("інвентаризація без різниці — «збігається»", await js(`openMoves(${lamp.id}); await rest(80); pick(one("#mvKind"), "count"); put("#mvQty", "${before}"); one("#saveBtn").click(); await till(() => !one("#modal").open); await rest(50); return toasts().at(-1);`), `Залишок збігається: ${before} шт.`);

	/* ---------- Telegram ---------- */
	await s.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('tg_token', '123456789:TEST')").run();
	await js("await load(); return 1;");
	await p.go("settings");
	const head = '[text("#tgState"), text("#tgMsg")]';
	same("ввімкнули сповіщення — заголовок це каже", await js(`const was = ${head}; put("#tgChatInput", "12345"); one("#tgChatSave").click(); await rest(400); return [was, text("#tgState")];`), [["Вимкнено", "Сповіщення вимкнено."], "Увімкнено"]);
	await one("PUT", "/api/settings", { tg_chat_id: "" });
	same("вимкнули в іншій вкладці — теж", await js(`await pollNewOrders(); await rest(200); return text("#tgState");`), "Вимкнено");
	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} finally { await br.close(); }
console.log(result.bad ? `\nПомилок: ${result.bad}` : "\nУсе гаразд");
process.exit(result.bad ? 1 : 0);
