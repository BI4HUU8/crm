/*
 * Картка замовлення й списки CRM: ціна позиції, завдання й усі посилки замовлення, кнопка «→», збій листування, історія й обʼєднання контактів,
 * що лишиться без видаленого контакта, прострочені завдання, пошук за словами в будь-якому порядку, CSV лише показаного, «Посилки» з адресою замовлення,
 * замовлення на телефоні без прокрутки вбік, графік за довгий період.
 *
 *   node tests/cards.mjs
 */
import { site, page, br, ok, result } from "./crm-page.mjs";

try {
	const s = await site("later"), id = s.deal.id, one = async (...a) => (await s.api(...a)).body;
	await one("PUT", "/api/settings", { delete_buttons: "1" });
	await one("POST", "/api/products", { slug: "1", name: "Фара", price_minor: 1000, stock: 50 });
	const item = await one("POST", "/api/deal_items", { deal_id: id, slug: "1", quantity: 2 });
	// Годинник браузера в тестах — 23.12.2026
	const task = await one("POST", "/api/activities", { subject: "Передзвонити", due_date: "2026-12-20", deal_id: id, contact_id: s.deal.contact_id });
	await one("POST", "/api/activities", { subject: "Без терміну" });
	await one("POST", "/api/activities", { subject: "На сьогодні", due_date: "2026-12-23" });
	for (const number of ["20450000000001", "20450000000002"]) await one("POST", "/api/shipments", { deal_id: id, number });
	const p = await page(s), js = (code) => p.run(`(async () => { ${code} })()`);
	await js(`window.rest = (ms) => new Promise((r) => setTimeout(r, ms)); window.lose = ""; window.sent = []; const real = window.fetch;
		window.fetch = (u, o) => { sent.push([String(u), o && o.body]); return lose && String(u).includes(lose) ? Promise.reject(new TypeError("немає мережі")) : real(u, o); };
		window.toasts = () => [...document.querySelectorAll(".toast, .toasts > *")].map((x) => x.textContent); return 1;`);
	const text = (sel) => p.run(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? null`);
	const click = (sel) => p.run(`(document.querySelector(${JSON.stringify(sel)}).click(), 1)`);
	const type = (sel, v) => p.run(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); return 1; })()`);
	const find = async (q) => { await type("#q", q); return p.run('[...document.querySelectorAll("#view tbody tr")].map((r) => r.innerText)'); };

	/* ---------- Картка ---------- */
	await p.run(`(openDealCard(${id}), 1)`);
	await type(`[data-item-price="${item.id}"]`, "12.5");
	await p.until(`state.data.deal_items.find((i) => i.id === ${item.id}).unit_price_minor === 1250`);
	ok("ціна позиції змінюється в картці, сума — за нею", (await s.rows("SELECT unit_price_minor AS p, quantity AS q FROM deal_items"))[0].p === 1250 && (await text("#fields .items-total")).includes("25"), await text("#fields .items-total"));
	await type(`[data-item-price="${item.id}"]`, "");
	await js("await rest(200); return 1;");
	ok("порожня ціна — не нуль: повертається попередня", (await s.rows("SELECT unit_price_minor AS p FROM deal_items"))[0].p === 1250 && await p.run(`document.querySelector('[data-item-price="${item.id}"]').value`) === "12.5");
	const fields = await text("#fields");
	ok("обидві посилки й завдання видно в картці", ["20450000000001", "20450000000002", "Передзвонити", "прострочено"].every((x) => fields.includes(x)) && !fields.includes("Без терміну"), fields);
	await click(`[data-card-done="${task.id}"]`);
	await p.until(`state.data.activities.find((t) => t.id === ${task.id}).done`);
	ok("завдання виконано просто з картки", (await s.rows("SELECT done FROM activities WHERE id = " + task.id))[0].done === 1 && await p.run('document.querySelector("#modal").open'));
	await one("PUT", "/api/activities/" + task.id, { done: 0 });

	/* ---------- Посилка: адреса із замовлення ---------- */
	const first = (await s.rows("SELECT id FROM shipments ORDER BY id"))[0].id;
	await click(`#fields [data-ship="${first}"]`);
	const np = await p.run('["#npNumber", "#npCity", "#npWarehouse", "#npRecipient", "#npPhone"].map((x) => document.querySelector(x).value)');
	ok("вікно посилки: саме та посилка, місто, відділення й отримувач — із замовлення", np.join("|") === "20450000000001|Умань, Черкаська обл.|Відділення №3: вул. Тестова, 1|Оля Коваль|0501112233", np);
	await click("#npSaveBtn");
	await p.until('!document.querySelector("#npModal").open');
	const saved = [(await s.rows("SELECT city, recipient FROM shipments WHERE id = " + first))[0], (await s.rows("SELECT delivery_city FROM contacts WHERE id = " + s.deal.contact_id))[0]];
	ok("збережено в посилці; контакт, якого не чіпали, лишився як був", saved[0].city === "Умань, Черкаська обл." && saved[0].recipient === "Оля Коваль" && !saved[1].delivery_city, saved);
	await p.run('(document.querySelector("#modal").close(), 1)');
	await p.go("shipments");
	const list = await p.run('[...document.querySelectorAll("#view tbody tr")].map((r) => r.innerText)');
	ok("«Посилки»: отримувач і місто є в обох", list.length === 2 && list.every((r) => r.includes("Оля Коваль") && r.includes("Умань")), list);
	await p.go("deals");
	ok("у списку замовлень — обидва номери", ["20450000000001", "20450000000002"].every((x) => list.length && x) && (await text("td.c-ttn")).split("\n").length === 2, await text("td.c-ttn"));

	/* ---------- «→» ---------- */
	const add = async (label, closed) => (await one("POST", "/api/stages", { label, closed })).stages.find((x) => x.label === label).key;
	const pack = await add("Перевірка", false), back = await add("Повернено", true);
	await js("await pollNewOrders(); return 1;");
	const next = async (stage) => { await s.api("PUT", "/api/deals/" + id, { stage }); await js(`await pollNewOrders(); openDealCard(${id}); return 1;`); return p.run('(() => { const b = document.querySelector("#nextStageBtn"); return b.style.display === "none" ? "" : b.textContent; })()'); };
	const path = [await next("proposal"), await next(pack), await next("won"), await next(back), await next("lost")];
	ok("«→» іде за порядком, у «Відмовлено» не веде, після завершального її немає", path.join("|") === "→ Перевірка|→ Виконані|||", path);
	await p.run('(document.querySelector("#modal").close(), 1)');
	await p.go("settings");
	await click(`[data-stage-key="${pack}"][data-stage-move="-1"]`);
	await p.until(`stages.findIndex((x) => x.key === "${pack}") === 3`);
	ok("↑ пересуває статус, і фокус лишається на кнопці", await p.run(`stages.map((x) => x.key)[3] === "${pack}" && document.activeElement.dataset.stageKey === "${pack}"`), await p.run("stages.map((x) => x.key)"));
	await s.api("PUT", "/api/deals/" + id, { stage: "new" });

	/* ---------- Листування не завантажилось ---------- */
	await s.DB.prepare("INSERT INTO conversations (channel, external_id, name, contact_id) VALUES ('telegram', '7', 'Оля', ?)").bind(s.deal.contact_id).run();
	await js(`await pollNewOrders(); state.conv.loaded = false; lose = "/api/conversations/"; openDealCard(${id}); await rest(400); return 1;`);
	const lost = await text("#dealChatBox");
	await js('lose = ""; document.querySelector("#dcRetry").click(); await rest(400); return 1;');
	ok("збій листування видно, «Повторити» завантажує", lost.includes("не завантажено") && !lost.includes("ще немає") && (await text("#dealChatBox")).includes("ще немає"), [lost, await text("#dealChatBox")]);
	await p.run('(document.querySelector("#modal").close(), 1)');

	/* ---------- Завдання ---------- */
	await p.go("activities");
	const tasks = await p.run('[...document.querySelectorAll("tr[data-task]")].map((r) => r.innerText)');
	ok("завдання: прострочене — перше й позначене, без терміну — останнє", tasks[0].includes("прострочено") && tasks[1].includes("сьогодні") && tasks.at(-1).includes("Без терміну"), tasks);
	ok("термін — як усі дати в CRM, шукається теж так", tasks[0].includes("20.12.2026") && !tasks.join().includes("2026-12-20") && (await find("20.12.2026")).length === 1, tasks);
	await find("");
	ok("завдання шукаються за клієнтом, слова в будь-якому порядку", (await find("Коваль Оля")).join().includes("Передзвонити") && (await find("коваль")).length === 1, await find("Коваль Оля"));

	/* ---------- Пошук, порожня вкладка й CSV ---------- */
	await p.go("deals");
	const hits = [(await find("Коваль Оля")).length, (await find("оля 0501112233")).length, (await find("Коваль Іван")).length];
	ok("пошук замовлень: «Прізвище Імʼя» знаходить «Імʼя Прізвище», зайвого — ні", hits[0] === 1 && hits[1] === 1 && !await p.run('document.querySelector("tr[data-open]")'), hits);
	await one("PUT", "/api/stages/won", { label: "Виконані", menu: true, closed: true });
	await js("await pollNewOrders(); return 1;");
	await p.go("stage:won");
	ok("порожній статус каже про пошук", (await text("#view .empty")).includes("за вашим пошуком і фільтрами"), await text("#view .empty"));
	await one("POST", "/api/deals", { title: "Інше", amount: 5 });
	await p.go("deals");
	await js("await pollNewOrders(); return 1;");
	await find("Коваль");
	await js('sent.length = 0; URL.createObjectURL = (b) => { window.file = b; return "blob:x"; }; HTMLAnchorElement.prototype.click = () => {}; document.querySelector("[data-csv]").click(); await rest(400); return 1;');
	const csv = await p.run("file.text()"), asked = await p.run('sent.find(([u]) => u.includes("export"))');
	ok("CSV з пошуком — лише те, що на екрані", JSON.parse(asked[1]).ids.join() === String(id) && csv.includes("Коваль") && !csv.includes("Інше") && csv.trim().split("\r\n").length === 2, [asked, csv]);
	await find("");
	ok("CSV без фільтрів — усі, як і було", await p.run('document.querySelector("[data-csv]").dataset.csv') === "resource=deals&all=1");
	await one("PUT", "/api/deals/" + id, { amount: 1500 });
	await js("await pollNewOrders(); return 1;");
	const sums = [(await find("1 500")).length, (await find("1500")).length, (await find("1 501")).filter((t) => !t.includes("Немає")).length];
	ok("пошук за сумою — і так, як її видно: «1 500»", sums.join() === "1,1,0", sums);
	await find("");
	await one("POST", "/api/contacts", { first_name: "Зайвий", last_name: "Контакт" });
	await one("POST", "/api/products", { name: "Шукане", slug: "csv-1", price_minor: 100 });
	await one("POST", "/api/products", { name: "Зайве", slug: "csv-2", price_minor: 100 });
	await js("await pollNewOrders(); return 1;");
	const lists = {};
	for (const [tab, q, has, none] of [["contacts", "Коваль", "Коваль", "Зайвий"], ["products", "Шукане", "Шукане", "Зайве"], ["shipments", "немає такої", "", ""]]) {
		await p.go(tab);
		await js(`const el = document.querySelector("#q"); el.value = ${JSON.stringify(q)}; el.dispatchEvent(new Event("input", { bubbles: true })); await rest(250); sent.length = 0; window.file = null; document.querySelector("#view [data-csv]")?.click(); await rest(300); return 1;`);
		const text = await p.run("file ? file.text() : null"), body = await p.run('sent.find(([u]) => u.includes("export"))?.[1]');
		lists[tab] = has ? text.includes(has) && !text.includes(none) && JSON.parse(body).ids.length === 1 : text === null;
	}
	await find("");
	ok("CSV з пошуком у «Контактах», «Складі» й «Посилках» — теж лише показане; нічого не знайшлось — кнопки немає", Object.values(lists).every(Boolean), lists);
	await p.go("deals");

	/* ---------- Контакти: за скількома замовленнями пораховано ---------- */
	await p.go("contacts");
	const whole = await text("#view .banner");
	await one("PUT", "/api/settings", { list_limit: "1" });
	await js("await load(); return 1;");
	const partly = await text("#view .banner");
	await one("PUT", "/api/settings", { list_limit: "500" });
	await js("await load(); return 1;");
	ok("«Успішні / Відмовленні»: примітка, лише коли завантажено не всі замовлення", whole === null && partly.includes("за останніми замовленнями: 1 із 2") && await text("#view .banner") === null, [whole, partly]);

	/* ---------- Контакт ---------- */
	const bare = await one("POST", "/api/deals", { title: "Із CRM", amount: 7, contact_id: s.deal.contact_id });
	const twin = await one("POST", "/api/contacts", { first_name: "Ольга", phone: "+380501112233", email: "o@example.com", allow_duplicate: true });
	const far = await one("POST", "/api/deals", { title: "На двійника", amount: 8, contact_id: twin.id });
	await js(`await pollNewOrders(); openForm("contacts", state.data.contacts.find((c) => c.id === ${s.deal.contact_id})); await rest(400); return 1;`);
	const more = await text("#contactMore");
	ok("у вікні контакта — його замовлення й двійник з тим самим телефоном", more.includes("№" + id) && more.includes("№" + bare.id) && !more.includes("№" + far.id) && more.includes("Ольга"), more);
	await click(`[data-merge="${twin.id}"]`);
	await p.until('!!document.querySelector("dialog.ask")');
	await click('dialog.ask [value="1"]');
	await p.until(`!state.data.contacts.some((c) => c.id === ${twin.id})`);
	ok("обʼєднано: замовлення двійника тут, порожній email заповнено", (await s.rows("SELECT COUNT(*) AS n FROM deals WHERE contact_id = " + s.deal.contact_id))[0].n === 3 && (await s.rows("SELECT email FROM contacts WHERE id = " + s.deal.contact_id))[0].email === "o@example.com");
	await p.go("contacts");
	await click(`[data-del="contacts:${s.deal.contact_id}"]`);
	await p.until('!!document.querySelector("dialog.ask")');
	const warn = await text("dialog.ask");
	await click('dialog.ask [value=""]');
	ok("видалення контакта каже, які замовлення лишаться без імені й телефону", warn.includes("№" + bare.id) && warn.includes("№" + far.id) && !warn.includes("№" + id + ",") && (await s.rows("SELECT COUNT(*) AS n FROM contacts WHERE first_name <> 'Зайвий'"))[0].n === 1, warn);

	/* ---------- Звіти: довгий період ---------- */
	await p.go("reports");
	await p.until('typeof salesChart === "function"');
	const charts = await p.run(`[["2026-12-01", "2026-12-23"], ["2025-06-01", "2026-12-23"], ["2020-01-01", "2026-12-23"], ["2001-01-01", "2026-12-23"]].map(([a, b]) => {
		const box = document.createElement("div"); box.innerHTML = salesChart([{ day: a, sales: 1, orders: 1 }, { day: b, sales: 2, orders: 1 }], a, b);
		const bars = [...box.querySelectorAll("rect")]; return [box.querySelector("svg").getAttribute("aria-label"), bars.length, bars[0].textContent, bars.at(-1).textContent]; })`);
	ok("графік: уся довжина періоду, стовпчик — день, тиждень, місяць, рік", charts.map((c) => c[0].split("— ")[1]).join() === "день,тиждень,місяць,рік" && charts.map((c) => c[1]).join() === "23,83,84,26" && charts.every((c) => c[3].includes(": 2 ₴")), charts);

	/* ---------- Телефон ---------- */
	await p.tab.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 800, deviceScaleFactor: 1, mobile: true });
	await p.go("deals");
	await js("await rest(200); return 1;");
	const phone = await p.run(`(() => { const w = document.querySelector("#view .table-wrap"), r = document.querySelector("tr[data-open]"), x = (s) => { const b = r.querySelector(s).getBoundingClientRect(); return b.width > 0 && b.left >= 0 && b.right <= innerWidth; };
		return { wide: w.scrollWidth - w.clientWidth, page: document.documentElement.scrollWidth, seen: [".c-no", ".c-name", ".c-sum", ".c-items", "[data-stage]", ".dots"].map(x) }; })()`);
	ok("на телефоні замовлення видно цілком, без прокрутки вбік", phone.wide <= 0 && phone.page <= 375 && phone.seen.every(Boolean), phone);
	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} finally { await br.close(); }
console.log(result.bad ? `\nПомилок: ${result.bad}` : "\nУсе гаразд");
process.exit(result.bad ? 1 : 0);
