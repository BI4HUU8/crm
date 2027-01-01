/*
 * Чого не видно одразу: замовлення, видалене в іншій вкладці; створене, але сховане пошуком; контакт, старіший за завантажені; підказки міст із клавіатури;
 * дзвінок лише на повідомлення клієнта; закінчений вхід у згорнутій вкладці; зниклий статус; порожня сума; імʼя з емодзі; зайві поля й фільтри.
 *   node tests/hidden-cases.mjs
 */
import { site, page, tools, br, net, ok, result } from "./crm-page.mjs";

let sent = 0;
const CITY = { Present: "м. Львів, Львівська обл.", MainDescription: "Львів", Area: "Львівська", DeliveryCity: "c9", Ref: "c9" };
net.other = (url) => url.host.includes("novaposhta") ? Response.json({ success: true, data: [{ TotalCount: 2, Addresses: [CITY, { ...CITY, Present: "с. Львівка, Київська обл.", DeliveryCity: "c8", Ref: "c8" }] }] })
	: url.host === "api.telegram.org" ? Response.json({ ok: true, result: { message_id: ++sent, username: "bot" } }) : null;

try {
	const s = await site("later"), make = async (path, body) => (await s.api("POST", "/api/" + path, body)).body, put = (path, body) => s.api("PUT", "/api/" + path, body);
	const a = s.deal.id;
	await put("settings", { tgc_token: "1:x" });
	await s.rows(`INSERT INTO conversations (id, channel, external_id, name, last_message, last_at, unread) VALUES
		(11, 'telegram', '1011', '🌸 Оля', 'перше', '2026-12-23 09:05:00', 0), (12, 'telegram', '1012', '🇺🇦 Степан', 'є?', '2026-12-22 10:00:00', 0), (13, 'instagram', 'x13', 'ірина', 'ні', '2026-12-21 10:00:00', 0)`);
	const say = async (conv, text) => {
		await s.rows(`INSERT INTO messages (conversation_id, direction, text) VALUES (${conv}, 'in', '${text}')`);
		await s.rows(`UPDATE conversations SET unread = unread + 1, last_message = '${text}', last_at = datetime('now') WHERE id = ${conv}`);
	};
	await say(11, "перше");
	const p = await page(s), js = await tools(p);
	const key = async (k, code) => { for (const type of ["keyDown", "keyUp"]) await p.tab.send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: code, text: type === "keyDown" && k === "Enter" ? "\r" : undefined }); };
	await js(`window.card = async (id) => { openDealCard(id); await till(() => dealChat.deal === id); await rest(150); }; window.dings = 0; playDrop = () => { dings++; };
		window.calm = () => document.querySelectorAll(".toast").forEach((t) => t.remove()); return 1`);
	const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);

	/* Повідомлення */
	same("аватар — цілий знак: емодзі, прапор, літера", await js(`openTab("messages"); await till(() => one('[data-conv="11"]')); return [...document.querySelectorAll(".av")].map((x) => x.textContent)`), ["🌸", "🇺🇦", "І"]);
	await say(12, "питання");
	same("повідомлення клієнта дзвонить", await js(`await openConversation(11); dings = 0; await pollNewOrders(); return [dings, state.stats.unread_msgs]`), [1, 1]);
	same("… а власна відповідь — ні, хоч в іншій розмові є непрочитане", await js(`dings = 0; put("#convText", "моє"); one("#convSend").click(); await till(() => text("#convMsgs").includes("моє")); await pollNewOrders(); return [dings, state.stats.unread_msgs]`), [0, 1]);
	await say(12, "ще одне");
	same("… і нове в уже непрочитаній розмові дзвонить знову", await js(`dings = 0; await pollNewOrders(); return dings`), 1);

	/* Контакт, старіший за завантажені */
	const old = await make("contacts", { first_name: "Давній", last_name: "Клієнт", phone: "0991112233" });
	for (let i = 0; i < 4; i++) await make("contacts", { first_name: "Н" + i });
	await s.rows(`UPDATE conversations SET contact_id = ${old.id} WHERE id = 12`);
	await s.rows("UPDATE conversations SET contact_id = 99999 WHERE id = 13");
	await make("activities", { subject: "Подзвонити", contact_id: old.id });
	await put("settings", { list_limit: "3" });
	same("завдання давнього контакта: номер, а не «—»", await js(`openTab("activities"); await load(); return text('tr[data-task] .c-contact_id')`), "№" + old.id);
	same("розмова давнього контакта привʼязана: «+ Замовлення», а не «Створити контакт»", await js(`openTab("messages"); await refreshMessages(); await openConversation(12); await till(() => text("#convContact option:checked").includes("Давній"));
		return [one("#convContact").value, one("#convContact").selectedOptions[0].textContent, !!one("#convNewDeal"), !!one("#convMkContact")]`), [String(old.id), "Давній Клієнт · 0991112233", true, false]);
	same("… а видаленого контакта немає — можна створити", await js(`await openConversation(13); return [await till(() => one("#convMkContact")), one("#convContact").value]`), [true, ""]);
	same("… збій звʼязку дубля не пропонує", await js(`state.data.contacts = state.data.contacts.filter((c) => c.id !== ${old.id}); broken = "GET /api/contacts/"; await openConversation(12); await rest(150); const r = [one("#convContact").selectedOptions[0].textContent, !!one("#convMkContact")]; broken = ""; return r`), ["№" + old.id, false]);
	await put("settings", { list_limit: "500" });

	/* Видалене в іншій вкладці */
	const quick = await make("deals", { title: "Нове", amount: 7 });
	same("нове замовлення — у лічильнику", await js(`openTab("contacts"); await load(); await pollNewOrders(); return [state.newOrders, document.title.startsWith("(1)")]`), [1, true]);
	await s.api("DELETE", "/api/deals/" + quick.id);
	same("… видалили деінде — у лічильнику його вже немає", await js(`await pollNewOrders(); return [state.newOrders, document.title.startsWith("("), text('#nav [data-tab="deals"]')]`), [0, false, "Замовлення"]);
	const gone = await make("deals", { title: "Зникне", amount: 7 });
	await js(`openTab("deals"); await pollNewOrders(); await card(${gone.id}); one("#npOpenBtn").click(); return 1`);
	await s.api("DELETE", "/api/deals/" + gone.id);
	same("картка замовлення, видаленого деінде, закривається й каже чому", await js(`calm(); await pollNewOrders(); await rest(50); return [document.querySelectorAll("dialog[open]").length, toasts()]`), [0, [`Замовлення №${gone.id} видалено в іншій вкладці`]]);
	same("… а сусідню картку чужа зміна не закриває", await js(`await card(${a}); return 1`) && (await s.api("DELETE", "/api/deals/" + (await make("deals", { title: "Інше", amount: 1 })).id)) && await js(`await pollNewOrders(); return [one("#modal").open, currentDealId]`), [true, a]);

	/* Галочка завдання в картці: друге натискання не випереджає перше */
	const task = await make("activities", { subject: "Справа", deal_id: a });
	const twice = await js(`closeForm(); await pollNewOrders(); await card(${a}); const f = window.fetch; let n = 0; window.fetch = async (u, i) => { if (i?.method === "PUT" && ++n === 1) await rest(200); return f(u, i); };
		const box = () => one('[data-card-done="${task.id}"]'); box().click(); await rest(30); box().click(); await rest(500); window.fetch = f; return box().checked`);
	same("«Готово» поставили й одразу зняли — лишається знятим", [twice, (await s.rows("SELECT done FROM activities WHERE id = " + task.id))[0].done], [false, 0]);

	/* Форма замовлення */
	same("стерта сума — не 0 ₴", await js(`closeForm(); openForm("deals", state.data.deals.find((d) => d.id === ${a})); put("#f_amount", ""); one("#saveBtn").click(); await rest(150); return [one("#modal").open, text("#formErr")]`), [true, "Вкажіть суму: порожнє поле — не нуль"]);
	same("… а вписаний 0 записується", [await js(`put("#f_amount", "0"); one("#saveBtn").click(); return till(() => !one("#modal").open)`), (await s.rows("SELECT amount FROM deals WHERE id = " + a))[0].amount], [true, 0]);
	same("«Компанія» у формах — лише з увімкненим розділом", await js(`const has = (r, x) => { openForm(r, x); const h = !!one("#f_company_id"); closeForm(); return h; }; const out = [has("contacts", null), has("deals", null), has("deals", { ...state.data.deals[0], company_id: 5 })]; settings.companies = true; out.push(has("deals", null)); settings.companies = false; return out`), [false, false, true, true]);

	/* Статуси */
	await s.rows("INSERT INTO deals (title, amount, stage) VALUES ('Зниклий статус', 5, 'sdeadbeef')");
	const odd = (await s.rows("SELECT MAX(id) AS v FROM deals"))[0].v;
	same("статусу вже немає: у списку, формі й картці — він, а не «Новий»", await js(`await pollNewOrders(); openTab("deals"); const sel = (q) => one(q).selectedOptions[0].textContent, out = [sel('[data-stage="${odd}"]')]; openForm("deals", state.data.deals.find((d) => d.id === ${odd})); out.push(sel("#f_stage")); await card(${odd}); out.push(sel("#cardStage")); closeForm(); return out`), ["sdeadbeef", "sdeadbeef", "sdeadbeef"]);
	await s.rows("DELETE FROM deals WHERE id = " + odd);
	same("«Виконані» завершальні завжди: галочки немає, місце в меню те саме", await js(`await load(); openTab("settings"); const row = () => navRows()[1].map((x) => x[1]).join(), was = row(); one('[data-stage-edit="won"]').click(); const box = !!one("[data-stage-closed]"); one("[data-stage-save]").click(); await till(() => one('[data-stage-edit="won"]')); await rest(100); return [box, row() === was, stages.find((x) => x.key === "won").closed]`), [false, true, true]);

	/* Створене сховав пошук */
	const create = (q, name) => js(`calm(); openTab("contacts"); put("#q", "${q}"); await rest(30); one("#newBtn").click(); put("#f_full_name", "${name}"); one("#saveBtn").click(); await till(() => toasts().length); const t = toasts(); put("#q", ""); return t`);
	same("новий контакт сховано пошуком — сказано про це", await create("ззз", "Петро Новий"), ["Створено: Петро Новий. У списку не видно: його ховає пошук або фільтр"]);
	same("… а видимий — просто створено", await create("", "Ганна Нова"), ["Створено: Ганна Нова"]);

	/* Товар у незакритих замовленнях; зайве */
	const goods = await make("products", { name: "Фара", slug: "fara", price_minor: 100, stock: 5, track: 1 });
	await make("deal_items", { deal_id: a, slug: "fara", quantity: 1 });
	await put("settings", { delete_buttons: "1" });
	same("видалення товару згадує незакриті замовлення", await js(`await load(); openTab("products"); one('[data-del="products:${goods.id}"]').click(); await rest(50); const t = text("dialog.ask p"); one("dialog.ask .btn").click(); return t.includes("незакритих замовленнях: №${a}.")`), true);
	await make("shipments", { deal_id: a, number: "20450000000001" });
	same("посилки без статусів — без фільтра, який завжди порожній", await js(`await pollNewOrders(); openTab("shipments"); return [!!one('[data-filter="ship.group"]'), document.querySelectorAll("table.shipments tbody tr").length]`), [false, 1]);
	await s.rows("UPDATE shipments SET status_code = '9', status = 'Отримано'");
	same("… а зі статусами фільтр є", await js(`await load(); return !!one('[data-filter="ship.group"]')`), true);
	same("пошук видно лише там, де він діє", await js(`const at = (t) => { openTab(t); return one("#q").offsetWidth > 0; }; return [at("settings"), at("reports"), at("deals")]`), [false, false, true]);

	/* Вхід закінчився */
	same("вхід закінчився: один дзвінок і позначка в заголовку", await js(`dings = 0; const d = { down: "Вхід у CRM закінчився", expired: true }; setNet(d); setNet(d); const out = [dings, document.title.startsWith("⚠ ")]; setNet({ down: "", expired: false }); return [...out, document.title.startsWith("⚠ ")]`), [1, true, false]);

	/* Підказки міст із клавіатури */
	const city = (q) => js(`openRecipient(${a}); await rest(50); const c = one("#rc_city"); c.focus(); c.select(); document.execCommand("insertText", false, "${q}"); return 1`);
	await city("Льв");
	await key("Enter", 13);
	same("Enter, доки місто шукається, нічого не записує", await js(`await rest(150); return [!!one("#rc_city"), await till(() => one("#rc_cityList [data-i]"))]`), [true, true]);
	await key("ArrowDown", 40);
	await key("ArrowDown", 40);
	same("стрілки ходять по списку", await js(`return [...document.querySelectorAll("#rc_cityList [data-i]")].map((x) => x.matches(".on"))`), [false, true]);
	await key("ArrowUp", 38);
	await key("Enter", 13);
	same("Enter обирає місто, а форма лишається", await js(`await rest(50); return [one("#rc_city")?.value, one("#rc_cityList").innerHTML]`), ["м. Львів, Львівська обл.", ""]);
	await js(`closeForm(); await rest(30); return 1`);
	await city("Льв");
	await js(`await till(() => one("#rc_cityList [data-i]")); return 1`);
	await key("Enter", 13);
	same("Enter без стрілок — перше місто", await js(`await rest(50); return one("#rc_city")?.value`), "м. Львів, Львівська обл.");
	await js(`closeForm(); await rest(30); openRecipient(${a}); await rest(50); pick(one("#rc_type"), "ukrposhta"); const c = one("#rc_city"); c.focus(); c.select(); document.execCommand("insertText", false, "Стрий"); return 1`);
	await key("Enter", 13);
	same("Укрпошта: підказок немає, тож Enter одразу зберігає", [await js(`return till(() => currentDealId === ${a})`), JSON.parse((await s.rows("SELECT delivery FROM deals WHERE id = " + a))[0].delivery).city], [true, "Стрий"]);

	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} finally { await br.close(); }
process.exit(result.bad ? 1 : 0);
