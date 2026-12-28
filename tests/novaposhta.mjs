/*
 * Нова Пошта в CRM у двох режимах NOVA_POSHTA (wrangler.jsonc).
 * "later" — Пізніше.: токена, створення ТТН, статусів і друку немає, а довідник адрес, отримувач замовлення й номер ТТН, внесений
 * руками, працюють і пишуться в базу. "on" — novaposhta-later.js і novaposhta-later.ui.js справні й чекають свого часу.
 * Там само — картка й форма замовлення: номер, збереження лише змінених полів, зміни з іншої вкладки, виправлення ТТН;
 * швидкі дії поспіль: недописане повідомлення, відповіді не в тому порядку, дзвінок про нове замовлення, дві розмови.
 * Справжній воркер і справжній index.html у Google Chrome (див. chrome.mjs); база — у памʼяті, Нова Пошта — підробка.
 *
 *   node tests/novaposhta.mjs
 */
import { net, ok, result, site, page, br } from "./crm-page.mjs";

/* Нова Пошта: довідник відповідає всім, решта — лише з токеном */
const asked = [];
const NP = {
	searchSettlements: [{ Addresses: [{ DeliveryCity: "city-1", MainDescription: "Умань", Present: "м. Умань, Черкаська обл." }] }],
	getWarehouses: [{ Ref: "wh-3", Description: "Відділення №3: вул. Тестова, 1", Number: "3", WarehouseStatus: "Working" }],
	getStreet: [{ Ref: "st-1", StreetsType: "вул.", Description: "Тестова" }],
	getStatusDocuments: [{ Number: "20450000000777", Status: "Прибув у відділення", StatusCode: "7" }],
	save: [{ Ref: "ref", IntDocNumber: "20450000000777", Cost: "50", ContactPerson: { data: [{ Ref: "person" }] } }],
};
net.other = async (url, init) => {
	if (url.host !== "api.novaposhta.ua") return null;
	const b = JSON.parse(init.body);
	asked.push(b.calledMethod + (b.apiKey ? "+токен" : ""));
	return Response.json({ success: true, data: NP[b.calledMethod] || [] });
};

try {
	/* ---------- Пізніше ---------- */
	{
		const s = await site("later"), id = s.deal.id;
		ok("later: адреса з кошика лишається в замовленні з кодами довідника", JSON.parse((await s.rows("SELECT delivery FROM deals"))[0].delivery).branchRef === "wh-3");
		const dirs = [await s.api("GET", "/api/np/cities?q=" + encodeURIComponent("Умань")), await s.api("GET", "/api/np/warehouses?city=city-1&q=3"), await s.api("GET", "/api/np/streets?city=city-1&q=" + encodeURIComponent("Тест"))];
		ok("later: міста, відділення й вулиці шукаються без токена", dirs[0].body.cities[0].ref === "city-1" && dirs[1].body.warehouses[0].ref === "wh-3" && dirs[2].body.streets[0].ref === "st-1", dirs);

		// Навіть токен, що вже є в базі, нічого не вмикає
		await s.api("PUT", "/api/settings", { np_token: "secret" });
		asked.length = 0;
		const off = [];
		for (const [m, p] of [["POST", "create"], ["POST", "track"], ["POST", "refresh"], ["POST", "sender"], ["POST", "check"], ["GET", "print?number=20450000000777"]]) off.push((await s.api(m, "/api/np/" + p, m === "POST" ? {} : undefined)).status);
		ok("later: створення, статуси, відправник, перевірка й друк — 404", off.every((x) => x === 404), off);

		const p = await page(s);
		ok("later: файл «Пізніше» не завантажено", await p.run('npLater === null && !document.querySelector("script[src]")'));
		const set = await p.go("settings");
		ok("later: у «Налаштуваннях» — позначка «Пізніше» замість токена й відправника", /Нова Пошта[\s\S]*Пізніше/i.test(set) && !/Автостатус за ТТН|проблеми з посилками/.test(set) && await p.run('!document.querySelector("#npTokenInput, #npSenderCity")'), set.slice(0, 900));
		ok("later: у порожніх «Посилках» про токен не згадано", /Немає посилок/.test(await p.go("shipments")) && !/токен/i.test(await p.go("shipments")));

		await p.run(`(openDealCard(${id}), document.querySelector("#npOpenBtn").click(), 1)`);
		const win = await p.run('({ text: document.querySelector("#npModal").innerText, tabs: document.querySelectorAll("[data-npmode]").length, buttons: [...document.querySelectorAll("#npModal footer button")].map((b) => b.textContent) })');
		ok("later: у вікні посилки — лише номер і адреса, вибір покупця видно", /Покупець обрав: .*Умань/.test(win.text) && !win.tabs && win.buttons.join() === "Закрити,Зберегти", win);
		await p.run('(document.querySelector("#npNumber").value = "20450000000777", document.querySelector("#npCity").value = "Умань", document.querySelector("#npSaveBtn").click(), 1)');
		const saved = await p.until("state.data.shipments.length === 1 && !document.querySelector('#npModal').open");
		const row = (await s.rows("SELECT deal_id, number, city, status_code FROM shipments"))[0];
		ok("later: номер ТТН, внесений руками, — у базі біля замовлення", saved && row && row.deal_id === id && row.number === "20450000000777" && row.city === "Умань" && row.status_code === null, row);
		ok("later: у картці замовлення номер є, друку немає", await p.run('/20450000000777/.test(document.querySelector("#fields").innerText) && !document.querySelector("a[href*=print]")'));
		await p.run('(document.querySelector("#modal").close(), 1)');
		ok("later: у «Посилках» рядок є, порожнього меню й «Оновити всі» немає", /20450000000777/.test(await p.go("shipments")) && await p.run('!document.querySelector("#view .dots, [data-np-refresh-all]")'));

		await p.run(`(openRecipient(${id}), document.querySelector("#rc_city").focus(), document.querySelector("#rc_city").value = "Ума", document.querySelector("#rc_city").oninput(), 1)`);
		ok("later: «Доставка → Змінити» підказує місто з довідника", await p.until('/Черкаська/.test(document.querySelector("#rc_cityList").innerText)'));

		await s.cron();
		const token = asked.filter((x) => x.includes("токен") || x === "getStatusDocuments");
		ok("later: із токеном Нову Пошту ніхто не питав, і cron теж", asked.length > 0 && !token.length, asked);
		ok("later: помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
		await p.tab.close();
	}

	/* ---------- Картка, форма й зміни з іншої вкладки ---------- */
	{
		const s = await site("later"), id = s.deal.id;
		for (let i = 0; i < 4; i++) await s.api("POST", "/api/deals", { title: "Інше", amount: 10 + id });
		await s.api("POST", "/api/products", { slug: "7", name: "Фара" });
		const p = await page(s);
		const put = (o) => s.api("PUT", "/api/deals/" + id, o), deal = async () => (await s.rows("SELECT stage, amount, notes FROM deals WHERE id = " + id))[0];
		await p.go("deals");
		ok("форма: номер замовлення видно в списку, а «№" + id + "» знаходить лише його", await p.run(`(() => { const q = (v) => { const e = document.querySelector("#q"); e.value = v; e.oninput({ target: e }); return [...document.querySelectorAll("tr[data-open]")].map((r) => Number(r.dataset.open)); };
			const one = q("№${id}"), many = q("${id}"), text = document.querySelector("tr[data-open] td").innerText; q(""); return one.join() === "${id}" && many[0] === ${id} && text === "${id}"; })()`));

		await p.run(`(openForm("deals", state.data.deals.find((d) => d.id === ${id})), 1)`);
		await put({ stage: "contacted", amount: 700 }); // інша вкладка
		await p.run('(document.querySelector("#f_notes").value = "Подзвонити", document.querySelector("#saveBtn").click(), 1)');
		ok("форма: правка нотатки не повертає старий статус і суму", await p.until("!document.querySelector('#modal').open") && JSON.stringify(await deal()) === JSON.stringify({ stage: "contacted", amount: 700, notes: "Подзвонити" }), await deal());

		await p.run("load().then(() => 1)");
		await p.run(`(openDealCard(${id}), 1)`);
		await put({ amount: 650 });
		await p.run("pollNewOrders().then(() => 1)");
		ok("картка: зміну з іншої вкладки видно і в списку, і у відкритій картці", await p.run(`state.data.deals.find((d) => d.id === ${id}).amount === 650 && /650/.test(document.querySelector("#fields").innerText) && /№${id}/.test(document.querySelector("#formTitle").textContent)`));
		await p.run('(() => { const e = document.querySelector("#itemProduct"); e.value = "Фа"; e.dispatchEvent(new Event("input", { bubbles: true })); return 1; })()');
		await put({ amount: 640 });
		await p.run("pollNewOrders().then(() => 1)");
		ok("картка: набране в ній фонове оновлення не стирає", await p.run('document.querySelector("#itemProduct").value === "Фа"'));

		const ttn = async (number, second) => {
			await p.run(`(openNpModal(${id}), document.querySelector("#npNumber").value = "${number}", ${second ? 'document.querySelector("#npSecond").checked = true' : 0}, document.querySelector("#npSaveBtn").click(), 1)`);
			await p.until('!document.querySelector("#npModal").open || document.querySelector("#npErr").textContent');
			return (await s.rows("SELECT number FROM shipments ORDER BY id")).map((r) => r.number).join();
		};
		ok("ТТН: хибний номер не збережено, причину видно", await ttn("2045000000") === "" && await p.run('/14 цифр/.test(document.querySelector("#npErr").textContent)'));
		ok("ТТН: номер із пробілами", await ttn("2045 0000 0000 01") === "20450000000001");
		ok("ТТН: інший номер виправляє посилку", await ttn("20450000000002") === "20450000000002");
		ok("ТТН: «ще одна посилка» додає другу", await ttn("20450000000003", true) === "20450000000002,20450000000003");

		/* Інший перевізник: кого обрав покупець, той і стоїть; свою назву вписують руками, і далі вона в списку */
		const d = (await s.api("POST", "/api/deals", { title: "Двигун", amount: 10, delivery: { name: "Олег", type: "carrier", method: "Delivery — склад", city: "Полтава", branch: "Склад №2" } })).body.id;
		await p.run("load().then(() => 1)");
		const win = (x) => p.run(`(openNpModal(${x}), { v: document.querySelector("#npCarrier").value, own: document.querySelector("#npCarrierOwn").style.display, list: [...document.querySelectorAll("#npCarrier option")].map((o) => o.textContent), hint: document.querySelector("#npNumber").placeholder, to: document.querySelector("#npWarehouse").value })`);
		const first = await win(d);
		ok("перевізник: Delivery із замовлення вже обрано, склад підставлено", first.v === "Delivery" && first.own === "none" && first.hint === "Номер накладної" && first.to === "Склад №2", first);
		ok("перевізник: у замовленні з Новою Поштою — Нова Пошта", (await win(id)).v === "");
		const send = async (x, carrier, number, name = "") => {
			await win(x);
			await p.run(`(() => { const c = document.querySelector("#npCarrier"); c.value = ${JSON.stringify(carrier)}; c.onchange(); document.querySelector("#npCarrierName").value = ${JSON.stringify(name)}; document.querySelector("#npNumber").value = ${JSON.stringify(number)}; const two = document.querySelector("#npSecond"); if (two) two.checked = true; document.querySelector("#npSaveBtn").click(); return 1; })()`);
			await p.until('!document.querySelector("#npModal").open || document.querySelector("#npErr").textContent');
			return (await s.rows("SELECT number, carrier FROM shipments WHERE deal_id = " + x + " ORDER BY id DESC LIMIT 1"))[0];
		};
		ok("перевізник: «Інший…» без назви не зберігається", !(await send(d, "*", "555-1")) && await p.run('/назву перевізника/.test(document.querySelector("#npErr").textContent) && document.querySelector("#npCarrierOwn").style.display === ""'));
		const delivery = await send(d, "Delivery", "0012345678"), own = await send(d, "*", "АБ-55", "Автолюкс");
		ok("перевізник: Delivery і вписаний руками — у базі", delivery?.carrier === "Delivery" && delivery.number === "0012345678" && own?.carrier === "Автолюкс", [delivery, own]);
		ok("перевізник: у картці він біля номера", await p.run(`(openDealCard(${d}), /0012345678[^]*Delivery/.test(document.querySelector("#fields").innerText) && /АБ-55[^]*Автолюкс/.test(document.querySelector("#fields").innerText))`));
		const next = await win(id);
		ok("перевізник: вписаний раз — далі в списку", next.list.includes("Автолюкс"), next.list);
		const again = await win(d);
		ok("перевізник: збережена посилка відкривається зі своїм", again.v === "Автолюкс", again);
		await p.run('(document.querySelector("#npModal").close(), document.querySelector("#modal").close(), 1)');
		ok("перевізник: видно в «Посилках»", /0012345678 · Delivery/.test(await p.go("shipments")));
		const text = await p.run(`(() => { const deal = state.data.deals.find((x) => x.id === ${d}), np = state.data.deals.find((x) => x.id === ${id}), t = msgTemplates().find((x) => x.text.includes("{ttn}")).text; return [fillTemplate(t, deal), fillTemplate(t, np), fillTemplate("{carrier} {ttn}", np)]; })()`);
		ok("готовий текст із ТТН: про перевізника посилки, а не про Нову Пошту", /Автолюкс[^]*АБ-55/.test(text[0]) && !/Нов\S+ Пошт|novaposhta/i.test(text[0]) && /Новою Поштою/.test(text[1]) && /^Нова Пошта 2045/.test(text[2]), text);
		ok("картка: помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
		await p.tab.close();
	}

	/* ---------- Швидкі дії поспіль ---------- */
	{
		const s = await site("later"), id = s.deal.id;
		await s.api("POST", "/api/products", { slug: "7", name: "Фара", price_minor: 100, stock: 5 });
		const item = (await s.api("POST", "/api/deal_items", { deal_id: id, slug: "7", quantity: 1 })).body.id;
		const other = (await s.api("POST", "/api/deals", { title: "Інше", amount: 10 })).body.id;
		await s.DB.batch(["INSERT INTO conversations (id, channel, external_id, name) VALUES (1, 'telegram', '101', 'Перша'), (2, 'telegram', '102', 'Друга')",
			"INSERT INTO messages (conversation_id, direction, text) VALUES (1, 'in', 'текст-першої'), (2, 'in', 'текст-другої')", "UPDATE deals SET conversation_id = 1 WHERE id = " + id].map((q) => s.DB.prepare(q)));
		const p = await page(s), js = (code) => p.run(`(async () => { ${code} })()`), text = (sel) => p.run(`document.querySelector("${sel}").innerText`);
		// hold(частина адреси) — відповідь уже є, але дійде до сторінки лише після free()
		await js(`window.dings = 0; playDrop = () => { dings++; };
			const real = window.fetch; let held = null;
			window.hold = (part) => { let go; held = { part, gate: new Promise((r) => { go = r; }) }; window.free = go; };
			window.fetch = async (u, o) => { const h = held && String(u).includes(held.part) ? held : null; if (h) held = null; const r = await real(u, o); if (h) await h.gate; return r; };
			window.rest = (ms) => new Promise((r) => setTimeout(r, ms)); return 1;`);

		await p.run(`(openDealCard(${id}), 1)`);
		await p.until('document.querySelector("#dcText")');
		const draft = () => p.run('(() => { const t = document.querySelector("#dcText"); return t && [t.value, document.activeElement === t, t.selectionStart]; })()');
		const type = (v) => js(`const t = document.querySelector("#dcText"); t.focus(); t.value = "${v}"; t.setSelectionRange(3, 3); t.dispatchEvent(new Event("input", { bubbles: true })); return 1;`);
		await type("Добрий день");
		await js(`const q = document.querySelector('[data-item="${item}"]'); q.value = 2; q.onchange(); return 1;`);
		await p.until(`state.data.deal_items.find((i) => i.id === ${item}).quantity === 2 && document.querySelector('[data-item="${item}"]').defaultValue === "2"`);
		await js("await rest(400); return 1;");
		ok("картка: недописане повідомлення й курсор лишаються після зміни кількості", JSON.stringify(await draft()) === '["Добрий день",true,3]', await draft());
		await p.run('(document.querySelector("#nextStageBtn").click(), 1)');
		await p.until(`state.data.deals.find((d) => d.id === ${id}).stage === "contacted"`);
		await js("await rest(400); return 1;");
		ok("картка: і після зміни статусу", (await draft())[0] === "Добрий день", await draft());
		await js(`openDealCard(${other}); await rest(400); return 1;`);
		const alien = await draft();
		ok("картка: в інше замовлення недописане не переходить", !alien || alien[0] === "", alien);
		await p.run('(document.querySelector("#modal").close(), 1)');

		const amount = () => p.run(`state.data.deals.find((d) => d.id === ${id}).amount`);
		await s.api("PUT", "/api/deals/" + id, { amount: 111 });
		await js('hold("/api/deals?"); window.first = load(); await rest(500); return 1;');
		await s.api("PUT", "/api/deals/" + id, { amount: 222 });
		await js("await load(); free(); await first; return 1;");
		ok("два оновлення поспіль: пізня відповідь першого не повертає старі дані", await amount() === 222, await amount());

		const bell = () => p.run("[dings, state.newOrders, document.title.slice(0, 4)]");
		await js("dings = 0; clearNewOrders(); return 1;");
		await s.api("POST", "/api/deals", { title: "З сайту", amount: 5 });
		await js("await load(); await pollNewOrders(); return 1;");
		ok("нове замовлення, помічене після власної дії: звук і позначка, один раз", JSON.stringify(await bell()) === '[1,1,"(1) "]', await bell());
		await js(`dings = 0; clearNewOrders(); openForm("deals", null); document.querySelector("#f_title").value = "Своє"; document.querySelector("#saveBtn").click(); return 1;`);
		await p.until('/Своє/.test(document.querySelector("#modal").innerText) && currentDealId');
		await js("await pollNewOrders(); document.querySelector('#modal').close(); return 1;");
		ok("власне замовлення — без звуку й позначки", (await bell()).slice(0, 2).join() === "0,0", await bell());
		await js('Object.defineProperty(document, "hidden", { get: () => window.away, configurable: true }); window.away = true; return 1;');
		await s.api("POST", "/api/deals", { title: "Уночі", amount: 5 });
		const seen = () => p.run('state.data.deals.some((d) => d.title === "Уночі")');
		await js("await pollNewOrders(); return 1;");
		ok("згорнута вкладка: звук і лічильник у заголовку є, списки не перечитано", JSON.stringify(await bell()) === '[1,1,"(1) "]' && !await seen(), await bell());
		await js("window.away = false; await pollNewOrders(); return 1;");
		ok("вкладку відкрили: замовлення в списку, вдруге не дзвонить", await seen() && (await bell())[0] === 1, await bell());

		await p.go("messages");
		await p.until("state.conv.loaded");
		await js('hold("/api/conversations/1"); window.one = openConversation(1); await rest(200); return 1;');
		await js('document.querySelector("#convText").value = "для першої"; document.querySelector("#convText").oninput(); window.two = openConversation(2); return 1;');
		ok("дві розмови: набране для першої в другу не переходить", await p.run('document.querySelector("#convText").value') === "");
		await js("await two; free(); await one; return 1;");
		ok("дві розмови: під шапкою другої — її повідомлення", /Друга/.test(await text("#convHead")) && /текст-другої/.test(await text("#convMsgs")) && !/текст-першої/.test(await text("#convMsgs")), [await text("#convHead"), await text("#convMsgs")]);

		await s.api("POST", "/api/shipments", { deal_id: id, number: "20450000000091", city: "Умань" });
		const where = async () => (await s.rows("SELECT deal_id, city FROM shipments"))[0];
		const move = async (answer) => {
			await js(`openNpModal(${other}); document.querySelector("#npNumber").value = "20450000000091"; document.querySelector("#npSaveBtn").click(); return 1;`);
			if (!await p.until('document.querySelector("dialog.ask")')) return "питання немає";
			await p.run(`(document.querySelector('dialog.ask button[value="${answer}"]').click(), 1)`);
			await js("await rest(500); return 1;");
		};
		const no = await move("");
		ok("ТТН іншого замовлення: «Скасувати» нічого не міняє", !no && (await where()).deal_id === id, [no, await where()]);
		await p.run('(document.querySelector("#npModal").close(), 1)');
		await move("1");
		ok("ТТН іншого замовлення: після згоди переходить разом з адресою", JSON.stringify(await where()) === JSON.stringify({ deal_id: other, city: "Умань" }), await where());
		ok("швидкі дії: помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
		await p.tab.close();
	}

	/* ---------- Увімкнено ---------- */
	{
		const s = await site("on"), id = s.deal.id;
		await s.api("PUT", "/api/settings", { np_token: "secret", np_sender: JSON.stringify({ city_ref: "c", warehouse_ref: "w", counterparty_ref: "p", contact_ref: "k", phone: "0671112233" }) });
		const p = await page(s);
		const set = await p.go("settings");
		ok("on: токен, відправник і перемикачі — у «Налаштуваннях»", await p.run('!!document.querySelector("#npTokenInput") && !!document.querySelector("#npSenderCity") && !!document.querySelector("[data-setting=np_auto_stage]")') && /Автостатус за ТТН/.test(set) && !/Пізніше/.test(set));
		await p.run('(document.querySelector("#npTokenCheck").click(), 1)');
		ok("on: «Перевірити» питає Нову Пошту", await p.until('document.querySelector("#npTokenMsg").textContent === "Токен дійсний."'));
		await p.run(`(openDealCard(${id}), document.querySelector("#npOpenBtn").click(), 1)`);
		ok("on: отримувача й відділення підставлено із замовлення", await p.until('document.querySelector("#npLastName").value === "Коваль" && /№3/.test(document.querySelector("#npRecWarehouse").value) && !document.querySelector("#npRecWarehouseList").innerHTML'));
		await p.run('(document.querySelector("#npCreateBtn").click(), 1)');
		const made = await p.until("state.data.shipments.length === 1 && !document.querySelector('#npModal').open");
		const row = (await s.rows("SELECT deal_id, number, status_code, warehouse FROM shipments"))[0];
		ok("on: ТТН створено й записано зі статусом", made && row && row.deal_id === id && row.number === "20450000000777" && row.status_code === "7", [row, await p.run('document.querySelector("#npErr").textContent')]);
		ok("on: друк — у картці замовлення", await p.run('document.querySelectorAll("#fields a[href*=print]").length === 2'));
		await p.run('(document.querySelector("#modal").close(), 1)');
		await p.go("shipments");
		ok("on: «Оновити статус» і «Оновити всі» — у «Посилках»", await p.run('!!document.querySelector("[data-np-refresh]") && !!document.querySelector("[data-np-refresh-all]")'));
		NP.getStatusDocuments[0] = { Number: "20450000000777", Status: "Отримано", StatusCode: "9" };
		await s.cron();
		ok("on: cron оновлює статус посилки й замовлення", (await s.rows("SELECT status_code FROM shipments"))[0].status_code === "9" && (await s.rows("SELECT stage FROM deals"))[0].stage === "won", await s.rows("SELECT stage FROM deals"));
		ok("on: помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
		await p.tab.close();
	}
} finally {
	await br.close();
}
console.log(result.bad ? `\nПомилок: ${result.bad}` : "\nУсе гаразд");
process.exit(result.bad ? 1 : 0);
