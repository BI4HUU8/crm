/*
 * Власна дія й оновлення екрана — окремо: збій оновлення не виглядає збоєм дії, завислий запит не спиняє нових замовлень,
 * швидкі ▲ у «Складі» не сперечаються самі з собою, статус з іншої вкладки не зникає. Там само — шапка таблиці, що не гортається.
 *
 *   node tests/actions.mjs
 */
import { ok, result, site, page, br } from "./crm-page.mjs";

try {
	const s = await site("later"), id = s.deal.id, one = async (...a) => (await s.api(...a)).body;
	const P = await one("POST", "/api/products", { slug: "a1", name: "Лампа", price_minor: 5000, stock: 20, min_stock: 2 });
	const p = await page(s), js = (code) => p.run(`(async () => { ${code} })()`);
	// lag — затримка мережі, lose(частина адреси) — один такий запит обірветься, hang — такі запити не відповідають зовсім
	await js(`const real = window.fetch; let lost = ""; window.lag = 60; window.hang = ""; window.lose = (part) => { lost = part; }; window.asked = [];
		window.rest = (ms) => new Promise((r) => setTimeout(r, ms));
		window.toasts = () => [...document.querySelectorAll(".toast")].map((t) => t.textContent); window.noToasts = () => document.querySelectorAll(".toast").forEach((t) => t.remove());
		window.fetch = async (u, o) => { const path = String(u); asked.push((o.method || "GET") + " " + path); await rest(lag);
			if (lost && path.includes(lost)) { lost = ""; throw new TypeError("обрив"); }
			if (hang && path.includes(hang)) return new Promise((_, no) => o.signal.addEventListener("abort", () => no(o.signal.reason)));
			return real(u, o); };
		return 1;`);
	const count = async (sql) => (await s.rows("SELECT COUNT(*) AS n FROM " + sql))[0].n;
	const card = () => p.run('({ open: document.querySelector("#modal").open, err: ["#formErr", "#itemErr"].map((q) => document.querySelector(q)?.textContent ?? "").join(""), items: document.querySelectorAll("#fields [data-item]").length })');
	const shut = () => p.run('(document.querySelector("#modal").close(), 1)');

	/* ---------- Дію виконано, а список не оновився ---------- */
	await js('openForm("deals", null); document.querySelector("#f_title").value = "Одне"; document.querySelector("#f_amount").value = "100"; lose("/poll"); document.querySelector("#saveBtn").click(); await rest(500); return 1;');
	let now = await card(), said = await p.run("toasts()");
	ok("нове замовлення, список не оновився: форму закрито, сказано про обидва", !now.open && !now.err && said.some((t) => /Замовлення №\d+ створено/.test(t)) && said.some((t) => t.startsWith("Список на екрані не оновлено")), [now, said]);
	ok("… і в базі воно одне", await count("deals WHERE title = 'Одне'") === 1);
	await js("await pollNewOrders(); return 1;");
	ok("… а наступна перевірка його показує", await p.run('state.data.deals.some((d) => d.title === "Одне")'));

	await js(`noToasts(); openDealCard(${id}); document.querySelector("#itemProduct").value = "a1"; lose("/poll"); document.querySelector("#itemAdd").click(); await rest(500); return 1;`);
	now = await card();
	ok("товар у картці: видно одразу, помилки збереження немає", now.open && !now.err && now.items === 1 && await count("deal_items WHERE deal_id = " + id) === 1, now);
	await js(`noToasts(); const q = document.querySelector("#fields [data-item]"); q.value = "3"; lose("/poll"); q.dispatchEvent(new Event("change", { bubbles: true })); await rest(500); return 1;`);
	ok("кількість у картці: нова, а не попередня", await p.run('document.querySelector("#fields [data-item]").value') === "3" && !(await p.run("toasts()")).some((t) => t.includes("Не вдалося")), await p.run("toasts()"));
	const puts = await js(`asked.length = 0; noToasts(); const q = document.querySelector("#fields [data-item]"); for (let i = 0; i < 5; i++) { q.stepUp(); q.dispatchEvent(new Event("change", { bubbles: true })); await rest(15); } await rest(900);
		return [asked.filter((a) => a.startsWith("PUT")).length, document.querySelector("#fields [data-item]").value, toasts().length];`);
	const kept = (await s.rows(`SELECT quantity FROM deal_items WHERE deal_id = ${id}`))[0].quantity;
	ok("кількість у картці, п'ять ▲ поспіль: запити по черзі, збережено останнє", puts[0] === 2 && puts[1] === "8" && kept === 8 && !puts[2], [puts, kept]);
	const undo = await js(`const q = document.querySelector("#fields [data-item]"); q.value = "9"; q.dispatchEvent(new Event("change", { bubbles: true })); q.value = "999"; q.dispatchEvent(new Event("change", { bubbles: true })); await rest(900);
		return [document.querySelector("#fields [data-item]").value, toasts().some((t) => t.includes("Недостатньо"))];`);
	ok("… друга зміна не вдалася: у полі — збережена перша, причину видно", undo[0] === "9" && undo[1], undo);
	await js(`document.querySelector("#fields [data-item-del]").click(); await rest(50); lose("/poll"); document.querySelector("dialog.ask .btn.primary").click(); await rest(500); return 1;`);
	now = await card();
	ok("товар прибрано: у картці його немає, помилки немає", now.open && !now.err && now.items === 0 && !await count("deal_items WHERE deal_id = " + id), now);
	await js("await pollNewOrders(); return 1;");
	ok("… після оновлення картка та сама", (await card()).items === 0);
	await shut();

	const c = await one("POST", "/api/contacts", { first_name: "Зайвий" });
	await s.api("PUT", "/api/settings", { delete_buttons: "1" });
	await js("await load(); return 1;");
	await p.go("contacts");
	await js(`noToasts(); document.querySelector('[data-del="contacts:${c.id}"]').click(); for (let i = 0; i < 60 && !document.querySelector("dialog.ask"); i++) await rest(50); lose("/poll"); document.querySelector("dialog.ask .btn.primary").click(); await rest(500); return 1;`);
	said = await p.run("toasts()");
	ok("видалення: «Видалено», а не «Не вдалося видалити»", said.includes("Видалено") && !said.some((t) => t.includes("Не вдалося")) && !await count("contacts WHERE id = " + c.id), said);
	await js("await pollNewOrders(); return 1;");

	/* ---------- «Повідомлення»: одне повідомлення йде один раз ---------- */
	await s.rows("INSERT INTO conversations (id, channel, external_id, name, last_message, last_at) VALUES (1, 'telegram', '5', 'Перша', 'а', datetime('now')), (2, 'telegram', '6', 'Друга', 'б', datetime('now')) RETURNING id");
	await js("await load(); return 1;"); // розділ зʼявляється разом із першою розмовою
	await p.go("messages");
	await js(`const real = window.fetch; window.posts = []; window.fetch = async (u, o) => { if (o.method !== "POST" || !String(u).endsWith("/messages")) return real(u, o); posts.push(String(u).split("/").at(-2) + ":" + JSON.parse(o.body).text); await rest(300); return Response.json({ ok: true }); };
		await loadConversations(); await openConversation(1); return 1;`);
	const chat = await js(`const type = (t) => { const a = document.querySelector("#convText"); a.value = t; a.oninput(); }, enter = () => document.querySelector("#convText").onkeydown({ key: "Enter", ctrlKey: true, preventDefault() {} });
		type("Добрий день"); enter(); enter(); document.querySelector("#convSend").onclick(); type("Добрий день. Ціна 100"); enter(); const off = document.querySelector("#convSend").disabled;
		await openConversation(2); type("другій"); enter(); const other = posts.join("|"); await openConversation(1); const again = document.querySelector("#convSend").disabled; enter(); await rest(700);
		return { other, posts: posts.join("|"), off, again, now: document.querySelector("#convSend").disabled };`);
	ok("Ctrl+Enter кілька разів: клієнтові — одне повідомлення; в іншу розмову тим часом писати можна", chat.posts === "1:Добрий день|2:другій" && chat.off && !chat.now, chat);
	const extra = await js(`const a = document.querySelector("#convText"); a.value = "Є"; a.oninput(); document.querySelector("#convSend").onclick(); a.value = "Є в наявності"; a.oninput(); await rest(700); const kept = document.querySelector("#convText").value;
		document.querySelector("#convSend").onclick(); await rest(700); return [kept, document.querySelector("#convText").value, posts.slice(2).join("|")];`);
	ok("дописане, доки попереднє йде, лишається; надіслане зникає", extra.join() === "Є в наявності,,1:Є|1:Є в наявності", extra);

	/* ---------- «Склад»: стерта ціна ---------- */
	await p.go("products");
	const priced = await js(`asked.length = 0; openForm("products", state.data.products.find((x) => x.id === ${P.id})); document.querySelector("#f_price").value = ""; document.querySelector("#form").requestSubmit(); await rest(400);
		return [document.querySelector("#modal").open, document.querySelector("#formErr").textContent, asked.filter((a) => a.startsWith("PUT")).length];`);
	ok("стерта ціна товару: не зберігається як 0, причину видно", priced[0] && /ціну/.test(priced[1]) && !priced[2] && (await s.rows(`SELECT price_minor AS v FROM products WHERE id = ${P.id}`))[0].v === 5000, priced);
	await shut();

	/* ---------- «Склад»: кілька ▲ поспіль ---------- */
	await p.go("products");
	const press = (field, times, dir = "stepUp") => js(`noToasts(); asked.length = 0; for (let i = 0; i < ${times}; i++) { const el = document.querySelector('[data-prod-field="${field}"]'); el.focus(); el.${dir}(); el.dispatchEvent(new Event("change", { bubbles: true })); await rest(40); } await rest(500);
		return { seen: document.querySelector('[data-prod-field="${field}"]').value, puts: asked.filter((a) => a.startsWith("PUT")).length, toasts: toasts() };`);
	const inDb = async (field) => (await s.rows(`SELECT ${field} AS v FROM products WHERE id = ${P.id}`))[0].v;
	let r = await press("stock", 5);
	ok("п'ять ▲ у «Залишку»: +5 без помилок", r.seen === "25" && await inDb("stock") === 25 && r.toasts.join() === "Збережено", [r, await inDb("stock")]);
	r = await press("min_stock", 3);
	ok("три ▲ у «Мінімумі»: +3", r.seen === "5" && await inDb("min_stock") === 5 && r.toasts.join() === "Збережено", r);
	await s.api("PUT", "/api/products/" + P.id, { stock: 11 });
	r = await press("stock", 1, "stepDown");
	ok("чужу зміну залишку все одно помічено", r.seen === "11" && await inDb("stock") === 11 && r.toasts.some((t) => t.includes("зараз 11")), r);
	r = await press("stock", 2, "stepDown");
	ok("… і далі рахуємо від неї", r.seen === "9" && await inDb("stock") === 9, r);

	/* ---------- Статус, доданий в іншій вкладці ---------- */
	await p.go("settings");
	const far = (await one("POST", "/api/stages", { label: "Додано деінде", menu: true, closed: false })).stages.find((x) => x.label === "Додано деінде");
	await one("PUT", "/api/deals/" + id, { stage: far.key });
	const stageList = () => p.run('document.querySelector("#stageList").innerText');
	await js('document.querySelector("[data-stage-add]").click(); document.querySelector("[data-stage-label]").value = "Набране"; await pollNewOrders(); return 1;');
	ok("«Налаштування» відкрито, статус додали деінде: набране тут не зникає", await p.run('document.querySelector("[data-stage-label]")?.value') === "Набране");
	await js('document.querySelector("[data-stage-cancel]").click(); return 1;');
	ok("… новий статус видно в списку", (await stageList()).includes("Додано деінде"), await stageList());
	await one("PUT", "/api/stages/" + far.key, { label: "Перейменовано деінде раз", menu: false });
	await js("await pollNewOrders(); return 1;");
	ok("… і без жодної дії теж", (await stageList()).includes("Перейменовано деінде раз"), await stageList());
	await p.go("deals");
	ok("… а в «Замовленнях» рядок має саме цей статус, а не «Новий»", await p.run(`document.querySelector('[data-stage="${id}"]').selectedOptions[0].textContent`) === "Перейменовано деінде раз");
	await p.go("settings");
	const other = (await one("POST", "/api/stages", { label: "З іншої вкладки", menu: false, closed: false })).stages.find((x) => x.label === "З іншої вкладки");
	await js(`noToasts(); document.querySelector("[data-stage-add]").click(); document.querySelector("[data-stage-label]").value = "З цієї"; const b = document.querySelector("[data-stage-save]"); b.click(); b.click(); await rest(900); return 1;`);
	const labels = async () => JSON.parse((await s.rows("SELECT value FROM settings WHERE key = 'stages'"))[0].value).map((x) => x.label);
	ok("додали статус тут: доданий деінде лишився, подвійний клік — один статус", (await labels()).filter((l) => /^З (іншої|цієї)/.test(l)).join() === "З іншої вкладки,З цієї", await labels());
	ok("… і в «Налаштуваннях» видно обидва", await p.run('["З іншої вкладки", "З цієї"].every((l) => document.querySelector("#stageList").innerText.includes(l)) && !document.querySelector("[data-stage-edit-row]")'));
	await one("PUT", "/api/stages/" + other.key, { label: "Перейменовано деінде" });
	await js(`document.querySelector('[data-stage-edit="contacted"]').click(); document.querySelector("[data-stage-label]").value = "Розмова"; lose("/shell"); noToasts(); document.querySelector("[data-stage-save]").click(); await rest(900); return 1;`);
	ok("перейменували тут: перейменоване деінде лишилося; збій оновлення — не збій збереження", (await labels()).includes("Перейменовано деінде") && (await labels()).includes("Розмова") && !(await p.run("toasts()")).some((t) => t.includes("Не вдалося зберегти")), [await labels(), await p.run("toasts()")]);

	/* ---------- Завислий запит ---------- */
	await p.go("deals");
	await js("await pollNewOrders(); window.dings = 0; playDrop = () => { dings++; }; const real = AbortSignal.timeout.bind(AbortSignal); AbortSignal.timeout = (ms) => real(ms / 50); return 1;"); // 30 с тут — 0,6 с
	await s.api("PUT", "/api/settings", { companies: "0" });
	const a = await one("POST", "/api/deals", { title: "Поки зависло", amount: 1 });
	await js('hang = "/settings"; pollNewOrders(); await rest(300); return 1;');
	ok("завис інший запит: про нове замовлення дзвонить одразу", await p.run("dings") === 1, await p.run("dings"));
	const b = await one("POST", "/api/deals", { title: "Після зависання", amount: 1 });
	await js("pollNewOrders(); await rest(900); hang = ''; return 1;");
	ok("… і наступна перевірка не чекає на нього вічно", await p.run("dings") === 2, await p.run("dings"));
	await js("await rest(700); await pollNewOrders(); return 1;");
	ok("… а коли відпустило, список повний і банера немає", await p.run(`[${a.id}, ${b.id}].every((n) => state.data.deals.some((d) => d.id === n)) && document.querySelector("#netBanner").hidden`));
	await s.api("PUT", "/api/settings", { list_limit: "1000" }); // перечитати все
	await one("POST", "/api/deals", { title: "Разом із повним перечитуванням", amount: 1 });
	await js("hang = '/shell'; await pollNewOrders(); hang = ''; return 1;");
	await js("await pollNewOrders(); return 1;");
	ok("завис підсумок під час повного перечитування: зміну не загублено", await p.run('state.data.deals.some((d) => d.title === "Разом із повним перечитуванням") && settings.list_limit === "1000"'));
	await js(`openForm("deals", null); document.querySelector("#f_title").value = "Зависло"; hang = "/api/deals"; document.querySelector("#saveBtn").click(); await rest(1600); hang = ""; return 1;`);
	now = await card();
	ok("зависло саме збереження: кнопка знову діє, сказано перевірити", now.open && now.err.includes("Можливо, зміну вже збережено") && !await p.run('document.querySelector("#saveBtn").disabled') && await p.run("ownDeals.pending") === 0, now);
	await shut();

	/* ---------- Шапка таблиці ---------- */
	for (let i = 0; i < 60; i++) await s.DB.prepare("INSERT INTO contacts (first_name, last_name, phone, email) VALUES ('Імʼя', 'Довге-Прізвище " + i + "', '05011100" + String(i).padStart(2, "0") + "', 'duzhe.dovha.adresa." + i + "@example.com')").run();
	await s.DB.prepare("INSERT INTO contacts (first_name, last_name) VALUES ('Імʼя', '" + "нерозривне".repeat(8) + "')").run(); // і таке, що в таблицю не вміщується
	await p.tab.send("Emulation.setDeviceMetricsOverride", { width: 1050, height: 800, deviceScaleFactor: 1, mobile: false }); // вужче 1000 px списки — картками, без шапки
	await js("await load(); return 1;");
	const head = () => js(`await rest(150); const box = (el) => el.getBoundingClientRect(), wrap = document.querySelector("#view .table-wrap"), copy = document.querySelector("#view .head-copy");
		const real = [...wrap.querySelectorAll("th")], shown = [...copy.querySelectorAll("th")];
		return { header: box(document.querySelector("header")).bottom, top: box(copy).top, realTop: box(real[0]).top, copies: document.querySelectorAll("#view .head-copy").length, wide: wrap.scrollWidth > wrap.clientWidth, left: wrap.scrollLeft,
			off: Math.max(...real.map((th, i) => Math.abs(box(th).left - box(shown[i]).left) + Math.abs(box(th).width - box(shown[i]).width))), y: scrollY };`);
	for (const tab of ["contacts", "deals", "products"]) {
		await p.go(tab);
		let h = await head();
		ok(tab + ": копія лежить точно поверх шапки", h.copies === 1 && Math.abs(h.top - h.realTop) < 1 && h.off < 1, h);
		if (tab !== "contacts") continue;
		await js("window.scrollTo(0, 900); return 1;");
		h = await head();
		ok("contacts: список гортають — шапка стоїть під шапкою CRM", h.y > 800 && Math.abs(h.top - h.header) < 1 && h.realTop < 0, h);
		await js('document.querySelector("#view .table-wrap").scrollLeft = 80; return 1;');
		h = await head();
		ok("contacts: гортають убік — колонки не розходяться", h.wide && h.left > 0 && h.off < 1, h);
		await js("render(); return 1;");
		h = await head();
		ok("contacts: після оновлення списку все на місці", h.copies === 1 && h.y > 800 && h.off < 1 && Math.abs(h.top - h.header) < 1, h);
	}
	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
	await p.tab.close();
} finally {
	await br.close();
}
console.log(result.bad ? `\nПомилок: ${result.bad}` : "\nУсе гаразд");
process.exit(result.bad ? 1 : 0);
