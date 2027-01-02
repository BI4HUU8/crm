/*
 * Чужі дані (імпорт JSON, чужий репозиторій) не стають кодом адмінки: на цьому ж домені лежать токен GitHub і CRM.
 *  1. Мітку-тег дописано в кожен текст base.json і замість чисел — жоден екран не показує її тегом (esc).
 *  2. Скрипти в HTML компонента не виконуються ні в перегляді, ні в окремій вкладці (sandbox, PREVIEW_CSP).
 *  3. Навіть вставлений у сторінку обробник браузер не запускає (CSP), а самій адмінці CSP нічого не ламає.
 *
 *   node tests/foreign.mjs [коміт]   — коміт: чи ловить тест те, що було до виправлення
 *
 * Справжня адмінка з робочої теки в Google Chrome з тим самим CSP, що дає worker.js (див. chrome.mjs).
 */
import { work, commit, chrome, newTab, adminFiles } from "./chrome.mjs";

const code = process.argv[2] ? commit(process.argv[2]) : work;

const TAIL = `globalThis.READY = { D, C, S, Store, render, buildSite, blockByName, openBlocksPreview, openPagePreview, closeModal, validateSite, openMedia: typeof openMedia === "undefined" ? null : openMedia };`;
const base = JSON.parse(work("base.json")), comp = JSON.parse(work("components.json"));
const out = [];
const ok = (name, x, more = "") => { out.push(!!x); console.log(`${x ? "✓" : "✗"} ${name}${x ? "" : `\n    ${JSON.stringify(more)?.slice(0, 3000)}`}`); };

/* ---------- мітка в кожному значенні; ключі, за якими адмінка вибирає код, лишаються ---------- */
const KEEP = /^(id|_key|type|_type|slug|status|name|icon|category|image|src|key|created|updated|published|currency|component|headerStyle|footerStyle|relationTo|collection|widget)$/;
const tag = (path) => `"'><img data-pwn="${path}" src="x" onerror="top.PWN=1">`;
function dirty(v, path = "", key = "") {
	if (Array.isArray(v)) return v.map((x, i) => dirty(x, `${path}[${i}]`, key));
	if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dirty(x, path + "." + k, k)]));
	return typeof v === "string" && !KEEP.test(key) ? v + tag(path) : v;
}
const evil = structuredClone(base);
const clothes = JSON.parse(work("kinds.json"))[0].fields; // поля магазину одягу: розміри, колір, таблиця розмірів
for (const c of evil.collections) if (clothes[c.slug]) c.fields.push(...clothes[c.slug].map(({ after, slug, type, site, ...f }) => ({ slug, type, ...dirty(f, `fields.${slug}`), ...(site && { site: { ...site, label: site.label + tag(`fields.${slug}.site.label`) } }) })));
Object.assign(evil.products[0], { size_chart: "Розмір | Груди\nS | 88", color: "Синій", model: "M-1", variants: ["S", "M"].map((n) => ({ id: n.toLowerCase(), name: n + tag("size.name"), price: null, sku: "A", crmId: "B-" + n, inStock: true, crmPending: { stock: 1, minStock: 0, track: true } })) });
for (const k of ["site", "menus", "pages", "products", "categories", "theme", "redirects"]) if (evil[k]) evil[k] = dirty(evil[k], k);
Object.assign(evil.site, { url: base.site.url, orderApiUrl: base.site.orderApiUrl, crmUrl: "", paths: base.site.paths, icons: base.site.icons });
evil.media = evil.media.map((m, i) => {
	const bad = (k) => tag(`media[${i}].${k}`);
	return { ...m, id: m.id + bad("id"), alt: bad("alt"), caption: bad("caption"), mime: m.mime + bad("mime"), filename: m.filename + bad("filename"), width: bad("width"), height: bad("height"), size: bad("size"),
		original: { width: bad("ow"), height: bad("oh"), size: bad("os") }, sizes: m.sizes && Object.fromEntries(Object.entries(m.sizes).map(([k, v]) => [k, { ...v, width: bad("sw"), height: bad("sh"), size: bad("ss") }])) };
});
evil.menus[0].name += tag("menu.name");
evil.products[2].currency += tag("products[2].currency"); // не [1]: той у кошику, у списку його не видно
evil.products[2].crmPending = { stock: tag("crmPending.stock"), minStock: 0, track: true };
evil.site.logoSize = { width: tag("logo.w"), height: tag("logo.h") };
evil.site.logoSource = "x.png";
evil.theme = { ...evil.theme, brandLight: tag("theme.brandLight"), logoHeight: tag("theme.logoHeight"), navFontSize: tag("theme.navFontSize") };
const badComp = structuredClone(comp), hero = badComp.blocks.find((b) => b.name === "hero");
hero.label += tag("comp.label");
hero.html += `<script>top.PWN = "script"</script><img src="x" onerror="top.PWN = 'onerror'"><button id="bad" onclick="top.PWN = 'onclick'">x</button><a id="js" href="javascript:top.PWN='href'">y</a>`;

const br = await chrome();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(d, c) {
	const t = await newTab(br, adminFiles((f) => (f === "index.html" ? code(f).replace("const COMPONENTS = false;", "const COMPONENTS = true;") : code(f)), d, c, TAIL)); // екран «Компоненти» вимкнено, та перевіряється й він
	await t.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.CSPS = []; document.addEventListener("securitypolicyviolation", (e) => CSPS.push(e.violatedDirective + " " + e.blockedURI + " " + (e.sample || "") + " " + e.lineNumber));` });
	await t.open("index.html");
	await t.run(`(window.confirm = () => true, 1)`);
	return t;
}
const SETTINGS = ["general", "texts", "paths", "crm", "business", "analytics", "social", "redirects", "ai", "audit", "storage", "fields", "seo", "reading"];
/** Обійти всі екрани; look — що сказати про кожен. */
async function walk(t, look) {
	const at = await t.run(`({ page: READY.D.pages.find((p) => p.slug === "home").id, product: READY.D.products[0].id, cat: READY.D.categories[0].id, menus: READY.D.menus.length })`);
	const found = [];
	for (const hash of ["#/", "#/content/pages", `#/content/pages/${at.page}`, "#/content/products", `#/content/products/${at.product}`, "#/content/product_categories", `#/content/product_categories/${at.cat}`,
		"#/media", "#/menus", "#/theme", "#/components/tokens", "#/components/global", "#/components/block/hero", "#/components/style/header", "#/components/style/footer", "#/export", "#/launch", ...SETTINGS.map((s) => "#/settings/" + s)]) {
		await t.run(`(document.getElementById("main").innerHTML = "", location.hash = "${hash}", 1)`);
		await t.run("1", `document.getElementById("main").innerText.length > 20 && !/Завантажую/.test(document.getElementById("main").innerText)`).catch(() => found.push([hash, "екран не відкрився"]));
		await sleep(120);
		const x = await t.run(look);
		if (x?.length) found.push([hash, x]);
	}
	return found;
}
/** «Відкрити в новій вкладці»: нове вікно браузер дає лише на справжній клік; воно лишається у window.WIN. */
async function popup(t) {
	await t.send("Runtime.evaluate", { userGesture: true, expression: `(() => { const o = window.open; window.open = (...a) => (window.WIN = o.apply(window, a)); document.querySelector("#cx-open").click(); window.open = o; })()` });
	await t.run("1", `window.WIN?.document.readyState === "complete" && window.WIN.location.protocol === "blob:"`);
	await sleep(200);
}
const TAGS = `[...new Set([...document.querySelectorAll("[data-pwn]")].map((x) => x.dataset.pwn))].slice(0, 5)`;

try {
	/* ---------- звичайні дані: CSP нічого не заважає ---------- */
	const good = await open(base, comp);
	await walk(good, "0");
	const page = await good.run(`READY.D.pages.find((p) => p.slug === "home").id`);
	await good.run(`(READY.openPagePreview(READY.D.pages.find((p) => p.id === "${page}")), 1)`);
	await sleep(300);
	const plain = await good.run(`({ csp: CSPS, text: document.getElementById("pv-frame").contentDocument.body.innerText.length, note: document.getElementById("pv-note")?.hidden })`);
	ok("звичайні дані: усі екрани й перегляд працюють, CSP нічого не заблокував", !plain.csp.length && plain.text > 200 && !good.errors.length, [plain, good.errors]);
	ok("перегляд: без HTML-блока підказки про скрипти немає", plain.note === true);
	await good.run(`(READY.closeModal(), READY.openPagePreview({ title: "x", slug: "x", blocks: [{ _type: "marketing_code", _key: "h", values: { html: "<p>є</p>" } }, { _type: READY.C.blocks.length ? "marketing_text" : "", _key: "t", values: { headline: "Текст" } }] }), 1)`);
	await sleep(200);
	const html = await good.run(`({ block: !!document.getElementById("pv-frame")?.contentDocument.querySelector("[data-html-block]"), note: document.getElementById("pv-note")?.hidden })`);
	ok("перегляд HTML-блока каже, що скрипти працюватимуть лише на сайті", html.block && html.note === false, html);

	/* ---------- меню й перемикач теми в перегляді працюють без скриптів сторінки ---------- */
	await good.run(`(READY.closeModal(), location.hash = "#/components/style/header", 1)`);
	await good.run("1", `document.querySelector("#cx-frame")?.contentDocument?.querySelector(".nav__menu-btn")`);
	const press = (sel) => `(() => { const d = document.querySelector("#cx-frame").contentDocument; d.querySelector('${sel}').click(); return [d.querySelector(".nav__menu-btn")?.getAttribute("aria-expanded"), d.getElementById("nav-panel")?.hidden, d.documentElement.className]; })()`;
	const menu = [await good.run(press(".nav__menu-btn")), await good.run(press(".nav__menu-btn"))];
	ok("перегляд шапки: мобільне меню відкривається й закривається", menu[0].slice(0, 2).join() === "true,false" && menu[1].slice(0, 2).join() === "false,true", menu);
	await good.run(`(location.hash = "#/components/style/footer", 1)`);
	const dark = `document.querySelector("#cx-frame")?.contentDocument?.querySelector('[data-theme-set="dark"]')`;
	await good.run("1", dark);
	ok("перегляд підвалу: перемикач теми діє", (await good.run(press('[data-theme-set="dark"]')))[2] === "dark" && await good.run(`${dark}.getAttribute("aria-pressed") === "true"`));

	/* ---------- окрема вкладка: стилі є, меню працює, скриптів немає ---------- */
	await good.run(`(location.hash = "#/components/style/header", 1)`);
	await good.run("1", `document.querySelector("#cx-frame")?.contentDocument?.querySelector(".nav__menu-btn") && document.querySelector("#cx-open")`);
	await popup(good);
	const win = await good.run(`(() => { const d = window.WIN?.document; if (!d) return null; d.querySelector(".nav__menu-btn").click(); return [d.getElementById("nav-panel").hidden, getComputedStyle(d.body).fontFamily !== "", d.styleSheets.length > 0, d.querySelector("meta[http-equiv]")?.content]; })()`);
	ok("окрема вкладка: стилі є, меню відкривається, скрипти заборонено", win && win[0] === false && win[1] && win[2] && /script-src 'none'/.test(win[3]), win);
	await good.run("(window.WIN?.close(), 1)");
	await good.close();

	/* ---------- чужі дані ---------- */
	const t = await open(evil, badComp);
	const seen = await walk(t, TAGS);
	ok("жоден екран не показує тег із даних як розмітку", !seen.length, seen);
	const boxes = await t.run(`(async () => {
		const out = [], look = (n) => { const x = ${TAGS}; if (x.length) out.push([n, x]); READY.closeModal(); };
		const wait = (ms) => new Promise((r) => setTimeout(r, ms)), act = (s) => document.querySelector(s)?.click();
		location.hash = "#/media"; await wait(300); act('[data-act="media-open"]'); await wait(200); if (!document.querySelector(".media-detail")) out.push("вікно фото не відкрилось"); look("фото");
		location.hash = "#/content/products"; await wait(300); act('[data-act="row-menu"]'); await wait(100); look("меню рядка");
		act('#list-rows [data-act-input="bulk-one"]'); act('[data-act-input="bulk-all"]'); await wait(100); act('[data-act="bulk-price"]'); await wait(200); if (!/різні валюти/.test(document.getElementById("overlay")?.textContent)) out.push("масова ціна не відкрилась"); look("масова ціна");
		location.hash = "#/content/pages/" + READY.D.pages.find((p) => p.slug === "home").id; await wait(300); act('[data-act="block-add"], [data-act="add-block"], [data-act="block-picker"]'); await wait(100); if (!document.querySelector(".picker-item")) out.push("вибір блока не відкрився"); look("вибір блока");
		return out;
	})()`);
	ok("вікна фото, меню рядка, масової ціни й вибору блока — теж", !boxes.length, boxes);
	ok("перевірка сайту на таких даних не падає", (await t.run("READY.validateSite().length")) > 0);

	/* ---------- скрипти компонента ---------- */
	await t.run(`(location.hash = "#/components/block/hero", 1)`);
	await t.run("1", `document.querySelector("#cx-frame")?.contentDocument?.getElementById("bad")`);
	await t.run(`(() => { const d = document.querySelector("#cx-frame").contentDocument; d.getElementById("bad").click(); d.getElementById("js").click(); return 1; })()`);
	await popup(t);
	const inWin = await t.run(`(() => { const d = window.WIN.document; d.getElementById("bad").click(); d.getElementById("js").click(); return window.WIN.PWN ?? null; })()`);
	await t.run(`(READY.openBlocksPreview("Перший екран", ["hero"]), 1)`);
	await sleep(300);
	await t.run(`(() => { const d = document.getElementById("pv-frame").contentDocument; d.getElementById("bad").click(); d.getElementById("js").click(); return 1; })()`);
	await sleep(300);
	ok("скрипти в HTML компонента не виконуються: перегляд, вікно, окрема вкладка", inWin === null && (await t.run("window.PWN ?? null")) === null, [inWin, await t.run("window.PWN ?? null")]);
	const boxed = await t.run(`[...document.querySelectorAll("iframe")].map((f) => f.getAttribute("sandbox"))`);
	ok("усі рамки — sandbox без allow-scripts", boxed.length > 0 && boxed.every((s) => s === "allow-same-origin"), boxed);

	/* ---------- остання лінія: CSP ---------- */
	const before = await t.run("CSPS.length");
	await t.run(`(document.body.insertAdjacentHTML("beforeend", '<img src="x" onerror="window.PWN=1">'), 1)`);
	await t.run(`(() => { const s = document.createElement("script"); s.textContent = "window.PWN = 2"; document.body.append(s); return 1; })()`);
	await sleep(300);
	ok("CSP: вставлений обробник чи скрипт браузер не запускає", (await t.run("window.PWN ?? null")) === null && (await t.run("CSPS.length")) >= before + 2);
	await t.close();
} finally {
	await br.close();
}
const bad = out.filter((x) => !x).length;
console.log(bad ? `Не пройшло: ${bad}` : `Усе добре: ${out.length}`);
process.exit(bad ? 1 : 0);
