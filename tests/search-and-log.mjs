/*
 * Стерте в журналі дій; спосіб доставки без типу у вікні отримувача; «Налаштування» після повного перечитування;
 * пошук замовлень за способом доставки й перевізником, завдань — за датою; бот без токена; «Нова Пошта» у виборі перевізника; копійки в сумі.
 *   node tests/search-and-log.mjs
 */
import { site, page, tools, br, net, ok, result } from "./crm-page.mjs";

net.other = (url) => url.host === "api.telegram.org" ? Response.json({ ok: true, result: { username: "bot" } }) : null;

try {
	const s = await site("later"), make = async (path, body) => (await s.api("POST", "/api/" + path, body)).body, put = (path, body) => s.api("PUT", "/api/" + path, body);
	const a = s.deal.id, client = s.deal.contact_id;
	const p = await page(s), js = await tools(p);
	const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);
	const shut = `document.querySelectorAll("dialog[open]").forEach((d) => d.close()); await rest(60);`;
	const order = async (d) => { const { id } = await make("deals", { title: "Т", amount: 10, contact_id: client, ...d }); await js(`await pollNewOrders(); return 1`); return id; };
	const dealRow = async (id) => { const [r] = await s.rows("SELECT amount, notes, delivery FROM deals WHERE id = " + id); return { ...r, delivery: JSON.parse(r.delivery || "{}") }; };

	/* Журнал */
	const log = async (n) => js(`return ${JSON.stringify((await s.api("GET", "/api/audit")).body.slice(0, n))}.map((r) => { const t = document.createElement("table"); t.innerHTML = auditRow(r); return t.querySelector(".audit-ch").textContent; })`);
	const task = await make("activities", { subject: "Подзвонити", type: "task" });
	await put("activities/" + task.id, { due_date: "2026-12-31", contact_id: client });
	await put("activities/" + task.id, { due_date: "2026-12-30" });
	await put("activities/" + task.id, { due_date: "", contact_id: null });
	same("журнал: вписане, змінене й стерте — різні записи", await log(3), [`Контакт: №${client} → порожньо; Термін: 30.12.2026 → порожньо`, "Термін: 31.12.2026 → 30.12.2026", `Контакт: №${client}; Термін: 31.12.2026`]);
	await put("deals/" + a, { payment_method: "Готівка" });
	await put("deals/" + a, { payment_method: "" });
	same("… оплату прибрали — теж видно", await log(2), ["Оплата: Готівка → порожньо", "Оплата: Готівка"]);
	await put("activities/" + task.id, { due_date: "2026-12-31" });
	await s.api("DELETE", "/api/activities/" + task.id);
	ok("… у видаленому — лише те, що було, без «порожньо»", !/порожньо/.test((await log(1))[0]) && /31\.12\.2026/.test((await log(1))[0]), await log(1));

	/* Спосіб доставки без типу */
	const METHOD = "Самовивіз з магазину", plain = { name: "Оля Коваль", phone: "0501112233", method: METHOD };
	const old = await order({ notes: "Замовлення з сайту\nДоставка: " + METHOD + "\nДякую", delivery: plain });
	const recipient = (id, code) => js(`openRecipient(${id}); await rest(80); const shown = one("#rc_type").selectedOptions[0].textContent; ${code}; one("#saveBtn").click(); await rest(300); ${shut} return shown`);
	same("отримувач: спосіб без типу видно", await recipient(old, `put("#rc_phone", "0501112299")`), METHOD);
	let now = await dealRow(old);
	same("… зміна телефону його не стирає", [now.delivery.phone, now.delivery.method, now.delivery.type || "", now.notes], ["0501112299", METHOD, "", "Замовлення з сайту\nДоставка: " + METHOD + "\nДякую"]);
	await recipient(old, `put("#rc_city", "Полтава"); put("#rc_address", "Київська 1")`);
	now = await dealRow(old);
	same("… адресу можна дописати", [now.delivery.method, now.delivery.city, now.delivery.address, now.notes.split("\n")[1]], [METHOD, "Полтава", "Київська 1", "Доставка: " + METHOD + ", Полтава, Київська 1"]);
	const gone = await order({ notes: "Доставка: " + METHOD, delivery: plain });
	await recipient(gone, `pick(one("#rc_type"), "")`);
	now = await dealRow(gone);
	same("… а «Не вказано» прибирає і спосіб, і рядок", [now.delivery.method || "", now.notes || ""], ["", ""]);
	const typed = await order({ delivery: { ...plain, type: "pickup" } });
	await recipient(typed, `put("#rc_phone", "0501112288")`);
	now = await dealRow(typed);
	same("… спосіб із типом — як і був", [now.delivery.phone, now.delivery.method, now.delivery.type], ["0501112288", METHOD, "pickup"]);

	/* Пошук */
	const found = (tab, row, q) => js(`openTab("${tab}"); put("#q", ${JSON.stringify(q)}); await rest(60); const r = [...document.querySelectorAll("tr[data-${row}]")].map((t) => Number(t.dataset.${row})).sort((x, y) => x - y); put("#q", ""); await rest(30); return r`);
	same("пошук замовлень за способом доставки", await found("deals", "open", "самовивіз"), [old, typed]);
	const meest = await order({ title: "Бампер" });
	await make("shipments", { deal_id: meest, contact_id: client, number: "M-100200", carrier: "Meest" });
	await js(`await pollNewOrders(); return 1`);
	same("… і за перевізником", await found("deals", "open", "meest"), [meest]);
	const iv = await make("contacts", { first_name: "Іван", phone: "0673112000" });
	const t1 = await make("activities", { subject: "Інше", type: "task", contact_id: iv.id, due_date: "2026-12-25" }), t2 = await make("activities", { subject: "Здати звіт", type: "task", due_date: "2026-12-31" }),
		t3 = await make("activities", { subject: "Підготувати до 31.12", type: "task" }), t4 = await make("activities", { subject: "Січень", type: "task", contact_id: iv.id, due_date: "2027-01-01" });
	await js(`await pollNewOrders(); return 1`);
	same("завдання: «31.12» — термін чи текст, а не частина телефону", await found("activities", "task", "31.12"), [t2.id, t3.id]);
	same("… разом зі словом", await found("activities", "task", "31.12 звіт"), [t2.id]);
	same("… «1.1.27» — теж дата", [await found("activities", "task", "1.1.27"), await found("activities", "task", "01.01.2027")], [[t4.id], [t4.id]]);
	same("… «1.12» — не 31.12", await found("activities", "task", "1.12"), [t3.id]);
	same("… а номер телефону шукається, як і раніше", [await found("activities", "task", "3112"), await found("activities", "task", "067 311 20 00")], [[t1.id, t4.id], [t1.id, t4.id]]);

	/* «Налаштування» після повного перечитування: усе, що змінили деінде, вже враховано, і перевірка його не повторить */
	const shown = `[one('[data-setting="companies"]').checked, one("#ocText").value, one("#ocWelcome").value, [...document.querySelectorAll("#stageList [data-stage-edit]")].map((b) => b.dataset.stageEdit).includes("extra"), !!one("#svcSet_name")]`;
	await js(`openTab("settings"); await rest(150); put("#ocWelcome", "моє набране"); return 1`);
	await put("settings", { companies: "1", order_chat_text: "Чужий текст", order_chat_welcome: "чуже", services: "1", stages: JSON.stringify([...(await js(`return stages`)), { key: "extra", label: "Додатковий" }]) });
	same("повне перечитування оновлює відкриті «Налаштування», а набране лишає", await js(`await refresh(loadAll); await till(() => one("#svcSet_name")); await rest(50); return ${shown}`), [true, "Чужий текст", "моє набране", true, true]);
	same("… статус, який саме редагують, не зачіпає", await js(`editStage("extra"); put("[data-stage-label]", "Пишу назву"); await refresh(loadAll); await rest(50); const r = one("[data-stage-label]")?.value; editStage(null); return r`), "Пишу назву");
	await put("settings", { companies: "0", services: "0" });
	same("… вимкнене деінде теж видно", await js(`await load(); await rest(50); const r = ${shown}; return [r[0], r[4]]`), [false, false]);
	same("натиснуте, доки CRM перечитує налаштування, не відскакує", await js(`
		const f = window.fetch; window.fetch = async (u, o) => { const r = await f(u, o); if (String(u).includes("/shell")) await rest(300); return r; };
		const all = refresh(loadAll); await rest(60); one('[data-setting="companies"]').click(); await rest(100); await all; window.fetch = f; await rest(50);
		return [one('[data-setting="companies"]').checked, settings.companies]`), [true, true]);

	/* Бот для клієнтів */
	const save = `one("#tgcSave").click(); await till(() => text("#tgcMsg").startsWith("Збережено") || text("#tgcMsg").startsWith("Помилка")); return text("#tgcMsg")`;
	same("бот без токена: спершу просимо токен, а не webhook", await js(`put("#tgcTitle", "Мій бот"); ${save}`), "Збережено. Бот запрацює, коли впишете його токен.");
	same("… токен вписали — тепер webhook", await js(`put("#tgcToken", "1:abc"); ${save}`), "Збережено. Натисніть «Встановити webhook».");

	/* Посилка */
	const carriers = async (method) => { const id = await order({ delivery: { ...plain, type: "carrier", method, city: "Полтава", branch: "1" } });
		return js(`openNpModal(${id}); await rest(60); const el = one("#npCarrier"), r = [el.selectedOptions[0].textContent, [...el.options].filter((o) => o.textContent === "Нова Пошта").length]; ${shut} return r`); };
	same("«Нова Пошта» у виборі перевізника одна", await carriers("Нова Пошта — вантаж"), ["Нова Пошта", 1]);
	same("… решта перевізників — як і були", [await carriers("Delivery — склад"), await carriers("Автолюкс — склад"), await carriers("Інший перевізник")], [["Delivery", 1], ["Автолюкс", 1], ["Інший…", 1]]);

	/* Сума */
	const sum = await order({});
	await js(`${shut} openTab("deals"); openForm("deals", state.data.deals.find((d) => d.id === ${sum})); await rest(80); put("#f_amount", "10.556"); one("#saveBtn").click(); await rest(300); ${shut} return 1`);
	same("сума у формі округлюється до копійок", (await dealRow(sum)).amount, 10.56);

	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
	await p.tab.close();
} catch (e) { result.bad++; console.log("✖ " + e.stack); }
await br.close();
console.log(result.bad ? "Не пройшло: " + result.bad : "Усе гаразд");
process.exit(result.bad ? 1 : 0);
