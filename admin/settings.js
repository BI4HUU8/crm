/*
 * settings.js — екрани адмінки «Налаштування» і SEO-аудит. Екран «Сховище і GitHub» лишився в index.html (viewStorage):
 * без нього не ввести токен. Підвантажується з index.html (loadSettings) при першому вході в «Налаштування».
 * Спільні змінні й функції адмінки приходять через ctx: потрібна ще одна — допиши її і тут, і в loadSettings.
 */
import {
	DELIVERY_TYPES, FEATURES, ICON_SIZES, PRODUCT_FIELDS, SITE_TEXTS, cleanLD, defaultRobots, defaultTexts, deliveryType, esc, fullPaths,
	cssColor, has, imgSrc, isDefaultText, isKidsSet, lines, live, mdText, metaValue, pageFaq, pageKind, prodFaq, slugify, splitList,
} from "./generator.js";
import { csvCols } from "./products-io.js";

export default function initSettings(ctx) {
	const {
		D, S, Store, Sites, CRM, COL, CANCEL, ic, bind, pick, sw, toast, rerender, rerenderSoon, imageField, settingsHead, viewNotFound,
		applyPaths, paths, siteBase, siteText, biz, hoursSpec, hoursExample, hoursProblems, orgLD, iconSet, iconSource, LOGO_BOX, setLogo, setFavicon, refreshIcons,
		loadKinds, addKindFields, rd, reading, readingExample, PER_PAGE, READ_DEF, attrFields, fieldLabel, fkey, newItem, FIELD_HINTS, REV_LABEL, REV_SKIP, REV_KEEP, liveLink, noneHTML,
		buildSite, indexable, indexNowUrls, redirectList, consentOn, consentDefaultText, textOverrides, condOf, npUrl, usdRate, freeFrom, price, priceOf, crmUrl, crmAuth, crmModeText, dataKey, linkIn, redirectShut, apiProblem, altProblem,
	} = ctx;

	const SETTINGS = [
		["Сайт", [["general", "globe", "Загальні", "Ідентичність сайту, логотип, favicon та налаштування читання"], ["texts", "pencil", "Написи сайту", "Кнопки, кошик, підписи полів, повідомлення й вигляд ціни: усе, що сайт каже сам"], ["social", "share", "Соціальні посилання", "Посилання на профілі в соцмережах"]]],
		["SEO · AEO · GEO", [["audit", "checkCircle", "SEO-аудит", "Перевірка заголовків, розмітки, локації та AI-готовності сайту"], ["seo", "search", "SEO", "Заголовки, шаблони, мови, індексація та верифікація"], ["business", "globe", "Бізнес і локація", "Адреса, телефон, години роботи й координати для Google та AI"], ["ai", "database", "AI-пошук: llms.txt і боти", "llms.txt, правила для AI-ботів у robots.txt, фід товарів"], ["redirects", "link", "Редіректи", "Старі адреси, що ведуть на нові"], ["analytics", "plug", "Аналітика та IndexNow", "GA4, GTM, Meta Pixel й швидка індексація"]]],
		["Магазин", [["crm", "external", "CRM і замовлення", "Адреса CRM і API, куди кошик надсилає замовлення"], ["checkout", "cart", "Доставка й оплата", "Способи доставки (Нова Пошта, кур'єр, самовивіз) і оплати, які покупець обирає в кошику"], ["features", "star", "Функції магазину", "Пошук, бажане, порівняння, швидкий перегляд, бічний кошик: що ввімкнено на сайті"], ["fields", "list", "Поля товару", "Характеристики товару: які є, як підписані на сайті й що кажуть Google"], ["paths", "link", "Адреси каталогу й кошика", "Де на сайті каталог, категорії й кошик, напр. /shop і /cart"]]],
		["Сховище і публікація", [["storage", "database", "Сховище і GitHub", "Репозиторій GitHub, де лежать дані, токен і публікація сайту"]]],
	];

	/** Напис, який залежить від полів поруч: перемальовується, поки людина пише, а саме поле й курсор лишаються на місці. fn → готова розмітка. */
	let HOT = []; // [fn, що показано]; номер — у data-hot, спорожнює viewSettingsPage
	const hot = (tag, fn, attrs = "") => { const html = fn(); return `<${tag} ${attrs} data-hot="${HOT.push([fn, html]) - 1}">${html}</${tag}>`; };
	document.addEventListener("input", () => { // слухач адмінки стоїть раніше, тож дані вже нові
		for (const el of document.querySelectorAll("#main [data-hot]")) {
			const h = HOT[+el.dataset.hot], html = h?.[0]();
			if (h && html !== h[1]) el.innerHTML = h[1] = html;
		}
	});
	const sfIn = (label, obj, key, o = {}) => `<div class="field"><label>${label}</label><input class="input ${o.mono ? "mono-input" : ""}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ""} ${o.max ? `style="max-width:${o.max}px"` : ""} value="${esc(obj[key])}" ${bind(obj, key, o.on)}>${o.hint ? `<div class="hint">${o.hint}</div>` : ""}</div>`;
	/** Зауваження під полем: fn → текст або "". Зʼявляється й зникає, поки людина пише. */
	const warnHot = (fn, attrs = "") => hot("div", () => esc(fn()), `class="hint err" role="status" ${attrs}`);
	const upper = (s) => s && s[0].toUpperCase() + s.slice(1);
	const sfArea = (label, obj, key, o = {}) => `<div class="field"><label>${label}</label><textarea class="textarea ${o.mono ? "code-area" : ""}" style="min-height:${o.h || 90}px" ${o.ph ? `placeholder="${esc(o.ph)}"` : ""} ${bind(obj, key)}>${esc(obj[key])}</textarea>${o.hint ? `<div class="hint">${o.hint}</div>` : ""}</div>`;
	/** options — список або функція, коли він залежить від інших полів екрана. */
	const sfSel = (label, obj, key, options, o = {}) => `<div class="field"><label>${label}</label>${hot("select", () => (typeof options === "function" ? options() : options).map((x) => { const [v, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}" ${(obj[key] ?? o.def ?? "") === v ? "selected" : ""}>${esc(t)}</option>`; }).join(""), `class="select" style="max-width:${o.max || 260}px" ${bind(obj, key, { after: o.after })}`)}${o.hint ? `<div class="hint">${o.hint}</div>` : ""}</div>`;
	const sfSw = (label, obj, key, def, hint) => `<div class="field"><div class="check-row">${sw(obj[key] ?? def, bind(obj, key))} ${label}</div>${hint ? `<div class="hint">${hint}</div>` : ""}</div>`;
	/** Типові шаблони заголовків і описів для Google мовою сайту; мови, якої тут немає, — англійською. */
	const SEO_TPL = {
		uk: { titleProduct: "{title} — купити | {site}", descProduct: "{title}. Ціна {price}. Відправка по Україні. {site}", titleCategory: "{title} — каталог | {site}", descCategory: "{title}: ціни та наявність у каталозі {site}" },
		ru: { titleProduct: "{title} — купить | {site}", descProduct: "{title}. Цена {price}. Отправка по Украине. {site}", titleCategory: "{title} — каталог | {site}", descCategory: "{title}: цены и наличие в каталоге {site}" },
		en: { titleProduct: "{title} — buy online | {site}", descProduct: "{title}. Price {price}. {site}", titleCategory: "{title} — catalog | {site}", descCategory: "{title}: prices and availability at {site}" },
		pl: { titleProduct: "{title} — kup online | {site}", descProduct: "{title}. Cena {price}. {site}", titleCategory: "{title} — katalog | {site}", descCategory: "{title}: ceny i dostępność w katalogu {site}" },
		de: { titleProduct: "{title} — online kaufen | {site}", descProduct: "{title}. Preis {price}. {site}", titleCategory: "{title} — Katalog | {site}", descCategory: "{title}: Preise und Verfügbarkeit bei {site}" },
	};
	const seoTpl = () => SEO_TPL[D.site.lang || "uk"] || SEO_TPL.en;
	/** Шаблон k типовий якоюсь із мов, тобто власник його не міняв. */
	const typicalTpl = (k, v) => has(v) && Object.values(SEO_TPL).some((t) => t[k] === v);
	const VERIFY = [["google", "Google Search Console"], ["bing", "Bing Webmaster"], ["metaDomain", "Meta (Facebook) domain verification"], ["pinterest", "Pinterest"]];
	const codeBad = (v) => has(v) && !/^[\w.=+/:-]+$/.test(metaValue(v));
	/** Мову сайту змінено: написи й шаблони, яких власник не чіпав, стають типовими новою мовою. */
	function translateTexts() {
		const X = (D.site.texts ??= {}), own = [];
		for (const [k, v] of Object.entries(defaultTexts(D.site.lang))) if (!has(X[k]) || isDefaultText(k, X[k])) X[k] = v; else own.push(X[k]);
		const S = (D.site.seo ??= {});
		for (const k of Object.keys(SEO_TPL.uk)) if (typicalTpl(k, S[k])) S[k] = seoTpl()[k];
		rerender(); // приклади шаблонів — теж новою мовою
		toast(own.length ? `Написи сайту — новою мовою, крім ваших власних: ${own.length}. Перевірте їх у «Написах сайту»` : "Написи сайту — новою мовою", false, 6000);
	}
	/** Що курс дасть: приклад під полем. */
	const usdExample = () => usdRate() ? `Товар за 100 $ піде в CRM за ${price(Math.round(10000 * usdRate()) / 100, "UAH")}.` : has(D.site.usdRate) ? "Впишіть число, наприклад 41,5: зараз товари в USD у CRM не надсилаються." : "Курсу немає: товари в USD у CRM не надсилаються.";
	const KEY_RE = /^[a-f0-9]{16,64}$/i; // ключ IndexNow: лише для такого генератор кладе файл
	const randHex = (n) => [...crypto.getRandomValues(new Uint8Array(n / 2))].map((b) => b.toString(16).padStart(2, "0")).join("");
	const TPL_HINT = `Підстановки: <span class="tag">{title}</span> <span class="tag">{site}</span> <span class="tag">{category}</span> <span class="tag">{brand}</span> <span class="tag">{price}</span> <span class="tag">{sku}</span> <span class="tag">{city}</span>`;

	/** Типи schema.org: [значення для Google, підпис]. Тип, якого тут немає, лишається в даних і в списку (orgTypes). */
	const ORG_TYPES = [
		["Organization", "Організація без фізичної адреси"], ["LocalBusiness", "Місцевий бізнес"], ["OnlineStore", "Інтернет-магазин"], ["Store", "Магазин"],
		["ClothingStore", "Магазин одягу"], ["ShoeStore", "Магазин взуття"], ["JewelryStore", "Ювелірний магазин"], ["ElectronicsStore", "Магазин електроніки"], ["ComputerStore", "Комп'ютерний магазин"], ["MobilePhoneStore", "Магазин телефонів"],
		["FurnitureStore", "Меблевий магазин"], ["HomeGoodsStore", "Товари для дому"], ["HardwareStore", "Будівельний магазин"], ["GardenStore", "Товари для саду"], ["GroceryStore", "Продукти"], ["Florist", "Квіти"],
		["BookStore", "Книгарня"], ["ToyStore", "Іграшки"], ["PetStore", "Зоомагазин"], ["SportingGoodsStore", "Спортивні товари"], ["BikeStore", "Веломагазин"], ["AutoPartsStore", "Магазин автозапчастин"], ["AutoRepair", "Автосервіс"],
		["Restaurant", "Ресторан"], ["CafeOrCoffeeShop", "Кав'ярня"], ["Bakery", "Пекарня"], ["Hotel", "Готель"], ["BeautySalon", "Салон краси"], ["Dentist", "Стоматологія"], ["MedicalClinic", "Клініка"], ["ExerciseGym", "Спортзал"],
		["LegalService", "Юридичні послуги"], ["RealEstateAgent", "Нерухомість"], ["TravelAgency", "Туристична агенція"], ["HomeAndConstructionBusiness", "Ремонт і будівництво"], ["ProfessionalService", "Професійні послуги"], ["EducationalOrganization", "Навчальний заклад"],
	];
	const orgTypes = (own) => [["", "Автоматично"], ...ORG_TYPES.map(([v, t]) => [v, `${t} (${v})`]), ...(has(own) && !ORG_TYPES.some(([v]) => v === own) ? [[own, own]] : [])];

	const AI_BOTS = [
		["GPTBot", "OpenAI", "навчання"], ["OAI-SearchBot", "OpenAI", "пошук"], ["ChatGPT-User", "OpenAI", "запит користувача"],
		["ClaudeBot", "Anthropic", "навчання"], ["Claude-SearchBot", "Anthropic", "пошук"], ["Claude-User", "Anthropic", "запит користувача"],
		["Google-Extended", "Google", "навчання Gemini"], ["PerplexityBot", "Perplexity", "пошук"], ["Perplexity-User", "Perplexity", "запит користувача"],
		["Applebot-Extended", "Apple", "навчання"], ["Meta-ExternalAgent", "Meta", "навчання"], ["CCBot", "Common Crawl", "навчання"],
		["Bytespider", "ByteDance", "навчання"], ["Amazonbot", "Amazon", "пошук і навчання"],
	];

	/* ---------- Поля товару (Налаштування → Поля товару): fields[].site у схемі products, читає generator.js ---------- */
	const FIELD_PLACES = [["specs", "У характеристиках"], ["list", "Окремим списком"], ["", "Не показувати"]];
	const FIELD_ROLES = [["", "Нічого"], ["property", "Характеристика"], ["mpn", "Номер виробника (MPN)"], ["gtin", "Штрихкод (GTIN)"], ["product", "До якого товару підходить"], ["vehicle", "До якого транспорту підходить"],
		["color", "Колір"], ["model", "Код моделі: спільний для її кольорів"], ["material", "Матеріал, склад"], ["pattern", "Візерунок"], ["gender", "Для кого: стать"], ["age", "Для кого: вік"]];
	const FIELD_TYPES = [["string", "Один рядок"], ["text", "Кілька рядків"], ["select", "Вибір зі списку"]];
	/** Ключ нового поля з назви; зайняті полями й службовими даними товару — з номером. */
	function fieldSlug(label) {
		const base = slugify(label).replace(/-/g, "_").slice(0, 40);
		if (!base) return "";
		const taken = new Set([...COL.products.fields.flatMap((f) => [f.slug, fkey("products", f)]), ...Object.keys(newItem("products")), ...Object.keys(REV_LABEL), ...PRODUCT_FIELDS.map((f) => f.slug), ...REV_SKIP, ...REV_KEEP, ...csvCols([]).map(([k]) => k)].map((x) => x.toLowerCase()));
		let s = base, n = 2;
		while (taken.has(s) || s in {}) s = `${base}_${n++}`;
		return s;
	}

	const SETTINGS_VIEWS = {
		seo: () => { const S = (D.site.seo ??= {}), T = seoTpl(); return `${settingsHead("SEO", "Заголовки, шаблони, мови, індексація та верифікація")}
			<div class="panel"><h3>Заголовки й описи</h3>
				${sfIn("Розділювач у заголовку", S, "titleSeparator", { max: 120, ph: "—", hint: hot("span", () => `Між назвою сторінки й назвою сайту: «Контакти ${esc(S.titleSeparator || "—")} ${esc(D.site.title)}»`) })}
				${sfSel("Мова сайту", D.site, "lang", [["uk", "Українська (uk)"], ["ru", "Російська (ru)"], ["en", "Англійська (en)"], ["pl", "Польська (pl)"], ["de", "Німецька (de)"]], { def: "uk", after: translateTexts, hint: "Іде в <span class=\"tag\">&lt;html lang&gt;</span>, <span class=\"tag\">og:locale</span> і розмітку. Типові «Написи сайту» (кнопки, кошик, повідомлення) перейдуть на цю мову самі; ваші власні й тексти сторінок лишаться як є." })}
				${sfIn("Шаблон заголовка товару", S, "titleProduct", { ph: T.titleProduct, hint: "Для товарів без власного SEO-заголовка. Порожньо — «Назва — Сайт».<br>" + TPL_HINT })}
				${sfIn("Шаблон опису товару", S, "descProduct", { ph: T.descProduct, hint: "Порожньо — береться початок опису товару. У товару без ціни речення з {price} сайт пропускає." })}
				${sfIn("Шаблон заголовка категорії", S, "titleCategory", { ph: T.titleCategory })}
				${sfIn("Шаблон опису категорії", S, "descCategory", { ph: T.descCategory })}
				${sfSel("Стан товарів за замовчуванням", S, "defaultCondition", ["", "Нове", "Б/в", "Відновлене"], { hint: "Для розмітки Product і фіду, якщо в товарі стан не вказано." })}
				<div class="btn-row"><button class="btn btn-sm" data-act="run" ${pick(() => {
					const own = Object.keys(T).filter((k) => has(S[k]) && !typicalTpl(k, S[k])).map((k) => `• ${S[k]}`);
					if (own.length && !confirm(`Замінити ваші шаблони типовими?\n\n${own.join("\n")}`)) return CANCEL;
					Object.assign(S, T);
				})}>Підставити типові шаблони</button></div></div>
			<div class="panel"><h3>Соцмережі й картки</h3>
				<div class="field"><label>Типове зображення для соцмереж</label>${imageField(S.image, (src) => (S.image = src || undefined))}<div class="hint">Іде в <span class="tag">og:image</span> і <span class="tag">twitter:image</span> сторінок без власного OG-зображення (у товарів і категорій спершу їхнє фото). Найкраще 1200×630.${siteBase() ? "" : " Вкажіть URL сайту в «Загальних», щоб адреса картинки була абсолютною."}</div></div>
				${sfIn("Twitter / X акаунт сайту", S, "twitterSite", { ph: "@mysite", max: 260, hint: "Імʼя або посилання на профіль." })}</div>
			<div class="panel"><h3>Індексація й мета-теги</h3>
				${sfSw("Розширені дозволи для пошуку", S, "advancedRobots", true, "Додає <span class=\"tag\">max-image-preview:large, max-snippet:-1</span>: великі картинки й повні сніпети в Google та AI-оглядах.")}
				${sfSw("Хлібні крихти на сторінках товарів і категорій", S, "breadcrumbs", true, "Видима навігація + <span class=\"tag\">BreadcrumbList</span> у розмітці (розмітка додається завжди).")}
				${sfSw("Файл маніфесту manifest.json", S, "manifest", true, "Потрібен favicon або логотип у «Загальних».")}
				${sfIn("Колір теми браузера (theme-color)", S, "themeColor", { ph: "#0b5fff", max: 160, mono: true, hint: hot("span", () => (has(S.themeColor) && !CSS.supports("color", cssColor(S.themeColor)) ? `<b style="color:var(--danger,#c0392b)">Це не колір: впишіть код, наприклад #0b5fff</b>` : ""), "data-color-bad") })}</div>
			<div class="panel"><h3>Мовні версії (hreflang)</h3>
				${(S.alternates || []).map((a, i) => `<div class="two-col" style="margin-bottom:8px;grid-template-columns:90px 1fr auto;align-items:center"><input class="input" placeholder="ru" value="${esc(a.lang)}" ${bind(a, "lang")}><input class="input mono-input" placeholder="https://ru.example.com" value="${esc(a.url)}" ${bind(a, "url")}><button class="btn btn-ghost btn-sm btn-icon" data-act="run" ${pick(() => S.alternates.splice(i, 1))} title="Прибрати">${ic("x", "i-sm")}</button></div>${warnHot(() => upper(altProblem(a)), 'data-alt-bad style="margin:-4px 0 8px"')}`).join("")}
				<button class="btn btn-sm" data-act="run" ${pick(() => (S.alternates ??= []).push({ lang: "", url: "" }))}>${ic("plus", "i-sm")} Додати мовну версію</button>
				<div class="hint">Адреса — корінь іншої версії сайту з такою самою структурою шляхів. Для кожної сторінки додаються теги <span class="tag">hreflang</span> і <span class="tag">x-default</span>. Без версій блок не виводиться.</div></div>
			<div class="panel"><h3>Верифікація</h3>
				${VERIFY.map(([k, t]) => sfIn(t, S, k, { mono: true, ph: "Мета-тег цілком або лише значення content", hint: hot("span", () => (codeBad(S[k]) ? `<b style="color:var(--danger,#c0392b)">Не схоже на код верифікації: вставте мета-тег цілком або лише значення content</b>` : "")),
					on: { map: (v) => (metaValue(v) === v.trim() ? v : metaValue(v)), after: (v, el) => { if (el.value !== v) el.value = v; } } })).join("")}
				<div class="hint">Додається в &lt;head&gt; усіх сторінок експорту.</div></div>
			<div class="panel"><h3>robots.txt і sitemap.xml</h3><textarea class="textarea code-area" style="min-height:130px" ${bind(S, "robots")}>${esc(S.robots ?? defaultRobots())}</textarea>
				<div class="hint">Потрапляє в експорт як <span class="tag">robots.txt</span>. Правила для AI-ботів додаються з розділу «AI-пошук», рядок <span class="tag">Sitemap:</span> — автоматично. <span class="tag">sitemap.xml</span> збирається з опублікованих сторінок, товарів і категорій (без позначених «Приховати від пошукових систем») і містить зображення.</div>
				<div class="btn-row" style="margin-top:10px"><button class="btn btn-sm" data-act="robots-reset">${ic("undo", "i-sm")} Типовий вміст</button></div></div>`; },

		business: () => { const b = biz(); return `${settingsHead("Бізнес і локація", "Дані організації для Google Maps, розмітки LocalBusiness і відповідей AI")}
			<div class="panel"><h3>Організація</h3>
				${sfSel("Тип організації", b, "type", orgTypes(b.type), { max: 420, hint: "За ним Google розуміє, чим ви займаєтеся. Немає точного — «Магазин» або «Місцевий бізнес»; автоматично — «Місцевий бізнес», якщо вказано місто." })}
				<div class="two-col">${sfIn("Назва", b, "name", { ph: D.site.title })}${sfIn("Юридична назва", b, "legalName")}</div>
				${sfArea("Опис діяльності", b, "description", { h: 70, ph: D.site.tagline, hint: "1–2 речення: що ви продаєте, для кого, де. Це використовують AI-відповіді." })}
				<div class="two-col">${sfIn("Телефон", b, "phone", { ph: "+380501234567", mono: true })}${sfIn("E-mail", b, "email", { ph: "info@example.com", mono: true })}</div>
				${sfIn("Ціновий діапазон", b, "priceRange", { ph: "₴₴", max: 160 })}</div>
			<div class="panel"><h3>Адреса</h3>
				${sfIn("Вулиця, будинок", b, "street")}
				<div class="two-col">${sfIn("Місто", b, "city")}${sfIn("Область / регіон", b, "region")}</div>
				<div class="two-col">${sfIn("Поштовий індекс", b, "postal", { max: 160 })}${sfIn("Країна (ISO)", b, "country", { ph: "UA", max: 120 })}</div>
				<div class="two-col">${sfIn("Широта", b, "lat", { ph: "50.4501", mono: true })}${sfIn("Довгота", b, "lng", { ph: "30.5234", mono: true })}</div>
				${warnHot(() => ((has(b.lat) || has(b.lng)) && !orgLD().geo ? "Координат не розпізнано: у кожному полі — одне число, наприклад 50.4501 і 30.5234" : ""), "data-geo-bad")}
				<div class="hint">Координати: у Google Maps клікніть правою кнопкою по точці й скопіюйте числа.</div></div>
			<div class="panel"><h3>Години роботи й регіон</h3>
				${sfArea("Години роботи", b, "hours", { h: 90, ph: "Пн-Пт 09:00-18:00\nСб 10:00-15:00", hint: `Кожен рядок: дні й час, напр. <span class="tag">${esc(hoursExample())}</span>. Дні: ${esc(siteText("weekDays"))}.${hot("span", () => (hoursProblems(b.hours).length ? `<br><b style="color:var(--danger,#c0392b)">Не розпізнано: ${esc(hoursProblems(b.hours).join("; "))}</b>` : ""), "data-hours-bad")}` })}
				${sfArea("Де працюєте (регіон обслуговування)", b, "areaServed", { h: 70, ph: "Вся Україна\nКиївська область", hint: "Один рядок — одне місце." })}
				${sfArea("Додаткові профілі (sameAs)", b, "sameAs", { h: 70, ph: "https://www.olx.ua/…\nhttps://maps.google.com/…", hint: "Посилання на OLX, Google Business Profile, Prom тощо — по одному в рядок. Соцмережі з розділу «Соціальні посилання» додаються самі." })}</div>
			${siteBase() ? `<div class="panel"><h3>Що побачить пошуковик</h3>${hot("textarea", () => esc(JSON.stringify(cleanLD(orgLD()), null, 2)), 'class="textarea code-area" readonly style="min-height:200px"')}<div class="hint">Це JSON-LD організації, який вбудовується в кожну сторінку.</div></div>` : `<div class="notice"><div><b>Немає URL сайту</b>Без адреси в «Загальних» розмітка JSON-LD не створюється.</div><a class="btn btn-sm" href="#/settings/general">Вказати</a></div>`}`; },

		ai: () => { const S = (D.site.seo ??= {}); S.aiBots ??= {}; return `${settingsHead("AI-пошук: llms.txt і боти", "Як ChatGPT, Claude, Perplexity і Gemini бачать і цитують сайт")}
			<div class="panel"><h3>llms.txt</h3>
				${sfSw("Створювати llms.txt", S, "llms", true, "Короткий Markdown-путівник по сайту для мовних моделей: контакти, сторінки, категорії, товари.")}
				${sfSw("Створювати llms-full.txt", S, "llmsFull", true, "Повний текст сторінок і картки всіх товарів (ціна, характеристики, FAQ).")}
				${warnHot(() => (S.llms === false && S.llmsFull !== false ? "llms-full.txt зараз не створюється: він іде лише разом із llms.txt, а той вимкнено" : ""), 'data-full-off style="margin-top:-8px"')}
				${sfArea("Вступ", S, "llmsIntro", { h: 90, ph: "Зразок тексту: хто ви, де працюєте, що продаєте, для кого і як доставляєте.", hint: "Додається під заголовком llms.txt." })}
				${sfArea("Додатково в кінець (Markdown)", S, "llmsExtra", { h: 80, ph: "## Доставка\n- Нова пошта по всій Україні" })}
				${sfIn("Скільки товарів у llms.txt", S, "llmsLimit", { max: 120, ph: "200" })}
				<div class="btn-row"><button class="btn btn-sm" data-act="llms-preview">${ic("eye", "i-sm")} Показати llms.txt</button></div></div>
			<div class="panel"><h3>Дозволи для AI-ботів у robots.txt</h3>
				<div class="btn-row" style="margin-bottom:12px">
					<button class="btn btn-sm" data-act="run" ${pick(() => AI_BOTS.forEach(([n]) => (S.aiBots[n] = "allow")))}>Дозволити всіх</button>
					<button class="btn btn-sm" data-act="run" ${pick(() => AI_BOTS.forEach(([n, , r]) => (S.aiBots[n] = /навчання/.test(r) && !/пошук/.test(r) ? "disallow" : "allow")))}>Відкрити пошук, закрити навчання</button>
					<button class="btn btn-sm" data-act="run" ${pick(() => AI_BOTS.forEach(([n]) => delete S.aiBots[n]))}>Скинути</button></div>
				<table class="table bots-table"><thead><tr><th>Бот</th><th>Компанія</th><th>Призначення</th><th style="width:180px">Правило</th></tr></thead><tbody>
				${AI_BOTS.map(([n, v, r]) => `<tr><td class="mono">${n}</td><td class="muted">${v}</td><td class="muted">${r}</td><td><select class="select" ${bind(S.aiBots, n)}>${[["", "Не вказувати"], ["allow", "Дозволити"], ["disallow", "Заборонити"]].map(([k, t]) => `<option value="${k}" ${(S.aiBots[n] || "") === k ? "selected" : ""}>${t}</option>`).join("")}</select></td></tr>`).join("")}</tbody></table>
				<div class="hint">Боти «пошук» і «запит користувача» потрібні, щоб сайт цитували у відповідях. «Навчання» — лише для дотренування моделей. Правила дописуються в robots.txt після основного вмісту.</div></div>
			<div class="panel"><h3>Фід товарів для Google Merchant Center</h3>
				${sfSw("Створювати feed.xml", S, "feed", true, "RSS-фід у форматі Google: ціна, наявність, фото, бренд, MPN. Додайте адресу <span class=\"tag\">/feed.xml</span> у Merchant Center як запланований файл.")}</div>`; },

		analytics: () => { const a = (D.site.analytics ??= {}), S = (D.site.seo ??= {}), CB = (D.site.consent ??= {}); return `${settingsHead("Аналітика та IndexNow", "Лічильники й швидка передача нових адрес пошуковикам")}
			<div class="notice ${consentOn() ? "" : "info"}" style="margin-bottom:16px"><div><b>При використанні GA4, GTM і Meta Pixel на сайті буде «Банер згоди на cookie»!</b>${hot("span", () => (consentOn() ? "Лічильник задано, тож банер з'явиться на всіх сторінках експорту." : "Зараз лічильників немає, банера на сайті теж немає."))} Лічильники завантажуються лише після того, як відвідувач натисне «Прийняти»; після «Відхилити» вони не вмикаються, а їхні cookie видаляються. Змінити вибір можна кнопкою «Налаштування cookie» в підвалі.</div></div>
			<div class="panel"><h3>Лічильники</h3>
				${sfIn("Google Analytics 4 (ID вимірювання)", a, "ga4", { ph: "G-XXXXXXXXXX", mono: true, max: 260 })}
				${sfIn("Google Tag Manager (ID контейнера)", a, "gtm", { ph: "GTM-XXXXXXX", mono: true, max: 260 })}
				${sfIn("Meta Pixel (ID)", a, "metaPixel", { ph: "1234567890", mono: true, max: 260 })}
				<div class="hint">Скрипти додаються на всі сторінки експорту, але запускаються тільки після згоди в банері cookie. У GTM згода передається як Consent Mode (усі сигнали «granted»).<br>
				Магазин сам надсилає події: перегляд товару, додано в кошик і прибрано з нього, перегляд кошика, початок оформлення й замовлення із сумою. Імен, телефонів і адрес у них немає. Якщо GA4 чи Pixel уже підключено всередині GTM, тут їх не вписуйте: інакше все порахується двічі.</div></div>
			<div class="panel"><h3>Банер згоди на cookie</h3>
				${sfArea("Текст банера", CB, "text", { ph: consentDefaultText(), h: 70, hint: "Порожньо — типовий текст із назвами ваших лічильників." })}
				<div class="two-col">${sfIn("Кнопка «Прийняти»", CB, "accept", { ph: siteText("cookieAccept") })}${sfIn("Кнопка «Відхилити»", CB, "decline", { ph: siteText("cookieDecline") })}</div>
				<div class="two-col">${sfIn("Посилання на політику конфіденційності", CB, "policyUrl", { ph: "/privacy", mono: true, hint: "Для банера cookie і згоди в кошику. Порожньо — сторінка /privacy, якщо вона опублікована." })}${sfIn("Текст посилання", CB, "policyLabel", { ph: siteText("cookieMore") })}</div>
				${sfIn("Кнопка в підвалі", CB, "settingsLabel", { ph: siteText("cookieSettings"), max: 320, hint: "Відкриває банер знову, щоб змінити вибір." })}</div>
			<div class="panel"><h3>IndexNow</h3>
				<div class="field"><label>Ключ</label><div class="btn-row"><input class="input mono-input" style="max-width:360px" value="${esc(S.indexNowKey)}" ${bind(S, "indexNowKey")}><button class="btn btn-sm" data-act="run" ${pick(() => (S.indexNowKey = randHex(32)))}>Згенерувати</button></div>
				${warnHot(() => (has(S.indexNowKey) && !KEY_RE.test(S.indexNowKey) ? "Такий ключ не діє, і файлу для нього не буде: потрібно 16–64 символи 0–9 і a–f. Натисніть «Згенерувати»" : ""), "data-key-bad")}
				<div class="hint">Експорт створить файл ${hot("span", () => `${esc(KEY_RE.test(S.indexNowKey || "") ? S.indexNowKey : "ключ")}.txt`, 'class="tag"')} у корені сайту — так пошуковики перевіряють власника. Після публікації натисніть «Надіслати»: Bing та інші системи швидше підхоплять нові сторінки.</div></div>
				<div class="btn-row"><button class="btn btn-sm" data-act="indexnow-ping">${ic("upload", "i-sm")} Надіслати всі адреси (${indexNowUrls().length})</button></div></div>`; },

		texts: () => {
			const X = (D.site.texts ??= {}), over = textOverrides(), typical = defaultTexts(D.site.lang), native = (D.site.lang || "uk") === "uk";
			// напис, замість якого покупець бачить текст із блоку: де саме і що там
			const instead = (k) => (over[k] || []).map((o) => `<div class="hint" style="color:var(--warning)" data-over="${esc(k)}">${ic("info", "i-sm")} ${o.where ? `Не діє ${esc(o.where)}: там` : "Не діє: на сайті"} «${esc(o.text)}» — змінюється в <a href="${o.page ? `#/content/pages/${esc(o.page.id)}` : "#/settings/analytics"}" style="text-decoration:underline">«${esc(o.title)}»</a></div>`).join("");
			const field = ([k, def, hint]) => { const long = def.length > 44; return `<div class="field" data-text="${esc((def + " " + typical[k] + " " + (X[k] ?? "") + " " + (hint || "")).toLowerCase())}" style="margin-bottom:14px${long ? ";grid-column:1/-1" : ""}"><label>${esc(k === "priceFormat" ? "Вигляд ціни" : def)}</label><input class="input input-sm" placeholder="${esc(typical[k])}" value="${esc(X[k])}" ${bind(X, k)}>${hint ? `<div class="hint">${esc(hint)}</div>` : ""}${instead(k)}</div>`; };
			return `${settingsHead("Написи сайту", "Усе, що сайт каже сам: кнопки, кошик, підписи полів, повідомлення. Тексти сторінок — у самих сторінках")}
			<div class="input-icon" style="margin-bottom:8px">${ic("search", "i-sm")}<input class="input" placeholder="Шукати напис…" data-act-input="filter-texts" aria-label="Шукати напис"></div>
			${noneHTML("Такого напису немає. Тексти сторінок — у самих сторінках.")}
			<div class="hint" style="margin:0 0 16px">Над полем — ${native ? "типовий напис" : "що це за напис, українською"}, у полі — ваш. Порожнє поле — типовий${native ? "" : " мовою сайту"}. Слова у фігурних дужках, як <span class="tag">{price}</span>, сайт підставляє сам. Напис, заданий у самому блоці сторінки, у підвалі чи в банері cookie, має перевагу — під таким полем є позначка. Щоб діяв напис звідси, очистіть поле в блоці.</div>
			${SITE_TEXTS.map(([g, list]) => `<div class="panel" data-texts><h3>${esc(g)}</h3><div class="two-col">${list.map(field).join("")}</div></div>`).join("")}
			<button class="btn btn-sm" data-act="run" ${pick(() => { if (!confirm("Повернути всі написи до типових? Ваші зміни в цьому розділі зникнуть.")) return CANCEL; Object.assign(X, typical); })}>${ic("undo", "i-sm")} Повернути всі типові</button>`; },

		fields: () => {
			if (!S.kinds) loadKinds().then((list) => { S.kinds = list; if (/^#\/settings\/fields/.test(location.hash)) rerenderSoon(); }, (e) => console.warn(e.message));
			/** Набори полів для виду магазину: лише ті, з яких тут чогось бракує. */
			const kits = (S.kinds || []).map((k) => [k, Object.entries(k.fields || {}).flatMap(([slug, fs]) => fs.filter((f) => COL[slug] && !COL[slug].fields.some((x) => x.slug === f.slug)))]).filter(([, miss], i, all) => miss.length && all.findIndex(([, m]) => m.map((f) => f.slug).join() === miss.map((f) => f.slug).join()) === i); // види з тими самими полями — одна кнопка
			const isSizes = (f) => f.type === "variants", hasSizes = COL.products.fields.some(isSizes);
			const all = COL.products.fields, list = all.filter((f) => f.site), spare = PRODUCT_FIELDS.filter((d) => !all.some((f) => f.slug === d.slug));
			const std = { brand: "Google отримує його як бренд.", condition: "Google отримує стан сам. Як звуться «Нове», «Б/в», «Відновлене», задають «Написи сайту».", category: "Береться з категорії товару." };
			const move = (f, d) => { const i = all.indexOf(f), j = all.indexOf(list[list.indexOf(f) + d]); [all[i], all[j]] = [all[j], all[i]]; };
			const insert = (def) => { const at = all.findLastIndex((f) => f.site && f.slug !== "category"); all.splice((at < 0 ? all.findIndex((f) => f.slug === "sku") : at) + 1, 0, def); };
			/** «Розміри» прибирають разом із таблицями розмірів. Що прибрано, памʼятає admin.cutSizes: додадуть знову — повернеться таким самим. */
			const cutSizes = (f) => {
				const cut = { products: [f] };
				all.splice(all.indexOf(f), 1);
				for (const c of D.collections) {
					const chart = c.fields?.find((x) => x.slug === "size_chart");
					if (chart) { (cut[c.slug] ??= []).push(chart); c.fields = c.fields.filter((x) => x !== chart); }
				}
				(D.admin ??= {}).cutSizes = cut;
			};
			/** Повернути «Розміри»: колишні, а не було їх — нові. Поле таблиці — коли його прибрано разом із ними або таблиці вже є в даних. → назви полів. */
			const backSizes = () => {
				const cut = (slug, fits) => [D.admin?.cutSizes?.[slug]].flat().find((f) => f && fits(f)), chartIs = (f) => f.slug === "size_chart";
				const field = cut("products", (f) => isSizes(f) && f.site) || { slug: "variants", label: "Розміри", type: "variants", required: false, validation: { sets: [] }, site: { label: "Розмір", place: "specs", role: "size", filter: true } }, added = [field.label];
				insert(structuredClone(field));
				for (const [slug, items, after] of [["products", D.products, field.slug], ["product_categories", D.categories, "description"]]) {
					const fs = COL[slug].fields, sample = () => (S.kinds || []).map((k) => k.fields?.[slug]?.find(chartIs)).find(Boolean) || { slug: "size_chart", label: "Таблиця розмірів", type: "text", required: false, validation: null };
					const chart = fs.some(chartIs) ? null : cut(slug, chartIs) || (items.some((x) => has(x.size_chart)) ? sample() : null);
					if (!chart) continue;
					const { after: _, ...def } = structuredClone(chart), i = fs.findIndex((f) => f.slug === after);
					fs.splice(i < 0 ? fs.length : i + 1, 0, def);
					added.push(def.label);
				}
				delete D.admin?.cutSizes;
				return added;
			};
			const sel = (label, obj, key, opts, o = {}) => `<div class="field" style="margin:0"><label>${label}</label><select class="select select-sm" ${bind(obj, key, o)}>${opts.map(([v, t]) => `<option value="${v}" ${(obj[key] || "") === v ? "selected" : ""}>${t}</option>`).join("")}</select></div>`;
			const inp = (label, attrs) => `<div class="field" style="margin:0"><label>${label}</label><input class="input input-sm" ${attrs}></div>`;
			/** Готові набори розмірів: [назва, розміри через кому, "adult" | "kids"]. Ще не додані зразки — з kinds.json. */
			const sizeSets = (f) => {
				const sets = (Array.isArray(f.validation?.sets) ? f.validation.sets : []).filter(Array.isArray), put = (more) => { f.validation = { ...f.validation, sets: [...sets, ...structuredClone(more)] }; };
				const same = (a, b) => String(a[0]).trim().toLowerCase() === String(b[0]).trim().toLowerCase();
				const ready = (S.kinds || []).flatMap((k) => k.fields?.products || []).filter(isSizes).flatMap((x) => x.validation?.sets || []).filter((x, i, all) => !sets.some((y) => same(x, y)) && all.findIndex((y) => same(x, y)) === i);
				const offer = (label, list) => (list.length ? `<button class="btn btn-sm" data-act="run" title="${esc(list.map(([n, t]) => `${n}: ${t}`).join("\n"))}" ${pick(() => put(list))}>${ic("plus", "i-sm")} ${label}: ${list.length}</button>` : "");
				return `<div class="field" style="margin:0;grid-column:1/-1" data-size-sets><label>Готові набори розмірів</label><div class="repeater">
					${sets.map((x) => `<div class="size-row"><label class="wide">Назва набору<input class="input input-sm" value="${esc(x[0])}" placeholder="Дитяче, зріст" ${bind(x, 0)}></label>
						<label>Для кого<select class="select select-sm" ${bind(x, 2)}>${[["adult", "Дорослі"], ["kids", "Діти"]].map(([v, t]) => `<option value="${v}" ${isKidsSet(x) === (v === "kids") ? "selected" : ""}>${t}</option>`).join("")}</select></label>
						<label style="flex:3 1 240px">Розміри через кому<input class="input input-sm" value="${esc(x[1])}" placeholder="92, 98, 104" ${bind(x, 1)}></label>
						<button type="button" class="btn btn-ghost btn-sm btn-icon" title="Прибрати набір" aria-label="Прибрати набір: ${esc(x[0])}" data-act="run" ${pick(() => { f.validation = { ...f.validation, sets: sets.filter((y) => y !== x) }; })}>${ic("trash", "i-sm")}</button></div>`).join("")}
					<div class="rep-foot"><div class="btn-row"><button class="btn btn-sm" data-act="run" ${pick(() => put([["", "", "adult"]]))}>${ic("plus", "i-sm")} Свій набір</button><button class="btn btn-sm" data-act="run" ${pick(() => put([["", "", "kids"]]))}>${ic("plus", "i-sm")} Свій дитячий набір</button>${offer("Готові дитячі", ready.filter(isKidsSet))}${offer("Готові дорослі", ready.filter((x) => !isKidsSet(x)))}</div></div></div>
					<div class="hint">У товарі набір додає всі свої розміри одним натисканням. Зміна набору не міняє розмірів у товарах, де їх уже додано.</div></div>`;
			};
			return `${settingsHead("Поля товару", "Характеристики, які ви заповнюєте в товарі: що з них бачить покупець і що отримує Google")}
			${list.map((f, i) => `<div class="panel" style="padding:14px;margin-bottom:10px">
				<div class="btn-row" style="flex-wrap:nowrap;margin-bottom:12px"><b style="flex:1;min-width:0">${esc(fieldLabel(f))} <span class="tag">${esc(f.slug)}</span></b>
					<button class="btn btn-ghost btn-sm btn-icon" title="Вище" data-act="run" ${pick(() => move(f, -1))} ${i ? "" : "disabled"}>${ic("arrowUp", "i-sm")}</button>
					<button class="btn btn-ghost btn-sm btn-icon" title="Нижче" data-act="run" ${pick(() => move(f, 1))} ${i < list.length - 1 ? "" : "disabled"}>${ic("arrowDown", "i-sm")}</button>
					${f.slug === "category" ? "" : `<button class="btn btn-ghost btn-sm btn-icon" title="Прибрати поле" data-act="run" ${pick(() => {
						const n = live(D.products).filter((p) => has(p[f.slug])).length, sets = isSizes(f) && f.validation?.sets?.length;
						const extra = isSizes(f) ? [D.collections.some((c) => c.fields?.some((x) => x.slug === "size_chart")) && "таблиці розмірів у товарах і категоріях", sets && `готові набори розмірів (${sets})`].filter(Boolean).join(" і ") : "";
						if (!confirm(`Прибрати поле «${fieldLabel(f)}»?` + (n ? `\n\nВоно заповнене в товарах: ${n}. Значення лишаться в даних, але зникнуть із форми й сайту. Якщо додати поле знову, вони повернуться.` : "") + (n && isSizes(f) ? "\n\nТовари з розмірами продаватимуться без вибору, як одна позиція." : "") + (extra ? `\n\nРазом із ним зникнуть ${extra}. Додасте «Розміри» знову — повернуться й вони.` : ""))) return CANCEL;
						isSizes(f) ? cutSizes(f) : all.splice(all.indexOf(f), 1); // без розмірів таблиця розмірів ні до чого
					})}>${ic("x", "i-sm")}</button>`}</div>
				<div class="two-col">
					${inp("Підпис на сайті", `value="${esc(f.site.label)}" placeholder="${esc(f.label)}" ${bind(f.site, "label")}`)}
					${sel("Де показати", f.site, "place", FIELD_PLACES)}
					${inp("Назва у формі товару", `value="${esc(f.label)}" ${bind(f, "label")}`)}
					${isSizes(f) ? `<div class="hint" style="align-self:end;margin:0 0 6px">Покупець обирає одне перед кошиком. Кожен варіант — окрема позиція в CRM.</div>` : std[f.slug] ? `<div class="hint" style="align-self:end;margin:0 0 6px">${std[f.slug]}</div>` : sel("Що це для Google", f.site, "role", FIELD_ROLES)}
					${std[f.slug] || isSizes(f) ? "" : sel("Як заповнювати", f, "type", FIELD_TYPES, { after: () => rerender() })}
					${f.slug === "category" ? "" : inp("Підказка у формі", `value="${esc(f.hint)}" placeholder="${esc(FIELD_HINTS.products[f.slug] || "")}" ${bind(f, "hint")}`)}
					${f.slug === "category" ? "" : `<div class="field" style="margin:0;align-self:end"><div class="check-row" style="min-height:32px">${sw(f.site.filter, bind(f.site, "filter"))} Фільтр у каталозі</div></div>`}
					${isSizes(f) ? sizeSets(f) : ""}
					${f.type === "select" && !std[f.slug] ? `<div class="field" style="margin:0;grid-column:1/-1"><label>Варіанти через кому</label><input class="input input-sm" value="${esc((f.validation?.options || []).filter(Boolean).join(", "))}" ${bind(f, "", { set: (v) => ((f.validation ??= {}).options = ["", ...splitList(v)]) })}></div>` : ""}
				</div></div>`).join("")}
			<div class="panel"><h3>Додати поле</h3>
				<div class="btn-row" style="flex-wrap:nowrap"><input class="input" id="nf-label" placeholder="Назва, напр. Розмір, Матеріал, Потужність"><button class="btn" data-act="run" ${pick(() => {
					const el = document.getElementById("nf-label"), label = el.value.trim(), slug = fieldSlug(label);
					if (!slug) { el.focus(); return CANCEL; }
					insert({ slug, label, type: "string", required: false, validation: null, site: { label, place: "specs", role: "property" } });
				})}>${ic("plus", "i-sm")} Додати</button></div>
				${spare.length ? `<div class="btn-row" style="margin-top:10px"><span class="hint" style="margin:0">Готові:</span>${spare.map((d) => `<button class="btn btn-sm" data-act="run" ${pick(() => insert({ required: false, validation: null, ...structuredClone(d) }))}>${ic("plus", "i-sm")} ${esc(d.site.label)}</button>`).join("")}</div>` : ""}
				${kits.length || !hasSizes ? `<div class="btn-row" style="margin-top:10px"><span class="hint" style="margin:0">Набори:</span>${kits.map(([k, miss]) => `<button class="btn btn-sm" data-act="run" title="${esc(miss.map((f) => f.label).join(", "))}" ${pick(() => { const back = D.admin?.cutSizes && miss.some(isSizes) ? backSizes() : []; toast(`Додано поля: ${[...new Set([...back, ...addKindFields(D.collections, k)])].join(", ")}`, false, 6000); })}>${ic("plus", "i-sm")} ${esc(k.label)}: ${miss.length}</button>`).join("")}${hasSizes ? "" : `<button class="btn btn-sm" data-act="run" ${pick(() => { backSizes(); })}>${ic("plus", "i-sm")} Розміри чи інший вибір</button>`}</div>` : ""}
				<div class="hint" style="margin-top:10px">«Фільтр у каталозі» — покупець відбирає товари за цим полем; фільтр зʼявляється, коли в товарах є хоча б два різні значення.</div>
				<div class="hint" style="margin-top:10px">Порядок на сторінці товару — як тут. «Окремий список» — кожен рядок поля стає пунктом. Поле, якого не показано, однаково йде в Google, якщо вказано, що це. Поля є і в CSV, і в YML.</div></div>`; },

		paths: () => {
			const cur = paths(), F = (S.pathsForm ??= { ...cur }), old = (D.site.oldPaths || []).map(fullPaths);
			const row = (k, label, hint) => `<div class="field"><label>${label}</label><div class="btn-row" style="flex-wrap:nowrap"><span class="mono faint">${esc(siteBase().replace(/^https?:\/\//, ""))}/</span><input class="input mono-input" style="max-width:300px" placeholder="${esc(fullPaths({})[k])}" value="${esc(F[k])}" ${bind(F, k, { store: false })}></div><div class="hint">${hint}</div></div>`;
			return `${settingsHead("Адреси каталогу й кошика", "Де на сайті каталог, категорії й кошик")}
			<div class="panel">
				${row("shop", "Каталог", `Товари — усередині: <span class="tag">/${esc(cur.shop)}/nazva-tovaru</span>`)}
				${row("category", "Категорії", `<span class="tag">/${esc(cur.category)}/nazva-katehorii</span>. Поки це поле не чіпати, категорії переїжджають разом із каталогом.`)}
				${row("cart", "Кошик", "Одна частина, без «/».")}
				<button class="btn btn-primary" data-act="run" ${pick(() => applyPaths(F))}>Змінити адреси</button>
				${warnHot(() => { const next = fullPaths(F); return Object.keys(cur).some((k) => next[k] !== cur[k]) ? `Вписане ще не діє: зараз каталог — /${cur.shop}, категорії — /${cur.category}, кошик — /${cur.cart}. Натисніть «Змінити адреси»` : ""; }, 'data-paths-wait style="margin-top:8px"')}
				<div class="hint">Посилання в меню, на сторінках і в описах оновляться самі, а зі старих адрес буде редірект 301. Пошуковикам потрібен час, щоб запамʼятати нові, тож не міняйте адреси без потреби.</div></div>
			${old.length ? `<div class="panel"><h3>Старі адреси, з яких є перенаправлення</h3>${old.map((o, i) => `<div class="btn-row" style="margin-bottom:6px"><span class="mono" style="flex:1">/${esc(o.shop)} · /${esc(o.category)} · /${esc(o.cart)}</span><button class="btn btn-ghost btn-sm btn-icon" title="Прибрати перенаправлення" data-act="run" ${pick(() => { if (!confirm("Прибрати перенаправлення? Збережені людьми й пошуковиками старі посилання перестануть працювати.")) return CANCEL; D.site.oldPaths.splice(i, 1); if (!D.site.oldPaths.length) delete D.site.oldPaths; })}>${ic("x", "i-sm")}</button></div>`).join("")}</div>` : ""}`; },

		redirects: () => { const list = redirectList(), moved = list.filter((r) => r.moved).length, autos = list.filter((r) => r.auto && !r.moved); const R = (D.redirects ??= []), shutText = (bad) => (bad ? `Цей редірект ${bad}` : ""); return `${settingsHead("Редіректи", "Старі адреси, що ведуть на нові, щоб не втратити позиції й посилання")}
			<div class="panel"><h3>Автоматичні</h3>
				${autos.length ? `<table class="table"><thead><tr><th>Стара адреса</th><th>Нова адреса</th><th></th></tr></thead><tbody>${autos.map((r) => `<tr><td class="mono">${esc(r.from)}</td><td class="mono">${esc(r.to)}</td><td><button class="btn btn-ghost btn-sm btn-icon" title="Прибрати" data-act="run" ${pick(() => { r.item.oldSlugs = r.item.oldSlugs.filter((x) => x !== r.old); if (!r.item.oldSlugs.length) delete r.item.oldSlugs; })}>${ic("x", "i-sm")}</button></td></tr>`).join("")}</tbody></table>` : `<div class="hint">Поки порожньо. Коли ви змінюєте slug опублікованого запису, стара адреса додається сюди сама.</div>`}
				${moved ? `<div class="hint">Ще ${moved} — зі старих адрес каталогу й кошика: <a href="#/settings/paths">Адреси каталогу й кошика</a>.</div>` : ""}</div>
			<div class="panel"><h3>Власні</h3>
				${R.map((r, i) => `<div class="two-col" style="margin-bottom:8px;grid-template-columns:1fr 1fr 90px auto;align-items:center"><input class="input mono-input" placeholder="/stara-adresa" value="${esc(r.from)}" ${bind(r, "from", { after: (v, el) => { const x = el.closest(".two-col").nextElementSibling, bad = redirectShut(v); x.hidden = !bad; x.textContent = shutText(bad); } })}>${linkIn(`<input class="input mono-input" placeholder="/nova-adresa" value="${esc(r.to)}" ${bind(r, "to")}>`)}<select class="select" ${bind(r, "code")}>${[301, 302].map((c) => `<option ${+r.code === c || (!r.code && c === 301) ? "selected" : ""}>${c}</option>`).join("")}</select><button class="btn btn-ghost btn-sm btn-icon" data-act="run" ${pick(() => R.splice(i, 1))}>${ic("x", "i-sm")}</button></div><div class="hint err" data-shut style="margin:-4px 0 10px" ${redirectShut(r.from) ? "" : "hidden"}>${esc(shutText(redirectShut(r.from)))}</div>`).join("")}
				<button class="btn btn-sm" data-act="run" ${pick(() => R.push({ from: "", to: "", code: 301 }))}>${ic("plus", "i-sm")} Додати редірект</button>
				<div class="hint">301 — назавжди, 302 — тимчасово. Експорт створює <span class="tag">_redirects</span> (Cloudflare, Netlify) і запасні сторінки з перенаправленням для іншого хостингу.</div></div>`; },

		audit: () => viewAudit(),
	};

	function seoAudit() {
		const items = [];
		const add = (area, level, msg, href) => items.push({ area, level, msg, href });
		const base = siteBase(), S = D.site.seo || {}, b = biz();
		const { pages, products, cats } = indexable();
		let files = [];
		try { files = buildSite(); } catch (e) { add("SEO", "error", "Не вдалося зібрати сайт для перевірки: " + e.message); }
		const docs = [], DECOR = ".buybar, .cover-bg, .slide__bg, .look__pic, .avatar"; // тут alt порожнім лишає сам генератор: фото для краси, назва — поруч
		for (const [p, h] of files) {
			if (!/index\.html$/.test(p) || /name="robots" content="noindex"/.test(h)) continue;
			docs.push({ path: p, dir: p.replace(/index\.html$/, ""), doc: new DOMParser().parseFromString(h, "text/html") });
		}
		const nm = (d) => (d.dir ? "/" + d.dir.replace(/\/$/, "") : "головна");
		const list = (arr, n = 3) => arr.slice(0, n).join(", ") + (arr.length > n ? ` і ще ${arr.length - n}` : "");
		const check = (area, bad, okMsg, badMsg, href, level = "warn") => (bad.length ? add(area, level, `${badMsg}: ${list(bad)}`, href) : add(area, "ok", okMsg));
		const dup = (get) => { const m = new Map(); for (const d of docs) { const v = get(d); if (!v) continue; (m.get(v) || m.set(v, []).get(v)).push(nm(d)); } return [...m.values()].filter((a) => a.length > 1).map((a) => a.join(" = ")); };
		const meta = (d) => d.doc.querySelector('meta[name="description"]')?.getAttribute("content") || "";

		/* --- SEO --- */
		if (!base) add("SEO", "error", has(D.site.url) ? `URL сайту «${D.site.url}» без «https://»: немає canonical, sitemap.xml і розмітки` : "Не вказано URL сайту: немає canonical, sitemap.xml і розмітки", "#/settings/general");
		else add("SEO", "ok", "URL сайту вказано: працюють canonical, sitemap.xml, JSON-LD");
		check("SEO", docs.map((d) => [d, d.doc.title.trim()]).filter(([, t]) => t.length > 60 || t.length < 15).map(([d, t]) => `${nm(d)} (${t.length})`), "Довжина заголовків у нормі (15–60 символів)", "Заголовок задовгий або закороткий", "#/settings/seo");
		check("SEO", dup((d) => d.doc.title.trim()), "Заголовки сторінок унікальні", "Однакові заголовки", "#/settings/seo", "error");
		check("SEO", docs.filter((d) => d.dir !== paths().shop + "/").map((d) => [d, meta(d)]).filter(([, m]) => m.length < 50 || m.length > 165).map(([d, m]) => `${nm(d)} (${m.length})`), "Метаописи мають доречну довжину (50–160)", "Метаопис закороткий або задовгий", "#/settings/seo");
		check("SEO", dup((d) => meta(d)), "Метаописи унікальні", "Однакові метаописи", "#/settings/seo", "error");
		check("SEO", pages.filter((p) => p.slug !== "home" && !has(p.seo?.description)).map((p) => p.title), "У всіх сторінок є власний метаопис", "Сторінки без власного метаопису (береться автоматичний)", "#/content/pages");
		check("SEO", docs.filter((d) => d.doc.querySelectorAll("h1").length !== 1).map((d) => `${nm(d)} (h1: ${d.doc.querySelectorAll("h1").length})`), "На кожній сторінці рівно один H1", "Сторінки без H1 або з кількома H1", "#/content/pages");
		check("SEO", docs.filter((d) => [...d.doc.querySelectorAll("main img")].some((i) => !(i.getAttribute("alt") || "").trim() && !i.closest(DECOR))).map(nm), "Усі зображення мають alt-текст", "Зображення без alt (якщо вони не декоративні)", "#/media");
		check("SEO", docs.filter((d) => d.doc.querySelector("main img:not([width])")).map(nm), "Розміри зображень задано (немає стрибків макета)", "Зображення без width/height", "#/media", "warn");
		if (base) check("SEO", docs.filter((d) => !d.doc.querySelector('link[rel="canonical"]')).map(nm), "Canonical є на всіх сторінках", "Немає canonical", "#/settings/general");
		const key = (dir) => { try { return new URL("", "https://x.test/" + dir).pathname.replace(/\/+$/, "") || "/"; } catch { return dir; } };
		/** Повна адреса цього ж сайту — теж своє посилання (як у checkLink). */
		const own = (href) => { const u = href.trim(), rest = base && u.startsWith(base) ? u.slice(base.length) : null; return rest != null && /^([/?#]|$)/.test(rest) ? "https://x.test/" + rest.replace(/^\//, "") : u; };
		const inbound = new Map(docs.map((d) => [key(d.dir), new Set()]));
		for (const d of docs) for (const a of d.doc.querySelectorAll("a[href]")) {
			try { const u = new URL(own(a.getAttribute("href")), "https://x.test/" + d.dir); if (u.host !== "x.test") continue; const k = u.pathname.replace(/index\.html$/, "").replace(/\/+$/, "") || "/"; if (k !== key(d.dir)) inbound.get(k)?.add(d.dir); } catch {}
		}
		check("SEO", docs.filter((d) => d.dir && inbound.get(key(d.dir)).size === 0).map(nm), "Немає сторінок-сиріт (на всі є посилання)", "Сторінки без вхідних посилань", "#/menus");
		check("SEO", D.media.filter((m) => m.size > 512000).map((m) => m.filename), "Зображення не важчі за 500 КБ", "Важкі зображення (стисніть до WebP)", "#/media");
		check("SEO", D.media.filter((m) => !has(m.alt)).map((m) => m.filename), "Усім файлам медіатеки задано alt", "Файли медіатеки без alt-тексту", "#/media");
		add("SEO", has(S.image) ? "ok" : "warn", has(S.image) ? "Є типове зображення для соцмереж" : "Не задано типове зображення для соцмереж (og:image)", "#/settings/seo");
		const icon = D.site.favicon || D.site.logo; // без іконок сайт дає саме зображення: широкий логотип у вкладці й на телефоні не прочитати
		add("SEO", iconSet() ? "ok" : "warn", iconSet() ? "Є іконки сайту (вкладка, iPhone, Android)" : has(icon) ? `Іконок сайту не створено: у вкладці й на телефоні — ${has(D.site.favicon) ? "сам favicon" : "весь логотип"}. Натисніть «Створити іконки» в «Загальних»` : "Немає favicon і логотипа", "#/settings/general");
		for (const [k, name] of VERIFY.slice(0, 2)) add("SEO", has(S[k]) && !codeBad(S[k]) ? "ok" : "warn", !has(S[k]) ? `Немає коду ${name}` : codeBad(S[k]) ? `Код ${name} не схожий на справжній: вставте мета-тег цілком` : `Код ${name} вказано`, "#/settings/seo");
		add("SEO", KEY_RE.test(S.indexNowKey || "") ? "ok" : "warn", KEY_RE.test(S.indexNowKey || "") ? "IndexNow налаштовано" : "IndexNow не налаштовано (швидка індексація в Bing)", "#/settings/analytics");
		const a = D.site.analytics || {};
		add("SEO", has(a.ga4) || has(a.gtm) ? "ok" : "warn", has(a.ga4) || has(a.gtm) ? "Підключено аналітику" : "Немає веб-аналітики (GA4 або GTM)", "#/settings/analytics");
		const bad = redirectList().filter((r) => !/^\//.test(r.from) || !(/^\//.test(r.to) || /^https?:/.test(r.to)) || r.from === r.to || (!r.auto && redirectShut(r.from)));
		bad.push(...(D.redirects || []).filter((r) => has(r.from) !== has(r.to)).map((r) => ({ from: has(r.from) ? `${r.from} → (порожньо)` : `(порожньо) → ${r.to}` }))); // недописаних у redirectList немає: на сайт вони не йдуть
		add("SEO", bad.length ? "warn" : "ok", bad.length ? `Некоректні редіректи: ${list(bad.map((r) => r.from))}` : `Редіректи в порядку (${redirectList().length})`, "#/settings/redirects");

		/* --- AEO --- */
		if (base) check("AEO", docs.filter((d) => !d.doc.querySelector('script[type="application/ld+json"]')).map(nm), "Структуровані дані (JSON-LD) є на всіх сторінках", "Немає JSON-LD", "#/settings/general", "error");
		check("AEO", products.filter((p) => !imgSrc(p.image)).map((p) => p.title), "У всіх товарів є фото для розмітки Product", "Товари без фото (Google не покаже розширений сніпет)", "#/content/products", "error");
		check("AEO", products.filter((p) => priceOf(p).price == null).map((p) => p.title), "У всіх товарів є ціна для розмітки Product", "Товари без ціни (Google не покаже розширений сніпет)", "#/content/products");
		check("AEO", products.filter((p) => mdText(p.description).length < 80).map((p) => p.title), "Описи товарів змістовні (80+ символів)", "Короткі описи товарів", "#/content/products");
		// бренд і поля, які щось означають для Google (номер виробника, штрихкод, до чого підходить)
		for (const f of attrFields().filter((x) => x.slug === "brand" || ["mpn", "gtin", "vehicle", "product"].includes(x.site.role)))
			check("AEO", products.filter((p) => !has(p[f.slug])).map((p) => p.title), `У товарів заповнено «${fieldLabel(f)}»`, `Товари без «${fieldLabel(f)}»`, "#/content/products");
		check("AEO", products.filter((p) => !has(condOf(p))).map((p) => p.title), "Стан товару вказано", "Не вказано стан товарів (нове / б/в)", "#/settings/seo");
		const pf = products.filter((p) => prodFaq(p).length).length + pages.filter((p) => pageFaq(p.blocks).length).length;
		add("AEO", pf ? "ok" : "warn", pf ? `Є сторінки з питаннями й відповідями: ${pf}` : "Немає жодного блока «Питання й відповіді»: це головне джерело цитат для AI", "#/content/pages");
		add("AEO", S.llms !== false ? "ok" : "warn", S.llms !== false ? "Створюється llms.txt" : "llms.txt вимкнено", "#/settings/ai");
		const botsSet = Object.values(S.aiBots || {}).filter(Boolean).length;
		add("AEO", botsSet ? "ok" : "warn", botsSet ? `Правила для AI-ботів задано (${botsSet})` : "Для AI-ботів у robots.txt правил немає", "#/settings/ai");
		const feed = files.some(([p]) => p === "feed.xml");
		add("AEO", feed ? "ok" : "warn", feed ? "Створюється фід товарів feed.xml" : S.feed === false ? "Фід товарів вимкнено" : !base ? "Фіду товарів немає: не вказано URL сайту" : "Фіду товарів немає: потрібен опублікований товар із ціною", S.feed === false ? "#/settings/ai" : base ? "#/content/products" : "#/settings/general");
		add("AEO", S.advancedRobots !== false ? "ok" : "warn", S.advancedRobots !== false ? "Дозволено великі превʼю й повні сніпети" : "Розширені дозволи для сніпетів вимкнено", "#/settings/seo");

		/* --- GEO --- */
		add("GEO", has(b.name || D.site.title) ? "ok" : "error", has(b.name || D.site.title) ? "Є назва організації" : "Немає назви організації", "#/settings/business");
		add("GEO", has(b.phone) ? "ok" : "warn", has(b.phone) ? "Вказано телефон" : "Не вказано телефон", "#/settings/business");
		add("GEO", has(b.email) ? "ok" : "warn", has(b.email) ? "Вказано e-mail" : "Не вказано e-mail", "#/settings/business");
		add("GEO", has(b.city) && has(b.street) ? "ok" : "warn", has(b.city) && has(b.street) ? "Вказано адресу" : "Немає повної адреси (місто й вулиця)", "#/settings/business");
		const geo = !!orgLD().geo; // те, що справді піде в розмітку
		add("GEO", geo ? "ok" : "warn", geo ? "Задано координати" : has(b.lat) && has(b.lng) ? "Координат не розпізнано: потрібні числа, як 50.4501 і 30.5234" : "Немає координат (широта й довгота)", "#/settings/business");
		add("GEO", hoursSpec(b.hours).length && !hoursProblems(b.hours).length ? "ok" : "warn", hoursSpec(b.hours).length && !hoursProblems(b.hours).length ? "Години роботи розпізнано" : hoursProblems(b.hours).length ? "Години роботи записано в нерозпізнаному форматі" : "Не вказано години роботи", "#/settings/business");
		add("GEO", lines(b.areaServed).length ? "ok" : "warn", lines(b.areaServed).length ? "Вказано регіон обслуговування" : "Не вказано регіон обслуговування", "#/settings/business");
		const profiles = [...Object.values(D.site.social || {}), ...lines(b.sameAs)].filter((u) => { try { const x = new URL(u); return x.pathname.replace(/\//g, "").length > 0; } catch { return false; } });
		add("GEO", profiles.length ? "ok" : "warn", profiles.length ? `Профілі для sameAs: ${profiles.length}` : "Немає реальних посилань на профілі (соцмережі, OLX, Google Business)", "#/settings/social");
		add("GEO", has(b.type) ? "ok" : "warn", has(b.type) ? `Тип організації: ${b.type}` : "Тип організації визначається автоматично", "#/settings/business");
		add("GEO", pages.some((p) => pageKind(p) === "contact") ? "ok" : "warn", pages.some((p) => pageKind(p) === "contact") ? "Є сторінка контактів" : "Немає сторінки контактів. Якщо вона є, оберіть у її редакторі: SEO → «Вид сторінки» → «Контакти»", "#/content/pages");
		add("GEO", has(b.priceRange) ? "ok" : "warn", has(b.priceRange) ? "Вказано ціновий діапазон" : "Не вказано ціновий діапазон", "#/settings/business");
		add("GEO", cats.length ? "ok" : "warn", cats.length ? `Категорії каталогу: ${cats.length}` : "Немає категорій каталогу", "#/content/product_categories");
		return items;
	}
	const AREA_NAME = { SEO: "SEO — пошукова оптимізація", AEO: "AEO — відповіді та цитування (Google, AI)", GEO: "GEO — локальна присутність та сутність бренду" };
	function viewAudit() {
		const items = seoAudit();
		const areas = ["SEO", "AEO", "GEO"].map((k) => { const l = items.filter((x) => x.area === k); const ok = l.filter((x) => x.level === "ok").length; return { k, l, ok, score: l.length ? Math.round((100 * ok) / l.length) : 0 }; });
		const tone = (n) => (n >= 80 ? "badge-success" : n >= 50 ? "badge-warning" : "badge-danger");
		const order = { error: 0, warn: 1, ok: 2 };
		return `${settingsHead("SEO-аудит", "Перевірка згенерованого сайту: заголовки, описи, розмітка, локація й AI-готовність", false)}
			<div class="btn-row" style="margin-bottom:16px"><button class="btn btn-sm" data-act="run" ${pick(() => { rerender(); return CANCEL; })}>${ic("refresh", "i-sm")} Перевірити знову</button></div>
			<div class="two-col" style="grid-template-columns:repeat(3,1fr);margin-bottom:18px">${areas.map((a) => `<div class="panel" style="margin:0;padding-inline:8px;text-align:center"><div class="faint" style="font-size:12.5px">${a.k}</div><div style="font-size:30px;font-weight:600;margin:6px 0"><span class="badge ${tone(a.score)}" style="font-size:22px;padding:4px 14px">${a.score}%</span></div><div class="faint" style="font-size:12px">виконано ${a.ok} з ${a.l.length}</div></div>`).join("")}</div>
			${areas.map((a) => `<div class="card" style="margin-bottom:16px"><div class="card-head">${AREA_NAME[a.k]}</div>
				${[...a.l].sort((x, y) => order[x.level] - order[y.level]).map((x) => x.level === "ok" ? `<div class="issue" style="cursor:default">${ic("checkCircle", "i-sm")}<span class="muted">${esc(x.msg)}</span></div>` : `<a class="issue ${x.level}" href="${esc(x.href || "#")}">${ic(x.level === "error" ? "alert" : "info", "i-sm")}<span>${esc(x.msg)}</span></a>`).join("")}</div>`).join("")}`;
	}

	function viewSettings() {
		return `<div class="page page-narrow"><div class="page-head"><h1>Налаштування</h1></div>
			${SETTINGS.map(([g, items]) => `<div class="set-group">${g}</div><div class="set-list">${items.map(([id, icon, t, d]) => `<a class="set-item" href="#/settings/${id}">${ic(icon, "faint")}<div class="grow"><b>${t}</b><small>${d}</small></div>${ic("chevR", "i-sm faint")}</a>`).join("")}</div>`).join("")}
		</div>`;
	}

	function viewSettingsPage(id) {
		HOT = [];
		const S2 = {
			general: () => `${settingsHead("Загальні налаштування", "Ідентичність сайту, логотип, favicon та налаштування читання")}
				<div class="panel"><h3>Ідентичність сайту</h3>
					<div class="field"><label>Назва сайту</label><input class="input" value="${esc(D.site.title)}" ${bind(D.site, "title")}><div class="hint">Назва вашого сайту, що використовується в заголовку та метаданих</div></div>
					<div class="field"><label>Слоган</label><input class="input" value="${esc(D.site.tagline)}" ${bind(D.site, "tagline")}><div class="hint">Короткий опис вашого сайту</div></div>
					<div class="field"><label>URL сайту</label><input class="input mono-input" placeholder="https://shop.example.com" value="${esc(D.site.url)}" ${bind(D.site, "url", { after: liveLink })}>${warnHot(() => (has(D.site.url) && !siteBase() ? "Адреса має починатися з «https://»: доти на сайті немає canonical, sitemap.xml і розмітки для Google" : ""), "data-url-bad")}<div class="hint">Публічна адреса сайту: для sitemap.xml, canonical і абсолютних URL у метаданих</div></div>
					<div class="two-col"><div class="field" data-drop="one"><label>Логотип</label><div class="btn-row"><div class="logo-box">${D.site.logo ? `<img src="${esc(D.site.logo)}" alt="">` : ""}</div><div style="display:grid;gap:6px"><button class="btn btn-sm" data-act="media-picker" ${pick((src) => setLogo(src))}>Змінити логотип</button><button class="btn btn-sm btn-danger" data-act="run" ${pick(() => setLogo(null))}>Видалити</button></div></div>
						<div class="hint">${D.site.logo && D.site.logo !== D.site.logoSource && D.site.logoSize ? `Зменшено до ${esc(D.site.logoSize.width)}×${esc(D.site.logoSize.height)} (з <span class="tag">${esc(D.site.logoSource)}</span>). ` : ""}Растровий логотип при виборі вписується в ${LOGO_BOX.join("×")} px (WebP). SVG лишається як є.</div></div>
					<div class="field" data-drop="one"><label>Favicon</label><div class="btn-row"><div class="logo-box" style="width:56px;height:56px">${D.site.favicon || D.site.logo ? `<img src="${esc(D.site.favicon || D.site.logo)}" alt="">` : ""}</div><div style="display:grid;gap:6px"><button class="btn btn-sm" data-act="media-picker" ${pick((src) => setFavicon(src))}>Змінити favicon</button><button class="btn btn-sm btn-danger" data-act="run" ${pick(() => setFavicon(null))}>Видалити</button></div></div>
						<div class="hint">${iconSet() ? `Іконки: ${ICON_SIZES.map((n) => `<a class="tag" href="${esc(D.site.icons[n])}" target="_blank" title="${esc(D.site.icons[n])}"><img src="${esc(D.site.icons[n])}" alt="" style="width:14px;height:14px;vertical-align:-2px;margin-inline-end:4px">${n}</a>`).join(" ")}` : iconSource() ? "Іконок ще немає." : ""}
						${iconSource() && Store.canWrite ? `<button type="button" class="btn btn-ghost btn-sm" data-act="run" ${pick(() => { refreshIcons(true).then((done) => { rerenderSoon(); if (done) toast("Іконки оновлено"); }); })}>${iconSet() ? "Перестворити" : "Створити"} іконки</button>` : ""}
						<br>PNG 32 (вкладка), 180 (iPhone), 192 і 512 (manifest.json) створюються з favicon, а без нього — з логотипа.</div></div></div>
				</div>
				<div class="panel"><h3>Читання</h3>
					<div class="field"><label>Записів на сторінку</label><select class="select" style="max-width:140px" ${bind(rd(), "perPage", { map: Number, after: () => (S.pageSize = 0) })}>${PER_PAGE.map((n) => `<option value="${n}" ${reading().perPage === n ? "selected" : ""}>${n}</option>`).join("")}</select><div class="hint">Типова кількість рядків у списках адмінки (сторінки, товари, категорії). У самому списку її можна змінити для поточного перегляду.</div></div>
					<div class="field"><label>Формат дати</label><input class="input mono-input" value="${esc(D.site.reading?.dateFormat ?? "")}" placeholder="${READ_DEF.dateFormat}" style="max-width:260px" ${bind(rd(), "dateFormat", { after: () => readingExample() })}><div class="hint">Токени: <span class="tag">yyyy</span> <span class="tag">MMMM</span> <span class="tag">MMM</span> <span class="tag">MM</span> <span class="tag">dd</span> <span class="tag">d</span> <span class="tag">HH</span> <span class="tag">mm</span>; текст у 'лапках'. Приклад: <b id="rd-example"></b></div></div>
					<div class="field"><label>Часовий пояс</label><input class="input" list="tz-list" value="${esc(D.site.reading?.timezone ?? "")}" placeholder="Часовий пояс браузера" style="max-width:260px" ${bind(rd(), "timezone", { after: () => readingExample() })}><datalist id="tz-list">${(Intl.supportedValuesOf ? Intl.supportedValuesOf("timeZone") : []).map((z) => `<option value="${z}">`).join("")}</datalist><div class="hint" id="rd-tz">Ідентифікатор IANA (напр., Europe/Kyiv). Порожньо — часовий пояс браузера.</div></div></div>`,
			social: () => { const N = (D.site.social ??= {}); return `${settingsHead("Соціальні посилання", "Посилання на профілі в соцмережах")}
				<div class="panel">${[["facebook", "Facebook"], ["instagram", "Instagram"], ["youtube", "YouTube"], ["x", "X (Twitter)"], ["linkedin", "LinkedIn"], ["github", "GitHub"], ["telegram", "Telegram"], ["tiktok", "TikTok"]].map(([k, l]) => `<div class="field"><label>${l}</label><input class="input mono-input" value="${esc(N[k] || "")}" placeholder="https://" ${bind(N, k)}></div>`).join("")}</div>`; },
			crm: () => `${settingsHead("CRM і замовлення", "Адреса CRM і API, куди кошик надсилає замовлення")}
				<div class="panel"><div class="field"><label>Адреса CRM</label><input class="input mono-input" placeholder="https://crm.example.com" value="${esc(D.site.crmUrl)}" ${bind(D.site, "crmUrl", { after: () => CRM.reset() })}><div class="hint">Відкривається за пунктом «CRM» у меню зліва. Замовлення приходять туди, а не в адмінку.${hot("span", () => (D.site.crmUrl ? "" : " Порожньо — береться адреса з API замовлень."))}</div></div>
				${hot("div", () => { const at = (u) => String(u || "").trim().replace(/\/+$/, "").toLowerCase(), same = crmUrl() && Sites.list.find((s) => dataKey(s.github) !== Sites.key && at(s.crm) === at(crmUrl())); return same ? `<div class="notice"><div><b>Цю саму CRM використовує «${esc(Sites.name(same))}»</b>Склад і замовлення в CRM спільні, без поділу на сайти. «ID товару в CRM» у різних сайтів не мають збігатися, інакше один сайт перезапише назву й ціну товару іншого.</div></div>` : ""; }, "data-crm-same")}
				<div class="field" style="margin:0"><label>Адреса API замовлень</label><input class="input mono-input" value="${esc(D.site.orderApiUrl)}" ${bind(D.site, "orderApiUrl", { after: () => CRM.reset() })}>${warnHot(() => upper(apiProblem()?.msg || ""), "data-api-bad")}<div class="hint">Повна URL-адреса, на яку кошик надсилає замовлення (POST). Форма зв'язку шле повідомлення сюди ж, на сусідню адресу <span class="tag">…/contact</span>. Адреса самого сайту має бути в <span class="tag">PUBLIC_ORIGINS</span> (crm-public, wrangler.toml), інакше браузер замовлення не надішле.</div></div>
				<div class="field" style="margin:16px 0 0"><label>Курс USD, грн за $1</label><input class="input mono-input" style="max-width:200px" inputmode="decimal" placeholder="напр. 41,5" value="${esc(D.site.usdRate ?? "")}" ${bind(D.site, "usdRate", { after: () => { const el = document.getElementById("usd-example"); if (el) el.textContent = usdExample(); } })}><div class="hint"><b id="usd-example">${esc(usdExample())}</b> CRM рахує лише в гривнях: за цим курсом ціна товарів у USD іде в «Склад» CRM і в замовлення з кошика, а на сайті лишається в доларах. Змінили курс — збережіть (ціни в CRM оновляться самі) й опублікуйте сайт, щоб його взяв і кошик.</div></div>
				<div class="field" style="margin:16px 0 0"><label>Turnstile: site key</label><input class="input mono-input" placeholder="0x4AAAAAAA…" value="${esc(D.site.turnstileSiteKey || "")}" ${bind(D.site, "turnstileSiteKey")}><div class="hint">Захист кошика й форми зв'язку від ботів (Cloudflare Turnstile). Публічний ключ віджета; секрет — <span class="tag">wrangler secret put TURNSTILE_SECRET</span> у crm-public. Порожньо — без перевірки.</div></div></div>
				<div class="panel"><h3>Склад CRM: синхронізація товарів</h3>
					<div class="field"><label>Токен синхронізації</label><input class="input mono-input" type="password" autocomplete="off" spellcheck="false" placeholder="значення секрету CATALOG_TOKEN" value="${esc(crmAuth.token)}" ${bind(crmAuth, "token", { store: false })}><div class="hint">Зберігається лише в цьому браузері (<span class="tag">localStorage</span>), у base.json, експорт і ревізії не потрапляє. Секрет <span class="tag">CATALOG_TOKEN</span> задає власник: <span class="tag">wrangler secret put CATALOG_TOKEN</span> у crm-public. Порожньо — склад працює лише коли адмінку відкрито в CRM (вхід Cloudflare Access).</div></div>
					${hot("div", () => esc(crmModeText()), 'class="hint" style="margin-bottom:10px" id="crm-mode"')}
					<div class="btn-row"><button class="btn btn-sm" data-act="crm-check">Перевірити</button><span class="hint" id="crm-check" style="margin:0"></span></div>
					<div class="hint">Каталог: ${hot("span", () => esc(CRM.url() || "—"), 'class="mono"')}. Назва й ціна (у гривнях) ідуть з адмінки в CRM, а залишок, мінімум і облік живуть у CRM і визначають «В наявності». Кнопка «Синхронізувати з CRM» — у списку товарів.</div></div>`,
			checkout: viewCheckout,
			features: viewFeatures,

		};
		return `<div class="page page-narrow">${([S2, SETTINGS_VIEWS].find((x) => Object.hasOwn(x, id))?.[id] || viewNotFound)()}</div>`;
	}
	/** Функції магазину (FEATURES у generator.js): вимикачі пишуть site.features. */
	function viewFeatures() {
		const F = (D.site.features ??= {});
		return `${settingsHead("Функції магазину", "Що вміє сайт, крім каталогу й кошика: пошук, бажане, порівняння, швидкий перегляд")}
			${FEATURES.map(([title, list], i) => `<div class="panel"><h3>${esc(title)}</h3>${list.map(([k, on, name, hint]) => sfSw(esc(name), F, k, on, esc(hint))).join("")}${i ? "" : `<div class="field" style="margin:0"><label for="f-new-days">Позначка «${esc(siteText("newBadge"))}», днів після публікації</label><input class="input" id="f-new-days" type="number" min="0" max="365" step="1" placeholder="0 — не показувати" style="max-width:200px" value="${esc(F.newDays ?? "")}" ${bind(F, "newDays", { map: (v) => Math.max(0, Math.floor(Number(v)) || 0) || null })}><div class="hint">Стільки днів новий товар матиме позначку на фото. Далі вона зникає сама.</div></div>`}</div>`).join("")}
			<div class="panel"><h3>Де решта</h3><div class="hint">Кінець акції й власна позначка на фото — у картці товару. Смуга «До безкоштовної доставки ще…» — у <a href="#/settings/checkout">«Доставці й оплаті»</a>. Тексти кнопок — у <a href="#/settings/texts">«Написах сайту»</a>. Після змін збережіть і натисніть «Опублікувати сайт».</div></div>`;
	}

	const DELIVERY_FIELDS = { city: "місто", address: "адреса", street: "вулиця", building: "будинок", flat: "квартира" };
	const checkoutDefaults = () => ({
		delivery: [
			{ id: "np-branch", type: "np_branch", label: "Нова Пошта — відділення", note: "Вартість — за тарифами перевізника", enabled: true },
			{ id: "np-postomat", type: "np_postomat", label: "Нова Пошта — поштомат", note: "", enabled: true },
			{ id: "np-courier", type: "np_courier", label: "Кур'єр Нової Пошти", note: "Доставка за адресою", enabled: true },
			{ id: "pickup", type: "pickup", label: "Самовивіз", note: "", enabled: false },
			{ id: "delivery", type: "carrier", label: "Delivery — склад", note: "Для великих вантажів, вартість — за тарифами перевізника", enabled: false },
		],
		payment: [
			{ id: "cod", label: "Накладений платіж", note: "Оплата при отриманні, комісія — за тарифами перевізника", when: "delivery", enabled: true },
			{ id: "store", label: "Оплата в магазині", note: "Коли забиратимете замовлення", when: "pickup", enabled: true },
			{ id: "card", label: "Передоплата на карту", note: "Реквізити надішлемо після підтвердження замовлення", enabled: true },
		],
		paymentDefault: "cod",
	});

	function viewCheckout() {
		const C = (D.site.checkout ??= {}), DL = (C.delivery ??= []), PL = (C.payment ??= []);
		const move = (list, i, d) => { const j = i + d; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; };
		const row = (list, x, i, kind) => `<div style="border:1px solid var(--border);border-radius:10px;padding:10px 12px;margin-bottom:8px">
			<div class="way-row">
				<span title="Показувати в кошику">${sw(x.enabled !== false, `aria-label="Показувати в кошику: ${esc(x.label)}" ${bind(x, "enabled")}`)}</span>
				<input class="input" placeholder="Назва, яку бачить покупець" value="${esc(x.label)}" ${bind(x, "label")}>
				${kind === "delivery" ? `<select class="select" title="Які поля питати в покупця" ${bind(x, "type")}>${DELIVERY_TYPES.map(([v, t]) => `<option value="${v}" ${deliveryType(x.type)[0] === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>` : `<select class="select" title="Для якої доставки показувати" aria-label="Для якої доставки: ${esc(x.label)}" ${bind(x, "when")}>${[["", "Будь-яка доставка"], ["delivery", "Лише з доставкою"], ["np", "Лише Нова Пошта"], ["pickup", "Лише самовивіз"]].map(([v, t]) => `<option value="${v}" ${(x.when || "") === v ? "selected" : ""}>${t}</option>`).join("")}</select>`}
				<button class="btn btn-ghost btn-sm btn-icon" title="Вище" data-act="run" ${pick(() => move(list, i, -1))} ${i ? "" : "disabled"}>${ic("arrowUp", "i-sm")}</button>
				<button class="btn btn-ghost btn-sm btn-icon" title="Нижче" data-act="run" ${pick(() => move(list, i, 1))} ${i < list.length - 1 ? "" : "disabled"}>${ic("arrowDown", "i-sm")}</button>
				<button class="btn btn-ghost btn-sm btn-icon" title="Видалити" data-act="run" ${pick(() => list.splice(i, 1))}>${ic("x", "i-sm")}</button>
			</div>
			<input class="input" style="margin-top:8px" placeholder="Пояснення під назвою (необов'язково): ціна, терміни, комісія" value="${esc(x.note)}" ${bind(x, "note")}>
			${warnHot(() => (x.enabled !== false && !has(x.label) ? "Без назви цього способу в кошику не буде: впишіть, як його бачитиме покупець" : ""), "data-way-bad")}
		</div>`;
		// Типові способи, яких тут ще немає, — однією кнопкою: з назвою, поясненням і типом
		const quick = (list, kind, key) => checkoutDefaults()[kind].filter((x) => !list.some((y) => y[key] === x[key]))
			.map((x) => `<button class="btn btn-sm" data-act="run" ${pick(() => list.push({ ...x, enabled: true }))}>${ic("plus", "i-sm")} ${esc(x.label)}</button>`).join("");
		const fill = !DL.length && !PL.length ? `<div class="btn-row" style="margin-bottom:12px"><button class="btn btn-sm" data-act="run" ${pick(() => Object.assign(C, checkoutDefaults()))}>${ic("plus", "i-sm")} Заповнити типовими (Нова Пошта, кур'єр, накладений платіж, карта, оплата в магазині)</button></div>` : "";
		const types = DELIVERY_TYPES.map(([, t, f, bl]) => `<span class="tag">${esc(t)}</span> — ${f.length ? f.map((k) => (k === "branch" ? esc(siteText(bl).toLowerCase()) : DELIVERY_FIELDS[k])).join(", ") : "без полів"}`).join("<br>");
		const freeExample = () => freeFrom() ? `Безкоштовно від ${price(freeFrom(), "UAH")}.` : has(C.freeFrom) ? "Це не сума: впишіть число, наприклад 2000. Зараз кошик безкоштовної доставки не показує." : "";
		return `${settingsHead("Доставка й оплата", "Способи доставки й оплати, які покупець обирає в кошику")}
			${fill}
			<div class="panel"><h3>Доставка</h3>
				${sfIn("Заголовок у кошику", C, "deliveryHeading", { ph: siteText("delivery"), max: 320 })}
				${DL.map((x, i) => row(DL, x, i, "delivery")).join("")}
				<div class="btn-row">${fill ? "" : quick(DL, "delivery", "type")}<button class="btn btn-sm" data-act="run" ${pick(() => DL.push({ id: "d-" + randHex(6), type: "np_branch", label: "", note: "", enabled: true }))}>${ic("plus", "i-sm")} Додати спосіб доставки</button></div>
				<div class="hint" style="margin-top:10px">Тип визначає, що кошик питає в покупця:<br>${types}</div>
				<div class="hint">Поштомат: Нова Пошта не приймає туди великі посилки й накладений платіж. Кошик не дасть його обрати, коли там є товар із позначкою «Не вміщується в поштомат», а разом із поштоматом — накладений платіж.</div>
				<div class="field" style="margin:16px 0 0"><label for="f-free-from">Безкоштовна доставка від, грн</label><input class="input" id="f-free-from" inputmode="decimal" style="max-width:200px" placeholder="напр. 2000" value="${esc(C.freeFrom ?? "")}" ${bind(C, "freeFrom")}><div class="hint">${hot("b", freeExample, 'id="free-example"')} Кошик покаже, скільки лишилося докупити, а в примітці до замовлення буде «Безкоштовна доставка». Порожньо — не показувати.</div></div></div>
			<div class="panel"><h3>Оплата</h3>
				${sfIn("Заголовок у кошику", C, "paymentHeading", { ph: siteText("payment"), max: 320 })}
				${PL.map((x, i) => row(PL, x, i, "payment")).join("")}
				<div class="btn-row">${fill ? "" : quick(PL, "payment", "id")}<button class="btn btn-sm" data-act="run" ${pick(() => PL.push({ id: "p-" + randHex(6), label: "", note: "", when: "", enabled: true }))}>${ic("plus", "i-sm")} Додати спосіб оплати</button></div>
				<div class="hint" style="margin-top:10px">Накладений платіж — «Лише з доставкою» (або «Лише Нова Пошта», коли інший перевізник везе за передоплатою), а для самовивозу додайте «Оплату в магазині»: кошик покаже кожен спосіб там, де він діє.</div>
				<div style="margin-top:14px">${sfSel("Обрано одразу", C, "paymentDefault", () => [["", "Нічого — покупець обирає сам"], ...PL.filter((x) => x.enabled !== false && x.label).map((x) => [x.id, x.label])], { max: 320, hint: "Цей спосіб уже позначено, коли покупець відкриває кошик. Для поштомата накладений платіж не діє: там покупець обирає інший. Для самовивозу, якщо типовий спосіб не для нього, позначається «Лише самовивіз»." })}</div></div>
			<div class="panel"><h3>Форма Нової Пошти</h3>
				${sfSw("Підказувати міста, відділення й вулиці", C, "npDirectory", true, "Для типів «Нова Пошта» покупець обирає місто, відділення, поштомат або вулицю зі списку. Вимкнено або довідник не відповідає — ті самі поля заповнюють вручну.")}
				${sfIn("Адреса довідника", C, "npApiUrl", { mono: true, ph: npUrl() || "https://…/api/public/np", hint: "Порожньо — береться з «Адреси API замовлень»: <span class=\"tag\">…/order</span> → <span class=\"tag\">…/np</span>. Ключ Нової Пошти не потрібен." })}</div>
			<div class="panel"><h3>Що отримує CRM</h3>
				${sfSw("Надсилати окремими полями <span class=\"tag\">delivery</span> і <span class=\"tag\">payment</span>", C, "separateFields", true, "Доставка й оплата завжди дописуються текстом у <span class=\"tag\">notes</span> замовлення. Вимкніть окремі поля, якщо API замовлень відхиляє невідомі поля.")}
				<div class="hint">Якщо жодного способу не ввімкнено, кошик виглядає як раніше. Вимкнений перемикач ховає спосіб з кошика, не видаляючи його. Після змін збережіть і натисніть «Опублікувати сайт».</div></div>`;
	}

	return { viewSettings, viewSettingsPage, seoAudit };
}
