/*
 * «Замовлення №2» і «ТТН: 2045…» у пошуку — так номер пишуть клієнти, картка й Telegram; ціна, яку змінив менеджер, — не «ціна на сайті»;
 * товар із пробілом у назві; готовий текст, що лишився без назви чи без тексту.
 *   node tests/own-words.mjs
 */
import { site, page, tools, br, ok, result } from "./crm-page.mjs";

const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);

try {
	const s = await site("later"), make = async (path, body) => (await s.api("POST", "/api/" + path, body)).body;
	for (const [name, slug] of [["Фільтр", "8"], ["Свічка", "9"]]) await make("products", { name, slug, price_minor: 7000, stock: 50 });
	const ivan = await make("contacts", { first_name: "Іван", last_name: "Петренко", phone: "0671234567" });
	const deal = await make("deals", { title: "Бампер", contact_id: ivan.id, items: [{ slug: "8", quantity: 1 }, { slug: "9", quantity: 1 }] }), id = deal.id;
	const swap = await make("deals", { title: "Капот", contact_id: ivan.id, amount: 5, notes: `Обмін до замовлення №${id}` });
	// Сусід, у якого збігаються лише слова: «Замовлення» — у нотатці, «№2…» — у відділенні
	await make("deals", { title: "Двері", amount: 5, notes: "Замовлення з сайту", delivery: { name: "Ганна", type: "np_branch", city: "Київ", branch: `Відділення №${id}0` } });
	await make("shipments", { deal_id: id, number: "20450000000063", city: "Київ" });
	await make("activities", { subject: "Подзвонити", type: "call", deal_id: id });
	await make("activities", { subject: "Купити скотч", type: "task" });
	const p = await page(s), js = await tools(p);

	/* ---------- пошук ---------- */
	const search = async (tab, rows, list) => {
		await p.go(tab);
		return js(`const out = {}; for (const q of ${JSON.stringify(list)}) { put("#q", q); await rest(30); out[q] = ${rows}; } put("#q", ""); await rest(30); return out`);
	};
	const DEALS = `[...document.querySelectorAll("#view tr[data-open]")].map((t) => Number(t.dataset.open))`, ROWS = `document.querySelectorAll("#view tbody tr").length`;
	same("«Замовлення»: номер разом зі словами довкола нього", await search("deals", DEALS, [`№${id}`, `Замовлення №${id}`, `замовлення # ${id}`, `🛒 Нове замовлення #${id}`, `Замовлення №${id} · Бампер`, `Петренко, замовлення №${id}`, "ТТН: 20450000000063", "ттн 2045 0000 0000 63"]), {
		[`№${id}`]: [id], [`Замовлення №${id}`]: [id, swap.id], [`замовлення # ${id}`]: [id, swap.id], [`🛒 Нове замовлення #${id}`]: [id, swap.id], [`Замовлення №${id} · Бампер`]: [id],
		[`Петренко, замовлення №${id}`]: [swap.id, id], "ТТН: 20450000000063": [id], "ттн 2045 0000 0000 63": [id] });
	same("… а саме слово шукається, як і раніше", await search("deals", `${DEALS}.length`, ["замовлення", "ТТН"]), { "замовлення": 2, "ТТН": 0 });
	same("«Завдання»", await search("activities", ROWS, [`№${id}`, `Замовлення №${id}`, `Замовлення №${id} · Бампер`, `замовлення №${id}9`]), { [`№${id}`]: 1, [`Замовлення №${id}`]: 1, [`Замовлення №${id} · Бампер`]: 1, [`замовлення №${id}9`]: 0 });
	same("«Посилки»", await search("shipments", ROWS, [`Замовлення №${id}`, `Замовлення №${id} · Бампер`, "ТТН: 20450000000063", `замовлення №${id}9`]), { [`Замовлення №${id}`]: 1, [`Замовлення №${id} · Бампер`]: 1, "ТТН: 20450000000063": 1, [`замовлення №${id}9`]: 0 });

	/* ---------- ціна: розбіжність із сайтом і ціна менеджера ---------- */
	const [filter, candle] = await s.rows(`SELECT id FROM deal_items WHERE deal_id = ${id} ORDER BY id`);
	await s.rows(`UPDATE deal_items SET client_price_minor = CASE id WHEN ${filter.id} THEN 7000 ELSE 6500 END WHERE deal_id = ${id} RETURNING id`); // ціну сайту має кожна позиція замовлення з кошика
	const warns = (box) => `[...document.querySelectorAll('${box} .price-warn')].map((x) => x.textContent)`;
	await js(`await load(); return 1`);
	await p.go("deals");
	same("ціна на сайті справді інша — попередження є", await js(`openDealCard(${id}); return ${warns("#fields")}`), ["⚠ ціна на сайті 65"]);
	const price = (item, v) => js(`const el = one('#fields [data-item-price="${item}"]'); el.focus(); pick(el, "${v}"); await till(() => one('#fields [data-item-price="${item}"]')?.defaultValue === "${v}"); await rest(60); return ${warns("#fields")}`);
	same("менеджер дав знижку — сайт ні до чого, а попередження про інший товар лишилося", await price(filter.id, "60"), ["⚠ ціна на сайті 65"]);
	same("змінена кількість попередження не знімає", await js(`const el = one('#fields [data-item="${candle.id}"]'); el.focus(); pick(el, "2"); await till(() => one('#fields [data-item="${candle.id}"]')?.defaultValue === "2"); await rest(60); return ${warns("#fields")}`), ["⚠ ціна на сайті 65"]);
	same("… а своя ціна — знімає, у списку теж", [await price(candle.id, "68"), await js(`closeForm(); await rest(60); return ${warns(`tr[data-open="${id}"]`)}`)], [[], []]);
	same("ціни й сума — ті, що вписав менеджер", await s.rows(`SELECT (SELECT group_concat(unit_price_minor) FROM deal_items WHERE deal_id = d.id) AS prices, amount FROM deals d WHERE id = ${id}`), [{ prices: "6000,6800", amount: 196 }]);

	/* ---------- товар із пробілом у назві ---------- */
	await p.go("products");
	await js(`one("#newBtn").click(); put("#f_name", "  Дзеркало  ліве "); put("#f_slug", "50"); put("#f_price", "50"); one("#saveBtn").click(); return till(() => state.data.products.some((x) => x.slug === "50"))`);
	same("форма товару: пробілів по краях назви в базі немає", await s.rows("SELECT name FROM products WHERE slug = '50'"), [{ name: "Дзеркало  ліве" }]);
	await s.rows("UPDATE products SET name = ' Дзеркало  ліве' WHERE slug = '50' RETURNING id"); // записаний раніше
	same("записаний раніше з пробілом: додається і з підказки, і за назвою", await js(`await load(); const out = []; openForm("deals", null);
		for (const v of [[...document.querySelectorAll("#itemProducts option")].find((o) => o.value.includes("ID 50")).value, "дзеркало ліве", "50"]) { put("#itemProduct", v); one("#itemAdd").click(); await rest(40); out.push(text("#itemErr") || draft.at(-1)?.slug); }
		closeForm(); return [out, draft.length]`), [["50", "50", "50"], 3]);

	/* ---------- готові тексти ---------- */
	await p.go("settings");
	const save = (v) => js(`put("#tplText", ${JSON.stringify(v)}); one("#tplSave").click(); await till(() => /Збережено|Помилка/.test(text("#tplMsg"))); return [text("#tplMsg"), one("#tplText").value]`);
	const broken = "Оплата\nДобрий день! Ось реквізити.\n\nДякуємо за замовлення!";
	const [said, left] = await save(broken);
	ok("абзац після порожнього рядка: CRM каже, що з ним не так, і нічого не зберігає", /Помилка/.test(said) && said.includes("«Дякуємо за замовлення!»") && said.includes("порожній рядок") && left === broken, [said, left]);
	same("… у базі лишилось, як було", await s.rows("SELECT value FROM settings WHERE key = 'msg_templates'"), []);
	same("без порожнього рядка — зберігається цілим", await save(broken.replace("\n\n", "\n")), ["Збережено. Кнопок: 1", broken.replace("\n\n", "\n")]);
	same("текст кнопки — обидва абзаци", await js(`return msgTemplates()`), [{ name: "Оплата", text: "Добрий день! Ось реквізити.\nДякуємо за замовлення!" }]);
	same("порожнє поле — стандартні тексти", (await save(""))[0], "Збережено. Кнопок: 4");

	same("помилок на сторінці немає", p.tab.errors, []);
} catch (e) { ok("тест дійшов до кінця", false, String(e.stack || e)); }
await br.close();
console.log(result.bad ? "Не пройшло: " + result.bad : "Усе гаразд");
process.exit(result.bad ? 1 : 0);
