/*
 * Функції магазину (FEATURES у generator.js) очима покупця: пошук у шапці, бажане, порівняння, швидкий перегляд, позначки й кінець акції,
 * друге фото, фільтри за ціною й «Показати», кількість, «Купити зараз», смуга купівлі, схожі й переглянуті, бічний кошик, безкоштовна доставка,
 * нижнє меню; усе вимкнено — від функцій нічого не лишається; вимикачі в адмінці.
 *
 *   node tests/features.mjs            SHOTS=тека — зберегти туди знімки екрана
 *
 * Сайт збирає справжня адмінка з робочої теки, лежить він у теці домену (…/nazva/). У мережу нічого не йде.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { work, chrome, newTab, adminFiles } from "./chrome.mjs";

const out = [];
const ok = (name, x, more = "") => { out.push(!!x); console.log(`${x ? "✓" : "✗"} ${name}${x ? "" : `\n    ${JSON.stringify(more)?.slice(0, 1500)}`}`); };
const base = JSON.parse(work("base.json")), kind = JSON.parse(work("kinds.json")).find((k) => k.id === "clothes");
const photo = base.media.filter((m) => m.sizes?.sm && m.sizes?.md).map((m) => m.src);
for (const c of base.collections) for (const f of kind.fields[c.slug] || []) if (!c.fields.some((x) => x.slug === f.slug)) { const { after, ...x } = f; c.fields.push(x); }
Object.assign(base.site, { title: "Перша крамниця", url: "https://owner.github.io/nazva", orderApiUrl: "https://api.test/api/public/order", usdRate: "40", features: { newDays: 30 } });
base.site.checkout = { freeFrom: "2000", npDirectory: false, delivery: [["np-branch", "np_branch"], ["pickup", "pickup"]].map(([id, type]) => ({ id, type, label: id, enabled: true })), payment: [{ id: "card", label: "Передоплата", enabled: true }], paymentDefault: "card" };
const day = "2026-01-02T03:04:05.000Z", row = (n, title, price, more = {}) => ({ id: "T" + n, slug: "t" + n, title, price, status: "published", updated: day, published: day, currency: "UAH", inStock: true, description: "Опис", category: "TC1", gallery: [], image: photo[0], crmId: "C" + n, ...more });
base.categories = [{ id: "TC1", slug: "odiah", title: "Верхній одяг", status: "published", updated: day, published: day, image: photo[1] }, { id: "TC2", slug: "dim", title: "Дім", status: "published", updated: day, published: day, image: photo[1] }];
base.products = [
	row(1, "Куртка тепла", 1500, { compareAt: 2000, sale_until: "2026-12-25", badge: "Хіт", gallery: [photo[1], photo[2]], brand: "Joiks", sku: "ABC-77", color: "Рожевий" }),
	row(2, "Комбінезон", 900, { published: "2026-12-20T00:00:00.000Z", variants: ["92", "104"].map((name, i) => ({ id: "v" + i, name, crmId: "S" + i, inStock: true, price: i ? 950 : null })) }),
	row(3, "Джинси", 1200, { inStock: false }), row(4, "Пелюшка", 150, { sale_until: "2026-12-01", compareAt: 200 }), row(5, "Шапка", 10, { currency: "USD" }), row(6, "Черевики", 1350),
	row(7, "Лампа", 700, { category: "TC2" }),
];
base.pages = base.pages.filter((p) => !["shop", "cart"].includes(p.slug)); // каталог і кошик — автоматичні
const contact = base.pages.find((p) => p.slug === "contact");
contact.status = "published";
contact.blocks = [{ _type: "marketing_map", _key: "map", values: { headline: "Де нас знайти", address: "Черкаси, бульвар Шевченка, 1" } }];
const off = structuredClone(base);

const br = await chrome();
try {
	const admin = await newTab(br, adminFiles(work, base, JSON.parse(work("components.json")), `globalThis.READY = { D, buildSite, validateItem, FEATURES: (await import("./generator.js")).FEATURES };`));
	await admin.open("index.html");
	const build = async (tab) => new Map(await tab.run(`READY.buildSite().filter(([, t]) => typeof t === "string")`));
	const files = await build(admin), sent = [];
	const colors = ["#8ab", "#c97", "#7a8", "#b8a"], svg = (path) => `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><rect width="800" height="1000" fill="${colors[photo.findIndex((p) => path.includes(p.replace(/^.*\/|\.\w+$/g, "").slice(0, 12))) & 3]}"/></svg>`;
	const net = ({ url, method, body }) => (/\/order$/.test(url.pathname) && method === "POST" ? (sent.push(JSON.parse(body)), { status: 201, body: '{"ok":true,"orderNumber":"7"}' }) : /\/media\//.test(url.pathname) ? { type: "image/svg+xml", body: svg(url.pathname) } : null);
	const page = (f) => (f = f.replace(/^nazva\//, ""), files.get(f) ?? files.get(f.replace(/\/?$/, "/index.html").replace(/^\//, "")) ?? null);
	const s = await newTab(br, page, { net });
	const at = `document.readyState === "complete"`;
	const go = async (f, q = "") => { await s.open("nazva/" + f + q); await s.run("(globalThis.READY = 1)", `${at} && location.pathname === "/nazva/${f}"`); };
	const click = (sel) => s.run(`(document.querySelector(${JSON.stringify(sel)}).click(), 1)`);
	const text = (sel) => s.run(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((x) => x.textContent.trim()).join("|")`);
	const seen = (sel) => s.run(`[...document.querySelectorAll(${JSON.stringify(sel)})].filter((x) => x.checkVisibility({ visibilityProperty: true })).length`);
	const wait = (cond) => s.run("(globalThis.READY = 1)", cond);
	const size = (width, height = 800) => s.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
	const shot = async (name) => { if (process.env.SHOTS) { await new Promise((r) => setTimeout(r, 250)); writeFileSync(join(process.env.SHOTS, name + ".png"), Buffer.from((await s.send("Page.captureScreenshot", {})).data, "base64")); } };
	const cart = () => s.run(`JSON.parse(localStorage["site-cart"] || "[]").map((x) => x.slug + (x.variant ? "/" + x.variant : "") + "×" + x.qty).join()`);
	await size(1280);

	/* ---------- перелік товарів і картки ---------- */
	const goods = JSON.parse(files.get("shop/page/goods.json")).goods;
	ok("перелік товарів: усі, з ціною, фото й словами для пошуку", goods.length === 7 && /1\s500/.test(goods[0].p) && goods[0].w && /ABC-77/.test(goods[0].k) && goods[1].o === 1 && goods[2].a === 0, goods.slice(0, 3));
	const shop = files.get("shop/index.html"), card = (slug) => new RegExp(`<article(?:(?!</article>)[\\s\\S])*shop/?${slug}/(?:(?!</article>)[\\s\\S])*</article>|<article(?:(?!</article>)[\\s\\S])*href="${slug}/(?:(?!</article>)[\\s\\S])*</article>`).exec(shop)?.[0] || "";
	ok("позначки: знижка й власна; без знижки — жодної", /flag--sale">−25%</.test(card("t1")) && />Хіт</.test(card("t1")) && !/class="flag/.test(card("t6")), card("t1"));
	await go("shop/index.html");
	await shot("shop-1280");
	ok("«Новинка» — лише в нового товару", (await text(".flag[data-until]")) === "Новинка" && await s.run(`!!document.querySelector(".flag[data-until]").closest("article").querySelector('a[href*="t2"]')`));
	await s.run(`(document.querySelector("[data-hover] img").dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" })), 1)`);
	ok("друге фото — під мишкою, з галереї", await s.run(`document.querySelector(".media__next")?.src.includes(${JSON.stringify(photo[1].replace(/^.*\/|\.\w+$/g, "").slice(0, 12))})`), await s.run(`document.querySelector(".media__next")?.src || ""`));

	/* ---------- фільтри ---------- */
	const shown = `[...document.querySelectorAll("[data-fv]")].filter((x) => x.getBoundingClientRect().height).map((x) => x.querySelector("a").getAttribute("href").split("/").filter(Boolean).at(-1)).join()`;
	const put = (sel, v, ev = "input") => s.run(`(() => { const i = document.querySelector(${JSON.stringify(sel)}); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event(${JSON.stringify(ev)}, { bubbles: true })); return 1; })()`);
	await put("[data-filter-min]", "400", "change"); await put("[data-filter-max]", "1200", "change");
	ok("ціна від і до: долари — за курсом", (await s.run(shown)) === "t2,t3,t5,t7", await s.run(shown));
	const q = await s.run("location.search");
	await go("shop/index.html", q);
	ok("межі ціни лежать в адресі", q === "?min=400&max=1200" && (await s.run(shown)) === "t2,t3,t5,t7", q);
	await click("[data-filter-reset]");
	await click('[name="show"][value="Зі знижкою"]');
	const sale = await s.run(shown);
	await click('[name="show"][value="В наявності"]');
	ok("«Показати»: зі знижкою й в наявності — разом", sale === "t1,t4" && (await s.run(shown)) === "t1,t4", [sale, await s.run(shown)]);
	await click("[data-filter-reset]");
	await click('[name="show"][value="В наявності"]');
	ok("«В наявності» ховає розпродане", (await s.run(shown)) === "t1,t2,t4,t5,t6,t7", await s.run(shown));

	/* ---------- пошук у шапці ---------- */
	await go("pro-nas/index.html");
	await click('.nav [data-open="search"]');
	const find = async (t) => { await put("#sheet-search input", t); await new Promise((r) => setTimeout(r, 150)); return s.run(`[...document.querySelectorAll("#sheet-search .goods-row__name")].map((a) => a.pathname).join()`); };
	const found = [await find("куртки"), await find("abc-77"), await find("дім")];
	ok("пошук у шапці: назва, артикул, категорія; адреси правильні з будь-якої сторінки", found.join("|") === "/nazva/shop/t1/|/nazva/shop/t1/|/nazva/shop/t7/", found);
	await find("верхній");
	await shot("search-1280");
	ok("нічого не знайдено — каже про це", (await find("нічогонема")) === "" && /Нічого не знайдено/.test(await text("#sheet-search .search__note")));
	await find("верхній");
	await s.run(`(document.querySelector("#sheet-search form").requestSubmit(), 1)`);
	await wait(`${at} && location.pathname.startsWith("/nazva/shop/") && document.querySelector("[data-filter-search]")?.value`);
	ok("Enter веде в каталог із тим самим словом", (await s.run(`document.querySelector("[data-filter-search]").value`)) === "верхній" && (await s.run(shown)) === "t1,t2,t3,t4,t5,t6", await s.run(shown));

	/* ---------- бажане й порівняння ---------- */
	await go("shop/index.html");
	const n = (k) => s.run(`[...document.querySelectorAll("[data-${k}-count]")].map((x) => (x.hidden ? "—" : x.textContent)).join()`);
	await click('[data-wish="t1"]'); await click('[data-wish="t2"]'); await click('[data-wish="t3"]');
	ok("сердечко: натиснуте, лічильник у шапці", (await s.run(`document.querySelector('[data-wish="t1"]').getAttribute("aria-pressed")`)) === "true" && (await n("wish")) === "3,3" && /Додано в бажане/.test(await text(".shop-toast")), [await n("wish"), await text(".shop-toast")]);
	await shot("toast-1280");
	await click(".shop-toast button");
	await wait(`document.querySelectorAll("#sheet-wish .goods-row").length === 3`);
	ok("бажане: купити, обрати розмір, немає в наявності", (await text("#sheet-wish .goods-row__do > :first-child")) === "Додати в кошик|Обрати розмір|Немає в наявності", await text("#sheet-wish .goods-row__do > :first-child"));
	await shot("wish-1280");
	await click('#sheet-wish .goods-row:nth-child(3) .text-btn');
	await wait(`document.querySelectorAll("#sheet-wish .goods-row").length === 2`);
	ok("прибрати з бажаного", (await n("wish")) === "2,2" && (await s.run(`document.querySelector('[data-wish="t3"]').getAttribute("aria-pressed")`)) === "false");
	await click('#sheet-wish [data-add-to-cart]');
	ok("з бажаного — в кошик, із правильною адресою", (await cart()) === "t1×1" && (await s.run(`JSON.parse(localStorage["site-cart"])[0].url`)).endsWith("/nazva/shop/t1/"), await s.run(`localStorage["site-cart"]`));
	await go("pro-nas/index.html");
	ok("список живе між сторінками", (await n("wish")) === "2,2");
	await go("shop/index.html");
	ok("порівняння: доки порожнє, кнопки в шапці немає", (await seen('.nav [data-open="compare"]')) === 0);
	for (const x of ["t1", "t2", "t3", "t4", "t5"]) await click(`[data-compare="${x}"]`);
	ok("порівняти можна чотири: п'ятий — з поясненням", (await n("compare")) === "4" && /до 4 товарів/.test(await text(".shop-toast")), [await n("compare"), await text(".shop-toast")]);
	await click('.nav [data-open="compare"]');
	await wait(`document.querySelector("#sheet-compare table")`);
	ok("порівняння: наявність і характеристики рядками", /Наявність\|.*|Наявність/.test(await text("#sheet-compare tr > th:first-child")) && /Joiks/.test(await text("#sheet-compare td")) && (await s.run(`document.querySelectorAll("#sheet-compare thead th, #sheet-compare tr:first-child th").length`)) === 5, await text("#sheet-compare tr"));
	await shot("compare-1280");

	/* ---------- швидкий перегляд ---------- */
	await s.run(`(localStorage.removeItem("site-cart"), 1)`);
	await go("shop/index.html");
	await s.run(`(document.querySelector('a[href*="t2"]').closest("article").querySelector("[data-quick]").click(), 1)`);
	await wait(`document.querySelector("#sheet-quick .product-buy")`);
	await shot("quick-1280");
	const imgs = await s.run(`[...document.querySelectorAll("#sheet-quick img")].every((i) => new URL(i.src).pathname.startsWith("/nazva/media/"))`);
	await click("#sheet-quick [data-add-to-cart]");
	ok("швидкий перегляд: без розміру не додає", imgs && (await cart()) === "" && !!(await text("#sheet-quick [data-options-note]")), [imgs, await cart()]);
	await click("#sheet-quick [data-options] input:not([disabled])");
	ok("обраний у вікні розмір не міняє адреси каталогу", (await s.run("location.pathname + location.search")) === "/nazva/shop/index.html");
	await click('#sheet-quick [data-step="1"]');
	await click("#sheet-quick [data-add-to-cart]");
	ok("швидкий перегляд: розмір і кількість ідуть у кошик, адреса — товару", (await cart()) === "t2/92×2" && (await s.run(`JSON.parse(localStorage["site-cart"])[0].url`)).includes("/nazva/shop/t2/"), await s.run(`localStorage["site-cart"]`));

	/* ---------- бічний кошик ---------- */
	ok("після «Додати» відкрито бічний кошик, решту вікон закрито", (await s.run(`[...document.querySelectorAll("dialog[open]")].map((d) => d.id).join()`)) === "sheet-cart");
	await shot("minicart-1280");
	ok("до безкоштовної доставки: скільки лишилося", /ще ₴200/.test((await text("#sheet-cart .freebar p")).replace(/\s/g, " ")), await text("#sheet-cart .freebar p"));
	await click('#sheet-cart [data-q="1"]');
	ok("кількість у бічному кошику: сума й безкоштовна доставка", (await cart()) === "t2/92×3" && (await text("#sheet-cart .freebar p")) === "Доставка безкоштовна" && /2 700/.test((await text("#sheet-cart .mini__total b")).replace(/\s/g, " ")), [await cart(), await text("#sheet-cart .freebar p"), await text("#sheet-cart .mini__total b")]);

	/* ---------- швидкий перегляд на сторінці товару: розмір, обраний на ній, лишається ---------- */
	await go("shop/t2/index.html");
	const picked = () => s.run(`document.querySelector("main .product-detail [data-options] input:checked")?.value || ""`);
	await click("main .product-detail [data-options] input:not([disabled])");
	await s.run(`(() => { const b = document.querySelector("main [data-quick]"); b.closest("article").querySelector("a[href]").href = location.pathname; b.click(); return 1; })()`); // товар із розмірами тут один: дивимось його ж
	await wait(`document.querySelector("#sheet-quick [data-options]")`);
	const opened = await picked();
	await s.run(`([...document.querySelectorAll("#sheet-quick [data-options] input")].at(-1).click(), 1)`);
	ok("розмір у вікні й розмір на сторінці — окремо", opened === "92" && (await picked()) === "92" && (await s.run(`document.querySelector("#sheet-quick [data-options] input:checked").value`)) === "104", [opened, await picked()]);

	/* ---------- сторінка товару ---------- */
	await s.run(`(localStorage.removeItem("site-seen:/nazva/"), 1)`); // щойно відкритий товар не має лічитися переглянутим
	await go("shop/t6/index.html");
	ok("перший відкритий товар: «Ви переглядали» ще немає", (await seen("[data-recent]")) === 0);
	await go("shop/t1/index.html");
	await shot("product-1280");
	ok("кінець акції: дата й відлік; після акції — нічого", /25\.12\.2026/.test(await text(".product-sale")) && /^2 дн \d\d:\d\d:\d\d$/.test(await text(".product-sale [data-left]")) && !files.get("shop/t4/index.html").includes('class="product-sale"'), await text(".product-sale"));
	ok("priceValidUntil — лише доки діє акція", /"priceValidUntil":"2026-12-25"/.test(files.get("shop/t1/index.html")) && !/priceValidUntil/.test(files.get("shop/t4/index.html")));
	await click('.product-buy [data-step="1"]'); await click('.product-buy [data-step="1"]');
	await click(".product-buy [data-add-to-cart]:not([data-buy-now])");
	ok("кількість: у кошик лягає обрана", (await cart()) === "t2/92×3,t1×3", await cart());
	await go("shop/t1/index.html");
	await click("[data-buy-now]");
	await wait(`${at} && location.pathname === "/nazva/cart/"`);
	ok("«Купити зараз» веде в кошик і не подвоює того, що там уже є", (await cart()) === "t2/92×3,t1×3", await cart());
	await go("shop/t1/index.html");
	const kin = await s.run(`[...document.querySelectorAll("main section")].filter((x) => x.querySelector("h2")?.textContent === "Схожі товари").flatMap((x) => [...x.querySelectorAll("article")].map((a) => a.querySelector("a").pathname.split("/").at(-2))).join()`);
	ok("схожі: та сама категорія, найближчі за ціною, наявні спершу", kin === "t6,t2,t5,t4", kin);
	await wait(`document.querySelectorAll("[data-recent] li").length`);
	ok("«Ви переглядали»: без нинішнього товару", (await s.run(`document.querySelectorAll("[data-recent] li").length`)) === 1 && (await s.run(`document.querySelector("[data-recent] h3 a").pathname`)) === "/nazva/shop/t6/");
	await s.run(`(scrollTo(0, document.documentElement.scrollHeight), 1)`);
	await wait(`!document.querySelector("[data-buybar]").hidden && !document.querySelector("[data-to-top]").hidden`);
	await shot("buybar-1280");
	ok("смуга купівлі й «Нагору» — коли кнопку вже прогорнули", true);
	await click("[data-buybar] button");
	ok("кнопка смуги додає товар", (await cart()) === "t2/92×3,t1×4", await cart());
	await s.run(`(document.querySelector("dialog[open]")?.close(), 1)`);
	await click("[data-to-top]");
	await wait(`scrollY < 5 && document.querySelector("[data-buybar]").hidden`);

	/* ---------- товар подорожчав, відколи його поклали в кошик ---------- */
	await s.run(`(() => { const c = JSON.parse(localStorage["site-cart"]), x = c.find((y) => y.slug === "t1"); Object.assign(x, { price: 100, title: "Стара назва", qty: 3 }); localStorage["site-cart"] = JSON.stringify(c); return 1; })()`);
	await click(".product-buy [data-add-to-cart]:not([data-buy-now])");
	ok("ще раз «У кошик»: ціна й назва нинішні, кількість додається", (await s.run(`JSON.parse(localStorage["site-cart"]).filter((x) => x.slug === "t1").map((x) => [x.price, x.title, x.qty].join()).join("|")`)) === "150000,Куртка тепла,4", await s.run(`localStorage["site-cart"]`));

	/* ---------- кошик змінили в іншій вкладці ---------- */
	await go("cart/index.html");
	const mine = await s.run(`localStorage["site-cart"]`), lines = () => s.run(`[...document.querySelectorAll("[data-cart-lines] .cart__line")].map((r) => r.querySelector(".cart__title").textContent + "×" + r.querySelector(".cart__count").textContent).join("|")`);
	const other = (js) => s.run(`(() => { const f = document.createElement("iframe"); document.body.append(f); const L = f.contentWindow.localStorage, c = JSON.parse(L["site-cart"]); ${js}; L["site-cart"] = JSON.stringify(c); return 1; })()`);
	await other(`c.shift(); c.push({ slug: "t6", id: "T6", title: "Черевики", price: 135000, currency: "UAH", qty: 2 })`);
	await wait(`/Черевики/.test(document.querySelector("[data-cart-lines]").textContent)`);
	ok("кошик у другій вкладці: рядки, сума й лічильник свіжі", (await lines()) === "Куртка тепла×4|Черевики×2" && /8 700/.test((await text("[data-cart-total]")).replace(/\s/g, " ")) && (await s.run(`document.querySelector("[data-cart-count]").textContent`)) === "6", [await lines(), await text("[data-cart-total]")]);
	// та сама мить: кошик уже інший, а сторінка ще про це не знає
	await s.run(`(() => { const c = JSON.parse(localStorage["site-cart"]); c.unshift({ slug: "t7", id: "T7", title: "Лампа", price: 70000, currency: "UAH", qty: 1 }); localStorage["site-cart"] = JSON.stringify(c); return 1; })()`);
	await click("[data-cart-lines] .cart__line:nth-child(1) .cart__remove");
	ok("«×» прибирає той товар, біля якого стоїть", (await cart()) === "t7×1,t6×2", await cart());
	await s.run(`(localStorage["site-cart"] = ${JSON.stringify(mine)}, 1)`);

	/* ---------- помилка в одній частині скрипту ---------- */
	files.set("broken/index.html", files.get("shop/t6/index.html").replace("const applyTheme =", 'throw new Error("навмисна"); const applyTheme ='));
	await s.run(`(localStorage.setItem("site-cart", "[]"), 1)`);
	await go("broken/index.html");
	await click(".product-buy [data-add-to-cart]:not([data-buy-now])");
	const only = s.errors.splice(0);
	ok("збій однієї частини не зупиняє кошика, а в консолі його видно", (await cart()) === "t6×1" && only.length === 1 && /навмисна/.test(only[0]), [await cart(), only]);
	await s.run(`(localStorage["site-cart"] = ${JSON.stringify(mine)}, 1)`);

	/* ---------- кошик і замовлення ---------- */
	await go("cart/index.html");
	ok("сторінка кошика: рядки, сума, безкоштовна доставка", (await s.run(`document.querySelectorAll("[data-cart-lines] .cart__line").length`)) === 2 && (await text("[data-freebar] p")) === "Доставка безкоштовна");
	ok("на сторінці кошика бічний не відкривається", await s.run(`(() => { let own = null; addEventListener("click", (e) => { own = e.defaultPrevented; e.preventDefault(); }, { once: true }); document.querySelector('.nav a[data-open="cart"]').click(); return own === false && !document.querySelector("dialog[open]"); })()`));
	await shot("cart-1280");
	await s.run(`(() => { document.querySelector("[name=delivery]").click(); const E = document.querySelector("[name=surname]").form.elements; E.name.value = "Іван"; E.surname.value = "Тестовий"; E.phone.value = "+380000000050"; E.city.value = "Черкаси"; E.branch.value = "1"; E.consent.checked = true; E.consent.form.requestSubmit(); return 1; })()`);
	await wait(`!document.querySelector("[data-cart-done]").hidden`);
	ok("замовлення: менеджер бачить безкоштовну доставку", /^Безкоштовна доставка: /m.test(sent[0]?.notes) && /^Доставка: np-branch/m.test(sent[0].notes) && sent[0].items.length === 2, sent[0]);

	/* ---------- телефон ---------- */
	const wide = [];
	for (const w of [360, 390, 768]) {
		await size(w);
		for (const f of ["index.html", "shop/index.html", "shop/t1/index.html", "cart/index.html", "contact/index.html"]) { await go(f); const over = await s.run("document.documentElement.scrollWidth - innerWidth"); if (over > 0) wide.push(`${f} ${w}: +${over}`); }
	}
	ok("нічого не вилазить за екран, карта теж", !wide.length && await s.run(`document.querySelector(".map-frame").getBoundingClientRect().height > 300`), wide);
	await size(390, 780);
	await go("shop/index.html");
	await shot("shop-390");
	ok("телефон: нижнє меню є, у шапці лишається тільки порівняння", (await seen(".dock__item")) === 5 && (await seen(".nav__tool")) === 1 && (await seen(".nav a.nav__cart")) === 0 && (await s.run(`document.querySelector('.dock [aria-current]').textContent.trim()`)) === "Каталог", [await seen(".dock__item"), await seen(".nav__tool")]);
	await click('.dock [data-open="wish"]');
	await wait(`document.querySelectorAll("#sheet-wish .goods-row").length === 2`);
	await shot("wish-390");
	await go("shop/t1/index.html");
	await shot("product-390");
	await s.run(`(scrollTo(0, 1500), 1)`);
	await wait(`!document.querySelector("[data-buybar]").hidden`);
	await shot("buybar-390");
	const [bar, dock] = await s.run(`[".buybar", ".dock"].map((x) => { const r = document.querySelector(x).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; })`);
	ok("смуга купівлі стоїть над нижнім меню", bar[1] === dock[0] && dock[1] === 780, [bar, dock]);
	await size(1280);
	ok("на сторінках сайту немає помилок", !s.errors.length, s.errors);

	/* ---------- усе вимкнено ---------- */
	const keys = await admin.run(`READY.FEATURES.flatMap(([, list]) => list.map(([k]) => k))`);
	off.site.features = Object.fromEntries(keys.map((k) => [k, false]));
	const plain = await newTab(br, adminFiles(work, off, JSON.parse(work("components.json")), `globalThis.READY = { D, buildSite };`));
	await plain.open("index.html");
	const bare = await build(plain), left = [...bare].filter(([f]) => f.endsWith(".html")).map(([f, t]) => [f, t.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "")]).flatMap(([f, t]) => ["data-open=", "data-wish", "data-compare", "data-quick", "data-hover=", "data-qty", "data-buy-now", "data-buybar", "data-recent", "data-share", "data-to-top", 'class="dock"', 'class="flag', "data-filter-min", 'name="show"', "Схожі товари"].filter((x) => t.includes(x)).map((x) => `${f}: ${x}`));
	ok("вимкнені функції не лишають на сайті нічого", !left.length && !bare.has("shop/page/goods.json"), left.slice(0, 12));
	await plain.close();

	/* ---------- адмінка ---------- */
	await admin.run(`(location.hash = "#/settings/features", 1)`);
	const switches = await admin.run(`document.querySelectorAll("main .check-row").length || document.querySelectorAll(".check-row").length`, `document.getElementById("f-new-days")`);
	ok("«Функції магазину»: вимикач на кожну", switches === keys.length, [switches, keys.length]);
	await admin.run(`(document.querySelectorAll(".check-row input, .check-row button, .check-row [role=switch]")[0].click(), 1)`);
	ok("вимикач пише site.features", (await admin.run("READY.D.site.features.search")) === false, await admin.run("READY.D.site.features"));
	await admin.run(`(location.hash = "#/content/products/T4", 1)`);
	const form = await admin.run(`[document.getElementById("f-sale_until").type, document.getElementById("f-sale_until").value, !!document.getElementById("f-badge")].join()`, `document.getElementById("f-badge")`);
	ok("форма товару: кінець акції — дата, позначка — рядок", form === "date,2026-12-01,true", form);
	ok("минула акція — підказка власнику", (await admin.run(`JSON.stringify(READY.validateItem("products", READY.D.products.find((p) => p.id === "T4"), true))`)).includes("Акція вже скінчилася"));
	ok("адмінка: помилок немає", !admin.errors.length, admin.errors);
} finally {
	await br.close();
}
const bad = out.filter((x) => !x).length;
console.log(bad ? `Не пройшло: ${bad}` : `Усе добре: ${out.length}`);
process.exit(bad ? 1 : 0);
