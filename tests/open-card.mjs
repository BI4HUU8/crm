/*
 * Мовчазні втрати: фото з картки, підтверджене, доки йде текст; вписаний, але не доданий товар; адреса без способу доставки; готовий текст без імені.
 * І те, що міняється деінде, доки картка чи «Налаштування» відкриті: видалене замовлення, статуси; збій лічильників і журналу; підказки міст після Tab.
 *   node tests/open-card.mjs
 */
import { site, page, tools, br, net, ok, result } from "./crm-page.mjs";

const sent = [];
const CITY = { Present: "м. Львів, Львівська обл.", MainDescription: "Львів", Area: "Львівська", DeliveryCity: "c9", Ref: "c9" };
net.other = (url) => {
	if (url.host.includes("novaposhta")) return Response.json({ success: true, data: [{ TotalCount: 2, Addresses: [CITY, { ...CITY, Present: "с. Львівка, Київська обл.", DeliveryCity: "c8", Ref: "c8" }] }] });
	if (url.host !== "api.telegram.org") return null;
	sent.push(url.pathname.split("/").pop());
	return Response.json({ ok: true, result: { message_id: sent.length, username: "bot" } });
};

try {
	const s = await site("later"), make = async (path, body) => (await s.api("POST", "/api/" + path, body)).body, put = (path, body) => s.api("PUT", "/api/" + path, body);
	const a = s.deal.id;
	await put("settings", { tgc_token: "1:x" });
	await make("products", { name: "Лампа", slug: "L1", price_minor: 10000, stock: 50, track: 1 });
	await s.rows(`INSERT INTO conversations (id, channel, external_id, name, last_message, last_at, unread, contact_id) VALUES (11, 'telegram', '1011', 'Оля', 'п', '2026-12-23 09:05:00', 0, ${s.deal.contact_id})`);
	const p = await page(s), js = await tools(p);
	const mouse = async (q) => {
		const [x, y] = await js(`const el = one('${q}'); el.scrollIntoView({ block: "center" }); await rest(50); const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`);
		for (const type of ["mousePressed", "mouseReleased"]) await p.tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
	};
	const key = async (k, code) => { for (const type of ["keyDown", "keyUp"]) await p.tab.send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: code }); };
	await js(`window.card = async (id) => { openDealCard(id); await till(() => dealChat.deal === id); await rest(150); }; window.calm = () => document.querySelectorAll(".toast").forEach((t) => t.remove());
		window.goods = () => ["#itemProduct", "#itemQty", "#itemPrice"].map((q) => one(q)?.value); window.fillGoods = () => { put("#itemProduct", "Лампа · ID L1"); put("#itemQty", "3"); };
		window.addPhoto = async () => { const cv = document.createElement("canvas"); cv.width = cv.height = 20; const blob = await new Promise((r) => cv.toBlob(r)), dt = new DataTransfer();
			dt.items.add(new File([blob], "a.png", { type: "image/png" })); one("#dcFile").files = dt.files; one("#dcFile").dispatchEvent(new Event("change")); }; return 1`);
	const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);

	/* Фото й текст із картки */
	same("фото, підтверджене, доки йде текст, надсилається слідом", await js(`await card(${a}); await till(() => one("#dcText")); lag = 400; const was = posts; put("#dcText", "ось фото"); await addPhoto(); one("#dcSend").click();
		await till(() => one("dialog.ask")); one("dialog.ask .primary").click(); await till(() => posts - was === 2 && !dealChat.sending); lag = 5; await rest(100); return [posts - was, text("#dcErr"), toasts(), one("#dcSend").disabled, one("#dcText").value]`), [2, "", [], false, ""]);
	same("… саме в такому порядку", sent.filter((m) => m.startsWith("send")), ["sendMessage", "sendPhoto"]);
	same("… а двічі натиснутий Ctrl+Enter — одне повідомлення", await js(`const was = posts; lag = 200; put("#dcText", "раз"); sendDealChat({ text: "раз" }); sendDealChat({ text: "раз" }); await rest(700); lag = 5; return posts - was`), 1);
	same("… текст не пішов — фото йде однаково, а про текст сказано", await js(`const was = posts; lag = 300; lose = "POST /api/conversations/"; put("#dcText", "загублене"); await addPhoto(); one("#dcSend").click();
		await till(() => one("dialog.ask")); one("dialog.ask .primary").click(); await till(() => posts - was === 2 && !dealChat.sending); lag = 5; await rest(150); return [posts - was, one("#dcText").value, text("#dcErr") !== ""]`), [2, "загублене", true]);
	await js(`put("#dcText", ""); closeForm(); return 1`);

	/* Готовий текст без імені */
	const nameless = await make("deals", { title: "Без клієнта", amount: 10 });
	same("готовий текст без імені: речення починається зі слова, а не з коми", await js(`await load(); const d = state.data.deals.find((x) => x.id === ${nameless.id});
		return ["{name}, дякуємо за №{order}!", "Добрий день, {name}! Ваше №{order}", "Добрий день!\\n{name}, ваше замовлення готове", "Вітаємо {name}!", "👋 {name}! їдемо", "Замовлення №{order}, {name}, готове"].map((t) => fillTemplate(t, d))`),
		[`Дякуємо за №${nameless.id}!`, `Добрий день! Ваше №${nameless.id}`, "Добрий день!\nВаше замовлення готове", "Вітаємо!", "👋 Їдемо", `Замовлення №${nameless.id}, готове`]);
	same("… а з імʼям — як написано", await js(`return fillTemplate("{name}, дякуємо!", state.data.deals.find((x) => x.id === ${a}))`), "Оля, дякуємо!");

	/* Вписаний, але ще не доданий товар */
	const task = await make("activities", { subject: "Подзвонити", deal_id: a, type: "task" });
	await js(`await pollNewOrders(); return 1`);
	for (const [name, button] of [["«+ Створити завдання»", "#createTaskBtn"], ["«Змінити»", "#recipientBtn"], ["«Клієнт»", "#clientBtn"], ["завдання", `[data-card-task="${task.id}"]`]])
		same("вписаний товар чекає в картці: " + name, await js(`await card(${a}); fillGoods(); const was = goods(); one('${button}').click(); await rest(100); const away = [!!one("#itemProduct"), unsavedWork()]; one("#closeX").click(); await rest(100);
			const back = goods(); one("#itemProduct").value = ""; one("#itemQty").value = "1"; one("#itemPrice").value = ""; closeForm(); return [away, was[0], String(back) === String(was)]`), [[false, true], "Лампа · ID L1", true]);
	same("… і коли форму зберегли", await js(`await card(${a}); fillGoods(); one("#recipientBtn").click(); put("#rc_phone", "0507776655"); one("#saveBtn").click(); await till(() => one("#itemProduct")); await rest(100); return [goods()[0], goods()[1], unsavedWork()]`), ["Лампа · ID L1", "3", true]);
	same("… а доданий, доки форма відкрита, удруге не пропонується", await js(`lag = 200; one("#itemAdd").click(); one("#recipientBtn").click(); await till(() => state.data.deal_items.some((i) => i.deal_id === ${a})); await rest(300); lag = 5; one("#closeX").click(); await rest(150);
		const r = [goods(), state.data.deal_items.filter((i) => i.deal_id === ${a}).length, unsavedWork()]; closeForm(); return r`), [["", "1", ""], 1, false]);

	/* Відкрита картка й чужі зміни */
	const stage = (list, label) => list.find((x) => x.label === label).key;
	await js(`await card(${a}); return 1`);
	const extra = stage((await make("stages", { label: "Чекає оплати", menu: false, closed: false })).stages, "Чекає оплати");
	await put("stages/contacted", { label: "Розмова", menu: false, closed: false });
	same("статус додали й перейменували деінде — у відкритій картці вже нові", await js(`await pollNewOrders(); await rest(100); const all = [...one("#cardStage").options].map((o) => o.textContent); return [all.includes("Чекає оплати"), all.includes("Розмова"), one("#nextStageBtn").textContent]`), [true, true, "→ Розмова"]);
	await s.api("DELETE", "/api/stages/contacted");
	same("… наступний видалили — «→» веде далі, а не в нього", await js(`await pollNewOrders(); await rest(100); const to = one("#nextStageBtn").dataset.nextStage; one("#nextStageBtn").click(); await rest(200); return [to !== "contacted", state.data.deals.find((d) => d.id === ${a}).stage === to, text("#formErr")]`), [true, true, ""]);
	await js(`closeForm(); return 1`);
	const gone = await make("deals", { title: "Зникне", amount: 7 }), extraClient = await make("contacts", { first_name: "Тимчасовий" });
	await js(`await pollNewOrders(); await card(${gone.id}); calm(); return 1`);
	await s.api("DELETE", "/api/deals/" + gone.id);
	await s.api("DELETE", "/api/contacts/" + extraClient.id);
	same("замовлення видалили разом із контактом — картка закривається й каже чому", await js(`await pollNewOrders(); await rest(100); return [one("#modal").open, toasts()]`), [false, [`Замовлення №${gone.id} видалено в іншій вкладці`]]);
	same("… а те, що лише не вмістилося в список, — ні", await js(`calm(); await card(${a}); state.data.deals = state.data.deals.filter((d) => d.id !== ${a}); await checkOpenDeals(); const r = [one("#modal").open, toasts()]; closeForm(); await load(); return r`), [true, []]);

	/* «Налаштування» */
	await js(`openTab("settings"); one('[data-stage-edit="${extra}"]').click(); openTab("deals"); return 1`);
	await s.api("DELETE", "/api/stages/" + extra);
	same("статус, який редагували, видалили деінде — «+ Додати статус» на місці", await js(`await pollNewOrders(); openTab("settings"); return [!!one("[data-stage-add]"), !!one("[data-stage-edit-row]")]`), [true, false]);
	same("журнал не завантажився — сказано про це, а не «Записів ще немає»", await js(`calm(); broken = "GET /api/audit"; one('[data-fold="audit"]').open = true; await till(() => one("#auditRetry")); const r = text("#auditBox"); broken = ""; one("#auditRetry").click();
		return [r.replace(/\\s+/g, " ").trim(), await till(() => one("#auditBox tbody tr")), !!one("#auditRetry")]`), ["Журнал не завантажено: збій бази. Повторити", true, false]);
	await put("settings", { services: "1" });
	same("журнал називає налаштування тими словами, що на екрані", await js(`openTab("deals"); await load(); openTab("settings"); const keys = new Set([...Object.keys(SETTING_FIELDS), ...[...document.querySelectorAll("[data-setting], [data-setting-value]")].map((el) => el.dataset.setting || el.dataset.settingValue),
		...[...document.querySelectorAll("[id^=svcSet_]")].map((el) => el.id.replace("svcSet_", "services_")), "services_pay_days", "services_deadline_days", "np_auto_stage", "tg_notify_np", "tg_notify_np_bad", "tg_token", "tgc_token", "ig_token", "ig_app_secret", "np_token"]);
		return [keys.size > 30, [...keys].filter((k) => auditChange("settings", k, null) === k)]`), [true, []]);

	/* Підказки міст */
	await js(`openTab("deals"); openRecipient(${a}); one("#rc_city").focus(); put("#rc_city", "Льв"); await till(() => one("#rc_cityList [data-i]")); return 1`);
	await key("Tab", 9);
	same("підказки міст після Tab ховаються, а курсор — у наступному полі", await js(`await rest(50); return [document.activeElement.id, text("#rc_cityList")]`), ["rc_branch", ""]);
	same("… і запізніла відповідь їх не покаже", await js(`one("#rc_city").focus(); put("#rc_city", "Льві"); one("#rc_branch").focus(); await rest(700); return text("#rc_cityList")`), "");
	await js(`one("#rc_city").focus(); put("#rc_city", "Льв"); await till(() => one("#rc_cityList [data-i]")); return 1`);
	await mouse('#rc_cityList [data-i="1"]');
	same("… а мишею місто обирається, як і раніше", await js(`await rest(100); const r = [one("#rc_city").value, text("#rc_cityList")]; closeForm(); return r`), ["с. Львівка, Київська обл.", ""]);

	/* Адреса, для якої в способу доставки поля немає */
	const who = { name: "Оля Коваль", phone: "0501112233" };
	for (const [name, delivery, want] of [["без способу", { address: "вул. Тестова, 5" }, { address: "вул. Тестова, 5" }], ["без способу, з містом", { city: "Київ", address: "вул. Тестова, 5" }, { city: "Київ", address: "вул. Тестова, 5" }],
		["інший перевізник", { type: "carrier", method: "Meest — адресна", city: "Київ", address: "вул. Тестова, 5" }, { type: "carrier", method: "Meest — адресна", city: "Київ", address: "вул. Тестова, 5" }],
		["курʼєр", { type: "np_courier", method: "Курʼєр", city: "Київ", street: "Тестова", building: "5", address: "Тестова, буд. 5" }, { type: "np_courier", city: "Київ", street: "Тестова", building: "5", address: "Тестова, буд. 5" }]]) {
		const d = await make("deals", { title: "Адреса", amount: 5, delivery: { ...who, ...delivery } });
		await js(`await pollNewOrders(); openRecipient(${d.id}); put("#rc_phone", "0509998877"); one("#saveBtn").click(); await till(() => one("#form").classList.contains("detail")); await rest(50); closeForm(); return 1`);
		const saved = JSON.parse((await s.rows("SELECT delivery FROM deals WHERE id = " + d.id))[0].delivery);
		ok("змінили лише телефон — адреса лишилась: " + name, saved.phone === "0509998877" && Object.entries(want).every(([k, v]) => saved[k] === v), saved);
	}
	const empty = await make("deals", { title: "Курʼєр без адреси", amount: 5, contact_id: s.deal.contact_id, delivery: { ...who, type: "np_courier", method: "Курʼєр" } });
	same("… а зайвого поля з адресою контакта не зʼявляється", await js(`await pollNewOrders(); openRecipient(${empty.id}); const r = ["branch", "address"].map((k) => one('[data-rc="' + k + '"]').style.display); closeForm(); return r`), ["none", "none"]);
	ok("на сторінці немає винятків", !p.tab.errors.length, p.tab.errors);

	/* Під час відкриття база не віддала лічильників */
	const s2 = await site("later");
	for (let i = 0; i < 4; i++) await s2.api("POST", "/api/deals", { title: "Старе " + i, amount: 10 });
	let broke = true;
	const p2 = await page({ ...s2, call: async (method, path, body) => {
		const r = await s2.call(method, path, body);
		return broke && path.startsWith("/api/shell") ? { ...r, body: JSON.stringify({ ...JSON.parse(r.body), stats: {}, schema_error: "D1_ERROR" }) } : r;
	} }), js2 = await tools(p2);
	broke = false;
	same("лічильники не прочитались — давні замовлення не стають новими", await js2(`window.dings = 0; playDrop = () => { dings++; }; await pollNewOrders(); return [state.newOrders, dings, document.title.startsWith("("), state.lastDealId]`), [0, 0, false, 5]);
	await s2.api("POST", "/api/deals", { title: "Справді нове", amount: 10 });
	same("… а справді нове — дзвонить", await js2(`await pollNewOrders(); return [state.newOrders, dings]`), [1, 1]);
	ok("… і винятків немає", !p2.tab.errors.length, p2.tab.errors);
} finally { await br.close(); }
process.exit(result.bad ? 1 : 0);
