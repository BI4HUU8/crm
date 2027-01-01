/*
 * Форми, списки й адреса CRM: незбережене не видають за збережене, повільне збереження не чіпає іншої форми, пошук бачить усі статуси,
 * довгий список іде частинами, а після оновлення сторінки відкривається те саме місце. Набране не зникає мовчки, а чужу зміну не затирають.
 *   node tests/forms.mjs
 */
import { site, page, tools, br, ok, result } from "./crm-page.mjs";

try {
	const s = await site("later"), id = s.deal.id, client = s.deal.contact_id;
	await s.api("POST", "/api/activities", { subject: "Передзвонити", type: "task" });
	const p = await page(s), js = await tools(p);

	/* Без звʼязку на екрані лишається те, що в базі */
	const stage = await js(`const el = () => one('[data-stage="${id}"]'); down = true; pick(el(), "won"); await rest(120); down = false; return [el().value, toasts().some((t) => t.startsWith("Статус не змінено"))]`);
	await p.go("activities");
	const done = await js(`down = true; one("[data-done]").click(); await rest(120); down = false; await pollNewOrders(); return one("[data-done]").checked`);
	ok("без звʼязку статус і «Готово» показано, як у базі", stage[0] === "new" && stage[1] && done === false, [stage, done]);
	await p.go("settings");
	const kept = await js(`const out = []; for (const [name, v] of [["list_limit", "5000"], ["timezone", "UTC"]]) { const el = one('[data-setting-value="' + name + '"]'), was = el.value; down = true; pick(el, v); await rest(80); down = false; out.push(el.value === was && !el.disabled); }
		const el = one('[data-setting-value="list_limit"]'); pick(el, "1000"); await till(() => !el.disabled); return [...out, el.value, String(settings.list_limit)]`);
	ok("налаштування не збереглося — у списку попереднє, збереглося — нове", kept.join() === "true,true,1000,1000", kept);

	/* Налаштування: набране поруч не губиться */
	const names = await js(`const order = () => stages.map((x) => x.key).join(), was = order(), name = () => one("[data-stage-label]")?.value; editStage("won"); one("[data-stage-label]").value = "Нова назва"; one("[data-stage-menu]").checked = false;
		one('[data-stage-key="contacted"][data-stage-move="1"]').click(); await till(() => order() !== was); await rest(50); const a = [name(), one("[data-stage-menu]")?.checked];
		one('[data-stage-edit="new"]').click(); await rest(30); a.push(!!one("dialog.ask")); one('dialog.ask button[value=""]')?.click(); await rest(30); a.push(name()); editStage(null); return a`);
	ok("назва статусу: ↑ ↓ поруч її не стирає, а «Редагувати» інший — перепитує", names.join("|") === "Нова назва|false|true|Нова назва", names);
	const chat = await js(`const now = window.fetch; put("#tgChatInput", "111, 222"); window.fetch = async (u, o) => String(u).includes("/telegram/chats") ? Response.json({ ok: true, chats: [{ id: 222, title: "Б" }, { id: -333, title: "В" }] }) : now(u, o);
		one("#tgFindChat").click(); await rest(80); window.fetch = now; return one("#tgChatInput").value`);
	ok("«Знайти chat_id» дописує нового одержувача, а решту лишає", chat === "111, 222, -333", chat);

	/* Перевірка й тест ідуть зі збереженим — про вписане, але не збережене, CRM не каже «дійсний» */
	const check = await js(`const now = window.fetch, hit = []; window.fetch = (u, o) => /telegram|instagram/.test(u) ? (hit.push(u), Promise.resolve(Response.json({ ok: true, bot: "@b", chats: [], username: "b", name: "b" }))) : now(u, o);
		const out = [], press = async (b, m) => { hit.length = 0; one(b).click(); await rest(60); out.push(hit.length + (text(m).includes("Зберегти") ? "!" : "")); };
		put("#tgTokenInput", "1:нове"); for (const b of ["#tgCheck", "#tgFindChat", "#tgTest", "#tgTestOrder"]) await press(b, "#tgMsg"); put("#tgTokenInput", ""); await press("#tgTest", "#tgMsg"); await press("#tgCheck", "#tgMsg");
		put("#tgcToken", "1:нове"); await press("#tgcHook", "#tgcMsg"); await press("#tgcCheck", "#tgcMsg"); put("#tgcToken", ""); await press("#tgcCheck", "#tgcMsg");
		put("#igToken", "нове"); await press("#igCheck", "#igMsg"); await press("#igRefresh", "#igMsg"); put("#igToken", ""); await press("#igRefresh", "#igMsg"); window.fetch = now; return out`);
	ok("перевірка токена й тест: незбережене — просить зберегти, збережене — перевіряє", check.join() === "0!,0!,0!,0!,0!,1,0!,0!,1,0!,0!,1", check);
	const wiped = await js(`const was = settings.tg_chat_id, typedNow = one("#tgChatInput").value; put("#tgChatInput", "5"); one("#tgChatSave").click(); await rest(80); const out = [text("#tgMsg")]; put("#tgChatInput", ""); one("#tgChatSave").click(); await rest(80); out.push(text("#tgMsg")); put("#tgChatInput", typedNow); return out`);
	ok("Chat ID стерли — так і сказано, а не «Додайте токен»", wiped[0].includes("Додайте токен") && wiped[1].startsWith("Chat ID прибрано"), wiped);

	const leave = await js(`one('#nav [data-tab="contacts"]').click(); const out = [await till(() => one("dialog.ask")), state.tab]; one('dialog.ask button[value=""]')?.click(); await rest(30);
		out.push(state.tab, one("#tgChatInput")?.value); if (one("#tgChatInput")) put("#tgChatInput", settings.tg_chat_id); return out`);
	ok("вихід із «Налаштувань» із незбереженим перепитує, «Скасувати» лишає набране", leave.join("|") === "true|settings|settings|111, 222, -333", leave);

	/* Форму закрили, доки вона зберігалась, і відкрили іншу */
	await p.go("contacts");
	const other = await js(`lag = 150; openForm("contacts", state.data.contacts.find((c) => c.id === ${client})); await rest(400); put("#f_title", "Директор"); one("#saveBtn").click(); await rest(20); one("#closeX").click();
		openForm("activities", null); put("#f_subject", "Набране"); const free = !one("#saveBtn").disabled; await rest(600); const r = [free, one("#modal").open, one("#f_subject")?.value]; closeForm(); return r`);
	ok("контакт збережено, а відкрита після нього форма лишилася з набраним", other[0] && other[1] && other[2] === "Набране" && (await s.rows(`SELECT title FROM contacts WHERE id = ${client}`))[0].title === "Директор", other);
	const lost = await js(`lag = 100; openForm("contacts", null); put("#f_full_name", "Збій Збій"); lose = "POST /api/contacts"; one("#saveBtn").click(); await rest(20); one("#closeX").click(); openForm("activities", null); await rest(300);
		const r = [text("#formErr"), toasts().some((t) => t.startsWith("Не збережено «Новий: Контакт»"))]; closeForm(); return r`);
	ok("збій закритої форми — окремим повідомленням, а не в чужій", lost[0] === "" && lost[1], lost);
	const parcel = await js(`openDealCard(${id}); await rest(500); openNpModal(${id}); put("#npNumber", "20450000000999"); one("#npNumber").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
		const shut = await till(() => !one("#npModal").open); one("#closeX").click(); openForm("activities", null); put("#f_subject", "Набране"); await rest(600); const r = [shut, one("#f_subject")?.value ?? null]; if (one("#npModal").open) one("#npModal").close(); closeForm(); lag = 5; return r`);
	ok("Enter зберігає ТТН, і картка не стає поверх нової форми", parcel[0] && parcel[1] === "Набране" && (await s.rows("SELECT COUNT(*) n FROM shipments"))[0].n === 1, parcel);
	const back = await js(`openDealCard(${id}); await rest(200); one("#createTaskBtn").click(); put("#f_subject", "З картки"); one("#saveBtn").click(); await till(() => currentDealId === ${id}); return [one("#modal").open, text("#fields").includes("З картки")]`);
	ok("завдання з картки: після збереження — знову картка, вже з ним", back[0] && back[1], back);
	await s.rows(`INSERT INTO conversations (id, channel, external_id, name, last_at, contact_id) VALUES (1, 'telegram', '5', 'Оля', datetime('now'), ${client}) RETURNING id`);
	const draft = await js(`closeForm(); state.conv.loaded = false; openDealCard(${id}); await till(() => one("#dcText")); put("#dcText", "чернетка"); one("#modal").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
		await till(() => one("dialog.ask")); one("dialog.ask .primary").click(); await rest(50); openDealCard(${id}); await till(() => one("#dcText")); const v = one("#dcText").value; closeForm(); return v`);
	ok("«Введене зникне» — чернетки листа в картці більше немає", draft === "", draft);

	const ready = await js(`openDealCard(${id}); await till(() => one("#dcTpl [data-tpl]")); one("#dcTpl [data-tpl]").click(); one("#modal").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); const asked = await till(() => one("dialog.ask"));
		one('dialog.ask button[value=""]')?.click(); await rest(30); const r = [asked, one("#modal").open, one("#dcText")?.value.startsWith("Добрий день")]; put("#dcText", ""); closeForm(); return r`);
	ok("готовий текст у картці — теж набране: Esc перепитує", ready.join() === "true,true,true", ready);

	/* Нотатку змінили деінде, доки відкрито «Отримувача» */
	await s.api("PUT", "/api/deals/" + id, { notes: "Доставка: стара\nстара нотатка" });
	await js(`await pollNewOrders(); openRecipient(${id})`);
	await s.api("PUT", "/api/deals/" + id, { notes: "Доставка: стара\nНОВА нотатка" });
	await js(`put("#rc_lastName", "Коваленко"); one("#saveBtn").click(); await till(() => toasts().includes("Отримувача збережено")); closeForm()`);
	const note = (await s.rows("SELECT notes, delivery FROM deals WHERE id = " + id))[0];
	ok("«Отримувач»: адресу в нотатці виправлено, а змінене деінде лишилося", /^Доставка: Нова Пошта[^\n]*\nНОВА нотатка$/.test(note.notes) && note.delivery.includes("Коваленко"), note);

	/* Ті самі поля змінили деінде, доки відкрита форма */
	const answer = `const answer = async (yes) => { if (!await till(() => one("dialog.ask"))) return "не питає"; const t = text("dialog.ask p"); one('dialog.ask button[value="' + (yes ? 1 : "") + '"]').click(); await rest(150); return t; };`;
	await s.api("PUT", "/api/deals/" + id, { notes: "Своя", payment_method: "Накладений платіж", amount: 900 });
	await js(`await pollNewOrders(); openForm("deals", state.data.deals.find((d) => d.id === ${id}))`);
	await s.api("PUT", "/api/deals/" + id, { notes: "ЧУЖА ВАЖЛИВА" });
	const alien = await js(`${answer} put("#f_notes", "Моя"); one("#saveBtn").click(); const out = [await answer(false), one("#modal").open, one("#f_notes").value, text("#formErr")]; one("#saveBtn").click(); out.push(await answer(true), one("#modal").open); return out`);
	ok("форма замовлення: чужу нотатку показано в питанні; «Скасувати» лишає її й набране, «Замінити» — записує", alien[0].includes("Поле «Нотатки»") && alien[0].includes("«ЧУЖА ВАЖЛИВА»") && alien[1] && alien[2] === "Моя" && alien[3].startsWith("Не збережено") && alien[4] === alien[0] && !alien[5] && (await s.rows("SELECT notes FROM deals WHERE id = " + id))[0].notes === "Моя", alien);
	await js(`await pollNewOrders(); openForm("contacts", state.data.contacts.find((c) => c.id === ${client}))`);
	await s.api("PUT", "/api/contacts/" + client, { email: "new@example.com", title: "Чужа посада" });
	const person = await js(`${answer} put("#f_email", "mine@example.com"); one("#saveBtn").click(); const out = [await answer(true)]; await till(() => !one("#modal").open); return [...out, one("#modal").open]`), who = (await s.rows("SELECT email, title FROM contacts WHERE id = " + client))[0];
	ok("… контакт — так само, а поля, якого не чіпали, не стосується", person[0].includes("Поле «Email»") && person[0].includes("«new@example.com»") && !person[1] && who.email === "mine@example.com" && who.title === "Чужа посада", [person, who]);
	const job = (await s.api("POST", "/api/activities", { subject: "Лист", type: "note", contact_id: client, due_date: "2026-12-24", notes: "Питання\nЗгода на обробку даних: так" })).body.id;
	await js(`await pollNewOrders(); openForm("activities", state.data.activities.find((t) => t.id === ${job}))`);
	await s.api("PUT", "/api/activities/" + job, { notes: "Інше питання\nЗгода на обробку даних: так", due_date: "2026-12-25" });
	const task = await js(`${answer} put("#f_due_date", "2026-12-30"); put("#f_notes", "Відповів"); one("#saveBtn").click(); const out = [await answer(true), await answer(true)]; await till(() => !one("#modal").open); return out`), jobNow = (await s.rows("SELECT notes, due_date FROM activities WHERE id = " + job))[0];
	ok("… завдання: термін — датою, службового рядка згоди в питанні немає, а в базі він лишається", task.some((t) => t.includes("«25.12.2026»")) && task.some((t) => t.includes("«Інше питання»")) && jobNow.notes === "Відповів\nЗгода на обробку даних: так" && jobNow.due_date === "2026-12-30", [task, jobNow]);

	/* Оплата у формі й рядок «Оплата: …» у нотатці */
	const PAY = (v) => `Доставка: місто\nОплата: ${v}\nПримітка`;
	await s.api("PUT", "/api/deals/" + id, { notes: PAY("Накладений платіж"), payment_method: "Накладений платіж" });
	const pays = [], payNow = async () => pays.push((await s.rows("SELECT payment_method || ' / ' || notes AS v FROM deals WHERE id = " + id))[0].v);
	const edit = (code) => js(`await pollNewOrders(); openForm("deals", state.data.deals.find((d) => d.id === ${id})); ${code} one("#saveBtn").click(); await till(() => !one("#modal").open)`);
	await edit(`put("#f_payment_method", "Готівка");`);
	await payNow();
	await edit(`put("#f_payment_method", "На карту"); put("#f_notes", one("#f_notes").value + " і ще");`);
	await payNow();
	ok("форма: змінили оплату — змінився й рядок у нотатці, хоч би її теж правили", pays.join("|") === `Готівка / ${PAY("Готівка")}|На карту / ${PAY("На карту")} і ще`, pays);

	/* Нове замовлення: прибрали товар, а наступний уже вписано */
	await s.api("POST", "/api/products", { slug: "51", name: "Ґрати", price_minor: 30000 });
	await s.api("POST", "/api/products", { slug: "52", name: "Поріг", price_minor: 10000 });
	const next = await js(`await pollNewOrders(); openForm("deals", null); put("#itemProduct", "Ґрати"); one("#itemAdd").click(); await rest(50); put("#itemProduct", "Поріг"); put("#itemQty", "3"); put("#itemPrice", "95"); one("[data-draft-del]").click();
		const out = [draft.length, one("#itemProduct").value, one("#itemQty").value, one("#itemPrice").value]; one("#itemAdd").click(); await rest(50); out.push(draft.length, draft[0]?.unit_price_minor, one("#itemProduct").value); closeForm(); return out`);
	ok("нове замовлення: прибрали товар — вписаний наступний лишився", next.join("|") === "0|Поріг|3|95|1|9500|", next);

	/* Перемикач двічі поспіль, перший запит повільніший */
	await p.go("settings");
	const inDb = async () => (await s.rows("SELECT value FROM settings WHERE key = 'companies'"))[0].value;
	const twice = await js(`const now = window.fetch; let n = 0; window.fetch = async (u, o) => { if (o?.method === "PUT" && String(u).endsWith("/settings") && ++n === 1) await rest(150); return now(u, o); };
		const c = one('[data-setting="companies"]'); c.click(); await rest(20); c.click(); await rest(400); window.fetch = now; return [c.checked, settings.companies, n]`), off = await inDb();
	ok("перемикач двічі поспіль: у базі те саме, що на екрані", twice.join() === "false,false,2" && off === "0", [twice, off]);
	const failed = await js(`const c = one('[data-setting="companies"]'); c.click(); await rest(100); lose = "PUT /api/settings"; c.click(); await rest(100); return [c.checked, settings.companies]`), on = await inDb();
	ok("… а збій повертає на екран збережене", failed.join() === "true,true" && on === "1", [failed, on]);
	await js(`one('[data-setting="companies"]').click(); await rest(60)`);

	/* Закриття вкладки */
	const leaving = await js(`const asks = () => !dispatchEvent(new Event("beforeunload", { cancelable: true })), out = [asks()]; put("#tgChatInput", "999"); out.push(asks()); put("#tgChatInput", settings.tg_chat_id); out.push(asks());
		one('#nav [data-tab="deals"]').click(); openForm("deals", null); out.push(asks()); put("#f_title", "Набране"); out.push(asks());
		const call = document.createElement("a"); call.href = "tel:0671234567"; call.onclick = (e) => e.preventDefault(); one("#fields").append(call); call.click(); out.push(asks()); await rest(1050); closeForm(); await rest(30); out.push(asks()); state.conv.draft = "лист"; out.push(asks()); state.conv.draft = ""; return out`);
	ok("закрити вкладку: перепитує лише тоді, коли є незбережене, а дзвінок за номером — ні", leaving.join() === "false,true,false,false,true,false,false,true", leaving);

	/* Рядок ще на екрані, а запис уже видалено */
	const temp = (await s.api("POST", "/api/contacts", { first_name: "Тимчасовий" })).body;
	await js("await pollNewOrders()");
	await p.go("contacts");
	await s.api("DELETE", "/api/contacts/" + temp.id);
	const ghost = await js(`await sync(); one('[data-edit="contacts:${temp.id}"]').click(); await rest(30); return [one("#modal").open, toasts().includes("Цей запис уже видалено"), !!one('[data-edit="contacts:${temp.id}"]')]`);
	ok("«Редагувати» запис, видалений деінде: не форма нового, а пояснення", ghost.join() === "false,true,false", ghost);
	await p.go("deals");

	/* Пошук і довгі списки */
	const words = await js(`const f = (t, d, q) => matchQ(t, d, q); return [["’", "ʼ", "'"].every((a) => ["’", "ʼ", "'"].every((b) => f("Лук" + a + "яненко Оля", "", "лук" + b + "яненко"))), f("", "0671234567", "+38067"), f("", "0671234567", "+38 067 12"), f("", "+380671234567".slice(1), "+380671"), f("", "0671234567", "+380671234567"),
		f("", "0501234567", "+38067"), f("", "0501067111", "+38067"), f("Іван", "0671234567", "067123"), f("Іван", "0671234567", "іван 0671")]`);
	ok("пошук: апостроф будь-який, номер із +380 — за його початком", words.join() === "true,true,true,true,true,false,false,true,true", words);
	await s.api("PUT", "/api/deals/" + id, { stage: "won" });
	await s.api("POST", "/api/deals", { title: "Фара друга", amount: 5 });
	const find = await js(`await pollNewOrders(); const ids = () => [...document.querySelectorAll("tr[data-open]")].map((t) => t.dataset.open).join(), tab = (k) => one('#nav [data-tab="' + k + '"]').click(), out = [];
		tab("deals"); out.push(ids()); put("#q", "№${id}"); out.push(ids()); put("#q", "фара"); tab("stage:won"); out.push(ids(), text("#view")); one("[data-search-all]")?.click(); out.push(state.tab, ids()); put("#q", ""); return out`);
	ok("пошук у «Замовленнях» знаходить і виконані; вкладка статусу каже про решту й веде до неї", find[0] === "2" && find[1] === "1" && find[2] === "1" && find[3].includes("В інших статусах знайдено: 1") && find[4] === "deals" && find[5] === "2,1", find);
	await s.rows("INSERT INTO activities (subject, type, done) WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 340) SELECT 'Справа ' || i, 'task', 0 FROM n RETURNING id");
	await js("await loadAll(); render()");
	await p.go("activities");
	const all = (await s.rows("SELECT COUNT(*) n FROM activities"))[0].n;
	const long = await js(`const n = () => document.querySelectorAll("tr[data-task]").length, more = (k) => one('[data-more-rows="' + k + '"]')?.click(), picked = () => text("#pickCount"), out = [n()];
		one("#pickAll").click(); out.push(picked()); more("1"); out.push(n()); more("all"); out.push(n(), picked()); put("#q", "Справа 33"); out.push(n()); await rest(300); out.push(n()); put("#q", ""); await rest(300); out.push(n()); return out`);
	ok("довгий список: 100, 200, усі; «Вибрати всі» бере всі; пошук чекає паузи в наборі", long.join("|") === `100|Вибрано: ${all}, з них показано 100|200|${all}|Вибрано: ${all}|${all}|13|100`, long);

	/* Адреса */
	const hash = await js(`const out = [], tab = (k) => one('#nav [data-tab="' + k + '"]').click(); tab("stage:won"); out.push(location.hash); openDealCard(${id}); out.push(location.hash); closeForm(); await rest(30); out.push(location.hash); tab("deals"); out.push(location.hash); return out`);
	ok("адреса йде за розділом і карткою", hash.join("|") === `#tab=stage:won|#tab=stage:won&order=${id}|#tab=stage:won|`, hash);
	const go = await js(`location.hash = "#tab=contacts&order=${id}"; await till(() => one("#modal").open); const out = [state.tab, currentDealId]; closeForm(); openForm("activities", null); put("#f_subject", "Не губити"); location.hash = "#tab=products"; await rest(80);
		out.push(state.tab, one("#f_subject")?.value, location.hash); closeForm(); return out`);
	ok("посилання відкриває картку, але не поверх набраного", go.join("|") === `contacts|${id}|contacts|Не губити|#tab=contacts`, go);
	const open = async (address) => {
		await p.tab.send("Page.navigate", { url: "about:blank" });
		await p.tab.open(address);
		await p.until('!location.hash.includes("order=") || document.querySelector("#modal").open');
		return p.run('[state.tab, document.querySelector("#modal").open && currentDealId, location.hash, [...document.querySelectorAll(".toast")].map((t) => t.textContent).join()]');
	};
	const card = await open(`#tab=stage:won&order=${id}`), tab = await open("#tab=products"), none = await open("#tab=services&order=999");
	ok("оновили сторінку — той самий розділ і картка", card[0] === "stage:won" && card[1] === id && tab[0] === "products" && !tab[1], [card, tab]);
	ok("такого розділу й замовлення немає — «Замовлення» з поясненням", none[0] === "deals" && !none[1] && none[2] === "" && none[3].includes("№999"), none);
	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} catch (e) { ok("тест дійшов до кінця", false, String(e.message).slice(0, 400)); } finally { await br.close(); }
process.exit(result.bad ? 1 : 0);
