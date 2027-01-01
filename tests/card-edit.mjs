/*
 * Поля замовлення просто в картці: статус, сума, оплата й нотатки. Службові рядки нотатки лишаються, чужу зміну не затирають мовчки,
 * набране не губиться без звʼязку й після іншої дії, Esc зберігає, а порожні поля без підписів не показуються. --shots тека — зі знімками.
 *   node tests/card-edit.mjs
 */
import { writeFileSync } from "node:fs";
import { site, page, tools, br, ok, result } from "./crm-page.mjs";

const shots = process.argv.includes("--shots") && process.argv[process.argv.indexOf("--shots") + 1];
try {
	const s = await site("later"), id = s.deal.id, make = async (path, body) => (await s.api("POST", "/api/" + path, body)).body;
	const PLACE = "Доставка: Нова Пошта — відділення, Умань, Черкаська обл., Відділення №3: вул. Тестова, 1", SERVICE = "orderId: abc-77\nДжерело: https://shop.test/cart/";
	const put = (body, n = id) => s.api("PUT", "/api/deals/" + n, body), row = async (n = id) => (await s.rows("SELECT stage, amount, payment_method AS pay, notes FROM deals WHERE id = " + n))[0];
	await put({ payment_method: "Накладений платіж", notes: `${PLACE}\nОплата: Накладений платіж\nПодзвонити після 18\nПодарунок\n${SERVICE}` });
	for (const pay of ["На карту", "На карту", "Післяплата"]) await make("deals", { title: "Ще", amount: 1, payment_method: pay });
	const item = await make("deal_items", { deal_id: id, slug: "", name: "Фара", quantity: 1, unit_price_minor: 90000 });
	await put({ amount: 900 });
	const p = await page(s), js = await tools(p);
	// sent — що пішло в базу; edit — вписати й вийти з поля
	await js(`window.sent = []; const now = window.fetch; window.fetch = (u, o) => { if (o?.method === "PUT") sent.push(JSON.parse(o.body)); return now(u, o); };
		window.edit = async (q, v) => { put(q, v); one(q).dispatchEvent(new Event("change", { bubbles: true })); await rest(150); };
		window.answer = async (yes) => { await till(() => one("dialog.ask")); const t = text("dialog.ask p"); one('dialog.ask button[value="' + (yes ? 1 : "") + '"]').click(); await rest(200); return t; };
		window.vals = () => ["#cardStage", "#cardSum", "#cardPay", "#cardNotes"].map((q) => one(q).value); window.say = (t) => toasts().some((x) => x.includes(t)); return 1`);

	/* Що видно */
	const seen = await js(`openDealCard(${id}); return [vals(), text("#fields").includes("abc-77"), [...one("#payOpts").options].map((o) => o.value)]`);
	ok("у картці — статус, сума, оплата й нотатки полями; службове, адреса й оплата в нотатці не повторюються", JSON.stringify(seen[0]) === JSON.stringify(["new", "900", "Накладений платіж", "Подзвонити після 18\nПодарунок"]) && !seen[1], seen);
	ok("підказки оплати — з наявних замовлень, найчастіші перші", seen[2][0] === "На карту" && seen[2].length === 3 && seen[2].includes("Післяплата"), seen[2]);

	/* Зберегти */
	const stage = await js(`pick(one("#cardStage"), "contacted"); await rest(200); return [one("#cardStage").value, one("#nextStageBtn").textContent, one('[data-stage="${id}"]').value, say("Статус: ")]`);
	ok("статус: збережено, «→» і список — за ним", (await row()).stage === "contacted" && stage[0] === "contacted" && stage[1] !== "" && stage[2] === "contacted" && stage[3], stage);
	const sum = await js(`await edit("#cardSum", "750.5"); const out = [one("#cardSum").value]; await edit("#cardSum", ""); out.push(one("#cardSum").value, say("Суму не збережено")); await edit("#cardSum", "-5"); out.push(one("#cardSum").value); return out`);
	ok("сума: збережено; порожня й відʼємна — ні, на екрані попередня", (await row()).amount === 750.5 && sum.join("|") === "750.5|750.5|true|750.5", [sum, await row()]);
	await js(`await edit("#cardPay", " Готівка ")`);
	const paid = await row();
	ok("оплата: збережено, рядок «Оплата: …» у нотатці — той самий", paid.pay === "Готівка" && paid.notes === `${PLACE}\nОплата: Готівка\nПодзвонити після 18\nПодарунок\n${SERVICE}`, paid);
	const note = await js(`await edit("#cardNotes", "Новий рядок\\n\\nЩе один  "); return [one("#cardNotes").value, dirty(one("#modal"))]`);
	ok("нотатки: службові рядки на місці, зайвого не видно, незбереженого немає", (await row()).notes === `${PLACE}\nОплата: Готівка\nНовий рядок\n\nЩе один\n${SERVICE}` && note[0] === "Новий рядок\n\nЩе один" && note[1] === false, [note, await row()]);
	await js(`await edit("#cardPay", "")`);
	ok("оплату прибрали — немає її й у нотатці", !(await row()).pay && (await row()).notes === `${PLACE}\nНовий рядок\n\nЩе один\n${SERVICE}`, await row());

	/* Змінили деінде */
	await put({ stage: "proposal" });
	const next = await js(`sent.length = 0; one("#nextStageBtn").click(); const t = await answer(false); return [t, one("#cardStage").value, one("#modal").open]`);
	ok("«→»: статус змінили деінде — перепитує; «Скасувати» лишає його й показує в картці", next[0].includes("тим часом змінили") && (await row()).stage === "proposal" && next[1] === "proposal" && next[2], [next, await row()]);
	await put({ stage: "won" });
	const back = await js(`pick(one("#cardStage"), "contacted"); const t = await answer(true); return [t, one("#cardStage").value]`);
	ok("список статусу — так само; згода переводить", back[0].includes("Виконані") && back[1] === "contacted" && (await row()).stage === "contacted", back);
	await js("await pollNewOrders()");
	await put({ notes: `${PLACE}\nЧужа нотатка\n${SERVICE}` });
	const kept = await js(`await edit("#cardNotes", "Моя"); const t = await answer(false); return [t, one("#cardNotes").value]`);
	ok("нотатки: чужу зміну видно в питанні, «Скасувати» лишає її", kept[0].includes("«Чужа нотатка»") && kept[1] === "Чужа нотатка" && (await row()).notes.includes("\nЧужа нотатка\n"), kept);
	await put({ notes: `${PLACE}\nЩе чужіша\n${SERVICE}`, amount: 800 });
	const mine = await js(`await edit("#cardNotes", "Моя"); const a = await answer(true), b = one("#cardNotes").value; return [a, b, one("#cardSum").value]`);
	ok("… а згода — замінює", mine[0].includes("«Ще чужіша»") && mine[1] === "Моя" && mine[2] === "800" && (await row()).notes === `${PLACE}\nМоя\n${SERVICE}`, [mine, await row()]);
	await put({ notes: `${PLACE}\nМоя\n${SERVICE}\nДжерело: друге` });
	const quiet = await js(`await edit("#cardNotes", "Моя 2"); await rest(200); return !one("dialog.ask")`);
	ok("змінився лише службовий рядок — не питає й не губить його", quiet && (await row()).notes === `${PLACE}\nМоя 2\n${SERVICE}\nДжерело: друге`, [quiet, await row()]);
	const api = [(await put({ amount: 5, was: { amount: 1 } })), (await put({ amount: 800, was: { amount: 1 } })).status, (await put({ amount: 801, was: "abc" })).status, (await put({ amount: 800 })).status];
	ok("API: was не збігся — 409 із нинішнім; те саме значення й запит без was — як звичайно", api[0].status === 409 && api[0].body.changed === "amount" && api[0].body.now === 800 && api.slice(1).join() === "200,200,200", api);

	/* Набране не губиться */
	await js("await pollNewOrders(); await rest(50)");
	const off = await js(`down = true; await edit("#cardNotes", "Довга нотатка"); const out = [one("#cardNotes").value, say("Нотатки не збережено"), dirty(one("#modal"))]; down = false;
		await edit('[data-item="${item.id}"]', "2"); out.push(one("#cardNotes").value, one("#cardSum").value); one("#cardNotes").focus(); one("#cardNotes").blur(); await rest(200); out.push(dirty(one("#modal"))); return out`);
	ok("без звʼязку нотатка лишається в полі, переживає іншу дію й зберігається, щойно з поля вийшли", off.join("|") === "Довга нотатка|true|true|Довга нотатка|1700|false" && (await row()).notes.includes("\nДовга нотатка\n"), [off, await row()]);
	const typing = await js(`const el = one("#cardNotes"); el.focus(); put("#cardNotes", "Пишу далі"); el.setSelectionRange(2, 2); await edit('[data-item="${item.id}"]', "1"); const now = one("#cardNotes"), out = [now.value, document.activeElement === now, now.selectionStart]; now.blur(); await rest(200); return out`);
	ok("кількість зберіглася, доки писали нотатку: набране й курсор на місці", typing.join("|") === "Пишу далі|true|2" && (await row()).notes.includes("\nПишу далі\n"), [typing, await row()]);

	/* Справжні клавіші: Esc виходить із поля (і зберігає), а не губить набране */
	const key = async (k, code) => { for (const type of ["keyDown", "keyUp"]) await p.tab.send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: code }); };
	await js(`one("#cardNotes").focus(); one("#cardNotes").select()`);
	await p.tab.send("Input.insertText", { text: "З клавіатури" });
	await key("Escape", 27);
	const esc = await js(`await rest(300); return [one("#modal").open, !!one("dialog.ask")]`);
	ok("Esc із поля: збережено й закрито, без питання «Введене зникне»", esc.join() === "false,false" && (await row()).notes.includes("\nЗ клавіатури\n"), [esc, await row()]);
	await js(`openDealCard(${id}); one("#cardSum").focus(); one("#cardSum").select()`);
	await p.tab.send("Input.insertText", { text: "640" });
	await p.tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
	const enter = await js(`await rest(300); return [one("#modal").open, one("#cardSum").value, document.activeElement.id]`);
	ok("Enter у сумі зберігає, картка лишається відкритою", enter.join() === "true,640,cardSum" && (await row()).amount === 640, [enter, await row()]);

	/* Отримувач — у буфер */
	const copied = await js(`const take = (v) => { navigator.clipboard.writeText = v; }; let got = ""; take(async (t) => { got = t; }); openDealCard(${id}); one("#copyToBtn").click(); await rest(50); const out = [got, say("Отримувача й адресу скопійовано")];
		got = ""; take(async () => { throw new Error("NotAllowed"); }); document.execCommand = () => { got = document.activeElement.value; return true; }; one("#copyToBtn").focus(); one("#copyToBtn").click(); await rest(50); out.push(got === out[0], document.activeElement.id, !say("Не скопійовано"));
		document.execCommand = () => false; one("#copyToBtn").click(); await rest(50); out.push(say("Не скопійовано"), one("#modal > textarea")); delete document.execCommand; return out`);
	ok("«Копіювати»: імʼя, телефон, місто й відділення — рядками; буфер закрито — старим способом; не вийшло й так — про це сказано", copied.join("|") === "Оля Коваль\n0501112233\nУмань, Черкаська обл.\nВідділення №3: вул. Тестова, 1|true|true|copyToBtn|true|true|", copied);
	const saved = (await make("contacts", { first_name: "Петро", phone: "0671112299", delivery_city: "Київ", delivery_warehouse: "Відділення №7" })).id;
	const [own, half, nobody] = [(await make("deals", { title: "З CRM", amount: 1, contact_id: saved })).id, (await make("deals", { title: "Без адреси", amount: 1, delivery: { name: "Ян Ко" } })).id, (await make("deals", { title: "Порожнє", amount: 1 })).id];
	const rest = await js(`await pollNewOrders(); let got = ""; navigator.clipboard.writeText = async (t) => { got = t; }; const out = []; for (const n of [${own}, ${half}]) { openDealCard(n); one("#copyToBtn").click(); await rest(50); out.push(got); } openDealCard(${nobody}); return [...out, say("без телефону і адреси"), !!one("#copyToBtn")]`);
	ok("… адреса — з контакта, якщо в замовленні її немає; бракує — каже чого; копіювати нічого — кнопки немає", rest.join("|") === "Петро\n0671112299\nКиїв\nВідділення №7|Ян Ко|true|false", rest);

	/* Ціна, якої не розібрати, — не «зі складу» */
	await make("products", { slug: "77", name: "Бампер", price_minor: 50000, stock: 5 });
	await js(`await pollNewOrders(); openDealCard(${nobody}); put("#itemProduct", "Бампер"); one("#itemPrice").focus(); one("#itemPrice").select()`);
	await p.tab.send("Input.insertText", { text: "100-" });
	const odd = await js(`one("#itemAdd").click(); await rest(200); const out = [one("#itemPrice").validity.badInput, one("#itemErr").textContent, state.data.deal_items.filter((i) => i.deal_id === ${nobody}).length]; put("#itemPrice", "300"); one("#itemAdd").click(); await rest(250); out.push(state.data.deal_items.find((i) => i.deal_id === ${nobody})?.unit_price_minor); return out`);
	ok("ціна «100-» — помилка, а не ціна складу; виправили — додано", odd.join("|") === "true|Ціна — число від 0|0|30000", odd);

	/* Картку оновлено у фоні */
	await js(`openDealCard(${nobody}); one("#formErr").textContent = "Товару не вистачає"; getSelection().removeAllRanges()`);
	await put({ amount: 77 }, nobody);
	const bg = await js(`await pollNewOrders(); const out = [one("#cardSum").value, one("#formErr").textContent]; getSelection().selectAllChildren(one("#formTitle")); return out`);
	await put({ amount: 78 }, nobody);
	const hold = await js(`await pollNewOrders(); const out = [one("#cardSum").value, String(getSelection()).length > 3]; getSelection().removeAllRanges(); await pollNewOrders(); out.push(one("#cardSum").value); return out`);
	ok("картка оновилася у фоні: помилка лишається, виділене не зникає, а знято виділення — оновлюється", [...bg, ...hold].join("|") === "77|Товару не вистачає|77|true|78", [bg, hold]);

	/* Товару немає — статус лишається */
	await make("products", { slug: "9", name: "Дзеркало", price_minor: 100, stock: 0, track: 1 });
	const empty = (await make("deals", { title: "Без нічого", amount: 1 })).id;
	await s.DB.prepare("INSERT INTO deal_items (deal_id, slug, name, quantity, unit_price_minor) VALUES (?, '9', 'Дзеркало', 1, 100)").bind(empty).run();
	const short = await js(`await pollNewOrders(); openDealCard(${empty}); pick(one("#cardStage"), "contacted"); await rest(250); return [one("#cardStage").value, say("Статус не збережено")]`);
	ok("товару не вистачає: статус у картці — як у базі, причину видно", short.join() === "new,true" && (await row(empty)).stage === "new", short);

	/* Порожнє */
	const blank = await js(`const shown = () => [...document.querySelectorAll("#fields .field")].filter((f) => f.offsetHeight).map((f) => f.innerText.trim()).filter((t) => /(^|\\n)—$/.test(t)).length; openDealCard(${empty}); const out = [shown(), text("#fields").includes("Доставку не вказано"), !!one("#recipientBtn").offsetHeight];
		settings.card_headers = true; openDealCard(${empty}); out.push(shown() > 0); settings.card_headers = false; openDealCard(${empty}); return out`);
	ok("порожні поля без підписів сховано, «Змінити» адресу можна; з підписами — видно «—»", blank.join() === "0,true,true,true", blank);

	/* Телефон */
	for (const width of [320, 375]) {
		await p.tab.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: true });
		const fit = await js(`openDealCard(${id}); await rest(150); const out = ["#cardStage", "#cardSum", "#cardPay", "#cardNotes", "#copyToBtn", "#recipientBtn"].filter((q) => { const b = one(q).getBoundingClientRect(); return !(b.width > 60 && b.left >= 0 && b.right <= innerWidth); }); return [one("#modal").scrollWidth <= innerWidth, out]`);
		ok(`телефон, ${width} px: поля картки видно цілком`, fit[0] && !fit[1].length, fit);
		if (shots) writeFileSync(`${shots}/card-${width}.png`, Buffer.from((await p.tab.send("Page.captureScreenshot", { format: "png" })).data, "base64"));
	}
	if (shots) {
		await p.tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
		for (const on of [false, true]) { await js(`settings.card_headers = ${on}; openDealCard(${id}); await rest(150)`); writeFileSync(`${shots}/card-${on ? "headers" : "plain"}.png`, Buffer.from((await p.tab.send("Page.captureScreenshot", { format: "png" })).data, "base64")); }
	}
	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} catch (e) { ok("тест дійшов до кінця", false, String(e.message).slice(0, 400)); } finally { await br.close(); }
process.exit(result.bad ? 1 : 0);
