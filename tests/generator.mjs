/*
 * Чи збирає генератор той самий сайт, що й раніше: файл у файл.
 *
 *   node tests/generator.mjs            — робоча тека проти останнього коміту (HEAD)
 *   node tests/generator.mjs a8d74f4    — проти коміту a8d74f4 (останній, де генератор ще був усередині admin/index.html)
 *   node tests/generator.mjs --save DIR — лише зібрати нинішній магазин у теку DIR
 *
 * Дані й тема — з робочої теки (admin/base.json, admin/components.json), різниться лише код. Набори даних:
 * нинішній магазин, порожній сайт і «все одразу» (усі типи блоків, лічильники, верхня смуга, редіректи, мови…).
 * Кожен збирається двічі: зі звичайними посиланнями і з index.html у кінці. Після зміни, яка НЕ мала вплинути на сайт,
 * різниці бути не повинно; після зміни шаблону тут видно, що саме змінилося.
 *
 * Потрібен Google Chrome (CHROME=шлях, якщо не google-chrome): генератор працює з DOM браузера. Сервера немає —
 * файли підставляє протокол налагодження, у мережу сторінка не виходить. Годинник і Math.random зафіксовано.
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ORIGIN = "https://admin.test";
const NOW = "2026-12-23T12:00:00.000Z";
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json" };

/* ---------- код: із робочої теки або з коміту ---------- */
const work = (f) => (existsSync(join(ROOT, "admin", f)) ? readFileSync(join(ROOT, "admin", f), "utf8") : null);
const commit = (ref) => (f) => {
	try { return execFileSync("git", ["show", `${ref}:admin/${f}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; }
};

/* ---------- Chrome ---------- */
async function chrome() {
	const dir = mkdtempSync(join(tmpdir(), "generator-"));
	const p = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
	const url = await new Promise((ok, no) => {
		let s = "";
		p.stderr.on("data", (b) => { const m = /ws:\/\/\S+/.exec((s += b)); if (m) ok(m[0]); });
		p.on("error", no);
		p.on("exit", () => no(new Error("Chrome не запустився:\n" + s)));
	});
	const ws = new WebSocket(url);
	await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
	let id = 0;
	const wait = new Map(), on = new Map();
	ws.onmessage = ({ data }) => {
		const m = JSON.parse(data);
		if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); }
		else on.get(m.sessionId)?.(m);
	};
	const send = (method, params = {}, sessionId) => new Promise((ok, no) => { wait.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
	process.on("exit", () => p.kill()); // тест обірвано — Chrome не лишається
	const close = async () => {
		const gone = new Promise((ok) => p.once("exit", ok));
		await send("Browser.close").catch(() => {});
		await gone;
		rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
	};
	return { send, on, close };
}

/** Відкрити сторінку, файли якої дає files(шлях), і виконати expr. Помилки сторінки — у errors. */
async function inPage(br, files, path, expr) {
	const { browserContextId } = await br.send("Target.createBrowserContext"); // чистий localStorage
	const { targetId } = await br.send("Target.createTarget", { url: "about:blank", browserContextId });
	const { sessionId } = await br.send("Target.attachToTarget", { targetId, flatten: true });
	const send = (m, p) => br.send(m, p, sessionId);
	const errors = [];
	br.on.set(sessionId, ({ method, params }) => {
		if (method === "Runtime.exceptionThrown") errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
		if (method !== "Fetch.requestPaused") return;
		const u = new URL(params.request.url), f = decodeURIComponent(u.pathname.slice(1));
		const body = u.origin === ORIGIN ? files(f) : null;
		send("Fetch.fulfillRequest", { requestId: params.requestId, responseCode: body == null ? 404 : 200, responseHeaders: [{ name: "content-type", value: (MIME[extname(f)] || "text/plain") + "; charset=utf-8" }], body: Buffer.from(body ?? "").toString("base64") }).catch(() => {});
	});
	await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
	await send("Runtime.enable");
	await send("Page.enable");
	await send("Page.addScriptToEvaluateOnNewDocument", { source: `{ const R = Date, now = R.parse("${NOW}"); Date = class extends R { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } }; Math.random = () => 0.5; }` });
	await send("Page.navigate", { url: `${ORIGIN}/${path}` });
	const until = Date.now() + 20000;
	let r;
	do {
		await new Promise((ok) => setTimeout(ok, 100));
		r = await send("Runtime.evaluate", { expression: `(async () => typeof READY === "undefined" ? null : JSON.stringify(await (${expr})))()`, awaitPromise: true, returnByValue: true }).catch((e) => ({ exceptionDetails: { text: e.message } }));
	} while (!r.result?.value && !r.exceptionDetails && Date.now() < until);
	await br.send("Target.disposeBrowserContext", { browserContextId });
	br.on.delete(sessionId);
	if (r.exceptionDetails || !r.result?.value) throw new Error("Сайт не зібрано: " + (r.exceptionDetails?.exception?.description || r.exceptionDetails?.text || "сторінка не відповіла") + "\n" + errors.join("\n"));
	return { value: JSON.parse(r.result.value), errors };
}

/* ---------- два способи зібрати сайт ---------- */
/** Справжньою адмінкою: index.html як є, лише в кінці модуля buildSite стає видно зовні. */
const viaAdmin = (code) => ({
	path: "index.html",
	files: (data, theme) => (f) => f === "base.json" ? JSON.stringify(data) : f === "components.json" ? JSON.stringify(theme)
		: f === "index.html" ? code(f).replace(/<\/script>\s*<\/body>/, () => `globalThis.READY = (o) => buildSite(o);\n</script>\n</body>`) : f.endsWith(".js") ? code(f) : null,
	expr: "[{ fileLinks: false }, { fileLinks: true }].map((o) => READY(o))",
});
/** Самим модулем, без адмінки. */
const viaModule = (code) => ({
	path: "run.html",
	files: (data, theme) => (f) => f === "base.json" ? JSON.stringify(data) : f === "components.json" ? JSON.stringify(theme) : f.endsWith(".js") ? code(f)
		: f === "run.html" ? `<!doctype html><script type="module">
import { generateSite } from "./generator.js";
const [data, theme] = await Promise.all(["base.json", "components.json"].map(async (f) => (await fetch(f)).json()));
const freeze = (o) => { if (o && typeof o === "object") { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
freeze(data); freeze(theme); // генератор дані лише читає: спроба записати — помилка
globalThis.READY = (o) => generateSite(data, theme, o);
</script>` : null,
	expr: "[{ fileLinks: false }, { fileLinks: true }].map((o) => READY(o))",
});

/* ---------- набори даних ---------- */
/** Усе, чого немає в нинішньому магазині: решта блоків, лічильники, верхня смуга, редіректи, мови, іконки, тема. */
function everything(base) {
	const d = structuredClone(base);
	const img = d.media.find((m) => m.sizes)?.src || d.media[0]?.src || "";
	const p = d.products.find((x) => !x.deleted && x.status === "published");
	const T = { headline: "Заголовок «Все» & <одразу>", subheadline: "Другий рядок\nз переносом", eyebrow: "Надзаголовок", anchor_id: " yakir " };
	const cta = { primary_cta_label: "Каталог", primary_cta_url: "/shop", secondary_cta_label: "Доставка", secondary_cta_url: "/dostavka-i-oplata?x=1#a" };
	const it = (n) => ({ title: "Пункт " + n, description: "Опис\nпункту " + n, icon: ["zap", "shield", "chat", ""][n % 4] });
	const blocks = [
		["marketing_banner", { text: "Знижка", link_label: "Далі", link_url: "/shop", tone: "night" }], ["marketing_banner", { text: "Без посилання", tone: "brand" }],
		["marketing_hero", { ...T, ...cta, image: img, image_caption: "Підпис", eyebrow_url: "https://example.com", centered: true }], ["marketing_hero", { headline: "Лише заголовок" }],
		["marketing_logos", { headline: "Нам довіряють", logos: [{ name: "Один" }, { name: "Два", logo: img }] }], ["marketing_logos", { headline: "Порожньо", logos: [] }],
		["marketing_features", { ...T, features: [it(0), it(1), it(2), it(3)] }],
		["marketing_split", { ...T, body: "Абзац один.\n\nАбзац два.", points: "Перше\nДруге", cta_label: "Далі", cta_url: "/", image: img, image_caption: "Підпис", image_first: true }], ["marketing_split", { headline: "Без фото" }],
		["marketing_stats", { ...T, stats: [{ value: "10+", label: "років" }, { value: "5", label: "міст" }] }],
		["marketing_steps", { ...T, steps: [it(1), it(2), it(3)] }],
		["marketing_bento", { ...T, items: [{ ...it(1), size: "wide", image: img }, { ...it(2), size: "tall" }, it(3)] }],
		["marketing_cards", { ...T, cards: [{ ...it(1), image: img, label: "Мітка", link_label: "Читати", link_url: "/shop" }, it(2)] }],
		["marketing_testimonials", { headline: "Відгуки", testimonials: [{ quote: "Добре.\n\nДуже.", author: "Іван Коваль", role: "Водій", company: "СТО", avatar: img }, { quote: "Так", author: "Оля" }] }], ["marketing_testimonials", { testimonials: [{ quote: "Один", author: "Я" }] }],
		["marketing_quote", { quote: "Цитата", author: "Автор", role: "Роль" }], ["marketing_quote", { quote: "Без автора" }],
		["marketing_comparison", { ...T, left_label: "Ми", right_label: "Вони", rows: [{ label: "Є", left: "так", right: "ні" }, { label: "Ціна", left: "100", right: "—" }] }],
		["marketing_pricing", { ...T, plans: [{ name: "А", price: "100", period: "/міс", description: "Опис", features: "Раз\nДва", cta_label: "Взяти", cta_url: "/cart", highlighted: true, badge: "Хіт" }, { name: "Б" }] }],
		["marketing_timeline", { ...T, items: [{ ...it(1), date: "2024" }, { ...it(2), date: "2025" }] }],
		["marketing_team", { ...T, members: [{ name: "Іван Коваль", role: "Майстер", bio: "Про себе", photo: img }, { name: "Оля Мала", role: "Менеджер", bio: "Теж" }] }],
		["marketing_gallery", { ...T, columns: 4, images: [{ image: img, caption: "Фото" }, { image: img }] }],
		["marketing_video", { ...T, video_url: "https://youtu.be/dQw4w9WgXcQ", title: "Відео", caption: "Підпис" }], ["marketing_video", { video_url: "https://vimeo.com/12345" }], ["marketing_video", { video_url: "media/a.mp4" }], ["marketing_video", {}],
		["marketing_faq", { ...T, items: [{ question: "Як?", answer: "Так.\n\nОсь так." }] }],
		["marketing_text", { headline: "Текст", body: "## Підзаголовок\n\n- раз\n- два\n\n1. перше\n2. друге\n\n> цитата\n\n**Жирний** і *курсив*, [посилання](/shop) та [погане](javascript:alert)" }],
		["shop_categories", T], ["shop_products", { ...T, category_slug: d.categories.find((c) => !c.deleted)?.slug, limit: 2 }], ["shop_products", { category_slug: "nema" }],
		["shop_benefits", { ...T, items: [it(1), it(2)] }], ["shop_promo", { ...T, body: "Текст", button_label: "Купити", button_url: "/shop", image: img }], ["shop_promo", { headline: "Без фото" }],
		["shop_featured", { headline: "Хіт", product_slug: p?.slug, button_label: "Взяти" }], ["shop_featured", { product_slug: p?.title }],
		["marketing_contact", { ...T, options: [{ ...it(1), link_label: "Пишіть", link_url: "mailto:a@example.com" }, it(2)] }],
		["marketing_map", { ...T, address: "Черкаси, вул. Смілянська, 1", details: "Пн-Пт\nСб", zoom: 12 }], ["marketing_map", { embed_code: '<iframe src="https://example.com/m?a=1&amp;b=2"></iframe>' }], ["marketing_map", {}],
		["marketing_cta", { ...T, ...cta, body: "Текст", image: img }], ["marketing_code", { html: "<b>HTML</b>", css: "b{color:red}", js: "console.log(1)" }], ["marketing_code", {}], ["nema_takogo", { a: 1 }],
	].map(([_type, values], i) => ({ _type, _key: "k" + i, values }));
	const page = (slug, title, extra = {}) => ({ id: "T-" + slug, slug, title, status: "published", updated: "2026-01-02T03:04:05.000Z", published: "2026-01-01T00:00:00.000Z", ...extra });
	d.pages.push(page("vse-odrazu", "Все одразу", { blocks, oldSlugs: ["stare", "stare-2"], seo: { title: "Свій заголовок", description: "Свій опис", canonical: "https://example.com/c", image: img } }),
		page("pryhovana", "Прихована", { blocks: blocks.slice(0, 2), seo: { noindex: true } }), page("porozhnia", "Порожня"), page("cherneta", "Чернетка", { status: "draft" }), page("smittia", "Смітник", { deleted: "2026-01-01" }));
	d.products.push({ ...p, id: "T-1", slug: "tovar-%-1", title: "Товар «\"1\"» <b>", price: 99.5, compareAt: 150, currency: "USD", inStock: false, crmId: "", oem: "OEM-1, OEM-2; OEM-3", noPostomat: true, faq: [{ q: "Є?", a: "Є\nтак" }], gallery: [], image: "", oldSlugs: ["davnii"], seo: {} },
		{ ...p, id: "T-2", slug: "bez-kategorii", title: "Без категорії", category: "nema", brand: "", condition: "Відновлене", imageAlt: "Своє alt", description: "", compat: "", warranty: "" }, { ...p, id: "T-3", slug: "vymknenyi", active: false }, { ...p, id: "T-4", slug: "prykhovanyi", seo: { noindex: true, title: "SEO", description: "Опис", image: img } });
	d.categories.push({ id: "T-C", slug: "porozhnia-kat", title: "Порожня категорія", description: "Опис категорії", status: "published", image: "", updated: "2026-01-02T03:04:05.000Z", oldSlugs: ["stara-kat"] });
	Object.assign(d.menus.find((m) => m.name === "primary") || {}, { items: [{ label: "Каталог", url: "/shop", classes: "x", children: [{ label: "Все", url: "/vse-odrazu" }, { label: "", url: "/" }] }, { label: "GitHub", url: "https://github.com" }, { label: "Головна", url: "/home" }] });
	const footer = d.pages.find((x) => x.slug === "footer");
	if (footer) footer.blocks = [{ _type: "marketing_cta", values: { headline: "У підвалі", ...cta } }, { _type: "site_footer", values: { tagline: "Рядок\nдругий", copyright: "© {year} {site} & Co", show_powered_by: true, light_label: "День" } }];
	Object.assign(d.theme, { enabled: true, topbarEnabled: true, topbarStyle: "brand", topbarText: "Пн-Пт 9-18", topbarAddress: "Черкаси", topbarEmail: "a@example.com", topbarPhone: "+38 (000) 000-00-00", topbarLinks: "Оплата|/dostavka-i-oplata\nhttps://example.com", headerStyle: "dark", footerStyle: "panel",
		brandLight: "#123456", fontNav: "geometric", radius: "lg", sectionSpace: "compact", wideWidth: 1200, glows: false, fontSizeBase: 17, fontBodyCustom: "Inter, sans-serif", fontWeightNav: "600", fontStylesheetUrl: "https://fonts.googleapis.com/css2?family=Inter", customCss: ".hero { outline: 0; background: url(media/x.png) }" });
	const S = d.site;
	S.social = { facebook: "https://facebook.com/x", telegram: "https://t.me/x", tiktok: "https://tiktok.com/@x", x: " https://x.com/x " };
	S.favicon = "media/fav.svg";
	S.icons = { from: S.favicon, 32: "media/i32.png", 180: "media/i180.png", 192: "media/i192.png", 512: "media/i512.png" };
	S.logoSize = { width: 120, height: 40 };
	S.analytics = { ga4: "G-TEST123", gtm: "GTM-TEST", metaPixel: "123456" };
	S.consent = { text: "", accept: "Так", policyUrl: "", settingsLabel: "" };
	S.business = { type: "AutoPartsStore", name: "ФОП Тест", city: "Черкаси", street: "Смілянська, 1", postal: "18000", region: "Черкаська", phone: "+380000000000", email: "a@example.com", hours: "Пн-Пт 09:00-18:00\nСб 10.00-14.00\nбудь-коли", lat: "49,44", lng: "32.05", areaServed: "Україна", sameAs: "https://example.com\nні" };
	S.checkout = { ...S.checkout, deliveryHeading: "Як", paymentHeading: "Чим", delivery: ["np_branch", "np_postomat", "np_courier", "address", "ukrposhta", "pickup"].map((type) => ({ id: type, type, label: type, note: "прим.", enabled: true })) };
	S.seo = { ...S.seo, titleProduct: "{title} {brand} — {price} | {site}", descProduct: "{title}, {category}, {sku}", titleCategory: "{title} · {site}", descCategory: "Категорія {title}", google: "g", bing: "b", pinterest: "p", themeColor: "#ffffff", twitterSite: "x", image: img, defaultCondition: "Б/в", aiBots: { GPTBot: "disallow", ClaudeBot: "allow" }, robots: "User-agent: *\r\nDisallow: /cart\r\nSitemap: https://example.com/s.xml", llmsIntro: "Вступ", llmsExtra: "Кінець", llmsLimit: 2, indexNowKey: "0123456789abcdef0123456789abcdef", alternates: [{ lang: "ru", url: "https://ru.example.com/" }] };
	d.redirects = [{ from: "/old", to: "/shop", code: 302 }, { from: "/ext/", to: "https://example.com/я" }, { from: "", to: "/" }];
	return d;
}
/** Сайт без жодного запису й адреси: автоматична головна, 404, robots.txt. */
const empty = (base) => ({ ...structuredClone(base), site: { title: "Новий сайт" }, pages: [], products: [], categories: [], menus: [], media: [], theme: {}, redirects: [] });
/** Лише товари: головна, каталог і кошик — автоматичні. */
const onlyShop = (base) => ({ ...structuredClone(base), pages: [], site: { ...base.site, seo: { breadcrumbs: false, llms: false, manifest: false, advancedRobots: false } } });

/* ---------- порівняння ---------- */
function diff(a, b) {
	const out = [], A = new Map(a), B = new Map(b);
	if (A.size !== a.length || B.size !== b.length) out.push("повтори шляхів");
	for (const [p, t] of A) {
		if (!B.has(p)) out.push(`− ${p}: файл зник`);
		else if (B.get(p) !== t) { const u = B.get(p); let i = 0; while (t[i] === u[i]) i++; out.push(`≠ ${p} (${t.length} → ${u.length} симв.), з символу ${i}:\n    було  …${JSON.stringify(t.slice(Math.max(0, i - 40), i + 80))}\n    стало …${JSON.stringify(u.slice(Math.max(0, i - 40), i + 80))}`); }
	}
	for (const p of B.keys()) if (!A.has(p)) out.push(`+ ${p}: новий файл`);
	if (!out.length && a.some(([p], i) => b[i][0] !== p)) out.push("інший порядок файлів");
	return out;
}

const args = process.argv.slice(2);
const save = args[0] === "--save" ? args[1] : null;
const ref = save ? null : args[0] || "HEAD";
const data = JSON.parse(work("base.json")), theme = JSON.parse(work("components.json"));
const modern = (code) => code("generator.js") != null;
const run = async (br, way, d) => { const r = await inPage(br, way.files(d, theme), way.path, way.expr); if (r.errors.length) throw new Error("Помилки на сторінці:\n" + r.errors.join("\n")); return r.value; };

const br = await chrome();
let bad = 0;
try {
	if (save) {
		const [files] = await run(br, (modern(work) ? viaModule : viaAdmin)(work), data);
		for (const [p, t] of files) { mkdirSync(dirname(join(save, p)), { recursive: true }); writeFileSync(join(save, p), t); }
		console.log(`Зібрано ${files.length} файлів → ${save}`);
	} else {
		const old = commit(ref);
		if (!old("index.html")) throw new Error(`Немає коміту ${ref}`);
		// набори — одночасно, кожен у своїй вкладці
		const reports = await Promise.all([["нинішній магазин", data], ["усе одразу", everything(data)], ["лише товари", onlyShop(data)], ["порожній сайт", empty(data)]].map(async ([name, d]) => {
			const log = [], was = await run(br, (modern(old) ? viaModule : viaAdmin)(old), d);
			for (const [how, way] of [["адмінка", viaAdmin(work)], ...(modern(work) ? [["модуль", viaModule(work)]] : [])]) {
				const now = await run(br, way, d);
				was.forEach((a, i) => {
					const x = diff(a, now[i]);
					bad += x.length;
					log.push(`${x.length ? "✗" : "✓"} ${name}, ${how}${i ? ", посилання з index.html" : ""}: ${x.length ? `різниць ${x.length}` : `файлів збіглося ${a.length}`}`, ...x.slice(0, 5).map((s) => "  " + s));
				});
			}
			return log.join("\n");
		}));
		console.log(reports.join("\n"));
	}
} finally {
	await br.close();
}
process.exit(bad ? 1 : 0);
