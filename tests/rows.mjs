/*
 * Рядки списків: номер у картці, перехід до замовлення з «Посилок» і «Завдань», порядок товарів, «⋯», «Склад» із курсором у полі, CSV посеред оновлення,
 * позначка нових замовлень. «Завдання», «Контакти» й «Склад» на телефоні — картками. --shots тека — ще й знімки.
 *   node tests/rows.mjs
 */
import { writeFileSync } from "node:fs";
import { site, page, tools, br, ok, result } from "./crm-page.mjs";

const shots = process.argv.includes("--shots") && process.argv[process.argv.indexOf("--shots") + 1];
try {
	const s = await site("later"), id = s.deal.id, own = s.deal.contact_id, make = async (path, body) => (await s.api("POST", "/api/" + path, body)).body;
	await s.api("PUT", "/api/settings", { delete_buttons: "1", companies: "1" });
	const goods = await make("products", { name: "Фара передня ліва з дуже довгою назвою, оригінал", slug: "AS-0001", price_minor: 1250000, stock: 5, min_stock: 2, track: 1 });
	await make("products", { name: "Дзеркало", slug: "2", price_minor: 9900, stock: 0, min_stock: 1, track: 1 });
	for (const name of ["Перший", "Другий", "Третій"]) await make("deal_items", { deal_id: id, slug: "", name, quantity: 1, unit_price_minor: 100 });
	const firm = await make("companies", { name: "ТОВ «Ромашка»" });
	await s.api("PUT", "/api/contacts/" + own, { email: "duzhe.dovha.adresa.pokuptsia@example.com", company_id: firm.id });
	await make("contacts", { first_name: "Без", last_name: "Телефону" });
	// Годинник браузера в тестах — 23.12.2026
	const task = await make("activities", { subject: "Передзвонити", type: "call", due_date: "2026-12-20", deal_id: id, contact_id: own, notes: "Про фару.\nІ про колір" });
	await make("activities", { subject: "Без замовлення" });
	await make("shipments", { deal_id: id, number: "20450000000001" });
	const p = await page(s), js = await tools(p);
	const size = (width) => p.tab.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: width < 700 });
	await size(1280);

	/* Картка */
	const card = await js(`openDealCard(${id}); const h = one("#formTitle"), out = [h.offsetHeight > 0 && h.innerText, [...document.querySelectorAll("#fields .items-table tbody tr")].map((r) => r.innerText.trim().split(/\\s/)[0]).filter((x) => /[иі]й$/.test(x)).join()]; closeForm();
		out.push([...document.querySelectorAll('[data-open="${id}"] .it')].map((r) => r.innerText.trim().split(/\\s/)[0]).join()); return out`);
	ok("у картці видно номер замовлення", card[0] === `Замовлення №${id} · Фара`, card);
	ok("товари — як їх клали в кошик: і в картці, і в списку", card[1] === "Перший,Другий,Третій" && card[2].endsWith("Перший,Другий,Третій"), card);

	/* Службове — під «⋯», Viber — лише тому, хто вибрав його в кошику */
	const site1 = async (way) => { const d = await make("deals", { title: "З сайту", amount: 5, contact_id: own, notes: "Замовлення з сайту\n" + way + "Примітка: Зв'язок: краще Viber\norderId: abc-77\nДжерело: https://shop.test/cart/" });
		await s.DB.prepare("UPDATE deals SET consent_at = datetime('now'), consent_text = 'Згоден' WHERE id = " + d.id).run(); return d.id; };
	const viber = await site1("Зв'язок: Viber\n"), tg = await site1("Зв'язок: Telegram (@ivan)\n"), noWay = await site1("");
	const service = await js(`await loadAll(); render(); openDealCard(${viber}); const words = ["abc-77", "Джерело", "Згоду на обробку"], seen = () => words.filter((w) => text("#fields").includes(w)).length, d = () => one("#dealService"), out = [seen(), one("#cardNotes").value.includes("Примітка: Зв'язок"), !text("#fields").includes("Персональні дані")];
		d().querySelector("summary").click(); await rest(30); out.push(seen()); repaintCard(${viber}); out.push(d().open); openDealCard(${tg}); out.push(d().open); openDealCard(${id}); out.push(!!d()); closeForm(); return out`);
	ok("orderId, джерело й згода — під «⋯»; нотатки на місці; інша картка — знову згорнута, без службового «⋯» немає", service.join("|") === "0|true|true|3|true|false|false", service);
	const calls = await js(`const out = []; for (const n of [${viber}, ${tg}, ${noWay}, ${id}]) { openDealCard(n); out.push(!!one('#fields a[href^="viber:"]')); } closeForm(); await rest(30); return out`);
	ok("«Подзвонити у Viber» — лише коли в кошику вибрали Viber", calls.join("|") === "true|false|false|false", calls);

	/* До замовлення з інших розділів */
	const from = async (tab) => { await p.go(tab); return js(`const b = one('#view [data-deal="${id}"]'); b?.click(); await rest(30); const r = [b?.innerText, one("#modal").open && currentDealId, state.tab]; closeForm(); await rest(30); return r`); };
	for (const tab of ["shipments", "activities"]) { const r = await from(tab); ok(tab + ": номер замовлення відкриває його картку", r.join("|") === `№${id} · Фара|${id}|${tab}`, r); }

	const old = await js(`openTab("activities"); const was = state.data.deals; state.data.deals = []; render(); const c = one('tr[data-task="${task.id}"] .c-deal_id'), out = [c.innerText, !c.querySelector("button"), c.querySelector("span").title.includes("Старіше")]; state.data.deals = was; render(); return out`);
	ok("старіше за завантажені замовлення — лише номер, із поясненням", old.join("|") === `№${id}|true|true`, old);

	/* Клік повз відкрите меню «⋯» — справжньою мишею: меню закриває браузер */
	const click = async (sel) => {
		const [x, y] = await p.run(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
		for (const type of ["mousePressed", "mouseReleased"]) await p.tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
		await js("await rest(60)");
	};
	const state = () => p.run('[!!document.querySelector(".menu:popover-open"), document.querySelector("#modal").open]');
	for (const [tab, row] of [["deals", `tr[data-open="${id}"]`], ["activities", `tr[data-task="${task.id}"]`]]) {
		const spot = row + (tab === "deals" ? " .c-date" : " .c-type"), seen = [];
		await p.go(tab);
		await click(row + " .dots"); seen.push(await state());
		await click(spot); seen.push(await state());
		await click(spot); seen.push(await state());
		await js("closeForm(); await rest(30)");
		ok(tab + ": клік повз меню «⋯» лише закриває його, наступний — відкриває рядок", JSON.stringify(seen) === "[[true,false],[false,false],[false,true]]", seen);
	}

	/* «Склад»: курсор у полі */
	await p.go("products");
	await js(`one('#p-stock-${goods.id}').focus()`);
	await make("products", { name: "Новинка", slug: "3", price_minor: 100 });
	const fresh = await js(`await pollNewOrders(); return [text("#view").includes("Новинка"), document.activeElement.id]`);
	ok("«Склад»: курсор лишився в полі — зміну все одно видно, і курсор на місці", fresh.join("|") === `true|p-stock-${goods.id}`, fresh);
	await js(`put("#p-stock-${goods.id}", "77")`);
	await make("products", { name: "Ще новіше", slug: "4", price_minor: 100 });
	const typed = await js(`await pollNewOrders(); const out = [text("#view").includes("Ще новіше"), one("#p-stock-${goods.id}").value]; one("#p-stock-${goods.id}").dispatchEvent(new Event("change", { bubbles: true })); await rest(300); one("#p-stock-${goods.id}").blur(); await pollNewOrders(); out.push(text("#view").includes("Ще новіше")); return out`);
	ok("… а набраний і не збережений залишок оновлення не стирає", typed.join("|") === "false|77|true" && (await s.rows("SELECT stock FROM products WHERE id = " + goods.id))[0].stock === 77, typed);
	const none = await js(`put("#q", "немає такого"); await rest(300); const out = [text("#view .empty")]; put("#q", ""); await rest(300); return out`);
	ok("«Склад»: нічого не знайдено — сказано про пошук", none[0] === "Немає товарів за вашим пошуком.", none);
	const redrawn = await js(`lag = 150; put("#p-stock-${goods.id}", "66"); one("#p-stock-${goods.id}").dispatchEvent(new Event("change", { bubbles: true })); await rest(20); put("#q", "фара"); await rest(50); const el = one("#p-stock-${goods.id}"), out = [el.value];
		await rest(400); out.push(el.isConnected && el.value, unsaved(el)); put("#p-stock-${goods.id}", "65"); el.dispatchEvent(new Event("change", { bubbles: true })); await rest(300); lag = 5; out.push(el.value, toasts().some((t) => t.includes("Залишок тим часом"))); put("#q", ""); await rest(50); return out`);
	ok("«Склад»: список перемалював пошук, доки залишок зберігався, — на екрані збережене, і далі він міняється", redrawn.join("|") === "77|66|false|65|false" && (await s.rows("SELECT stock FROM products WHERE id = " + goods.id))[0].stock === 65, redrawn);
	const help = await js(`const d = () => one("#stockHelp"), out = [d().open, text("#stockHelp").includes("Синхронізувати")]; d().open = true; await rest(50); render(); out.push(d().open); d().open = false; await rest(50); return out`);
	ok("«Склад»: пояснення згорнуте, розгорнуте лишається таким після оновлення", help.join("|") === "false|false|true", help);

	/* Клік по рядку — у «Контактах» і «Складі» теж */
	for (const [tab, cell, input] of [["contacts", ".c-full_name", ".c-phone"], ["products", ".c-name", ".c-min"]]) {
		await p.go(tab);
		const r = await js(`const row = () => [...document.querySelectorAll("#view tbody tr")].find((r) => /Коваль|Фара/.test(r.innerText)); ${tab === "products" ? 'row().querySelector("' + input + '").click();' : 'row().querySelector("a.tel").addEventListener("click", (e) => e.preventDefault()); row().querySelector("a.tel").click();'} await rest(30);
			const out = [one("#modal").open]; row().querySelector("${cell}").click(); await rest(30); out.push(one("#modal").open, text("#formTitle"), one("#f_phone")?.inputMode ?? "—"); closeForm(); return out`);
		ok(tab + ": клік по рядку відкриває запис, а по " + (tab === "products" ? "залишку" : "телефону") + " — ні", r[0] === false && r[1] === true && r[2].startsWith("Редагувати: ") && r[3] === (tab === "contacts" ? "tel" : "—"), r);
	}

	/* «Компанія» — лише коли її десь указано; тезки — з телефоном; лічильник «Завдань» */
	const col = async () => { const out = []; for (const tab of ["deals", "contacts"]) { await p.go(tab); out.push(await p.run('[...document.querySelectorAll("#view th")].some((t) => t.textContent === "Компанія")')); } return out.join(); };
	const cols = [await col()];
	await s.api("PUT", "/api/deals/" + id, { company_id: firm.id });
	await js("await pollNewOrders()");
	cols.push(await col());
	await s.api("PUT", "/api/deals/" + id, { company_id: null });
	await js("await pollNewOrders()");
	ok("колонка «Компанія» є лише там, де компанію вказано", cols.join("|") === "false,true|true,true", cols);
	const label = await js(`openForm("deals", null); const t = [...one("#f_contact_id").options].map((o) => o.text); closeForm(); return t`);
	ok("вибір клієнта — з телефоном", label.includes("Оля Коваль · 0501112233") && label.includes("Без Телефону"), label);
	await make("activities", { subject: "Майбутнє", due_date: "2026-12-30" });
	await make("activities", { subject: "Лист", type: "note", due_date: "2026-12-20" });
	const badge = () => js(`await pollNewOrders(); const b = one('[data-tab="activities"] .nav-badge'); return [b?.textContent, b?.title]`);
	const due = [await badge()];
	await s.api("PUT", "/api/activities/" + task.id, { done: 1 });
	due.push(await badge());
	await s.api("PUT", "/api/activities/" + task.id, { done: 0 });
	ok("лічильник «Завдань»: листи із сайту й прострочене, без подвоєння й майбутнього", due[0][0] === "2" && /сайту: 1, .*прострочених: 1/.test(due[0][1]) && due[1][0] === "1", due);

	/* CSV: розділ перемалювали посеред завантаження */
	await p.go("products");
	const csv = await js(`URL.createObjectURL = () => "blob:x"; HTMLAnchorElement.prototype.click = () => {}; const b = () => one('#view [data-csv="resource=products"]'), was = b().textContent; let asked = 0; const now = window.fetch; window.fetch = (u, o) => { if (String(u).includes("/export")) asked++; return now(u, o); };
		lag = 200; b().click(); await rest(20); render(); const out = [b().disabled]; b().click(); await rest(500); lag = 5; window.fetch = now; return [...out, asked, b().disabled, b().textContent === was]`);
	ok("CSV: після перемальовування кнопка й далі зайнята, файл завантажено один раз", csv.join("|") === "true|1|false|true", csv);

	const hung = await js(`const now = window.fetch, real = AbortSignal.timeout; AbortSignal.timeout = () => real.call(AbortSignal, 100); const b = () => one('#view [data-csv="resource=products"]');
		window.fetch = (u, o) => String(u).includes("/export") ? new Promise((_, no) => o.signal.addEventListener("abort", () => no(o.signal.reason))) : now(u, o);
		b().click(); await rest(300); window.fetch = now; AbortSignal.timeout = real; return [b().disabled, toasts().some((t) => t.includes("CSV не завантажено") && t.includes("не відповіла вчасно"))]`);
	ok("CSV: завислий запит обривається, кнопка знову діє", hung.join("|") === "false|true", hung);

	/* Посилка й позначка нових */
	await p.go("shipments");
	const parcel = await js(`one("[data-np-del]").click(); await till(() => one("dialog.ask")); const t = text("dialog.ask p"); one('dialog.ask button[value=""]').click(); return t`);
	ok("«Видалити посилку» каже, яку", parcel === `Видалити посилку: ТТН 20450000000001, замовлення №${id}?`, parcel);
	await p.go("activities");
	const a = (await make("deals", { title: "Нове 1", amount: 5 })).id, b = (await make("deals", { title: "Нове 2", amount: 5 })).id;
	const mark = await js(`await pollNewOrders(); const now = () => document.title.slice(0, 4), out = [now()]; openDealCard(${id}); out.push(now()); openDealCard(${a}); out.push(now()); openDealCard(${b}); out.push(now().startsWith("("), document.body.classList.contains("new-orders")); closeForm(); return out`);
	ok("позначка нових зникає, коли відкрили саме їхні картки", mark.join("|") === "(2) |(2) |(1) |false|false", mark);

	/* Нове замовлення сховав фільтр чи пошук */
	const quiet = (await make("deals", { title: "Сховане", amount: 5, payment_method: "Готівка" })).id;
	const hidden = await js(`openTab("deals"); clearNewOrders(); state.f.deals.pay = "cod"; newDeals.add(${quiet}); await pollNewOrders(); render(); const now = () => document.title.slice(0, 4), line = () => text("#view").includes("Нових замовлень сховано фільтром чи пошуком: 1"), out = [now(), line()];
		one('#nav [data-tab="deals"]').click(); out.push(now(), line()); one("#showNew").click(); out.push(now().startsWith("("), line(), state.f.deals.pay, !!one('tr[data-open="${quiet}"]'));
		newDeals.add(${quiet}); put("#q", "немає такого"); one('#nav [data-tab="deals"]').click(); out.push(line()); one("#showNew").click(); out.push(one("#q").value, line()); return out`);
	ok("нове замовлення сховав фільтр чи пошук: лічильник лишається, видно чому, «Показати» — показує", hidden.join("|") === "(1) |true|(1) |true|false|false|all|true|true||false", hidden);
	const firm2 = await js(`await pollNewOrders(); return 1`) && await s.api("PUT", "/api/deals/" + quiet, { company_id: firm.id });
	const byFirm = await js(`await pollNewOrders(); put("#q", "ромашка"); await rest(50); const out = [!!one('tr[data-open="${quiet}"]')]; put("#q", ""); return out`);
	ok("пошук замовлень — і за компанією з колонки", firm2.status === 200 && byFirm[0] === true, byFirm);
	await s.api("PUT", "/api/deals/" + quiet, { company_id: null });

	/* Список оновився під рукою */
	await p.go("activities");
	await make("activities", { subject: "Із сусідньої вкладки" });
	const held = await js(`const row = () => one('tr[data-task="${task.id}"]'); row().querySelector("details").open = true; await pollNewOrders(); const out = [text("#view").includes("Із сусідньої вкладки"), row().querySelector("details").open]; getSelection().selectAllChildren(row().querySelector("summary")); return out`);
	await make("activities", { subject: "І ще одне" });
	const sel = await js(`await pollNewOrders(); const out = [String(getSelection()).includes("Про фару"), text("#view").includes("І ще одне")]; getSelection().removeAllRanges(); await pollNewOrders(); out.push(text("#view").includes("І ще одне")); return out`);
	ok("список оновився: «показати все» лишається розгорнутим, виділене — виділеним", [...held, ...sel].join("|") === "true|true|true|false|true", [held, sel]);

	/* Телефон */
	await s.rows("UPDATE shipments SET status = 'Прибув у відділення', cod_amount = 900 RETURNING id");
	await js("await load()");
	const want = { shipments: [".c-no", ".c-deal button", ".c-to", ".c-city", ".c-place", ".c-cod", ".c-st", ".c-date", ".dots"],
		deals: [".c-no", ".c-date", ".c-name", ".c-sum", ".c-items", ".col-status select", ".dots"], activities: [".c-pick", ".c-done", ".c-subject", ".c-type", ".c-due_date", ".c-contact_id a", ".c-deal_id button", ".dots"], contacts: [".c-full_name", ".c-phone a", ".c-status", ".c-email", ".c-company_id", ".c-success", ".c-refused", ".dots"],
		products: [".c-name", ".c-slug", ".c-price", ".c-track", ".c-stock input", ".c-min input", ".dots"] };
	for (const width of [320, 375, 641, 820, 1000, 1001, 1100, 1220]) for (const [tab, cells] of Object.entries(want)) {
		await size(width);
		await p.go(tab);
		const r = await js(`await rest(200); const w = one("#view .table-wrap"), rows = [...w.querySelectorAll("tbody tr")], row = rows.find((r) => r.matches('[data-task="${task.id}"], [data-prod-row="${goods.id}"]') || r.innerText.includes("Коваль"));
			const at = ${JSON.stringify(cells)}.map((q) => [q, row.querySelector(q).getBoundingClientRect()]), gone = at.filter(([, b]) => !(b.width > 0 && b.height > 0 && b.left >= 0 && b.right <= innerWidth)).map(([q]) => q);
			const over = at.flatMap(([q, x], i) => at.slice(i + 1).filter(([, y]) => x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1).map(([k]) => q + " × " + k));
			return { wide: w.scrollWidth - w.clientWidth, page: document.documentElement.scrollWidth, cards: getComputedStyle(row).display === "grid", head: one("#view .head-copy")?.offsetHeight || 0, gone, over, rows: rows.length, high: Math.round(row.offsetHeight) }`);
		ok(tab + ", " + width + " px: усе видно без прокрутки вбік, ніщо ні на що не налазить", r.wide <= 0 && r.page <= width && r.cards === width <= 1000 && !!r.head !== r.cards && !r.gone.length && !r.over.length, r);
		if (shots) writeFileSync(`${shots}/${tab}-${width}.png`, Buffer.from((await p.tab.send("Page.captureScreenshot", { format: "png" })).data, "base64"));
	}
	await js(`put("#p-stock-${goods.id}", "12"); one("#p-stock-${goods.id}").dispatchEvent(new Event("change", { bubbles: true })); one("#p-track-${goods.id}").closest("label").querySelector("span").click(); await rest(400)`);
	const db = (await s.rows("SELECT stock, track FROM products WHERE id = " + goods.id))[0];
	ok("«Склад» на телефоні: залишок і «Облік» зберігаються, натиснути можна й на підпис", db.stock === 12 && db.track === 0, db);
	await p.go("activities");
	const tap = await js(`one('tr[data-task="${task.id}"] .tick span').click(); await rest(200); const out = [one("#modal").open]; one('tr[data-task="${task.id}"] .c-subject').click(); await rest(30); out.push(text("#formTitle")); closeForm(); return out`);
	ok("«Завдання» на телефоні: «Готово» форми не відкриває, а натиснути на тему — відкриває", tap.join("|") === "false|Редагувати: Завдання" && (await s.rows("SELECT done FROM activities WHERE id = " + task.id))[0].done === 1, tap);
	if (shots) { await js(`openDealCard(${viber}); await rest(200)`); writeFileSync(`${shots}/card.png`, Buffer.from((await p.tab.send("Page.captureScreenshot", { format: "png" })).data, "base64")); await js("closeForm()"); }
	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} catch (e) { ok("тест дійшов до кінця", false, String(e.message).slice(0, 400)); } finally { await br.close(); }
process.exit(result.bad ? 1 : 0);
