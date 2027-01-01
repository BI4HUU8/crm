/*
 * Недописане повідомлення клієнтові: одне на розмову, хоч де його набирали, і не зникає мовчки — ні з карткою, ні після обʼєднання контактів.
 * Фото, надіслане з картки, яку вже змінила форма, і помилка дії, чию картку вже закрили.
 *   node tests/drafts.mjs
 */
import { site, page, tools, br, ok, result } from "./crm-page.mjs";

try {
	const s = await site("later"), id = s.deal.id, own = s.deal.contact_id;
	await s.api("PUT", "/api/settings", { delete_buttons: "1" });
	const contact = async (first_name, phone) => (await s.api("POST", "/api/contacts", { first_name, phone, allow_duplicate: true })).body.id;
	const other = await contact("Ірина", "0671112233"), twin = await contact("Іра", "0671112233"), third = await contact("Степан", "0931112233");
	const second = (await s.api("POST", "/api/deals", { title: "Друге", amount: 5, contact_id: other })).body.id;
	for (const [uid, who] of [[1, own], [2, other], [3, third]]) {
		await s.rows(`INSERT INTO conversations (id, channel, external_id, name, last_message, last_at, unread, contact_id) VALUES (${uid}, 'telegram', 'x${uid}', 'Р${uid}', 'Де?', datetime('now'), 0, ${who}) RETURNING id`);
		await s.rows(`INSERT INTO messages (conversation_id, direction, text) VALUES (${uid}, 'in', 'Де?') RETURNING id`);
	}
	const p = await page(s), js = await tools(p);
	// Повідомлення «надсилається»: справжнього бота в тестах немає
	await js(`const real = window.fetch; window.letters = []; window.fetch = async (u, o) => { if (o?.method !== "POST" || !String(u).endsWith("/messages")) return real(u, o);
			await rest(lag); if (lose === "лист") { lose = ""; throw new TypeError("обрив"); } letters.push(JSON.parse(o.body)); return Response.json({ ok: true }); };
		window.card = async (n) => { openDealCard(n); await till(() => one("#dcText")); return one("#dcText").value; };
		window.talk = async (n) => { if (state.tab !== "messages") openTab("messages"); await till(() => state.conv.loaded); await openConversation(n); return one("#convText").value; };
		window.agree = async () => { await till(() => one("dialog.ask")); one("dialog.ask .primary").click(); };`);

	/* Чернетка */
	const kept = await js(`await card(${id}); put("#dcText", "довгий лист"); one("#closeX").click(); await rest(50); const out = [unsavedWork(), await card(${second})]; closeForm(); await rest(30); out.push(await card(${id})); closeForm(); await rest(30); return out`);
	ok("чернетка картки: інша картка її не стирає, а закриття вкладки перепитає", kept.join("|") === "true||довгий лист", kept);
	const moved = await js(`const out = [await talk(1)]; put("#convText", "довгий лист і ще"); openTab("deals"); out.push(await card(${id})); closeForm(); await rest(30); return out`);
	ok("та сама чернетка — і в «Повідомленнях», і в картці", moved.join("|") === "довгий лист|довгий лист і ще", moved);
	const dropped = await js(`await card(${id}); put("#dcText", "зайве"); one("#modal").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); await agree(); await rest(50); const out = [await card(${id})]; closeForm(); await rest(30); return out`);
	ok("«Введене зникне» стирає лише набране в цій картці, а не написане раніше", dropped.join("|") === "довгий лист і ще", dropped);
	const sent = await js(`await card(${id}); lag = 150; one("#dcSend").click(); await rest(20); closeForm(); await rest(400); lag = 5; const out = [letters.length, letters[0]?.text, await talk(1), unsavedWork()]; openTab("deals"); out.push(await card(${id})); closeForm(); return out`);
	ok("надіслане вже не чернетка, навіть коли картку закрили посеред надсилання", sent.join("|") === "1|довгий лист і ще||false|", sent);

	/* Картку закрили, доки листування ще вантажилось */
	const quick = await js(`await talk(2); openTab("deals"); putDraft(1, "недописане"); lag = 120; openDealCard(${id}); await rest(20); closeForm(); await rest(500); lag = 5;
		const out = [dealChat.draft, unsavedWork(), await talk(1)]; openTab("deals"); out.push(await card(${id})); put("#dcText", ""); closeForm(); await rest(30); return out`);
	ok("картку закрили, доки листування вантажилось: чернетка лишилась у розмові", quick.join("|") === "|true|недописане|недописане", quick);

	/* Фото: доки його стискають і показують, картку змінила форма */
	const photo = (then) => js(`letters.length = 0; await card(${id}); const cv = document.createElement("canvas"); cv.width = cv.height = 20; const blob = await new Promise((r) => cv.toBlob(r)), files = new DataTransfer();
		files.items.add(new File([blob], "a.png", { type: "image/png" })); const el = one("#dcFile"); el.files = files.files; el.onchange({ target: el }); openRecipient(${id}); ${then}
		await agree(); await rest(200); const out = [letters.length, dealChat.sending, toasts().some((t) => t.includes("Повідомлення не надіслано")), one("#formErr").textContent]; closeForm(); await card(${id}); out.push(one("#dcSend").disabled || one("#dcPhoto").disabled); closeForm(); return out`);
	const went = await photo("");
	ok("фото з картки йде, хоч її вже змінила форма, і кнопки лишаються живими", went.join("|") === "1|false|false||false", went);
	const broke = await photo('lose = "лист";');
	ok("… а збій видно окремим повідомленням, не в чужій формі", broke.join("|") === "0|false|true||false", broke);

	/* Помилка «→» — у своїй картці */
	const wrong = await js(`await card(${id}); lag = 150; lose = "PUT /api/deals/${id}"; one("#nextStageBtn").click(); await rest(20); closeForm(); openDealCard(${second}); await rest(500); lag = 5; const out = [one("#formErr").textContent, toasts().some((t) => t.startsWith("Замовлення №${id}: статус не змінено"))];
		closeForm(); await card(${id}); lose = "PUT /api/deals/${id}"; one("#nextStageBtn").click(); await rest(150); out.push(one("#formErr").textContent !== ""); closeForm(); return out`);
	ok("статус не змінився, а картку вже закрили: помилка — окремо й з номером; у своїй картці — у ній", wrong.join("|") === "|true|true", wrong);

	/* Обʼєднання контактів і видалення персональних даних */
	const merged = await js(`await talk(2); put("#convText", "пишу клієнту"); openTab("contacts"); openForm("contacts", state.data.contacts.find((c) => c.id === ${other})); await till(() => one('[data-merge="${twin}"]')); one('[data-merge="${twin}"]').click(); await agree();
		await till(() => toasts().some((t) => t.startsWith("Контакти обʼєднано"))); return [unsavedWork(), await talk(2)]`);
	ok("обʼєднали контакти: недописане на місці", merged.join("|") === "true|пишу клієнту", merged);
	const erased = await js(`await talk(3); put("#convText", "Степане, добрий день"); await talk(2); openTab("contacts"); one('[data-erase="${third}"]').click(); await agree(); await till(() => !state.data.contacts.some((c) => c.id === ${third} && c.phone)); await rest(150);
		return [convDrafts.has(3), state.conv.list.some((c) => c.id === 3), await talk(2)]`);
	ok("персональні дані видалено: його чернетка зникла, чужа лишилась", erased.join("|") === "false|false|пишу клієнту", erased);
	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} catch (e) { ok("тест дійшов до кінця", false, String(e.message).slice(0, 400)); } finally { await br.close(); }
process.exit(result.bad ? 1 : 0);
