/*
 * Магазин одягу очима покупця: вибір розміру й кошик, замовлення з ID розміру, нові ціни від сервера, інші кольори, таблиця розмірів, фільтри каталогу.
 *
 *   node tests/clothes.mjs            — перевірити
 *   node tests/clothes.mjs --shots DIR — ще й зберегти знімки сторінок у теку DIR
 *
 * Сайт збирає справжня адмінка з робочої теки: у нинішні дані тут додаються поля з kinds.json і кілька товарів. CRM — підробка: у мережу нічого не йде.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { work, chrome, newTab, adminFiles } from "./chrome.mjs";

const TAIL = `globalThis.READY = { D, buildSite, validateSite };`;
const shots = process.argv[2] === "--shots" ? process.argv[3] : "";
const out = [];
const ok = (name, x, more = "") => { out.push(!!x); console.log(`${x ? "✓" : "✗"} ${name}${x ? "" : `\n    ${JSON.stringify(more)?.slice(0, 1500)}`}`); };

const base = JSON.parse(work("base.json")), kind = JSON.parse(work("kinds.json")).find((k) => k.id === "clothes");
const photo = base.media.filter((m) => m.sizes).map((m) => m.src);
for (const c of base.collections) for (const f of kind.fields[c.slug] || []) if (!c.fields.some((x) => x.slug === f.slug)) { const { after, ...x } = f; c.fields.push(x); }
base.site.orderApiUrl = "https://api.test/api/public/order";
base.site.checkout.delivery.push({ id: "ukr", type: "ukrposhta", label: "Укрпошта", note: "", enabled: true });
base.theme.photoRatio = "portrait";
const day = "2026-01-02T03:04:05.000Z", row = (id, slug, title, more) => ({ id, slug, title, status: "published", updated: day, published: day, currency: "UAH", inStock: true, description: "Опис", category: "TC1", gallery: [], ...more });
const size = (id, name, more) => ({ id, name, crmId: "", inStock: true, ...more });
base.categories = [{ id: "TC1", slug: "sorochky", title: "Сорочки", status: "published", updated: day, published: day, image: photo[0], size_chart: "Розмір | Груди, см | Талія, см\nS | 88–92 | 70–74\nM | 92–96 | 74–78" }];
base.products = [
	row("T1", "sorochka-bila", "Сорочка лляна", { price: 1200, color: "Білий", model: "L-1", image: photo[0], gallery: photo.slice(1, 3), variants: [size("a", "S", { crmId: "sb-s" }), size("b", "M", { crmId: "sb-m" }), size("c", "L", { crmId: "sb-l", price: 1350 }), size("d", "XL", { crmId: "sb-xl", inStock: false })] }),
	row("T2", "sorochka-chorna", "Сорочка лляна", { price: 1200, color: "Чорний", model: "L-1", image: photo[1], variants: [size("a", "M", { crmId: "sc-m" })] }),
	row("T3", "remin", "Ремінь", { price: 400, color: "чорний", image: photo[2], crmId: "remin" }),
	row("T4", "kepka", "Кепка", { price: 300, color: "Білий", image: "", variants: [size("a", "M", { crmId: "k-m", inStock: false })] }),
];
const br = await chrome();
try {
	const admin = await newTab(br, adminFiles(work, base, JSON.parse(work("components.json")), TAIL));
	await admin.open("index.html");
	const files = new Map(await admin.run(`READY.buildSite().filter(([, t]) => typeof t === "string")`));
	const sent = [];
	let reply = null;
	const net = ({ url, method, body }) => {
		if (/\/order$/.test(url.pathname) && method === "POST") { sent.push(JSON.parse(body)); return reply || { status: 201, body: '{"ok":true,"orderNumber":"7"}' }; }
		return null;
	};
	let real = !!shots;
	const pic = (f) => { if (real && f.startsWith("media/")) try { return readFileSync(new URL("../admin/" + f, import.meta.url)); } catch {} return null; }; // фото потрібні лише знімкам і перевірці форми фото
	const s = await newTab(br, (f) => pic(f) ?? files.get(f) ?? files.get(f.replace(/\/?$/, "/index.html")) ?? null, { net });
	const go = async (f, q = "") => { await s.open(f + q); await s.run("(globalThis.READY = 1)", `document.readyState === "complete" && location.pathname === "/${f}"`); };
	const shot = async (name, at = "body", width = 1280, height = 900) => {
		if (!shots) return;
		await s.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
		await s.run(`(document.querySelector(${JSON.stringify(at)}).scrollIntoView({ block: "start", behavior: "instant" }), scrollBy(0, -100), 1)`);
		await new Promise((r) => setTimeout(r, 600));
		const { data } = await s.send("Page.captureScreenshot", { format: "png" });
		writeFileSync(join(shots, name + ".png"), Buffer.from(data, "base64"));
		await s.send("Emulation.clearDeviceMetricsOverride");
	};
	const cart = () => s.run(`JSON.parse(localStorage["site-cart"] || "[]")`);

	/* ---------- розмір ---------- */
	await go("shop/sorochka-bila/index.html");
	const add = `(document.querySelector(".product-detail [data-add-to-cart]").click(), 1)`, pick = (v) => s.run(`(document.querySelector('[data-options] input[value="${v}"]').click(), 1)`), price = `document.querySelector(".product-detail .product-price .strong").textContent`, note = `document.querySelector("[data-options-note]").textContent`;
	const from = await s.run(price);
	await s.run(add);
	ok("без вибору розміру товар у кошик не йде: видно підказку, фокус — на розмірах", !(await cart()).length && (await s.run(note)) === "Спершу оберіть розмір." && (await s.run(`document.activeElement.value`)) === "S", [await cart(), await s.run(note)]);
	await shot("product-hint", ".product-detail");
	await pick("L");
	const large = await s.run(price);
	ok("ціна: «від …» до вибору, ціна розміру — після", /від .*1.200/.test(from) && /1.350/.test(large) && !/від/.test(large) && (await s.run(note)) === "", [from, large]);
	ok("розпроданий розмір видно, але не обрати", await s.run(`document.querySelector('[data-options] input[value="XL"]').disabled && !!document.querySelector('[data-options] input[value="XL"]').closest("label").getBoundingClientRect().width`));
	await s.run(add);
	await pick("M"); await s.run(add); await s.run(add);
	const two = await cart();
	ok("два розміри — два рядки кошика, кожен зі своїм ID, ціною й кількістю", two.map((x) => [x.title, x.variant, x.crmId, x.price, x.qty].join("/")).join() === "Сорочка лляна, розмір L/L/sb-l/135000/1,Сорочка лляна, розмір M/M/sb-m/120000/2", two);
	ok("адреса несе обраний розмір", (await s.run("location.search")) === "?option=M");
	await go("shop/sorochka-bila/index.html", "?option=L");
	ok("посилання з ?option= відкриває товар уже з розміром", (await s.run(`document.querySelector("[data-options] input:checked").value`)) === "L" && /1.350/.test(await s.run(price)));
	await go("shop/sorochka-chorna/index.html");
	ok("єдиний розмір обрано одразу", (await s.run(`document.querySelector("[data-options] input:checked")?.value`)) === "M");
	const colors = await s.run(`[...document.querySelectorAll(".product-colors a")].map((a) => [a.title, a.getAttribute("aria-current"), new URL(a.href).pathname].join("|"))`);
	ok("кольори моделі: обидва товари, цей позначено", colors.join() === "Білий||/shop/sorochka-bila/,Чорний|page|/shop/sorochka-chorna/", colors);
	ok("таблиця розмірів — з категорії", (await s.run(`[...document.querySelectorAll(".product-sizes tr")].map((r) => [...r.children].map((c) => c.textContent).join("|")).join("/")`)) === "Розмір|Груди, см|Талія, см/S|88–92|70–74/M|92–96|74–78");
	await go("shop/remin/index.html");
	await s.run(add);
	const plain = (await cart()).at(-1);
	ok("товар без розмірів — у кошик одразу, без вибору", plain.crmId === "remin" && !("variant" in plain) && !(await s.run(`!!document.querySelector("[data-options], .product-sizes, .product-colors")`)), plain);
	await go("shop/kepka/index.html");
	ok("усі розміри розпродано — кнопки немає", !(await s.run(`!!document.querySelector(".product-detail [data-add-to-cart]")`)) && (await s.run(`!!document.querySelector(".product-detail .card__soldout")`)));

	/* ---------- замовлення ---------- */
	await go("cart/index.html");
	await shot("cart");
	const order = async () => {
		await s.run(`(() => { const f = document.querySelector("[data-cart-form]"); const form = f.matches("form") ? f : f.querySelector("form") || f.closest("form");
			[...form.querySelectorAll("[name=delivery]")].find((x) => !/^np_/.test(x.dataset.type || "")).click();
			for (const i of form.querySelectorAll("input:not([type=radio]):not([type=checkbox]):not([name=website])")) if (i.name && !i.value) i.value = "1";
			form.elements.name.value = "Іван Тест"; form.elements.phone.value = "+380000000050"; form.elements.email && (form.elements.email.value = "");
			form.elements.consent.checked = true; form.noValidate = true; form.requestSubmit(); return 1; })()`);
		await s.run("1", `!document.querySelector("[data-cart-form] [type=submit], form[data-cart-form] [type=submit]").disabled`);
	};
	// сервер каже нову ціну розміру M: змінитися має лише він
	const sizes = (await cart()).map((x) => x.variant || "");
	reply = { status: 409, body: JSON.stringify({ error: "Ціна змінилася", price_changed: [{ index: sizes.indexOf("M"), crmId: "sb-m", unitPriceMinor: 125000 }] }) };
	await order();
	const items = sent.at(-1).items;
	ok("замовлення: ID CRM, назва й ціна — обраного розміру", items.map((x) => [x.crmId, x.title, x.unitPriceMinor, x.quantity].join("/")).join() === "sb-l/Сорочка лляна, розмір L/135000/1,sb-m/Сорочка лляна, розмір M/120000/2,remin/Ремінь/40000/1", items);
	ok("нова ціна від сервера — лише в того розміру", (await cart()).map((x) => x.price).join() === "135000,125000,40000", [await cart(), await s.run(`document.querySelector("[data-cart-status]").textContent`)]);
	reply = null;
	await order();
	ok("повторене замовлення прийнято, кошик порожній", sent.length === 2 && !(await cart()).length, sent.length);

	/* ---------- каталог ---------- */
	await go("shop/index.html");
	const shown = `[...document.querySelectorAll("[data-fv]")].filter((x) => x.getBoundingClientRect().height).map((x) => x.querySelector("a").getAttribute("href").split("/").filter(Boolean).at(-1)).sort().join()`;
	const tick = (name, value) => s.run(`(() => { const i = document.querySelector('[data-shop-filter] input[name="${name}"][value="${value}"]'); i.closest("details").open = true; i.click(); return 1; })()`), found = `document.querySelector("[data-filter-found]").textContent`;
	ok("картка з розмірами веде обирати, без розмірів — кладе в кошик", (await s.run(`[...document.querySelectorAll("[data-fv]")].map((x) => x.querySelector("a.btn, button.btn, .card__soldout")?.textContent.trim()).sort().join()`)) === "Немає в наявності,Обрати розмір,Обрати розмір,У кошик" || (await s.run(`document.querySelectorAll("[data-fv] a.btn").length`)) === 2, await s.run(`[...document.querySelectorAll("[data-fv]")].map((x) => x.innerText)`));
	const groups = await s.run(`[...document.querySelectorAll("[data-shop-filter] details")].map((d) => d.querySelector("summary").textContent + ":" + [...d.querySelectorAll("input")].map((i) => i.value).join("/")).join()`);
	ok("фільтри: лише поля, де є з чого вибрати; розміри — за зростанням, «чорний» і «Чорний» — разом", groups === "Колір:Білий/Чорний,Розмір:S/M/L,Показати:В наявності,Ціна:/", groups);
	const all = await s.run(shown);
	await shot("catalog", "[data-shop-filter]");
	await tick("color", "Чорний");
	const black = await s.run(shown);
	await shot("catalog-filter", "[data-shop-filter]");
	await tick("variants", "S");
	const nothing = [await s.run(shown), await s.run(`!document.querySelector("[data-filter-none]").hidden`), await s.run(found)];
	await tick("variants", "M");
	ok("фільтр: значення одного поля — «або», різних полів — «і»", all.split(",").length === 4 && black === "remin,sorochka-chorna" && nothing.join("|") === "|true|Знайдено: 0" && (await s.run(shown)) === "sorochka-chorna", [all, black, nothing, await s.run(shown)]);
	const at = await s.run("location.search");
	await go("shop/index.html", at);
	ok("обране лежить в адресі: посилання й «Назад» його повертають", new URLSearchParams(at).getAll("variants").join() === "S,M" && (await s.run(shown)) === "sorochka-chorna" && (await s.run(found)) === "Знайдено: 1", at);
	await s.run(`(document.querySelector("[data-filter-reset]").click(), 1)`);
	ok("«Скинути фільтри» показує все", (await s.run(shown)) === all && (await s.run("location.search")) === "" && (await s.run(`document.querySelector("[data-filter-foot]").hidden`)), await s.run(shown));
	await s.run(`(document.querySelector("[data-shop-filter] summary").click(), 1)`);
	await s.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
	ok("Escape закриває список фільтра", !(await s.run(`!!document.querySelector("[data-shop-filter] details[open]")`)));
	await go("shop/category/sorochky/index.html");
	ok("фільтри є й у категорії, а на головній — ні", (await s.run(`!!document.querySelector("[data-shop-filter] input")`)) && !/<form[^>]*data-shop-filter/.test(files.get("index.html")));

	/* ---------- телефон ---------- */
	await s.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
	const wide = [];
	for (const f of ["shop/sorochka-bila/index.html", "shop/index.html"]) {
		await go(f);
		await s.run(`(document.querySelectorAll(".product-main ~ details, .product-sizes, [data-shop-filter] details:first-of-type").forEach((d) => { d.open = true; }), 1)`);
		wide.push(await s.run("document.documentElement.scrollWidth"));
		wide.push(...(await s.run(`[...document.querySelectorAll(".product-options__item > span, .shop-filter__group summary")].map((x) => Math.round(x.getBoundingClientRect().height)).filter((h) => h < 44)`)));
		await shot("phone-" + f.split("/")[1].replace(".html", ""), f === "shop/index.html" ? "[data-shop-filter]" : ".product-detail h1", 360, 780);
		await s.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
	}
	ok("телефон 360 px: нічого не вилазить, розміри й фільтри — від 44 px", wide.join() === "360,360", wide);

	/* ---------- форма фото: «як саме фото» і галерея ---------- */
	real = true;
	const shapes = base.media.filter((m) => m.sizes && m.width && m.height).sort((a, b) => a.width / a.height - b.width / b.height), few = [shapes[0], shapes.at(-1), shapes[shapes.length >> 1]];
	const second = await admin.run(`(() => {
		const { D } = READY, pics = ${JSON.stringify(few.map((m) => m.src))}, home = D.pages.find((p) => p.slug === "home" && !p.deleted);
		D.theme.photoRatio = "auto";
		D.products.slice(0, 3).forEach((p, i) => { p.image = pics[i]; p.gallery = i ? [] : [pics[1]]; });
		const images = Array.from({ length: 8 }, (_, i) => ({ image: { image: pics[i % 3] } })), g = (key, v) => ({ _type: "marketing_gallery", _key: key, values: { images, anchor_id: key, ...v } });
		home.blocks = [g("old", { columns: "4" }), g("small", { size: "s", ratio: "1x1" }), g("big", { size: "l", ratio: "auto" }), g("full", { size: "full", ratio: "16x9" }), g("odd", { size: "constructor", ratio: "constructor" }), { _type: "shop_featured", _key: "f", values: { product_slug: D.products[0].slug } }];
		return READY.buildSite().filter(([, t]) => typeof t === "string");
	})()`);
	for (const [k, t] of second) files.set(k, t);
	const loaded = `Promise.all([...document.images].map((i) => { i.loading = "eager"; return i.decode().catch(() => 0); })).then(() => 1)`;
	/** Наскільки форма рамки відрізняється від форми самого фото; 0 — нічого не обрізано. */
	const cut = (at) => s.run(`${loaded}.then(() => [...document.querySelectorAll(${JSON.stringify(at)})].filter((x) => x.querySelector("img")).map((x) => { const r = x.getBoundingClientRect(), i = x.querySelector("img"); return Math.abs(r.width / r.height / (i.naturalWidth / i.naturalHeight) - 1); }))`);
	const whole = (list, n) => list.length === n && list.every((x) => x < 0.02);
	const inRow = () => s.run(`${loaded}.then(() => [...document.querySelectorAll("main ul.grid")].slice(0, 5).map((u) => { const top = [...u.children].map((x) => Math.round(x.getBoundingClientRect().top)); return top.filter((t) => t === top[0]).length; }).join())`);
	for (const [name, width, rows] of [["компʼютер", 1280, "4,8,3,1,3"], ["телефон", 360, "1,2,1,1,1"]]) {
		await s.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: width < 700 });
		await go("shop/index.html");
		const cards = await cut("[data-fv] a.media"), empty = await s.run(`[...document.querySelectorAll("[data-fv] a.media.ratio-1")].map((x) => { const r = x.getBoundingClientRect(); return Math.round(r.width - r.height); }).join()`);
		ok(`${name}: картка товару — за пропорціями фото; без фото — квадрат`, whole(cards, 3) && empty === "0", [cards, empty]);
		await go("index.html");
		const row = await inRow(), auto = await cut("#big figure"), feat = await cut(".featured__media");
		ok(`${name}: галерея — фото в ряду за розміром (${rows}), «як саме фото» не обрізає`, row === rows && whole(auto, 8) && whole(feat, 1), [row, auto, feat]);
		ok(`${name}: галерея й картки не вилазять за екран`, (await s.run("document.documentElement.scrollWidth - innerWidth")) <= 0);
	}
	const forms = await s.run(`["old", "small", "full", "odd"].map((k) => [...document.querySelector("#" + k + " figure").classList].find((c) => c.startsWith("ratio-"))).join()`);
	ok("галерея: форма фото; чуже значення — як типове", forms === "ratio-4x3,ratio-1,ratio-16x9,ratio-4x3", forms);
	await s.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
	await go("shop/sorochka-bila/index.html");
	const before = await cut(".product-main");
	await s.run(`(document.querySelectorAll("[data-gallery-thumb]")[1].click(), 1)`);
	const after = await cut(".product-main");
	ok("сторінка товару: головне фото ціле й після вибору іншого", whole(before, 1) && whole(after, 1), [before, after]);
	await s.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 300, deviceScaleFactor: 1, mobile: false });
	const low = await cut(".product-main"), high = await s.run(`document.querySelector(".product-main").getBoundingClientRect().height`);
	ok("сторінка товару: фото, вище за екран, зменшене разом із рамкою — без смуг з боків", whole(low, 1) && high <= 271, [low, high]);
	await s.send("Emulation.clearDeviceMetricsOverride");
	/* ---------- стара ціна й знижка — для обраного розміру ---------- */
	const third = await admin.run(`(() => { const p = READY.D.products.find((x) => x.id === "T1"); p.compareAt = 1300; return READY.buildSite().filter(([, t]) => typeof t === "string"); })()`);
	for (const [k, t] of third) files.set(k, t);
	const oldPrice = (at = "document") => s.run(`(() => { const box = ${at}.querySelector(".product-detail"), seen = (x) => !!x && x.getClientRects().length > 0, was = box.querySelector(".product-price .card__was"), flag = box.querySelector(".flag--sale"); return [seen(was) ? was.lastChild.textContent.replace(/\\D/g, "") : "-", seen(flag) ? flag.textContent : "-"].join(); })()`);
	await go("shop/sorochka-bila/index.html");
	const steps = [await oldPrice()];
	for (const v of ["L", "M"]) { await pick(v); steps.push(await oldPrice()); }
	ok("стара ціна: розмір, дорожчий за неї, — без закресленої ціни й знижки; дешевший — знову з ними", steps.join(" ") === "1300,−8% -,- 1300,−8%", steps);
	await go("shop/index.html");
	await s.run(`(document.querySelector("[data-quick]").click(), 1)`);
	const inSheet = `document.querySelector("dialog[open]")`;
	await s.run(`(${inSheet}.querySelector('[data-options] input[value="L"]').click(), 1)`, `!!${inSheet}?.querySelector('[data-options] input[value="L"]')`);
	ok("стара ціна: у швидкому перегляді так само", (await oldPrice(inSheet)) === "-,-", await oldPrice(inSheet));
	const { bySize } = await import("../admin/generator.js"), ages = ["0–3 міс", "6–9 міс", "12–18 міс", "2–3 роки", "4–5 років", "10–11 років"];
	ok("дитячі розміри — за віком: місяці перед роками, зріст — за числом", [...ages].reverse().sort(bySize).join() === ages.join() && ["104", "92", "S", "98"].sort(bySize).join() === "S,92,98,104", [...ages].reverse().sort(bySize));
	ok("на сторінках сайту немає помилок", !s.errors.length, s.errors);
	ok("адмінка: помилок немає", !admin.errors.length, admin.errors);
} finally {
	await br.close();
}
const bad = out.filter((x) => !x).length;
console.log(bad ? `Не пройшло: ${bad}` : `Усе добре: ${out.length}`);
process.exit(bad ? 1 : 0);
