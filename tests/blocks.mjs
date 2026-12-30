/*
 * Блоки з admin/more-blocks.js очима покупця: слайдер, банери плиткою, карусель товарів, товари у вкладках, зворотний відлік, «до і після»,
 * фото з позначками, вкладки, прайс-лист, спливне вікно. Далі — вони ж у редакторі адмінки: поля, позначки на фото, підказки, перегляд.
 *
 *   node tests/blocks.mjs [розмітка вітрина послуги вікно телефон адмінка]            SHOTS=тека — зберегти туди знімки екрана
 *
 * Сайт збирає справжня адмінка з робочої теки, лежить він у теці домену (…/nazva/). У мережу нічого не йде.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { work, chrome, newTab, adminFiles } from "./chrome.mjs";

const out = [];
const ok = (name, x, more = "") => { out.push(!!x); console.log(`${x ? "✓" : "✗"} ${name}${x ? "" : `\n    ${JSON.stringify(more)?.slice(0, 1500)}`}`); };
const media = join(dirname(fileURLToPath(import.meta.url)), "..", "admin");
const base = JSON.parse(work("base.json")), comp = JSON.parse(work("components.json"));
const photo = base.media.filter((m) => m.sizes?.sm && m.sizes?.md && existsSync(join(media, m.src))).map((m) => m.src).slice(3);
const day = "2026-01-02T03:04:05.000Z", dates = { status: "published", updated: day, published: day };
const row = (n, title, price, more = {}) => ({ id: "T" + n, slug: "t" + n, title, price, ...dates, currency: "UAH", inStock: true, description: "Опис", category: "TC1", gallery: [], image: photo[n % photo.length], crmId: "C" + n, ...more });
Object.assign(base.site, { title: "Перша крамниця", url: "https://owner.github.io/nazva", orderApiUrl: "https://api.test/api/public/order", features: {} });
base.categories = [{ id: "TC1", slug: "odiah", title: "Верхній одяг", ...dates, image: photo[1] }, { id: "TC2", slug: "dim", title: "Дім", ...dates, image: photo[1] }];
base.products = [row(1, "Куртка тепла", 1500, { compareAt: 2000 }), row(2, "Комбінезон", 900, { published: "2026-12-20T00:00:00.000Z" }), row(3, "Джинси", 1200, { inStock: false }), row(4, "Пелюшка", 150, { badge: "Хіт" }), row(5, "Шапка", 210), row(6, "Черевики", 1350), row(7, "Лампа", 700, { category: "TC2" })];
let key = 0;
const page = (slug, title, blocks) => ({ id: "P-" + slug, slug, title, ...dates, blocks: blocks.map(([_type, values]) => ({ _type, _key: "k" + ++key, values })) });
const long = "Кілька слів про те, що входить у вартість і скільки часу це займає.";
const slides = [{ eyebrow: "Нова колекція", title: "Тепло на всю зиму", text: long, button_label: "До каталогу", button_url: "/shop", image: { image: photo[0] } }, { title: "Другий слайд", text: "Без кнопки", image: { image: photo[1] } }, { title: "Третій слайд без фото" }];
base.pages = [...base.pages.filter((p) => ["home", "footer"].includes(p.slug)),
	page("vitryna", "Вітрина", [
		["marketing_slider", { slides, interval: "4" }],
		["marketing_tiles", { headline: "Розділи", subheadline: "що шукають найчастіше", columns: "4", tiles: [{ title: "Верхній одяг", text: "Куртки й комбінезони", url: "/shop/category/odiah", link_label: "Переглянути", image: { image: photo[2] }, size: "big" }, { title: "Дім", url: "/shop/category/dim", image: { image: photo[3] } }, { title: "Без посилання й фото" }, { title: "Знижки тижня", text: "До неділі", url: "/shop", link_label: "Усі знижки", image: { image: photo[4] }, size: "wide" }] }],
		["shop_carousel", { headline: "Новинки", source: "new", link_label: "Увесь каталог", link_url: "/shop" }],
		["shop_tabs", { headline: "Наш вибір", tabs: [{ title: "Зі знижкою", source: "sale" }, { category_slug: "dim" }, { title: "Хіти", source: "badge" }, { title: "Нікого", category_slug: "nema" }] }],
		["marketing_countdown", { headline: "Знижки до кінця місяця", eyebrow: "Акція", body: long, until: "2026-12-25T14:03", done_text: "Акція завершилася", button_label: "Встигнути", button_url: "/shop", anchor_id: "akciya" }],
		["marketing_countdown", { headline: "Зникне", until: "2026-12-23" }], // кінець дня за годинником покупця
	]),
	page("para", "Пара", [["marketing_before_after", { headline: "Одна пара", ratio: "4x5", pairs: [{ before: { image: photo[0] }, after: { image: photo[5] } }] }]]),
	page("posluhy", "Послуги", [
		["marketing_before_after", { headline: "Наші роботи", pairs: [{ title: "Кухня", before: { image: photo[0] }, after: { image: photo[5] } }, { before: { image: photo[1] }, after: { image: photo[2] } }], after_label: "Стало" }],
		["shop_look", { headline: "Увесь образ", image: { image: photo[4] }, points: [{ product_slug: "t1", x: 12, y: 20 }, { title: "Тканина", text: "Бавовна", x: 88, y: 85 }, { product_slug: "nema", x: 50, y: 50 }] }],
		["marketing_tabs", { headline: "Як це працює", tabs: [{ title: "Умови", body: "Перший абзац.\n\nДругий абзац.", points: "Раз\nДва", image: { image: photo[3] } }, { title: "Терміни", body: "Два дні", link_label: "Докладніше", link_url: "/shop" }, { title: "Порожня" }] }],
		["marketing_price_list", { headline: "Ціни", columns: "2", groups: [{ title: "Стрижки", rows: "Чоловіча | 300 грн | до 40 хвилин\nДуже довга назва послуги, яка не вміщується в один рядок на телефоні | від 1 200 грн\nКонсультація" }, { title: "Догляд", rows: "Маска\t150 грн" }], note: "Ціни орієнтовні", cta_label: "Записатися", cta_url: "/vitryna" }],
		["marketing_popup", { headline: "Знижка на перше замовлення", eyebrow: "Подарунок", body: long, button_label: "Скористатися", button_url: "/shop", image: { image: photo[0] }, delay: "60" }],
	]),
	page("podarunok", "Подарунок", [["marketing_text", { headline: "Подарунок", body: { pt: "Текст" } }], ["marketing_popup", { headline: "Знижка на перше замовлення", eyebrow: "Подарунок", body: long, button_label: "Скористатися", button_url: "/shop", image: { image: photo[0] }, delay: "1", days: "7" }]]),
	page("vikno", "Вікно за посиланням", [["marketing_text", { headline: "Текст", body: { pt: "Ось [таблиця](#rozmiry) й [чужа](#inshe)" } }], ["marketing_popup", { headline: "Таблиця", body: "Зміст", delay: "link", anchor_id: "rozmiry" }]]),
];

const br = await chrome();
try {
	const net = ({ url }) => { const m = /\/media\/(.+)$/.exec(decodeURIComponent(url.pathname)), f = m && join(media, "media", m[1]); return f && existsSync(f) ? { type: "image/webp", body: readFileSync(f) } : null; };
	const admin = await newTab(br, adminFiles(work, base, comp, `globalThis.READY = { D, S, buildSite, validateSite, blockGap, blockLinks, followSlug, slugFrom, trackSlug, openPagePreview, BT };`), { net });
	await admin.open("index.html");
	const files = new Map(await admin.run(`READY.buildSite().filter(([, t]) => typeof t === "string")`));
	const s = await newTab(br, (f) => (f = f.replace(/^nazva\//, ""), files.get(f) ?? files.get(f.replace(/\/?$/, "/index.html").replace(/^\//, "")) ?? null), { net });
	const go = async (f, q = "") => { await s.open("nazva/" + f + "/index.html" + q); await s.run("(globalThis.READY = 1)", `document.readyState === "complete" && location.pathname === "/nazva/${f}/index.html"`); };
	const wait = (cond) => s.run("(globalThis.READY = 1)", cond);
	const pause = (ms) => new Promise((r) => setTimeout(r, ms));
	const click = (sel, n = 0) => s.run(`(document.querySelectorAll(${JSON.stringify(sel)})[${n}].click(), 1)`);
	const text = (sel) => s.run(`[...document.querySelectorAll(${JSON.stringify(sel)})].filter((x) => x.checkVisibility()).map((x) => x.textContent.trim().replace(/\\s+/g, " ")).join("|")`);
	const seen = (sel) => s.run(`[...document.querySelectorAll(${JSON.stringify(sel)})].filter((x) => x.checkVisibility({ visibilityProperty: true })).length`);
	const size = (width, height = 800) => s.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
	const mouse = (type, x, y, more = {}) => s.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, ...more });
	const press = async (k, code = k) => { for (const type of ["keyDown", "keyUp"]) await s.send("Input.dispatchKeyEvent", { type, key: k, code, windowsVirtualKeyCode: { ArrowRight: 39, ArrowLeft: 37, Escape: 27, End: 35 }[k] }); };
	const save = async (tab, name, params = {}) => { if (process.env.SHOTS) { await pause(400); writeFileSync(join(process.env.SHOTS, name + ".png"), Buffer.from((await tab.send("Page.captureScreenshot", params)).data, "base64")); } };
	/** Знімок усієї сторінки: спершу прокрутити, щоб довантажилися фото. */
	const shot = async (name) => {
		if (!process.env.SHOTS) return;
		const [w, h] = await s.run(`(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo({ top: y, behavior: "instant" }); await new Promise((r) => setTimeout(r, 60)); } scrollTo({ top: 0, behavior: "instant" }); return [innerWidth, document.documentElement.scrollHeight]; })()`);
		await save(s, name, { captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
	};
	const only = process.argv.slice(2);
	/** Частина тесту: починає з чистої сторінки, тож запускається й сама. Обірвалася — решта йде далі. */
	const part = async (name, run) => { if (only.length && !only.includes(name)) return; await size(1280); try { await run(); } catch (e) { ok(name + ": не дійшло до кінця", false, e.stack); } };

	await part("розмітка", async () => {
	const shop = files.get("vitryna/index.html"), work2 = files.get("posluhy/index.html"), link = files.get("vikno/index.html");
	ok("посилання — відносні, як у решті сайту", /class="btn" href="\.\.\/shop\/"/.test(shop) && !/(href|src)="\/(?!\/)/.test(shop + work2), /(href|src)="\/(?!\/)[^"]*"/.exec(shop + work2)?.[0]);
	ok("перше фото слайдера вантажиться одразу, решта — ледачі", (shop.match(/class="slide__bg"[^>]*>/g) || []).length === 2 && /<img[^>]*fetchpriority="high"[^>]*slide__bg/.test(shop) && (shop.match(/fetchpriority/g) || []).length === 1);
	ok("скрипти — лише там, де їхній блок", /function rail\b/.test(shop) && !/function rail\b/.test(work2) && !/function popup\b/.test(shop) && /function popup\b/.test(link) && !/function (rail|tabs|look)\b/.test(link));
	ok("порожні вкладки, позначки й добірки не показано", !/Порожня|Нікого/.test(shop + work2) && (work2.match(/<details class="look__spot/g) || []).length === 2);

	});
	await part("вітрина", async () => {
	/* ---------- слайдер ---------- */
	await go("vitryna");
	const slide = `Math.round(document.querySelector(".slider [data-rail-track]").scrollLeft / innerWidth)`;
	ok("слайдер: кнопки й крапки є", (await seen(".slider .rail__btn")) === 3 && (await seen(".slider .rail__dot")) === 3);
	await wait(`${slide} === 1`);
	ok("слайдер гортається сам", true);
	await click(".slider [data-rail-next]");
	await wait(`${slide} === 2`);
	ok("гортання рукою зупиняє саморух", (await s.run(`document.querySelector("[data-rail-pause]").getAttribute("aria-pressed")`)) === "true");
	await click(".slider [data-rail-next]");
	await wait(`${slide} === 0`);
	await click(".slider [data-rail-dot]", 1);
	await wait(`${slide} === 1 && document.querySelectorAll("[data-rail-dot]")[1].getAttribute("aria-current") === "true"`);
	ok("після останнього — перший; крапка веде на свій слайд", true);
	await click(".slider [data-rail-dot]", 0);

	/* ---------- банери ---------- */
	ok("банер — посилання на всю площу", await s.run(`(() => { const li = document.querySelector(".promo--big"); li.scrollIntoView({ behavior: "instant" }); const r = li.getBoundingClientRect(); return document.elementFromPoint(r.left + 20, r.top + 100)?.closest("a")?.href.endsWith("/shop/category/odiah/"); })()`));
	ok("банер без адреси — не посилання", (await s.run(`[...document.querySelectorAll(".promo")].filter((x) => !x.querySelector("a")).map((x) => x.textContent.trim()).join()`)) === "Без посилання й фото");

	/* ---------- товари ---------- */
	const goods = (sel) => s.run(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((x) => x.querySelector(".title").textContent.trim()).join()`);
	const news = await goods(".rail--goods .rail__track > li");
	ok("карусель: найновіший — перший, решта — як у каталозі", news === "Комбінезон,Куртка тепла,Джинси,Пелюшка,Шапка,Черевики,Лампа", news);
	const left = `document.querySelector(".rail--goods [data-rail-track]").scrollLeft`;
	ok("карусель: на початку «Попередні» неактивна", (await s.run(`document.querySelector(".rail--goods [data-rail-prev]").getAttribute("aria-disabled")`)) === "true");
	await click(".rail--goods [data-rail-next]");
	await wait(`${left} > 200 && document.querySelector(".rail--goods [data-rail-prev]").getAttribute("aria-disabled") === "false"`);
	ok("карусель гортається", true);
	await click(".rail--goods [data-add-to-cart]");
	ok("товар із каруселі йде в кошик", (await s.run(`JSON.parse(localStorage["site-cart"]).map((x) => x.slug).join()`)) === "t2");
	await s.run(`(document.querySelectorAll("dialog[open]").forEach((d) => d.close()), 1)`);

	const tabs = await text(".tabs__tab");
	ok("вкладки: назва своя або з категорії, порожньої немає", tabs === "Зі знижкою|Дім|Хіти" && (await goods(".tabs__panel:not([hidden]) li")) === "Куртка тепла", tabs);
	await click("[data-tab]", 1);
	ok("вкладка перемикає товари", (await goods(".tabs__panel:not([hidden]) li")) === "Лампа" && (await seen(".tabs__panel")) === 1);
	await s.run(`(document.querySelectorAll("[data-tab]")[1].focus(), 1)`);
	await press("ArrowRight");
	ok("стрілки на клавіатурі — теж", (await goods(".tabs__panel:not([hidden]) li")) === "Пелюшка" && (await s.run(`document.activeElement.textContent`)) === "Хіти");

	/* ---------- відлік ---------- */
	const zone = await s.run("new Date().getTimezoneOffset()"), count = await text(".countdown .count:not([hidden]) .count__cell");
	const total = (Date.parse("2026-12-25T14:03:00Z") + zone * 6e4 - Date.parse("2026-12-23T12:00:00Z")) / 6e4, two = (n) => String(n).padStart(2, "0"), want = [Math.floor(total / 1440), Math.floor(total / 60) % 24, total % 60, 0];
	const cells = count.split("|").slice(0, 4);
	ok("відлік: скільки лишилося за годинником покупця", cells.map((x) => /^\d+/.exec(x)[0]).join() === want.map(two).join(), [count, want]);
	ok("відлік: слова у правильному відмінку", /^02 ?дні$/.test(cells[0]) && /хвилини$/.test(cells[2]) && /секунд$/.test(cells[3]), cells);
	await s.run(`(() => { const now = Date.now() + 5 * 864e5; Date.now = () => now; return 1; })()`);
	await wait(`!document.querySelector("[data-count-done]").hidden`);
	ok("час вийшов: напис замість цифр, блок без напису зникає", (await seen(".countdown")) === 1 && (await seen(".count")) === 0 && (await text("[data-count-done]")) === "Акція завершилася");
	await shot("vitryna-1280");

	});
	const inside = `(() => { const a = document.querySelector(".look").getBoundingClientRect(), c = document.querySelector(".look__spot[open] .look__card").getBoundingClientRect(); return c.left >= a.left - 1 && c.right <= a.right + 1 && c.top >= a.top - 1 && c.bottom <= a.bottom + 1; })()`;
	await part("послуги", async () => {
	/* ---------- до і після ---------- */
	await go("posluhy");
	await s.run(`(document.querySelector(".ba__box").scrollIntoView({ block: "center", behavior: "instant" }), 1)`);
	const at = `document.querySelector(".ba__box").style.getPropertyValue("--at")`, box = await s.run(`(({ left, top, width, height }) => [left, top, width, height])(document.querySelector(".ba__box").getBoundingClientRect())`);
	await mouse("mousePressed", box[0] + box[2] * 0.5, box[1] + box[3] / 2);
	await mouse("mouseMoved", box[0] + box[2] * 0.25, box[1] + box[3] / 2);
	await mouse("mouseReleased", box[0] + box[2] * 0.25, box[1] + box[3] / 2);
	const was = parseFloat(await s.run(at));
	ok("повзунок іде за мишкою", Math.abs(was - 25) <= 1, was);
	await mouse("mouseMoved", box[0] + box[2] * 0.9, box[1] + box[3] / 2, { button: "none", buttons: 0 });
	ok("відпустили — далі не рухається", parseFloat(await s.run(at)) === was);
	await s.run(`(document.querySelector(".ba__range").focus(), 1)`);
	await press("ArrowRight");
	ok("клавіатура: стрілка рухає межу", parseFloat(await s.run(at)) === was + 1, await s.run(at));
	await go("para");
	const one = await s.run(`(({ width, height, left, right }) => [width / height, height / innerHeight, left - (innerWidth - right)])(document.querySelector(".ba__box").getBoundingClientRect())`);
	ok("одна вертикальна пара вміщується в екран і стоїть посередині", Math.abs(one[0] - 0.8) < 0.01 && one[1] <= 0.85 && Math.abs(one[2]) < 20, one);
	await go("posluhy");
	ok("написи: свій і типовий", (await text(".ba:first-child .ba__tag")) === "До|Стало");

	/* ---------- позначки ---------- */
	await click(".look__spot summary", 0);
	ok("позначка показує товар із ціною й кнопкою", /Куртка тепла/.test(await text(".look__card")) && /1 500/.test(await text(".look__card .price")) && (await seen(".look__card [data-add-to-cart]")) === 1, await text(".look__card"));
	ok("картка не вилазить за фото", await s.run(inside));
	await click(".look__spot summary", 1);
	ok("друга позначка закриває першу", (await text(".look__card")) === "ТканинаБавовна" && await s.run(inside), await text(".look__card"));
	await press("Escape");
	ok("Esc закриває", (await seen(".look__card")) === 0);

	/* ---------- вкладки й ціни ---------- */
	ok("вкладки з текстом: порожньої немає", (await text(".tabs__tab")) === "Умови|Терміни");
	ok("прайс-лист: назва, ціна, пояснення; табуляція з таблиці — теж", /Чоловіча 300 грн до 40 хвилин/.test((await text(".prices__row")).replace(/(?<=\p{L})(?=\d)|(?<=грн)(?=\p{L})/gu, " ")) && /Маска ?150 грн/.test(await text(".prices__row")) && /Консультація$/.test((await text(".prices__row")).split("|")[2]), await text(".prices__row"));

	await shot("posluhy-1280");
	});
	await part("вікно", async () => {
	await go("podarunok");
	await wait(`document.querySelector(".popup").open`);
	ok("вікно відкривається само й не показується вдруге", (await seen(".popup")) === 1);
	await save(s, "popup-1280");
	await press("Escape");
	ok("Esc закриває вікно", (await seen(".popup")) === 0);
	await go("podarunok");
	await pause(1600);
	ok("тій самій людині — не частіше, ніж вибрано", (await seen(".popup")) === 0);
	await s.run(`(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("site-popup:/nazva/")) localStorage[k] = Date.now() - 8 * 864e5; return 1; })()`);
	await go("podarunok");
	await wait(`document.querySelector(".popup").open`);
	ok("минув тиждень — знову", true);
	await click("[data-popup-close]");
	ok("хрестик закриває", (await seen(".popup")) === 0);
	await go("vikno");
	await pause(300);
	const before = await seen(".popup");
	await click('a[href$="#rozmiry"]');
	ok("вікно за посиланням: само не відкривається, з натискання — так", before === 0 && (await seen(".popup")) === 1);
	await mouse("mousePressed", 10, 10); await mouse("mouseReleased", 10, 10);
	ok("натиснули поруч — закрилося", (await seen(".popup")) === 0);

	});
	await part("телефон", async () => {
	const wide = [];
	for (const w of [320, 390, 768, 1024]) {
		await size(w);
		for (const f of ["vitryna", "posluhy", "podarunok"]) { await go(f); const over = await s.run("document.documentElement.scrollWidth - innerWidth"); if (over > 0) wide.push(`${f} ${w}: +${over}`); }
	}
	ok("нічого не вилазить за екран", !wide.length, wide);
	await size(390, 780);
	await go("vitryna"); await shot("vitryna-390");
	await go("posluhy");
	await click(".look__spot summary", 0);
	ok("телефон: картка позначки — в межах фото", await s.run(inside));
	await shot("posluhy-390");
	await s.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }, { name: "prefers-reduced-motion", value: "reduce" }] });
	await size(1280);
	await go("vitryna");
	ok("просили без руху — слайдер сам не гортається", (await seen("[data-rail-pause]")) === 0);
	await shot("vitryna-dark"); await go("posluhy"); await shot("posluhy-dark");
	ok("на сторінках сайту немає помилок", !s.errors.length, s.errors);

	});
	await part("адмінка", async () => {
	await admin.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
	const A = (x, cond) => admin.run(x, cond);
	const gaps = await A(`[["marketing_countdown", {}], ["marketing_countdown", { headline: "a", until: "2020-01-01" }], ["marketing_popup", { headline: "a", delay: "link" }], ["marketing_slider", {}], ["shop_look", { image: "media/a.webp", points: [{ product_slug: "nema" }] }], ["marketing_tabs", { tabs: [{ title: "a", body: "b" }] }]].map(([_type, values]) => READY.blockGap({ _type, values }))`);
	ok("підказки: чого бракує блоку", /до якого часу/.test(gaps[0]) && /час вийшов/.test(gaps[1]) && /ID секції/.test(gaps[2]) && /порожній/.test(gaps[3]) && gaps[4] === "" && gaps[5] === "", gaps);
	ok("адреса товару в позначці, якого немає, — зауваження", /немає/.test((await A(`[...READY.blockLinks(READY.D.pages.find((p) => p.slug === "posluhy").blocks)].map((l) => l.bad).filter(Boolean)`)).join()));
	await A(`(() => { const p = READY.D.products.find((x) => x.slug === "t1"); READY.slugFrom(p); p.slug = "kurtka"; READY.trackSlug(p); return 1; })()`);
	ok("адреса товару змінилася — позначка йде за нею", (await A(`READY.D.pages.find((p) => p.slug === "posluhy").blocks[1].values.points[0].product_slug`)) === "kurtka");
	await A(`(READY.S.openBlocks.add(READY.D.pages.find((p) => p.slug === "posluhy").blocks[1]._key), READY.S.openBlocks.add(READY.D.pages.find((p) => p.slug === "vitryna").blocks[4]._key), location.hash = "#/content/pages/P-posluhy", 1)`);
	const spots = await A(`(() => { const i = document.querySelector(".spots img"); i.scrollIntoView({ block: "center" }); const r = i.getBoundingClientRect(); return [document.querySelectorAll(".spot").length, r.left, r.top, r.width, r.height]; })()`, `document.querySelector(".spots img")?.complete`);
	ok("редактор: позначки на фото", spots[0] === 3 && spots[3] > 200, spots);
	const am = (type, x, y) => admin.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
	const [, L, T, W, H] = spots;
	await am("mousePressed", L + W * 0.3, T + H * 0.6); await am("mouseReleased", L + W * 0.3, T + H * 0.6);
	const pts = `READY.D.pages.find((p) => p.slug === "posluhy").blocks[1].values.points`;
	const added = await A(`${pts}.at(-1)`, `${pts}.length === 4`);
	ok("натиснули на фото — нова позначка саме там", Math.abs(added.x - 30) < 1 && Math.abs(added.y - 60) < 1, added);
	const pin = await A(`(() => { const i = document.querySelector(".spots img"); i.scrollIntoView({ block: "center" }); const r = document.querySelectorAll(".spot")[3].getBoundingClientRect(), b = i.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, b.left, b.top, b.width, b.height]; })()`, `document.querySelectorAll(".spot").length === 4`);
	await am("mousePressed", pin[0], pin[1]); await am("mouseMoved", pin[2] + pin[4] * 0.6, pin[3] + pin[5] * 0.3); await am("mouseReleased", pin[2] + pin[4] * 0.6, pin[3] + pin[5] * 0.3);
	const moved = await A(`${pts}[3]`, `${pts}[3].x > 50`);
	ok("позначку перетягнули — зайвих не додалося", Math.abs(moved.x - 60) < 1 && Math.abs(moved.y - 30) < 1 && (await A(`${pts}.length`)) === 4, moved);
	await save(admin, "admin-look");
	await A(`(location.hash = "#/content/pages/P-vitryna", 1)`);
	const until = await A(`(() => { const i = document.querySelector('input[type="datetime-local"]'); const was = i.value; i.value = "2027-02-01T10:30"; i.dispatchEvent(new Event("input", { bubbles: true })); return [was, READY.D.pages.find((p) => p.slug === "vitryna").blocks[4].values.until]; })()`, `document.querySelector('input[type="datetime-local"]')`);
	ok("редактор: дата й час відліку", until.join() === "2026-12-25T14:03,2027-02-01T10:30", until);
	await save(admin, "admin-countdown");
	await A(`(document.querySelector('[data-act="add-block"]').click(), 1)`);
	const names = await A(`[...document.querySelectorAll("#overlay .picker-item")].map((x) => x.textContent.trim()).filter((x) => /Слайдер|плиткою|Карусель|у вкладках|відлік|До і після|позначками|^Вкладки|Прайс|Спливне/.test(x)).length`, `document.querySelector("#overlay .picker-item")`);
	ok("усі десять — у списку блоків", names === 10, names);
	await save(admin, "admin-picker");
	await A(`(document.querySelector('#overlay [data-act="close"]').click(), READY.openPagePreview(READY.D.pages.find((p) => p.slug === "posluhy")), 1)`);
	const view = await A(`(() => { const d = document.getElementById("pv-frame").contentDocument, w = d.defaultView; d.querySelectorAll("[data-tab]")[1].click(); return [w.getComputedStyle(d.querySelector(".prices__row")).display, w.getComputedStyle(d.querySelector(".popup")).position, d.querySelector(".tabs__panel:not([hidden])").textContent.includes("Два дні")]; })()`, `document.getElementById("pv-frame")?.contentDocument.querySelector(".popup")`);
	ok("перегляд сторінки: стилі на місці, вікно видно, вкладки перемикаються", view.join() === "grid,relative,true", view);
	await save(admin, "admin-preview");
	ok("адмінка: помилок немає", !admin.errors.length, admin.errors);
	});
} finally {
	await br.close();
}
const bad = out.filter((x) => !x).length;
console.log(bad ? `Не пройшло: ${bad}` : `Усе добре: ${out.length}`);
process.exit(bad ? 1 : 0);
