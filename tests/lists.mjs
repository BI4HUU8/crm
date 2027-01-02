/*
 * Списки CRM після змін: з бази береться лише змінене (changes.js), а на екрані — те саме, що й після повного перечитування.
 * Там само: «Звіти» завжди свіжі, Enter у картці замовлення, фільтр за видаленим статусом, хибні числа в полях, одне завантаження на відкриття, меню на вузькому екрані, фокус клавіатури.
 *
 *   node tests/lists.mjs
 */
import { ok, result, site, page, br } from "./crm-page.mjs";

try {
	const s = await site("later"), id = s.deal.id, one = async (...a) => (await s.api(...a)).body;
	const P = [];
	for (const [slug, name] of [["1", "Фара"], ["2", "бампер"], ["3", "Bolt"], ["4", "axle"]]) P.push(await one("POST", "/api/products", { slug, name, price_minor: 1000, stock: 50, min_stock: 5 }));
	const item = await one("POST", "/api/deal_items", { deal_id: id, slug: "1", quantity: 2 });
	const firm = await one("POST", "/api/companies", { name: "Перша" });
	const p = await page(s), js = (code) => p.run(`(async () => { ${code} })()`);
	await js(`window.asked = []; const real = window.fetch; let held = null;
		window.hold = (part) => { let go; held = { part, gate: new Promise((r) => { go = r; }) }; window.free = go; };
		window.fetch = async (u, o) => { asked.push(String(u)); const h = held && String(u).includes(held.part) ? held : null; if (h) held = null; const r = await real(u, o); if (h) await h.gate; return r; };
		window.rest = (ms) => new Promise((r) => setTimeout(r, ms));
		window.shot = () => JSON.stringify([LIST_RESOURCES.map((r) => [r, state.data[r]]), ["deals", "contacts", "shipments", "activities"].map((r) => [r, state.stats[r]]), stages]);
		return 1;`);

	/* ---------- Меню: два ряди ---------- */
	const menu = await p.run('(() => { const was = [settings.companies, settings.x]; settings.companies = true; settings.x = { ...was[1], tgc_token_set: "1" }; renderNav(); const r = [...document.querySelectorAll("#nav .nav-row")].map((x) => [...x.querySelectorAll("button")].map((b) => b.firstChild.data).join()); [settings.companies, settings.x] = was; renderNav(); return r.join("|"); })()');
	ok("меню: розділи — перший ряд, замовлення за статусами — другий", menu === "Повідомлення,Контакти,Компанії,Завдання,Склад,Звіти,Налаштування|Замовлення,Відправлені,Посилки,Виконані,Відмовлено", menu);

	/* ---------- Відкриття: вкладку показали посеред завантаження ---------- */
	const opened = await js("state.ready = false; asked.length = 0; const a = load(); await pollNewOrders(); await a; return [asked.filter((u) => u === '/api/shell').length, asked.filter((u) => u.startsWith('/api/deals?')).length, state.ready];");
	ok("відкриття: перевірка чекає на завантаження, що вже йде, а не починає друге", opened.join() === "1,1,true", opened);

	/* ---------- Вузький екран: меню не відгортається на початок ---------- */
	const size = (width) => p.tab.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: false });
	await size(645);
	const narrow = await js(`const was = [settings.companies, settings.x]; settings.companies = true; settings.x = { ...was[1], tgc_token_set: "1" }; renderNav(); const r = () => document.querySelector("#nav .nav-row"), wide = r().scrollWidth > r().clientWidth;
		document.querySelector('#nav [data-tab="settings"]').click(); await rest(50); const b = document.querySelector('#nav [data-tab="settings"]').getBoundingClientRect(), seen = b.right <= r().getBoundingClientRect().right + 1, at = r().scrollLeft; renderNav(); const kept = r().scrollLeft === at;
		[settings.companies, settings.x] = was; document.querySelector('#nav [data-tab="deals"]').click(); return [wide, seen, at > 0, kept];`);
	await p.tab.send("Emulation.clearDeviceMetricsOverride");
	ok("вузький екран: вибрана вкладка видна цілою, ряд лишається, де був", narrow.join() === "true,true,true,true", narrow);

	/* ---------- Клавіатура й фільтр у фокусі ---------- */
	const focus = await js(`const at = () => { const e = document.activeElement; return e.dataset.tab || e.dataset.filter || e.dataset.done || e.tagName; }; const out = []; document.querySelector('#nav [data-tab="contacts"]').focus(); document.activeElement.click(); await rest(30); out.push(at());
		document.querySelector('#nav [data-tab="deals"]').focus(); document.activeElement.click(); await rest(30); const f = document.querySelector('[data-filter="deals.period"]'); f.focus(); f.value = "7d"; f.onchange(); out.push(at()); state.f.deals.period = "all"; render(); return out;`);
	ok("клавіатура: після вкладки меню й фільтра фокус лишається на них", focus.join() === "contacts,deals.period", focus);
	const extra = await one("POST", "/api/deals", { title: "ПОМІТНЕ", amount: 5 });
	const noticed = await js(`document.querySelector('[data-filter="deals.period"]').focus(); await pollNewOrders(); return document.querySelector("#view").innerText.includes("ПОМІТНЕ");`);
	await s.api("DELETE", "/api/deals/" + extra.id);
	await js("await pollNewOrders(); document.activeElement.blur(); return 1;");
	ok("курсор лишився у фільтрі, а нове замовлення видно", noticed);

	/* ---------- Лише змінене, а видно те саме, що й після load() ---------- */
	// lists — які списки дозволено перечитати цілком; без нього — жодного
	const same = async (name, change, lists = []) => {
		await change();
		await js("asked.length = 0; await pollNewOrders(); return 1;");
		const read = await p.run('asked.map((u) => /^\\/api\\/(\\w+)\\?limit/.exec(u)).filter(Boolean).map((m) => m[1]).sort()');
		const got = await p.run("shot()");
		await js("await load(); return 1;");
		const all = await p.run("shot()");
		ok("зміни: " + name, got === all && read.join() === [...lists].sort().join(), got === all ? read : [got, all]);
	};
	const ALL = ["deals", "contacts", "shipments", "activities", "companies", "products", "deal_items", "deal_payments", "deal_returns"];
	let d2, c2, task;
	await same("нічого не сталося — нічого не читаємо", () => {});
	await same("нове замовлення з товарами", async () => { d2 = await one("POST", "/api/deals", { title: "Друге", contact_id: s.deal.contact_id, items: [{ slug: "2", quantity: 3 }, { slug: "3", quantity: 1 }] }); });
	await same("вихід із «Новий» списує товар", () => s.api("PUT", "/api/deals/" + d2.id, { stage: "contacted" }));
	await same("кількість у позиції", () => s.api("PUT", "/api/deal_items/" + item.id, { quantity: 4 }));
	await same("позицію прибрано", () => s.api("DELETE", "/api/deal_items/" + item.id));
	await same("новий контакт і зміна імені", async () => { c2 = await one("POST", "/api/contacts", { first_name: "Іван", phone: "0677778899" }); await s.api("PUT", "/api/contacts/" + c2.id, { last_name: "Новий" }); });
	await same("замовлення перейшло до іншого клієнта", () => s.api("PUT", "/api/deals/" + d2.id, { contact_id: c2.id }));
	await same("посилка додана", () => s.api("POST", "/api/shipments", { deal_id: id, number: "20450000000001", city: "Умань" }));
	await same("посилка перейшла в інше замовлення", () => s.api("POST", "/api/shipments", { deal_id: d2.id, number: "20450000000001", move: true }));
	const ship = (await s.rows("SELECT id FROM shipments"))[0];
	await same("посилку видалено", () => s.api("DELETE", "/api/shipments/" + ship.id));
	await same("завдання: порядок за «Готово» й датою", async () => {
		for (const due of ["2026-12-30", "", "2026-12-28"]) task = await one("POST", "/api/activities", { subject: "Подзвонити " + due, due_date: due, contact_id: c2.id });
		await s.api("PUT", "/api/activities/" + task.id, { done: 1 });
	});
	await same("завдання видалено", () => s.api("DELETE", "/api/activities/" + task.id));
	await same("назва товару міняє його місце в списку", () => s.api("PUT", "/api/products/" + P[3].id, { name: "Zeta", stock: 2 }));
	await same("товар видалено", () => s.api("DELETE", "/api/products/" + P[2].id));
	await same("новий ID товару", () => s.api("PUT", "/api/products/" + P[1].id, { slug: "22" }), ALL);
	await same("компанія: лише список компаній", () => s.api("PUT", "/api/companies/" + firm.id, { name: "Друга" }), ["companies"]);
	await same("замовлення видалено: товар повернувся", () => s.api("DELETE", "/api/deals/" + d2.id), ["activities", "products"]);
	await same("контакт видалено", () => s.api("DELETE", "/api/contacts/" + c2.id), ALL);
	await same("двісті змін за раз — перечитуємо все", async () => { for (let i = 0; i < 201; i++) await s.api("PUT", "/api/deals/" + id, { amount: 1000 + i }); }, ALL);
	const list = JSON.parse((await p.run("JSON.stringify(stages)")));
	const withExtra = [...list.slice(0, 1), { key: "extra", label: "Додатковий", menu: false, closed: false }, ...list.slice(1)];
	await same("новий статус з іншої вкладки", async () => { await s.api("PUT", "/api/settings", { stages: JSON.stringify(withExtra) }); await s.api("PUT", "/api/deals/" + id, { stage: "extra" }); }, ALL);

	await js("asked.length = 0; return 1;");
	await p.run(`(openDealCard(${id}), document.querySelector("#nextStageBtn").click(), 1)`);
	await p.until(`state.data.deals.find((d) => d.id === ${id}).stage === "contacted"`);
	await js("await rest(200); return 1;");
	ok("власна дія: один запис і один короткий запит (листування картка читає сама)", JSON.stringify(await p.run('asked.filter((u) => !u.includes("conversations")).map((u) => u.replace(/\\?.*/, ""))')) === JSON.stringify(["/api/deals/" + id, "/api/poll"]), await p.run("asked"));
	await p.run('(document.querySelector("#modal").close(), 1)');

	/* Список, що ще в дорозі, не затирає новішої зміни */
	const amount = () => p.run(`state.data.deals.find((d) => d.id === ${id}).amount`);
	await s.api("PUT", "/api/deals/" + id, { amount: 111 });
	await js('hold("/api/deals?"); window.first = load(); await rest(400); return 1;');
	await s.api("PUT", "/api/deals/" + id, { amount: 222 });
	await js("window.second = refresh(); await rest(300); free(); await first; await second; return 1;");
	ok("перегони: старий список прийшов пізніше — зміна лишається", await amount() === 222, await amount());
	await js('hold("/api/poll?"); window.first = refresh(); await rest(200); return 1;');
	await s.api("PUT", "/api/deals/" + id, { amount: 333 });
	await js("window.second = refresh(); await rest(200); free(); await first; await second; return 1;");
	ok("перегони: дві дії поспіль — видно обидві", await amount() === 333, await amount());

	/* ---------- Фільтр за статусом, якого вже немає ---------- */
	await s.api("PUT", "/api/deals/" + id, { stage: "extra" });
	await js("await pollNewOrders(); return 1;");
	await p.go("deals");
	const rows = () => p.run('document.querySelectorAll("tr[data-open]").length');
	const filter = () => p.run('document.querySelector("[data-filter=\'deals.stage\']").value + "/" + state.f.deals.stage');
	await p.run('(() => { const f = document.querySelector("[data-filter=\'deals.stage\']"); f.value = "extra"; f.onchange(); return 1; })()');
	const picked = [await rows(), await filter()];
	await s.api("DELETE", "/api/stages/extra");
	await js("await pollNewOrders(); return 1;");
	ok("фільтр: статус видалено — знову «Усі», і замовлення видно", picked.join() === "1,extra/extra" && await rows() > 0 && await filter() === "all/all", [picked, await rows(), await filter()]);
	await p.run('(() => { const f = document.querySelector("[data-filter=\'deals.stage\']"); f.value = "contacted"; f.onchange(); return 1; })()');
	await s.api("PUT", "/api/settings", { stages: JSON.stringify(list.map((x) => x.key === "contacted" ? { ...x, menu: true } : x)) });
	await js("await pollNewOrders(); return 1;");
	ok("фільтр: статус винесли в меню — теж «Усі»", await rows() > 0 && await filter() === "all/all", [await rows(), await filter()]);

	/* ---------- Enter і хибні числа в картці ---------- */
	const row = await one("POST", "/api/deal_items", { deal_id: id, slug: "1", quantity: 1 });
	await js("await pollNewOrders(); return 1;");
	const enter = (v) => js(`openForm("contacts", state.data.contacts[0]); closeForm(); openDealCard(${id}); asked.length = 0;
		const q = document.querySelector('[data-item="${row.id}"]'); q.focus(); q.value = "${v}"; q.dispatchEvent(new Event("change", { bubbles: true })); document.querySelector("#form").requestSubmit(); await rest(400);
		return { open: document.querySelector("#modal").open, err: document.querySelector("#formErr").textContent, toast: document.body.innerText.includes("ціле число від 1"), asked: [...asked], now: document.querySelector('[data-item="${row.id}"]').value };`);
	const good = await enter(3);
	ok("Enter у кількості: збережено, картка відкрита, зайвих запитів немає", good.open && !good.err && good.now === "3" && good.asked.map((u) => u.replace(/\?.*/, "")).join() === "/api/deal_items/" + row.id + ",/api/poll", good);
	const half = await enter("1.5");
	ok("кількість 1,5: не збережено, стара на місці, причину видно", half.open && half.now === "3" && half.toast && !half.asked.length, half);
	await p.run('(document.querySelector("#modal").close(), 1)');
	await p.run('(openForm("deals", null), document.querySelector("#f_title").value = "Мінус", document.querySelector("#f_amount").value = "-100", document.querySelector("#form").requestSubmit(), 1)');
	ok("сума −100: форма лишається й каже чому", await p.until('/Сума — число від 0/.test(document.querySelector("#formErr").textContent)') && !(await s.rows("SELECT id FROM deals WHERE title = 'Мінус'")).length);
	await p.run('(document.querySelector("#modal").close(), 1)');

	/* ---------- Звіти ---------- */
	const orders = () => p.run('(state.report.data || { totals: {} }).totals.orders');
	const ready = "typeof viewReports === 'function' && state.report.data && !state.report.busy";
	const past = () => s.DB.prepare("UPDATE deals SET created_at = '2026-12-20 10:00:00'").run(); // годинник вкладки стоїть на 23.12.2026 (chrome.mjs)
	await past();
	await p.go("reports");
	await p.until(ready);
	const before = await orders();
	await p.go("deals");
	await s.api("POST", "/api/deals", { title: "Ще одне", amount: 5 });
	await past();
	await p.go("reports");
	await p.until(ready);
	ok("звіти: після повернення в розділ — свіжі числа", before > 0 && await orders() === before + 1, [before, await orders()]);
	await js(`hold("/api/reports?"); document.querySelector("[data-rep-preset='90d']").click(); await rest(100); document.querySelector("[data-rep-preset='7d']").click(); await rest(400); return 1;`);
	const shown = () => p.run('JSON.stringify([state.report.preset, state.report.data && state.report.data.from === state.report.from, state.report.busy])');
	const seven = await shown();
	await js("free(); await rest(300); return 1;");
	ok("звіти: пізня відповідь за 90 днів не стає під «7 днів»", seven === '["7d",true,false]' && await shown() === seven, [seven, await shown()]);
	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
	await p.tab.close();
} finally {
	await br.close();
}
console.log(result.bad ? `\nПомилок: ${result.bad}` : "\nУсе гаразд");
process.exit(result.bad ? 1 : 0);
