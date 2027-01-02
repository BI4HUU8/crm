/*
 * Чи працює в адмінці редагування того, що раніше було зашите в генераторі: «Написи сайту», «Поля товару», «Адреси каталогу й кошика».
 *
 *   node tests/settings.mjs
 *
 * Відкриває справжню адмінку з робочої теки й натискає її кнопки, як людина; після кожного кроку збирає сайт і дивиться, що вийшло.
 * Дані — копія admin/base.json у памʼяті: файл не змінюється. Потрібен Google Chrome (див. chrome.mjs).
 */
import { work, chrome, inPage, adminFiles } from "./chrome.mjs";

/** Виконується в адмінці; A — її нутрощі (див. TAIL). */
const scenario = async (A) => {
	const out = [], { D } = A;
	const ok = (name, x, more = "") => out.push([!!x, name, x ? "" : String(more).slice(0, 300)]);
	const go = (hash) => { location.hash = hash; A.render(); return document.getElementById("main"); };
	const $ = (s, r = document.getElementById("main")) => r.querySelector(s), $$ = (s) => [...document.getElementById("main").querySelectorAll(s)];
	const type = (el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); };
	const field = (label, root) => [...(root || document.getElementById("main")).querySelectorAll(".field")].find((f) => f.querySelector("label")?.textContent.trim() === label)?.querySelector("input, select, textarea");
	const button = (text) => $$("button").find((b) => b.textContent.trim() === text);
	const panel = (slug) => $$(".panel").find((p) => p.querySelector(".tag")?.textContent === slug);
	const site = () => new Map(A.buildSite());
	const toastText = () => document.querySelector(".toast")?.textContent.trim() || "";
	let answer = true, asked = "";
	window.confirm = (m) => { asked = m; return answer; };
	const errors = () => A.validateSite().filter((x) => x.level === "error").map((x) => x.msg);
	const p = D.products.find((x) => !x.deleted && x.status === "published" && x.oem), cat = D.categories.find((c) => c.id === p.category);
	const page = () => site().get(`${A.paths().shop}/${p.slug}/index.html`), shop = () => site().get(`${A.paths().shop}/index.html`); // на сторінці товару кнопку підписує її шаблон
	const spec = (html) => /<dt>OEM-номери<\/dt>/.test(html) || /"mpn"/.test(html); // сам номер буває і в описі
	const start = JSON.stringify([D.menus, D.pages, D.products, D.categories, D.theme.topbarLinks]);

	ok("запуск не міняє base.json (усе вже в ньому)", JSON.stringify(D.site.texts) === A.saved.texts && JSON.stringify(D.collections) === A.saved.collections);
	ok("помилок вмісту немає", !errors().length, errors());

	// ---------- settings.js вантажиться лише при вході в «Налаштування» ----------
	const until = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 50)); return !!f(); };
	const loaded = () => performance.getEntriesByType("resource").some((r) => r.name.endsWith("/settings.js"));
	ok("модуль: на старті не вантажиться", !A.settings() && !loaded());
	go("#/settings/storage");
	ok("модуль: «Сховище і GitHub» працює без нього", $("h1")?.textContent.includes("Сховище") && !A.settings());
	go("#/settings/seo"); go("#/content/pages");
	const other = $("h1").textContent;
	ok("модуль: завантажився після входу в розділ", await until(A.settings));
	ok("модуль: екран, на який пішли раніше, лишився", other === "Сторінки" && $("h1").textContent === other, other);
	go("#/settings");
	ok("модуль: список розділів", $$(".set-item").length > 10);
	for (const id of $$(".set-item").map((a) => a.getAttribute("href"))) {
		let e = ""; try { go(id); } catch (x) { e = x.message; }
		ok(`екран ${id}`, !e && $("h1") && !document.getElementById("main").textContent.includes("Такого розділу в адмінці немає"), e);
	}

	// ---------- написи ----------
	go("#/settings/texts");
	ok("написи: є всі поля", $$("[data-text]").length === A.SITE_TEXTS.flatMap(([, l]) => l).length);
	type($("[data-act-input=filter-texts]"), "у кошику");
	ok("написи: пошук лишає збіги", $$("[data-text]:not([hidden])").length > 0 && $$("[data-text]:not([hidden])").length < 10 && $$("[data-texts][hidden]").length > 0);
	type(field("Додати в кошик"), "Купити «зараз»");
	ok("написи: нова кнопка на сайті", shop().includes(">Купити «зараз»</button>") && !shop().includes(">Додати в кошик<"));
	ok("написи: стало незбереженим", A.Store.dirty.base);
	type(field("Додати в кошик"), "");
	ok("написи: порожнє поле — типовий", shop().includes(">Додати в кошик</button>"));
	type(field("Вигляд ціни"), "{price} {currency}"); type(field("₴"), "грн");
	ok("написи: вигляд ціни", /5\s500\sгрн/.test([...site()].find(([f, t]) => f.endsWith("index.html") && t.includes("5\u00a0500"))?.[1] || ""));
	type(field("Вигляд ціни"), "{currency}");
	ok("написи: ціна без {price} — помилка", errors().some((m) => m.includes("{price}")));
	answer = false; button("Повернути всі типові").click();
	ok("написи: «Скасувати» нічого не міняє", D.site.texts.priceFormat === "{currency}");
	answer = true; button("Повернути всі типові").click();
	ok("написи: повернуто типові", JSON.stringify(D.site.texts) === A.saved.texts);

	// ---------- мова ----------
	const lang = (v) => { go("#/settings/seo"); const el = field("Мова сайту"); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); };
	D.site.texts.addToCart = "Беру!";
	lang("en");
	ok("мова: типові написи перекладено, свій лишився", D.site.texts.cart === "Cart" && D.site.texts.formSubmit === "Send" && D.site.texts.addToCart === "Беру!" && shop().includes(">Беру!</button>"));
	go("#/settings/texts");
	ok("мова: над полем — українською, у порожньому полі — мовою сайту", field("Кошик").placeholder === "Cart");
	lang("de");
	ok("мова: з англійської на німецьку — теж", D.site.texts.cart === "Warenkorb" && D.site.texts.addToCart === "Беру!");
	delete D.site.texts.close; A.ensureSeoSchema();
	ok("мова: новий напис дописується мовою сайту", D.site.texts.close === "Schließen");
	lang("uk"); delete D.site.lang; D.site.texts.addToCart = "Додати в кошик";
	ok("мова: назад на українську — усе як було", JSON.stringify(Object.entries(D.site.texts).sort()) === JSON.stringify(Object.entries(JSON.parse(A.saved.texts)).sort()));
	D.site.texts = JSON.parse(A.saved.texts);

	// ---------- вид сторінки ----------
	const about = D.pages.find((x) => x.slug === "pro-nas"), aboutSeo = structuredClone(about.seo), ld = () => /"@type":"(\w+Page)"/.exec(site().get("pro-nas/index.html"))?.[1];
	go(`#/content/pages/${about.id}`);
	const kindSel = document.getElementById("f-kind");
	ok("вид сторінки: за адресою — «Про нас»", kindSel.selectedOptions[0].textContent.includes("про нас") && ld() === "AboutPage");
	kindSel.value = "contact"; kindSel.dispatchEvent(new Event("input", { bubbles: true }));
	ok("вид сторінки: обраний іде в розмітку", ld() === "ContactPage", ld());
	const cPage = D.pages.find((x) => x.slug === "contact"), hasContacts = () => A.settings().seoAudit().some((x) => x.msg === "Є сторінка контактів");
	cPage.slug = "adresa";
	ok("аудит: контакти — за видом сторінки, а не за адресою", hasContacts());
	delete about.seo.kind;
	ok("аудит: сторінки контактів немає — каже", !hasContacts());
	const icons = () => A.settings().seoAudit().find((x) => /кон(?:ок|ки) сайту|favicon/.test(x.msg)), had = { logo: D.site.logo, favicon: D.site.favicon, icons: D.site.icons };
	Object.assign(D.site, { logo: "media/l.png", favicon: null, icons: null });
	ok("аудит: логотип без іконок — ще не favicon", icons().level === "warn" && icons().msg.includes("Іконок сайту не створено") && icons().msg.includes("логотип"), JSON.stringify(icons()));
	D.site.icons = { from: "media/l.png", 32: "media/i-32.png", 180: "media/i-180.png", 192: "media/i-192.png", 512: "media/i-512.png" };
	ok("аудит: іконки з нинішнього логотипа — добре", icons().level === "ok", JSON.stringify(icons()));
	D.site.logo = "media/inshyi.png";
	ok("аудит: іконки від попереднього логотипа — не рахуються", icons().level === "warn", JSON.stringify(icons()));
	Object.assign(D.site, { logo: null, icons: null });
	ok("аудит: немає ні логотипа, ні favicon — каже", icons().level === "warn" && icons().msg === "Немає favicon і логотипа", JSON.stringify(icons()));
	Object.assign(D.site, had);
	cPage.slug = "contact"; aboutSeo === undefined ? delete about.seo : (about.seo = aboutSeo);

	// ---------- тип організації ----------
	go("#/settings/business");
	const kind = () => field("Тип організації"), biz = D.site.business;
	ok("тип організації: магазини й послуги різних тем", ["", "Store", "ClothingStore", "Restaurant", "BeautySalon", "AutoPartsStore"].every((v) => [...kind().options].some((o) => o.value === v)));
	type(kind(), "ClothingStore");
	ok("тип організації: іде в розмітку", site().get("index.html").includes('"@type":"ClothingStore"'));
	biz.type = "Winery"; go("#/settings/business");
	ok("тип організації: збережений, якого немає в списку, видно", kind().value === "Winery");
	delete biz.type;

	// ---------- поля ----------
	go("#/settings/fields");
	type(field("Підпис на сайті", panel("compat")), "Підходить до");
	ok("поля: підпис змінено на сторінці товару", page().includes('<h2 class="heading">Підходить до</h2>') && !page().includes("Сумісність</h2>"));
	ok("YML: файл зі старим підписом читається", A.parseYML(A.productsYML().replaceAll('"Підходить до"', '"Сумісність"')).find((r) => r.id === p.id).compat === p.compat);
	type(field("Підпис на сайті", panel("compat")), "Сумісність");
	A.Store.dirty.base = false; answer = false;
	panel("oem").querySelector('[title="Прибрати поле"]').click();
	ok("поля: OEM є в характеристиках і розмітці", spec(page()));
	ok("поля: «Скасувати» лишає поле й не робить файл незбереженим", panel("oem") && !A.Store.dirty.base && asked.includes("Значення лишаться"));
	answer = true; panel("oem").querySelector('[title="Прибрати поле"]').click();
	ok("поля: прибране зникає із сайту, розмітки й фіду", !panel("oem") && !spec(page()) && !site().get("feed.xml").includes("<g:mpn>") && p.oem);
	A.ensureSeoSchema();
	ok("поля: після перезапуску не повертається", !D.collections.find((c) => c.slug === "products").fields.some((f) => f.slug === "oem"));
	button("Номер виробника").click();
	ok("поля: готове поле повертає значення", /<dt>Номер виробника<\/dt>/.test(page()) && spec(page()) && site().get("feed.xml").includes("<g:mpn>"));
	ok("поля: файл зі старим підписом «OEM-номери» читається", A.parseYML(A.productsYML().replaceAll('"Номер виробника"', '"OEM-номери"')).find((r) => r.id === p.id).oem === p.oem && A.parseCSV("ID;OEM-номери (через кому)\n1;A-1")[0].oem === "A-1");
	for (const [name, slug] of [["Розмір (см)", "rozmir_sm"], ["Ціна", "tsina"], ["Title", "title_2"], ["Constructor", "constructor_2"]]) {
		type($("#nf-label"), name); button("Додати").click();
		ok(`поля: «${name}» → ${slug}`, panel(slug), $$(".tag").map((x) => x.textContent));
	}
	type(field("Де показати", panel("rozmir_sm")), "list"); type(field("Як заповнювати", panel("rozmir_sm")), "text");
	go(`#/content/products/${p.id}`);
	ok("поля: нове поле є у формі товару", $("#f-rozmir_sm")?.tagName === "TEXTAREA");
	type($("#f-rozmir_sm"), "10 × 20\n30 × 40"); type($("#f-tsina"), "за домовленістю");
	ok("поля: нове поле на сторінці товару", page().includes('<h2 class="heading">Розмір (см)</h2><ul><li>10 × 20</li><li>30 × 40</li></ul>') && page().includes("<dt>Ціна</dt><dd>за домовленістю</dd>"));
	for (const [kind, text, parse] of [["CSV", A.productsCSV(), A.parseCSV], ["YML", A.productsYML(), A.parseYML]]) {
		const back = parse(text).find((r) => r.id === p.id);
		const lost = ["rozmir_sm", "tsina", "oem", "compat", "brand", "condition", "warranty"].filter((k) => back[k] !== p[k]);
		ok(`${kind}: характеристики туди й назад`, !lost.length, JSON.stringify(lost.map((k) => [k, back[k], p[k]])));
	}
	go("#/settings/fields");
	panel("rozmir_sm").querySelector('[title="Вище"]').click();
	const order = $$(".panel .btn-row .tag").map((x) => x.textContent);
	ok("поля: порядок змінюється", order.indexOf("rozmir_sm") === order.indexOf("oem") - 1 || order.indexOf("rozmir_sm") < order.indexOf("tsina"), order);
	for (const slug of ["rozmir_sm", "tsina", "title_2", "constructor_2"]) { panel(slug).querySelector('[title="Прибрати поле"]').click(); delete p[slug]; }

	// ---------- магазин одягу: набір полів, фільтри, розміри ----------
	{
		const cols = structuredClone(D.collections.map((c) => c.fields)), was = structuredClone(D.products), fieldsOf = (slug) => D.collections.find((c) => c.slug === slug).fields;
		go("#/settings/fields");
		const kit = () => $$("button").find((b) => b.textContent.trim().startsWith("Одяг і взуття"));
		for (let i = 0; i < 60 && !kit(); i++) await new Promise((r) => setTimeout(r, 50));
		const mine = fieldsOf("products").map((f) => f.slug);
		kit().click();
		ok("набір полів: дописує поля одягу товарам і таблицю розмірів категоріям, решти не чіпає", ["model", "color", "gender", "age", "variants", "size_chart"].every((s) => fieldsOf("products").some((f) => f.slug === s)) && fieldsOf("product_categories").some((f) => f.slug === "size_chart") && mine.every((s) => fieldsOf("products").some((f) => f.slug === s)) && !kit(), fieldsOf("products").map((f) => f.slug));
		const V = fieldsOf("products").find((f) => f.type === "variants"), sets = () => panel("variants").querySelector("[data-size-sets]"), rows = () => [...sets().querySelectorAll(".size-row")], press = (t) => [...sets().querySelectorAll("button")].find((b) => b.textContent.trim().startsWith(t))?.click();
		ok("розміри: замість «Як заповнювати» — готові набори", sets() && !field("Як заповнювати", panel("variants")) && rows()[0].querySelectorAll("input")[1].value.startsWith("XS, S"), panel("variants").textContent);
		const all = JSON.stringify(V.validation.sets), kidsN = V.validation.sets.filter((x) => x[2] === "kids").length;
		V.validation.sets = [["Дитяче, зріст", "92, 98"], ["Одяг", "S, M"]]; // набори, складені до позначки «Для кого»
		go("#/settings/fields");
		ok("розміри: старий набір без позначки — дитячий за назвою", rows().map((r) => r.querySelector("select").value).join() === "kids,adult", rows().length);
		press("Готові дитячі");
		ok("розміри: готові дитячі дописано, свої не змінено", kidsN > 3 && V.validation.sets.filter((x) => x[2] === "kids").length === kidsN - 1 && V.validation.sets[0][1] === "92, 98", JSON.stringify(V.validation.sets));
		while (rows().length) rows()[0].querySelector("button").click();
		press("Свій дитячий набір");
		const [nameIn, sizesIn] = rows()[0].querySelectorAll("input"); type(nameIn, "Обхват"); type(sizesIn, "80, 85, 90");
		press("Свій набір");
		type(rows()[1].querySelectorAll("input")[0], "Просто"); type(rows()[1].querySelectorAll("input")[1], "1, 2");
		ok("розміри: набори зберігаються", JSON.stringify(V.validation.sets) === '[["Обхват","80, 85, 90","kids"],["Просто","1, 2","adult"]]', JSON.stringify(V.validation.sets));
		const formBtns = () => { go(`#/content/products/${p.id}`); return [...document.querySelectorAll("#sizes-field .rep-foot .btn-row")].slice(1).map((r) => r.textContent.trim().replace(/\s+/g, " ")).join("|"); };
		const inForm = formBtns();
		ok("розміри: у формі товару набори — окремо дорослі й дитячі", inForm === "Дорослі:Просто|Діти:Обхват", inForm);
		V.validation.sets = JSON.parse(all);
		go("#/settings/fields");
		const goods = D.products.filter((x) => !x.deleted && x.status === "published" && x.active !== false);
		goods.forEach((x, i) => (x.color = i % 2 ? "Білий" : "Чорний"));
		const shop = () => site().get("shop/index.html"), flt = () => panel("color").querySelector('input[type="checkbox"]');
		ok("фільтри: колір увімкнено набором", flt().checked && shop().includes("Чорний") && /data-filter/.test(shop()));
		flt().click();
		ok("фільтри: вимкнено — на сайті його немає", !fieldsOf("products").find((f) => f.slug === "color").site.filter && !/data-fv="[^"]*Чорний/.test(shop()));
		ok("ролі: колір у розмітці Google", site().get(`shop/${p.slug}/index.html`).includes('"color":"Чорний"') || site().get(`shop/${p.slug}/index.html`).includes('"color":"Білий"'));
		p.variants = [{ id: "s", name: "S", inStock: true }]; asked = "";
		panel("variants").querySelector('[title="Прибрати поле"]').click();
		ok("розміри: прибирають разом із таблицею розмірів, про товари з розмірами попереджено", asked.includes("як одна позиція") && !D.collections.some((c) => c.fields.some((f) => ["variants", "size_chart"].includes(f.slug))) && !/data-options/.test(site().get(`shop/${p.slug}/index.html`)), asked);
		ok("розміри: попереджено про таблиці й готові набори", asked.includes("таблиці розмірів") && asked.includes(`готові набори розмірів (${JSON.parse(all).length})`), asked);
		p.size_chart = "Розмір | Груди, см\nS | 84–88";
		const charted = () => site().get(`shop/${p.slug}/index.html`).includes("product-sizes"), backBtn = () => $$("button").find((b) => b.textContent.trim() === "Розміри чи інший вибір"), chartIn = (slug) => fieldsOf(slug).some((f) => f.slug === "size_chart");
		ok("розміри: прибрано — власної таблиці товару на сайті теж немає", !charted());
		backBtn().click();
		const back = fieldsOf("products").find((f) => f.type === "variants");
		ok("розміри: додали знову — ті самі набори, підпис і поля таблиць", JSON.stringify(back) === JSON.stringify(V) && JSON.stringify(back.validation.sets) === all && chartIn("products") && chartIn("product_categories") && charted() && !D.admin.cutSizes, JSON.stringify(back));
		go(`#/content/products/${p.id}`);
		ok("розміри: таблицю товару знову видно у формі", $("#f-size_chart")?.value.includes("84–88"));
		go("#/settings/fields"); V.validation.sets = [["Мій", "1, 2", "adult"]]; fieldsOf("products").find((f) => f.type === "variants").validation.sets = [["Мій", "1, 2", "adult"]];
		panel("variants").querySelector('[title="Прибрати поле"]').click(); kit().click();
		ok("розміри: повернули набором полів — свої набори розмірів лишилися", JSON.stringify(fieldsOf("products").find((f) => f.type === "variants").validation.sets) === '[["Мій","1, 2","adult"]]' && chartIn("products") && chartIn("product_categories"));
		for (const s of ["products", "product_categories"]) D.collections.find((c) => c.slug === s).fields = fieldsOf(s).filter((f) => !["variants", "size_chart"].includes(f.slug)); // як на сайтах, де «Розміри» прибрано раніше
		go("#/settings/fields"); backBtn().click();
		ok("розміри: прибрано до цієї зміни — поле таблиці повертається там, де таблиці є", chartIn("products") && !chartIn("product_categories"));
		D.collections.forEach((c, i) => (c.fields = cols[i])); D.products.forEach((x, i) => { for (const k of Object.keys(x)) if (!(k in was[i])) delete x[k]; });
	}

	// ---------- адреси ----------
	const input = (label) => field(label), change = () => button("Змінити адреси").click();
	for (const [label, v, part] of [["Каталог", "contact", "Контакти"], ["Каталог", "а б", "лише літери"], ["Каталог", "media", "зарезервовано"], ["Кошик", "a/b", "без «/»"], ["Кошик", "shop", "каталогу"]]) {
		A.S.pathsForm = null; go("#/settings/paths"); A.Store.dirty.base = false;
		type(input(label), v); change();
		ok(`адреси: «${v}» для «${label}» не приймається`, toastText().includes(part) && !D.site.paths && !A.Store.dirty.base, toastText());
	}
	A.S.pathsForm = null; go("#/settings/paths");
	type(input("Каталог"), "/katalog/"); type(input("Кошик"), "koshyk"); change();
	ok("адреси: змінено, категорії — всередині каталогу", JSON.stringify(D.site.paths) === '{"shop":"katalog","category":"katalog/category","cart":"koshyk"}', JSON.stringify(D.site.paths) + toastText());
	const f = site(), red = f.get("_redirects") || "";
	ok("адреси: сторінки на нових місцях", ["katalog/index.html", `katalog/${p.slug}/index.html`, `katalog/category/${cat.slug}/index.html`, "koshyk/index.html"].every((x) => f.has(x)), [...f.keys()]);
	ok("адреси: власна сторінка кошика переїхала", D.pages.some((x) => x.slug === "koshyk" && x.title === "Ваш кошик") && f.get("koshyk/index.html").includes("data-cart-form"));
	ok("адреси: редіректи зі старих", ["/shop /katalog 301", "/cart /koshyk 301", `/shop/${p.slug} /katalog/${p.slug} 301`, `/shop/category/${cat.slug} /katalog/category/${cat.slug} 301`].every((x) => red.includes("\n" + x + "\n")), red);
	const left = [...f].filter(([n, t]) => /\.(html|xml|txt)$/.test(n) && !/^(shop|cart)\//.test(n) && /(href="|<loc>|<link>|\()[^"<)]*\/(shop|cart)(\/|")/.test(t)).map(([n]) => n);
	ok("адреси: на сайті немає старих посилань", !left.length, left);
	ok("адреси: перевірка сайту без помилок і зламаних посилань", !A.validateSite().some((x) => x.level === "error" || /посилання|Меню/.test(x.msg)), A.validateSite().map((x) => x.msg));
	go("#/settings/redirects"); ok("редіректи: посилання на «Адреси»", $('a[href="#/settings/paths"]'));
	const keepRed = D.redirects, shut = (from, to = "/") => { D.redirects = [{ from, to, code: 301 }]; return A.validateSite().filter((x) => x.level === "error" && /закриє/.test(x.msg)).map((x) => x.msg).join(); };
	const cases = [["/contact", 1], ["/contact/", 1], ["/", 1, "/contact"], [`/katalog/${p.slug}`, 1], ["/katalog/*", 1], ["/:x", 1], ["/koshyk", 1], ["/stara", 0], ["/home", 0], ["/contact-old", 0], ["/contact/old", 0], ["/shop", 0], ["contact", 0], ["/stara/*", 0]].map(([f, bad, t]) => [f, !!shut(f, t) === !!bad]);
	ok("редіректи: закриває наявну сторінку — помилка, решта — ні", cases.every(([, x]) => x), JSON.stringify(cases.filter(([, x]) => !x)));
	D.redirects = [{ from: "/stara", to: "/", code: 301 }]; go("#/settings/redirects");
	const from = $('input[placeholder="/stara-adresa"]'), warn = $("[data-shut]"); const quiet = warn.hidden;
	type(from, "/contact"); ok("редіректи: зауваження під рядком одразу, поки пишуть", quiet && !warn.hidden && warn.textContent.includes("наявну сторінку /contact"), warn.textContent);
	type(from, "/contact-old"); ok("редіректи: виправлено — зауваження зникає", warn.hidden);
	D.redirects = keepRed;
	go("#/settings/paths"); type(input("Каталог"), "shop"); type(input("Кошик"), "cart"); change();
	ok("адреси: назад — дані як на початку", JSON.stringify([D.menus, D.pages, D.products, D.categories, D.theme.topbarLinks]) === start);
	ok("адреси: назад — старі ведуть на нинішні", site().get("_redirects").includes("\n/katalog /shop 301\n") && !site().get("_redirects").includes("\n/shop "));
	$$('[title="Прибрати перенаправлення"]').forEach(() => $('[title="Прибрати перенаправлення"]').click());
	ok("адреси: перенаправлення прибрано", !D.site.oldPaths);

	go("#/settings/paths"); type(input("Каталог"), "cart"); type(input("Категорії"), "cart/category"); type(input("Кошик"), "shop"); change();
	ok("адреси: обмін місцями", D.pages.filter((x) => x.slug === "shop" && x.title === "Ваш кошик").length === 1 && site().get("shop/index.html").includes("data-cart-form") && site().has(`cart/${p.slug}/index.html`), toastText());
	const red2 = site().get("_redirects") || "";
	ok("адреси: після обміну редіректи не перекривають живих сторінок", !/^\/(shop|cart) /m.test(red2), red2);
	go("#/settings/paths"); type(input("Каталог"), "shop"); type(input("Категорії"), "shop/category"); type(input("Кошик"), "cart"); change();
	ok("адреси: обмін назад — дані як на початку", JSON.stringify([D.menus, D.pages, D.products, D.categories, D.theme.topbarLinks]) === start);
	delete D.site.oldPaths;

	// ---------- доставка й оплата: готові способи однією кнопкою ----------
	const wasC = JSON.stringify(D.site.checkout);
	D.site.checkout = { delivery: [{ id: "a", type: "np_branch", label: "Нова Пошта", enabled: true }], payment: [{ id: "cod", label: "Накладений платіж", enabled: true }] };
	go("#/settings/checkout");
	const press = (t) => { const b = [...document.querySelectorAll("#main button")].find((x) => x.textContent.trim() === t); b?.click(); return !!b; };
	const added = ["Самовивіз", "Delivery — склад", "Оплата в магазині"].map(press), C = D.site.checkout;
	ok("доставка: самовивіз, Delivery й оплата в магазині додаються однією кнопкою, увімкненими", added.every(Boolean) && C.delivery.slice(1).map((x) => x.type + x.enabled).join() === "pickuptrue,carriertrue" && C.payment[1].when === "pickup", [added, C]);
	ok("доставка: доданий спосіб удруге не пропонується", !press("Самовивіз") && C.delivery.length === 3);

	// ---------- доставка й оплата: сума, написи, «Обрано одразу» ----------
	const freeIn = () => document.getElementById("f-free-from"), freeNote = () => document.getElementById("free-example")?.textContent || "", freeOn = () => /data-free="(\d+)"/.exec(site().get("index.html"))?.[1], freeWarn = () => A.validateSite().some((x) => x.msg.includes("Безкоштовна доставка від"));
	const sums = [["2000", "200000"], ["2 000", "200000"], ["2\u00a0000 грн", "200000"], ["1999,50", "199950"], ["3000₴", "300000"]].map(([v, want]) => { type(freeIn(), v); return [v, freeOn() === want && /^Безкоштовно від/.test(freeNote()) && !freeWarn()]; });
	ok("безкоштовна доставка: сума з пробілом, комою чи «грн» діє", sums.every(([, x]) => x), JSON.stringify(sums));
	const wrong = ["дві тисячі", "1.500,00", "0", "-5"].map((v) => { type(freeIn(), v); return [v, !freeOn() && freeNote().includes("не сума") && freeWarn()]; });
	ok("безкоштовна доставка: не сума — про це кажуть поле й перевірка сайту", wrong.every(([, x]) => x), JSON.stringify(wrong));
	type(freeIn(), "");
	ok("безкоштовна доставка: порожньо — мовчать", !freeOn() && !freeNote() && !freeWarn());
	const usual = () => field("Обрано одразу"), names = () => [...usual().options].map((o) => o.textContent), lastName = () => $$('input[placeholder="Назва, яку бачить покупець"]').at(-1);
	press("Додати спосіб оплати"); const nameBox = lastName(); nameBox.focus(); type(nameBox, "Рахунок для фірми");
	ok("оплата: новий спосіб одразу в «Обрано одразу», поле й фокус на місці", names().includes("Рахунок для фірми") && lastName() === nameBox && document.activeElement === nameBox, names());
	type(usual(), C.payment.at(-1).id);
	ok("оплата: обране одразу зберігається й видно", C.paymentDefault === C.payment.at(-1).id && usual().selectedOptions[0].textContent === "Рахунок для фірми");
	nameBox.closest(".way-row").querySelector('input[type="checkbox"]').click();
	ok("оплата: вимкнений спосіб зі списку зникає", !names().includes("Рахунок для фірми"), names());
	D.site.checkout = JSON.parse(wasC);
	const branch = D.site.texts.npBranch; D.site.texts.npBranch = '<b class="inj">x</b>'; go("#/settings/checkout");
	ok("доставка: розмітка в написі сайту — лише текст", !$(".inj") && document.getElementById("main").textContent.includes('<b class="inj">'));
	D.site.texts.npBranch = branch;

	// ---------- підказки оновлюються, поки пишуть ----------
	go("#/settings/business");
	const hoursWas = D.site.business.hours, hoursBad = () => $("[data-hours-bad]")?.textContent || "", ldBox = () => $("textarea[readonly]").value;
	type(field("Години роботи"), "щодня з ранку"); const badSeen = hoursBad();
	type(field("Години роботи"), "Пн-Пт 09:00-18:00");
	ok("години: «Не розпізнано» зʼявляється й зникає, поки пишуть; розмітка нижче — теж свіжа", badSeen.includes("щодня з ранку") && !hoursBad() && ldBox().includes('"opens": "09:00"'), badSeen + "|" + hoursBad());
	hoursWas === undefined ? delete D.site.business.hours : (D.site.business.hours = hoursWas);
	go("#/settings/constructor");
	ok("невідомий розділ: «constructor» — «Сторінку не знайдено»", document.getElementById("main").textContent.includes("Сторінку не знайдено"));

	// ---------- SEO-аудит каже правду ----------
	const audit = (re) => A.settings().seoAudit().filter((x) => re.test(x.msg)), one = (re) => audit(re)[0] || { msg: "" };
	const feedRe = /[Фф]ід/, prices = D.products.map((x) => x.price), seoWas = structuredClone(D.site.seo);
	ok("аудит: фід є — каже, що є", one(feedRe).level === "ok" && site().has("feed.xml"), JSON.stringify(one(feedRe)));
	D.products.forEach((x) => (x.price = null));
	ok("аудит: товари без цін — фіду немає, і це видно", one(feedRe).level === "warn" && one(feedRe).msg.includes("товар із ціною") && !site().has("feed.xml"), JSON.stringify(one(feedRe)));
	D.products.forEach((x, i) => (x.price = prices[i]));
	D.site.seo.feed = false;
	ok("аудит: фід вимкнено — так і каже", one(feedRe).msg === "Фід товарів вимкнено", JSON.stringify(one(feedRe)));
	D.site.seo = seoWas;
	const noAlt = () => A.settings().seoAudit().find((x) => /^(Усі зображення мають alt|Зображення без alt)/.test(x.msg));
	ok("аудит: мініатюра в смузі купівлі й тло блоків — не «без alt»", noAlt().level === "ok" && page().includes("buybar"), JSON.stringify(noAlt()));
	const redWas = D.redirects, redOf = (list) => { D.redirects = list; return one(/едірект/); };
	const halfRed = redOf([{ from: "/stara", to: "", code: 301 }, { from: "", to: "/nova", code: 301 }]);
	ok("аудит: недописаний редірект — некоректний", halfRed.level === "warn" && halfRed.msg.includes("/stara → (порожньо)") && halfRed.msg.includes("(порожньо) → /nova"), halfRed.msg);
	ok("аудит: порожній рядок і справний редірект — гаразд", redOf([{ from: "", to: "", code: 301 }, { from: "/stara", to: "/", code: 301 }]).level === "ok");
	D.redirects = redWas;
	const lone = { ...structuredClone(about), id: "lone", slug: "samotnia", title: "Самотня", blocks: [] }, orphan = () => one(/вхідних посилань/).msg, menu = D.menus.find((m) => m.items.length), linkTo = (url) => { menu.items = [...menuWas, { label: "Самотня", url, type: "custom", classes: "" }]; return orphan(); }, menuWas = menu.items;
	D.pages.push(lone);
	const lonely = orphan(), urls = [A.siteBase() + "/samotnia", A.siteBase() + "/samotnia/?x=1", "/samotnia"].map(linkTo), alien = linkTo("https://example.com/samotnia");
	ok("аудит: посилання з повною адресою свого сайту — теж посилання", lonely.includes("/samotnia") && urls.every((x) => !x.includes("/samotnia")) && alien.includes("/samotnia"), JSON.stringify([lonely, urls, alien]));
	menu.items = menuWas; D.pages.splice(D.pages.indexOf(lone), 1);

	// ---------- поле, якого сайт не прийме, каже про це одразу, а не мовчить ----------
	{
	const warn = (attr) => $(`[data-${attr}]`)?.textContent.trim() || "", says = (re) => A.validateSite().filter((x) => re.test(x.msg)), meta = (name, html = site().get("index.html")) => new RegExp(`<meta name="${name}" content="([^"]*)"`).exec(html)?.[1] ?? null;
	const siteWas = structuredClone(D.site), redirectsWas = structuredClone(D.redirects), back = () => { for (const k of Object.keys(D.site)) delete D.site[k]; Object.assign(D.site, structuredClone(siteWas)); D.redirects = structuredClone(redirectsWas); };

	go("#/settings/general"); type(field("URL сайту"), "shop.example.com");
	let html = site();
	ok("URL сайту без https: зламаних адрес на сайті немає, і про це кажуть поле, перевірка й аудит", /https:\/\//.test(warn("url-bad")) && !html.has("sitemap.xml") && !html.get("index.html").includes("shop.example.com") && says(/shop\.example\.com.*https:/).length === 1 && one(/URL сайту/).level === "error", JSON.stringify([warn("url-bad"), says(/URL сайту/), one(/URL сайту/)]));
	type(field("URL сайту"), "https://shop.example.com/");
	ok("URL сайту виправлено: зауваження зникло, адреси повні", !warn("url-bad") && site().get("sitemap.xml").includes("<loc>https://shop.example.com/"), warn("url-bad"));
	back();

	go("#/settings/crm"); type(field("Адреса API замовлень"), "api.test/api/public/order");
	ok("API замовлень без https: помилка в полі й перевірці", /https:\/\//.test(warn("api-bad")) && says(/API замовлень/)[0]?.level === "error", JSON.stringify([warn("api-bad"), says(/API замовлень/)]));
	type(field("Адреса API замовлень"), "https://api.test");
	ok("API замовлень без /order: зауваження", /\/order/.test(warn("api-bad")) && says(/API замовлень/)[0]?.level === "warn", warn("api-bad"));
	type(field("Адреса API замовлень"), "https://api.test/api/public/order");
	ok("API замовлень: повна адреса — зауважень немає", !warn("api-bad") && !says(/Адреса API замовлень/).length, warn("api-bad"));
	localStorage.setItem("admin:sites", JSON.stringify({ last: "", list: [{ name: "Другий сайт", crm: "https://crm.one.test/", github: { repo: "me/two" } }] }));
	type(field("Адреса CRM"), "https://crm.one.test");
	const shared = warn("crm-same"); type(field("Адреса CRM"), location.origin);
	ok("CRM: спільну з іншим сайтом видно, щойно вписали, і попри «/» у кінці", shared.includes("Другий сайт") && !warn("crm-same"), shared);
	ok("CRM: режим складу й адреса каталогу оновлюються, поки пишуть", document.getElementById("crm-mode").textContent.includes("відкрито в CRM") && document.getElementById("main").textContent.includes(`Каталог: ${location.origin}/api/catalog`), document.getElementById("crm-mode").textContent);
	localStorage.removeItem("admin:sites"); back();

	// шаблони
	const TPL = ["titleProduct", "descProduct", "titleCategory", "descCategory"], tpls = () => TPL.map((k) => D.site.seo[k]).join("\n"), put = () => button("Підставити типові шаблони").click(), desc = () => meta("description", page());
	D.site.seo.titleProduct = "Мій {title}"; go("#/settings/seo"); asked = ""; answer = false; put();
	ok("шаблони: свої без згоди не замінюються", asked.includes("Мій {title}") && D.site.seo.titleProduct === "Мій {title}" && !D.site.seo.descProduct, asked);
	answer = true; put(); asked = ""; put();
	ok("шаблони: замінено на типові, про типові вже не питає", D.site.seo.titleProduct === "{title} — купити | {site}" && !asked, asked);
	lang("en"); await until(() => field("Шаблон заголовка товару")?.value.includes("buy"));
	ok("шаблони: мову змінено — типові перейшли на неї", !/[а-яіїєґ]/i.test(tpls()) && page().includes("— buy online |"), tpls());
	D.site.seo.titleProduct = "Мій {title}"; lang("uk");
	ok("шаблони: свій мова не чіпає", D.site.seo.titleProduct === "Мій {title}" && D.site.seo.descProduct.includes("Ціна {price}"), tpls());
	const cost = p.price, sizesWas = p.variants, seoOwn = p.seo; p.price = null; p.variants = undefined; p.seo = undefined;
	ok("шаблони: у товару без ціни речення про неї немає", desc().includes("Відправка по Україні") && !desc().includes("Ціна"), desc());
	D.site.seo.descProduct = "{title} за {price} у {site}";
	ok("шаблони: ціна в одному реченні з назвою — опис автоматичний", !/\sза\s+у\s/.test(desc()) && desc().length > 20, desc());
	p.price = cost; p.variants = sizesWas; p.seo = seoOwn; back();

	// верифікація, колір, X, мовні версії
	go("#/settings/seo"); type(field("Google Search Console"), '<meta name="google-site-verification" content="abc_123-X" />');
	ok("верифікація: з цілого мета-тегу взято код", D.site.seo.google === "abc_123-X" && field("Google Search Console").value === "abc_123-X" && meta("google-site-verification") === "abc_123-X" && one(/Google Search Console/).level === "ok", field("Google Search Console").value);
	D.site.seo.bing = '<meta name="msvalidate.01" content="F00D" />';
	ok("верифікація: цілий мета-тег із давніх даних на сайті теж стає кодом", meta("msvalidate.01") === "F00D", meta("msvalidate.01"));
	type(field("Google Search Console"), "вставте код сюди");
	ok("верифікація: не код — видно в полі й аудиті", /Не схоже на код/.test(field("Google Search Console").closest(".field").textContent) && one(/Google Search Console/).level === "warn", JSON.stringify(one(/Google Search Console/)));
	D.site.seo.themeColor = "0b5fff"; D.site.seo.twitterSite = "https://x.com/mysite?s=1";
	ok("колір без # і посилання на профіль X: на сайті правильні", meta("theme-color") === "#0b5fff" && meta("twitter:site") === "@mysite", JSON.stringify([meta("theme-color"), meta("twitter:site")]));
	type(field("Колір теми браузера (theme-color)"), "синій");
	ok("колір: не колір — видно під полем", /не колір/.test(warn("color-bad")), warn("color-bad"));
	D.site.seo.alternates = [{ lang: "ru", url: "ru.example.com" }]; go("#/settings/seo");
	const altBad = warn("alt-bad"); type($('input[placeholder="https://ru.example.com"]'), "https://ru.example.com");
	ok("мовна версія без https: зауваження зникає, щойно виправили", /https:\/\//.test(altBad) && !warn("alt-bad") && site().get("index.html").includes('hreflang="ru"') && !says(/Мовна версія/).length, altBad);
	back();

	// координати, IndexNow, llms, спосіб без назви, політика, редіректи, адреси каталогу
	D.site.business = { ...D.site.business, lat: "N 50.45", lng: "E 30.52" }; go("#/settings/business");
	const geoBad = [warn("geo-bad"), one(/оординат/).level]; type(field("Широта"), "50,45"); type(field("Довгота"), "30.52");
	ok("координати: не числа — видно в полі й аудиті, числа — гаразд", /не розпізнано/.test(geoBad[0]) && geoBad[1] === "warn" && !warn("geo-bad") && one(/оординат/).level === "ok", JSON.stringify([geoBad, warn("geo-bad")]));
	go("#/settings/analytics"); const key = $("[data-key-bad]").closest(".field").querySelector("input"); type(key, "mii-kliuch");
	const keyBad = warn("key-bad"), promised = $("[data-key-bad]").closest(".field").textContent; type(key, "0123456789abcdef");
	ok("IndexNow: хибний ключ — зауваження, файлу не обіцяно", !!keyBad && !promised.includes("mii-kliuch.txt") && !warn("key-bad") && site().has("0123456789abcdef.txt"), promised);
	D.site.seo.llms = false; delete D.site.seo.llmsFull; go("#/settings/ai");
	ok("llms-full без llms.txt: сказано, що не створюється", /не створюється/.test(warn("full-off")) && !site().has("llms-full.txt"), warn("full-off"));
	go("#/settings/checkout"); button("Додати спосіб доставки").click();
	const bareWay = [says(/без назви/).length, $$("[data-way-bad]").filter((x) => x.textContent).length], last = $$('input[placeholder="Назва, яку бачить покупець"]')[D.site.checkout.delivery.length - 1]; type(last, "Кур'єр містом");
	ok("спосіб без назви: сказано під ним і в перевірці, з назвою — ні", bareWay.join() === "1,1" && !says(/без назви/).length && !$$("[data-way-bad]").some((x) => x.textContent), bareWay);
	Object.assign(D.site, { orderApiUrl: "", analytics: { ga4: "G-ABC1234567" }, consent: { policyUrl: "/nema-takoi" } });
	ok("політика в банері cookie веде в нікуди: видно й без API замовлень", says(/Політика конфіденційності.*nema-takoi/).length === 1, JSON.stringify(says(/олітик/)));
	D.site.consent.policyUrl = "/";
	ok("політика веде на наявну сторінку: гаразд", !says(/Політика конфіденційності/).length, JSON.stringify(says(/олітик/)));
	back();
	const slugsWas = about.oldSlugs; about.oldSlugs = ["stara-pro-nas"]; D.redirects = [{ from: "/stara-pro-nas/", to: "/", code: 302 }];
	const rules = () => site().get("_redirects").split("\n").filter((l) => l.startsWith("/stara-pro-nas "));
	const mineRule = rules(); D.redirects = [];
	ok("редірект: власний сильніший за автоматичний з тієї самої адреси, без нього діє автоматичний", mineRule.join() === "/stara-pro-nas / 302" && rules().length === 1 && rules()[0].endsWith(" 301"), JSON.stringify([mineRule, rules()]));
	about.oldSlugs = slugsWas; if (!slugsWas) delete about.oldSlugs; back();
	const shopWas = A.paths().shop; go("#/settings/paths"); type(field("Каталог"), "nove"); go("#/settings"); go("#/settings/paths");
	const waits = warn("paths-wait"); type(field("Каталог"), shopWas);
	ok("адреси каталогу: вписане, але не застосоване, позначено", waits.includes(`/${shopWas}`) && /Змінити адреси/.test(waits) && !warn("paths-wait") && A.paths().shop === shopWas, waits);
	A.S.pathsForm = null;
	}

	// ---------- без «URL сайту» ----------
	D.site.url = "";
	for (const h of ["#/", "#/settings/seo", "#/settings/audit", "#/settings/business", "#/settings/ai", "#/settings/redirects", "#/settings/checkout", "#/settings/analytics", "#/settings/paths", "#/menus/primary", `#/content/products/${p.id}`, "#/content/pages", "#/export"]) {
		let e = ""; try { go(h); } catch (x) { e = x.message; }
		ok(`без URL сайту: екран ${h.replace(/[^/]{20,}/, "…")}`, !e && document.getElementById("main").textContent.length > 50, e);
	}
	ok("без URL сайту: сайт збирається", site().has("index.html") && !site().has("sitemap.xml"));
	ok("без URL сайту: аудит бачить сторінки", !A.settings().seoAudit().some((x) => /Не вдалося зібрати/.test(x.msg)));
	return out;
};
const TAIL = `globalThis.READY = { D, S, Store, render, buildSite, validateSite, settings: () => ST, paths, siteBase, ensureSeoSchema, SITE_TEXTS: (await import("./generator.js")).SITE_TEXTS, ...(await loadProductsIO()),
	saved: await fetch("base.json").then((r) => r.json()).then((d) => ({ texts: JSON.stringify(d.site.texts), collections: JSON.stringify(d.collections) })) };`;

const br = await chrome();
let bad = 1;
try {
	const { value, errors } = await inPage(br, adminFiles(work, JSON.parse(work("base.json")), JSON.parse(work("components.json")), TAIL), "index.html", `(${scenario})(READY)`);
	for (const [x, name, more] of value) console.log(`${x ? "✓" : "✗"} ${name}${more ? `\n    ${more}` : ""}`);
	for (const e of errors) console.log("✗ помилка на сторінці: " + e);
	bad = value.filter(([x]) => !x).length + errors.length;
	console.log(bad ? `Не пройшло: ${bad}` : `Усе добре: ${value.length}`);
} finally {
	await br.close();
}
process.exit(bad ? 1 : 0);
