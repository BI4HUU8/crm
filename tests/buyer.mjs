/*
 * Дрібниці, без яких покупець не дійде до замовлення: примітка й фото в кошику, оплата для самовивозу, пошук і сортування, подвійні розміри у фільтрі,
 * 404 сайту, що лежить у теці домену (власник.github.io/назва/), фото для соцмереж, іконка вкладки, різкі фото категорій, поради «Готово до запуску».
 *
 *   node tests/buyer.mjs
 *
 * Сайт збирає справжня адмінка з робочої теки, CRM — підробка: у мережу нічого не йде.
 */
import { work, chrome, newTab, adminFiles } from "./chrome.mjs";

const out = [];
const ok = (name, x, more = "") => { out.push(!!x); console.log(`${x ? "✓" : "✗"} ${name}${x ? "" : `\n    ${JSON.stringify(more)?.slice(0, 1500)}`}`); };
const base = JSON.parse(work("base.json")), kind = JSON.parse(work("kinds.json")).find((k) => k.id === "clothes");
const photo = base.media.filter((m) => m.sizes?.sm && m.sizes?.md).map((m) => m.src);
for (const c of base.collections) for (const f of kind.fields[c.slug] || []) if (!c.fields.some((x) => x.slug === f.slug)) { const { after, ...x } = f; c.fields.push(x); }
Object.assign(base.site, { title: "Перша крамниця", url: "https://owner.github.io/nazva", orderApiUrl: "https://api.test/api/public/order", logo: "", logoSource: "", favicon: "", icons: null });
delete base.site.seo.image;
base.site.checkout = {
	delivery: [["np-branch", "np_branch"], ["np-postomat", "np_postomat"], ["pickup", "pickup"]].map(([id, type]) => ({ id, type, label: id, enabled: true })), npDirectory: false,
	payment: [{ id: "cod", label: "Накладений платіж", when: "delivery" }, { id: "store", label: "Оплата в магазині", when: "pickup" }, { id: "card", label: "Передоплата" }], paymentDefault: "cod",
};
const day = "2026-01-02T03:04:05.000Z", row = (n, title, price, more = {}) => ({ id: "T" + n, slug: "t" + n, title, price, status: "published", updated: day, published: day, currency: "UAH", inStock: true, description: "Опис", category: "TC1", gallery: [], image: photo[0], ...more });
const sizes = (...list) => ({ variants: list.map((name, i) => ({ id: "v" + i, name, crmId: "", inStock: true })) });
base.categories = [{ id: "TC1", slug: "odiah", title: "Верхній одяг", status: "published", updated: day, published: day, image: photo[1] }];
base.products = [
	row(1, "Куртка тепла", 2500, { color: "рожевий", gender: "Для дівчинки", age: "Діти", sku: "ABC-77", ...sizes("92", "98/104", "110/116") }),
	row(2, "Комбінезон", 900, { color: "Рожевий, синій", gender: "Для хлопчика", age: "Діти", ...sizes("104") }),
	row(3, "Джинси", 1200, { ...sizes("30/32", "30/34", "32/32") }),
	row(4, "Пелюшка", 150), row(5, "Шапка", 300, { brand: "Joiks" }), row(6, "Черевики", 1350, sizes("18/19", "20/21")),
];
const home = base.pages.find((p) => p.slug === "home"), about = base.pages.find((p) => p.slug === "pro-nas");
home.status = about.status = "published";
home.blocks = [{ _type: "marketing_hero", _key: "h", values: { headline: "Вітаємо", image: photo[2] } }, { _type: "shop_categories", _key: "c", values: { headline: "Категорії" } }];
about.blocks = [{ _type: "marketing_text", _key: "t", values: { headline: "Про нас", body: { pt: "Текст" } } }];
base.pages.push({ ...about, id: "TP", slug: "z-foto", title: "З фото", blocks: [{ _type: "marketing_split", _key: "s", values: { headline: "Фото", image: photo[3] } }] });

const br = await chrome();
try {
	const admin = await newTab(br, adminFiles(work, base, JSON.parse(work("components.json")), `globalThis.READY = { D, buildSite, validateSite, loadLaunch };`));
	await admin.open("index.html");
	const files = new Map(await admin.run(`READY.buildSite().filter(([, t]) => typeof t === "string")`)), sent = [];
	const net = ({ url, method, body }) => (/\/order$/.test(url.pathname) && method === "POST" ? (sent.push(JSON.parse(body)), { status: 201, body: '{"ok":true,"orderNumber":"7"}' }) : null);
	const s = await newTab(br, (f) => files.get(f) ?? files.get(f.replace(/\/?$/, "/index.html")) ?? null, { net });
	const go = async (f, q = "") => { await s.open(f + q); await s.run("(globalThis.READY = 1)", `document.readyState === "complete" && location.pathname === "/${f}"`); };

	/* ---------- файли ---------- */
	const lost = files.get("404.html").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ""), links = [...lost.matchAll(/\s(?:href|src)="(\/[^"]*)"/g)].map((m) => m[1]);
	ok("404 сайту в теці домену: усі адреси — від цієї теки", links.length > 3 && links.every((x) => x.startsWith("/nazva/")) && links.includes("/nazva/shop/") && links.includes("/nazva/"), links);
	const og = (f) => /property="og:image" content="([^"]*)"/.exec(files.get(f))?.[1], at = (src) => "https://owner.github.io/nazva/" + src;
	const pics = ["index.html", "pro-nas/index.html", "shop/index.html", "z-foto/index.html", "shop/category/odiah/index.html", "shop/t1/index.html"].map(og);
	ok("og:image є всюди: своє фото сторінки, а без нього — з головної", pics.join() === [photo[2], photo[2], photo[2], photo[3], photo[1], photo[0]].map(at).join(), pics);
	ok("без логотипа — іконка з літер назви", /<rect[^>]*fill="#?[^"]+"/.test(files.get("favicon.svg")) && files.get("favicon.svg").includes(">ПК<") && files.get("shop/t1/index.html").includes('<link rel="icon" href="../../favicon.svg"'), files.get("favicon.svg"));
	const tile = /<a[^>]*class="[^"]*tile[^"]*"[\s\S]*?<img[^>]*>/.exec(files.get("index.html"))?.[0];
	ok("фото категорії: браузер обирає розмір сам", /srcset="[^"]+ \d+w, [^"]+ \d+w/.test(tile), tile);
	const ld = files.get("shop/t2/index.html");
	ok("«Для хлопчика» і «Для дівчинки» Google розуміє", /"suggestedGender":"male"/.test(ld) && /"suggestedGender":"female"/.test(files.get("shop/t1/index.html")) && /<g:gender>male</.test(files.get("feed.xml")));

	/* ---------- каталог ---------- */
	await go("shop/index.html");
	const shown = `[...document.querySelectorAll("[data-fv]")].filter((x) => x.getBoundingClientRect().height).map((x) => x.querySelector("a").getAttribute("href").split("/").filter(Boolean).at(-1)).join()`;
	const opts = (n) => s.run(`[...document.querySelectorAll('[data-shop-filter] input[name="${n}"]')].map((i) => i.value).join()`);
	const reset = () => s.run(`(document.querySelector("[data-filter-reset]").click(), 1)`), tick = (n, v) => s.run(`(document.querySelector('[data-shop-filter] input[name="${n}"][value="${v}"]').click(), 1)`);
	ok("розміри у фільтрі: 98/104 — це 98 і 104, а 30/32 джинсів лишається цілим", (await opts("variants")) === "18,19,20,21,30/32,30/34,32/32,92,98,104,110,116", await opts("variants"));
	await tick("variants", "104");
	ok("«104» показує і 104, і 98/104", (await s.run(shown)) === "t1,t2", await s.run(shown));
	await reset();
	ok("кольори у фільтрі — з великої літери, без повторів", (await opts("color")) === "Рожевий,Синій", await opts("color"));
	const type = (t, end = false) => s.run(`(() => { const i = document.querySelector("[data-filter-search]"); i.value = ${JSON.stringify(t)}; i.dispatchEvent(new Event("input", { bubbles: true })); ${end ? 'i.dispatchEvent(new Event("change", { bubbles: true }));' : ""} return 1; })()`);
	const seek = {};
	for (const t of ["куртки", "ТЕПЛА курт", "abc-77", "joiks", "рожевий", "верхній", "нічогонема"]) { await type(t); seek[t] = await s.run(shown); }
	ok("пошук: назва в іншій формі, артикул, бренд, колір, категорія", Object.values(seek).join("|") === "t1|t1|t1|t5|t1,t2|t1,t2,t3,t4,t5,t6|", seek);
	ok("пошук без збігів каже про це", await s.run(`(() => { const p = document.querySelector("[data-filter-none]"); return !p.hidden && /Нічого не знайдено/.test(p.textContent); })()`));
	await reset();
	const sort = (v) => s.run(`(() => { const i = document.querySelector("[data-filter-sort]"); i.value = "${v}"; i.dispatchEvent(new Event("change", { bubbles: true })); return 1; })()`);
	await sort("cheap"); const cheap = await s.run(shown);
	await sort("dear"); const dear = await s.run(shown);
	await sort(""); const usual = await s.run(shown);
	ok("сортування: дешевші, дорожчі, звичайний порядок", [cheap, dear, usual].join("|") === "t4,t5,t2,t3,t6,t1|t1,t6,t3,t2,t5,t4|t1,t2,t3,t4,t5,t6", [cheap, dear, usual]);
	await sort("cheap"); await type("рожевий", true);
	const q = await s.run("location.search");
	await go("shop/index.html", q);
	ok("пошук і сортування лежать в адресі", (await s.run(shown)) === "t2,t1" && new URLSearchParams(q).get("sort") === "cheap", [q, await s.run(shown)]);
	const widths = [];
	for (const width of [360, 768, 1280]) { await s.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: width < 700 }); widths.push(await s.run("document.documentElement.scrollWidth - innerWidth")); }
	ok("каталог із пошуком не вилазить за екран", widths.every((w) => w <= 0), widths);

	/* ---------- кошик ---------- */
	await go("shop/t4/index.html");
	await s.run(`(document.querySelector(".product-detail [data-add-to-cart]").click(), 1)`);
	await go("cart/index.html");
	const small = base.media.find((m) => m.src === photo[0]).sizes.sm.src, line = await s.run(`document.querySelector(".cart__line .cart__photo")?.src || JSON.parse(localStorage["site-cart"])[0].img`);
	ok("у кошику — мала копія фото товару", line?.endsWith("/" + small), [line, small]);
	const pays = (id) => s.run(`(() => { ${id ? `document.querySelector('[name=delivery][value="${id}"]').click();` : ""} const all = [...document.querySelectorAll("[name=payment]")]; return all.filter((r) => r.closest("label").getClientRects().length).map((r) => r.value).join() + ">" + (all.find((r) => r.checked)?.value || ""); })()`);
	const seq = [await pays(), await pays("pickup"), await pays("np-branch"), await pays("np-postomat"), await pays("pickup")];
	ok("оплата за доставкою: самовивіз — «в магазині», без накладеного; доставка — навпаки", seq.join(" ") === "cod,card>cod store,card>store cod,card>cod cod,card> store,card>store", seq);
	const way = (v) => s.run(`(() => { const E = document.querySelector("[name=surname]").form.elements; E.messenger.value = ${JSON.stringify(v)}; E.messenger.dispatchEvent(new Event("change", { bubbles: true })); return E.messengerContact.getClientRects().length > 0; })()`);
	const login = [await way(""), await way("Дзвінок"), await way("Viber"), await way("Telegram")];
	ok("зручний зв'язок: логін питаємо лише там, де телефону мало", login.join() === "false,false,false,true", login);
	await s.run(`(() => { const E = document.querySelector("[name=surname]").form.elements; E.messengerContact.value = " @ivan "; E.name.value = "Іван"; E.surname.value = "Тестовий"; E.phone.value = "+380000000050"; E.comment.value = " рожевий,\\nіз зірками "; E.consent.checked = true; E.name.form.requestSubmit(); return 1; })()`);
	await s.run("1", `!document.querySelector("[data-cart-done]").hidden`);
	ok("примітка покупця йде в замовлення одним рядком", sent.length === 1 && sent[0].notes === "Зв'язок: Telegram (@ivan)\nДоставка: pickup\nОплата: Оплата в магазині\nПримітка: рожевий, із зірками", sent[0]?.notes);
	ok("зручний зв'язок іде окремими полями, після замовлення логін сховано", sent[0]?.messenger === "Telegram" && sent[0].messengerContact === "@ivan" && await s.run(`document.querySelector("[name=messengerContact]").closest("label").hidden`), sent[0]);
	ok("на сторінках сайту немає помилок", !s.errors.length, s.errors);

	/* ---------- «Готово до запуску» ---------- */
	const list = (await admin.run(`READY.loadLaunch().then((x) => x.launchCheck())`)).filter((x) => x.level === "warn").map((x) => x.msg), warned = (re) => list.some((x) => re.test(x));
	ok("«Готово до запуску»: одне фото, склад, догляд, таблиця розмірів, GitHub Pages", [/одним фото/, /«Склад»/, /«Догляд»/, /без таблиці розмірів/, /GitHub Pages/].every(warned) && !warned(/накладений платіж/), list);
	const map = (address) => admin.run(`READY.loadLaunch().then((x) => { READY.D.pages.find((p) => p.slug === "pro-nas").blocks.push({ _type: "marketing_map", _key: "m", values: { address: ${JSON.stringify(address)} } }); const l = x.launchCheck().filter((y) => /^map:/.test(y.key) && /«Про нас»/.test(y.msg)).map((y) => y.level + ": " + y.msg); READY.D.pages.find((p) => p.slug === "pro-nas").blocks.pop(); return l; })`);
	const [none, full] = [await map(""), await map("Черкаси, бульвар Шевченка, 1")];
	ok("«Готово до запуску»: карта без адреси — помилка, з адресою — ні", none.length === 1 && /^error: .*немає адреси/.test(none[0]) && !full.length, [none, full]);
	ok("адмінка: помилок немає", !admin.errors.length, admin.errors);
} finally {
	await br.close();
}
const bad = out.filter((x) => !x).length;
console.log(bad ? `Не пройшло: ${bad}` : `Усе добре: ${out.length}`);
process.exit(bad ? 1 : 0);
