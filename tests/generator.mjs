/*
 * Чи збирає генератор той самий сайт, що й раніше: файл у файл.
 *
 *   node tests/generator.mjs            — робоча тека проти останнього коміту (HEAD)
 *   node tests/generator.mjs a8d74f4    — проти коміту a8d74f4 (останній, де генератор ще був усередині admin/index.html)
 *   node tests/generator.mjs --save DIR — лише зібрати нинішній магазин у теку DIR
 *
 * Дані й тема — з робочої теки (admin/base.json, admin/components.json), різниться лише код. Набори даних:
 * нинішній магазин, порожній сайт, лише товари, «все одразу» (усі типи блоків, лічильники, верхня смуга, редіректи, мови…)
 * і воно ж без «URL сайту».
 * Кожен збирається двічі: зі звичайними посиланнями і з index.html у кінці. Після зміни, яка НЕ мала вплинути на сайт,
 * різниці бути не повинно; після зміни шаблону тут видно, що саме змінилося.
 *
 * Далі — чи все редагується (лише робоча тека): магазин одягу англійською, де в даних немає кирилиці, збирається з нею хіба
 * в SERVICE, без /shop і /cart; а написи з лапками, тегами й «$&» не ламають ні розмітку, ні скрипти.
 *
 * Потрібен Google Chrome (CHROME=шлях, якщо не google-chrome): генератор працює з DOM браузера. Сервера немає —
 * файли підставляє протокол налагодження, у мережу сторінка не виходить. Годинник і Math.random зафіксовано.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { work, commit, chrome, inPage, adminFiles } from "./chrome.mjs";

/* ---------- два способи зібрати сайт ---------- */
/** Справжньою адмінкою: index.html як є, лише в кінці модуля buildSite стає видно зовні. */
const viaAdmin = (code) => ({
	path: "index.html",
	files: (data, theme) => adminFiles(code, data, theme, "globalThis.READY = (o) => buildSite(o);"),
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
		["marketing_form", { ...T, submit_label: "Надіслати «запит»", success_message: "Дякуємо!\nСкоро відповімо", show_email: false }], ["marketing_form", { show_phone: false }], ["marketing_form", {}],
		["marketing_map", { ...T, address: "Черкаси, вул. Смілянська, 1", details: "Пн-Пт\nСб", zoom: 12 }], ["marketing_map", { embed_code: '<iframe src="https://example.com/m?a=1&amp;b=2"></iframe>' }], ["marketing_map", {}],
		["marketing_cta", { ...T, ...cta, body: "Текст", image: img }], ["marketing_code", { html: "<b>HTML</b>", css: "b{color:red}", js: "console.log(1)" }], ["marketing_code", {}], ["nema_takogo", { a: 1 }],
		// more-blocks.js: з усіма полями, порожні та з адресою, якої немає
		["marketing_slider", { slides: [{ title: "Слайд «1» & <b>", eyebrow: "Над", text: "Рядок\nдругий", button_label: "Далі", button_url: "/shop", image: img }, { title: "Два" }], interval: "4", height: "tall" }], ["marketing_slider", {}],
		["marketing_tiles", { ...T, columns: "4", tiles: [{ title: "Широка", text: "Опис", url: "/shop", link_label: "Глянути", image: img, size: "wide" }, { title: "Без посилання", size: "nema" }, { image: img, url: "/shop" }] }], ["marketing_tiles", { headline: "Порожньо" }],
		["shop_carousel", { ...T, link_label: "Усі", link_url: "/shop", source: "new", limit: 5 }], ["shop_carousel", { category_slug: "nema" }],
		["shop_tabs", { ...T, tabs: [{ title: "Нові", source: "new" }, { category_slug: d.categories.find((c) => !c.deleted)?.slug }, { title: "Порожня", category_slug: "nema" }], limit: 3 }], ["shop_tabs", {}],
		["marketing_countdown", { ...T, until: "2099-01-31T18:00", body: "Текст", done_text: "Час\nвийшов", button_label: "Купити", button_url: "/shop", image: img }], ["marketing_countdown", { headline: "Минув", until: "2020-01-01" }], ["marketing_countdown", { headline: "Без дати", until: "скоро" }],
		["marketing_before_after", { ...T, ratio: "1x1", before_label: "Було", pairs: [{ title: "Пара", before: img, after: { image: img } }, { before: img }] }],
		["shop_look", { ...T, image: { image: img }, points: [{ product_slug: p?.slug, x: 20, y: 80 }, { title: "Своя", text: "Пояснення", x: "33,5", y: 400 }, { product_slug: "nema", title: "Зниклий" }, {}] }], ["shop_look", { points: [{ title: "Без фото" }] }],
		["marketing_tabs", { ...T, tabs: [{ title: "Одна", body: "Абзац.\n\nДругий", points: "а\nб", link_label: "Далі", link_url: "/shop", image: img }, { title: "Друга", image: img }, { title: "Порожня" }] }],
		["marketing_price_list", { ...T, columns: "2", note: "Примітка", cta_label: "Записатися", cta_url: "/shop", groups: [{ title: "Розділ", rows: "Назва | 100 грн | коротко\nЛише назва\n| | " }, { rows: "Ще | від 5" }, { title: "Порожній" }] }],
		["marketing_popup", { headline: "Вікно", body: "Текст", button_label: "Добре", button_url: "/shop", image: img, delay: "5", days: "0" }], ["marketing_popup", { headline: "За посиланням", delay: "link", anchor_id: "vikno" }], ["marketing_popup", { headline: "Нікуди", delay: "link" }],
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
	S.checkout = { ...S.checkout, deliveryHeading: "Як", paymentHeading: "Чим", delivery: ["np_branch", "np_postomat", "np_courier", "address", "ukrposhta", "carrier", "pickup"].map((type) => ({ id: type, type, label: type, note: "прим.", enabled: true })) };
	S.seo = { ...S.seo, titleProduct: "{title} {brand} — {price} | {site}", descProduct: "{title}, {category}, {sku}", titleCategory: "{title} · {site}", descCategory: "Категорія {title}", google: "g", bing: "b", pinterest: "p", themeColor: "#ffffff", twitterSite: "x", image: img, defaultCondition: "Б/в", aiBots: { GPTBot: "disallow", ClaudeBot: "allow" }, robots: "User-agent: *\r\nDisallow: /cart\r\nSitemap: https://example.com/s.xml", llmsIntro: "Вступ", llmsExtra: "Кінець", llmsLimit: 2, indexNowKey: "0123456789abcdef0123456789abcdef", alternates: [{ lang: "ru", url: "https://ru.example.com/" }] };
	d.redirects = [{ from: "/old", to: "/shop", code: 302 }, { from: "/ext/", to: "https://example.com/я" }, { from: "", to: "/" }];
	return d;
}
/** Сайт без жодного запису й адреси: автоматична головна, 404, robots.txt. */
const empty = (base) => ({ ...structuredClone(base), site: { title: "Новий сайт" }, pages: [], products: [], categories: [], menus: [], media: [], theme: {}, redirects: [] });
/** Лише товари: головна, каталог і кошик — автоматичні. */
const onlyShop = (base) => ({ ...structuredClone(base), pages: [], site: { ...base.site, seo: { breadcrumbs: false, llms: false, manifest: false, advancedRobots: false } } });

/** Головна з власним SEO-заголовком. */
const homeTitle = (base) => { const d = structuredClone(base); Object.assign(d.pages.find((p) => p.slug === "home"), { status: "published", deleted: null, seo: { title: "Свій <заголовок> головної" } }); return d; };

/** Товар, у якому вік і стать вписано з «Для …». */
function forKids(base) {
	const d = structuredClone(base), f = (slug, role) => ({ slug, label: slug, type: "string", site: { label: slug, place: "", role } });
	d.site.url ||= "https://kids.test";
	d.collections.find((c) => c.slug === "products").fields.push(f("for_sex", "gender"), f("for_age", "age"));
	Object.assign(d.products.find((p) => p.status === "published" && !p.deleted && p.active !== false && p.price > 0), { for_sex: "Для дівчинки", for_age: "Для дітей" });
	return d;
}

/** Без адреси: немає sitemap.xml, фіду й розмітки, але сайт збирається. */
const noUrl = (base) => { const d = everything(base); d.site.url = ""; return d; };

/* ---------- чи все редагується ---------- */
/** Магазин одягу англійською: свої написи (en:ключ), поля товару й адреси; кирилиці в даних немає. */
function clothes(base, text = (k) => "en:" + k) {
	const L = "Lorem", d = { ...structuredClone(base), site: {}, menus: [], redirects: [], categories: [], products: [], pages: [], theme: { enabled: true, topbarEnabled: true, topbarPhone: "+48 123 456 789" } };
	const row = (id, slug, title, extra) => ({ id, slug, title, status: "published", updated: "2026-01-02T03:04:05.000Z", published: "2026-01-01T00:00:00.000Z", ...extra });
	d.site = { features: { newDays: 365 }, title: "Shirts", tagline: "Cotton shirts", url: "https://shirts.test", lang: "en", orderApiUrl: "https://api.test/api/public/order", analytics: { ga4: "G-TEST123" },
		paths: { shop: "catalog", category: "catalog/type", cart: "basket" }, oldPaths: [{}, { shop: "goods", category: "goods/kind", cart: "bag" }],
		business: { city: "London", phone: "+44 000", hours: "Mon-Fri 09:00-18:00", areaServed: "UK" }, seo: { llmsLimit: 1 },
		checkout: { freeFrom: 3000, delivery: ["np_branch", "np_postomat", "np_courier", "address", "ukrposhta", "carrier", "pickup"].map((type) => ({ id: type, type, label: type, enabled: true })), payment: [{ id: "cod", label: "Cash", enabled: true }, { id: "card", label: "Card", enabled: true }] } };
	d.site.texts = new Proxy({}, { ownKeys: () => [], get: (_, k) => k === "weekDays" ? "Mon, Tue, Wed, Thu, Fri, Sat, Sun" : k === "priceFormat" && text(k) === "en:" + k ? "{price} {currency}" : text(k) });
	const F = [["title", "Name", "string"], ["fabric", "Fabric", "string", "specs", "property"], ["sizes", "Sizes", "text", "list", ""], ["ean", "EAN", "string", "", "gtin"], ["condition", "State", "select", "specs", ""], ["fits", "Fits", "text", "list", "product"], ["category", "Type", "reference", "specs", ""],
		["variants", "Cup", "variants", "specs", "size", true], ["color", "Colour", "string", "specs", "color", true], ["style", "Style", "string", "", "model"], ["stuff", "Stuff", "string", "", "material"], ["sex", "For", "select", "", "gender", true], ["years", "Years", "select", "", "age"], ["one", "One", "string", "", "", true]];
	d.collections = [{ slug: "products", label: "Products", fields: F.map(([slug, label, type, place, role, filter]) => ({ slug, label, type, ...(role == null ? {} : { site: { label: label + "!", place, role, ...(filter ? { filter } : {}) } }) })) }];
	d.categories = [row("C1", "tees", "Tees", { image: "" }), row("C2", "empty", "Empty", { image: "" })];
	d.products = [row("P1", "red-tee", "Red tee", { description: "## Why\n\n**Soft** *cotton*, [see more](https://shirts.test/a_b_c/) & 5*3*2.\n\n- One\n- Two", price: 1500.5, compareAt: 2000, sale_until: "2027-01-05", badge: "Hot", currency: "USD", inStock: true, category: "C1", sku: "S1", condition: "Б/в", fabric: "Cotton", sizes: "S\nM", ean: "4 006381 333931", fits: "Men", oem: "HIDDEN-OEM", brand: "HIDDEN-BRAND", compat: "HIDDEN-COMPAT", image: "media/a.webp", gallery: ["media/b.webp"], faq: [{ q: "Q", a: "A" }], oldSlugs: ["old-tee"] }),
		row("P2", "blue-tee", "Blue tee", { price: 10, currency: "GBP", inStock: false, image: "", noPostomat: true }),
		// модель у двох кольорах: у білої розміри з різною ціною (L розпроданий), у чорної — однаковою; таблиця розмірів — своя й з категорії
		row("P3", "shirt-white", "Shirt white", { price: 40, currency: "USD", inStock: true, category: "C1", sku: "W1", color: "White", style: "Oxford 1", stuff: "Linen", sex: "Women", years: "Adults", one: "same", image: "media/a.webp", size_chart: "Size | Chest\nS | 88\nM | 92",
			variants: [{ id: "V1", name: "S", crmId: "sw-s", inStock: true }, { id: "V2", name: "M", price: 45, sku: "W1-M", crmId: "sw-m", inStock: true }, { id: "V3", name: "L", price: 30, inStock: false }, { id: "V4", name: "" }] }),
		row("P4", "shirt-black", "Shirt black", { price: 40, currency: "USD", inStock: true, category: "C1", color: "black", style: "oxford 1", one: "same", image: "", variants: [{ id: "V1", name: "XL", inStock: true }] }),
		row("P5", "scarf", "Scarf", { price: 5, currency: "USD", inStock: true, color: "White, black", variants: [{ id: "V1", name: "One", inStock: false }] }),
		row("P6", "belt", "Belt", { price: null, inStock: true })];
	d.categories[0].size_chart = "Size\tHips\nXL\t110";
	d.theme.photoRatio = "portrait";
	const blocks = [["shop_categories", { headline: L }], ["marketing_logos", { headline: L, logos: [{ name: "Acme" }] }], ["shop_products", { headline: L }], ["shop_featured", { product_slug: "blue-tee" }], ["marketing_map", { address: "London" }], ["marketing_video", { video_url: "https://youtu.be/dQw4w9WgXcQ" }], ["marketing_code", { html: "<b>x</b>" }], ["marketing_form", { headline: L }],
		["marketing_slider", { slides: [{ title: L }, { title: L }], interval: "4" }], ["marketing_tiles", { tiles: [{ title: L, url: "/catalog", image: "media/a.webp" }] }], ["shop_carousel", { source: "sale" }], ["shop_tabs", { tabs: [{ category_slug: "tees" }, { source: "badge" }] }], ["marketing_countdown", { headline: L, until: "2099-01-01" }],
		["marketing_before_after", { pairs: [{ before: "media/a.webp", after: "media/b.webp" }] }], ["shop_look", { image: "media/a.webp", points: [{ product_slug: "red-tee" }] }], ["marketing_tabs", { tabs: [{ title: L, body: L }, { title: L, points: L }] }], ["marketing_price_list", { groups: [{ rows: "Lorem | 5" }] }], ["marketing_popup", { headline: L }]].map(([_type, values], i) => ({ _type, _key: "k" + i, values }));
	const write = [{ _type: "marketing_text", _key: "w", values: { headline: "Write to us", body: { pt: "- Instagram: [our_shop_95](https://www.instagram.com/our_shop_95/)\n- We answer every day from nine to six" } } }, { _type: "shop_featured", _key: "f", values: { product_slug: "red-tee" } }];
	d.pages = [row("W", "write", "Write", { blocks: write }), row("H", "about", "About", { blocks }), row("F", "footer", "Footer", { blocks: [{ _type: "site_footer", values: {} }] }), row("V", "privacy", "Privacy", { blocks: [] })];
	d.menus = [{ name: "primary", label: "Main", items: [{ label: "Catalog", url: "/catalog" }] }];
	return d;
}
/** Що лишається українською за задумом: коментарі в коді, коди стану в даних, слова в примітці замовлення (її читає CRM). */
const SERVICE = ["# Створено адмінкою", "# AI-боти", "Відділення", "Зв'язок: ", "Безкоштовна доставка: ", "Доставка: ", "Оплата: ", "Примітка: ", "буд. ", "кв. "];
function editable(files) {
	const bad = [], all = new Map(files), used = new Set();
	const must = (ok, msg) => { if (!ok) bad.push(msg); };
	for (const [p, t] of files) {
		const rest = SERVICE.reduce((x, w) => x.replaceAll(w, ""), t.replace(/(^|\s)\/\/ .*$/gm, "")), i = rest.search(/[\u0400-\u04ff₴]/);
		must(i < 0, `${p}: зашитий текст …${JSON.stringify(rest.slice(Math.max(0, i - 50), i + 50))}`);
		const u = p !== "_redirects" && !/^(shop|cart|goods|bag)\//.test(p) ? /(["'(/]|\.test)\/(shop|cart)\b|\.\.\/(shop|cart)\//.exec(t) : null;
		must(!u, `${p}: зашита адреса ${u?.[0]}`);
		must(!/@@|HIDDEN|undefined|\[object/.test(t), `${p}: ${/.{0,40}(@@|HIDDEN|undefined|\[object).{0,40}/.exec(t)?.[0]}`);
		for (const m of t.matchAll(/en:(\w+)/g)) used.add(m[1]);
	}
	const prod = all.get("catalog/red-tee/index.html") || "", feed = all.get("feed.xml") || "", red = all.get("_redirects") || "";
	for (const f of ["catalog/index.html", "catalog/type/tees/index.html", "basket/index.html", "shop/red-tee/index.html", "goods/kind/tees/index.html", "catalog/old-tee/index.html"]) must(all.has(f), `немає ${f}`);
	for (const x of ["<dt>Fabric!</dt><dd>Cotton</dd>", "<dt>State!</dt><dd>en:condUsed</dd>", "<dt>Type!</dt><dd>Tees</dd>", '<h2 class="heading">Sizes!</h2><ul><li>S</li><li>M</li></ul>', '"gtin":"4006381333931"', '"additionalProperty":[{"@type":"PropertyValue","name":"Fabric!","value":"Cotton"}]', '"isAccessoryOrSparePartFor":[{"@type":"Product","name":"Men"}]', '"opens":"09:00"', "UsedCondition"]) must(prod.includes(x), `сторінка товару: немає ${x}`);
	must(!prod.includes("EAN!"), "сторінка товару: видно приховане поле");
	// опис із розміткою: на сторінці товару — HTML, скрізь інде — чистий текст
	const said = "Why. Soft cotton, see more & 5*3*2. One; Two.", safe = said.replace("&", "&amp;"), page = all.get("write/index.html") || "", full = all.get("llms-full.txt") || "";
	for (const [where, x] of [["метаопис", `<meta name="description" content="${safe}">`], ["og", `property="og:description" content="${safe}"`], ["JSON-LD", `"description":${JSON.stringify(said)}`], ["сторінка", "<h3>Why</h3>\n<p><strong>Soft</strong> <em>cotton</em>, <a href="]]) must(prod.includes(x), `опис із розміткою, ${where}: немає ${x}`);
	must(feed.includes(`<description>${safe}</description>`) && full.includes(said), "опис із розміткою: зірочки чи дужки у фіді або llms-full.txt");
	must(page.includes(`featured__desc">${safe}<`), "опис із розміткою: зірочки чи дужки в «Рекомендованому товарі»");
	must(page.includes('<meta name="description" content="Instagram: our_shop_95; We answer every day from nine to six.">') && full.includes("Instagram: our_shop_95; We answer"), `опис сторінки з розміткою: ${/<meta name="description"[^>]*>/.exec(page)?.[0]}`);
	must(!/data-options|product-options|product-colors|product-sizes__/.test(prod.replace(/<(style|script)[\s\S]*?<\/\1>/g, "")), "товар без розмірів: видно вибір");
	// товар із розмірами: вибір, сусідній колір, таблиця, розмітка й фід
	const white = all.get("catalog/shirt-white/index.html") || "", black = all.get("catalog/shirt-black/index.html") || "", shop = all.get("catalog/index.html") || "", item = (id) => new RegExp(`<item><g:id>${id}</g:id>.*?</item>`, "s").exec(feed)?.[0] || "";
	for (const x of ["<legend>Cup!</legend>", 'value="M" data-crm-id="sw-m" data-sku="W1-M" data-title="Shirt white, cup! M" data-price-minor="4500"', 'data-price-minor="3000" disabled', "data-price-now>en:priceFrom<", " data-product-options ", 'href="../../catalog/shirt-black/" title="black"', 'href="../../catalog/shirt-white/" title="White" aria-current="page"', '<th scope="col">Chest</th>', '<th scope="row">S</th><td>88</td>', "media ratio-4x5 product-main",
		'"@type":"ProductGroup","productGroupID":"Oxford 1","variesBy":["https://schema.org/size","https://schema.org/color"]', '"url":"https://shirts.test/catalog/shirt-white/?option=M","price":45', '"url":"https://shirts.test/catalog/shirt-black/"', '"suggestedGender":"female","suggestedMinAge":13', '"material":"Linen"', '"size":"L"']) must(white.includes(x), `товар із розмірами: немає ${x}`);
	must(!white.includes("<dt>Cup!</dt>"), "товар із розмірами: розміри ще й у характеристиках");
	must(black.includes('<th scope="row">XL</th><td>110</td>') && !black.includes("data-price-now>"), "товар із розмірами: немає таблиці з категорії або зайва «ціна від»");
	for (const [id, x] of [["P3-V1", "<g:size>S</g:size>"], ["P3-V1", "<g:item_group_id>oxford-1</g:item_group_id>"], ["P3-V2", "<g:price>45.00 USD</g:price>"], ["P3-V3", "<g:availability>out of stock</g:availability>"], ["P3-V2", "?option=M"], ["P3-V1", "<g:gender>female</g:gender><g:age_group>adult</g:age_group>"], ["P4-V1", "<g:color>black</g:color>"], ["P5-V1", "<g:item_group_id>P5</g:item_group_id>"], ["P5-V1", "<g:color>White/black</g:color>"]]) must(item(id).includes(x), `фід, ${id}: немає ${x}`);
	must(!item("P1").includes("item_group_id"), "фід: група в товару без розмірів");
	// каталог: картка веде обирати розмір, фільтри — лише там, де є з чого вибрати
	for (const x of ['aria-label="en:chooseOption: Shirt white"', '<p class="card__options">S, M</p>', 'name="color" value="Black"', 'name="variants" value="XL"']) must(shop.includes(x), `каталог: немає ${x}`);
	must(!/name="(sex|one)"/.test(shop) && (shop.match(/name="color"/g) || []).length === 2, "каталог: зайвий фільтр чи повтор «Black» і «black»");
	must(!/data-shop-filter(?=[\s=>])/.test((all.get("index.html") || "").replace(/<script[\s\S]*?<\/script>/g, "")), "фільтри на головній");
	must(feed.includes("<g:gtin>4006381333931</g:gtin>") && feed.includes("<g:condition>used</g:condition>"), "фід: немає gtin чи стану");
	for (const l of ["/shop /catalog 301", "/shop/red-tee /catalog/red-tee 301", "/shop/old-tee /catalog/red-tee 301", "/goods/kind/tees /catalog/type/tees 301", "/bag /basket 301", "/cart /basket 301", "/catalog/old-tee /catalog/red-tee 301"]) must(red.includes("\n" + l + "\n"), `_redirects: немає «${l}»`);
	return { bad, used };
}
/** Написи, які нічого не мають зламати: лапки, теги, «$&», перенос. */
const nasty = (k) => `'"\\\n<i>${k}</i></script>$&\`\${x}` + (k === "priceFormat" ? "{price} {currency}" : "");
/** У браузері: скрипти розбираються, <i> з написів не стає розміткою. */
const SOUND = (files) => `(${((list) => list.filter(([p]) => p.endsWith(".html")).flatMap(([p, t]) => {
	const doc = new DOMParser().parseFromString(t, "text/html"), out = [];
	if (doc.querySelector("i")) out.push(p + ": напис став розміткою");
	for (const s of doc.querySelectorAll("script")) if (/json/.test(s.type)) { try { JSON.parse(s.textContent); } catch (e) { out.push(p + ": JSON-LD " + e.message); } } else if (s.textContent) { try { new Function(s.textContent); } catch (e) { out.push(p + ": скрипт " + e.message); } }
	return out;
})).toString()})(${JSON.stringify(files).replace(/</g, "\\u003c")})`;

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
const run = async (br, way, d, look = theme) => { const r = await inPage(br, way.files(d, look), way.path, way.expr); if (r.errors.length) throw new Error("Помилки на сторінці:\n" + r.errors.join("\n")); return r.value; };

/** Ключі написів — із самого модуля; UNUSED — ті, що в наборі «одяг» не показуються. */
const KEYS = [...(/export const SITE_TEXTS = \[([\s\S]*?)\n\];/.exec(work("generator.js"))?.[1] || "").matchAll(/\["(\w+)", "/g)].map((m) => m[1]);
const UNUSED = new Set(["weekDays", "priceFormat", "curUAH", "curEUR", "curPLN", "condNew", "condRefurbished", "siteName", "noCategories", "noProducts", "products", "searchLabel", "pagination", "pageNumber", "pagePrev", "pageNext"]); // чотири останні — у tests/catalog.mjs

/** Переклади типових написів: усі ключі, ті самі підстановки, жодної української літери. Без перекладу — лише однакове для всіх мов. */
const SAME = new Set(["saleBadge", "curUAH", "curUSD", "curEUR", "curPLN", "phoneExample"]);
function translations({ TRANSLATIONS }, uk) {
	const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
	return Object.entries(TRANSLATIONS).flatMap(([lang, t]) => [
		...Object.keys(uk).filter((k) => !SAME.has(k) && !t[k]?.trim()).map((k) => `${lang}: немає «${k}»`),
		...Object.entries(t).flatMap(([k, v]) => [!(k in uk) && `${lang}: зайвий ключ «${k}»`, k in uk && holes(v) !== holes(uk[k]) && `${lang}.${k}: інші підстановки`,
			(lang === "ru" ? /[іїєґ]/i : /[\u0400-\u04ff]/).test(v) && `${lang}.${k}: чужі літери «${v}»`, k === "weekDays" && new Set(v.split(", ")).size !== 7 && `${lang}: не 7 днів`]),
	]).filter(Boolean);
}
/** Магазин, у якому власник вибрав лише мову: своїх написів немає. */
const untouched = (base, lang) => {
	const d = clothes(base);
	Object.assign(d.site, { lang, texts: { curUAH: "UAH" }, business: { city: "London", areaServed: "UK" } });
	d.pages.push(...[["kontakt", {}], ["o-nas", {}], ["team", { kind: "about" }], ["contact", { kind: "page" }]].map(([slug, seo], i) => ({ id: "K" + i, slug, title: slug, status: "published", seo, blocks: [] })));
	return d;
};

/** Адмінка, шаблони блоків і заготовка — без тематики конкретного магазину. Дозволено: тип магазину в списку для Google і старі підписи полів у файлах товарів. */
const THEMED = /запчаст|авторозб|двигун|бампер|амортиз|японськ|черкас|lexus|toyota|nissan|dismantl|gearbox|auto save/i;
const themed = () => ["index.html", "generator.js", "more-blocks.js", "templates.js", "site-texts.js", "settings.js", "theme.js", "launch.js", "products-io.js", "crop.js", "sizes.js", "fill.js", "compon.js", "starter.json", "kinds.json", "designs.json", "components.json"].flatMap((f) => (f === "kinds.json" ? JSON.stringify(JSON.parse(work(f)).filter((k) => k.id !== "auto"), null, 1) : work(f)) // вид «Автозапчастини» — сам про тематику
	.replace(/\["AutoPartsStore", "[^"]*"\]/, "").replace(/const OLD_NAMES = .*/, "").split("\n").flatMap((l, i) => { const m = THEMED.exec(l); return m ? [`${f}:${i + 1}: …${l.slice(Math.max(0, m.index - 40), m.index + 60).trim()}…`] : []; }));

const br = await chrome();
let bad = 0;
const topic = themed();
bad += topic.length;
console.log([`${topic.length ? "✗" : "✓"} адмінка й шаблони без тематики конкретного магазину`, ...topic.slice(0, 12).map((s) => "  " + s)].join("\n"));
const tr = translations(await import("../admin/site-texts.js"), (await import("../admin/generator.js")).defaultTexts("uk"));
bad += tr.length;
console.log([`${tr.length ? "✗" : "✓"} переклади типових написів повні`, ...tr.slice(0, 12).map((s) => "  " + s)].join("\n"));
/** Слова власника різними мовами: накладений платіж (поштомат його не приймає), дитячі набори розмірів, «для дітей» у полі віку. */
const { isCodPay, isKidsSet } = await import("../admin/generator.js");
const words = [...["Оплата при отриманні", "Оплата при получении", "Наложенный платёж", "Za pobraniem", "Cash on delivery", "Nachnahme"].filter((label) => !isCodPay({ label })), ...["Оплата на рахунок", "Code promo"].filter((label) => isCodPay({ label })),
	...["Дитяче, зріст", "Для дітей, зріст", "Для малюків"].filter((x) => !isKidsSet([x, "92"])), ...["Взуття", "Для дорослих"].filter((x) => isKidsSet([x, "42"]))];
bad += words.length;
console.log(`${words.length ? "✗" : "✓"} накладений платіж і дитячі розміри впізнаємо різними словами${words.length ? ": " + words.join(", ") : ""}`);
try {
	if (save) {
		const [files] = await run(br, (modern(work) ? viaModule : viaAdmin)(work), data);
		for (const [p, t] of files) { mkdirSync(dirname(join(save, p)), { recursive: true }); writeFileSync(join(save, p), t); }
		console.log(`Зібрано ${files.length} файлів → ${save}`);
	} else {
		const old = commit(ref);
		if (!old("index.html")) throw new Error(`Немає коміту ${ref}`);
		const oldTheme = JSON.parse(old("components.json")); // стилі й шаблони — теж із коміту: прибране з components.json видно в різниці
		// набори — одночасно, кожен у своїй вкладці
		const compare = [["нинішній магазин", data], ["усе одразу", everything(data)], ["без URL сайту", noUrl(data)], ["лише товари", onlyShop(data)], ["порожній сайт", empty(data)]].map(async ([name, d]) => {
			const log = [];
			let was = await run(br, (modern(old) ? viaModule : viaAdmin)(old), d, oldTheme).catch((e) => { log.push(`  ${name}: у ${ref} не збирався — ${e.message.split("\n")[0]}`); });
			for (const [how, way] of [["адмінка", viaAdmin(work)], ...(modern(work) ? [["модуль", viaModule(work)]] : [])]) {
				const now = await run(br, way, d);
				was ??= now; // коміт не збирав цього взагалі: адмінка й модуль мають збігтися між собою
				was.forEach((a, i) => {
					const x = diff(a, now[i]);
					bad += x.length;
					log.push(`${x.length ? "✗" : "✓"} ${name}, ${how}${i ? ", посилання з index.html" : ""}: ${x.length ? `різниць ${x.length}` : `файлів збіглося ${a.length}`}`, ...x.slice(0, 5).map((s) => "  " + s));
				});
			}
			return log.join("\n");
		});
		const check = async (name, d, look) => { const x = await look(await run(br, viaModule(work), d)); bad += x.length; return [`${x.length ? "✗" : "✓"} ${name}${x.length ? `: ${x.length}` : ""}`, ...x.slice(0, 12).map((s) => "  " + s)].join("\n"); };
		const flat = (d) => ({ ...d, site: { ...d.site, texts: Object.fromEntries(KEYS.map((k) => [k, d.site.texts[k]])) } });
		const reports = await Promise.all([...compare,
			check("англійський магазин одягу: нічого зашитого", flat(clothes(data)), ([files]) => { const { bad: x, used } = editable(files); const idle = KEYS.filter((k) => !used.has(k) && !used.has(k.toLowerCase()) && !UNUSED.has(k)); return idle.length ? [...x, "написи не потрапили на сайт: " + idle.join(", ")] : x; }),
			...["en", "pl", "de"].map((lang) => check(`своїх написів немає, мова ${lang}: на сайті нічого українського, вид сторінок правильний`, untouched(data, lang), ([files]) => {
				const m = new Map(files), kind = (s) => /"@type":"(\w+Page)"/.exec(m.get(s + "/index.html"))?.[1], got = ["kontakt", "o-nas", "team", "contact"].map(kind).join();
				return [...editable(files).bad.filter((x) => /зашитий текст/.test(x)), ...(got === "ContactPage,AboutPage,AboutPage,WebPage" ? [] : ["вид сторінок: " + got])];
			})),
			check("SEO-заголовок головної: у Google і на вкладці — рівно він", homeTitle(data), ([files]) => { const h = new Map(files).get("index.html"), got = [/<title>(.*?)<\/title>/, /property="og:title" content="(.*?)"/].map((re) => re.exec(h)?.[1]); return got.every((x) => x === "Свій &lt;заголовок&gt; головної") ? [] : [got.join(" | ")]; }),
			check("фід: вік і стать із «Для дітей», «Для дівчинки»", forKids(data), ([files]) => { const x = new Map(files).get("feed.xml") || ""; return x.includes("<g:age_group>kids</g:age_group>") && x.includes("<g:gender>female</g:gender>") ? [] : ["у feed.xml немає віку чи статі"]; }),
			check("лапки й теги в написах", flat(clothes(data, nasty)), async ([files]) => (await inPage(br, (f) => (f === "run.html" ? "<script>globalThis.READY = 1</script>" : null), "run.html", SOUND(files))).value),
		]);
		console.log(reports.join("\n"));
	}
} finally {
	await br.close();
}
process.exit(bad ? 1 : 0);
