/*
 * «Повідомлення» й листування в картці: нова розмова видна всюди, лічильник не бреше, збій і видалення деінде не спиняють списку,
 * контакт і фото не подвоюються, листування не гортається саме, недописане лишається у своїй розмові, фото спершу показують.
 *   node tests/inbox.mjs
 */
import { site, page, tools, br, ok, result } from "./crm-page.mjs";

try {
	const s = await site("later"), id = s.deal.id, own = s.deal.contact_id;
	await s.api("PUT", "/api/settings", { delete_buttons: "1" });
	/* Клієнт написав: contact — чий це клієнт, uid — номер розмови */
	const write = async (uid, name, contact = null) => {
		await s.rows(`INSERT INTO conversations (id, channel, external_id, name, last_message, last_at, unread, contact_id) VALUES (${uid}, 'telegram', 'x${uid}', '${name}', 'Де?', datetime('now'), 1, ${contact}) RETURNING id`);
		await s.rows(`INSERT INTO messages (conversation_id, direction, text) VALUES (${uid}, 'in', 'Де моє замовлення?') RETURNING id`);
	};
	await s.rows("INSERT INTO conversations (id, channel, external_id, name, last_message, last_at) VALUES (1, 'telegram', '5', 'Стара', 'а', datetime('now', '-1 day')) RETURNING id");
	await s.rows("INSERT INTO messages (conversation_id, direction, text) WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 60) SELECT 1, 'in', 'рядок ' || i FROM n RETURNING id");
	const p = await page(s), js = await tools(p);

	await p.go("messages");
	await js("await till(() => state.conv.loaded)");
	await p.go("deals");
	await js(`openDealCard(${id}); await till(() => one("#dcLink"))`);
	await write(2, "НОВИЙ", own);
	ok("відкрита картка сама показує перше повідомлення клієнта", await js(`await pollNewOrders(); return till(() => text("#dcMsgs").includes("Де моє"))`));
	await js("closeForm()");
	await write(3, "ТРЕТІЙ");
	const badge = await js(`await pollNewOrders(); return text('[data-tab="messages"]')`);
	await p.go("messages");
	ok("написали, доки відкрито інший розділ: клієнт у списку, лічильник 1", badge.endsWith("1") && await js(`return till(() => text("#convList").includes("ТРЕТІЙ"))`), badge);
	ok("відкрили іншу розмову — непрочитана лишилася в лічильнику", (await js(`await openConversation(1); return text('[data-tab="messages"]')`)).endsWith("1"));

	await js(`one("#convMsgs").scrollTop = 5; await rest(60); put("#convText", "набране"); one("#convText").blur()`);
	await s.api("POST", "/api/contacts", { first_name: "Сторонній" });
	const at = () => js(`await pollNewOrders(); await rest(60); return [one("#convMsgs").scrollTop, one("#convText").value]`);
	const change = await at();
	await write(4, "ЧЕТВЕРТИЙ");
	const letter = await at(), low = await js(`one("#convMsgs").scrollTop = 1e6; await rest(60); await refreshMessages(); const el = one("#convMsgs"); return el.scrollHeight - el.scrollTop - el.clientHeight`);
	ok("прочитане не стрибає вниз від чужих змін і листів, а внизу лишається внизу", change[0] === 5 && change[1] === "набране" && letter[0] === 5 && low < 3, [change, letter, low]);

	await write(5, "Без Телефону");
	const made = await js(`await refreshMessages(); await openConversation(5); lose = "/poll"; one("#convMkContact").click(); await till(() => one("#convNewDeal")); one("#convMkContact")?.click(); await rest(150); return text("#convHead")`);
	const same = (await s.rows("SELECT COUNT(*) n FROM contacts WHERE first_name = 'Без'"))[0].n;
	ok("«Створити контакт», а оновлення обірвалось: контакт один, далі — «+ Замовлення»", same === 1 && made.includes("+ Замовлення"), [same, made]);
	const link = await js(`const el = one("#convContact"), was = el.value; lose = "PUT /api/conversations/5"; pick(el, "${own}"); await rest(150); return [was, one("#convContact").value, text("#convErr")]`);
	ok("контакт розмови не зберігся — у списку попередній", link[0] === link[1] && link[2] !== "", link);

	await s.api("DELETE", "/api/conversations/5");
	await write(6, "ШОСТИЙ");
	const gone = await js(`await pollNewOrders(); return [text("#convList"), text("#convThread"), toasts().join("|")]`);
	ok("відкриту розмову видалили деінде: список оновлюється, про це сказано", gone[0].includes("ШОСТИЙ") && !gone[0].includes("Без Телефону") && gone[1].includes("Оберіть") && gone[2].includes("вже видалено"), gone);
	const err = await js(`await openConversation(6); one("#convDel").click(); await till(() => one("dialog.ask")); broken = "/conversations?"; one("dialog.ask .primary").click(); await till(() => one("#convRetry"));
		const was = text("#convList"); broken = ""; one("#convRetry")?.click(); await till(() => !one("#convRetry")); await rest(100); return [was, text("#convList")]`);
	ok("видалили, а список не оновився: розмови вже немає, видно чому, «Повторити» діє", !err[0].includes("ШОСТИЙ") && err[0].includes("Повторити") && err[1].includes("Стара") && !err[1].includes("ШОСТИЙ"), err);
	const first = await js(`one('[data-tab="deals"]').click(); Object.assign(state.conv, { list: [], loaded: false, active: null }); broken = "/conversations"; one('[data-tab="messages"]').click();
		await till(() => one("#convRetry")); const was = text("#convList"); broken = ""; await pollNewOrders(); return [was, text("#convList").includes("Стара")]`);
	ok("розмови не завантажились: причина замість вічного «Завантаження…», далі CRM пробує сама", first[0].includes("збій бази") && first[1], first);

	const photo = await js(`await openConversation(1); lag = 250; const cv = document.createElement("canvas"); cv.width = cv.height = 20; const file = await new Promise((r) => cv.toBlob(r));
		posts = 0; sendPhoto(file); await till(() => one("dialog.ask img")); const seen = [text("dialog.ask p"), one("dialog.ask img").src.slice(0, 22), posts]; one('dialog.ask button[value=""]').click(); await rest(60); seen.push(posts, one("#convPhoto").disabled);
		sendPhoto(file); await till(() => one("dialog.ask .primary")); one("dialog.ask .primary").click(); await rest(80); paintThread(); const off = one("#convPhoto").disabled; sendPhoto(file); await rest(120); const n = posts, again = !!one("dialog.ask"); lag = 5; await rest(400); return [off, n, one("#convPhoto").disabled, again, seen]`);
	ok("фото йде один раз, хоч листування й перемалювали посеред надсилання", photo[0] && photo[1] === 1 && !photo[2] && !photo[3], photo);
	ok("фото спершу показують і кажуть, кому воно; «Скасувати» — нічого не йде", photo[4].join("|") === "Надіслати це фото? Отримувач: Стара.|data:image/jpeg;base64|0|0|false", photo[4]);

	/* Недописане лишається у своїй розмові */
	const drafts = await js(`await openConversation(1); put("#convText", "довга відповідь"); await openConversation(3); const there = one("#convText").value, row = text('[data-conv="1"]'); await openConversation(1); return [there, row.includes("Чернетка: довга відповідь"), one("#convText").value, text('[data-conv="1"]').includes("Чернетка")]`);
	ok("перейшли в іншу розмову й повернулись: набране на місці, у списку видно чернетку", drafts.join("|") === "|true|довга відповідь|false", drafts);
	const sent = await js(`const now = window.fetch; window.fetch = async (u, o) => o.method === "POST" && String(u).endsWith("/messages") ? (await rest(150), Response.json({ ok: true })) : now(u, o);
		one("#convSend").click(); await openConversation(3); const kept = convDrafts.has(1); await rest(250); window.fetch = now; await openConversation(1); return [kept, one("#convText").value]`);
	ok("… а надіслане, доки були в іншій розмові, чернеткою не лишається", sent.join("|") === "true|", sent);

	/* Розмова не завантажилась */
	const stuck = await js(`await openConversation(3); broken = "GET /api/conversations/1"; await openConversation(1); const why = text("#convMsgs"); one('[data-tab="deals"]').click(); one('[data-tab="messages"]').click(); await rest(60); const back = text("#convMsgs");
		one("#convMsgsRetry")?.click(); await rest(60); const again = text("#convMsgs"); broken = ""; await pollNewOrders(); return [why, back, again, text("#convMsgs").includes("рядок 60")]`);
	ok("розмова не завантажилась: причина й «Повторити» лишаються після повернення в розділ, далі CRM пробує сама", stuck.slice(0, 3).every((t) => t.includes("збій бази") && t.includes("Повторити")) && stuck[3], stuck);

	/* Пізня відповідь: перевірка почалась до надсилання, а відповіла після */
	const late = await js(`await openConversation(3); const now = window.fetch, n = () => document.querySelectorAll("#convMsgs .bub").length, was = n(); let go; const gate = new Promise((r) => { go = r; }); let held = false;
		window.fetch = async (u, o) => { const r = await now(u, o); if (String(u) === "/api/conversations/3" && !held) { held = true; await gate; } return r; };
		const slow = refreshMessages(); await rest(40); window.finish = async () => { go(); await slow; window.fetch = now; return n(); }; return [was]`);
	await s.rows("INSERT INTO messages (conversation_id, direction, text) VALUES (3, 'out', 'ЩОЙНО НАДІСЛАНЕ') RETURNING id");
	const shown = await js(`await refreshMessages(); const a = text("#convMsgs").includes("ЩОЙНО НАДІСЛАНЕ"); const n = await finish(); return [a, text("#convMsgs").includes("ЩОЙНО НАДІСЛАНЕ"), n]`);
	ok("пізня відповідь перевірки не стирає новішого повідомлення", shown[0] && shown[1] && shown[2] === late[0] + 1, [late, shown]);

	/* Телефон: розмова відкривається на екран, а не десь під списком */
	for (const [width, height] of [[320, 568], [375, 667], [390, 844]]) {
		await p.tab.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
		const fit = await js(`scrollTo(0, 0); await rest(80); one('[data-conv="1"]').click(); await rest(250); const b = (q) => one(q).getBoundingClientRect(); return [Math.round(b("#convThread").top - one(".bar").getBoundingClientRect().bottom), Math.round(b("#convMsgs").height), Math.round(innerHeight - b("#convSend").bottom), document.documentElement.scrollWidth - innerWidth]`);
		ok(`телефон ${width}×${height}: натиснули розмову — видно і листи, і поле відповіді`, Math.abs(fit[0]) <= 1 && fit[1] >= 115 && fit[2] >= 0 && fit[3] <= 0, fit);
	}
	await p.tab.send("Emulation.clearDeviceMetricsOverride");
	await js("scrollTo(0, 0)");

	/* Видалили розмову з найновішим повідомленням: перечитуємо один раз, а не щоразу */
	await write(7, "НАЙНОВІША");
	await js("await pollNewOrders()");
	await s.api("DELETE", "/api/conversations/7");
	const calm = await js(`await pollNewOrders(); const now = window.fetch, asked = []; window.fetch = (u, o) => { asked.push(String(u).split("?")[0]); return now(u, o); }; await pollNewOrders(); await pollNewOrders(); window.fetch = now; return [text("#convList").includes("НАЙНОВІША"), asked.join()]`);
	ok("найновішу розмову видалено: далі перевірки питають лише про зміни", !calm[0] && calm[1] === "/api/poll,/api/poll", calm);
	await write(8, "ВОСЬМИЙ");
	ok("… а нове повідомлення після цього помічено", await js(`await pollNewOrders(); return till(() => text("#convList").includes("ВОСЬМИЙ"))`));

	/* Чия розмова в картці */
	const mine = await js(`openDealCard(${id}); await till(() => one("#dcLink")); const el = () => one("#dcLink"), now = () => el().value + "/" + el().selectedOptions[0].text, out = [now()]; pick(el(), "3"); await till(() => el().value === "3"); await till(() => one("#dcText")); out.push(now()); pick(el(), ""); await till(() => el().value === ""); await till(() => one("#dcText")); out.push(now()); closeForm(); return out`);
	ok("картка каже, що розмова — за контактом, і повертається до неї після відвʼязування", mine.join("|") === "/— за контактом: TG · НОВИЙ —|3/TG · ТРЕТІЙ|/— за контактом: TG · НОВИЙ —", mine);
	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} catch (e) { ok("тест дійшов до кінця", false, String(e.message).slice(0, 400)); } finally { await br.close(); }
process.exit(result.bad ? 1 : 0);
