/*
 * «Послуги» в інтерфейсі: вимикач у налаштуваннях, набір, новий запис із новим клієнтом, запуск, оплата, чекліст, роботи, заявка з сайту, вікно контакта;
 * повільне збереження не чіпає форми, відкритої після нього.
 *   node tests/services-page.mjs
 */
import { site, page, tools, br, ok, result } from "./crm-page.mjs";
import { localDay } from "../shared.js";

const s = await site("later");
await s.api("POST", "/api/activities", { type: "note", subject: "Повідомлення з сайту", notes: "Хочу сайт", contact_id: s.deal.contact_id });
const p = await page(s);
const has = (sel) => p.run(`!!document.querySelector(${JSON.stringify(sel)})`);
const text = (sel) => p.run(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
const click = (sel) => p.run(`document.querySelector(${JSON.stringify(sel)}).click()`);
const fill = (values) => p.run(`(() => { for (const [k, v] of Object.entries(${JSON.stringify(values)})) { const el = document.querySelector(k); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); } })()`);
const today = localDay(Date.now(), "Europe/Kyiv"); // день сервера; у вкладці chrome.mjs навмисно ставить інший
const one = async () => (await s.rows("SELECT * FROM services ORDER BY id LIMIT 1"))[0];
try {
	ok("типово розділу немає, його код не завантажено", !await has('[data-tab="services"]') && await p.run("svc === null"));
	await p.run('openForm("activities", state.data.activities[0])');
	ok("і в завданні про нього не згадано", !await has("#createServiceBtn"));
	await p.run("closeForm()");

	await p.go("settings");
	await fill({ "#tgChatInput": "123" });
	await click('[data-setting="services"]');
	await p.until('document.querySelector("#svcSetSave")');
	ok("увімкнули — є пункт меню й налаштування, а набране поруч лишилося", await has('[data-tab="services"]') && await p.run('document.querySelector("#tgChatInput").value') === "123");
	await fill({ "#svcKind": "0" });
	await click("#svcSetSave");
	await p.until('settings.services_name === "Сайти"');
	ok("набір дав назву, етапи й поля", await text('[data-tab="services"]') === "Сайти" && await p.run('settings.x.services_steps.split("\\n").length') === 5, await p.run("settings.x"));

	ok("типово оплата добровільна", await p.run("settings.services_must_pay") === false);
	await click('[data-setting="services_must_pay"]');
	await p.until('settings.services_must_pay');
	await fill({ "#tgChatInput": "" }); // з незбереженим поруч CRM на виході перепитала б
	await p.go("services");
	await p.until('!document.querySelector("#view").innerText.includes("…")');
	ok("порожній розділ каже, що робити", (await text("#view")).includes("Натисніть «+ Новий»"), await text("#view"));
	await click("#newBtn");
	ok("у формі — чекліст, строк і поля з налаштувань", await p.run('document.querySelector("#svcChecks").value.split("\\n").length') === 7 &&
		await p.run('[...document.querySelectorAll(".svc-row input:first-child")].map((i) => i.value).join()') === "Домен,Репозиторій,Де куплено домен");
	await click('[data-svc-more="field"]');
	await click("#svcFields .svc-row:nth-child(2) [data-svc-less]");
	await fill({ "#svcName": "Сайт <Квіти>", "#f_contact_id": "new", "#ncName": "Іра Бондар", "#ncPhone": "0671112233", "#svcUrl": "kvity.example", "#svcPrice": "100", '#svcDates input[type="date"]': "2030-01-01",
		"#svcFields .svc-row:nth-child(1) input:nth-child(2)": "https://github.com/a/b", "#svcFields .svc-row:nth-child(2) input:nth-child(1)": "Тариф", "#svcFields .svc-row:nth-child(2) input:nth-child(2)": "Малий" });
	await click("#saveBtn");
	await p.until('document.querySelector("#svcWorkAdd")');
	const made = await one();
	ok("запис збережено разом із новим клієнтом", made.name === "Сайт <Квіти>" && made.step === "Заявка" && made.price_minor === 10000 && made.url === "https://kvity.example" &&
		made.deadlines === '[{"label":"Домен","date":"2030-01-01"}]' && JSON.parse(made.fields).map((f) => f.label).join() === "Репозиторій,Тариф" && JSON.parse(made.checklist).length === 7, made);
	const card = await text("#svcCard");
	ok("картка показує клієнта, поля й строк", ["Іра Бондар", "0671112233", "github.com/a/b", "Малий", "Домен: 01.01.2030", "0 із 7"].every((t) => card.includes(t)), card);

	await fill({ "#svcWork": "Ще не додане" });
	await p.run('document.querySelector("[data-svc-check=\\"1\\"]").focus()');
	await click('[data-svc-check="1"]');
	await p.until('document.querySelector("#svcCard").innerText.includes("1 із 7")');
	ok("чекліст: пункт позначено, набране поруч і фокус лишилися", JSON.parse((await one()).checklist)[1].done && await p.run('document.querySelector("#svcWork").value') === "Ще не додане" &&
		await p.run('document.activeElement.dataset.svcCheck') === "1", await p.run("document.activeElement.outerHTML.slice(0, 200)"));

	await fill({ "#svcWork": "Підключення", "#svcWorkSum": "200" });
	await p.run('document.querySelector("#svcWork").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))');
	await p.until('document.querySelector("[data-svc-done]")');
	await click("[data-svc-done]");
	await p.until('document.querySelector("#svcCard").innerText.includes("Борг")');
	ok("зроблена й не оплачена робота — борг", (await text("#svcCard")).includes("200 ₴") && await p.run("state.data.services[0].debt_minor") === 20000);
	await click("[data-svc-paid]");
	await p.until('!document.querySelector("#svcCard").innerText.includes("Борг")');

	await fill({ "#svcState": "active" });
	await p.until('state.data.services[0].state === "active"');
	await p.until('document.querySelector("#svcCard").innerText.includes("сьогодні")');
	ok("запущено: перша оплата — сьогодні", (await one()).next_pay === today, await one());
	await fill({ "#svcPeriods": "3" });
	ok("сума рахується за періодами", await p.run('document.querySelector("#svcAmount").value') === "300");
	await fill({ "#svcAmount": "270" });
	await p.run('(() => { const b = document.querySelector("#svcPayBtn"); b.click(); b.click(); })()');
	await p.until('document.querySelectorAll("#svcCard [data-svc-drop]").length === 2');
	const paid = await s.rows("SELECT amount_minor, period_from FROM service_entries WHERE kind = 'period'");
	ok("подвійний клік — одна оплата", paid.length === 1 && paid[0].amount_minor === 27000 && paid[0].period_from === today, paid);
	await p.run("closeForm()");

	await p.until('document.querySelector("#view .cards").innerText.includes("470")');
	const list = await text("#view");
	ok("розділ: дохід на місяць, отримане, рядок без зайвої розмітки", list.includes("100 ₴") && list.includes("470 ₴") && list.includes("Сайт <Квіти>") && list.includes("усе оплачено"), list);
	await p.run('(() => { state.q = "ткач"; render(); })()');
	ok("пошук нічого не знайшов — так і сказано", (await text("#view")).includes("за вашим пошуком"));
	await p.run('(() => { state.q = "бондар"; render(); })()');
	ok("пошук за клієнтом", await p.run('document.querySelectorAll("tr[data-svc]").length') === 1);
	await p.run('(() => { state.q = ""; render(); })()');

	await s.DB.prepare("UPDATE services SET next_pay = '2026-01-10', pay_day = 10 WHERE id = ?").bind(made.id).run();
	await p.go("contacts");
	await p.go("services");
	await p.until('document.querySelector(\'[data-tab="services"] .nav-badge\')');
	ok("вхід у розділ перераховує борг; у меню — кількість боржників", await text('[data-tab="services"] .nav-badge') === "1" && (await text("tr[data-svc]")).includes("прострочено"));
	await p.run('(() => { settings.services_must_pay = false; render(); })()');
	ok("добровільна оплата: «не оплачено» замість прострочення", (await text("tr[data-svc]")).includes("не оплачено") && (await text("#view thead")).toLowerCase().includes("оплачено до"), await text("#view"));
	await p.run('(() => { settings.services_must_pay = true; render(); })()');
	await fill({ "[data-svc-state]": "closed" });
	await p.until('document.querySelector("dialog.ask")');
	await click('dialog.ask button[value=""]');
	await p.until('document.querySelector("[data-svc-state]").value === "active"');
	ok("завершення з боргом перепитує; «Скасувати» лишає як було", (await one()).state === "active");

	await click("[data-svc-edit]");
	await fill({ "#svcNotes": "Нотатка" });
	const before = (await s.rows("SELECT MAX(id) AS id FROM audit_log"))[0].id;
	await click("#saveBtn");
	await p.until('document.querySelector("#svcCard") && document.querySelector("#svcCard").innerText.includes("Нотатка")');
	const log = await s.rows("SELECT entity, changes FROM audit_log WHERE id > " + before);
	ok("редагування шле лише змінене", log.length === 1 && log[0].changes === '{"notes":null}' && JSON.parse((await one()).checklist)[1].done, log);
	/* ціна — просто в картці */
	const typed = (sel, v) => p.run(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); })()`);
	const leave = (sel) => p.run(`document.querySelector(${JSON.stringify(sel)}).dispatchEvent(new Event("change", { bubbles: true }))`);
	await typed("#svcCost", "110");
	ok("нова ціна одразу в сумі оплати", await p.run('document.querySelector("#svcAmount").value') === "110");
	await p.run('(() => { document.querySelector("#svcCost").dispatchEvent(new Event("change", { bubbles: true })); document.querySelector("#svcPayBtn").click(); })()');
	await p.until('document.querySelectorAll("#svcCard [data-svc-drop]").length === 3');
	await p.until('document.querySelector("#svcCost").defaultValue === "110"');
	ok("ціну змінили й одразу записали оплату — збереглося обоє", (await one()).price_minor === 11000 && (await s.rows("SELECT amount_minor FROM service_entries WHERE kind = 'period' ORDER BY id")).map((r) => r.amount_minor).join() === "27000,11000", await one());
	ok("у картці — нова ціна, у списку теж", await p.run('document.querySelector("#svcCost").value') === "110" && (await text("tr[data-svc]")).includes("110 ₴ / міс"), await text("tr[data-svc]"));
	await typed("#svcCost", "");
	await leave("#svcCost");
	await p.until('document.querySelector("#formErr").textContent');
	ok("порожня ціна не зберігається", await p.run('document.querySelector("#svcCost").value') === "110" && (await one()).price_minor === 11000);
	await fill({ "#svcWork": "Правки", "#svcWorkSum": "100" });
	await click("#svcWorkAdd");
	await p.until('document.querySelector("[data-svc-sum]")');
	ok("оплачена робота ціни не міняє, неоплачена — міняє", await p.run('document.querySelectorAll("[data-svc-sum]").length') === 1);
	await typed("[data-svc-sum]", "150");
	await leave("[data-svc-sum]");
	await p.until('document.querySelector("[data-svc-sum]").defaultValue === "150"');
	ok("ціна роботи — теж у картці", (await s.rows("SELECT amount_minor FROM service_entries WHERE title = 'Правки'"))[0].amount_minor === 15000);
	await click("[data-svc-client]");
	await p.until('document.querySelector("[data-svc-open]")');
	ok("у вікні контакта — його послуги й борг", (await text("#contactMore")).includes("Сайт <Квіти>") && (await text("#contactMore")).includes("борг"));
	await p.run("closeForm()");

	await p.run('openForm("activities", state.data.activities.find((a) => a.type === "note"))');
	await click("#createServiceBtn");
	ok("заявка з сайту → запис із клієнтом і текстом", await p.run('[document.querySelector("#svcName").value, document.querySelector("#svcNotes").value, Number(document.querySelector("#f_contact_id").value)].join("|")') === "Оля Коваль|Хочу сайт|" + s.deal.contact_id,
		await p.run('document.querySelector("#fields").innerText'));
	await p.run("closeForm()");

	const js = await tools(p);
	const other = await js(`lag = 150; svc.openForm(state.data.services[0]); put("#svcNotes", "Після закриття"); one("#saveBtn").click(); await rest(20); one("#closeX").click();
		svc.openForm(null); put("#svcName", "Набране"); await till(() => toasts().some((t) => t.startsWith("Збережено"))); await rest(500); return [one("#modal").open, one("#svcName")?.value ?? null, text("#formErr")]`);
	ok("закрили запис, доки він зберігався: збережено, а нова форма лишилася з набраним", other[0] && other[1] === "Набране" && !other[2] && (await one()).notes === "Після закриття", [other, (await one()).notes]);
	const lost = await js(`closeForm(); svc.open(state.data.services[0].id); await till(() => one("[data-svc-check]")); lose = "PUT /api/services/" + state.data.services[0].id + "/check"; one("[data-svc-check]").click(); await rest(20); one("#closeX").click();
		svc.openForm(null); put("#svcName", "Набране"); await rest(500); lag = 5; const r = [one("#svcName")?.value ?? null, text("#formErr"), toasts().filter((t) => t.startsWith("Не збережено"))]; closeForm(); return r`);
	ok("збій дії із закритої картки — окремим повідомленням, а не в чужій формі", lost[0] === "Набране" && lost[1] === "" && lost[2].length === 1 && lost[2][0].includes("Сайт <Квіти>"), lost);

	/* Видалити оплату: питання називає ту дату, яка справді повернеться */
	await s.api("PUT", "/api/settings", { services_must_pay: "0" });
	const gaps = [];
	// після перерви; дати до оплати не було; після 10 днів паузи того ж дня й відновили; дату після оплати змінили руками
	for (const [more, then] of [[{ state: "active", next_pay: "2026-01-10" }], [{ state: "prep" }], [{ state: "paused", next_pay: "2099-01-10" }, { state: "active" }], [{ state: "active", next_pay: "2099-01-10" }, { next_pay: "2099-05-05" }]]) {
		const { id, stopped_at } = (await s.api("POST", "/api/services", { name: "Перерва", price_minor: 10000, period_months: 1, ...more })).body;
		if (stopped_at) await s.rows(`UPDATE services SET stopped_at = date('${stopped_at}', '-10 days') WHERE id = ${id}`);
		await s.api("POST", "/api/services/" + id + "/pay", { amount_minor: 10000 });
		if (then) await s.api("PUT", "/api/services/" + id, then);
		const asked = await js(`await pollNewOrders(); svc.open(${id}); await till(() => one("[data-svc-drop]")); one("[data-svc-drop]").click(); await till(() => one("dialog.ask")); const q = one("dialog.ask p").textContent; one("dialog.ask .primary").click(); await till(() => !one("[data-svc-drop]")); closeForm(); return q`);
		gaps.push([asked.split("? ")[1], (await s.rows("SELECT next_pay FROM services WHERE id = " + id))[0].next_pay]);
		await s.api("DELETE", "/api/services/" + id);
	}
	ok("видалення оплати: обіцяна дата — та, що й повертається", JSON.stringify(gaps) === JSON.stringify([["«Оплачено до» повернеться на 10.01.2026.", "2026-01-10"], ["«Оплачено до» знову буде без дати.", null],
		["«Оплачено до» повернеться на 20.01.2099.", "2099-01-20"], ["«Оплачено до» після неї міняли руками, тож лишиться як є.", "2099-05-05"]]), gaps);
	await s.api("PUT", "/api/settings", { services_must_pay: "1" });
	await js("await pollNewOrders()");

	/* Послузі без ціни вписали ціну й одразу натиснули «Записати оплату»: день оплати щойно зʼявився, і це не чужа зміна */
	for (const [name, more, first] of [["Без ціни", { state: "active", price_minor: 0 }, `put("#svcCost", "100"); one("#svcCost").dispatchEvent(new Event("change", { bubbles: true }));`],
		["Запуск", { state: "paused", price_minor: 10000, next_pay: "2099-01-10" }, `pick(one("#svcState"), "active");`]]) {
		const { id, stopped_at } = (await s.api("POST", "/api/services", { name, period_months: 1, ...more })).body;
		if (stopped_at) await s.rows(`UPDATE services SET stopped_at = date('${stopped_at}', '-10 days') WHERE id = ${id}`);
		const got = await js(`await pollNewOrders(); svc.open(${id}); await till(() => one("#svcPayBtn")); ${first} one("#svcPayBtn").click(); await till(() => one("#svcCard [data-svc-drop]")); await rest(100); const r = [document.querySelectorAll("#svcCard [data-svc-drop]").length, text("#formErr")]; closeForm(); return r`);
		ok("«" + name + "»: зміна й одразу оплата — записано, без «записано в іншій вкладці»", got[0] === 1 && !got[1], got);
		await s.api("DELETE", "/api/services/" + id);
	}
	/* А чужу оплату, якої картка ще не показала, вдруге не записуємо, хоч список у тлі вже новий */
	const twice = (await s.api("POST", "/api/services", { name: "Двічі", state: "active", price_minor: 10000, period_months: 1, next_pay: "2099-01-10" })).body.id;
	const second = await js(`await pollNewOrders(); svc.open(${twice}); await till(() => one("#svcPayBtn")); return 1`) && await s.api("POST", "/api/services/" + twice + "/pay", { amount_minor: 10000 }) &&
		await js(`await sync(); one("#svcPayBtn").click(); await till(() => text("#formErr")); const r = text("#formErr"); closeForm(); return r`);
	ok("оплату вже записали деінде — друга не пише, а попереджає", second.includes("вже записано") && (await s.rows("SELECT COUNT(*) AS n FROM service_entries WHERE service_id = " + twice))[0].n === 1, second);

	/* Форму відкрили, а те саме поле змінили в іншій вкладці */
	await s.api("PUT", "/api/services/" + twice, { notes: "було" });
	const clash = [];
	for (const answer of [".btn:not(.primary)", ".primary"]) {
		await js(`await pollNewOrders(); svc.openForm(state.data.services.find((x) => x.id === ${twice})); put("#svcNotes", "моє"); return 1`);
		await s.api("PUT", "/api/services/" + twice, { notes: "чуже" + answer.length });
		clash.push(await js(`one("#saveBtn").click(); await till(() => one("dialog.ask")); const q = one("dialog.ask p").textContent; one("dialog.ask ${answer}").click(); await till(() => !one("dialog.ask")); await rest(200); const r = [q, text("#formErr"), one("#svcNotes")?.value ?? ""]; closeForm(); return r`), (await s.rows("SELECT notes FROM services WHERE id = " + twice))[0].notes);
	}
	ok("форма: чужу зміну мовчки не затирає — перепитує, «Скасувати» її лишає", clash[0][0].includes("«Нотатки» тим часом змінено") && clash[0][0].includes("чуже18") && clash[0][1].startsWith("Не збережено") && clash[0][2] === "моє" && clash[1] === "чуже18" && clash[3] === "моє", clash);
	await s.api("DELETE", "/api/services/" + twice);
	await js("await pollNewOrders()");

	/* Телефон змінили в контакті: у списку й картці — вже новий, хоч «Послуги» не перечитувались */
	const buyer = (await one()).contact_id, telWas = (await s.rows("SELECT phone FROM contacts WHERE id = " + buyer))[0].phone;
	await p.go("services");
	await js("await till(() => !listsLoading.size); await rest(50)");
	await s.api("PUT", "/api/contacts/" + buyer, { phone: "0937776655" });
	const tels = await js(`await pollNewOrders(); const r = [one(".table-wrap table.svc").innerText.includes("0937776655"), one(".table-wrap table.svc").innerText.includes("${telWas}")]; svc.open(${(await one()).id}); await till(() => one("#svcWorkAdd")); r.push(one("#svcCard a.tel").textContent); closeForm(); return r`);
	ok("новий телефон клієнта видно одразу", tels.join("|") === "true|false|0937776655", tels);
	await s.api("PUT", "/api/contacts/" + buyer, { phone: telWas });
	await js("await pollNewOrders()");

	/* Рядок ще на екрані, а запис видалили деінде */
	const extra = (await s.api("POST", "/api/services", { name: "Тимчасовий", state: "prep" })).body;
	await js("await pollNewOrders()");
	await p.go("services");
	await js("await till(() => !listsLoading.size); await rest(50)"); // вхід у розділ сам перечитує список
	await s.api("DELETE", "/api/services/" + extra.id);
	const ghost = await js(`const sel = '[data-svc-edit="${extra.id}"]', was = !!one(sel); await sync(); one(sel).click(); await rest(30); const r = [was, one("#modal").open, toasts().some((t) => t.startsWith("Запису вже немає")), !!one(sel)]; closeForm();
		one("[data-svc-edit]").click(); await rest(30); r.push(one("#modal").open, one("#svcName").value); closeForm(); return r`);
	ok("«Редагувати» запис, видалений деінде: не форма нового, а пояснення; наявний відкривається", ghost.join("|") === "true|false|true|false|true|Сайт <Квіти>", ghost);

	const q = await page(s);
	ok("нова вкладка: розділ одразу в меню, помилок немає", await q.run('document.querySelector(\'[data-tab="services"]\').innerText').then((t) => t.startsWith("Сайти")) && await q.run("state.data.services.length") === 1);
	await p.go("settings");
	await click('[data-setting="services"]');
	await p.until('!document.querySelector(\'[data-tab="services"]\')');
	ok("вимкнули — розділу немає, дані лишилися", !await has("#svcSetSave") && !!await one());
	ok("помилок на сторінці немає", !p.tab.errors.length && !q.tab.errors.length, [p.tab.errors, q.tab.errors]);
} finally { await br.close(); }
process.exit(result.bad ? 1 : 0);
