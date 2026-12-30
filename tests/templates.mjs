/*
 * Шаблони сайту (admin/templates.js): міняють лише вигляд.
 *
 *   node tests/templates.mjs [вигляд форми покупець адмінка] [назва шаблону …]            SHOTS=тека — зберегти туди знімки екрана
 * Частини не залежать одна від одної: «вигляд» — пункт 3, «форми» — він же з іншими фото й картками, «покупець» — 4 і 5, «адмінка» — екран теми;
 * стилі й збірка перевіряються завжди. Ширини йдуть одночасно, кожна у своїй вкладці одного браузера.
 *
 * 1. Стилі: нічого не ховають, не вимикають, не вантажать і не фарбують повз тему.
 * 2. Збірка: той самий сайт файл у файл. Різниться лише <style>, а в шаблонів із великими фото — ще й копія фото в картці товару.
 * 3. Браузер, три ширини: видно ті самі елементи, кожна кнопка, посилання й поле натискаються, вбік нічого не вилазить.
 * 4. Покупець: фільтр, кошик, розмір, меню телефона працюють у кожному шаблоні.
 * 5. Свої налаштування власника сильніші за шаблон; адмінка перемикає шаблон, не чіпаючи нічого іншого.
 * Сайт збирає справжня адмінка з робочої теки. У мережу нічого не йде.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { work, chrome, newTab, adminFiles } from "./chrome.mjs";
import { TEMPLATES, templateOf } from "../admin/templates.js";

let bad = 0;
const ok = (name, x, more = "") => { bad += !x; console.log(`${x ? "✓" : "✗"} ${name}${x ? "" : `\n    ${JSON.stringify(more)?.slice(0, 1800)}`}`); };
const PARTS = ["вигляд", "форми", "покупець", "адмінка"], args = process.argv.slice(2), only = args.filter((x) => !PARTS.includes(x)), part = (x) => !args.some((a) => PARTS.includes(a)) || args.includes(x);
const mine = TEMPLATES.filter((t) => t.id && (!only.length || only.includes(t.id)));

/* ---------- стилі ---------- */
ok("перелік: стандартний — перший, без стилів; адреси й назви не повторюються", TEMPLATES[0].id === "" && !TEMPLATES[0].css && ["id", "name"].every((k) => new Set(TEMPLATES.map((t) => t[k])).size === TEMPLATES.length) && TEMPLATES.every((t) => t.name && t.note));
ok("невідомий шаблон і вимкнена тема — стандартний", [{}, undefined, { templateStyle: "constructor" }, { templateStyle: "list", enabled: false }].every((t) => templateOf(t) === TEMPLATES[0]) && templateOf({ templateStyle: "list" }).id === "list");
for (const { id, css } of mine) {
	const wrong = [/display:\s*none/, /visibility:/, /pointer-events/, /opacity:/, /position:\s*(fixed|sticky)/, /url\(/, /@import/, /!important/, /content-visibility/, /clip-path/, /user-select/, /\[hidden\]/, /content:\s*"[^"]/].filter((x) => x.test(css)).map(String);
	ok(`${id}: стилі не ховають, не вимикають і нічого не вантажать`, !wrong.length, wrong);
	const colors = (css.match(/#[0-9a-f]{3,8}\b/gi) || []).filter((c) => !/^#(fff|0f0e0d)/i.test(c)); // білий і затемнення — лише на фото
	ok(`${id}: кольори — з теми`, !colors.length && !/\brgba?\(|\bhsl|\boklch/.test(css), colors);
	const shown = [...css.matchAll(/([^{};]+)\{([^{}]*\bdisplay:[^{}]*)\}/g)].map((m) => m[1].trim()).filter((s) => /(^|[\s>])li(:[\w-]+(\([^)]*\))?)*$|shop-item$|\.(shop-filter|cart|sheet|nav|dock|buybar)[\w-]*$/.test(s));
	ok(`${id}: display не міняє там, де ховає скрипт`, !shown.length, shown);
	let depth = 0; for (const c of css) { depth += c === "{" ? 1 : c === "}" ? -1 : 0; if (depth < 0) break; }
	ok(`${id}: дужки закрито`, depth === 0);
}

/* ---------- дані: магазин із розмірами й усім, що шаблон переставляє ---------- */
const base = JSON.parse(work("base.json")), theme = JSON.parse(work("components.json")), kind = JSON.parse(work("kinds.json")).find((k) => k.id === "clothes");
const photo = base.media.filter((m) => m.sizes?.sm && m.sizes?.md).map((m) => m.src);
for (const c of base.collections) for (const f of kind.fields[c.slug] || []) if (!c.fields.some((x) => x.slug === f.slug)) { const { after, ...x } = f; c.fields.push(x); }
Object.assign(base.site, { title: "Перша крамниця", url: "https://shop.test", orderApiUrl: "https://api.test/api/public/order", usdRate: "40", features: { newDays: 30 } });
base.site.checkout = { npDirectory: false, delivery: [{ id: "pickup", type: "pickup", label: "Самовивіз", enabled: true }], payment: [{ id: "card", label: "Передоплата", enabled: true }], paymentDefault: "card" };
const day = "2026-12-20T03:04:05.000Z", rec = (x) => ({ status: "published", updated: day, published: day, ...x });
const names = ["Куртка тепла", "Комбінезон із довгою назвою, яка не вміщується в один рядок на телефоні", "Джинси", "Пелюшка", "Шапка", "Черевики", "Лампа настільна", "Кошик плетений"];
base.categories = ["Верхній одяг", "Дім", "Взуття та аксесуари"].map((title, i) => rec({ id: "TC" + i, slug: "tc" + i, title, image: photo[i] }));
base.products = names.map((title, i) => rec({
	id: "T" + i, slug: "t" + i, title, price: i === 5 ? "" : 150 + i * 350, compareAt: i ? null : 990, badge: i ? "" : "Хіт", currency: "UAH", inStock: i !== 2, description: "Опис товару.\n\nДругий абзац.",
	category: "TC" + (i % 3), gallery: i === 1 ? [] : [photo[(i + 1) % 6], photo[(i + 2) % 6]], image: i === 3 ? "" : photo[i % 6], crmId: "C" + i, sku: "A-" + i, color: "Синій",
	...(i === 1 ? { variants: ["92", "98", "104"].map((name, n) => ({ id: "v" + n, name, crmId: "S" + n, inStock: n !== 2, price: null })) } : {}),
}));
const block = (_type, values, i) => ({ _type, _key: "k" + i, values }), text = "Одне-два речення про те, що тут пропонують і кому це підійде.";
const cta = { primary_cta_label: "До каталогу", primary_cta_url: "/shop", secondary_cta_label: "Контакти", secondary_cta_url: "/zvyazok" };
const cards = [1, 2, 3].map((n) => ({ title: "Картка " + n, description: text, image: photo[n], label: "Мітка", link_label: "Читати", link_url: "/shop" }));
const page = (slug, title, blocks) => rec({ id: "P-" + slug, slug, title, seo: {}, blocks: blocks.map(([t, v], i) => block(t, v, slug + i)) });
base.pages = [...base.pages.filter((p) => ["footer", "product-template"].includes(p.slug)),
	page("home", "Головна", [["marketing_hero", { eyebrow: "Нова колекція", eyebrow_url: "/shop", headline: "Тепло на щодень", subheadline: text, ...cta, image: photo[0], image_caption: "Підпис фото" }], ["shop_categories", { headline: "Категорії", subheadline: text }], ["shop_products", { headline: "Новинки", subheadline: text, limit: 6 }], ["shop_carousel", { headline: "Усі товари" }], ["shop_products", { headline: "Мало товарів", limit: 2 }]]),
	page("posluhy", "Послуги", [["marketing_hero", { headline: "Вступ без фото", subheadline: text, ...cta }], ["marketing_cards", { headline: "Картки", cards }], ["marketing_features", { headline: "Переваги", subheadline: "другий рядок", features: cards }], ["marketing_split", { headline: "Текст і фото", body: text, points: "Перше\nДруге", image: photo[2] }], ["marketing_steps", { headline: "Кроки", steps: cards }], ["marketing_stats", { headline: "Цифри", stats: [{ value: "10+", label: "років" }, { value: "5", label: "міст" }] }], ["shop_tabs", { headline: "Вкладки", tabs: [{ title: "Усі" }, { title: "Дім", category_slug: "tc1" }] }], ["shop_featured", { headline: "Радимо", product_slug: "t0" }], ["marketing_team", { headline: "Команда", members: [{ name: "Оля Мала", role: "Менеджер", bio: text, photo: photo[1] }, { name: "Іван Коваль", role: "Майстер", bio: text }] }], ["marketing_faq", { headline: "Запитання", items: [{ question: "Коли?", answer: text }] }], ["marketing_cta", { headline: "Заклик", body: text, ...cta, image: photo[3] }]]),
	page("zvyazok", "Звʼязок", [["marketing_hero", { headline: "По центру", subheadline: text, centered: true, image: photo[1], ...cta }], ["marketing_form", { headline: "Напишіть нам" }], ["marketing_contact", { headline: "Контакти", options: cards }]]),
];
Object.assign(base.theme, { cardStyle: "", photoRatio: "", sectionSpace: "", wideWidth: 0, topbarEnabled: false, customCss: "", templateStyle: "" });

const br = await chrome();
try {
	const admin = await newTab(br, adminFiles(work, base, theme, `globalThis.READY = { D, S, Store, render, buildSite, themeCSS, theme: () => TH };`));
	await admin.open("index.html");
	const build = async (set = {}) => new Map(await admin.run(`(Object.assign(READY.D.theme, ${JSON.stringify({ ...base.theme, ...set })}), READY.buildSite().filter(([, t]) => typeof t === "string"))`));
	const plain = await build(), sites = new Map([["", plain]]);

	/* ---------- збірка ---------- */
	const noStyle = (s) => s.replace(/<style>[\s\S]*?<\/style>/g, "<style></style>");
	const noPhoto = (s) => s.replace(/ data-hover=\\?"[^"]*"/g, "").replace(/(<a [^>]*class=\\?"media zoom[^>]*>)<img [^>]*>/g, "$1<img>");
	for (const t of mine) {
		const files = await build({ templateStyle: t.id }), same = t.photos ? (s) => noPhoto(noStyle(s)) : noStyle;
		sites.set(t.id, files);
		const names = [...new Set([...plain.keys(), ...files.keys()])], diff = names.filter((f) => same(plain.get(f) ?? "") !== same(files.get(f) ?? ""));
		const where = diff.slice(0, 2).map((f) => { const [a, b] = [plain, files].map((x) => same(x.get(f) ?? "")); let i = 0; while (a[i] === b[i]) i++; return [f, a.slice(i - 80, i + 120), b.slice(i - 80, i + 120)]; });
		ok(`${t.id}: ${names.length} файлів ті самі — розмітка, скрипти, дані для пошуковиків, адреси, фід`, names.length > 20 && files.size === plain.size && !diff.length, [where, diff]);
		const styled = [...files].filter(([f]) => f.endsWith(".html")), lost = styled.filter(([f, s]) => !s.includes(t.css.trim().slice(0, 60)) || s === plain.get(f)).map(([f]) => f);
		ok(`${t.id}: стилі шаблону — на кожній сторінці`, styled.length > 8 && !lost.length, lost);
	}

	/* ---------- браузер ---------- */
	const svg = (path) => `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><rect width="900" height="900" fill="hsl(${[...path].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7)} 38% 62%)"/><circle cx="450" cy="450" r="250" fill="#fff6"/></svg>`;
	const net = ({ url }) => (/\/media\//.test(url.pathname) ? { type: "image/svg+xml", body: svg(url.pathname.replace(/-(300|800)\./, ".")) } : null);
	/** Вкладка покупця: свій розмір екрана і свій зібраний сайт (site). */
	async function shopTab(width, height = 900) {
		const tab = { site: plain }, files = (f) => tab.site.get(f) ?? tab.site.get(f.replace(/\/?$/, "/index.html").replace(/^\//, "")) ?? null, s = await newTab(br, files, { net });
		const size = (w, h = 900) => s.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
		await s.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
		await size(width, height);
		const go = async (f) => { await s.open(f); await s.run("(globalThis.READY = 1)", `document.readyState === "complete" && location.pathname === "/${f}"`); };
		const shot = async (name) => {
			if (!process.env.SHOTS) return;
			const r = await s.run("({ width: innerWidth, height: Math.min(4200, document.documentElement.scrollHeight) })");
			await s.run("(document.querySelectorAll('img').forEach((i) => (i.loading = 'eager')), new Promise((r) => setTimeout(r, 200)))");
			writeFileSync(join(process.env.SHOTS, name + ".jpg"), Buffer.from((await s.send("Page.captureScreenshot", { format: "jpeg", quality: 70, captureBeyondViewport: true, clip: { x: 0, y: 0, ...r, scale: r.width > 700 ? 0.6 : 0.8 } })).data, "base64"));
		};
		/** Що на сторінці видно, що з нього натискається, наскільки вона ширша за екран. Памʼять браузера стирає: «Переглянуті» не мають переходити далі. */
		const look = () => s.run(LOOK);
		return Object.assign(tab, { s, size, go, shot, look });
	}
	const LOOK = `(async () => {
		const all = [...document.body.querySelectorAll("*")].filter((x) => !x.closest("svg, script, iframe")), name = (x) => x.tagName.toLowerCase() + (typeof x.className === "string" && x.className ? "." + x.className.trim().split(/\\s+/).join(".") : "");
		const seen = all.map((x) => x.checkVisibility({ visibilityProperty: true }) ? 1 : 0).join("");
		const dead = [];
		all.forEach((x, i) => {
			if (!x.matches("a[href], button, input, select, textarea, summary") || !x.checkVisibility({ visibilityProperty: true }) || x.disabled) return;
			x.scrollIntoView({ block: "center", inline: "nearest" });
			const r = x.getClientRects()[0]; if (!r) return;
			const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
			if (!(hit && (x.contains(hit) || hit.contains(x) && hit.matches("label, a") || x.closest("label")?.contains(hit)))) dead.push(i + " " + name(x) + " ← " + (hit ? name(hit) : "—"));
		});
		scrollTo(0, 0); localStorage.clear();
		const over = all.filter((x) => x.getBoundingClientRect().right > innerWidth + 1 && x.checkVisibility() && !x.closest(".rail__track, .marquee, .tabs__list, .cover-bg, .footer__wordmark, .slide")).map(name);
		const cut = all.filter((x) => x.matches(".title, .price, .btn, .hero-title, .heading") && x.checkVisibility() && x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== "inline").map((x) => name(x) + ": " + x.textContent.trim().slice(0, 40));
		return { n: all.length, seen, names: all.map(name), dead, wide: document.documentElement.scrollWidth - innerWidth, over: over.slice(0, 6), cut };
	})()`;
	const PAGES = ["index.html", "shop/index.html", "shop/t0/index.html", "shop/t1/index.html", "posluhy/index.html", "zvyazok/index.html", "cart/index.html"];
	const label = (id, w, f) => [id || "standard", w, f.replace(/\/?index\.html$/, "").replace(/\//g, "-") || "home"].join("_");
	const deadIn = (x, a) => { const was = new Set(a.dead.map((d) => d.split(" ")[0])); return x.dead.filter((d) => !was.has(d.split(" ")[0])); };
	if (part("вигляд")) await Promise.all([1280, 768, 390].map(async (w) => {
		const tab = await shopTab(w), std = new Map();
		for (const [id, files] of sites) {
			tab.site = files;
			const wrong = [];
			for (const f of PAGES) {
				await tab.go(f);
				const x = await tab.look(), a = std.get(f);
				await tab.shot(label(id, w, f));
				if (!id) { std.set(f, x); if (x.wide > 0) wrong.push([f, "ширша за екран", x.wide, x.over]); continue; }
				if (x.n !== a.n) wrong.push([f, "елементів", a.n, x.n]);
				const gone = [...a.seen].flatMap((c, i) => (c !== x.seen[i] ? [(c === "1" ? "зникло " : "зʼявилось ") + x.names[i]] : []));
				if (gone.length) wrong.push([f, gone.slice(0, 5)]);
				const dead = deadIn(x, a), cut = x.cut.filter((c) => !a.cut.includes(c));
				if (dead.length) wrong.push([f, "не натискається", dead.slice(0, 5)]);
				if (x.wide > Math.max(0, a.wide)) wrong.push([f, "ширша за екран", x.wide, x.over]);
				if (cut.length) wrong.push([f, "обрізано", cut.slice(0, 4)]);
			}
			ok(id ? `${id}, ${w} px: видно те саме, усе натискається, нічого не вилазить` : `стандартний, ${w} px: не ширший за екран`, !wrong.length, wrong);
		}
		ok(`${w} px: без помилок у консолі`, !tab.s.errors.length, tab.s.errors);
	}));
	if (part("форми")) {
		const looks = [];
		for (const photoRatio of ["portrait", "auto"]) for (const t of mine) looks.push([t.id, photoRatio, await build({ templateStyle: t.id, photoRatio, cardStyle: "soft" }), await build({ photoRatio, cardStyle: "soft" })]);
		await Promise.all([1280, 390].map(async (w) => {
			const tab = await shopTab(w), std = new Map();
			for (const [id, ratio, files, plainToo] of looks) {
				const wrong = [];
				for (const f of ["index.html", "shop/index.html"]) {
					if (!std.has(ratio + f)) { tab.site = plainToo; await tab.go(f); std.set(ratio + f, await tab.look()); }
					tab.site = files;
					await tab.go(f);
					const x = await tab.look(), dead = deadIn(x, std.get(ratio + f));
					await tab.shot(label(`${id}-${ratio}`, w, f));
					if (x.wide > 0 || dead.length) wrong.push([f, x.wide, x.over, dead.slice(0, 5)]);
				}
				ok(`${id}, ${w} px, фото «${ratio}» і картки з тінню: теж рівно`, !wrong.length, wrong);
			}
		}));
	}

	/* ---------- покупець ---------- */
	if (part("покупець")) {
	const tab = await shopTab(1280), { s } = tab;
	const click = (sel) => s.run(`(document.querySelector(${JSON.stringify(sel)}).click(), 1)`);
	const cards_ = `[...document.querySelectorAll("[data-fv]")].filter((x) => x.getBoundingClientRect().height).length`;
	for (const [id, files] of sites) {
		tab.site = files;
		await tab.size(1280);
		await tab.go("shop/index.html");
		await s.run("(localStorage.clear(), 1)");
		const all = await s.run(cards_);
		await s.run(`(() => { const i = document.querySelector("[data-filter-search]"); i.value = "джинси"; i.dispatchEvent(new Event("input", { bubbles: true })); return 1; })()`);
		await s.run("1", `${cards_} !== ${all}`).catch(() => 0);
		const found = await s.run(cards_);
		await tab.go("shop/t1/index.html");
		await click('[name="option"]:not(:disabled)');
		await click(".product-buy [data-add-to-cart]");
		await tab.go("shop/t0/index.html");
		await click(".product-buy [data-add-to-cart]");
		const cart = await s.run(`JSON.parse(localStorage["site-cart"] || "[]").map((x) => x.slug + "/" + (x.variant || "")).join()`);
		await tab.go("cart/index.html");
		const lines = await s.run(`document.querySelectorAll(".cart__line").length + "/" + document.querySelector("[data-cart-form] button[type=submit]").checkVisibility()`);
		await tab.size(390, 800);
		await tab.go("index.html");
		await click(".nav__menu-btn");
		const menu = await s.run(`document.querySelector(".nav__panel").checkVisibility()`);
		ok(`${id || "стандартний"}: пошук у каталозі, розмір, кошик, форма замовлення, меню телефона`, all === 8 && found === 1 && cart === "t1/92,t0/" && lines === "2/true" && menu, { all, found, cart, lines, menu });
	}

	/* ---------- розкладка справді інша, а налаштування власника сильніші ---------- */
	await tab.size(1280);
	const css = (sel, prop) => s.run(`(() => { const x = document.querySelector(${JSON.stringify(sel)}); return x && getComputedStyle(x)[${JSON.stringify(prop)}]; })()`);
	const forms = new Set();
	for (const [id, files] of sites) { tab.site = files; await tab.go("index.html"); forms.add([(await css("main .grid--tiles:has(article)", "gridTemplateColumns")).split(" ").length, await css(".head", "textAlign"), await css(".hero", "display"), await css(".tile", "display")].join()); }
	ok("кожен шаблон має свою розкладку", forms.size === sites.size, [...forms]);
	const list = TEMPLATES.find((t) => t.id === "list"), dense = TEMPLATES.find((t) => t.id === "dense");
	tab.site = await build({ templateStyle: list.id, cardStyle: "flat", sunkenLight: "#123456", sunkenDark: "#123456" });
	await tab.go("index.html");
	ok("вигляд карток із «Форми» сильніший за шаблон, розкладка лишається", (await css(".grid--tiles > li > article", "backgroundColor")) === "rgb(18, 52, 86)" && (await css(".grid--tiles > li > article", "display")) === "grid", [await css(".grid--tiles > li > article", "backgroundColor"), await css(".grid--tiles > li > article", "display")]);
	tab.site = await build({ templateStyle: dense.id, wideWidth: 1000, customCss: ".head { text-align: right; }" });
	await tab.go("index.html");
	ok("своя ширина й «Додатковий CSS» сильніші за шаблон", (await css("main .wrap .head", "textAlign")) === "right" && (await s.run(`document.querySelector("main .sec .wrap").clientWidth`)) === 1000, [await css("main .wrap .head", "textAlign"), await s.run(`document.querySelector("main .sec .wrap").clientWidth`)]);
	tab.site = await build({ templateStyle: list.id, enabled: false });
	ok("вимкнена тема — без шаблону", [...tab.site].every(([, x]) => !x.includes(list.css.trim().slice(0, 60))));
	ok("покупець: без помилок у консолі", !s.errors.length, s.errors);
	}

	/* ---------- адмінка ---------- */
	if (part("адмінка")) {
	await build();
	const got = await admin.run(`(async () => {
		const { D, S, Store, render } = READY, $$ = (q) => [...document.querySelectorAll(q)], wait = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 50)); return !!f(); };
		location.hash = "#/theme"; render();
		await wait(() => READY.theme() && $$('[data-group="template"]').length);
		const rest = () => JSON.stringify([D.site, D.pages, D.products, D.categories, D.menus, { ...D.theme, templateStyle: 0 }]), was = rest(), cards = $$('.choice[data-group="template"]');
		const out = { tab: $$(".theme-tab").filter((x) => !x.hidden).map((x) => x.id).join(), ids: cards.map((x) => x.dataset.id), on: cards.filter((x) => x.classList.contains("active")).map((x) => x.dataset.id), steps: [] };
		await wait(() => cards.every((c) => c.querySelector("iframe").contentDocument?.querySelector("article")));
		const cols = (d) => { const g = [...d.querySelectorAll(".grid--tiles")].find((x) => x.querySelector("article")); return g ? d.defaultView.getComputedStyle(g).gridTemplateColumns + d.defaultView.getComputedStyle(d.querySelector(".head")).textAlign + d.defaultView.getComputedStyle(d.querySelector(".tile")).display + (d.querySelector(".hero") ? d.defaultView.getComputedStyle(d.querySelector(".hero")).display : "") : ""; };
		out.frames = new Set(cards.map((c) => cols(c.querySelector("iframe").contentDocument))).size;
		const site = () => cols($$('.site-view[data-part="site"] iframe')[0].contentDocument);
		for (const c of cards) { if (c === cards.at(-1)) await new Promise((r) => setTimeout(r, 600)); /* зміни поспіль «Скасувати» вважає одним кроком */ c.querySelector("button").click(); await new Promise((r) => setTimeout(r, 120)); out.steps.push([D.theme.templateStyle, rest() === was, site(), $$('.choice[data-group="template"].active').map((x) => x.dataset.id).join()]); }
		out.dirty = Store.dirty.base;
		document.querySelector('[data-act="theme-undo"]').click();
		out.undo = D.theme.templateStyle;
		$$('[data-act="design"]')[0].click();
		out.design = D.theme.templateStyle;
		return out;
	})()`);
	ok("адмінка: вкладка «Шаблони» відкривається першою, усі шаблони на місці, обрано стандартний", got.tab === "tab-templates" && got.ids.join() === TEMPLATES.map((t) => t.id).join() && got.on.join() === "", got);
	ok("адмінка: зразки намальовано, кожен у своїй розкладці", got.frames === TEMPLATES.length, got.frames);
	ok("адмінка: вибір міняє лише шаблон — товари, сторінки, налаштування й решта теми ті самі", got.dirty && got.steps.every(([id, same, , on], i) => id === TEMPLATES[i].id && on === id && same) && new Set(got.steps.map((x) => x[2])).size === TEMPLATES.length, got.steps);
	ok("адмінка: «Скасувати» повертає попередній шаблон, дизайн його не чіпає", got.undo === TEMPLATES.at(-2).id && got.design === got.undo, got);
	ok("адмінка: без помилок у консолі", !admin.errors.length, admin.errors);
	}
} finally {
	await br.close();
}
console.log(bad ? `\nПомилок: ${bad}` : "\nУсе гаразд");
process.exitCode = bad ? 1 : 0;
