/*
 * Причина при «Відмовлено» (картка, список, форма, «Скасувати», збій мережі), позначки клієнта й застереження в замовленні,
 * список закупівлі (вписана кількість, копія, CSV, прихід), «Звіти», телефон.
 *
 *   node tests/refusals-tags-buying-page.mjs        SHOTS=тека — зі знімками екрана
 */
import { writeFileSync } from "node:fs";
import { site, page, br, ok, result, tools } from "./crm-page.mjs";

try {
	const s = await site("later"), one = async (...a) => (await s.api(...a)).body;
	const lamp = await one("POST", "/api/products", { name: "Фара ліва", price_minor: 50000, cost_minor: 30000, stock: 4, min_stock: 2 }), mirror = await one("POST", "/api/products", { name: "Дзеркало", price_minor: 20000, stock: 0 });
	await one("POST", "/api/products", { name: "Бампер", price_minor: 1000, stock: 50, min_stock: 5 });
	const id = s.deal.id, client = s.deal.contact_id, two = (await one("POST", "/api/deals", { contact_id: client, items: [{ slug: lamp.slug, quantity: 3 }] })).id;
	const p = await page(s), js = await tools(p), flat = (x) => JSON.parse(JSON.stringify(x ?? null).replace(/\u00a0/g, " "));
	const shot = async (name) => { if (process.env.SHOTS) { const { data } = await p.tab.send("Page.captureScreenshot", { format: "png" }); writeFileSync(process.env.SHOTS + "/" + name + ".png", Buffer.from(data, "base64")); } };
	const same = (name, got, want) => ok(name, JSON.stringify(flat(got)) === JSON.stringify(want), flat(got));
	const base = async () => (await s.rows("SELECT id, stage, lost_reason AS why FROM deals ORDER BY id")).map((d) => [d.stage, d.why].filter(Boolean).join(": "));
	const asked = 'await till(() => one("dialog.ask"));', gone = 'await till(() => !one("dialog.ask")); await rest(150);';

	/* ---------- Причина відмови ---------- */
	same("картка: «Скасувати» лишає статус", await js(`openDealCard(${id}); await rest(50); pick(one("#cardStage"), "lost"); ${asked} const q = text("dialog.ask p"); one("dialog.ask [data-no]").click(); ${gone} return [q, one("#cardStage").value, !!one("#cardWhy")];`), ["Чому відмовились від замовлення №" + id + "?", "new", false]);
	same("… і Esc теж", await js(`pick(one("#cardStage"), "lost"); ${asked} one("dialog.ask").close(); ${gone} return one("#cardStage").value;`), "new");
	same("… у базі нічого не змінилось", await base(), ["new", "new"]);
	await js(`pick(one("#cardStage"), "lost"); ${asked} return 1;`);
	await shot("why");
	same("одне натискання на причину — статус і причина збережені, у картці її видно", await js(`one('dialog.ask [data-why="Дорого"]').click(); ${gone} await till(() => one("#cardWhy")); return [one("#cardStage").value, one("#cardWhy").value];`), ["lost", "Дорого"]);
	same("причину можна змінити в картці", await js(`const el = one("#cardWhy"); el.focus(); put("#cardWhy", "Поїхали у відпустку"); el.dispatchEvent(new Event("change")); await till(() => state.data.deals.find((d) => d.id === ${id}).lost_reason === "Поїхали у відпустку"); await rest(60); return one("#cardWhy").value;`), "Поїхали у відпустку");
	await shot("card-lost");
	same("вихід із «Відмовлено» причину стирає, питань немає", await js(`pick(one("#cardStage"), "new"); await till(() => !one("#cardWhy")); return [!!one("dialog.ask"), one("#cardStage").value];`), [false, "new"]);
	same("картка: своя причина, Enter; збій мережі — статус лишився", await js(`lose = "PUT /api/deals/${id}"; pick(one("#cardStage"), "lost"); ${asked} const own = one("dialog.ask input"); own.value = "Своя"; own.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", cancelable: true })); ${gone} const v = one("#cardStage").value; one("#cancelBtn").click(); return [v, toasts().some((t) => /Статус не збережено/.test(t))];`), ["new", true]);
	same("список: «Скасувати» повертає попередній статус на місце", await js(`const sel = () => one('[data-stage="${id}"]'); pick(sel(), "lost"); ${asked} one("dialog.ask [data-no]").click(); ${gone} return sel().value;`), "new");
	same("список: без причини — теж можна", await js(`pick(one('[data-stage="${id}"]'), "lost"); ${asked} one("dialog.ask [data-yes]").click(); ${gone} return state.data.deals.find((d) => d.id === ${id}).stage;`), "lost");
	await one("PUT", "/api/deals/" + id, { lost_reason: "Передумали" });
	same("розділ «Відмовлено»: причину видно й за нею знаходить пошук", await js(`await pollNewOrders(); one('#nav [data-tab="stage:lost"]').click(); await rest(50); const a = /Передумали/.test(text("#view .col-status div")); put("#q", "передумали"); await rest(50); const n = document.querySelectorAll("#view tbody tr").length; put("#q", "дорого"); await rest(50); const z = document.querySelectorAll("#view tbody tr").length; put("#q", ""); await rest(50); return [a, n, z];`), [true, 1, 0]);
	same("форма «Редагувати»: питає так само, «Скасувати» лишає у формі", await js(`openForm("deals", state.data.deals.find((d) => d.id === ${two})); pick(one("#f_stage"), "lost"); one("#saveBtn").click(); ${asked} one("dialog.ask [data-no]").click(); ${gone} const still = one("#modal").open && one("#f_stage").value; one("#saveBtn").click(); ${asked} one('dialog.ask [data-why="Немає в наявності"]').click(); await till(() => !one("#modal").open); return still;`), "lost");
	same("… записано", await base(), ["lost: Передумали", "lost: Немає в наявності"]);
	await one("PUT", "/api/deals/" + two, { stage: "new" });
	await one("PUT", "/api/deals/" + id, { stage: "contacted" });

	/* ---------- Позначки ---------- */
	await js('await pollNewOrders(); one(\'#nav [data-tab="deals"]\').click(); return 1;');
	same("позначка з картки: два натискання — і замовлення застерігає", await js(`openDealCard(${id}); await rest(50); const before = !!one("#fields .banner"); one("#tagsBtn").click(); await till(() => one('[data-tag="Не забирає"]')); one('[data-tag="Не забирає"]').click(); one('[data-tag="Опт"]').click(); const typed = one("#f_tags").value, on = [...document.querySelectorAll('[data-tag][aria-pressed="true"]')].map((b) => b.dataset.tag);
		one("#saveBtn").click(); await till(() => one("#fields .banner")); return [before, typed, on, text("#fields .banner"), [...document.querySelectorAll("#fields .tags .pill")].map((x) => x.textContent)];`),
		[false, "Не забирає, Опт", ["Опт", "Не забирає"], "⚠ Клієнт не забирає посилки. Перед відправкою візьміть передоплату або перетелефонуйте.", ["Опт", "Не забирає"]]);
	await shot("card-tags");
	same("у виконаному замовленні застерігати пізно", await js(`pick(one("#cardStage"), "won"); await till(() => !one("#fields .banner")); const r = [!!one("#fields .banner"), !!one("#fields .tags .pill.bad")]; pick(one("#cardStage"), "contacted"); await till(() => one("#fields .banner")); one("#cancelBtn").click(); return r;`), [false, true]);
	same("у списку замовлень позначки видно, пошук за ними працює", await js(`const n = document.querySelectorAll("#view .c-name .pill.bad").length; put("#q", "не забирає"); await rest(50); const f = document.querySelectorAll("#view tbody tr").length; put("#q", ""); await rest(50); return [n, f];`), [2, 2]);
	await shot("list");
	same("нове замовлення цьому клієнтові — застереження ще у формі", await js(`openForm("deals", null); const a = !!one("#clientTags .banner"); pick(one("#f_contact_id"), "${client}"); const b = !!one("#clientTags .banner"); pick(one("#f_contact_id"), ""); const c = !!one("#clientTags .banner"); one("#cancelBtn").click(); return [a, b, c];`), [false, true, false]);
	await one("POST", "/api/contacts", { first_name: "Петро", tags: "VIP" });
	await js("await pollNewOrders(); return 1;");
	await p.go("contacts");
	same("«Контакти»: фільтр за позначкою, разом зі своїми", await js(`const sel = () => one('[data-filter="contacts.kind"]'), names = () => [...document.querySelectorAll("#view tbody .c-full_name")].map((x) => x.firstChild.data); const opts = [...sel().options].map((o) => o.textContent).filter((t) => /Позначка/.test(t)); pick(sel(), "tag:VIP"); await rest(50); const v = names(); pick(sel(), "tag:Опт"); await rest(50); return [opts, v, names()];`),
		[["Позначка: Постійний", "Позначка: Опт", "Позначка: Не забирає", "Позначка: VIP"], ["Петро"], ["Оля Коваль"]]);
	same("позначку зняли — фільтр за нею не ховає всіх", await js(`pick(one('[data-filter="contacts.kind"]'), "tag:VIP"); await rest(50); const c = state.data.contacts.find((x) => x.tags === "VIP"); openForm("contacts", c); await rest(50); one('[data-tag="VIP"]').click(); const v = one("#f_tags").value; one("#saveBtn").click(); await till(() => !one("#modal").open); await rest(100); return [v, one('[data-filter="contacts.kind"]').value, document.querySelectorAll("#view tbody tr").length];`), ["", "all", 2]);
	same("незбережена позначка — перед закриттям питає", await js(`openForm("contacts", state.data.contacts.find((x) => x.id === ${client})); await rest(50); one('[data-tag="Постійний"]').click(); one("#modal").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true })); ${asked} one("dialog.ask .primary").click(); await till(() => !one("#modal").open); return state.data.contacts.find((x) => x.id === ${client}).tags;`), "Опт, Не забирає");

	/* ---------- Список закупівлі ---------- */
	await p.go("products");
	const list = '[...document.querySelectorAll("#buyBox tbody tr")].map((r) => [r.querySelector("button").textContent, r.querySelector("input").value])';
	same("список: нові замовлення враховано, зайвого немає", await js(`one("[data-buying]").click(); await till(() => one("#buyBox table")); return [${list}, text("#buyBox tr .muted"), text("#buySum")];`),
		[[["Фара ліва", "4"], ["Дзеркало", ""]], "є 4 · у нових замовленнях 3 · мінімум 2 · замовляли за 30 днів: 3", "Товарів: 1, штук: 4, за собівартістю 1 200 ₴"]);
	await shot("buying");
	same("вписана кількість: копія й сума — з нею", await js(`window.copied = ""; navigator.clipboard.writeText = async (t) => { copied = t; }; put('[data-buy="${mirror.id}"]', "5"); put('[data-buy="${lamp.id}"]', "7"); one("#buyCopy").click(); await rest(50); return [copied.split("\\n"), text("#buySum")];`),
		[["Фара ліва · ID " + lamp.slug + " — 7 шт.", "Дзеркало · ID " + mirror.slug + " — 5 шт."], "Товарів: 2, штук: 12, за собівартістю 2 100 ₴ (ще в 1 вона невідома)"]);
	same("CSV — ті самі числа, а CSV «Складу» під вікном не зачеплено", await js(`const under = [...shownIds].join(); window.file = null; URL.createObjectURL = (b) => { file = b; return "blob:x"; }; HTMLAnchorElement.prototype.click = () => {}; one('[data-csv="resource=purchase"]').click(); await till(() => file); const rows = (await file.text()).trim().split("\\r\\n").slice(1).map((l) => l.split(";").slice(1, 3)); return [rows, shownIds.join() === under];`), [[["Фара ліва", "7"], ["Дзеркало", "5"]], true]);
	same("хибне число: про нього сказано, нічого не скопійовано", await js(`copied = ""; put('[data-buy="${mirror.id}"]', "1.5"); one("#buyCopy").click(); await rest(30); const r = [copied, toasts().at(-1), document.activeElement.dataset.buy]; put('[data-buy="${mirror.id}"]', "5"); return r;`), ["", "«Дзеркало»: кількість — ціле число від 0", String(mirror.id)]);
	same("закрили й відкрили: вписане на місці, зайвих питань немає", await js(`one("#cancelBtn").click(); await rest(30); const q = !!one("dialog.ask") || one("#modal").open; one("[data-buying]").click(); await till(() => one("#buyBox table")); return [q, ${list}];`), [false, [["Фара ліва", "7"], ["Дзеркало", "5"]]]);
	same("товар надійшов: прихід просто зі списку, далі — знову список, уже без нього", await js(`one('[data-buy-open="${lamp.id}"]').click(); await till(() => one("#mvQty")); put("#mvQty", "7"); one("#saveBtn").click(); await till(() => one("#buyBox table")); return [${list}, state.data.products.find((x) => x.id === ${lamp.id}).stock];`), [[["Дзеркало", "5"]], 11]);
	same("«Закрити» у вікні товару теж вертає до списку", await js(`one("[data-buy-open]").click(); await till(() => one("#mvQty")); one("#cancelBtn").click(); await till(() => one("#buyBox table")); return ${list};`), [["Дзеркало", "5"]]);
	same("збій: сказано, «Повторити» завантажує", await js(`one("#cancelBtn").click(); broken = "products/purchase"; one("[data-buying]").click(); await till(() => one("#buyAgain")); const t = text("#buyBox"), acts = getComputedStyle(one("#buyActs")).display; broken = ""; one("#buyAgain").click(); await till(() => one("#buyBox table")); one("#cancelBtn").click(); return [/збій бази/.test(t), acts];`), [true, "none"]);

	/* ---------- «Звіти» ---------- */
	await one("PUT", "/api/deals/" + id, { stage: "lost", lost_reason: "Дорого" });
	await one("PUT", "/api/deals/" + two, { stage: "lost" });
	await p.go("reports");
	await p.until('document.querySelector("#spAdd")');
	same("причини відмов у «Звітах»", await js(`state.report.from = "2020-01-01"; state.report.to = "2030-01-01"; await loadReport(); await rest(50); const box = [...document.querySelectorAll(".rep-grid .panel")].find((x) => /Причини відмов/.test(x.querySelector("h2").textContent)); box.scrollIntoView(); return [...box.querySelectorAll("tbody tr")].map((r) => [...r.cells].map((c) => c.textContent));`), [["Дорого", "1", "900"], ["Не вказано", "1", "1 500"]]);
	await shot("report");
	same("… звідти ж — список закупівлі", await js('one(".rep-grid [data-buying]").click(); await till(() => one("#buyBox table")); one("#cancelBtn").click(); return 1;'), 1);

	/* ---------- Телефон ---------- */
	await one("PUT", "/api/contacts/" + client, { tags: "Постійний, Опт, Не забирає, Дуже довга власна позначка на всі сорок!" });
	await js("await pollNewOrders(); return 1;");
	await p.tab.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
	for (const [name, code, box] of [["список відмов", 'openTab("stage:lost");', "#view"], ["картка", `openDealCard(${id});`, "#modal .sheet"], ["вікно причини", `one("#cancelBtn").click(); askLost(${id});`, "dialog.ask"], ["контакт", `one("dialog.ask [data-no]").click(); openForm("contacts", state.data.contacts.find((x) => x.id === ${client}));`, "#modal .sheet"], ["закупівля", 'one("#cancelBtn").click(); openBuying(); await till(() => one("#buyBox table"));', "#modal .sheet"]]) {
		const wide = await js(`${code} await rest(150); const box = one(${JSON.stringify(box)}); return [box.scrollWidth - box.clientWidth, document.documentElement.scrollWidth - innerWidth];`);
		ok("телефон, " + name + ": без прокрутки вбік", wide.every((n) => n <= 0), wide);
		await shot("phone-" + name.replace(/ /g, "-"));
	}
	ok("помилок на сторінці немає", !p.tab.errors.length, p.tab.errors);
} catch (e) { ok("тест дійшов до кінця", false, String(e.stack || e)); } finally { await br.close(); }
console.log(result.bad ? `\nПомилок: ${result.bad}` : "\nУсе гаразд");
process.exit(result.bad ? 1 : 0);
