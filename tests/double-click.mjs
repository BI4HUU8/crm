/*
 * Подвійний клік: вікно, яке він відкрив чи закрив, «→» у картці; «№» із виділеним текстом; пошук імені разом із номером
 * й текст пошуку після «Назад»; довге посилання в завданні на телефоні; Esc, доки форма зберігається.
 *   node tests/double-click.mjs
 */
process.env.CHROME_FLAGS = "--disable-features=BackForwardCache"; // «Назад» завантажує сторінку наново, а не дістає її з памʼяті
const { site, page, tools, br, net, ok, result } = await import("./crm-page.mjs");

net.other = () => null;

try {
	const s = await site("later"), make = async (path, body) => (await s.api("POST", "/api/" + path, body)).body;
	const a = s.deal.id, client = s.deal.contact_id;
	await make("products", { name: "Лампа", slug: "L1", price_minor: 10000, stock: 50, track: 1 });
	for (let i = 2; i <= 40; i++) await make("deals", { title: "Товар " + i, amount: i, ...(i === 2 ? { items: [{ product_id: 1, slug: "L1", name: "Лампа", quantity: 2, unit_price_minor: 10000 }] } : {}) });
	const p = await page(s), js = await tools(p);
	const size = (width, height, mobile = false) => p.tab.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
	const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);
	const rest = (ms) => new Promise((r) => setTimeout(r, ms));
	const click = async (x, y, n) => { for (const type of ["mousePressed", "mouseReleased"]) await p.tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: n }); };
	const at = (q) => js(`const el = one(${JSON.stringify(q)}); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]`);
	const once = async (q) => click(...await at(q), 1);
	const twice = async (q, gap = 120) => { const xy = await at(q); await click(...xy, 1); await rest(gap); await click(...xy, 2); await rest(250); };
	const press = async (key, code, text) => { for (const type of ["keyDown", "keyUp"]) await p.tab.send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: code, ...(text && type === "keyDown" ? { text } : {}) }); };
	const shown = `[one("#modal").open, currentDealId]`, shut = `document.querySelectorAll("dialog[open]").forEach((d) => d.close()); await rest(60);`;
	await size(1400, 800);

	/* Другий клік влучає в те, що опинилося під курсором */
	const last = await js(`return Number(one("tr[data-open]").dataset.open)`);
	await twice(`tr[data-open="${last}"] td.c-name`);
	same("подвійний клік по рядку — картка відкрита", await js(`return ${shown}`), [true, last]);
	await js(`${shut} return 1`);
	await twice(`[data-no="${last}"]`);
	same("… і по «№»", await js(`return ${shown}`), [true, last]);
	await js(`${shut} return 1`);
	await twice("#newBtn");
	same("… і по «+ Новий» — форма відкрита", await js(`return [one("#modal").open, editing.resource]`), [true, "deals"]);
	await click(8, 400, 1);
	await rest(150);
	same("клік повз вікно — закриває, як і раніше", await js(`return one("#modal").open`), false);
	await once(`tr[data-open="${last}"] td.c-name`);
	await rest(700);
	same("… одиничний по рядку — відкриває", await js(`return ${shown}`), [true, last]);
	await click(8, 400, 1); await rest(80); await click(8, 400, 2); await rest(200);
	same("подвійний повз вікно — закриває й нічого не відкриває", await js(`return one("#modal").open`), false);
	/* Рядок ставимо рівно під «Закрити»: саме його й відкривав другий клік */
	await js(`openDealCard(${last}); await rest(200); return 1`);
	const under = await js(`const r = one("#cancelBtn").getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; one("#modal").style.visibility = "hidden"; one("#modal").close();
		const row = document.elementFromPoint(x, y)?.closest("tr[data-open]"); one("#modal").style.visibility = ""; openDealCard(${last}); await rest(200); return Number(row?.dataset.open)`);
	ok("під «Закрити» є рядок іншого замовлення", under > 0 && under !== last, under);
	await twice("#cancelBtn");
	same("подвійний клік по «Закрити» — картку закрито, іншу не відкрито", await js(`return one("#modal").open`), false);
	/* Питання «Видалити?» з'являється під курсором: другий клік на нього не відповідає */
	const orders = async () => (await s.rows("SELECT COUNT(*) n FROM deals"))[0].n, had = await orders();
	await js(`${shut} settings.delete_buttons = true; render(); one('tr[data-open="${last}"] .dots').click(); await rest(80); return 1`);
	await once(`tr[data-open="${last}"] [data-del]`);
	await js(`await till(() => one("dialog.ask")); return 1`);
	const yes = await at("dialog.ask .primary");
	await click(...yes, 2); await rest(300);
	same("другий клік «Видалити» на питання не відповідає", [await js(`return !!one("dialog.ask")`), await orders()], [true, had]);
	await js(`one("dialog.ask .btn").click(); await rest(80); return 1`);

	/* «→» у картці */
	const stage = async (id) => (await s.rows(`SELECT stage FROM deals WHERE id = ${id}`))[0].stage, stock = async () => (await s.rows("SELECT stock FROM products WHERE slug = 'L1'"))[0].stock;
	await js(`openDealCard(2); await rest(200); return 1`);
	await twice("#nextStageBtn", 350);
	await rest(300);
	same("подвійний клік по «→» — один статус", await stage(2), "contacted");
	same("… товар списано раз", await stock(), 48);
	await rest(600);
	await once("#nextStageBtn");
	await js(`await till(() => state.data.deals.find((d) => d.id === 2).stage === "qualified"); return 1`);
	same("… наступний клік — наступний статус", await stage(2), "qualified");

	/* Виділений текст */
	await js(`${shut} return 1`);
	const select = `const r = document.createRange(); r.selectNodeContents(one('tr[data-open="${last}"] .c-items')); getSelection().removeAllRanges(); getSelection().addRange(r);`;
	await js(`${select} return 1`);
	await once(`[data-no="${last}"]`);
	await rest(200);
	same("текст виділено — «№» відкриває замовлення мишею", await js(`return ${shown}`), [true, last]);
	await js(`${shut} one('[data-no="${last}"]').focus(); ${select} return 1`);
	await press("Enter", 13, "\r");
	await rest(200);
	same("… і з клавіатури", await js(`return ${shown}`), [true, last]);
	await js(`${shut} getSelection().removeAllRanges(); return 1`);
	const [x1, y1, x2] = await js(`const el = one('tr[data-open="${last}"] .c-items .it span, tr[data-open="${last}"] .c-items'), r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return [b.left + 1, b.top + b.height / 2, b.right - 1]`);
	for (const [type, x] of [["mousePressed", x1], ["mouseMoved", (x1 + x2) / 2], ["mouseMoved", x2], ["mouseReleased", x2]]) await p.tab.send("Input.dispatchMouseEvent", { type, x, y: y1, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
	await rest(200);
	same("виділяли текст рядка — картка не відкрилась", await js(`return [String(getSelection()) !== "", one("#modal").open]`), [true, false]);

	/* Пошук */
	await js(`getSelection().removeAllRanges(); return 1`);
	const find = (q, tab = "deals") => js(`openTab("${tab}"); put("#q", ${JSON.stringify(q)}); await rest(30); const r = [...document.querySelectorAll("${tab === "deals" ? "tr[data-open]" : "tr[data-row]"}")].map((tr) => tr.dataset.open || tr.dataset.row); put("#q", ""); return r.length > 5 ? r.length : r`);
	for (const q of ["Оля Коваль +38 (050) 111-22-33", "Оля Коваль, 0501112233", "Коваль,0501112233", "0501112233, Оля Коваль", "(050) 111 22 33 Оля", "№1 Фара", "№1 · Фара", "Фара, 900", "Оля Коваль 0501112233", "+38 (050) 111-22-33", "Коваль Оля"])
		same("пошук «" + q + "»", await find(q), [String(a)]);
	for (const q of ["Оля Коваль, 0501112234", "Іван, 0501112233", "№5 Фара", "Фара 900 1200"]) same("… «" + q + "» — нічого", await find(q), []);
	same("… «№2» — лише друге замовлення", await find("№2"), ["2"]);
	same("… кілька чисел — кожне окремо", await js(`return [matchQ("фара 900 1200 сіра", "", "сіра 900 1200"), matchQ("кабель 1,5 мм", "", "кабель 1,5"), matchQ("кабель 1 на 5 мм", "", "кабель 1,5")]`), [true, true, false]);
	same("… і в «Контактах»", (await find("Оля Коваль, +38 (050) 111-22-33", "contacts")).length, 1);

	/* Браузер сам повертає текст пошуку */
	await js(`openTab("deals"); one("#q").focus(); return 1`);
	await p.tab.send("Input.insertText", { text: "Товар 33" });
	await js(`await rest(100); window.before = 1; return 1`);
	await p.tab.open("?other");
	await js(`return 1`);
	const h = await p.tab.send("Page.getNavigationHistory");
	await p.tab.send("Page.navigateToHistoryEntry", { entryId: h.entries[h.currentIndex - 1].id });
	await rest(1200);
	const back = await p.run(`[window.before || 0, document.querySelector("#q").value, state.q, document.querySelectorAll("tr[data-open]").length]`);
	same("«Назад»: сторінка завантажилась наново, текст пошуку на місці", back.slice(0, 2), [0, "Товар 33"]);
	same("… і список відібрано за ним", back.slice(2), ["Товар 33", 1]);
	await tools(p);

	/* Довге посилання в темі завдання */
	await make("activities", { subject: "https://www.example.com/catalog/very/long/path?color=black&size=42&utm_source=instagram&utm_campaign=winter-sale-2026", deal_id: a, type: "task" });
	await size(375, 740, true);
	same("довге посилання в завданні картку на телефоні не розпирає", await js(`await pollNewOrders(); openDealCard(${a}); await till(() => one("[data-card-task]")); await rest(150); const m = one("#modal"); return [m.scrollWidth <= m.clientWidth, document.documentElement.scrollWidth <= 375]`), [true, true]);
	await js(`${shut} return 1`);
	await size(1400, 800);

	/* Esc, доки форма зберігається */
	await js(`openForm("contacts", null); put("#f_full_name", "Ганна Мороз"); one("#f_full_name").focus(); lag = 400; one("#saveBtn").click(); await rest(60); return 1`);
	await press("Escape", 27);
	same("Esc, доки форма зберігається, — не питає про «зникне»", await js(`await rest(60); return [!!one("dialog.ask"), one("#modal").open]`), [false, true]);
	same("… запис створено, форму закрито", await js(`await till(() => !one("#modal").open); lag = 5; await rest(500); return [!!one("dialog.ask"), one("#modal").open, state.data.contacts.filter((c) => c.first_name === "Ганна").length]`), [false, false, 1]);
	await js(`openForm("contacts", null); put("#f_full_name", "Іван Не збережений"); one("#f_full_name").focus(); lag = 300; lose = "POST /api/contacts"; one("#saveBtn").click(); await rest(60); return 1`);
	await press("Escape", 27);
	same("… не зберігся — форма з набраним на місці", await js(`await till(() => text("#formErr")); lag = 5; return [one("#modal").open, one("#f_full_name").value, !!one("dialog.ask")]`), [true, "Іван Не збережений", false]);
	await press("Escape", 27);
	same("… і тепер Esc питає", await js(`await till(() => one("dialog.ask")); const r = !!one("dialog.ask"); one("dialog.ask .primary")?.click(); await rest(80); return [r, one("#modal").open]`), [true, false]);

	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} finally { await br.close(); }
console.log(result.bad ? "Не пройшло: " + result.bad : "Усе гаразд");
process.exit(result.bad ? 1 : 0);
