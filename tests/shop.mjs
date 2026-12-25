/*
 * Зібраний сайт очима покупця: лічильник кошика, межа кількості, підказки Нової Пошти з клавіатури, посилання підвалу під палець,
 * категорія-чернетка, своя сторінка кошика без блока «Кошик».
 *
 *   node tests/shop.mjs
 *
 * Сайт збирає справжня адмінка з робочої теки, сторінки відкриває Google Chrome (див. chrome.mjs); довідник НП і CRM — підробка: у мережу нічого не йде.
 */
import { work, chrome, newTab, adminFiles } from "./chrome.mjs";

const TAIL = `globalThis.READY = { D, buildSite, validateSite };`;
const API = "https://api.test/api/public/order";
const out = [];
const ok = (name, x, more = "") => { out.push(!!x); console.log(`${x ? "✓" : "✗"} ${name}${x ? "" : `\n    ${JSON.stringify(more)?.slice(0, 1500)}`}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const base = JSON.parse(work("base.json"));
base.site.orderApiUrl = API;
base.site.checkout.delivery.push({ id: "ukr", type: "ukrposhta", label: "Укрпошта", note: "", enabled: true });
const br = await chrome();
try {
	const admin = await newTab(br, adminFiles(work, base, JSON.parse(work("components.json")), TAIL));
	await admin.open("index.html");
	const build = (patch = "") => admin.run(`(() => { ${patch}; return READY.buildSite().filter(([, t]) => typeof t === "string"); })()`);
	const files = new Map(await build());
	const product = await admin.run(`(() => { const p = READY.D.products.find((p) => !p.deleted && p.status === "published" && p.active !== false && p.price && p.category && READY.D.categories.some((c) => c.id === p.category && c.status === "published" && !c.deleted)); return { slug: p.slug, category: p.category }; })()`);
	const path = `shop/${product.slug}/index.html`;

	/* ---------- сторінки в браузері ---------- */
	const asked = [], sent = [];
	const net = ({ url, method, body }) => {
		if (/\/np\//.test(url.pathname)) {
			asked.push(url.pathname.split("/").pop() + "?" + decodeURIComponent(url.search.slice(1)));
			const q = url.searchParams.get("q"), items = /cities/.test(url.pathname) ? (q === "Ніде" ? [] : [["Київ", "a"], ["Київець", "b"], ["Київка", "c"]]) : [["Відділення №1", "d"], ["Відділення №2", "e"]];
			return { status: 200, body: JSON.stringify({ items: items.map(([name, ref]) => ({ name, label: name + ", обл.", ref, region: "Обл." })) }) };
		}
		if (/\/order$/.test(url.pathname) && method === "POST") { sent.push(JSON.parse(body)); return { status: 201, body: '{"ok":true,"orderNumber":"7"}' }; }
		return null;
	};
	const s = await newTab(br, (f) => files.get(f) ?? files.get(f.replace(/\/?$/, "/index.html")) ?? null, { net });
	const go = async (f) => { await s.open(f); await s.run("(globalThis.READY = 1)", `document.readyState === "complete" && location.pathname === "/${f}"`); };
	const key = async (k, code) => { for (const type of ["keyDown", "keyUp"]) await s.send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: code }); await sleep(60); };

	await go(path);
	const count = `(() => { const b = document.querySelector(".nav__cart-count"), r = b.getBoundingClientRect(); return [b.hidden, r.width > 0, b.textContent.trim()]; })()`;
	const empty = await s.run(count);
	await s.run(`(document.querySelector("[data-add-to-cart], .shop-add, [data-add]")?.click(), 1)`);
	const one = await s.run(count);
	ok("порожній кошик: лічильника не видно, з товаром — видно «1»", empty[1] === false && one[1] === true && one[2] === "1", [empty, one]);

	await go("cart/index.html");
	const cartKey = await s.run(`Object.keys(localStorage).find((k) => /cart/.test(k) && localStorage[k].includes("qty"))`);
	const qty = (n) => s.run(`(() => { const c = JSON.parse(localStorage["${cartKey}"]); (c.items || c)[0].qty = ${n}; localStorage["${cartKey}"] = JSON.stringify(c); return 1; })()`);
	await qty(998);
	await go("cart/index.html");
	const plus = `(() => { document.querySelector('[data-q="1"]').click(); return [document.querySelector(".shop-cart__quantity-value").textContent, document.querySelector('[data-q="1"]').disabled]; })()`;
	const max = [await s.run(plus), await s.run(plus)];
	ok("кількість: не більше 999, далі «+» вимкнено", max.every((x) => x.join() === "999,true"), max);
	await qty(2);
	await go("cart/index.html");

	/* ---------- підказки Нової Пошти ---------- */
	await s.run(`(() => { const r = [...document.querySelectorAll("[name=delivery]")].find((x) => /^np_(branch|warehouse)?/.test(x.dataset.type || "") && /city/.test(x.dataset.fields) && /branch/.test(x.dataset.fields)); r.click(); document.querySelector("[name=city]").focus(); return 1; })()`);
	const state = (n) => s.run(`(() => { const i = document.querySelector("[name=${n}]"), b = document.getElementById(i.getAttribute("aria-controls")), a = document.getElementById(i.getAttribute("aria-activedescendant")); return { role: i.getAttribute("role"), open: i.getAttribute("aria-expanded"), box: b?.getAttribute("role"), label: b?.getAttribute("aria-label"), shown: b && !b.hidden, options: [...(b?.querySelectorAll("[role=option]") || [])].length, active: a && [a.textContent, a.getAttribute("aria-selected")].join(), focus: document.activeElement === i, value: i.value, note: b?.parentElement.querySelector("[role=status]").textContent }; })()`);
	const shut = await state("city");
	await s.send("Input.insertText", { text: "Киї" });
	await sleep(500);
	const list = await state("city");
	ok("підказки НП: поле — combobox, список — listbox з назвою", shut.role === "combobox" && shut.open === "false" && list.open === "true" && list.box === "listbox" && list.label && list.options === 3 && !list.active, [shut, list]);
	await key("ArrowDown", 40); await key("ArrowDown", 40);
	const second = await state("city");
	await key("ArrowUp", 38);
	const first = await state("city");
	ok("підказки НП: стрілки ходять списком, фокус лишається в полі", second.active === "Київець, обл.,true" && first.active === "Київ, обл.,true" && second.focus && first.focus, [second, first]);
	await key("ArrowDown", 40); await key("Enter", 13);
	const picked = await state("city");
	ok("підказки НП: Enter бере обране й закриває список, форма не надсилається", picked.value === "Київець" && !picked.shown && picked.open === "false" && !picked.active && !sent.length, picked);
	await s.run(`(document.querySelector("[name=branch]").focus(), 1)`);
	await sleep(400);
	const branches = await state("branch");
	await key("Escape", 27);
	ok("підказки НП: відділення — обраного міста; Escape закриває", asked.some((a) => a.startsWith("warehouses?city=b&")) && branches.options === 2 && !(await state("branch")).shown, [asked, branches]);
	await s.run(`(() => { const c = document.querySelector("[name=city]"); c.focus(); c.value = "Ніде"; c.dispatchEvent(new Event("input", { bubbles: true })); return 1; })()`);
	await sleep(500);
	const none = await state("city");
	ok("підказки НП: нічого не знайдено — про це каже role=status, а не порожній список", !none.shown && none.note.length > 5, none);
	await s.run(`(() => { const r = [...document.querySelectorAll("[name=delivery]")].find((x) => !/^np_/.test(x.dataset.type || "")); r?.click(); return 1; })()`);
	ok("інший спосіб доставки: поле міста — звичайне", !(await s.run(`document.querySelector("[name=city]").hasAttribute("role")`)));

	/* ---------- підвал ---------- */
	await go("index.html");
	const heights = `[...document.querySelectorAll(".footer__link")].map((a) => Math.round(a.getBoundingClientRect().height))`;
	const mouse = await s.run(heights);
	await s.send("Emulation.setTouchEmulationEnabled", { enabled: true });
	await s.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 800, deviceScaleFactor: 2, mobile: true });
	await go("index.html");
	const finger = await s.run(`matchMedia("(pointer: coarse)").matches && ${heights}`), wide = await s.run("document.documentElement.scrollWidth");
	ok("підвал: посилання — від 24 px для мишки, від 44 px для пальця", mouse.length > 3 && mouse.every((h) => h >= 24) && finger && finger.every((h) => h >= 44) && wide <= 390, [mouse, finger, wide]);
	ok("на сторінках сайту немає помилок", !s.errors.length, s.errors);
	await s.close();

	/* ---------- категорія-чернетка ---------- */
	// посилання на неї в меню чи тексті — справа власника: про них каже перевірка посилань
	const seen = (html) => ({ crumbs: (/<nav class="breadcrumbs".*?<\/nav>/s.exec(html)?.[0].match(/<li/g) || []).length, ld: (/"@type":"BreadcrumbList".*?\]/s.exec(html)?.[0].match(/"ListItem"/g) || []).length });
	const was = seen(files.get(path));
	const draft = new Map(await build(`const c = READY.D.categories.find((x) => x.id === "${product.category}"); c.status = "draft"`));
	const slug = await admin.run(`READY.D.categories.find((x) => x.id === "${product.category}").slug`), now = draft.get(path);
	const main = now.replace(/<header.*?<\/header>|<footer.*?<\/footer>/gs, "");
	ok("категорія-чернетка: ні в крихтах, ні в BreadcrumbList, ні посиланням", was.crumbs > 2 && was.ld === was.crumbs && seen(now).crumbs === was.crumbs - 1 && seen(now).ld === was.ld - 1 && !main.includes(slug), [was, seen(now), slug]);
	await admin.run(`(READY.D.categories.find((x) => x.id === "${product.category}").status = "published", 1)`);

	/* ---------- своя сторінка кошика без блока «Кошик» ---------- */
	const cart = `READY.D.pages.find((p) => p.slug === "cart" && !p.deleted)`;
	const warned = () => admin.run(`READY.validateSite().filter((x) => /сторінка кошика/.test(x.msg)).map((x) => x.level + " " + x.href)`);
	const before = await warned();
	const own = new Map(await build(`${cart}.status = "published"; ${cart}.blocks = [{ _type: "marketing_text", _key: "t", values: { headline: "Свій текст" } }]`)).get("cart/index.html");
	const id = await admin.run(`${cart}.id`);
	ok("кошик без блока: форма замовлення є й стоїть першою, свій текст лишився", (own.match(/<form[^>]*data-cart-form/g) || []).length === 1 && own.indexOf("<form") < own.indexOf("Свій текст"), own.length);
	ok("кошик без блока: адмінка про це каже; з блоком — ні", !before.length && (await warned()).join() === `warn #/content/pages/${id}`, [before, await warned()]);
	const none2 = new Map(await build(`READY.D.products.forEach((p) => (p.status = "draft"))`)).get("cart/index.html");
	ok("товарів немає — форма не з'являється", !/<form[^>]*data-cart-form/.test(none2));
	ok("адмінка: помилок немає", !admin.errors.length, admin.errors);
	await admin.close();
} finally {
	await br.close();
}
const bad = out.filter((x) => !x).length;
console.log(bad ? `Не пройшло: ${bad}` : `Усе добре: ${out.length}`);
process.exit(bad ? 1 : 0);
