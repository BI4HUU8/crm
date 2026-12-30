/*
 * Довгий каталог: сторінки page/2/, page/3/…, пошук, фільтри й сортування по всіх товарах (cards.json), збій звʼязку, короткий каталог без змін;
 * підпис кнопки паузи в «Стіні логотипів» мовою сайту.
 *
 *   node tests/catalog.mjs
 *
 * Сайт збирає справжня адмінка з робочої теки: у мережу нічого не йде.
 */
import { work, chrome, newTab, adminFiles } from "./chrome.mjs";

const out = [];
const ok = (name, x, more = "") => { out.push(!!x); console.log(`${x ? "✓" : "✗"} ${name}${x ? "" : `\n    ${JSON.stringify(more)?.slice(0, 1500)}`}`); };
const eq = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), { got, want });
const SIZE = 48, MANY = 1000;
const base = JSON.parse(work("base.json")), kind = JSON.parse(work("kinds.json")).find((k) => k.id === "clothes");
const photo = base.media.filter((m) => m.sizes?.sm).map((m) => m.src);
for (const c of base.collections) for (const f of kind.fields[c.slug] || []) if (!c.fields.some((x) => x.slug === f.slug)) { const { after, ...x } = f; c.fields.push(x); }
Object.assign(base.site, { title: "Велика крамниця", url: "https://owner.github.io/nazva", orderApiUrl: "https://api.test/api/public/order", paths: {}, oldPaths: [] });
delete base.site.seo.alternates;
const day = "2026-01-02T03:04:05.000Z", row = (x) => ({ status: "published", updated: day, published: day, ...x });
base.categories = [row({ id: "C1", slug: "odiah", title: "Одяг", description: "Опис", image: photo[1] }), row({ id: "C2", slug: "vzuttia", title: "Взуття", image: "" })];
// останній товар — єдиний без розмірів, зі знижкою й червоний: кнопки «в кошик», старої ціни й кольору на першій сторінці немає
base.products = Array.from({ length: MANY }, (_, i) => row({ id: "T" + i, slug: "t" + i, title: `Куртка ${i}`, price: 1000 + ((i * 7) % MANY), currency: "UAH", inStock: true, description: "", category: i < 990 ? "C1" : "C2", gallery: [], image: i % 2 ? photo[0] : "",
	...(i === MANY - 1 ? { compareAt: 9000, color: "Червоний", crmId: "last" } : { color: "Синій", variants: [{ id: "a", name: "M", crmId: "", inStock: true }] }) }));
base.menus = []; // меню веде на сторінки, яких тут немає
const logos = { _type: "marketing_logos", _key: "l", values: { headline: "Партнери", logos: [{ name: "Один" }, { name: "Два" }] } };
base.pages = base.pages.filter((p) => ["home", "footer", "product-template"].includes(p.slug));
Object.assign(base.pages.find((p) => p.slug === "home"), { status: "published", blocks: [logos] });

const br = await chrome();
try {
	const admin = await newTab(br, adminFiles(work, base, JSON.parse(work("components.json")), `globalThis.READY = { D, buildSite, defaultTexts, deployKeep, GH };`));
	await admin.open("index.html");
	/** Сайт на 1000 товарів — понад 100 МБ, а стільки одним повідомленням Chrome не віддає: забираємо частинами. */
	const build = async (o = "") => {
		const n = await admin.run(`(READY.files = READY.buildSite(${o}).filter(([, t]) => typeof t === "string")).length + 1`), all = [];
		for (let i = 0; i < n; i += 300) all.push(...await admin.run(`READY.files.slice(${i}, ${i + 300})`));
		return new Map(all);
	};
	const files = await build(), body = (f) => (files.get(f) || "").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ""), cards = (f) => (body(f).match(/data-fv=/g) || []).length;

	/* ---------- файли ---------- */
	const last = Math.ceil(MANY / SIZE), pages = [...files.keys()].filter((f) => /^shop\/page\/\d+\/index\.html$/.test(f));
	eq("1000 товарів — 21 сторінка по 48", [pages.length + 1, cards("shop/index.html"), cards("shop/page/2/index.html"), cards(`shop/page/${last}/index.html`)], [last, SIZE, SIZE, MANY - SIZE * (last - 1)]);
	const heavy = Math.max(...["shop/index.html", ...pages].map((f) => files.get(f).length));
	ok("жодна сторінка каталогу не важча за 200 КБ", heavy < 200e3, heavy);
	const all = ["shop/index.html", ...Array.from({ length: last - 1 }, (_, i) => `shop/page/${i + 2}/index.html`)].flatMap((f) => [...body(f).matchAll(/class="title"[^>]*>\s*<a[^>]*href="([^"]*)"/g)].map((m) => m[1].split("/").filter(Boolean).at(-1)));
	eq("кожен товар — рівно на одній сторінці, у тому самому порядку", all, base.products.map((p) => p.slug));
	ok("категорія ділиться так само, а коротка — ні", files.has("shop/category/odiah/page/2/index.html") && files.has("shop/category/odiah/page/cards.json") && ![...files.keys()].some((f) => f.startsWith("shop/category/vzuttia/page")) && !/data-shop-pages/.test(body("shop/category/vzuttia/index.html")));
	const second = files.get("shop/page/2/index.html"), head = (re) => re.exec(second)?.[1];
	eq("друга сторінка: свій заголовок, canonical і крихти", [head(/<title>(.*?)<\/title>/), head(/rel="canonical" href="(.*?)"/), head(/<h1[^>]*>(.*?)<\/h1>/), /aria-current="page">Сторінка 2</.test(second), /noindex/.test(second)], ["Каталог — Велика крамниця — Сторінка 2", "https://owner.github.io/nazva/shop/page/2/", "Каталог", true, false]);
	ok("у sitemap.xml — лише сам каталог, без його сторінок", files.get("sitemap.xml").includes("/shop/</loc>") && !files.get("sitemap.xml").includes("/page/"));
	const links = new Set([...body("shop/page/2/index.html").matchAll(/\shref="((?:\.\.\/)[^"#?]*)"/g)].map((m) => new URL(m[1], "https://x.test/shop/page/2/").pathname.slice(1)).filter((p) => !p.startsWith("media/")));
	eq("посилання другої сторінки ведуть на наявні файли", [...links].filter((p) => !files.has(p) && !files.has(p + "index.html")), []);
	ok("сайт для відкривання з диска — без сторінок: cards.json там не прочитати", ![...(await build("{ fileLinks: true }")).keys()].some((f) => f.includes("/page/")));
	eq("публікація впізнає свої старі сторінки й картки", await admin.run(`(async () => {
		const G = READY.GH, F = ${JSON.stringify({ "shop/page/9/index.html": second, "shop/page/cards.json": files.get("shop/page/cards.json"), "shop/page/cards-2.json": files.get("shop/page/cards.json"), "my/page/cards.json": "[]" }).replace(/</g, "\\u003c")}, was = G.read;
		G.read = async (b, p) => { const k = Object.keys(F).find((x) => p.endsWith(x)); return k ? { text: async () => F[k] } : null; };
		try { return await Promise.all(Object.keys(F).map(READY.deployKeep)); } finally { G.read = was; }
	})()`), [false, false, false, true]);

	/* ---------- покупець ---------- */
	const asked = [];
	let down = false;
	const s = await newTab(br, (f) => { f = f.replace(/^nazva\//, ""); if (f.endsWith("cards.json")) { asked.push(f); if (down) return null; } return files.get(f) ?? files.get(f.replace(/\/?$/, "/index.html")) ?? null; });
	const go = async (f, q = "") => { f += "index.html"; await s.open("nazva/" + f + q); await s.run("(globalThis.READY = 1)", `document.readyState === "complete" && location.pathname === "/nazva/${f}"`); };
	const look = `(() => { const on = [...document.querySelectorAll("[data-fv]")].filter((x) => !x.hidden), nav = document.querySelector("[data-shop-pages]"); return { n: on.length, first: on[0]?.querySelector(".title").textContent.trim(), pages: !!nav && !nav.hidden, found: document.querySelector("[data-filter-found]").textContent }; })()`;
	const type = (t) => s.run(`(() => { const i = document.querySelector("[data-filter-search]"); i.value = ${JSON.stringify(t)}; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); return 1; })()`);
	const until = (x) => s.run("1", x), settled = `!/Завантажуємо/.test(document.querySelector("[data-filter-found]").textContent)`;
	await go("shop/");
	eq("перша сторінка: 48 товарів і номери сторінок, зайвого не завантажено", [await s.run(look), asked.length], [{ n: SIZE, first: "Куртка 0", pages: true, found: "" }, 0]);
	eq("номери сторінок", await s.run(`[...document.querySelectorAll("[data-shop-pages] > *")].map((x) => x.textContent).join(" ")`), `1 2 … ${last} Далі`);
	await type("куртка 999"); await until(settled);
	eq("пошук бачить товар останньої сторінки", await s.run(look), { n: 1, first: "Куртка 999", pages: false, found: "Знайдено: 1" });
	eq("його посилання й фото — правильні адреси", await s.run(`(() => { const c = [...document.querySelectorAll("[data-fv]")].find((x) => !x.hidden); return [new URL(c.querySelector(".title a").href).pathname, new URL(c.querySelector("img").src).pathname.startsWith("/nazva/media/")]; })()`), ["/nazva/shop/t999/", true]);
	await s.run(`([...document.querySelectorAll("[data-fv]")].find((x) => !x.hidden).querySelector("[data-add-to-cart]").click(), 1)`);
	eq("і він кладеться в кошик, хоч на першій сторінці такої кнопки немає", await s.run(`JSON.parse(localStorage["site-cart"] || "[]").map((x) => [x.slug, x.crmId, x.price, new URL(x.img || location.href).pathname.startsWith("/nazva/media/")])`), [["t999", "last", 1000 + (999 * 7) % MANY * 1, true]].map(([a, b, c, d]) => [a, b, c * 100, d]));
	ok("стара ціна довантаженої картки має свій вигляд", /line-through/.test(await s.run(`(() => { const c = [...document.querySelectorAll("[data-fv]")].find((x) => !x.hidden); return [...c.querySelectorAll(".price *")].map((x) => getComputedStyle(x).textDecorationLine).join(); })()`)));
	await s.run(`(document.querySelector("[data-filter-reset]").click(), 1)`);
	eq("скинули пошук — знову своя сторінка", await s.run(look), { n: SIZE, first: "Куртка 0", pages: true, found: "" });
	eq("усі картки завантажено один раз", asked, ["shop/page/cards.json"]);

	await go("shop/page/3/");
	eq("третя сторінка", [await s.run(look), await s.run(`[...document.querySelectorAll("[data-shop-pages] > *")].map((x) => x.textContent).join(" ")`)], [{ n: SIZE, first: "Куртка 96", pages: true, found: "" }, `Назад 1 2 3 4 … ${last} Далі`]);
	await s.run(`(() => { const i = document.querySelector("[data-filter-sort]"); i.value = "cheap"; i.dispatchEvent(new Event("change", { bubbles: true })); return 1; })()`);
	await until(`document.querySelectorAll("[data-fv]").length === ${MANY}`);
	eq("сортування — по всьому каталогу, а не по сторінці", (await s.run(look)).first, "Куртка 0");
	await go("shop/", "?color=" + encodeURIComponent("Червоний")); await until(settled);
	eq("надіслане посилання з фільтром відкривається одразу", await s.run(look), { n: 1, first: "Куртка 999", pages: false, found: "Знайдено: 1" });

	down = true;
	await go("shop/"); await type("куртка 999"); await until(settled);
	const fail = await s.run(look);
	ok("збій звʼязку: сказано про нього, сторінка лишилася", /Не вдалося завантажити/.test(fail.found) && fail.n === SIZE && fail.pages, fail);
	down = false;
	await type("куртка 998"); await until(settled);
	eq("звʼязок повернувся — пошук працює без перезавантаження", (await s.run(look)).first, "Куртка 998");
	await go("shop/");
	const wide = [];
	for (const width of [360, 768, 1280]) { await s.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: width < 700 }); wide.push(await s.run("document.documentElement.scrollWidth - innerWidth")); }
	ok("номери сторінок не вилазять за екран", wide.every((w) => w <= 0), wide);
	ok("на сторінках сайту немає помилок", !s.errors.length, s.errors);

	/* ---------- своя сторінка каталогу, короткий каталог, кнопка паузи ---------- */
	const label = (m) => /marquee-toggle"[^>]*aria-label="([^"]*)"/.exec(m.get("index.html"))?.[1];
	eq("кнопка паузи логотипів — мовою сайту", label(files), "Зупинити рух логотипів");
	await admin.run(`(() => { const D = READY.D; D.site.lang = "pl"; D.site.texts = {}; D.pages.push({ id: "S", slug: "shop", title: "Мій каталог", status: "published", updated: "${day}", published: "${day}", blocks: [
		{ _type: "shop_products", _key: "a", values: { headline: "Одяг", category_slug: "odiah" } }, { _type: "shop_products", _key: "b", values: { headline: "Усе" } }] }); return 1; })()`);
	const mine = await build();
	eq("польською — польський підпис", label(mine), "Zatrzymaj ruch logotypów");
	eq("два каталоги на своїй сторінці діляться окремо", ["shop/page/2/index.html", "shop/page/2-2/index.html", "shop/page/cards.json", "shop/page/cards-2.json"].map((f) => mine.has(f)), [true, true, true, true]);
	ok("своя сторінка: назва й заголовок блока на другій сторінці", /<h1[^>]*>Мій каталог<\/h1>/.test(mine.get("shop/page/2-2/index.html")) && />Усе</.test(mine.get("shop/page/2-2/index.html")));
	await admin.run(`(() => { READY.D.products.length = ${SIZE}; return 1; })()`);
	const few = await build();
	ok("48 товарів — одна сторінка, як і раніше", ![...few.keys()].some((f) => f.includes("/page/") && !f.endsWith("/page/goods.json")) && !/data-cards=|data-shop-pages=?"?/.test(few.get("shop/index.html").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "")));
	ok("адмінка: помилок немає", !admin.errors.length, admin.errors);
} finally {
	await br.close();
}
const bad = out.filter((x) => !x).length;
console.log(bad ? `Не пройшло: ${bad}` : `Усе добре: ${out.length}`);
process.exit(bad ? 1 : 0);
