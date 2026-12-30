/*
 * Товар без ціни: адмінка дає його опублікувати, на сайті — «Ціну уточнюйте» й посилання в контакти замість кошика, у фіді й розмітці ціни немає.
 *
 *   node tests/noprice.mjs
 *
 * Сайт збирає справжня адмінка з робочої теки, товари — свої. Потрібен Google Chrome, у мережу нічого не йде.
 */
import { work, chrome, newTab, adminFiles } from "./chrome.mjs";

const out = [], ok = (name, x, more = "") => { out.push(!!x); console.log(`${x ? "✓" : "✗"} ${name}${x ? "" : `\n    ${JSON.stringify(more)?.slice(0, 1500)}`}`); };
const base = JSON.parse(work("base.json")), kind = JSON.parse(work("kinds.json")).find((k) => k.id === "clothes"), day = "2026-01-02T03:04:05.000Z";
for (const c of base.collections) for (const f of kind.fields[c.slug] || []) if (!c.fields.some((x) => x.slug === f.slug)) { const { after, ...x } = f; c.fields.push(x); }
const row = (slug, title, price, more) => ({ id: "N-" + slug, slug, title, price, status: "published", updated: day, published: day, currency: "UAH", inStock: true, description: "", category: null, gallery: [], ...more }), size = (name, price = null, crmId = "n-" + name) => ({ id: name.toLowerCase(), name, price, crmId, inStock: true });
base.products = [
	row("bez", "Гольф", null, { compareAt: 900 }), row("nul", "Светр", 0), row("rozmiry", "Сукня", null, { variants: [size("S"), size("M")] }),
	row("chastyna", "Куртка", null, { variants: [size("S", 700, "k-S"), size("M", null, "k-M")] }), row("deshevyi", "Шапка", 100), row("dorohyi", "Пальто", 5000),
];
Object.assign(base.pages.find((p) => p.slug === "contact"), { status: "published", deleted: null });
const br = await chrome();
try {
	const admin = await newTab(br, adminFiles(work, base, JSON.parse(work("components.json")), "globalThis.READY = { D, S, buildSite, validateSite };"));
	await admin.open("index.html");
	const bad = await admin.run(`READY.validateSite().filter((x) => /products/.test(x.href || "") && x.level === "error").map((x) => x.msg)`);
	ok("адмінка: товар без ціни публікувати можна", !bad.length, bad);
	const files = new Map(await admin.run(`READY.buildSite().filter(([, t]) => typeof t === "string")`)), at = (s) => files.get(`shop/${s}/index.html`) || "";
	for (const s of ["bez", "nul", "rozmiry"]) {
		const h = at(s), body = h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "");
		ok(`«${s}»: напис і посилання в контакти, кошика, кількості й старої ціни немає`, body.includes("Ціну уточнюйте") && /<a class="btn btn--lg" href="[^"]*contact\/?"[^>]*>Уточнити ціну</.test(body) && !/<[^>]+ data-(add-to-cart|buy-now|qty|buybar)[ =>]/.test(body) && !body.includes("card__was"), body.match(/<div class="price product-price[\s\S]{0,900}/)?.[0]);
		ok(`«${s}»: у розмітці й описі ціни немає`, !h.includes('"offers"') && !h.includes("product:price:amount") && !/<meta name="description" content="[^"]*(Ціна|\{)/.test(h), h.match(/<meta name="description"[^>]*>/)?.[0]);
	}
	const part = at("chastyna"), input = (v) => part.match(new RegExp(`<input[^>]*value="${v}"[^>]*>`))?.[0] || "";
	ok("ціна лише в частини розмірів: решту не обрати", input("S").includes('data-price-minor="70000"') && !input("S").includes(" disabled") && input("M").includes(" disabled") && part.includes("data-add-to-cart"), part.match(/<fieldset[\s\S]*?<\/fieldset>/)?.[0]);
	const feed = [...files].find(([f]) => f.endsWith("feed.xml"))?.[1] || "";
	ok("фід: лише товари й розміри з ціною", (feed.match(/<item>/g) || []).length === 3, feed.slice(0, 600));

	const s = await newTab(br, (f) => files.get(f) ?? files.get(f.replace(/\/?$/, "/index.html")) ?? null);
	const list = async (q) => { await s.open("shop/index.html" + q); await s.run("(globalThis.READY = 1)", `document.readyState === "complete" && location.pathname === "/shop/index.html"`); return s.run(`[...document.querySelectorAll("[data-fv]")].filter((x) => !x.hidden).map((x) => x.querySelector(".title").textContent.trim())`); };
	const cheap = await list("?sort=cheap"), dear = await list("?sort=dear"), upTo = await list("?max=800");
	ok("каталог: товари без ціни — у кінці за будь-якого сортування", cheap.slice(0, 3).join() === "Шапка,Куртка,Пальто" && dear.slice(0, 3).join() === "Пальто,Куртка,Шапка" && cheap.length === 6, [cheap, dear]);
	ok("каталог: фільтр за ціною їх не показує", upTo.length === 2 && upTo.includes("Шапка") && upTo.includes("Куртка"), upTo);
	const flat = files.get("shop/page/goods.json") || "";
	ok("бажане й порівняння: без ціни — позначка для скрипта", (flat.match(/"n":1/g) || []).length === 3, flat.slice(0, 500));

	/* без сторінки контактів — соцмережа; немає нічого — без кнопки */
	const again = (patch) => admin.run(`(() => { ${patch}; return READY.buildSite().find(([f]) => f === "shop/bez/index.html")[1]; })()`);
	const insta = await again(`for (const p of READY.D.pages) if (p.slug === "contact" || p.seo?.kind === "contact") p.status = "draft"; READY.D.site.social = { instagram: "https://www.instagram.com/x/" }`);
	ok("без сторінки контактів — посилання в Instagram", /href="https:\/\/www\.instagram\.com\/x\/" target="_blank" rel="noopener"[^>]*>Уточнити ціну/.test(insta));
	const none = await again(`READY.D.site.social = {}; (READY.D.site.business ??= {}).phone = ""`);
	ok("питати ніде — кнопки немає, напис є", none.includes("Ціну уточнюйте") && !none.includes(">Уточнити ціну<"));
} finally { await br.close(); }
const failed = out.filter((x) => !x).length;
console.log(failed ? `\nНе пройшло: ${failed} з ${out.length}` : `\nУсе гаразд: ${out.length}`);
process.exitCode = failed ? 1 : 0;
