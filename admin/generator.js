/*
 * generator.js — генератор сайту: дані + тема → файли. Про адмінку нічого не знає; адмінка (index.html) лише викликає його.
 *
 *   import { generateSite } from "./generator.js";
 *   const files = generateSite(data, theme);         // [["index.html", "<!doctype html>…"], ["robots.txt", "…"], …]
 *
 * data  — вміст сайту, base.json: site (налаштування), pages, products, categories, menus, media, theme (кольори, шрифти), redirects.
 * theme — оформлення, components.json: blocks (HTML-шаблони блоків), styles, layerOrder.
 * Обидва лише читаються. Картинки media/ генератор не копіює: на них є посилання в готових файлах.
 *
 * HTML кожного блоку теми — шаблон: генератор бере його розмітку й підставляє поля блоку сторінки
 * (тексти, картинки, посилання, повторювані елементи). Посилання й шляхи до media/ у сторінках відносні,
 * тож теку можна залити на будь-який хостинг.
 *
 * createGenerator(data, theme) повертає ще й частини для адмінки (превʼю, SEO, перевірки): вони читають data і theme
 * щоразу наново, тож бачать правки. Потрібен DOM браузера (document, DOMParser).
 *
 * Правиш шаблон — перевір, що саме змінилося на сайті: node tests/generator.mjs
 */
import { BlockStyles, cssFault } from "./blocks-css.js";
import { TRANSLATIONS } from "./site-texts.js";
import { MORE_BLOCKS, MORE_CSS, MORE_RUNTIME, moreBlocks } from "./more-blocks.js";
import { templateOf } from "./templates.js";
export { MORE_BLOCKS };

/* ================= Без даних сайту: функції й сталі ================= */
/** «/znyzhka-50%» — звичайне посилання, а decodeURIComponent на такому «%» падає: тоді рядок лишається як є. */
export const decodeSafe = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
export const esc = (s) =>
	String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const nowISO = () => new Date().toISOString();
const TR = { а: "a", б: "b", в: "v", г: "h", ґ: "g", д: "d", е: "e", є: "ie", ж: "zh", з: "z", и: "y", і: "i", ї: "i", й: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ь: "", ю: "iu", я: "ia", "'": "", "’": "", "ʼ": "", "`": "",
	ё: "e", ъ: "", ы: "y", э: "e", ў: "u", ł: "l", ß: "ss", ä: "ae", ö: "oe", ü: "ue", ø: "o", æ: "ae", œ: "oe", đ: "d" }; // сайт буває й російською, польською, німецькою
/** Назва → адреса. Літера, якої немає в TR, лишається без значка («ż» → «z»), а не зникає: інакше «Żółta» дала б «ta». */
export const slugify = (s) => [...String(s || "").normalize("NFC").toLowerCase()].map((c) => TR[c] ?? c.normalize("NFD").replace(/\p{M}+/gu, "")).join("").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
export const live = (arr) => arr.filter((x) => !x.deleted);
/** HTML-опис (YML) → текст із абзацами через порожній рядок, як у полі «Опис».
 *  Файл може бути чужий: DOMParser створює неактивний документ — скрипти й onerror не виконуються, картинки не вантажаться. */
export function htmlToText(html) {
	const { body } = new DOMParser().parseFromString("<body>" + String(html || "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h\d)>/gi, "\n\n").replace(/<\/(td|th|dt)>/gi, " ").replace(/<\/(tr|dd)>/gi, "\n"), "text/html"); // клітинки таблиці інакше злиплися б в одне слово
	body.querySelectorAll("script, style").forEach((el) => el.remove());
	return body.textContent.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
export const ICON_SIZES = [32, 180, 192, 512];
export const isSvg = (src) => /\.svg(?:[?#]|$)/i.test(String(src || ""));
/** Готові набори шрифтів (системні, без завантаження) для тексту, заголовків і меню. */
export const FONT_STACKS = {
	sans: ["Системний без засічок", "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"],
	serif: ["Системний із засічками", "ui-serif, Georgia, 'Times New Roman', serif"],
	humanist: ["Гуманістичний (Segoe, Ubuntu, Calibri)", "Seravek, 'Gill Sans Nova', Ubuntu, Calibri, 'DejaVu Sans', sans-serif"],
	geometric: ["Геометричний (Avenir, Montserrat)", "Avenir, Montserrat, Corbel, 'URW Gothic', sans-serif"],
	rounded: ["Заокруглений", "ui-rounded, 'Hiragino Maru Gothic ProN', Quicksand, Comfortaa, Manjari, 'Arial Rounded MT', Calibri, sans-serif"],
	book: ["Класичний книжковий (Palatino)", "'Iowan Old Style', 'Palatino Linotype', 'URW Palladio L', P052, serif"],
	transitional: ["Перехідна антиква (Charter, Cambria)", "Charter, 'Bitstream Charter', 'Sitka Text', Cambria, serif"],
	mono: ["Моноширинний", "ui-monospace, 'Cascadia Code', 'Source Code Pro', Menlo, Consolas, 'DejaVu Sans Mono', monospace"],
};

/* ---------- Написи сайту ----------
 * Усе, що сайт каже відвідувачу сам, а не з блоків сторінок. Свої — у data.site.texts[ключ], порожньо — типовий звідси.
 * [розділ, [[ключ, типовий текст, пояснення для адмінки], …]]. {слово} — підстановка, її можна переставити.
 * Новий напис у шаблоні — рядок тут і T("ключ") там; жодного тексту для відвідувача просто в коді. */
export const SITE_TEXTS = [
	["Каталог і товар", [
		["home", "Головна", "Перший пункт хлібних крихт"], ["catalog", "Каталог"], ["allProducts", "Усі товари", "Заголовок на сторінці каталогу"],
		["products", "Товари", "Заголовок на автоматичній головній і в llms.txt"], ["backToCatalog", "← Каталог"],
		["addToCart", "Додати в кошик"], ["inCart", "✓ У кошику", "Кнопка одразу після натискання"], ["details", "Детальніше"],
		["price", "Ціна"], ["oldPrice", "Стара ціна"], ["sku", "Артикул"],
		["inStock", "В наявності"], ["outOfStock", "Немає в наявності"],
		["chooseOption", "Обрати розмір", "Кнопка в каталозі, коли в товарі є вибір: веде на сторінку товару"], ["pickOption", "Спершу оберіть розмір.", "Натиснули «Додати в кошик», нічого не обравши"],
		["priceFrom", "від {price}", "Ціна товару, розміри якого коштують по-різному"], ["priceAsk", "Ціну уточнюйте", "Замість ціни в товарі, де її не вписано"], ["askPrice", "Уточнити ціну", "Кнопка замість «Додати в кошик» у товарі без ціни: веде в контакти"], ["sizeChart", "Таблиця розмірів"], ["otherColors", "Інші кольори", "Для читачів екрана: перехід між кольорами однієї моделі"],
		["condNew", "Нове", "Так на сайті зветься стан «Нове»"], ["condUsed", "Б/в", "Так на сайті зветься стан «Б/в»"], ["condRefurbished", "Відновлене", "Так на сайті зветься стан «Відновлене»"],
		["productFaq", "Питання й відповіді"],
		["noCategories", "Категорій поки немає."], ["noProducts", "Товарів поки немає."], ["emptyCategory", "У цій категорії поки немає товарів."],
	]],
	["Фільтри каталогу", [
		["filters", "Фільтри", "Для читачів екрана"], ["filterFound", "Знайдено: {n}", "{n} — кількість товарів"], ["filterReset", "Скинути фільтри"], ["filterNone", "За цими фільтрами товарів немає."],
		["searchLabel", "Пошук товарів", "Поле пошуку в каталозі"], ["searchNone", "Нічого не знайдено. Спробуйте інше слово."],
		["sortLabel", "Сортування", "Для читачів екрана"], ["sortDefault", "Звичайний порядок"], ["sortCheap", "Спочатку дешевші"], ["sortDear", "Спочатку дорожчі"],
		["pagination", "Сторінки каталогу", "Для читачів екрана: номери сторінок довгого каталогу"], ["pageNumber", "Сторінка {n}", "Друга й далі сторінки каталогу: заголовок і хлібні крихти"], ["pagePrev", "Назад"], ["pageNext", "Далі"],
		["catalogLoading", "Завантажуємо всі товари…", "Пошук чи фільтр у каталозі на кілька сторінок"], ["catalogError", "Не вдалося завантажити всі товари. Перевірте інтернет і спробуйте ще раз."],
	]],
	["Фото", [
		["noPhoto", "Без фото"], ["photoWord", "Фото", "«Фото 1», «Фото 2» — для читачів екрана"], ["photoViewer", "Фото товару"], ["openPhoto", "Відкрити фото на весь екран"],
		["prevPhoto", "Попереднє фото"], ["nextPhoto", "Наступне фото"], ["close", "Закрити"],
	]],
	["Ціна", [
		["priceFormat", "{currency}{price}", "Вигляд ціни: {currency}{price} — ₴5 500, {price} {currency} — 5 500 ₴"],
		["curUAH", "₴", "Знак гривні: ₴ або грн"], ["curUSD", "$"], ["curEUR", "€"], ["curPLN", "zł"],
	]],
	["Шапка, підвал і службові сторінки", [
		["cart", "Кошик"], ["menu", "Меню"], ["mainMenu", "Головне меню"], ["breadcrumbs", "Хлібні крихти"], ["skipLink", "Перейти до вмісту", "Для керування з клавіатури"],
		["themeSwitch", "Тема оформлення"], ["themeLight", "Світла"], ["themeDark", "Темна"], ["themeAuto", "Авто"],
		["notFound", "Сторінку не знайдено"], ["notFoundText", "Можливо, її перейменували або видалили."], ["toHome", "На головну"],
		["moved", "Сторінку переміщено"], ["movedLink", "Нова адреса сторінки"],
		["video", "Відео"], ["htmlBlock", "Вбудований HTML"], ["map", "Карта"], ["route", "Прокласти маршрут"], ["openMap", "Відкрити в Google Maps"], ["pauseLogos", "Зупинити рух логотипів", "Кнопка паузи в «Стіні логотипів», для читачів екрана"],
		["weekDays", "пн, вт, ср, чт, пт, сб, нд", "Скорочення днів від понеділка: ними записано «Години роботи»"],
	]],
	["Кошик", [
		["cartEmpty", "Ваш кошик порожній."], ["cartEach", "за шт."], ["cartRemove", "Видалити"], ["cartLess", "Менше"], ["cartMore", "Більше"], ["cartTotal", "Разом:"],
		["orderDone", "Замовлення прийнято!"], ["orderNumber", "Номер замовлення:"], ["orderError", "Не вдалося надіслати замовлення. Спробуйте ще раз."], ["priceChanged", "Ціни змінилися. Перевірте суму й надішліть ще раз."],
		["contactHeading", "Контактні дані"], ["nameLabel", "Ім'я"], ["surnameLabel", "Прізвище"], ["phoneLabel", "Телефон"], ["phoneExample", "+380501234567", "Приклад номера в полі"], ["emailLabel", "Email"], ["optional", "(необов'язково)"],
		["contactWayLabel", "Зручний спосіб зв'язку"], ["contactWays", "Дзвінок, Telegram, Viber, WhatsApp, Instagram", "Вибір у кошику, через кому"], ["contactLogin", "Ваш логін", "Для Telegram, Instagram і Signal: решту знайдемо за телефоном"],
		["consentLabel", "Я погоджуюся на обробку моїх персональних даних для виконання замовлення."], ["privacyLink", "Політика конфіденційності"], ["orderSubmit", "Надіслати замовлення"],
		["commentLabel", "Примітка до замовлення"], ["commentExample", "Колір, принт чи інше побажання", "Підказка в порожньому полі примітки"],
		["phoneError", "Вкажіть телефон (мінімум 10 цифр)."], ["captchaError", "Зачекайте перевірку «я не робот» і надішліть ще раз."],
	]],
	["Функції магазину", [
		["search", "Пошук", "Кнопка в шапці й у нижньому меню телефона"], ["searchAll", "Усі результати", "Посилання під знайденим: веде в каталог"],
		["wishlist", "Бажане", "Список товарів, позначених сердечком"], ["wishAdd", "Додати в бажане"], ["wishDone", "Додано в бажане"], ["wishEmpty", "Тут поки порожньо. Натисніть сердечко біля товару, щоб зберегти його."],
		["compare", "Порівняння"], ["compareAdd", "Порівняти"], ["compareDone", "Додано до порівняння"], ["compareEmpty", "Тут поки порожньо. Додайте товари, щоб порівняти їх."], ["compareFull", "Порівняти можна до {n} товарів: спершу приберіть один.", "{n} — скільки щонайбільше"],
		["openList", "Переглянути", "Кнопка в повідомленні «Додано…»"], ["quickView", "Швидкий перегляд"], ["listRemove", "Прибрати", "Кнопка в бажаному й порівнянні"],
		["saleBadge", "−{n}%", "Позначка знижки на фото"], ["newBadge", "Новинка", "Позначка на фото нового товару"], ["saleEnds", "Акція діє до {date}", "{date} — дата з товару"], ["daysShort", "дн", "«2 дн 05:12:33» — скільки лишилося до кінця акції"],
		["quantity", "Кількість"], ["buyNow", "Купити зараз"], ["share", "Поділитися"], ["linkCopied", "Посилання скопійовано"],
		["related", "Схожі товари"], ["recent", "Ви переглядали"],
		["checkout", "Оформити замовлення", "Кнопка в бічному кошику"], ["keepShopping", "Продовжити покупки"],
		["freeLeft", "До безкоштовної доставки ще {price}"], ["freeDone", "Доставка безкоштовна"],
		["priceMin", "Від", "Фільтр за ціною"], ["priceMax", "До", "Фільтр за ціною"], ["filterShow", "Показати", "Фільтр: лише зі знижкою, лише в наявності"], ["onSale", "Зі знижкою"],
		["quickMenu", "Швидке меню", "Для читачів екрана: нижнє меню телефона"], ["toTop", "Нагору"], ["loadError", "Не вдалося завантажити. Перевірте інтернет і спробуйте ще раз."],
	]],
	["Доставка й оплата", [
		["delivery", "Доставка"], ["payment", "Оплата"], ["cityLabel", "Місто"], ["cityExample", "Київ", "Приклад у полі"], ["branchLabel", "Номер відділення"],
		["streetLabel", "Вулиця"], ["buildingLabel", "Будинок"], ["flatLabel", "Квартира"], ["addressLabel", "Вулиця, будинок, квартира"],
		["npBranch", "Відділення (номер або адреса)"], ["npPostomat", "Поштомат (номер або адреса)"], ["ukrBranch", "Індекс або номер відділення"], ["carrierBranch", "Склад або відділення (номер чи адреса)"],
		["postomatBig", "Не підходить: у кошику є товар, який не вміститься в поштомат."], ["postomatCod", "Поштомат не приймає накладений платіж."],
		["npNothing", "Нічого не знайдено. Перевірте назву."], ["npCityFirst", "Спочатку оберіть місто зі списку."],
		["npFullName", "Вкажіть ім'я та прізвище."], ["npCity", "Оберіть місто зі списку Нової Пошти."],
	]],
	["Форма зв'язку", [
		["messageLabel", "Повідомлення"], ["formSubmit", "Надіслати"], ["formDone", "Дякуємо! Ми отримали повідомлення й скоро відповімо."],
		["formConsent", "Я погоджуюся на обробку моїх персональних даних для відповіді на звернення.", "Підписи імені, телефону й email — з розділу «Кошик»"],
		["formNoContact", "Вкажіть телефон або email, щоб ми могли відповісти."], ["formError", "Не вдалося надіслати повідомлення. Спробуйте ще раз."],
	]],
	["Слайдер, карусель і «до і після»", [
		["railPrev", "Попередні", "Кнопка зі стрілкою, для читачів екрана"], ["railNext", "Наступні", "Кнопка зі стрілкою, для читачів екрана"], ["slideNumber", "Слайд {n}", "Крапка під слайдером, для читачів екрана"],
		["slidePause", "Зупинити гортання", "Для читачів екрана"], ["photoBefore", "До", "На фото, коли в блоці «До і після» не вписано свого"], ["photoAfter", "Після", "Так само"], ["compareHandle", "Межа між фото «до» і «після»", "Повзунок, для читачів екрана"],
	]],
	["Згода на cookie", [
		["cookieText", "Ми використовуємо cookie для аналітики й реклами ({names}). Вони вмикаються лише з вашої згоди.", "{names} — назви ваших лічильників"],
		["cookieMore", "Докладніше"], ["cookieDecline", "Відхилити"], ["cookieAccept", "Прийняти"], ["cookieSettings", "Налаштування cookie"], ["cookieRegion", "Згода на cookie", "Для читачів екрана"],
	]],
	["Описи для Google і AI, коли своїх немає", [
		["descProduct", "{title}. Ціна: {price}. {stock}."], ["descCategory", "{title} — каталог {site}."], ["descCatalog", "Каталог: {tagline}"],
		["siteName", "Сайт", "Коли назви сайту немає"], ["llmsContacts", "Контакти"], ["llmsPages", "Сторінки"], ["llmsCategories", "Категорії каталогу"], ["llmsFirst", "(перші {n} із {total}, повний список — у sitemap.xml)"],
		["address", "Адреса"], ["hours", "Години роботи"], ["area", "Де працюємо"], ["stock", "Наявність"], ["stockYes", "є"], ["stockNo", "немає"],
	]],
];
const TEXT = Object.fromEntries(SITE_TEXTS.flatMap(([, list]) => list.map(([k, v]) => [k, v])));

/** Типовий напис мовою сайту: переклад із site-texts.js, а якого там немає — український звідси. */
const defaultText = (key, lang) => TRANSLATIONS[lang]?.[key] ?? TEXT[key];
/** Усі типові написи мовою lang: { ключ: текст }. */
export const defaultTexts = (lang = "uk") => Object.fromEntries(Object.keys(TEXT).map((k) => [k, defaultText(k, lang)]));
/** Напис k типовий якоюсь із мов, тобто власник його не міняв. */
export const isDefaultText = (k, text) => text === TEXT[k] || Object.values(TRANSLATIONS).some((t) => t[k] === text);

/** Поля блоків, які перекривають написи сайту: поле блоку → ключ напису. */
const CART_TEXTS = {
	empty_text: "cartEmpty", each_label: "cartEach", remove_label: "cartRemove", total_label: "cartTotal", form_heading: "contactHeading",
	name_label: "nameLabel", phone_label: "phoneLabel", email_label: "emailLabel", optional_label: "optional", consent_text: "consentLabel", consent_link_label: "privacyLink",
	submit_label: "orderSubmit", success_message: "orderDone", reference_label: "orderNumber", error_message: "orderError", price_changed_message: "priceChanged",
};
const FOOTER_TEXTS = { light_label: "themeLight", dark_label: "themeDark", system_label: "themeAuto" };
const CONSENT_TEXTS = { text: "cookieText", policyLabel: "cookieMore", decline: "cookieDecline", accept: "cookieAccept", settingsLabel: "cookieSettings" };
/** Тип блоку → [його поля, де саме діє (порожньо — усюди)]. */
const BLOCK_TEXTS = { shop_cart: [CART_TEXTS], marketing_form: [{ submit_label: "formSubmit", success_message: "formDone" }, "у формі зв'язку"], site_footer: [FOOTER_TEXTS], shop_product_detail: [{ button_label: "addToCart", unavailable_label: "outOfStock" }, "на сторінці товару"] };

/** Блок «Форма зв'язку» для списку blockTypes: адмінка дописує його в base.json, створений до появи блока (ensureSeoSchema). */
export const FORM_BLOCK = {
	type: "marketing_form", label: "Форма зв'язку", description: "Ім'я, прізвище, телефон, email і повідомлення. Надіслане приходить у CRM", icon: "mail", category: "Marketing", version: 1,
	fields: [
		{ slug: "headline", label: "Заголовок", type: "string" },
		{ slug: "eyebrow", label: "Підпис над заголовком", type: "string" },
		{ slug: "subheadline", label: "Підзаголовок", type: "text" },
		{ slug: "success_message", label: "Після надсилання (порожньо — з «Написів сайту»)", type: "text" },
		{ slug: "submit_label", label: "Кнопка (порожньо — з «Написів сайту»)", type: "string" },
		{ slug: "show_phone", label: "Питати телефон", type: "boolean", defaultValue: true },
		{ slug: "show_email", label: "Питати email", type: "boolean", defaultValue: true },
		{ slug: "anchor_id", label: "ID секції (малими літерами, для посилань /#pricing)", type: "string" },
	],
};

/** Розмір і форма фото в блоці «Галерея»: [значення, напис у списку]. Порожньо — як було до появи полів: за колонками, 4:3.
 * Поля дописує в наявні base.json ensureSeoSchema (після «Колонок»). */
export const GALLERY_FIELDS = [
	{ slug: "size", label: "Розмір фото", type: "select", options: [["", "За кількістю колонок"], ["s", "Дрібні"], ["m", "Середні"], ["l", "Великі"], ["full", "На всю ширину"]] },
	{ slug: "ratio", label: "Форма фото", type: "select", options: [["", "Горизонтальні, 4:3"], ["1x1", "Квадратні"], ["4x5", "Вертикальні, 4:5"], ["16x9", "Широкі, 16:9"], ["auto", "Як саме фото"]] },
];
const GALLERY_MIN = new Map([["s", "136px"], ["m", "240px"], ["l", "360px"], ["full", "100%"]]); // найменша ширина фото: скільки їх у ряду, вирішує ширина екрана
const GALLERY_RATIO = new Map([["1x1", "ratio-1"], ["4x5", "ratio-4x5"], ["16x9", "ratio-16x9"], ["auto", "ratio-auto"]]);

/* ---------- Поля товару на сайті ----------
 * Яке поле показати покупцю, каже схема base.json → collections (products) → fields[].site = { label, place, role }:
 * place — "specs" (рядок характеристик), "list" (окремий список, пункт на рядок), "" (не показувати);
 * role  — чим поле є для Google: "mpn" (номер виробника), "gtin" (штрихкод), "vehicle" і "product" (до чого підходить), "property" (характеристика),
 *         "color", "material", "pattern", "gender", "age", "model" (спільний код моделі: товари з однаковим кодом — кольори однієї моделі), "" (нічим);
 * filter — true: за полем можна відбирати товари в каталозі.
 * Поле type: "variants" (одне, slug "variants") — розміри чи інший вибір усередині товару: p.variants = [{ id, name, price, sku, crmId, inStock }]. Кожен — окрема
 * позиція «Складу» CRM зі своїм залишком; порожня price — ціна товару. Напис на сайті — site.label цього поля.
 * Порядок на сторінці — як у схемі. Немає жодного site (старий base.json) — типові поля звідси. */
export const PRODUCT_FIELDS = [
	{ slug: "brand", label: "Бренд / виробник", type: "string", site: { label: "Бренд", place: "specs", role: "" } },
	{ slug: "condition", label: "Стан", type: "select", validation: { options: ["", "Нове", "Б/в", "Відновлене"] }, site: { label: "Стан", place: "specs", role: "" } },
	{ slug: "oem", label: "Номери виробника (через кому)", type: "string", site: { label: "Номер виробника", place: "specs", role: "mpn" } },
	{ slug: "warranty", label: "Гарантія", type: "string", site: { label: "Гарантія", place: "specs", role: "property" } },
	{ slug: "compat", label: "Сумісність: до чого підходить (по одному на рядок)", type: "text", site: { label: "Сумісність", place: "list", role: "product" } },
	{ slug: "category", label: "Категорія товару", type: "reference", site: { label: "Категорія", place: "specs", role: "" } },
];

/* ---------- Функції магазину ----------
 * data.site.features = { ключ: true | false }; ключа немає — типове звідси. Групи: [розділ, [[ключ, типово, назва, пояснення для адмінки], …]].
 * Поруч у features — newDays: скільки днів після публікації товар має позначку «Новинка» (порожньо чи 0 — ніколи).
 * Без товарів на сайті діє лише toTop. Списки, пошук і швидкий перегляд беруть товари з <каталог>/page/goods.json (goodsItem). */
export const FEATURES = [
	["Каталог", [
		["search", true, "Пошук у шапці", "Показує знайдене одразу, з фото й ціною, на будь-якій сторінці."],
		["quickView", true, "Швидкий перегляд", "Кнопка на фото товару: відкриває його у вікні, не залишаючи каталогу. Для мишки: на телефоні картка й так веде до товару."],
		["wishlist", true, "Список бажаного", "Сердечко на товарах і список у шапці. Зберігається в браузері покупця."],
		["compare", true, "Порівняння товарів", "До чотирьох товарів поруч: ціна, наявність і характеристики."],
		["badges", true, "Позначки на фото", "Відсоток знижки, «Новинка» й власна позначка з поля товару."],
		["hoverPhoto", true, "Друге фото під курсором", "Наведіть мишку на картку — видно перше з додаткових фото."],
		["filters", true, "Фільтри за ціною й наявністю", "Ціна від і до, «Зі знижкою», «В наявності»: коли товарам є чим відрізнятися."],
	]],
	["Сторінка товару", [
		["quantity", true, "Вибір кількості", "Скільки штук покласти в кошик."],
		["buyNow", true, "Кнопка «Купити зараз»", "Кладе товар у кошик і одразу відкриває оформлення."],
		["stickyBuy", true, "Смуга купівлі внизу екрана", "Назва, ціна й кнопка, коли основну кнопку вже прогорнули."],
		["related", true, "Схожі товари", "До чотирьох товарів тієї самої категорії. Є на шаблоні товару своя «Сітка товарів» — цей ряд не додається."],
		["recent", true, "Нещодавно переглянуті", "Товари, які покупець відкривав раніше на цьому пристрої."],
		["share", true, "Кнопка «Поділитися»", "Відкриває вікно телефона, а на компʼютері копіює посилання."],
	]],
	["Кошик і навігація", [
		["miniCart", true, "Бічний кошик", "Відкривається після «Додати в кошик» і з шапки, не залишаючи сторінки."],
		["bottomBar", true, "Нижнє меню на телефоні", "Головна, каталог, пошук, бажане й кошик під великим пальцем."],
		["toTop", true, "Кнопка «Нагору»", "Зʼявляється на довгій сторінці."],
	]],
];
const FEATURE_ON = Object.fromEntries(FEATURES.flatMap(([, list]) => list.map(([k, on]) => [k, on])));
/** Поля товару для позначки й акції: у старі base.json їх дописує ensureSeoSchema. [після якого поля, поле]. */
export const SALE_FIELDS = [
	["compare_at_uah", { slug: "sale_until", label: "Акція діє до", type: "date" }],
	["sale_until", { slug: "badge", label: "Позначка на фото", type: "string" }],
];
/** Останній день акції → мить, коли вона скінчиться (за годинником того, хто дивиться); немає дати чи вона хибна — 0. */
export const saleEnd = (p) => (/^\d{4}-\d\d-\d\d$/.test(p?.sale_until || "") ? Date.parse(p.sale_until + "T23:59:59") || 0 : 0);

/* ---------- Адреси магазину ----------
 * data.site.paths = { shop, category, cart }; порожньо — shop, <shop>/category, cart. data.site.oldPaths = [{ shop, category, cart }] — колишні: з них 301. */
export const cleanPath = (s) => String(s ?? "").trim().split("/").filter(Boolean).map(safeSlug).join("/");
export const fullPaths = (p) => { const shop = cleanPath(p?.shop) || "shop"; return { shop, category: cleanPath(p?.category) || shop + "/category", cart: cleanPath(p?.cart) || "cart" }; };

/* ---------- Доставка й оплата (кошик сайту) ----------
 * D.site.checkout = { delivery: [{ id, type, label, note, enabled }], payment: [{ id, label, note, enabled }],
 *                     paymentDefault, deliveryHeading, paymentHeading, separateFields, npDirectory, npApiUrl }
 * payment[].when — для якої доставки цей спосіб: "delivery" (усе, крім самовивозу), "np" (лише Нова Пошта), "pickup" (лише самовивіз), порожньо — для будь-якої.
 * paymentDefault — id способу оплати, обраного в кошику одразу; порожньо чи спосіб вимкнено — покупець обирає сам.
 * Типи np_* беруть місто, відділення й вулицю з довідника Нової Пошти (npUrl), решта — прості текстові поля.
 * Тип доставки визначає, які поля питати в покупця: [тип, назва для адмінки, поля, ключ напису для поля «branch»]. */
export const DELIVERY_TYPES = [
	["np_branch", "Нова Пошта: відділення", ["city", "branch"], "npBranch"],
	["np_postomat", "Нова Пошта: поштомат", ["city", "branch"], "npPostomat"],
	["np_courier", "Нова Пошта: кур'єр", ["city", "street", "building", "flat"], ""],
	["address", "Адресна доставка (кур'єр)", ["city", "address"], ""],
	["ukrposhta", "Укрпошта", ["city", "branch"], "ukrBranch"],
	["carrier", "Інший перевізник (Delivery, Meest…)", ["city", "branch"], "carrierBranch"],
	["pickup", "Самовивіз (без адреси)", [], ""],
];
export const deliveryType = (t) => DELIVERY_TYPES.find((x) => x[0] === t) || DELIVERY_TYPES[0];
const checkoutOn = (list) => (list || []).filter((x) => x.enabled !== false && has(x.label));
/** Оплата при отриманні: у поштоматі Нова Пошта її не приймає. */
export const isCodPay = (x) => x.id === "cod" || /накладен|налож|післяплат|при отриман|при получ|pobrani|nachnahme|cash on delivery|(?<!\p{L})cod(?!\p{L})/iu.test(x.label);

/* ---------- тема сайту → CSS-змінні поверх токенів ---------- */
export const THEME_TOKENS = {
	bg: "--color-bg", surface: "--color-surface", sunken: "--color-sunken", text: "--color-text",
	textSecondary: "--color-text-secondary", muted: "--color-muted", brand: "--color-brand", onBrand: "--color-on-brand",
	accent: "--color-accent", night: "--color-night", onNight: "--color-on-night",
};
const RADIUS = { none: [0, 0, 0, 0, 0], sm: [6, 10, 12, 14, 14], lg: [16, 24, 28, 36, 40] };
const SPACE = { compact: "clamp(40px, 4vw, 60px)", spacious: "clamp(72px, 8vw, 128px)" };

/* ---------- тема → кнопки ----------
 * Правила поверх .btn: тема стоїть поза шарами, тож перекриває components.json і в сайтів зі своєю копією стилів. Порожнє поле — правила
 * немає, кнопка стандартна. На темній панелі --color-brand уже світлий, а на панелі кольору кнопок (.bg-brand) кольори міняються місцями. */
const BTN_RADIUS = { square: "0", sm: "6px", md: "12px" };
/** Розмір: [висота, відступи] звичайної, малої й великої кнопки. */
const BTN_SIZE = { sm: [["40px", "10px 20px"], ["36px", "8px 13px"], ["44px", "12px 22px"]], lg: [["56px", "17px 32px"], ["46px", "13px 20px"], ["60px", "18px 34px"]] };
const BTN_SHADOW = { soft: "0 2px 6px light-dark(#0000002e, #00000080)", glow: "0 8px 20px -6px color-mix(in srgb, var(--btn-c, var(--color-brand)) 60%, transparent)" };
/** Друга кнопка: [вигляд, під курсором]. */
const BTN_SECOND = {
	outline: ["background: transparent; box-shadow: inset 0 0 0 1.5px color-mix(in srgb, currentColor 45%, transparent)", "background: color-mix(in srgb, currentColor 8%, transparent); box-shadow: inset 0 0 0 1.5px currentColor"],
	plain: ["background: transparent; box-shadow: none", "background: color-mix(in srgb, currentColor 8%, transparent); box-shadow: none"],
	sunken: ["background: color-mix(in srgb, currentColor 9%, transparent); box-shadow: none", "background: color-mix(in srgb, currentColor 16%, transparent); box-shadow: none"],
};
const BTN_HOVER = { lift: "translate: 0 -2px", grow: "scale: 1.04" };
function buttonCSS(t) {
	const out = [], rule = (sel, ...decls) => { const d = decls.filter(Boolean); if (d.length) out.push(`${sel} {\n${d.join("; ").split("; ").map((x) => `  ${x};`).join("\n")}\n}`); };
	const own = (map, key) => (Object.hasOwn(map, key || "") ? map[key] : undefined);
	const main = ".btn:where(:not(.btn--soft, .btn--glass))", c = "var(--btn-c, var(--color-brand))", on = "var(--btn-on, var(--color-on-brand))";
	const size = own(BTN_SIZE, t.btnSize), px = Number(t.fontSizeBtn) || 0, shadow = own(BTN_SHADOW, t.btnShadow), move = own(BTN_HOVER, t.btnHover), second = own(BTN_SECOND, t.btnSecond);
	const outline = t.btnStyle === "outline", tint = t.btnStyle === "tint", box = (i) => size && `min-height: ${size[i][0]}; padding: ${size[i][1]}`;
	if (outline || tint) rule(".bg-brand", "--btn-c: var(--color-on-brand); --btn-on: var(--color-brand)");
	rule(".btn", box(0), own(BTN_RADIUS, t.btnShape) && `border-radius: ${BTN_RADIUS[t.btnShape]}`, px && `font-size: ${px}px`,
		/^[1-9]00$/.test(t.fontWeightBtn) && `font-weight: ${t.fontWeightBtn}`, t.btnUppercase === true && "text-transform: uppercase; letter-spacing: .04em", t.btnSolid === true && "opacity: 1",
		move && "transition: background-color var(--transition-fast), box-shadow var(--transition-fast), opacity var(--transition-fast), scale var(--transition-fast), translate var(--transition-fast)");
	rule(".btn--sm", box(1), px && `font-size: ${+(px * 0.93).toFixed(2)}px`); // у стандарті мала теж на 7% дрібніша
	rule(".btn--lg", box(2));
	if (px) rule(".btn .arrow", "font-size: 1em");
	rule(main, outline && `background: transparent; color: ${c}; opacity: 1`, tint && `background: color-mix(in srgb, ${c} 14%, transparent); color: ${c}; opacity: 1`,
		(outline || shadow) && `box-shadow: ${[outline && "inset 0 0 0 1.5px currentColor", shadow].filter(Boolean).join(", ")}`);
	rule(main + ":hover", outline && `background: ${c}; color: ${on}; box-shadow: ${shadow || "none"}`, tint && `background: color-mix(in srgb, ${c} 24%, transparent)`);
	if (second) { rule(".btn--soft", second[0], "opacity: 1"); rule(".btn--soft:hover", second[1]); }
	if (move) out.push(`@media (hover: hover) {\n  .btn:hover:not(:active, :disabled) { ${move}; }\n}`);
	if (t.btnWide === true) out.push("@media (max-width: 640px) {\n  .btn--lg { width: 100%; }\n}");
	return out.join("\n");
}
/* ---------- тема → картки ----------
 * Як і кнопки: порожнє поле — правила немає. Картки з тоном (.bg-dark, .bg-brand, .bg-soft) свого тла не міняють. Товар у каталозі стандартно
 * без картки (фото й підпис на тлі сторінки); з будь-яким із цих виглядів стає нею: фото — вгорі від краю до краю, кнопка — внизу. */
const GOODS = ".grid--tiles > li > article";
/** [тінь чи рамка, вона ж під курсором, тло] */
const CARD_STYLES = {
	soft: ["0 2px 12px light-dark(#00000012, transparent)", "0 6px 24px light-dark(#00000024, #00000080)", "surface"],
	flat: ["none", "none", "sunken"],
	line: ["0 0 0 1px var(--color-border-strong)", "0 0 0 1px color-mix(in srgb, var(--color-text) 45%, transparent)", "surface"],
};
function cardCSS(t) {
	if (!Object.hasOwn(CARD_STYLES, t.cardStyle || "")) return "";
	const [edge, hover, back] = CARD_STYLES[t.cardStyle];
	return [
		`.card:where(:not(.bg-dark, .bg-brand, .bg-soft)), ${GOODS} {\n  background: var(--color-${back});\n}`,
		`.card, ${GOODS} {\n  box-shadow: ${edge};\n}`,
		`.card--lift:hover, ${GOODS}:hover {\n  box-shadow: ${hover};\n}`,
		// сіра картка: іконка на ній — світла; а на сірій панелі, де картки не було б видно, — навпаки
		back === "sunken" && ".card:where(:not(.bg-dark, .bg-brand, .bg-soft)) .dot:not(.off), .bg-soft .card:where(:not(.bg-dark, .bg-brand, .bg-soft)) {\n  background: var(--color-surface);\n}",
		back === "sunken" && ".bg-soft .card:where(:not(.bg-dark, .bg-brand, .bg-soft)) .dot:not(.off) {\n  background: var(--color-sunken);\n}",
		`${GOODS} {\n  display: flex;\n  flex-direction: column;\n  height: 100%;\n  border-radius: var(--radius-xl);\n  transition: box-shadow var(--transition-base);\n}`,
		`${GOODS} > .media {\n  border-radius: var(--radius-xl) var(--radius-xl) 0 0;\n}`,
		`${GOODS} > .stack {\n  display: flex;\n  flex-direction: column;\n  flex: 1;\n  padding: 0 clamp(12px, 1.4vw, 18px) clamp(14px, 1.6vw, 20px);\n}`,
		`${GOODS} > .stack > .btn {\n  align-self: start;\n  margin-top: auto;\n}`,
		`${GOODS} .title a {\n  color: inherit;\n}`,
		`@media (max-width: 640px) {\n  ${GOODS} > .stack > .btn { align-self: stretch; padding-inline: 8px; }\n}`, // дві картки в ряд: з широкими відступами напис рвався б на два рядки
	].filter(Boolean).join("\n");
}
/** light-dark(a, b) → [a, b]; звичайне значення → [v, v] */
function splitLD(v = "") {
	const m = /^light-dark\((.*)\)$/s.exec(String(v).trim());
	if (!m) return [v, v];
	let depth = 0;
	for (let i = 0; i < m[1].length; i++) {
		const c = m[1][i];
		if (c === "(") depth++;
		else if (c === ")") depth--;
		else if (c === "," && !depth) return [m[1].slice(0, i).trim(), m[1].slice(i + 1).trim()];
	}
	return [v, v];
}
/** Вид сторінки для Google: власник обирає його в редакторі (seo.kind), інакше — за звичними адресами різними мовами. */
const PAGE_KINDS = {
	contact: ["ContactPage", /^(contacts?|contact-us|kontakty?|kontakte)$/],
	about: ["AboutPage", /^(about|about-us|pro-nas|pro-kompaniiu|o-nas|o-kompanii|ue?ber-uns)$/],
};
/** "contact", "about" або "" — звичайна. auto — лише за адресою, без вибору власника. */
export const pageKind = (p, auto = false) => {
	const own = auto ? "" : p?.seo?.kind;
	return own ? (PAGE_KINDS[own] ? own : "") : Object.keys(PAGE_KINDS).find((k) => PAGE_KINDS[k][1].test(p?.slug || "")) || "";
};
export const SERVICE_PAGES = new Set(["footer", "product-template"]); // службові: підвал і шаблон сторінки товару
/** Чи відкриває пункт меню нову вкладку: так, як обрано в меню; не обрано — лише адреси інших сайтів. */
export const newTab = (i) => (i.target == null ? /^https?:/i.test(i.url) : i.target === "_blank");
const pubOf = (arr) => live(arr || []).filter((x) => x.status === "published");
export const safeSlug = (s) => String(s ?? "").trim().replace(/[\\/?#%"<>|*:]+/g, "-").replace(/^\.+/, "") || "page";
export const has = (v) => v != null && String(v).trim() !== "";
export const lines = (s) => String(s ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
export const paras = (s) => String(s ?? "").replace(/\r/g, "").split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
const brText = (s) => esc(String(s ?? "").trim()).replace(/\n/g, "<br>");
export const imgSrc = (v) => (typeof v === "string" ? v : v?.image) || "";
const initials = (n) => String(n || "").trim().split(/\s+/).slice(0, 2).map((w) => w[0] || "").join("").toUpperCase() || "•";
export const excerpt = (s, n) => { const t = String(s || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t; };
const LINE = {
	zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
	chart: '<path d="M3 3v18h18"/><path d="M8 16v-4M12 16V8M16 16v-6M20 16V5"/>',
	code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
	globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>',
	heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/>',
	lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
	cloud: '<path d="M17.5 19H8a6 6 0 1 1 5.7-7.9A4.5 4.5 0 1 1 17.5 19z"/>',
	building: '<rect x="4" y="2" width="16" height="20" rx="1"/><path d="M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
	leaf: '<path d="M11 20A7 7 0 0 1 4 13c0-6 5-10 16-10 0 9-4 17-9 17z"/><path d="M4 21c3-5 7-8 11-10"/>',
	thermometer: '<path d="M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z"/>',
	plug: '<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0V8zM12 18v4"/>',
	bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
	file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
	sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
	trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
	email: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
	support: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
	sales: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><path d="M7 7h.01"/>',
	cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h8.6a2 2 0 0 0 2-1.5L22 7H6"/>',
	menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
	search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
	compare: '<path d="M7 4v16M7 4 3.5 7.5M7 4l3.5 3.5M17 20V4M17 20l-3.5-3.5M17 20l3.5-3.5"/>',
	eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
	share: '<path d="M12 15V3M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
	home: '<path d="M3 11 12 3l9 8"/><path d="M5 9.5V21h14V9.5"/>',
	grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
	up: '<path d="M12 20V4M5 11l7-7 7 7"/>',
	prev: '<path d="m15 5-7 7 7 7"/>',
	next: '<path d="m9 5 7 7-7 7"/>',
	pause: '<path d="M8 5v14M16 5v14"/>',
	"arrow-right": '<path d="M4 12h16M14 6l6 6-6 6"/>',
	close: '<path d="M18 6 6 18M6 6l12 12"/>',
	pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
	time: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
	link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
	instagram: '<rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
	facebook: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>',
	youtube: '<rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>',
	telegram: '<path d="M22 3 2 11l7 2 2 7 4-5 5 4z"/><path d="m9 13 13-10"/>',
	x: '<path d="M4 4l16 16M20 4 4 20"/>',
	linkedin: '<rect x="2" y="2" width="20" height="20" rx="3"/><path d="M7 10v7M7 7h.01M11 17v-4a3 3 0 0 1 6 0v4M11 10v7"/>',
	github: '<path d="M9 19c-4 1.5-4-2-6-2.5M15 22v-3.5a3 3 0 0 0-1-2.5c3 0 6-2 6-5.5a4.5 4.5 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.5 4.5 0 0 0 4 9.5C4 13 7 15 10 15a3 3 0 0 0-1 2.5V22"/>',
	tiktok: '<path d="M14 3v12a4 4 0 1 1-4-4"/><path d="M14 3c0 3 2 5 5 5"/>',
};
/** Іконка, яку сайт ставить, коли в блоці її не обрали. Адмінка показує в списку її ж. */
export const ICON_DEFAULT = { marketing_features: "check", marketing_contact: "email" };
const ICON_ALIAS = { check: "check-circle", shield: "shield-check", users: "users-three", chat: "chat-circle", location: "map-pin", tick: "check" };

/* ---------- текст із поля portableText (простий markdown) ---------- */
/** «->текст<-» — абзац, заголовок, цитата чи пункт списку по центру (кнопка «По центру» в редакторі опису). */
export const CENTERED = /^->\s*([\s\S]+?)\s*<-$/;
/** Невидима межа (U+2060): редактор ставить її там, де зірочка злилася б із сусідньою чи з літерою («пре*фікс*», курсив одразу після жирного). На сайт не йде. */
export const MD_GAP = "\u2060";
/** Посилання в тексті: [напис](адреса). «]» усередині напису — з MD_GAP після неї або останньою. */
export const MD_LINK = /\[((?:[^\]]|\]\u2060|\](?=\]\())+)\]\(((?:[^()\s]|\([^()\s]*\))+|[^)\s]+)\)/g;
/** Рядкова розмітка → HTML, одна для сайту й для редактора в адмінці. href(адреса) — що поставити в посилання; адреса вже пройшла esc(). */
export const mdInline = (src, href) => esc(src)
	.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>")
	.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
	.replace(/(^|[\s(«„“—–\u2060]|&quot;)\*(?!\s)(.+?)\*(?=[\s).,!?:;»”“…—–\u2060-]|&quot;|$)/g, "$1<em>$2</em>")
	.replace(MD_LINK, (m, text, url) => `<a href="${href(url)}">${text}</a>`)
	.replaceAll(MD_GAP, "")
	.replace(/\n/g, "<br>");
/** Той самий текст без міток вирівнювання. */
export const uncenter = (s) => String(s ?? "").replaceAll(MD_GAP, "").replace(/^([ \t]*(?:#{2,4}\s+|>\s?|[-•*]\s+|\d+[.)]\s+)?)->\s*([\s\S]+?)\s*<-[ \t]*$/gm, "$1$2");
/** Розмітка → блоки: [{ tag: "p" | "h3" | "h4" | "h5" | "blockquote", text } | { tag: "ul" | "ol", items: [текст] }]. Одна для сайту, метаописів, фідів і YML. */
function mdBlocks(src) {
	const item = /^\s*(?:[-•*]|\d+[.)])\s+/, out = [];
	for (const b of paras(src)) {
		const ls = b.split("\n"), h = /^(#{2,4})\s+(.+)$/.exec(b);
		if (ls.every((l) => item.test(l))) {
			const tag = /^\s*\d/.test(ls[0]) ? "ol" : "ul", items = ls.map((l) => l.replace(item, ""));
			if (out.at(-1)?.tag === tag) out.at(-1).items.push(...items); else out.push({ tag, items });
		}
		else if (h && ls.length === 1) out.push({ tag: "h" + (h[1].length + 1), text: h[2] });
		else if (ls.every((l) => /^>\s?/.test(l))) out.push({ tag: "blockquote", text: ls.map((l) => l.replace(/^>\s?/, "")).join("\n") });
		else out.push({ tag: "p", text: b });
	}
	return out;
}
function richText(src) {
	const inl = (s) => mdInline(s, (u) => (/^\s*javascript:/i.test(u) ? "#" : u));
	const tag = (t, s) => { const c = CENTERED.exec(s); return `<${t}${c ? ' class="text-center"' : ""}>${inl(c ? c[1] : s)}</${t}>`; };
	return mdBlocks(src).map((b) => (b.items ? `<${b.tag}>${b.items.map((x) => tag("li", x)).join("")}</${b.tag}>` : tag(b.tag, b.text))).join("\n");
}
/** Рядок розмітки → HTML без посилань: від них лишається напис. */
const mdLine = (s) => mdInline(CENTERED.exec(s)?.[1] ?? s, () => "").replace(/<\/?a\b[^>]*>/g, "").replaceAll("&#39;", "'");
/** Опис товару для YML: HTML без посилань (майданчики їх не приймають) і без вигляду сайту. */
export const mdFeedHTML = (src) => mdBlocks(src).map((b) => {
	if (b.items) return `<${b.tag}>${b.items.map((x) => `<li>${mdLine(x)}</li>`).join("")}</${b.tag}>`;
	const tag = b.tag === "p" || b.tag === "blockquote" ? "p" : "h3";
	return `<${tag}>${mdLine(b.text)}</${tag}>`;
}).join("");
/** Той самий текст одним рядком і без розмітки — для метаописів, JSON-LD, фіда й карток: від посилання лишається напис, заголовок і пункти списку — окремі речення. */
export function mdText(src) {
	const bare = (s) => mdLine(s).replace(/<br>/g, " ").replace(/<[^>]*>/g, "").replace(/&(amp|lt|gt|quot);/g, (m, k) => ({ amp: "&", lt: "<", gt: ">", quot: '"' })[k]).trim();
	const end = (s, mark) => (!s || /[.!?…:;,]$/.test(s) ? s : s + mark);
	return plain(mdBlocks(src).map((b) => (b.items ? b.items.map((x, i, all) => end(bare(x), i < all.length - 1 ? ";" : ".")).join(" ") : b.tag[0] === "h" ? end(bare(b.text), ".") : bare(b.text))).join(" "));
}
const q = (r, s) => r?.querySelector(s) || null;
const qa = (r, s) => (r ? [...r.querySelectorAll(s)] : []);
const mk = (ref, tag, cls) => { const el = (ref.ownerDocument || ref).createElement(tag); if (cls) el.className = cls; return el; };
const htmlEl = (ref, html) => { const t = (ref.ownerDocument || document).createElement("template"); t.innerHTML = html; return t.content; };
/** Текст у елемент; порожнє значення прибирає елемент. */
function put(el, v, multi = false) {
	if (!el) return null;
	if (!has(v)) return el.remove(), null;
	if (multi) el.innerHTML = brText(v);
	else el.textContent = String(v).trim();
	return el;
}
/** Заголовок секції: «Перше речення. <span class=muted>Друге.</span>» */
function head(el, h, sub) {
	if (!el) return;
	if (!has(h) && !has(sub)) return el.remove();
	el.textContent = has(h) ? String(h).trim() : "";
	if (has(sub)) {
		const s = mk(el, "span", "muted");
		s.textContent = String(sub).trim();
		el.append(has(h) ? " " : "", s);
	}
}
/** Надзаголовок у шапці секції: заповнити наявний або додати. */
function eyebrow(f, v) {
	const e = q(f, ".head .eyebrow");
	if (e) return put(e, v);
	const h = q(f, ".head");
	if (h && has(v)) {
		const p = mk(h, "p", "eyebrow");
		p.textContent = String(v).trim();
		h.prepend(p);
	}
}
/** Замінити текст, лишивши іконки всередині (<a>Текст<svg/></a>). */
function relabel(el, text) {
	if (!el) return;
	const t = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
	t.slice(1).forEach((n) => n.remove());
	if (t[0]) t[0].textContent = text;
	else el.prepend(text);
}
function link(a, label, url) {
	if (!a) return null;
	if (!has(label)) return a.remove(), null;
	relabel(a, String(label).trim());
	a.setAttribute("href", has(url) ? String(url).trim() : "#");
	return a;
}
const BLOCK_SIZES = "auto, (max-width: 640px) 100vw, 50vw"; // auto — справжня ширина (Chrome/Edge), далі — запасний варіант
/** Повторюваний елемент: перший дочірній (або proto) — зразок, по копії на кожен item. */
function list(box, items, fill, proto) {
	if (!box) return;
	const p = (proto || box.firstElementChild)?.cloneNode(true);
	box.replaceChildren();
	if (!p) return;
	(items || []).forEach((it, i) => {
		const el = p.cloneNode(true);
		fill(el, it || {}, i);
		box.append(el);
	});
}
const cmpVal = (x) => {
	const s = String(x ?? "").trim().toLowerCase();
	if (x === true || ["так", "yes", "+", "✓", "✔", "true", "є"].includes(s)) return true;
	if (x === false || ["ні", "no", "-", "—", "–", "✗", "✕", "false", "немає"].includes(s)) return false;
	return null;
};
function embedURL(u) {
	u = String(u || "").trim();
	if (!u) return "";
	let m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{6,})/.exec(u);
	if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0`;
	m = /vimeo\.com\/(?:video\/)?(\d+)/.exec(u);
	if (m) return `https://player.vimeo.com/video/${m[1]}`;
	return u;
}
const SOCIAL = { facebook: "Facebook", instagram: "Instagram", youtube: "YouTube", x: "X", linkedin: "LinkedIn", github: "GitHub", telegram: "Telegram", tiktok: "TikTok" };
const telHref = (s) => "tel:" + String(s).replace(/[^\d+]/g, "");

/* Що не так із самим записом адреси, хоч би які сторінки мав сайт; "" — записано правильно. */
const LOCAL_HOST = /^(localhost|0\.0\.0\.0|\[::1?\]|127\.[\d.]+|10\.[\d.]+|192\.168\.[\d.]+|172\.(1[6-9]|2\d|3[01])\.[\d.]+)$|\.(localhost|local|internal|test)$/i;
const SAMPLE_HOST = /(^|\.)(example|invalid|example\.(com|net|org))$/i;
export const APP_LINK = /^(viber|tg|whatsapp|skype|signal|fb-messenger|geo|maps|waze|webcal)$/i;
const FILE_EXT = /\.(html?|php|pdf|jpe?g|png|webp|gif|svg|zip|docx?|xlsx?)$/i;
/** Адреса в довільному тексті, якої покупець не відкриє: компʼютер розробника або example.com. "" — такої немає. */
export const badHost = (text) => (String(text ?? "").match(/[\w.-]+\.[a-z\d]+|localhost/gi) || []).map((x) => x.replace(/^[.-]+/, ""))
	.find((x) => /^(localhost|127(\.\d+){3}|0\.0\.0\.0|192\.168(\.\d+){2})$/i.test(x) || SAMPLE_HOST.test(x)) || "";
function linkTypo(u) {
	const host = (h) => (LOCAL_HOST.test(h) ? "адреса з компʼютера розробника, покупець її не відкриє" : SAMPLE_HOST.test(h) ? "адреса-зразок, насправді її немає" : "");
	const start = u.split(/[/?#:]/)[0], digits = (t) => t.replace(/\D/g, "").length;
	if (LOCAL_HOST.test(start)) return host(start); // 127.0.0.1:4321/shop
	if (/^[+\d\s().-]+$/.test(u) && digits(u) >= 7) return "телефон без «tel:» на початку";
	if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(u)) return "пошта без «mailto:» на початку";
	if (/^([\p{L}\p{N}-]+\.)+\p{L}{2,}$/u.test(start) && !FILE_EXT.test(start)) return host(start) || "бракує «https://» на початку";
	const [, kind, rest] = /^([a-z][a-z\d+.-]*):(.*)$/is.exec(u) || [];
	if (!kind) return "бракує «/» на початку";
	if (/^https?$/i.test(kind)) {
		let h = "";
		try { h = new URL(u).hostname; } catch {}
		return host(h) || (/[.[]/.test(h) ? "" : "адресу не дописано");
	}
	if (/^mailto$/i.test(kind)) {
		const to = decodeSafe(rest.split(/[?,]/)[0]).trim();
		return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) ? host(to.split("@")[1]) : "не вказано пошту";
	}
	if (/^(tel|sms)$/i.test(kind)) return digits(rest) >= 3 ? "" : "не вказано номер";
	if (/^(javascript|vbscript|data)$/i.test(kind)) return "це код, а не адреса";
	return APP_LINK.test(kind) ? "" : `невідомий початок «${kind}:»`;
}

/** Внутрішнє посилання сайту → відносний шлях від поточної сторінки. */
export const encodePath = (p) => p.split("/").map((s) => encodeURIComponent(decodeSafe(s))).join("/");
function siteURL(u, ctx) {
	if (!u || /^(?:[a-z][\w+.-]*:|#|\/\/|\?)/i.test(u)) return u; // https:, mailto:, tel:, якорі
	const cut = u.search(/[?#]/);
	let path = cut < 0 ? u : u.slice(0, cut);
	const tail = cut < 0 ? "" : u.slice(cut);
	if (path.startsWith("media/")) return ctx.prefix + encodePath(path) + tail;
	if (!path.startsWith("/")) return u; // відносне посилання — як є
	path = path.replace(/^\/+|\/+$/g, "");
	if (path === "home" || path === "index.html") path = "";
	const file = /\.[a-z0-9]{1,5}$/i.test(path.split("/").pop() || "");
	let out = ctx.prefix + encodePath(path) + (path && !file ? "/" : "");
	if (!file && ctx.fileLinks) out += "index.html";
	return (out || "./") + tail;
}
const localize = (html, ctx) =>
	html
		.replace(/(\s(?:href|src|poster|action|data-md|data-full|data-product-image|data-cards|data-root|data-goods|data-cart-url|data-results|data-hover)=")([^"]*)"/g, (m, a, u) => `${a}${siteURL(u, ctx)}"`)
		.replace(/(\ssrcset=")([^"]*)"/g, (m, a, v) => `${a}${v.split(",").map((x) => { const [u, ...w] = x.trim().split(/\s+/); return [siteURL(u, ctx), ...w].join(" "); }).join(", ")}"`)
		.replace(/url\((['"]?)\/?(media\/[^'")]+)\1\)/g, (m, qt, u) => `url(${qt}${ctx.prefix}${u}${qt})`);
const ICON_TYPE = { png: "image/png", svg: "image/svg+xml", ico: "image/x-icon", webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", avif: "image/avif" };

/** Додаткові стилі для розмітки, якої немає серед блоків (сторінка товару, кошик, HTML-блок). */
export const SITE_CSS = `
@layer chrome {
  .nav__cart svg, .nav__menu-btn svg { width: 20px; height: 20px; }
  .nav__cart-count[hidden] { display: none; }
  .nav__logo { display: flex; align-items: center; }
  .product-detail .split { --align: start; margin-block-start: 20px; }
  .product-back { font-size: var(--fs-sm, 14px); }
  .product-info { gap: 16px; }
  .product-price { font-size: 1.35em; }
  .breadcrumbs { font-size: var(--fs-sm, 14px); margin-block-end: 12px; }
  .breadcrumbs ol { display: flex; flex-wrap: wrap; gap: 4px 8px; list-style: none; margin: 0; padding: 0; opacity: .8; }
  .breadcrumbs li + li::before { content: "›"; margin-inline-end: 8px; opacity: .6; }
  .breadcrumbs a { text-decoration: none; }
  .breadcrumbs a:hover { text-decoration: underline; }
  .product-specs { display: grid; gap: 6px; margin: 0; }
  .product-specs > div { display: flex; gap: 12px; }
  .product-specs dt { min-width: 120px; opacity: .65; }
  .product-specs dd { margin: 0; }
  .product-compat ul { margin: 6px 0 0; padding-inline-start: 20px; }
  .product-options { min-width: 0; margin: 0; padding: 0; border: 0; }
  .product-options legend { padding: 0; margin-block-end: 10px; font-weight: 600; }
  .product-options__list { display: flex; flex-wrap: wrap; gap: 8px; }
  .product-options__item { position: relative; cursor: pointer; }
  .product-options__item input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: inherit; }
  .product-options__item > span { display: grid; place-items: center; min-width: 48px; min-height: 44px; padding: 8px 14px; border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-surface); }
  .product-options__item input:checked + span { border-color: var(--color-brand, currentColor); box-shadow: inset 0 0 0 1px var(--color-brand, currentColor); font-weight: 600; }
  .product-options__item input:focus-visible + span { outline: 2px solid var(--color-brand, currentColor); outline-offset: 2px; }
  .product-options__item:has(input:disabled) { cursor: not-allowed; }
  .product-options__item input:disabled + span { color: var(--color-muted, inherit); background: linear-gradient(to top right, transparent calc(50% - .5px), var(--color-border) 50%, transparent calc(50% + .5px)); }
  .product-options__note { margin: 8px 0 0; font-size: var(--fs-sm, 14px); font-weight: 600; }
  .product-options__note:empty { display: none; }
  .product-colors p { margin: 0 0 10px; }
  .product-colors ul { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
  .product-colors a { display: grid; place-items: center; min-width: 56px; min-height: 56px; border: 1px solid var(--color-border); border-radius: 10px; overflow: hidden; font-size: var(--fs-sm, 14px); text-decoration: none; }
  .product-colors a[aria-current] { border-color: var(--color-brand, currentColor); box-shadow: 0 0 0 1px var(--color-brand, currentColor); }
  .product-colors img { display: block; width: 56px; height: 70px; object-fit: cover; }
  .product-colors__name { padding: 8px 12px; }
  .product-sizes summary { cursor: pointer; font-weight: 600; min-height: 28px; }
  .product-sizes__scroll { overflow-x: auto; margin-block-start: 10px; }
  .product-sizes table { width: 100%; border-collapse: collapse; font-size: var(--fs-sm, 14px); }
  .product-sizes th, .product-sizes td { padding: 8px 12px; border: 1px solid var(--color-border); text-align: start; white-space: nowrap; }
  .product-sizes thead th { background: var(--color-sunken); }
  .map-frame { width: 100%; }
  .ratio-auto { aspect-ratio: auto; }
  .ratio-auto img, .ratio-auto .media-img { width: 100%; height: auto; }
  .product-main.ratio-auto { width: fit-content; max-width: 100%; margin-inline: auto; }
  .product-main.ratio-auto .media-img { width: auto; }
  .product-main.ratio-auto img { width: auto; max-width: 100%; max-height: 90svh; }
  .grid--sized { grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--min)), 1fr)); }
  .grid--sized, .grid:has(> li > .ratio-auto) { align-items: start; }
  .card__options { margin: 0; font-size: var(--fs-sm, 14px); color: var(--color-muted, inherit); }
  .shop-item[hidden], .shop-filter[hidden], .shop-filter__foot[hidden], .shop-filter__none[hidden] { display: none; }
  .shop-filter { position: relative; z-index: 5; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-block-end: 24px; }
  .shop-filter__group { position: relative; }
  .shop-filter__group summary { display: flex; align-items: center; min-height: 44px; padding: 8px 16px; border: 1px solid var(--color-border); border-radius: 999px; background: var(--color-surface); cursor: pointer; list-style: none; }
  .shop-filter__group summary::-webkit-details-marker { display: none; }
  .shop-filter__group summary::after { content: ""; width: 6px; height: 6px; margin-inline-start: 10px; border-inline-end: 1.5px solid currentColor; border-block-end: 1.5px solid currentColor; transform: translateY(-2px) rotate(45deg); }
  .shop-filter__group summary[data-n]::before { content: attr(data-n); order: 1; margin-inline-start: 8px; font-weight: 600; color: var(--color-brand, inherit); }
  .shop-filter__group summary::after { order: 2; }
  .shop-filter__list { position: absolute; inset-block-start: calc(100% + 6px); inset-inline-start: 0; display: grid; gap: 2px; min-width: 200px; max-height: 320px; overflow-y: auto; padding: 8px; border: 1px solid var(--color-border); border-radius: 16px; background: var(--color-surface); }
  .shop-filter__list label { display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 4px 10px; border-radius: 10px; cursor: pointer; }
  .shop-filter__list label:hover { background: var(--color-sunken); }
  .shop-filter__list input { flex: none; width: 18px; height: 18px; margin: 0; accent-color: var(--color-brand, currentColor); }
  .shop-filter__search, .shop-filter__sort { min-height: 44px; padding: 8px 16px; border: 1px solid var(--color-border); border-radius: 999px; background: var(--color-surface); color: inherit; font: inherit; }
  .shop-filter__search { flex: 1 1 220px; min-width: 0; max-width: 320px; font-size: 16px; }
  .shop-filter__sort { max-width: 100%; cursor: pointer; }
  .shop-filter__foot { display: flex; align-items: center; gap: 12px; margin: 0; font-size: var(--fs-sm, 14px); }
  .shop-pages { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; margin-block-start: 32px; }
  .shop-pages[hidden] { display: none; }
  .shop-pages__link { display: grid; place-items: center; min-width: 44px; min-height: 44px; padding: 8px 14px; border: 1px solid var(--color-border); border-radius: 999px; background: var(--color-surface); color: inherit; text-decoration: none; }
  .shop-pages__link:hover { background: var(--color-sunken); }
  .shop-pages__link[aria-current] { border-color: currentColor; background: none; font-weight: 600; }
  .shop-filter__reset { min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; cursor: pointer; }
  @media (max-width: 640px) { .shop-filter__search { flex-basis: 100%; max-width: none; } .shop-filter__group { position: static; } .shop-filter__list { inset-inline: 0; } }
  .product-faq { margin-block-start: 32px; display: grid; gap: 8px; }
  .product-faq details { border: 1px solid color-mix(in srgb, currentColor 18%, transparent); border-radius: 10px; padding: 12px 16px; }
  .product-faq summary { cursor: pointer; font-weight: 600; }
  .product-faq details p { margin: 10px 0 0; }
  .product-thumbs { --cols: 5; --cols-md: 5; --cols-sm: 4; --gap: 10px; }
  .product-thumbs button { padding: 0; border: 0; cursor: pointer; width: 100%; }
  .product-thumbs button[aria-current="true"] { outline: 2px solid var(--color-brand, currentColor); outline-offset: 2px; }
  .product-zoom { display: block; cursor: zoom-in; }
  .lightbox { position: fixed; inset: 0; z-index: 1000; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; background: rgb(0 0 0 / .92); color: #fff; }
  .lightbox[hidden] { display: none; }
  .lightbox__stage { margin: 0; height: 100dvh; display: grid; place-items: center; padding: 56px 8px; }
  .lightbox__stage img { max-width: 100%; max-height: 100%; object-fit: contain; transition: opacity .2s; }
  .lightbox.is-loading .lightbox__stage img { opacity: .35; }
  .lightbox__nav, .lightbox__close { width: 46px; height: 46px; margin: 0 12px; border: 0; border-radius: 999px; background: rgb(255 255 255 / .14); color: #fff; font-size: 30px; line-height: 1; cursor: pointer; }
  .lightbox__nav:hover, .lightbox__close:hover { background: rgb(255 255 255 / .26); }
  .lightbox__nav[hidden] { display: block; visibility: hidden; }
  .lightbox__close { position: absolute; inset-block-start: 12px; inset-inline-end: 12px; margin: 0; }
  .lightbox__count { position: absolute; inset-inline: 0; inset-block-end: 14px; margin: 0; text-align: center; font-size: 14px; opacity: .8; }
  @media (max-width: 640px) { .lightbox { grid-template-columns: minmax(0, 1fr); } .lightbox__nav { position: absolute; inset-block-start: 50%; translate: 0 -50%; z-index: 1; } .lightbox__prev { inset-inline-start: 0; } .lightbox__next { inset-inline-end: 0; } }
  .html-block { display: block; width: 100%; min-height: 80px; border: 0; }
  .text-center { text-align: center; }
  li.text-center { list-style-position: inside; }
  .site-404 { text-align: center; }
  .site-404 .row { justify-content: center; }
  .nav__links { align-items: center; }
  .site-header.header--night .nav__links > .btn { --color-brand: var(--color-on-night); --color-on-brand: var(--color-night); --color-brand-strong: color-mix(in srgb, var(--color-on-night) 84%, var(--color-night)); }
  .site-header :is(.nav__links, .nav__panel) .btn.btn:hover { background: revert-layer; color: revert-layer; text-decoration-color: #0000 !important; }
  .nav__item { position: relative; display: flex; align-items: center; padding-block: 14px; }
  .nav__item--sub > a::after { content: ""; display: inline-block; width: 6px; height: 6px; margin-inline-start: 8px; border-inline-end: 1.5px solid currentColor; border-block-end: 1.5px solid currentColor; transform: translateY(-2px) rotate(45deg); }
  .nav__sub { position: absolute; inset-block-start: 100%; inset-inline-start: -14px; min-width: 210px; padding: 8px; display: none; flex-direction: column; gap: 2px; background: var(--color-surface); color: var(--color-text-secondary); border: 1px solid var(--color-border); border-radius: 16px; box-shadow: var(--shadow-glass); z-index: 20; }
  .nav__item--sub:hover > .nav__sub, .nav__item--sub:focus-within > .nav__sub { display: flex; }
  .nav__sub a { padding: 9px 12px; border-radius: 10px; white-space: nowrap; }
  .nav__sub a:hover { background: var(--color-sunken); color: var(--color-text); }
  .nav__panel-sub { display: grid; padding-inline-start: 14px; }
  .nav__panel-sub a { min-height: 42px; color: var(--color-text-secondary); }
  .footer__sub { display: grid; gap: 8px; margin-block-start: 8px; padding-inline-start: 12px; }
  .footer__link { display: inline-flex; align-items: center; min-height: 28px; }
  .footer__links { row-gap: 2px; }
  .footer__sub { row-gap: 0; margin-block-start: 0; }
  @media (pointer: coarse) { .footer__link, .footer__cookie { min-height: 44px; } .footer__links { row-gap: 0; } .theme-btn { height: 40px; } .cart__qty button { min-width: 44px; min-height: 44px; } .cart__remove { min-height: 44px; } }
  .shop-cart { scroll-margin-block-start: 88px; }
  .shop-cart [data-cart-done]:focus { outline: none; }
  .cart__item { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .cart__photo { flex: none; width: 64px; height: 80px; object-fit: cover; border-radius: 10px; background: var(--color-sunken); }
  .cart__form label[hidden], .cart__choices[hidden], .cart__form [data-dfield][hidden], .cart__suggest[hidden] { display: none; }
  .cart__suggest { max-height: 264px; margin-block-start: 6px; overflow-y: auto; border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-surface); }
  .cart__suggest [role="option"] { padding: 10px 14px; border-block-end: 1px solid var(--color-border); font-size: var(--fs-sm, 14px); cursor: pointer; }
  .cart__suggest [role="option"]:last-child { border-block-end: 0; }
  .cart__suggest [role="option"]:hover, .cart__suggest [aria-selected="true"] { background: var(--color-sunken); }
  .cart__suggest [aria-selected="true"] { box-shadow: inset 3px 0 0 var(--color-brand, currentColor); }
  .cart__note { margin: 0; font-size: var(--fs-sm, 14px); }
  .cart__note:not(:empty) { margin-block-start: 6px; padding: 10px 14px; border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-surface); }
  .cart__form select { border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-surface); color: inherit; padding: 10px 14px; font: inherit; }
  .cart__choices { display: grid; gap: 10px; min-width: 0; margin: 0; padding: 0; border: 0; }
  .cart__choices legend { padding: 0; margin-block-end: 10px; font-weight: 600; }
  .cart__form .cart__choice { display: flex; align-items: flex-start; gap: 12px; padding: 12px 14px; border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-surface); font-size: var(--fs-sm, 14px); cursor: pointer; }
  .cart__form .cart__choice:has(input:disabled) { opacity: .65; cursor: not-allowed; }
  .cart__form .cart__choice:has(input:checked) { border-color: var(--color-brand, currentColor); box-shadow: inset 0 0 0 1px var(--color-brand, currentColor); }
  .cart__form .cart__choice input { flex: none; width: auto; min-height: 0; margin: 3px 0 0; padding: 0; border: 0; background: none; accent-color: var(--color-brand, currentColor); }
  .cart__choice > span { display: grid; gap: 2px; }
  .cart__choice small { color: var(--color-muted, inherit); }
  .cart__form .cart__consent { display: flex; align-items: flex-start; gap: 12px; font-weight: 400; cursor: pointer; }
  .cart__form .cart__consent input { flex: none; width: 20px; height: 20px; min-height: 0; margin: 1px 0 0; padding: 0; accent-color: var(--color-brand, currentColor); }
  .cart__consent a { text-decoration: underline; }
  .cart__delivery { display: grid; gap: 12px; }
  .cart__delivery:not(:has([data-dfield]:not([hidden]))) { display: none; }
  .contact-form .contact-form__form { max-width: 620px; margin: 0 auto; }
  .contact-form .contact-form__form[hidden] { display: none; }
  .cart__form textarea { width: 100%; min-height: 88px; padding: 10px 14px; border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-surface); color: var(--color-text); font: inherit; font-size: 16px; resize: vertical; }
  .contact-form .contact-form__form textarea { min-height: 140px; }
  .contact-form [data-contact-done] { margin-inline: auto; text-align: center; }
  .contact-form [data-contact-done]:focus { outline: none; }
  .cookie-banner { position: fixed; z-index: 900; inset-inline: 16px; inset-block-end: 16px; max-width: 560px; margin-inline: auto; display: grid; gap: 12px; padding: 16px 18px; border: 1px solid var(--color-border); border-radius: var(--radius-lg, 16px); background: var(--color-surface); color: var(--color-text); box-shadow: 0 10px 40px rgb(0 0 0 / .18); font-size: var(--fs-sm, 14px); }
  .cookie-banner[hidden] { display: none; }
  .cookie-banner__text { margin: 0; }
  .cookie-banner__text a { color: inherit; text-decoration: underline; }
  .cookie-banner__btns { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
  .nav__tool { border: 0; background: none; color: inherit; font-family: inherit; cursor: pointer; }
  .nav__tool[hidden] { display: none; }
  .goods { position: relative; }
  .flags { position: absolute; z-index: 2; inset-block-start: 10px; inset-inline-start: 10px; display: flex; flex-wrap: wrap; gap: 4px; max-width: calc(100% - 64px); pointer-events: none; }
  .flag { padding: 4px 9px; border-radius: 999px; background: var(--color-night); color: var(--color-on-night); font-size: 12px; font-weight: 600; line-height: 1.3; }
  .flag--sale { background: light-dark(#c81e1e, #dc2626); color: #fff; }
  .flag[hidden], .product-sale[hidden] { display: none; }
  .goods__tools { position: absolute; z-index: 2; inset-block-start: 8px; inset-inline-end: 8px; display: grid; gap: 6px; }
  .tool { display: grid; place-items: center; width: 40px; height: 40px; padding: 0; border: 0; border-radius: 999px; background: var(--color-surface); color: var(--color-text); box-shadow: 0 0 0 1px var(--color-border); font-size: 18px; cursor: pointer; }
  .tool:hover { background: var(--color-sunken); }
  .tool[aria-pressed="true"] { color: light-dark(#c81e1e, #f87171); }
  .tool[aria-pressed="true"] svg { fill: color-mix(in srgb, currentColor 25%, transparent); }
  .goods__tools .tool[data-compare], .goods__tools .tool[data-quick] { opacity: 0; transition: opacity var(--transition-fast); }
  .goods:is(:hover, :focus-within) .tool, .goods__tools .tool[aria-pressed="true"] { opacity: 1; }
  @media (hover: none) { .goods__tools .tool[data-compare], .goods__tools .tool[data-quick] { display: none; } }
  .goods .media .media__next { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity var(--transition-base); }
  .goods:hover .media .media__next.is-ready { opacity: 1; }
  .product-buy { align-items: stretch; }
  .product-tools { gap: 8px; }
  .product-tools .tool { width: 50px; height: 50px; }
  .product-qty { gap: 0; border: 1px solid var(--color-border); border-radius: 999px; background: var(--color-surface); }
  .product-qty button { min-width: 44px; min-height: 46px; border: 0; font-size: 18px; }
  .product-qty input { width: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-size: 16px; text-align: center; }
  .product-sale { display: flex; flex-wrap: wrap; gap: 4px 10px; margin: 0; font-weight: 600; color: light-dark(#c81e1e, #f87171); }
  .product-sale b { font-variant-numeric: tabular-nums; }
  .buybar { position: fixed; z-index: 40; inset-inline: 0; inset-block-end: var(--dock, 0px); border-block-start: 1px solid var(--color-border); background: var(--color-surface); }
  .buybar[hidden] { display: none; }
  .buybar__in { display: flex; align-items: center; gap: 14px; min-height: 66px; }
  .buybar__in img { flex: none; width: 46px; height: 46px; object-fit: cover; border-radius: 8px; }
  .buybar__title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .buybar .price { flex: none; }
  .buybar .btn { flex: none; }
  @media (max-width: 640px) { .buybar__in { gap: 10px; } .buybar__title { display: none; } .buybar .price { flex: 1; } }
  body:has(.buybar:not([hidden])) { --bar: 66px; padding-block-end: calc(66px + var(--dock, 0px)); }
  .dock { display: none; }
  @media (max-width: 960px) {
    body:has(> .dock) { --dock: 60px; padding-block-end: 60px; }
    body:has(> .dock):has(.buybar:not([hidden])) { padding-block-end: 126px; }
    body:has(> .dock) .nav__tool:not([data-open="compare"]) { display: none; }
    body:has(> .dock) .nav__actions:has(.nav__tool[data-open="compare"]:not([hidden])) a.nav__cart { display: none; }
    .dock { position: fixed; z-index: 45; inset-inline: 0; inset-block-end: 0; display: flex; height: 60px; border-block-start: 1px solid var(--color-border); background: var(--color-surface); }
    .dock__item { position: relative; flex: 1 1 0; min-width: 0; display: grid; align-content: center; justify-items: center; gap: 3px; padding: 0 2px; border: 0; background: none; color: var(--color-text-secondary); font: inherit; font-size: 11px; line-height: 1.2; text-decoration: none; cursor: pointer; }
    .dock__item[aria-current] { color: var(--color-brand); }
    .dock__item svg { width: 22px; height: 22px; }
    .dock__item > span:not(.nav__cart-count) { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dock__item .nav__cart-count { position: absolute; inset-block-start: 4px; inset-inline-start: calc(50% + 6px); }
  }
  .to-top { position: fixed; z-index: 39; inset-inline-end: 16px; inset-block-end: calc(16px + var(--dock, 0px) + var(--bar, 0px)); display: grid; place-items: center; width: 46px; height: 46px; padding: 0; border: 0; border-radius: 999px; background: var(--color-surface); color: var(--color-text); box-shadow: 0 0 0 1px var(--color-border-strong); font-size: 20px; cursor: pointer; }
  .to-top[hidden] { display: none; }
  .to-top:hover { background: var(--color-sunken); }
  .sheet { position: fixed; inset: 0 0 0 auto; width: min(430px, 100vw); max-width: none; height: 100dvh; max-height: none; margin: 0; padding: 0; border: 0; overflow: hidden; background: var(--color-surface); color: var(--color-text); }
  .sheet[open] { display: flex; flex-direction: column; }
  .sheet::backdrop { background: rgb(0 0 0 / .5); }
  .sheet[data-sheet="search"] { inset: 0 0 auto; width: min(720px, 100vw); height: auto; max-height: min(680px, 100dvh); margin-inline: auto; border-radius: 0 0 22px 22px; }
  .sheet[data-sheet="quick"], .sheet[data-sheet="compare"] { inset: 0; width: min(1040px, 100vw - 24px); height: fit-content; max-height: calc(100dvh - 24px); margin: auto; border-radius: 22px; }
  @media (pointer: coarse) { html:has(.sheet[open]) { overflow: hidden; } }
  .sheet__head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 10px 10px 20px; border-block-end: 1px solid var(--color-border); }
  .sheet__title { margin: 0; font-size: 18px; font-weight: 600; line-height: 1.3; }
  .sheet__close { flex: none; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 999px; background: none; color: inherit; font-size: 28px; line-height: 1; cursor: pointer; }
  .sheet__close:hover { background: var(--color-sunken); }
  .sheet__body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 16px 20px 20px; }
  .sheet[data-sheet="quick"] .heading { font-size: clamp(22px, 3vw, 30px); text-align: start; }
  .sheet[data-sheet="quick"] .product-detail > .link { justify-self: end; margin-block-start: 16px; }
  .sheet__note { margin: 0; color: var(--color-text-secondary); }
  .sheet__note:empty { display: none; }
  .goods-list { display: grid; }
  .goods-row { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 4px 14px; padding-block: 12px; border-block-end: 1px solid var(--color-border); }
  .goods-row__pic { grid-row: span 3; display: block; width: 64px; height: 72px; overflow: hidden; border-radius: 10px; background: var(--color-sunken); }
  .goods-row__pic img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .goods-row__name { font-weight: 500; line-height: 1.35; text-decoration: none; }
  .goods-row__name:hover { text-decoration: underline; }
  .goods-row__do { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; margin-block-start: 4px; }
  .text-btn { min-height: 40px; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-size: var(--fs-sm, 14px); text-decoration: underline; cursor: pointer; }
  .search__input { width: 100%; min-height: 50px; padding: 10px 18px; border: 1px solid var(--color-border-strong); border-radius: 999px; background: var(--color-surface); color: inherit; font: inherit; font-size: 16px; }
  .search__note { margin: 12px 0 0; }
  .search__note:empty { display: none; }
  .search__all { display: inline-flex; align-items: center; min-height: 44px; margin-block-start: 8px; text-decoration: underline; }
  .search__all[hidden] { display: none; }
  .compare__scroll { overflow-x: auto; }
  .compare { border-collapse: collapse; font-size: var(--fs-sm, 14px); }
  .compare th, .compare td { min-width: 160px; max-width: 240px; padding: 10px 12px; border-block-end: 1px solid var(--color-border); text-align: start; vertical-align: top; font-weight: 400; }
  .compare tr > :first-child { min-width: 104px; color: var(--color-text-secondary); }
  .compare .goods-row { display: grid; grid-template-columns: minmax(0, 1fr); padding: 0; border: 0; }
  .compare .goods-row__pic { grid-row: auto; width: 100%; height: 140px; }
  .mini__foot { position: sticky; inset-block-end: -20px; display: grid; gap: 10px; margin: 0 -20px -20px; padding: 14px 20px 20px; background: var(--color-surface); }
  .mini__foot[hidden] { display: none; }
  .mini__total { display: flex; justify-content: space-between; gap: 12px; margin: 0; font-size: 17px; }
  .sheet .cart__line { grid-template-columns: minmax(0, 1fr) auto; gap: 10px 12px; }
  .sheet .cart__qty { grid-column: 1; }
  .sheet .cart__line-total { grid-area: 2 / 2; }
  .sheet .cart__remove { grid-area: 1 / 2; justify-self: end; }
  .freebar { display: grid; gap: 6px; font-size: var(--fs-sm, 14px); }
  .freebar[hidden] { display: none; }
  .freebar p { margin: 0; }
  .freebar progress { width: 100%; height: 8px; appearance: none; border: 0; border-radius: 999px; overflow: hidden; background: var(--color-sunken); }
  .freebar progress::-webkit-progress-bar { background: var(--color-sunken); }
  .freebar progress::-webkit-progress-value { background: var(--color-success, #22c55e); }
  .freebar progress::-moz-progress-bar { background: var(--color-success, #22c55e); }
  .shop-cart .freebar { max-width: 560px; margin: 16px 0 0 auto; }
  .shop-toast { position: fixed; z-index: 950; inset-inline: 16px; inset-block-end: calc(16px + var(--dock, 0px) + var(--bar, 0px)); width: fit-content; max-width: 480px; margin-inline: auto; display: flex; align-items: center; gap: 14px; min-height: 48px; padding: 6px 18px; border-radius: 16px; background: var(--color-night); color: var(--color-on-night); font-size: var(--fs-sm, 14px); }
  .shop-toast[hidden] { display: none; }
  .shop-filter__price label { gap: 8px; }
  .shop-filter__price label > span { min-width: 28px; }
  .shop-filter__price label input { flex: 1; width: 120px; height: 44px; padding: 8px 12px; border: 1px solid var(--color-border); border-radius: 10px; background: var(--color-surface); color: inherit; font: inherit; font-size: 16px; }
  .cookie-banner { inset-block-end: calc(16px + var(--dock, 0px)); }
  .footer__cookie { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; cursor: pointer; opacity: .8; }
}
` + MORE_CSS;

/** Рантайм сайту: частини, з яких sitePage складає JS сторінки. Частина потрапляє на сторінку, лише коли в її HTML є `when`.
 * Кожна — самодостатня функція (береться через toString), спільне лежить у S: $$, root, а після cart — money, load, save, update.
 * Класи, які частина додає сама, пиши в class="…", className = "…" або classList.x("…"): за ними відбирається CSS (runtimeTokens). */
/* Написи в них — позначки: "@@ключ@@" у подвійних лапках, @@html:ключ@@ у розмітці всередині '…', @@path:shop@@ — адреса, "@@js:money@@" — вираз.
 * Замінює fillRuntime. Слова в примітці замовлення (Доставка, Оплата, буд., кв.) — для CRM, покупець їх не бачить. */
const RUNTIME = [
	{ when: /\sdata-theme-set=/, run: function theme({ $$, root }) {
	const applyTheme = (t) => {
		root.classList.remove("light", "dark");
		if (t === "light" || t === "dark") root.classList.add(t);
		$$("[data-theme-set]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeSet === (t || "system"))));
	};
	let saved = null;
	try { saved = localStorage.getItem("site-theme"); } catch (e) {}
	applyTheme(saved || "system");
	$$("[data-theme-set]").forEach((b) => b.addEventListener("click", () => {
		const t = b.dataset.themeSet;
		try { t === "system" ? localStorage.removeItem("site-theme") : localStorage.setItem("site-theme", t); } catch (e) {}
		applyTheme(t);
	}));
	} },
	{ when: /\bnav__menu-btn\b/, run: function menu() {
	const menuBtn = document.querySelector(".nav__menu-btn"), panel = document.getElementById("nav-panel");
	if (menuBtn && panel) {
		const set = (open) => { menuBtn.setAttribute("aria-expanded", String(open)); panel.hidden = !open; };
		menuBtn.addEventListener("click", () => set(menuBtn.getAttribute("aria-expanded") !== "true"));
		document.addEventListener("keydown", (e) => e.key === "Escape" && set(false));
		panel.addEventListener("click", (e) => e.target.closest("a") && set(false));
	}
	} },
	{ when: /\sdata-(?:cart-count|add-to-cart|cart)(?=[\s=>])/, run: function cartState(S) {
	const { $$ } = S;
	const SYM = { UAH: "@@curUAH@@", USD: "@@curUSD@@", EUR: "@@curEUR@@", PLN: "@@curPLN@@" };
	S.money = (minor, cur) => "@@js:money@@";
	S.max = 999; // стільки штук одного товару приймає сервер (MAX_QTY у crm-public)
	S.same = (a, b) => a.slug === b.slug && (a.variant || "") === (b.variant || ""); // різні розміри одного товару — різні рядки кошика
	S.load = () => { try { return JSON.parse(localStorage.getItem("site-cart") || "[]").filter((x) => x && x.slug && x.qty > 0); } catch (e) { return []; } };
	S.save = (c) => { try { localStorage.setItem("site-cart", JSON.stringify(c)); } catch (e) {} S.update(); };
	S.update = () => {
		const n = S.load().reduce((s, x) => s + x.qty, 0);
		$$("[data-cart-count]").forEach((el) => { el.textContent = n; el.hidden = !n; });
		S.render?.();
	};
	S.update();
	// кошик змінили в іншій вкладці або повернулися «Назад» на збережену сторінку: інакше на екрані лишилися б старі товари й сума
	addEventListener("storage", (e) => { if (!e.key || e.key === "site-cart") S.update(); });
	addEventListener("pageshow", (e) => { if (e.persisted) S.update(); });
	} },
	/* Події для лічильників (consentRuntime); без лічильників цієї частини на сайті немає. Стоїть перед рештою кошика: та бере вже цей S.save.
	 * Що додали й прибрали, видно з різниці кошика до й після, хоч би яка кнопка його змінила. */
	{ when: /\bsiteTrack\b[\s\S]*\sdata-(?:cart-count|add-to-cart|cart|view-item)(?=[\s=>])/, run: function shopEvents(S) {
	const { load, save } = S, page = document.querySelector("[data-cart]"), rate = +(page || document.querySelector("[data-shop-layer]"))?.dataset.usdRate || 0;
	let sold = false;
	S.track = (name, list, more) => {
		if (name === "purchase") sold = true;
		if (!list.length) return;
		try { // лічильник не має зламати кошик
			const own = (x) => x.currency || "UAH", cur = list.every((x) => own(x) === own(list[0])) ? own(list[0]) : "UAH";
			const price = (x) => (own(x) === cur ? x.price : own(x) === "USD" && rate ? Math.round(x.price * rate) : NaN), sum = list.reduce((n, x) => n + price(x) * x.qty, 0);
			window.siteTrack(name, {
				...more, currency: cur, ...(Number.isNaN(sum) ? {} : { value: sum / 100 }),
				items: list.map((x) => ({ item_id: x.feed || x.id || x.slug, item_name: x.title, ...(x.variant ? { item_variant: x.variant } : {}), ...(Number.isNaN(price(x)) ? {} : { price: price(x) / 100 }), quantity: x.qty })),
			});
		} catch (e) {}
	};
	const more = (a, b) => a.map((x) => ({ ...x, qty: x.qty - (b.find((y) => S.same(x, y))?.qty || 0) })).filter((x) => x.qty > 0);
	S.save = (c) => {
		const was = load();
		save(c);
		if (sold) { sold = false; return; } // кошик спорожнів, бо його купили
		S.track("add_to_cart", more(c, was));
		S.track("remove_from_cart", more(was, c));
	};
	const seen = document.querySelector("[data-view-item]");
	if (seen) S.track("view_item", [JSON.parse(seen.dataset.viewItem)]);
	if (page) {
		S.track("view_cart", load());
		page.querySelector("[data-cart-form]")?.addEventListener("input", () => S.track("begin_checkout", load()), { once: true });
	}
	} },
	/* Пошук словами: у каталозі й у шапці однаково */
	{ when: /\sdata-shop-(?:filter|layer)(?=[\s=>])/, run: function seek(S) {
	S.flat = (t) => String(t || "").toLowerCase().replace(/[ʼ’‘`]/g, "'");
	// без останньої літери довгого слова: «куртки» знаходить «куртка»
	S.words = (t) => S.flat(t).split(/\s+/).filter(Boolean).map((w) => (/^\p{L}{5,}$/u.test(w) ? w.slice(0, -1) : w));
	} },
	/* Спільне для функцій магазину: вікна (S.sheet), перелік товарів (S.goods), списки в браузері (S.read, S.write), повідомлення (S.say).
	 * S.open — що відкривають кнопки data-open. Немає такого ключа — посилання веде, куди написано. */
	{ when: /\sdata-shop-layer(?=[\s=>])/, run: function shopLayer(S) {
	const { $$ } = S, L = document.querySelector("[data-shop-layer]").dataset, root = new URL(L.root, location.href), mem = {};
	const key = (k) => "site-" + k + ":" + root.pathname; // на одному домені буває кілька сайтів
	S.shop = L;
	S.open = {};
	S.at = (u) => (u ? new URL(u, root).href : "");
	S.read = (k) => {
		if (mem[k]) return [...mem[k]];
		try { const v = JSON.parse(localStorage.getItem(key(k)) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch (e) { return []; }
	};
	S.write = (k, v) => { try { localStorage.setItem(key(k), JSON.stringify(v)); } catch (e) { mem[k] = v; } }; // памʼять закрито — тримаємо, доки відкрито сторінку
	let wait = null;
	S.goods = () => (wait = wait || fetch(L.goods).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((j) => j.goods).catch((e) => { wait = null; throw e; }));
	let bar = null, timer = 0;
	S.sheet = (name, title) => {
		let d = document.getElementById("sheet-" + name);
		if (!d) {
			d = document.createElement("dialog");
			d.id = "sheet-" + name;
			d.className = "sheet";
			d.setAttribute("data-sheet", name);
			d.setAttribute("aria-label", title);
			d.innerHTML = '<div class="sheet__head"><h2 class="sheet__title"></h2><button type="button" class="sheet__close" aria-label="@@html:close@@">×</button></div><div class="sheet__body"></div>';
			d.querySelector("h2").textContent = title;
			d.addEventListener("click", (e) => { if (e.target === d || e.target.closest(".sheet__close")) d.close(); });
			document.body.append(d);
		}
		$$("dialog[open]").forEach((x) => x !== d && x.close());
		if (bar) bar.hidden = true;
		if (!d.open) d.showModal();
		return d.querySelector(".sheet__body");
	};
	document.addEventListener("click", (e) => {
		const b = e.target.closest("[data-open]"), show = b && S.open[b.dataset.open];
		if (!show || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		show();
	});
	/** Коротке повідомлення; list — вікно, яке відкриє кнопка поруч. */
	S.say = (text, list) => {
		if (!bar) { bar = document.createElement("div"); bar.className = "shop-toast"; bar.setAttribute("role", "status"); }
		const at = document.querySelector("dialog[open]") || document.body, p = document.createElement("span");
		if (bar.parentElement !== at) at.append(bar); // над відкритим вікном видно лише те, що в ньому
		p.textContent = text;
		bar.replaceChildren(p);
		if (list && S.open[list]) {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "text-btn";
			b.textContent = "@@openList@@";
			b.addEventListener("click", () => { bar.hidden = true; S.open[list](); });
			bar.append(b);
		}
		bar.hidden = false;
		clearTimeout(timer);
		timer = setTimeout(() => { bar.hidden = true; }, 5000);
	};
	const price = (g) => {
		const box = document.createElement("div"), now = document.createElement("span");
		box.className = "price";
		now.className = "strong";
		now.textContent = g.p;
		box.append(now);
		if (g.w) { const was = document.createElement("s"); was.className = "card__was"; was.textContent = g.w; box.append(" ", was); }
		return box;
	};
	const photo = (a, g) => {
		if (!g.i) return a;
		const img = document.createElement("img");
		img.alt = ""; // назва поруч
		img.loading = "lazy";
		img.addEventListener("error", () => img.remove());
		img.src = S.at(g.i);
		a.append(img);
		return a;
	};
	const link = (g) => { const a = document.createElement("a"); a.href = S.at(g.u); return a; };
	/** Товар рядком: фото, назва, ціна; nodes — що стоїть під ними. */
	S.row = (g, ...nodes) => {
		const el = document.createElement("article"), pic = photo(link(g), g), name = link(g);
		el.className = "goods-row";
		pic.className = "goods-row__pic"; // класи — лише className = "…": за ними сайт добирає стилі
		name.className = "goods-row__name";
		pic.tabIndex = -1;
		pic.setAttribute("aria-hidden", "true");
		name.textContent = g.t;
		el.append(pic, name, price(g));
		if (nodes.length) { const box = document.createElement("div"); box.className = "goods-row__do"; box.append(...nodes); el.append(box); }
		return el;
	};
	/** Товар карткою, як у каталозі. */
	S.card = (g) => {
		const li = document.createElement("li"), pic = photo(link(g), g), name = document.createElement("h3"), a = link(g), box = document.createElement("div"), art = document.createElement("article");
		pic.tabIndex = -1;
		pic.setAttribute("aria-hidden", "true");
		pic.className = "media zoom ratio-1";
		a.className = "card__link";
		a.textContent = g.t;
		name.className = "title";
		name.append(a);
		box.className = "stack";
		box.append(name, price(g));
		art.append(pic, box);
		li.append(art);
		return li;
	};
	/** Кнопка купівлі для товару з переліку: з розмірами — на його сторінку. */
	S.buy = (g) => {
		if (!g.a) { const no = document.createElement("span"); no.className = "card__soldout"; no.textContent = "@@outOfStock@@"; return no; }
		if (g.o) { const a = link(g); a.className = "btn btn--sm"; a.textContent = "@@chooseOption@@"; return a; }
		if (g.n) { const a = link(g); a.className = "btn btn--sm"; a.textContent = "@@details@@"; return a; }
		const b = document.createElement("button");
		b.type = "button";
		b.className = "btn btn--sm";
		b.textContent = "@@addToCart@@";
		b.setAttribute("aria-label", "@@addToCart@@" + ": " + g.t);
		Object.assign(b.dataset, { addToCart: "", productSlug: g.s, productId: g.id, productCrmId: g.crm || "", productSku: g.sku || "", productTitle: g.t, productPriceMinor: g.m, productCurrency: g.cur, ...(g.big ? { productBig: "" } : {}), ...(g.i ? { productImage: S.at(g.i) } : {}) });
		return b;
	};
	S.textBtn = (text, run) => { const b = document.createElement("button"); b.type = "button"; b.className = "text-btn"; b.textContent = text; b.addEventListener("click", run); return b; };
	} },
	/* Рядки кошика — для сторінки кошика й бічного */
	{ when: /\sdata-(?:cart(?=[\s=>])|open="cart")/, run: function cartLines(S) {
	/** each, remove — написи блоку «Кошик». */
	S.lines = (box, each, remove) => box.replaceChildren(...S.load().map((x, i) => {
		const row = document.createElement("div");
		row.className = "cart__line";
		row.dataset.i = i;
		row.item = x;
		row.innerHTML = '<div class="cart__item"><div><a class="cart__title"></a><div class="cart__unit-price"></div></div></div><div class="cart__qty"><button type="button" data-q="-1" aria-label="@@html:cartLess@@">−</button><span class="cart__count"></span><button type="button" data-q="1" aria-label="@@html:cartMore@@">+</button></div><b class="cart__line-total"></b><button type="button" class="cart__remove"></button>';
		const a = row.querySelector("a");
		a.textContent = x.title;
		if (x.url) a.href = x.url;
		if (x.img) {
			const pic = document.createElement("img");
			pic.className = "cart__photo";
			pic.alt = ""; // назва поруч
			pic.addEventListener("error", () => pic.remove()); // фото вже немає на сайті
			pic.src = x.img;
			row.querySelector(".cart__item").prepend(pic);
		}
		row.querySelector(".cart__unit-price").textContent = S.money(x.price, x.currency) + " " + each;
		row.querySelector(".cart__count").textContent = x.qty;
		row.querySelector('[data-q="-1"]').disabled = x.qty <= 1;
		row.querySelector('[data-q="1"]').disabled = x.qty >= S.max;
		row.querySelector(".cart__line-total").textContent = S.money(x.price * x.qty, x.currency);
		row.querySelector(".cart__remove").textContent = remove || "×";
		return row;
	}));
	S.sum = () => {
		const sum = {};
		S.load().forEach((x) => (sum[x.currency] = (sum[x.currency] || 0) + x.price * x.qty));
		return Object.entries(sum).map(([cur, v]) => S.money(v, cur)).join(" + ");
	};
	S.steps = (box) => box.addEventListener("click", (e) => {
		const row = e.target.closest(".cart__line");
		if (!row) return;
		// за товаром, а не за номером рядка: кошик могла змінити інша вкладка
		const c = S.load(), i = c.findIndex((x) => S.same(x, row.item)), x = c[i];
		if (!x) return S.update();
		const qb = e.target.closest("[data-q]");
		if (qb) {
			x.qty = Math.max(1, Math.min(S.max, x.qty + +qb.dataset.q));
			S.save(c);
			box.querySelector('[data-i="' + i + '"] [data-q="' + qb.dataset.q + '"]')?.focus(); // рядки намальовано наново
		}
		else if (e.target.closest(".cart__remove")) { c.splice(i, 1); S.save(c); }
	});
	const L = document.querySelector("[data-shop-layer]")?.dataset || {}, from = +L.free || 0;
	/** Скільки лишилося до безкоштовної доставки, у копійках; null — межі немає або в кошику ціни без курсу. */
	S.freeLeft = () => {
		const uah = S.load().map((x) => (x.currency === "UAH" ? x.price : x.currency === "USD" && +L.usdRate ? Math.round(x.price * L.usdRate) : NaN) * x.qty), sum = uah.reduce((a, b) => a + b, 0);
		return from && uah.length && !Number.isNaN(sum) ? Math.max(0, from - sum) : null;
	};
	S.freeFrom = from;
	S.freeBar = (box) => {
		const left = S.freeLeft();
		if (!box) return;
		box.hidden = left == null;
		if (left == null) return;
		box.querySelector("p").textContent = left ? "@@freeLeft@@".replace("{price}", () => S.money(left, "UAH")) : "@@freeDone@@";
		box.querySelector("progress").value = Math.round(((from - left) / from) * 100);
	};
	} },
	{ when: /\sdata-open="cart"/, run: function miniCart(S) {
	if (document.querySelector("[data-cart]")) return; // сторінка кошика й так перед очима
	let box = null;
	S.render = () => {
		if (!box) return;
		const n = S.load().length;
		box.querySelector(".mini__empty").hidden = n > 0;
		box.querySelector(".mini__foot").hidden = !n;
		S.lines(box.querySelector(".mini__lines"), "@@cartEach@@", "@@cartRemove@@");
		box.querySelector(".mini__total b").textContent = S.sum();
		S.freeBar(box.querySelector(".freebar"));
	};
	S.open.cart = () => {
		const body = S.sheet("cart", "@@cart@@");
		if (!box) {
			box = body;
			body.innerHTML = '<p class="mini__empty sheet__note">@@html:cartEmpty@@</p><div class="mini__lines"></div><div class="mini__foot"><div class="freebar" hidden><p></p><progress max="100" value="0"></progress></div><p class="mini__total"><span>@@html:cartTotal@@</span> <b></b></p><a class="btn btn--lg">@@html:checkout@@</a><button type="button" class="btn btn--lg btn--soft">@@html:keepShopping@@</button></div>';
			body.querySelector(".mini__foot a").href = S.shop.cartUrl;
			body.querySelector(".mini__foot button").addEventListener("click", () => body.closest("dialog").close());
			S.steps(body);
		}
		S.render();
	};
	} },
	{ when: /\sdata-add-to-cart(?=[\s=>])/, run: function addToCart(S) {
	/* Кількість на сторінці товару: одне поле на «Додати в кошик» і «Купити зараз» */
	const amount = (b) => b.closest(".product-buy")?.querySelector("[data-qty] input");
	const whole = (i) => Math.max(1, Math.min(S.max, Math.floor(+i.value) || 1));
	document.addEventListener("click", (e) => {
		const s = e.target.closest("[data-step]"), i = s?.parentElement.querySelector("input");
		if (i) i.value = Math.max(1, Math.min(S.max, whole(i) + +s.dataset.step));
	});
	document.addEventListener("change", (e) => { if (e.target.closest("[data-qty]")) e.target.value = whole(e.target); });
	document.addEventListener("click", (e) => {
		const b = e.target.closest("[data-add-to-cart]");
		if (!b) return;
		const o = S.option ? S.option(b) : {};
		if (!o) return; // розмір ще не обрано
		const d = { ...b.dataset, ...o }, c = S.load(), qty = amount(b), n = qty ? whole(qty) : 1, now = "buyNow" in b.dataset;
		const card = b.closest("article");
		const it = { slug: d.productSlug, id: d.productId, crmId: d.productCrmId || "", sku: d.productSku || "", title: d.productTitle, price: +d.productPriceMinor || 0, currency: d.productCurrency || "UAH", qty: n, ...(d.productFeed ? { feed: d.productFeed } : {}), ...(d.productImage ? { img: new URL(d.productImage, location.href).href } : {}), url: d.productUrl || (card ? (card.querySelector("a[href]") || {}).href : location.href), ...(d.productVariant ? { variant: d.productVariant } : {}), big: "productBig" in d }; // big — не вміщується в поштомат
		const was = c.find((x) => S.same(x, it));
		// уже в кошику: ціна, назва й фото — нинішні, а «Купити зараз» двічі — не подвійне замовлення
		if (was) Object.assign(was, it, { qty: now ? Math.max(was.qty, n) : Math.min(S.max, was.qty + n) });
		else c.push(it);
		S.save(c);
		if (now) { location.href = S.shop.cartUrl; return; }
		if (S.open?.cart) S.open.cart();
		b.dataset.label = b.dataset.label || b.textContent;
		b.textContent = "@@inCart@@";
		clearTimeout(b._t);
		b._t = setTimeout(() => (b.textContent = b.dataset.label), 1600);
	});
	} },
	/* Розмір (чи інший вибір) на сторінці товару: обраний підставляє в кнопку «Додати в кошик» свій ID у CRM, назву й ціну. Адреса з ?option=… відкриває товар уже з вибором. */
	{ when: /\sdata-options(?=[\s=>])/, run: function options(S) {
	const { $$ } = S;
	S.options = (root) => $$("[data-options]", root).forEach((box) => {
		const page = box.closest(".product-detail"), now = $$("[data-price-now]", page), was = $$("[data-price-was]", page), flag = page.querySelector(".flag--sale"), all = $$("input", box), free = all.filter((i) => !i.disabled), own = !box.closest("dialog"); // у вікні адресу сторінки не чіпаємо
		const show = (i) => {
			const cost = +i.dataset.priceMinor, old = was.length ? +was[0].dataset.priceWas : 0;
			now.forEach((x) => { x.textContent = S.money(cost, box.dataset.currency); });
			// дорожчий розмір може коштувати стільки, як стара ціна, чи більше: тоді знижки на нього немає
			was.forEach((x) => { x.hidden = !(old > cost); });
			if (flag && old) { flag.hidden = !(old > cost); flag.textContent = "@@saleBadge@@".replace("{n}", Math.round((1 - cost / old) * 100)); }
			box.querySelector("[data-options-note]").textContent = "";
		};
		const want = new URLSearchParams(location.search).get("option"), first = free.find((i) => i.value === want) || free.find((i) => i.checked) || (all.length === 1 && free[0]);
		if (first) { first.checked = true; show(first); }
		box.addEventListener("change", (e) => {
			show(e.target);
			if (own) try { history.replaceState(history.state, "", "?option=" + encodeURIComponent(e.target.value) + location.hash); } catch (err) {}
		});
	});
	S.options(document);
	/** Обране для кнопки: {} — вибору в товару немає, null — ще не обрано. */
	S.option = (b) => {
		const box = "productOptions" in b.dataset && b.closest(".product-detail")?.querySelector("[data-options]");
		if (!box) return {};
		const i = box.querySelector("input:checked");
		if (!i) {
			box.querySelector("[data-options-note]").textContent = "@@pickOption@@";
			box.querySelector("input:not(:disabled)")?.focus();
			return null;
		}
		return { productVariant: i.value, productTitle: i.dataset.title, productCrmId: i.dataset.crmId, productSku: i.dataset.sku, productPriceMinor: i.dataset.priceMinor, ...(i.dataset.feed ? { productFeed: i.dataset.feed } : {}) };
	};
	} },
	/* Каталог: фільтри й пошук ховають картки на місці, сортування їх переставляє; обране лежить в адресі, тож «Назад» і надіслане посилання його повертають.
	 * Каталог на кілька сторінок (data-cards): решту карток довантажуємо, лише коли шукають, відбирають чи сортують; скинули — знову картки своєї сторінки */
	{ when: /\sdata-shop-filter(?=[\s=>])/, run: function shopFilter(S) {
	const { $$, flat } = S;
	$$("[data-shop-filter]").forEach((form) => {
		const box = form.parentElement, groups = $$("details", form), inputs = $$("input[type=checkbox]", form), find = form.querySelector("[data-filter-search]"), sort = form.querySelector("[data-filter-sort]"), none = box.querySelector("[data-filter-none]");
		const min = form.querySelector("[data-filter-min]"), max = form.querySelector("[data-filter-max]"), edge = (i) => (i && i.value.trim() !== "" && +i.value >= 0 ? +i.value : null);
		const read = (list) => list.map((el) => { const v = JSON.parse(el.dataset.fv); return { el, v, price: +el.dataset.price || 0, text: flat([el.querySelector(".title")?.textContent, el.dataset.find, ...Object.values(v).flat()].join(" ")) }; }), names = new Set(inputs.map((i) => i.name));
		const own = read($$("[data-fv]", box)), grid = own.length ? own[0].el.parentElement : null, src = form.dataset.cards, pages = box.querySelector("[data-shop-pages]");
		const foot = form.querySelector("[data-filter-foot]"), found = form.querySelector("[data-filter-found]");
		let order = "", items = own, all = src ? null : own, wait = null;
		const load = () => (wait = wait || fetch(src).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((j) => {
			const t = document.createElement("template");
			t.innerHTML = j.catalog.join("").split("{{root}}").join(form.dataset.root);
			all = read($$("[data-fv]", t.content));
		}).catch((err) => { wait = null; throw err; }));
		const keep = (keys, on, text, by) => {
			const q = new URLSearchParams(location.search);
			[...names, "q", "sort", "min", "max"].forEach((k) => q.delete(k));
			keys.forEach((k) => on[k].forEach((x) => q.append(k, x)));
			if (text) q.set("q", text);
			if (by) q.set("sort", by);
			if (edge(min) != null) q.set("min", edge(min));
			if (edge(max) != null) q.set("max", edge(max));
			try { history.replaceState(history.state, "", location.pathname + (String(q) ? "?" + q : "") + location.hash); } catch (err) {}
		};
		const apply = (store) => {
			const on = {};
			let n = 0;
			inputs.forEach((i) => { if (i.checked) (on[i.name] = on[i.name] || []).push(i.value); });
			const keys = Object.keys(on), text = find ? find.value.trim() : "", words = S.words(text), low = edge(min), high = edge(max), cost = low != null || high != null;
			const by = sort ? sort.value : "";
			if (store) keep(keys, on, text, by);
			groups.forEach((g) => { const k = g.contains(min) ? +cost : g.querySelectorAll("input:checked").length, s = g.querySelector("summary"); k ? s.setAttribute("data-n", k) : s.removeAttribute("data-n"); });
			const picked = keys.length || words.length || cost || by;
			if (picked && !all) {
				found.textContent = "@@catalogLoading@@";
				foot.hidden = false;
				load().then(() => apply(), () => { found.textContent = "@@catalogError@@"; });
				return;
			}
			const next = picked ? all : own;
			if (next !== items) { items = next; order = ""; grid.replaceChildren(...items.map((x) => x.el)); S.mark?.(); }
			if (pages) pages.hidden = !!picked;
			// «Показати»: зі знижкою і в наявності — разом, решта полів — будь-яке з обраних значень
			items.forEach(({ el, v, price, text: t }) => { el.hidden = !(keys.every((k) => (k === "show" ? on[k].every((x) => (v[k] || []).includes(x)) : (v[k] || []).some((x) => on[k].includes(x)))) && words.every((w) => t.includes(w)) && (!cost || price > 0) && (low == null || price >= low) && (high == null || price <= high)); if (!el.hidden) n++; });
			if (by !== order && grid) {
				order = by;
				const list = by ? [...items].sort((a, b) => !a.price - !b.price || (by === "dear" ? b.price - a.price : a.price - b.price)) : items;
				grid.append(...list.map((x) => x.el));
			}
			foot.hidden = !keys.length && !words.length && !cost;
			found.textContent = keys.length || words.length || cost ? "@@filterFound@@".replace("{n}", n) : "";
			none.textContent = words.length ? "@@searchNone@@" : "@@filterNone@@";
			none.hidden = n > 0;
		};
		const q = new URLSearchParams(location.search);
		inputs.forEach((i) => { i.checked = q.getAll(i.name).includes(i.value); });
		if (find) find.value = q.get("q") || "";
		if (min) { min.value = q.get("min") || ""; max.value = q.get("max") || ""; }
		if (sort) sort.value = ["cheap", "dear"].includes(q.get("sort")) ? q.get("sort") : "";
		form.hidden = false;
		apply();
		form.addEventListener("change", () => apply(true));
		[find, min, max].forEach((i) => i?.addEventListener("input", () => apply())); // адресу міняє change: Safari обмежує кількість її змін
		form.addEventListener("submit", (e) => e.preventDefault());
		form.querySelector("[data-filter-reset]").addEventListener("click", () => { inputs.forEach((i) => { i.checked = false; }); [find, min, max].forEach((i) => { if (i) i.value = ""; }); apply(true); (find || groups[0].querySelector("summary")).focus(); });
		const shut = (but) => groups.forEach((g) => { if (g !== but) g.open = false; });
		document.addEventListener("click", (e) => shut(e.target.closest("details")));
		document.addEventListener("keydown", (e) => { const g = e.key === "Escape" && groups.find((x) => x.open); if (g) { g.open = false; g.querySelector("summary").focus(); } });
	});
	} },
	{ when: /\sdata-gallery-(?:zoom|thumb)(?=[\s=>])/, run: function gallery({ $$, root }) {
	document.addEventListener("click", (e) => {
		const zoom = e.target.closest("[data-gallery-zoom]");
		if (zoom) {
			e.preventDefault();
			const box = zoom.closest(".product-detail") || document;
			const ths = $$("[data-gallery-thumb]", box);
			const list = ths.length
				? ths.map((t) => ({ src: t.dataset.full, alt: (t.querySelector("img") || {}).alt || "" }))
				: [{ src: zoom.getAttribute("href"), alt: (zoom.querySelector("img") || {}).alt || "" }];
			openLightbox(list, +zoom.dataset.i || 0, zoom);
			return;
		}
		const th = e.target.closest("[data-gallery-thumb]");
		if (th) {
			const box = th.closest(".product-detail"), main = box?.querySelector("[data-gallery-main]"), img = th.querySelector("img");
			if (main && img) {
				main.removeAttribute("srcset");
				main.src = th.dataset.md || img.currentSrc || img.src;
				main.alt = img.alt;
				const z = main.closest("[data-gallery-zoom]");
				if (z) { if (th.dataset.full) z.href = th.dataset.full; z.dataset.i = th.dataset.i || 0; }
				$$("[data-gallery-thumb]", box).forEach((t) => (t === th ? t.setAttribute("aria-current", "true") : t.removeAttribute("aria-current")));
			}
		}
	});

	/* Повноекранний слайдер: великі файли (до 3000 px) вантажаться лише тут, по одному */
	let lb = null, lbList = [], lbI = 0, lbBack = null, lbX = null;
	function lbShow(i) {
		lbI = (i + lbList.length) % lbList.length;
		const it = lbList[lbI], img = lb.querySelector("img");
		lb.classList.add("is-loading");
		img.onload = img.onerror = () => lb.classList.remove("is-loading");
		img.src = it.src;
		img.alt = it.alt;
		lb.querySelector(".lightbox__count").textContent = lbList.length > 1 ? lbI + 1 + " / " + lbList.length : "";
		lb.querySelectorAll(".lightbox__nav").forEach((b) => (b.hidden = lbList.length < 2));
	}
	function lbClose() {
		if (!lb || lb.hidden) return;
		lb.hidden = true;
		lb.querySelector("img").removeAttribute("src");
		root.style.overflow = "";
		if (lbBack) lbBack.focus();
	}
	function openLightbox(list, i, from) {
		if (!lb) {
			lb = document.createElement("div");
			lb.className = "lightbox";
			lb.hidden = true;
			lb.setAttribute("role", "dialog");
			lb.setAttribute("aria-modal", "true");
			lb.setAttribute("aria-label", "@@photoViewer@@");
			lb.innerHTML = '<button type="button" class="lightbox__nav lightbox__prev" aria-label="@@html:prevPhoto@@">‹</button><figure class="lightbox__stage"><img alt=""></figure><button type="button" class="lightbox__nav lightbox__next" aria-label="@@html:nextPhoto@@">›</button><button type="button" class="lightbox__close" aria-label="@@html:close@@">×</button><p class="lightbox__count"></p>';
			document.body.appendChild(lb);
			lb.addEventListener("click", (e) => {
				if (e.target.closest(".lightbox__prev")) lbShow(lbI - 1);
				else if (e.target.closest(".lightbox__next")) lbShow(lbI + 1);
				else if (e.target.closest(".lightbox__close") || e.target === lb || e.target.classList.contains("lightbox__stage")) lbClose();
			});
			lb.addEventListener("touchstart", (e) => (lbX = e.touches[0].clientX), { passive: true });
			lb.addEventListener("touchend", (e) => {
				if (lbX == null || lbList.length < 2) return;
				const dx = e.changedTouches[0].clientX - lbX;
				lbX = null;
				if (Math.abs(dx) > 40) lbShow(lbI + (dx < 0 ? 1 : -1));
			});
			document.addEventListener("keydown", (e) => {
				if (!lb || lb.hidden) return;
				if (e.key === "Escape") lbClose();
				else if (e.key === "ArrowLeft") lbShow(lbI - 1);
				else if (e.key === "ArrowRight") lbShow(lbI + 1);
			});
		}
		lbList = list.filter((x) => x.src);
		if (!lbList.length) return;
		lbBack = from || null;
		lb.hidden = false;
		root.style.overflow = "hidden";
		lbShow(i || 0);
		lb.querySelector(".lightbox__close").focus();
	}
	} },
	{ when: /\sdata-cart(?=[\s=>])/, run: function cartPage(S) {
	const { $$, load, save } = S;
	const cart = document.querySelector("[data-cart]");
	function renderCart() {
		const c = load(), L = cart.dataset;
		cart.querySelector("[data-cart-empty]").hidden = c.length > 0 || !cart.querySelector("[data-cart-done]").hidden;
		cart.querySelector("[data-cart-full]").hidden = !c.length;
		S.lines(cart.querySelector("[data-cart-lines]"), L.each || "", L.remove);
		cart.querySelector("[data-cart-total]").textContent = S.sum();
		S.freeBar(cart.querySelector("[data-freebar]"));
	}
	S.render = renderCart;
	renderCart();

	S.steps(cart);
	const form = cart.querySelector("[data-cart-form]");
	// Доставка: показуємо лише поля обраного способу (місто, відділення, адреса)
	const dset = form?.querySelector("[data-delivery]");
	const dpick = () => form.querySelector("[name=delivery]:checked");
	const dfields = (r) => (r ? (r.dataset.fields || "").split(",").filter(Boolean) : []);
	const syncDelivery = () => {
		if (!dset) return;
		const r = dpick(), f = dfields(r);
		$$("[data-dfield]", dset).forEach((l) => {
			const on = f.includes(l.dataset.dfield), inp = l.querySelector("input");
			l.hidden = !on;
			inp.required = on && !("optional" in inp.dataset);
		});
		const bl = dset.querySelector("span[data-branch-label]");
		if (bl && r && r.dataset.branchLabel) bl.textContent = r.dataset.branchLabel;
		npLists.forEach((l) => l.reset(!!npType()));
		form.elements.city.autocomplete = npType() ? "off" : "address-level2";
	};
	/* Нова Пошта: підказки міста, відділення й вулиці з довідника (data-np).
	   Довідник не відповідає (np.fail) — поля лишаються звичайними текстовими, замовлення не блокується. */
	const np = { url: cart.dataset.np || "", fail: false, city: null, ref: {} }; // ref — обрані зі списку відділення й вулиця
	const npType = (any) => { const t = (dpick() || { dataset: {} }).dataset.type || ""; return /^np_/.test(t) && (any || np.url) ? t : ""; };
	/* Поле зі списком (ARIA combobox): фокус весь час у полі, обраний рядок називає aria-activedescendant */
	const npLists = [];
	const npField = (name, query, onPick) => {
		const box = dset?.querySelector(`[data-np-list="${name}"]`), inp = form?.elements[name];
		if (!box || !inp) return;
		const note = box.parentElement.querySelector("[data-np-note]"), rows = () => [...box.children];
		let timer = 0, seq = 0, at = -1;
		const mark = (i) => {
			at = i;
			rows().forEach((r, n) => r.setAttribute("aria-selected", String(n === i)));
			if (i < 0) return inp.removeAttribute("aria-activedescendant");
			inp.setAttribute("aria-activedescendant", rows()[i].id);
			rows()[i].scrollIntoView({ block: "nearest" });
		};
		const show = (on) => { box.hidden = !on; if (inp.hasAttribute("role")) inp.setAttribute("aria-expanded", String(on)); mark(-1); };
		// Список — у видимій частині екрана (без клавіатури телефона), а поле над ним — не під шапкою
		const fit = () => {
			if (box.hidden) return;
			const v = window.visualViewport, end = (v ? v.offsetTop + v.height : innerHeight) - 8;
			const top = Math.max(0, document.querySelector(".site-header .nav")?.getBoundingClientRect().bottom || 0) + 8, f = inp.getBoundingClientRect();
			box.style.maxHeight = Math.max(96, Math.min(264, end - top - f.height - 10)) + "px";
			const over = Math.min(box.getBoundingClientRect().bottom - end, f.top - top);
			if (over > 0) window.scrollBy({ top: over, behavior: "instant" });
		};
		window.visualViewport?.addEventListener("resize", fit);
		const hide = () => { seq++; clearTimeout(timer); note.textContent = ""; show(false); };
		const say = (t) => { show(false); note.textContent = t; };
		// Без довідника (інший спосіб доставки) поле — звичайне текстове
		const reset = (on) => {
			hide();
			for (const [k, v] of [["role", "combobox"], ["aria-autocomplete", "list"], ["aria-controls", box.id], ["aria-expanded", "false"]]) on ? inp.setAttribute(k, v) : inp.removeAttribute(k);
		};
		npLists.push({ reset });
		const run = async () => {
			const path = npType() && query(inp.value.trim()), my = ++seq;
			if (!path) { note.textContent = ""; return show(false); }
			if (path.say) return say(path.say);
			try {
				const r = await fetch(np.url + path);
				if (my !== seq) return;
				if (r.status === 429) return show(false);
				if (!r.ok) throw new Error(r.status);
				const items = (await r.json()).items || [];
				if (my !== seq) return;
				np.fail = false;
				if (!items.length) return say("@@npNothing@@");
				note.textContent = "";
				box.replaceChildren(...items.map((x, i) => {
					const o = document.createElement("div");
					o.id = box.id + "-" + i;
					o.setAttribute("role", "option");
					o.textContent = x.label || x.name;
					o.addEventListener("click", () => { inp.value = x.name; hide(); onPick?.(x); });
					return o;
				}));
				show(true);
				box.scrollTop = 0;
				fit();
			} catch (err) { if (my === seq) { np.fail = true; note.textContent = ""; show(false); } }
		};
		inp.addEventListener("input", () => { if (npType()) onPick?.(null); clearTimeout(timer); timer = setTimeout(run, 300); });
		inp.addEventListener("focus", () => { if (box.hidden) run(); });
		box.parentElement.addEventListener("focusout", (e) => { if (!box.parentElement.contains(e.relatedTarget)) hide(); });
		box.addEventListener("mousedown", (e) => { if (e.target.closest("[role=option]")) e.preventDefault(); }); // клік не забирає фокус з поля
		inp.addEventListener("keydown", (e) => {
			if (box.hidden) { if (e.key === "ArrowDown" && npType()) { e.preventDefault(); run(); } return; }
			const last = rows().length - 1;
			if (e.key === "Escape") hide();
			else if (e.key === "ArrowDown") { e.preventDefault(); mark(Math.min(at + 1, last)); }
			else if (e.key === "ArrowUp") { e.preventDefault(); mark(Math.max(at - 1, -1)); }
			else if (e.key === "Enter") { e.preventDefault(); rows()[Math.max(at, 0)].click(); } // нічого не обрано — перший рядок
		});
	};
	const npNeedCity = { say: "@@npCityFirst@@" };
	npField("city", (q) => (q.length < 2 || np.city ? "" : "/cities?q=" + encodeURIComponent(q)), (x) => {
		np.city = x;
		np.ref = {};
		["branch", "street"].forEach((k) => { form.elements[k].value = ""; });
	});
	npField("branch", (q) => (np.city ? "/warehouses?city=" + np.city.ref + "&kind=" + (npType() === "np_postomat" ? "postomat" : "branch") + "&q=" + encodeURIComponent(q) : np.fail ? "" : npNeedCity), (x) => { np.ref.branch = x?.ref; });
	npField("street", (q) => (!np.city ? (np.fail ? "" : npNeedCity) : q.length < 2 ? "" : "/streets?city=" + np.city.ref + "&q=" + encodeURIComponent(q)), (x) => { np.ref.street = x?.ref; });
	/* Поштомат: великий товар (позначка в товарі) не вміститься, а накладений платіж там не приймають.
	   Оплата «лише самовивіз», «лише з доставкою» і «лише Нова Пошта» (data-when) — видно ту, що підходить до обраної доставки */
	const postomat = dset?.querySelector('[data-type="np_postomat"]'), pays = form ? $$("[name=payment]", form) : [];
	const setOff = (r, off, gone) => {
		const box = r.closest("label"), why = box.querySelector("[data-why]");
		r.disabled = off || gone;
		if (r.disabled) r.checked = false;
		box.hidden = gone;
		if (why) why.hidden = !off;
	};
	const syncForm = () => {
		if (postomat) setOff(postomat, load().some((x) => x.big), false);
		const type = dpick()?.dataset.type || "", pickup = type === "pickup";
		const fits = (when) => !when || (when === "np" ? !type || /^np_/.test(type) : (when === "pickup") === pickup);
		pays.forEach((r) => setOff(r, "cod" in r.dataset && !!postomat?.checked, !fits(r.dataset.when)));
		// Обраний спосіб більше не підходить — повертається типовий, а для самовивозу — його власний
		if (!pays.some((r) => r.checked)) {
			const free = pays.filter((r) => !r.disabled), usual = free.find((r) => r.defaultChecked) || (pickup && free.find((r) => r.dataset.when));
			if (usual) usual.checked = true;
		}
		if (pays.length) pays[0].closest("fieldset").hidden = pays.every((r) => r.closest("label").hidden);
		syncDelivery();
	};
	// Логін питаємо лише там, де за номером телефону людину не знайти
	const waySel = form?.elements.messenger, wayLogin = () => !!waySel && "login" in (waySel.selectedOptions[0]?.dataset || {});
	const syncWay = () => { if (waySel) form.elements.messengerContact.closest("label").hidden = !wayLogin(); };
	waySel?.addEventListener("change", syncWay);
	syncWay();
	S.render = () => { renderCart(); syncForm(); };
	dset?.addEventListener("change", (e) => {
		if (e.target.name !== "delivery") return;
		form.elements.branch.value = ""; // відділення й поштомат — різні списки
		np.ref.branch = "";
		syncForm();
	});
	syncForm();
	/* Номер замовлення — той самий, доки сервер не підтвердив: коли відповідь загубилася, повтор не створить другого замовлення.
	   Змінили кошик чи дані — це вже інше замовлення. Памʼятаємо добу, і після оновлення сторінки; дані покупця не зберігаємо, лише їхній відбиток */
	let sent = null;
	const orderId = (data) => {
		let key = 5381;
		for (const ch of JSON.stringify(data)) key = (key * 33 + ch.codePointAt(0)) % 9007199254740;
		try { sent = JSON.parse(localStorage.getItem("site-order")) || sent; } catch (e) {}
		if (sent?.key !== key || !(Date.now() - sent.at < 864e5)) sent = { key, at: Date.now(), id: crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2) };
		try { localStorage.setItem("site-order", JSON.stringify(sent)); } catch (e) {}
		return sent.id;
	};
	form?.addEventListener("submit", async (e) => {
		e.preventDefault();
		const L = cart.dataset, st = cart.querySelector("[data-cart-status]"), btn = form.querySelector("[type=submit]");
		const fd = new FormData(form), c = load();
		if (fd.get("website") || !c.length) return;
		if (!L.api) { st.textContent = L.error; return; }
		btn.disabled = true;
		st.textContent = "…";
		const phone = String(fd.get("phone") || "").trim();
		if (phone.replace(/\D/g, "").length < 10) { st.textContent = L.phoneError || "@@phoneError@@"; btn.disabled = false; return; }
		const email = String(fd.get("email") || "").trim();
		const dr = dpick(), pr = form.querySelector("[name=payment]:checked");
		const name = String(fd.get("name") || "").trim(), surname = String(fd.get("surname") || "").trim();
		// Прізвище, вписане ще й у полі «Ім'я», не подвоюємо
		const words = name.split(/\s+/), rest = words.filter((w) => w.toLowerCase() !== surname.toLowerCase()), firstName = (rest.length ? rest : words).join(" ");
		const payload = { name: surname ? firstName + " " + surname : name, phone }, notes = [], sep = L.orderFields !== "0";
		if (surname) Object.assign(payload, { firstName, lastName: surname });
		if (email) payload.email = email;
		const way = String(fd.get("messenger") || ""), login = wayLogin() ? String(fd.get("messengerContact") || "").trim() : "";
		if (way) {
			payload.messenger = way;
			if (login) payload.messengerContact = login;
			notes.push("Зв'язок: " + way + (login ? " (" + login + ")" : ""));
		}
		const stop = (msg, field) => { st.textContent = msg; btn.disabled = false; form.elements[field].focus(); };
		if (!(name && surname)) return stop("@@npFullName@@", name ? "surname" : "name");
		if (npType() && !np.fail && !np.city) return stop("@@npCity@@", "city");
		if (dr) {
			const d = { method: dr.dataset.label, type: dr.dataset.type };
			dfields(dr).forEach((k) => { const v = String(fd.get(k) || "").trim(); if (v) d[k] = v; });
			if (npType() && np.city) {
				Object.assign(d, { region: np.city.region || "", cityRef: np.city.ref });
				["branch", "street"].forEach((k) => { if (d[k] && np.ref[k]) d[k + "Ref"] = np.ref[k]; });
			}
			if (d.street) d.address = [d.street, d.building && "буд. " + d.building, d.flat && "кв. " + d.flat].filter(Boolean).join(", ");
			if (sep) payload.delivery = d;
			// «Відділення №12: …» зі списку вже з назвою, а самому номеру потрібен підпис
			const place = d.branch && (/^\d/.test(d.branch) ? (dr.dataset.branchLabel || "Відділення").replace(/\s*\(.*$/, "") + ": " : "") + d.branch;
			if (S.freeLeft() === 0 && d.type !== "pickup") notes.push("Безкоштовна доставка: " + S.money(S.freeFrom, "UAH")); // обіцяне кошиком має бачити менеджер
			notes.push("Доставка: " + [d.method, d.city, d.region, place, d.address].filter(Boolean).join(", "));
		}
		if (pr) {
			if (sep) payload.payment = { method: pr.dataset.label };
			notes.push("Оплата: " + pr.dataset.label);
		}
		const comment = String(fd.get("comment") || "").replace(/\s+/g, " ").trim(); // одним рядком: CRM шукає в нотатках рядок «Доставка: …»
		if (comment) notes.push("Примітка: " + comment);
		if (notes.length) payload.notes = notes.join("\n");
		payload.source = location.href;
		// Згода на обробку персональних даних: без неї сервер замовлення не прийме, а час і текст згоди збереже
		const agree = form.elements.consent;
		payload.consent = {
			given: agree.checked,
			text: agree.closest("label").textContent.replace(/\s+/g, " ").trim(),
			policyUrl: agree.closest("label").querySelector("a")?.href || "",
		};
		// Повний JSON замовлення: поля CRM (crmId, quantity, fullSlug) лишаються, решта — для журналу й звірки цін.
		const totals = {};
		c.forEach((x) => (totals[x.currency] = (totals[x.currency] || 0) + x.price * x.qty));
		// CRM рахує в гривнях: ціна в доларах іде за курсом сайту (data-usd-rate); без курсу — у валюті товару,
		// і crm-public такій ціні не довіряє (бере ціну зі «Складу»). Рахунок той самий, що в адмінці (crmPriceMinor)
		const rate = +L.usdRate || 0;
		const uahMinor = (x) => (x.currency || "UAH") === "UAH" ? x.price : x.currency === "USD" && rate ? Math.round(x.price * rate) : null;
		payload.items = c.map((x) => {
			const u = uahMinor(x), unit = u ?? x.price;
			return {
				crmId: x.crmId || "", quantity: x.qty, fullSlug: "/@@path:shop@@/" + x.slug,
				id: x.id || "", slug: x.slug, variant: x.variant || "", sku: x.sku || "", title: x.title, url: x.url || "",
				currency: u == null ? x.currency : "UAH", unitPriceMinor: unit, unitPrice: unit / 100,
				lineTotalMinor: unit * x.qty, lineTotal: unit * x.qty / 100,
				siteCurrency: x.currency, sitePriceMinor: x.price,
			};
		});
		payload.orderId = orderId([
			c.map((x) => [x.crmId || x.slug + (x.variant ? "?" + x.variant : ""), x.qty]),
			[...fd].filter(([k]) => !/^(website|consent|cf-)/.test(k)).map(([k, v]) => [k, k === "phone" ? phone.replace(/\D/g, "") : String(v).trim()]),
		]);
		payload.checkPrices = true; // ціна на складі інша — сервер відповість 409 price_changed, а не створить замовлення
		payload.createdAt = new Date().toISOString();
		payload.locale = document.documentElement.lang || "";
		payload.itemsCount = c.reduce((n, x) => n + x.qty, 0);
		payload.totals = Object.entries(totals).map(([currency, minor]) => ({ currency, totalMinor: minor, total: minor / 100 }));
		payload.userAgent = navigator.userAgent;
		const ts = form.querySelector(".cf-turnstile");
		if (ts) {
			payload.turnstileToken = String(fd.get("cf-turnstile-response") || "");
			if (!payload.turnstileToken) { st.textContent = L.captcha || "@@captchaError@@"; btn.disabled = false; return; }
		}
		try {
			const r = await fetch(L.api, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(payload),
			});
			const j = await r.json().catch(() => ({}));
			// Ціна змінилася: показуємо в кошику нову, клієнт перевіряє суму й надсилає ще раз
			if (r.status === 409 && Array.isArray(j.price_changed)) {
				const now = load();
				j.price_changed.forEach((p) => {
					const x = c[p.index] && now.find((y) => S.same(y, c[p.index]));
					if (x) { x.price = p.unitPriceMinor; x.currency = "UAH"; }
				});
				save(now);
			}
			// Відмова з поясненням (бракує товару, його немає в каталозі, забагато запитів) — показуємо причину від сервера
			if (r.status >= 400 && r.status < 500 && j.error) { st.textContent = j.error; return; }
			if (r.status === 409) { st.textContent = L.priceChanged; return; }
			if (!r.ok) throw new Error(r.status);
			sent = null; // замовлення є: наступне, навіть таке саме, — вже нове
			try { localStorage.removeItem("site-order"); } catch (e) {}
			const ref = j.reference || j.orderNumber || j.number || j.id || "";
			const done = cart.querySelector("[data-cart-done]");
			done.textContent = L.success + (ref ? " " + L.ref + " " + ref : "");
			done.hidden = false;
			// Зв'язок після покупки: Telegram / Instagram відкривають чат (сам привʼязується до замовлення), Viber — дзвінок на номер магазину
			cart.querySelector("[data-cart-chat]")?.remove();
			const links = (j.chat && Array.isArray(j.chat.links) ? j.chat.links : []).filter((l) => /^(https|viber):\/\//.test(String(l.url)));
			if (links.length) {
				const box = document.createElement("div"), p = document.createElement("p"), row = document.createElement("div"), note = document.createElement("p");
				note.setAttribute("role", "status");
				box.className = "cart__chat stack";
				box.setAttribute("data-cart-chat", "");
				p.textContent = j.chat.text || "";
				row.className = "row";
				links.forEach((l) => {
					const a = document.createElement("a");
					a.className = "btn btn--lg cart__chat-" + String(l.channel || "").replace(/\W/g, "");
					a.href = l.url;
					if (/^https:/.test(l.url)) { a.target = "_blank"; a.rel = "noopener"; }
					a.addEventListener("click", () => { note.textContent = l.hint || ""; });
					a.textContent = l.label || l.channel;
					row.appendChild(a);
				});
				box.append(p, row, note);
				done.after(box);
			}
			form.reset();
			syncWay();
			np.city = null;
			np.ref = {};
			st.textContent = "";
			S.track?.("purchase", c, { transaction_id: String(ref || payload.orderId) });
			save([]); // ховає форму й оновлює поля
			// Форма зникла, і екран лишився б на підвалі: повертаємо покупця до підтвердження
			done.focus({ preventScroll: true });
			cart.scrollIntoView();
		} catch (err) {
			st.textContent = L.error;
		} finally {
			btn.disabled = false;
			// токен Turnstile одноразовий — для наступної відправки потрібен новий
			if (ts && window.turnstile) try { window.turnstile.reset(ts); } catch (e) {}
		}
	});
	} },
	{ when: /\sdata-contact-form(?=[\s=>])/, run: function contactForm({ $$ }) {
	$$("[data-contact-form]").forEach((box) => {
		const L = box.dataset, form = box.querySelector("form"), st = box.querySelector("[data-contact-status]"), done = box.querySelector("[data-contact-done]"), btn = form.querySelector("[type=submit]");
		form.addEventListener("submit", async (e) => {
			e.preventDefault();
			const fd = new FormData(form), val = (k) => String(fd.get(k) || "").trim();
			const stop = (msg, field) => { st.textContent = msg; if (field) form.elements[field].focus(); };
			if (btn.disabled || val("website")) return;
			if (!val("phone") && !val("email")) return stop("@@formNoContact@@", form.elements.phone ? "phone" : "email");
			if (val("phone") && val("phone").replace(/\D/g, "").length < 10) return stop("@@phoneError@@", "phone");
			const ts = form.querySelector(".cf-turnstile"), token = val("cf-turnstile-response");
			if (ts && !token) return stop("@@captchaError@@");
			const firstName = val("name"), lastName = val("surname");
			if (!firstName || !lastName) return stop("@@npFullName@@", firstName ? "surname" : "name");
			// Згода на обробку персональних даних: без неї сервер повідомлення не прийме, а текст згоди збереже
			const agree = form.elements.consent, label = agree.closest("label");
			btn.disabled = true;
			st.textContent = "…";
			try {
				const r = await fetch(L.api, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						name: firstName + " " + lastName, firstName, lastName, phone: val("phone"), email: val("email"), message: val("message"), source: location.href, turnstileToken: token,
						consent: { given: agree.checked, text: label.textContent.replace(/\s+/g, " ").trim(), policyUrl: label.querySelector("a")?.href || "" },
					}),
				});
				const j = await r.json().catch(() => ({}));
				if (!r.ok) return stop((r.status < 500 && j.error) || "@@formError@@");
				st.textContent = "";
				form.reset();
				form.hidden = true;
				done.hidden = false;
				// Довга форма зникла: підтвердження має лишитися на екрані
				done.focus({ preventScroll: true });
				box.scrollIntoView({ block: "nearest" });
			} catch (err) {
				stop("@@formError@@");
			} finally {
				btn.disabled = false;
				// токен Turnstile одноразовий — для наступної спроби потрібен новий
				if (ts && window.turnstile) try { window.turnstile.reset(ts); } catch (e) {}
			}
		});
	});
	} },
	/* Бажане й порівняння: у браузері лежать адреси товарів, решта — з переліку, тож ціна й наявність завжди нинішні */
	{ when: /\sdata-(?:wish|compare)-count(?=[\s=>])/, run: function lists(S) {
	const { $$ } = S, MOST = 4;
	S.mark = () => ["wish", "compare"].forEach((k) => {
		const list = S.read(k);
		$$("[data-" + k + "]").forEach((b) => b.setAttribute("aria-pressed", String(list.includes(b.dataset[k]))));
		$$("[data-" + k + "-count]").forEach((c) => { c.textContent = list.length; c.hidden = !list.length; if (k === "compare") c.closest("button").hidden = !list.length; });
	});
	S.mark();
	addEventListener("storage", () => S.mark()); // змінили в сусідній вкладці
	const drop = (k, slug) => { S.write(k, S.read(k).filter((x) => x !== slug)); S.mark(); };
	document.addEventListener("click", (e) => {
		const b = e.target.closest("[data-wish], [data-compare]");
		if (!b) return;
		const k = "wish" in b.dataset ? "wish" : "compare", slug = b.dataset[k], list = S.read(k);
		if (list.includes(slug)) return drop(k, slug);
		if (k === "compare" && list.length >= MOST) return S.say("@@compareFull@@".replace("{n}", MOST), k);
		S.write(k, [...list, slug]);
		S.mark();
		S.say(k === "wish" ? "@@wishDone@@" : "@@compareDone@@", k);
	});
	/** Товари списку, які ще є в магазині; решту прибираємо. */
	const pick = async (k) => {
		const all = new Map((await S.goods()).map((g) => [g.s, g])), list = S.read(k).filter((x) => all.has(x));
		if (list.length !== S.read(k).length) { S.write(k, list); S.mark(); }
		return list.map((x) => all.get(x));
	};
	const note = (body, text) => { const p = document.createElement("p"); p.className = "sheet__note"; p.textContent = text; body.replaceChildren(p); };
	const panel = (k, title, empty, draw) => {
		const show = async () => {
			const body = S.sheet(k, title);
			if (!body.childElementCount) note(body, "…");
			try {
				const goods = await pick(k);
				goods.length ? draw(body, goods, (g) => S.textBtn("@@listRemove@@", () => { drop(k, g.s); show(); })) : note(body, empty);
			} catch (e) { note(body, "@@loadError@@"); }
		};
		S.open[k] = show;
	};
	panel("wish", "@@wishlist@@", "@@wishEmpty@@", (body, goods, off) => {
		const box = document.createElement("div");
		box.className = "goods-list";
		box.append(...goods.map((g) => S.row(g, S.buy(g), off(g))));
		body.replaceChildren(box);
	});
	panel("compare", "@@compare@@", "@@compareEmpty@@", (body, goods, off) => {
		const box = document.createElement("div"), table = document.createElement("table"), names = [...new Set(goods.flatMap((g) => (g.d || []).map(([n]) => n)))];
		const row = (tag, title, cells) => {
			const tr = document.createElement("tr"), th = document.createElement("th");
			th.scope = "row";
			th.textContent = title;
			tr.append(th, ...cells.map((x) => { const c = document.createElement(tag); if (tag === "th") c.scope = "col"; c.append(x); return c; }));
			return tr;
		};
		box.className = "compare__scroll";
		box.tabIndex = 0;
		table.className = "compare";
		table.append(row("th", "", goods.map((g) => S.row(g, S.buy(g), off(g)))), row("td", "@@stock@@", goods.map((g) => (g.a ? "@@inStock@@" : "@@outOfStock@@"))), ...names.map((n) => row("td", n, goods.map((g) => (g.d || []).find(([x]) => x === n)?.[1] || "—"))));
		box.append(table);
		body.replaceChildren(box);
	});
	} },
	/* Пошук у шапці: перелік товарів вантажиться, коли пошук уперше відкрили */
	{ when: /\sdata-open="search"/, run: function search(S) {
	const MOST = 8;
	let input = null;
	S.open.search = () => {
		const body = S.sheet("search", "@@search@@");
		if (!input) {
			body.innerHTML = '<form class="search" role="search"><input class="search__input" type="search" aria-label="@@html:searchLabel@@" placeholder="@@html:searchLabel@@" maxlength="80" autocomplete="off" enterkeyhint="search"></form><p class="search__note sheet__note" role="status"></p><div class="goods-list"></div><a class="search__all" hidden>@@html:searchAll@@</a>';
			input = body.querySelector("input");
			const say = body.querySelector(".search__note"), box = body.querySelector(".goods-list"), more = body.querySelector(".search__all");
			let first = "", turn = 0;
			const run = async () => {
				const words = S.words(input.value), my = ++turn;
				let list = [];
				if (words.length) {
					try {
						const goods = await S.goods();
						if (my !== turn) return; // уже набрали інше
						list = goods.map((g) => { const name = S.flat(g.t), all = name + " " + S.flat(g.k); return { g, rank: words.every((w) => name.includes(w)) ? 0 : words.every((w) => all.includes(w)) ? 1 : 2 }; }).filter((x) => x.rank < 2).sort((a, b) => a.rank - b.rank || b.g.a - a.g.a).map((x) => x.g);
						say.textContent = list.length ? "@@filterFound@@".replace("{n}", list.length) : "@@searchNone@@";
					} catch (e) { if (my === turn) say.textContent = "@@loadError@@"; }
				} else say.textContent = "";
				if (my !== turn) return;
				first = list.length ? S.at(list[0].u) : "";
				box.replaceChildren(...list.slice(0, MOST).map((g) => S.row(g)));
				more.hidden = !S.shop.results || list.length <= MOST;
				if (S.shop.results) more.href = S.shop.results + "?q=" + encodeURIComponent(input.value.trim());
			};
			input.addEventListener("input", run);
			body.querySelector("form").addEventListener("submit", async (e) => {
				e.preventDefault();
				await run();
				if (first) location.href = S.shop.results ? more.href : first;
			});
		}
		input.focus();
		input.select();
		S.goods().catch(() => {});
	};
	} },
	/* Швидкий перегляд: справжня сторінка товару, показана у вікні */
	{ when: /\sdata-quick(?=[\s=>])/, run: function quickView(S) {
	const { $$ } = S;
	let turn = 0;
	document.addEventListener("click", async (e) => {
		const b = e.target.closest("[data-quick]");
		if (!b) return;
		const url = b.closest("article").querySelector("a[href]").href, my = ++turn, body = S.sheet("quick", "@@quickView@@");
		body.textContent = "…";
		try {
			const r = await fetch(url);
			if (!r.ok) throw new Error(r.status);
			const src = new DOMParser().parseFromString(await r.text(), "text/html").querySelector(".product-detail .split");
			if (my !== turn) return;
			const box = document.createElement("div"), more = document.createElement("a");
			// адреси на сторінці товару — від неї самої
			$$("*", src).forEach((el) => ["src", "href", "data-md", "data-full", "data-product-image"].forEach((k) => { const v = el.getAttribute(k); if (v && !v.startsWith("#")) el.setAttribute(k, new URL(v, url).href); }));
			$$("[data-gallery-zoom]", src).forEach((a) => { a.removeAttribute("data-gallery-zoom"); a.href = url; });
			$$("[data-add-to-cart]", src).forEach((x) => { x.dataset.productUrl = url; });
			$$("[data-share]", src).forEach((x) => x.remove());
			// з іменем, як на сторінці товару, вибір у вікні скидав би розмір, обраний на ній
			$$('input[name="option"]', src).forEach((i) => { i.name = "quick-option"; });
			box.className = "product-detail";
			more.className = "link";
			more.href = url;
			more.textContent = "@@details@@";
			box.append(document.adoptNode(src), more);
			body.replaceChildren(box);
			body.scrollTop = 0;
			S.options?.(box);
			S.mark?.();
		} catch (err) { if (my === turn) location.href = url; }
	});
	} },
	{ when: /\sdata-hover(?=[\s=>])/, run: function hoverPhoto() {
	document.addEventListener("pointerover", (e) => {
		const a = e.pointerType === "mouse" && e.target.closest?.("article")?.querySelector("[data-hover]");
		if (!a || a.querySelector(".media__next")) return;
		const img = document.createElement("img");
		img.className = "media__next";
		img.alt = "";
		img.addEventListener("load", () => img.classList.add("is-ready"));
		img.src = a.dataset.hover;
		a.append(img);
	});
	} },
	/* Кінець акції: скільки лишилося; минув — напис зникає */
	{ when: /\sdata-until(?=[\s=>])/, run: function countdown({ $$ }) {
	const two = (n) => String(n).padStart(2, "0");
	const tick = () => $$("[data-until]").forEach((el) => {
		const s = Math.floor((Date.parse(el.dataset.until) - Date.now()) / 1000), left = el.querySelector("[data-left]"), days = Math.floor(s / 86400);
		if (!(s > 0)) el.hidden = true;
		else if (left) left.textContent = (days ? days + " " + "@@daysShort@@" + " " : "") + two(Math.floor(s / 3600) % 24) + ":" + two(Math.floor(s / 60) % 60) + ":" + two(s % 60);
	});
	tick();
	setInterval(tick, 1000);
	} },
	{ when: /\sdata-buybar(?=[\s=>])/, run: function buyBar() {
	const bar = document.querySelector("[data-buybar]"), main = document.querySelector(".product-buy [data-add-to-cart]");
	if (!bar || !main) return;
	bar.querySelector("button").addEventListener("click", () => main.click());
	new IntersectionObserver(([x]) => { bar.hidden = x.isIntersecting || x.boundingClientRect.top > 80; }, { rootMargin: "-80px 0px 0px 0px" }).observe(main); // 80 — шапка сайту
	} },
	{ when: /\sdata-recent(?=[\s=>])/, run: function recent(S) {
	const box = document.querySelector("[data-recent]"), now = box.dataset.recent, seen = S.read("seen").filter((x) => x !== now);
	S.write("seen", [now, ...seen].slice(0, 12));
	if (seen.length) S.goods().then((goods) => {
		const all = new Map(goods.map((g) => [g.s, g])), list = seen.map((x) => all.get(x)).filter(Boolean).slice(0, 4);
		box.querySelector("ul").replaceChildren(...list.map(S.card));
		box.hidden = !list.length;
	}).catch(() => {}); // без переліку сторінка товару повна й так
	} },
	{ when: /\sdata-share(?=[\s=>])/, run: function share(S) {
	document.addEventListener("click", async (e) => {
		if (!e.target.closest("[data-share]")) return;
		const url = location.origin + location.pathname, touch = matchMedia("(pointer: coarse)").matches;
		try {
			if (touch && navigator.share) await navigator.share({ title: document.title, url });
			else { await navigator.clipboard.writeText(url); S.say("@@linkCopied@@"); }
		} catch (err) { if (err.name !== "AbortError") S.say(url); } // скопіювати не дозволено — показуємо саму адресу
	});
	} },
	{ when: /\sdata-to-top(?=[\s=>])/, run: function toTop() {
	const b = document.querySelector("[data-to-top]"), sync = () => { b.hidden = scrollY < innerHeight * 1.5; };
	addEventListener("scroll", sync, { passive: true });
	sync();
	b.addEventListener("click", () => { scrollTo({ top: 0 }); });
	} },
	{ when: /\sdata-html-block(?=[\s=>])/, run: function htmlBlock({ $$ }) {
	addEventListener("message", (e) => {
		if (e.data && e.data.type === "site:html-block")
			$$("iframe[data-html-block]").forEach((f) => f.contentWindow === e.source && (f.style.height = Math.ceil(e.data.height) + "px"));
	});
	} },
	...MORE_RUNTIME,
];
/** JS сторінки: лише потрібні їй частини, одним скриптом для <head> (чекає готового DOM).
 * Помилка в одній частині не зупиняє решту: спливне вікно не має забрати з собою кошик. У консолі вона є. */
const slimJS = (s) => s.replace(/^\s*\/\*[\s\S]*?\*\/\s*$/gm, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s+/gm, "");
function siteJS(html, fill) {
	const parts = RUNTIME.filter((r) => r.when.test(html)).map((r) => fill(slimJS(r.run.toString())));
	if (!parts.length) return "";
	return `document.addEventListener("DOMContentLoaded", () => {
const S = { $$: (s, r = document) => [...r.querySelectorAll(s)], root: document.documentElement };
[${parts.join(",\n")}].forEach((part) => { try { part(S); } catch (e) { setTimeout(() => { throw e; }); } });
});`.replace(/<\/(script)/gi, "<\\/$1");
}

/* ---------- CSS сторінки: лише правила для класів, які на ній є ---------- */
function splitTop(s, sep) {
	const out = [];
	let d = 0, from = 0;
	for (let i = 0; i < s.length; i++) {
		if (s[i] === "(" || s[i] === "[") d++;
		else if (s[i] === ")" || s[i] === "]") d--;
		else if (s[i] === sep && !d) { out.push(s.slice(from, i)); from = i + 1; }
	}
	return [...out, s.slice(from)].map((x) => x.trim()).filter(Boolean);
}
/** Селектор → [{ sel, ok(tokens) }] для кожного варіанта через кому. Теги, id, стани й :not() не перевіряються: сумнівне лишається. */
function compileSelector(selector) {
	return splitTop(selector, ",").map((sel) => {
		if (sel.includes("\\")) return { sel, ok: () => true };
		const inner = [];
		let rest = "";
		for (let i = 0; i < sel.length; i++) {
			const m = /^:([\w-]+)\(/.exec(sel.slice(i, i + 40));
			if (!m) { rest += sel[i]; continue; }
			let d = 1, j = i + m[0].length;
			const from = j;
			for (; j < sel.length && d; j++) d += sel[j] === "(" ? 1 : sel[j] === ")" ? -1 : 0;
			if (/^(?:is|where|has)$/.test(m[1])) inner.push(compileSelector(sel.slice(from, j - 1)));
			i = j - 1;
		}
		const need = [...rest.matchAll(/\[(data-[\w-]+)/g)].map((m) => "[" + m[1]);
		need.push(...[...rest.replace(/\[[^\]]*\]/g, "").matchAll(/\.(-?[_a-z][\w-]*)/gi)].map((m) => "." + m[1]));
		return { sel, ok: (has) => need.every((n) => has.has(n)) && inner.every((alts) => alts.some((a) => a.ok(has))) };
	});
}
/** Текст CSS → дерево: { at } — «@layer a, b;», { head, kids } — @layer/@media/@supports/@container, { head, body, alts } — правило. */
function parseCSS(css) {
	css = css.replace(/\/\*[\s\S]*?\*\//g, "");
	let i = 0;
	const str = () => { const q = css[i++]; while (i < css.length && css[i] !== q) i += css[i] === "\\" ? 2 : 1; };
	const list = () => {
		const out = [];
		let from = i;
		for (; i < css.length; i++) {
			const c = css[i];
			if (c === '"' || c === "'") str();
			else if (c === "}") return out;
			else if (c === ";") { out.push({ at: css.slice(from, i).trim() + ";" }); from = i + 1; }
			else if (c === "{") {
				const head = css.slice(from, i++).trim();
				if (/^@(?:layer|media|supports|container)\b/.test(head)) out.push({ head, kids: list() });
				else {
					const start = i;
					for (let d = 1; i < css.length; i++) {
						if (css[i] === '"' || css[i] === "'") str();
						else if (css[i] === "{") d++;
						else if (css[i] === "}" && !--d) break;
					}
					out.push({ head, body: css.slice(start, i).trim(), alts: head.startsWith("@") ? null : compileSelector(head) });
				}
				from = i + 1;
			}
		}
		return out;
	};
	return list();
}
function filterCSS(tree, tokens) {
	let used = null; // текст без @keyframes: за ним видно, які анімації потрібні
	const walk = (nodes) => nodes.map((n) => {
		if (n.at) return n.at;
		if (n.kids) { const k = walk(n.kids); return k && `${n.head} {\n${k}\n}`; }
		if (!n.alts) {
			const kf = /^@(?:-webkit-)?keyframes\s+(.+)$/.exec(n.head);
			return kf && !used?.includes(kf[1].trim()) ? "" : `${n.head} { ${n.body} }`;
		}
		const sel = n.alts.filter((a) => a.ok(tokens)).map((a) => a.sel);
		return sel.length ? `${sel.join(", ")} { ${n.body} }` : "";
	}).filter(Boolean).join("\n");
	used = walk(tree);
	return walk(tree);
}
/** Класи й data-атрибути сторінки: з HTML, зі скриптів блоків (будь-яке слово) і з нашого рантайму (лише class/className/classList). */
function pageTokens(html, scripts, js) {
	const out = new Set([".light", ".dark"]); // тему перемикає скрипт
	html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "");
	const cls = (s) => s.split(/\s+/).forEach((c) => c && out.add("." + c));
	for (const m of html.matchAll(/\sclass="([^"]*)"/g)) cls(m[1]);
	for (const m of (html + js).matchAll(/\bdata-[\w-]+/g)) out.add("[" + m[0]);
	for (const m of js.matchAll(/(?:class="|className = "|classList\.\w+\(")([^"]*)"/g)) cls(m[1]);
	for (const m of (scripts + (html.match(/<script\b[\s\S]*?<\/script>/gi) || []).join("\n")).matchAll(/[\w-]+/g)) out.add("." + m[0]).add("[" + m[0]);
	return out;
}
const LANG_LOCALE = { uk: "uk_UA", ru: "ru_RU", en: "en_US", pl: "pl_PL", de: "de_DE" };
/** Звичайний текст одним рядком. Для опису товару й тексту з розміткою (richText) — mdText. */
export const plain = (s) => uncenter(s).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const uniqList = (list) => [...new Set(list)];
export const splitList = (s) => String(s ?? "").split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
const idOnly = (s) => String(s ?? "").replace(/[^\w-]/g, "");
/** Код верифікації: пошуковики дають скопіювати весь мета-тег, а потрібне лише значення content. */
export const metaValue = (v) => (/^\s*<meta\b[^>]*?\bcontent\s*=\s*(["'])(.*?)\1[^>]*>\s*$/is.exec(String(v ?? ""))?.[2] ?? String(v ?? "")).trim();
/** Колір, вписаний без «#»: «0b5fff» → «#0b5fff»; решта — як є. */
export const cssColor = (v) => { const c = String(v ?? "").trim(); return /^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c) ? "#" + c : c; };
/** Імʼя в X: вписують і «@mysite», і посилання на профіль. */
const xName = (v) => String(v ?? "").trim().replace(/^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\//i, "").replace(/^@/, "").split(/[/?#\s]/)[0];
/** Шаблон опису без речень про ціну — для товару, у якого її немає. */
const noPrice = (tpl) => String(tpl).replace(/[^.]*\{price\}[^.]*(?:\.\s*|$)/g, " ").trim();
/** Стан товару в даних → [schema.org, фід Google, ключ напису]. */
const CONDITIONS = { "Нове": ["NewCondition", "new", "condNew"], "Б/в": ["UsedCondition", "used", "condUsed"], "Відновлене": ["RefurbishedCondition", "refurbished", "condRefurbished"] };

/** Стать і вік у полях товару — словами мовою магазину → значення Google. Невпізнане у фід не йде: чуже значення Google відхиляє. */
const FOR_WHOM = /^(для|for|für|dla)\s+/i; // «Для хлопчика»
const GENDERS = [["female", /^(жін|жен|дівч|девоч|fem|wom|lad|girl|dam|kob|dziewcz|mädch)/i], ["male", /^(чол|муж|хлоп|мальч|male|men|man|boy|herr|jung|męs|mes|chłop)/i], ["unisex", /^(уні|уни|uni)/i]];
/** [значення у фіді, вік від, до (років), слова] */
const AGES = [["newborn", 0, 0.25, /^(новонар|новорож|newborn|neugeb|nowor)/i], ["infant", 0.25, 1, /^(немов|груд|младен|infant|bab|niemow)/i], ["toddler", 1, 5, /^(мал[юяы]|toddler|klein)/i], ["kids", 5, 13, /^(діт|дит|дет|підл|подр|kid|child|jun|kind|dzie)/i], ["adult", 13, undefined, /^(дор|взр|adult|erw)/i]];
const LETTER_SIZES = ["XXXS", "XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL", "4XL", "5XL", "6XL", "7XL", "8XL"];
/** Вік у назві розміру: «6–9 міс», «2–3 роки», «12 months», «4 years». */
const SIZE_MONTHS = /\d\s*(міс|мес|mon|mth|mies)/i, SIZE_YEARS = /\d\s*(р[оі]к|год|лет|year|yr|jahr|lat|rok)/i;
/** Розміри за зростанням: літерні, потім числові, потім за віком (місяці перед роками), решта — за абеткою. */
function sizeRank(s) {
	const t = String(s).trim().toUpperCase().replace(/^2XL/, "XXL").replace(/^3XL/, "XXXL").replace(/^2XS/, "XXS").replace(/^3XS/, "XXXS"), i = LETTER_SIZES.indexOf(t.split(/[\s/–-]/)[0]), n = parseFloat(t.replace(",", "."));
	return i >= 0 ? [0, i] : !Number.isFinite(n) ? [3, 0] : SIZE_MONTHS.test(t) ? [2, n] : SIZE_YEARS.test(t) ? [2, n * 12] : [1, n];
}
export const bySize = (a, b) => { const x = sizeRank(a), y = sizeRank(b); return x[0] - y[0] || x[1] - y[1] || String(a).localeCompare(String(b)); };
/** Готовий набір розмірів [назва, розміри, "adult" | "kids"] — дитячий? Без позначки (набори, складені до неї) — за назвою: «Дитяче, зріст». */
export const isKidsSet = ([name, , who]) => (who ? who === "kids" : AGES.some(([id, , , re]) => id !== "adult" && re.test(String(name ?? "").trim().replace(FOR_WHOM, ""))));
/** Таблиця з тексту: рядок таблиці — рядок тексту, клітинки — через «|» або табуляцію (так вставляється з Excel і Google Таблиць). Перший рядок — заголовки. */
export const tableRows = (s) => String(s ?? "").split("\n").filter((l) => l.trim()).map((l) => l.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split(/\||\t/).map((c) => c.trim()));

const fillTpl = (tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? "").replace(/\s+/g, " ").replace(/\s+([,.;:!?])/g, "$1").trim();
/** Чим прочитати поля блока: розмітка діє лише в тексті блока «Текст», у решті зірочки й дужки — це самі зірочки й дужки. */
const textOf = (b) => (o, key) => (b._type === "marketing_text" && /^(body|pt)$/.test(key) ? mdText(o) : plain(o));
const DESC_KEYS = /^(subheadline|lead|description|subtitle|intro|body|pt|text|content|answer)$/;
/** Перший змістовний абзац сторінки з її блоків: метаопис, коли власного немає. */
function pageAutoDesc(p) {
	let found = "", read;
	const walk = (o, key) => {
		if (found) return;
		if (typeof o === "string") { if (DESC_KEYS.test(key)) { const t = read(o, key).replace(/[#*>`•▪◦]+/g, " ").replace(/\s+/g, " ").trim(); if (t.length >= 50) found = t; } }
		else if (Array.isArray(o)) o.forEach((x) => walk(x, key));
		else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) walk(v, k);
	};
	for (const b of p.blocks || []) { read = textOf(b); walk(b.values, ""); }
	return found ? excerpt(found, 158) : "";
}

/* ---------- SEO: години роботи, чистка JSON-LD, питання й відповіді ---------- */
const DAYS_EN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export function cleanLD(o) {
	if (Array.isArray(o)) { const a = o.map(cleanLD).filter((x) => x !== undefined); return a.length ? a : undefined; }
	if (o && typeof o === "object") {
		const r = {};
		for (const [k, v] of Object.entries(o)) { const c = cleanLD(v); if (c !== undefined) r[k] = c; }
		return Object.keys(r).filter((k) => k !== "@type").length ? r : undefined;
	}
	if (o == null || o === "" || (typeof o === "number" && Number.isNaN(o))) return undefined;
	return o;
}
export const pageFaq = (blocks) => (blocks || []).filter((b) => b._type === "marketing_faq").flatMap((b) => (b.values?.items || []).filter((i) => has(i.question) && has(i.answer)).map((i) => ({ q: plain(i.question), a: plain(i.answer) })));
export const prodFaq = (p) => (p.faq || []).filter((i) => has(i.q) && has(i.a)).map((i) => ({ q: plain(i.q), a: plain(i.a) }));

/* ---------- Аналітика ---------- */
/* Лічильники (GA4, GTM, Meta Pixel) вмикаються лише після згоди відвідувача в банері cookie.
 * Події покупки (siteTrack, назви й поля GA4) надсилає частина shopEvents у RUNTIME: перегляд товару, кошик, оформлення, замовлення. Даних покупця в них немає.
 * Вибір зберігається в localStorage «cookie-consent» (granted | denied); змінити — кнопка «Налаштування cookie» у підвалі. */
const ANALYTICS_NAMES = [["ga4", "Google Analytics"], ["gtm", "Google Tag Manager"], ["metaPixel", "Meta Pixel"]];

/** Рантайм згоди: вбудовується в <head> кожної сторінки, коли задано хоч один лічильник. */
function consentRuntime(c) {
	var K = "cookie-consent", w = window, d = document, loaded = false, wait = [];
	var META = { view_item: "ViewContent", add_to_cart: "AddToCart", begin_checkout: "InitiateCheckout", purchase: "Purchase" };
	function send(name, data) {
		if (c.gtm) { w.dataLayer.push({ ecommerce: null }); w.dataLayer.push({ event: name, ecommerce: data }); }
		if (c.ga) w.gtag("event", name, data);
		if (!c.px || !META[name]) return;
		var m = { content_type: "product", currency: data.currency };
		if (data.value != null) m.value = data.value;
		m.content_ids = data.items.map(function (x) { return x.item_id; });
		m.contents = data.items.map(function (x) { return { id: x.item_id, quantity: x.quantity }; });
		w.fbq("track", META[name], m, data.transaction_id ? { eventID: "order-" + data.transaction_id } : {});
	}
	// Подія до вибору в банері чекає в памʼяті сторінки: згода — піде, відмова — забудемо
	w.siteTrack = function (name, data) { if (loaded) send(name, data); else if (wait) wait.push([name, data]); };
	function add(src) { var s = d.createElement("script"); s.async = true; s.src = src; d.head.appendChild(s); }
	function load() {
		if (loaded) return;
		loaded = true;
		w.dataLayer = w.dataLayer || [];
		w.gtag = w.gtag || function () { w.dataLayer.push(arguments); };
		w.gtag("consent", "default", { ad_storage: "granted", analytics_storage: "granted", ad_user_data: "granted", ad_personalization: "granted" });
		if (c.gtm) { w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" }); add("https://www.googletagmanager.com/gtm.js?id=" + c.gtm); }
		if (c.ga) { add("https://www.googletagmanager.com/gtag/js?id=" + c.ga); w.gtag("js", new Date()); w.gtag("config", c.ga); }
		if (c.px && !w.fbq) {
			var n = (w.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); });
			w._fbq = n; n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
			add("https://connect.facebook.net/en_US/fbevents.js");
			w.fbq("init", c.px);
			w.fbq("track", "PageView");
		}
		(wait || []).forEach(function (x) { send(x[0], x[1]); });
		wait = null;
	}
	function clear() { // після відмови прибираємо cookie лічильників
		d.cookie.split(";").forEach(function (p) {
			var k = p.split("=")[0].trim();
			if (!/^(_ga|_gid|_gat|_gcl|_fbp|_fbc)/.test(k)) return;
			var h = location.hostname.split(".");
			d.cookie = k + "=; Max-Age=0; path=/";
			for (var i = 0; i < h.length - 1; i++) d.cookie = k + "=; Max-Age=0; path=/; domain=." + h.slice(i).join(".");
		});
	}
	function banner(show) { var b = d.getElementById("cookie-banner"); if (b) b.hidden = !show; }
	function set(v) {
		try { localStorage.setItem(K, v); } catch (e) {}
		banner(false);
		if (v === "granted") load();
		else { wait = null; clear(); if (loaded) location.reload(); }
	}
	var v = null;
	try { v = localStorage.getItem(K); } catch (e) {}
	if (v === "granted") load();
	else if (v === "denied") wait = null;
	else d.addEventListener("DOMContentLoaded", function () { banner(true); });
	d.addEventListener("click", function (e) {
		var t = e.target.closest && e.target.closest("[data-consent]");
		if (!t) return;
		e.preventDefault();
		var a = t.getAttribute("data-consent");
		if (a === "open") banner(true);
		else set(a === "granted" ? "granted" : "denied");
	});
}

const encPath = (p) => encodeURI(p).replace(/%25/g, "%");
function blocksText(blocks) {
	const KEY = /^(headline|subheadline|eyebrow|title|name|description|lead|text|body|pt|content|question|answer|quote|caption|role|value|period)$/;
	const out = [];
	let read;
	const walk = (o, key) => {
		if (typeof o === "string") { const t = read(o, key); if (KEY.test(key) && t.length > 1 && !/^(\/|https?:|media\/)/.test(t) && out.at(-1) !== t) out.push(t); }
		else if (Array.isArray(o)) o.forEach((x) => walk(x, key));
		else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) walk(v, k);
	};
	for (const b of blocks || []) { read = textOf(b); walk(b.values, ""); }
	return out;
}
export const defaultRobots = () => "User-agent: *\nAllow: /\n";
/** Для хостингу Cloudflare (на інших ці файли нічого не змінюють): заголовки відповідей і файли, яких не роздавати. */
const SITE_HEADERS = `# Створено адмінкою: Cloudflare Workers/Pages, Netlify
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin
  Strict-Transport-Security: max-age=31536000
/media/*
  Cache-Control: public, max-age=86400, stale-while-revalidate=604800
`;
/** Скільки товарів на сторінці каталогу; довший ділиться на сторінки (catalogPart). Адреси в cards.json — від CARD_ROOT: скрипт ставить там шлях до кореня. */
const PAGE_SIZE = 48, CARD_ROOT = "{{root}}";
/* Чого Cloudflare не має віддавати з репозиторію сайту. .git — обовʼязково: щойно там є wrangler.jsonc, сам він теку не відкидає.
 * Далі — дані сайту, які можуть лежати поруч із ним: у них чернетки й історія версій */
export const SITE_IGNORE = ".git\nREADME.md\nwrangler.jsonc\n.nojekyll\n/base.json\n/components.json\n/revisions/*.json\n";

/** Один <h1> на сторінку. Текстові блоки дають лише <h2>: якщо перший з них — назва сторінки, він і стає <h1>;
 * інакше назву додаємо прихованою (для пошуку й читачів екрана), вигляд сторінки не міняється. */
function withH1(body, title) {
	if (/<h1[\s>]/i.test(body) || !has(title)) return body;
	const norm = (s) => s.replace(/\s+/g, " ").trim().toLowerCase();
	const m = /<h2(\s[^>]*)?>([\s\S]*?)<\/h2>/i.exec(body);
	if (m && norm(htmlToText(m[2])) === norm(title)) return `${body.slice(0, m.index)}<h1${m[1] || ""}>${m[2]}</h1>${body.slice(m.index + m[0].length)}`;
	return `<h1 class="visually-hidden">${esc(title)}</h1>\n${body}`;
}

/* ================= Сайт: усе, що залежить від даних і теми ================= */
export function createGenerator(data, theme) {
	const D = data, C = theme;
	const bs = new BlockStyles(C);
	/** Забути розібране з теми (іконки, CSS): викликати після зміни theme. */
	const resetTheme = () => { PHI = null; SITE_CSS_TREE = null; };

	const TYPE2COMP = Object.fromEntries(C.blocks.filter((b) => b.type).map((b) => [b.type, b.name])); // marketing_hero → hero

	/* ---------- написи, ціна, адреси, поля товару ---------- */
	const siteLang = () => D.site.lang || "uk";
	const siteLocale = () => LANG_LOCALE[siteLang()] || siteLang();
	/** Напис сайту: свій із site.texts або типовий; vars — підстановки {слово}. */
	const T = (key, vars) => {
		const own = D.site.texts?.[key], s = String(has(own) ? own : defaultText(key, siteLang()));
		return vars ? s.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m) : s;
	};
	/** Напис для HTML: у тексті й в атрибутах у подвійних лапках (апостроф там безпечний). */
	const H = (key, vars) => T(key, vars).replace(/[&<>"]/g, esc);
	const priceParts = () => T("priceFormat").replace(/ /g, "\u00a0").split(/(\{(?:currency|price)\})/).filter(Boolean);
	const numLocale = () => (LANG_LOCALE[siteLang()] || LANG_LOCALE.uk).replace("_", "-");
	const curSign = (cur) => (TEXT["cur" + cur] ? T("cur" + cur) : cur + " ");
	const money = (n, cur = "UAH") => priceParts().map((x) => x === "{currency}" ? curSign(cur) : x === "{price}" ? Number(n || 0).toLocaleString(numLocale(), { maximumFractionDigits: 2 }) : x).join("");
	/** Та сама ціна для скрипта кошика: вираз із minor (копійки) і cur. */
	const moneyJS = () => priceParts().map((x) => x === "{currency}" ? '(SYM[cur] || cur + " ")' : x === "{price}" ? `(minor / 100).toLocaleString("${numLocale()}", { maximumFractionDigits: 2 })` : JSON.stringify(x)).join(" + ") || '""';
	/** Курс USD, грн за $1 (site.usdRate); 0 — не задано. Лише для CRM: на сайті ціна лишається в доларах, а замовлення йде в гривнях. */
	const usdRate = () => { const r = Number(String(D.site.usdRate ?? "").replace(",", ".")); return Number.isFinite(r) && r > 0 ? r : 0; };
	/** Безкоштовна доставка від, грн (site.checkout.freeFrom): «2 000» і «2000 грн» — теж число; 0 — не задано або не число. */
	const freeFrom = () => { const n = Number(String(D.site.checkout?.freeFrom ?? "").replace(/\s+/g, "").replace(/(?:грн\.?|₴)$/i, "").replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : 0; };
	/** Позначки @@…@@ у скриптах сторінки → написи й адреси. */
	const fillRuntime = (js) => js.replace(/"@@js:money@@"/g, moneyJS)
		.replace(/@@(?:(html|path):)?(\w+)@@/g, (m, kind, k) => kind === "path" ? JSON.stringify(encodePath(paths()[k])).slice(1, -1)
			: kind === "html" ? H(k).replace(/[\\']/g, "\\$&").replace(/\s+/g, " ") : JSON.stringify(T(k)).slice(1, -1));

	const paths = () => fullPaths(D.site.paths);
	const shopURL = () => "/" + paths().shop, cartURL = () => "/" + paths().cart;
	/** Адреса запису на сайті (без «/» у кінці). P — інші адреси магазину, напр. колишні. */
	const itemPath = (slug, it, P = paths()) => ({ pages: it.slug === "home" ? "/" : "/" + it.slug, products: `/${P.shop}/${it.slug}`, product_categories: `/${P.category}/${it.slug}` })[slug];
	/** Теки готових сторінок. */
	const shopDir = () => paths().shop + "/", productDir = (p) => `${paths().shop}/${safeSlug(p.slug)}/`, categoryDir = (c) => `${paths().category}/${safeSlug(c.slug)}/`;

	/** Поля товару для покупця й Google: схема products (fields[].site), а в старому base.json — типові. */
	function siteFields() {
		const own = (D.collections || []).find((c) => c.slug === "products")?.fields || [];
		return own.some((f) => f.site) ? own.filter((f) => f.site) : PRODUCT_FIELDS;
	}
	const hasField = (slug) => siteFields().some((f) => f.slug === slug);
	const brandOf = (p) => (hasField("brand") && has(p.brand) ? String(p.brand) : "");
	const byRole = (p, role) => siteFields().filter((f) => f.site.role === role && has(p[f.slug]));
	const mpnsOf = (p) => byRole(p, "mpn").flatMap((f) => splitList(p[f.slug]));
	const gtinOf = (p) => byRole(p, "gtin").map((f) => String(p[f.slug]).replace(/\D/g, "")).find(Boolean) || "";
	const condLabel = (p) => { const c = condOf(p); return CONDITIONS[c] ? T(CONDITIONS[c][2]) : c; };
	/* Розміри (чи інший вибір усередині товару). Поля в схемі немає — і на сайті їх немає, хоч би в товарі щось і лишилося. */
	const variantField = () => siteFields().find((f) => f.type === "variants") || null;
	const variantsOf = (p) => (variantField() ? (Array.isArray(p.variants) ? p.variants : []).filter((v) => has(v?.name)) : []);
	const freeVariants = (p) => variantsOf(p).filter((v) => v.inStock !== false);
	/** Чи є товар: з розмірами — коли є хоч один. */
	const isAvail = (p) => (variantsOf(p).length ? freeVariants(p).length > 0 : p.inStock !== false);
	const variantPrice = (p, v) => (has(v.price) ? Number(v.price) : p.price);
	/** Назва розміру в кошику, замовленні й «Складі» CRM: «Сорочка, розмір M». Усюди одна: за нею CRM звіряє назви. */
	const variantTitle = (p, v) => `${String(p.title ?? "").trim()}, ${fieldLabel(variantField()).trim().replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase())} ${String(v.name).trim()}`;
	/** Ціна товару: найменша серед розмірів, які є; many — вони коштують по-різному. */
	function priceOf(p) {
		const list = freeVariants(p).length ? freeVariants(p) : variantsOf(p), all = list.map((v) => variantPrice(p, v)).filter((x) => Number(x) > 0);
		return all.length ? { price: Math.min(...all), many: new Set(all.map(Number)).size > 1 } : { price: Number(p.price) > 0 ? p.price : null, many: false };
	}
	/** Ціни немає (порожня або 0): на сайті «Ціну уточнюйте», у кошик не покласти — CRM такого замовлення не прийме. */
	const unpriced = (p) => priceOf(p).price == null;
	/** Де питають ціну: сторінка контактів, без неї — соцмережа, без неї — телефон. */
	function askURL() {
		const page = pubOf(D.pages).find((x) => pageKind(x) === "contact"), soc = D.site.social || {}, tel = String(biz().phone || "").replace(/[^\d+]/g, "");
		return page ? itemPath("pages", page) : [soc.instagram, soc.telegram, ...Object.values(soc)].find((u) => /^https?:\/\//i.test(String(u || "").trim()))?.trim() || (tel ? "tel:" + tel : "");
	}
	function askButton(p, cls) {
		const url = askURL();
		return url ? `<a class="${cls}" href="${esc(url)}"${/^http/i.test(url) ? ' target="_blank" rel="noopener"' : ""} aria-label="${H("askPrice")}: ${esc(p.title)}">${H("askPrice")}</a>` : "";
	}
	const priceText = (p) => { const x = priceOf(p); if (x.price == null) return T("priceAsk"); const s = money(x.price, p.currency); return x.many ? T("priceFrom", { price: s }) : s; };
	/** Кольори однієї моделі — окремі товари з однаковим кодом моделі (role: "model"). */
	const modelOf = (p) => String(byRole(p, "model").map((f) => p[f.slug])[0] ?? "").trim();
	const colorOf = (p) => byRole(p, "color").map((f) => String(p[f.slug]).trim()).join(", ");
	let MODELS = null; // код моделі → товари; buildSite складає раз на збірку
	const modelMap = () => { const m = new Map(); for (const p of shopProducts()) { const k = modelOf(p).toLowerCase(); if (k) m.set(k, [...(m.get(k) || []), p]); } return m; };
	const sameModel = (p) => (modelOf(p) && (MODELS || modelMap()).get(modelOf(p).toLowerCase())) || [];
	const genderOf = (p) => byRole(p, "gender").map((f) => GENDERS.find(([, re]) => re.test(String(p[f.slug]).trim().replace(FOR_WHOM, "")))?.[0]).find(Boolean) || "";
	const ageOf = (p) => byRole(p, "age").map((f) => AGES.find((a) => a[3].test(String(p[f.slug]).trim().replace(FOR_WHOM, "")))).find(Boolean) || null;
	/** Таблиця розмірів: своя в товарі, а без неї — категорії (лише для товару з розмірами). Одного заголовка без рядків мало.
	 * Ні розмірів, ні таблиці серед полів товару немає — не показуємо й своєї: у формі її вже не виправити. */
	const ownChart = () => !!variantField() || (D.collections || []).some((c) => c.slug === "products" && (c.fields || []).some((f) => f.slug === "size_chart"));
	const sizeChartOf = (p) => [ownChart() ? p.size_chart : "", variantsOf(p).length ? siteCat(p)?.size_chart : ""].map(tableRows).find((t) => t.length > 1) || null;
	const capital = (s) => s.charAt(0).toLocaleUpperCase(numLocale()) + s.slice(1);
	/** Розміри для фільтра. Подвійний «98/104» підходить на обидва, тож знаходиться і за 98, і за 104. «32/34» джинсів — обхват і довжина, а не
	 * подвійний розмір: там перше чи друге число повторюється або друге не більше за перше. */
	function sizeValues(p) {
		const pair = (n) => /^(\d{1,3})\s*[/–-]\s*(\d{1,3})$/.exec(n)?.slice(1), names = (list) => list.map((v) => String(v.name).trim());
		const all = names(variantsOf(p)).map(pair).filter(Boolean), once = (i) => new Set(all.map((x) => x[i])).size === all.length;
		const both = once(0) && once(1) && all.every(([a, b]) => +b > +a && +b - a <= a * 0.13);
		return uniqList(names(freeVariants(p)).flatMap((n) => (both && pair(n)) || n));
	}
	/** За чим товар можна відібрати в каталозі: значення поля f. */
	const filterValues = (f, p) => f.type === "variants" ? sizeValues(p) : f.site.role === "color" ? splitList(p[f.slug]).map(capital) : f.type === "text" ? lines(p[f.slug]) : [fieldText(f, p)].filter(has);
	/** Фільтри для цих товарів: [{ slug, label, values, of(товар) }]. Поле, де вибирати немає з чого, пропускається; «чорний» і «Чорний» — одне значення. */
	function filtersOf(prods) {
		return siteFields().filter((f) => f.site.filter).map((f) => {
			const seen = new Map();
			for (const p of prods) for (const v of filterValues(f, p)) if (!seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v);
			const values = [...seen.values()].sort(f.type === "variants" ? bySize : (a, b) => a.localeCompare(b, siteLang(), { numeric: true }));
			return { slug: f.slug, label: fieldLabel(f), values, of: (p) => uniqList(filterValues(f, p).map((v) => seen.get(v.toLowerCase()))) };
		}).filter((x) => x.values.length > 1).concat(stateFilter(prods));
	}
	/** Фільтр «Показати»: зі знижкою, в наявності — коли це відрізняє одні товари від інших. */
	function stateFilter(prods) {
		const all = !feature("filters") ? [] : [[T("onSale"), (p) => saleOf(p) > 0], [T("inStock"), isAvail]].filter(([, fits]) => prods.some(fits) && !prods.every(fits));
		return all.length ? [{ slug: "show", label: T("filterShow"), values: all.map(([v]) => v), of: (p) => all.filter(([, fits]) => fits(p)).map(([v]) => v) }] : [];
	}
	/** Пошук — від 6 товарів, сортування — коли ціни різні. */
	const catalogTools = (prods) => {
		const costs = prods.map(sortPrice).filter((x) => x > 0), cur = new Set(prods.map((p) => p.currency || "UAH")), sort = new Set(costs).size > 1;
		const same = cur.size === 1 ? !cur.has("USD") || !usdRate() : [...cur].every((c) => c === "UAH" || c === "USD") && usdRate() > 0; // sortPrice рахує долари в гривнях: межі мають бути тими самими грошима, що й ціни на картках
		return { search: prods.length > 5, sort, price: sort && same && feature("filters") ? [Math.floor(Math.min(...costs)), Math.ceil(Math.max(...costs))] : null };
	};
	const sortPrice = (p) => (Number(priceOf(p).price) || 0) * (p.currency === "USD" ? usdRate() || 1 : 1);
	/** Довгий каталог ділиться на сторінки: перша — за своєю адресою, далі page/2/, page/3/… Другий каталог тієї ж сторінки — page/2-2/, page/2-3/…
	 * cards — готові картки всіх товарів, file — вони ж одним файлом для пошуку, фільтрів і сортування (місце кореня сайту в них — CARD_ROOT). */
	function catalogPart(ctx, info) {
		const no = ctx.parts.length + 1, mark = no > 1 ? no + "-" : "", at = (n) => (n > 1 ? `${ctx.dir}page/${mark}${n}/` : ctx.dir);
		const part = { ...info, at, file: `${ctx.dir}page/cards${no > 1 ? "-" + no : ""}.json`, count: Math.ceil(info.prods.length / PAGE_SIZE), cards: [], look: "" };
		ctx.parts.push(part);
		return part;
	}
	const partCards = (part, n) => part.cards.slice((n - 1) * PAGE_SIZE, n * PAGE_SIZE).join("");
	function pagerHTML({ at, count }, now) {
		const link = (n, text, more = "") => `<a class="shop-pages__link" href="/${esc(at(n))}"${more}>${text}</a>`, nums = [1, now - 1, now, now + 1, count].filter((n, i, all) => n >= 1 && n <= count && all.indexOf(n) === i);
		return `<nav class="shop-pages" data-shop-pages aria-label="${H("pagination")}">${now > 1 ? link(now - 1, H("pagePrev"), ' rel="prev"') : ""}${nums.map((n, i) => (i && n - nums[i - 1] > 1 ? "<span>…</span>" : "") + (n === now ? `<span class="shop-pages__link" aria-current="page" aria-label="${H("pageNumber", { n })}">${n}</span>` : link(n, n, ` aria-label="${H("pageNumber", { n })}"`))).join("")}${now < count ? link(now + 1, H("pageNext"), ' rel="next"') : ""}</nav>`;
	}
	const priceFilter = ([low, high]) => `<details class="shop-filter__group"><summary>${H("price")}</summary><div class="shop-filter__list shop-filter__price">${[["min", "priceMin", low], ["max", "priceMax", high]].map(([k, text, v]) => `<label><span>${H(text)}</span><input type="number" min="0" step="any" inputmode="decimal" data-filter-${k} placeholder="${v}" autocomplete="off"></label>`).join("")}</div></details>`;
	const filterHTML = (list, { search, sort, price }) => `<form class="shop-filter" data-shop-filter aria-label="${H("filters")}" hidden>${search ? `<input class="shop-filter__search" type="search" data-filter-search aria-label="${H("searchLabel")}" placeholder="${H("searchLabel")}" maxlength="80" autocomplete="off" enterkeyhint="search">` : ""}${list.map((x) => `<details class="shop-filter__group"><summary>${esc(x.label)}</summary><div class="shop-filter__list">${x.values.map((v) => `<label><input type="checkbox" name="${esc(x.slug)}" value="${esc(v)}" autocomplete="off"><span>${esc(v)}</span></label>`).join("")}</div></details>`).join("")}${price ? priceFilter(price) : ""}${sort ? `<select class="shop-filter__sort" data-filter-sort aria-label="${H("sortLabel")}" autocomplete="off"><option value="">${H("sortDefault")}</option><option value="cheap">${H("sortCheap")}</option><option value="dear">${H("sortDear")}</option></select>` : ""}<p class="shop-filter__foot" data-filter-foot hidden><span data-filter-found role="status"></span><button class="shop-filter__reset" type="button" data-filter-reset>${H("filterReset")}</button></p></form>`;

	/** Значення поля одним рядком. */
	function fieldText(f, p) {
		if (f.type === "variants") return freeVariants(p).map((v) => String(v.name).trim()).join(", ");
		if (f.slug === "category") return siteCat(p)?.title || "";
		if (f.slug === "condition") return condLabel(p);
		if (f.site.role === "mpn") return splitList(p[f.slug]).join(", ");
		return f.type === "text" ? lines(p[f.slug]).join(", ") : String(p[f.slug] ?? "").trim();
	}
	const fieldLabel = (f) => (has(f.site.label) ? f.site.label : f.label || f.slug);
	const specsOf = (p) => siteFields().filter((f) => f.site.place === "specs" || (f.type === "variants" && f.site.place)).map((f) => [f, fieldLabel(f), fieldText(f, p)]).filter(([, , x]) => has(x));
	const listsOf = (p) => siteFields().filter((f) => f.site.place === "list" && f.type !== "variants").map((f) => [fieldLabel(f), lines(f.slug === "category" || f.slug === "condition" ? fieldText(f, p) : p[f.slug])]).filter(([, x]) => x.length);

	/* ---------- функції магазину (FEATURES) ---------- */
	/** Чи ввімкнено функцію: вибір власника, а без нього — типове. */
	const feature = (k) => { const own = D.site.features?.[k]; return typeof own === "boolean" ? own : FEATURE_ON[k]; };
	/** Чи може сторінка читати перелік товарів: з диска (посилання з index.html) браузер його не віддасть. */
	const rich = (ctx) => !!ctx?.hasCart && !ctx.fileLinks;
	/** Знижка у відсотках; старої ціни немає — 0. */
	const saleOf = (p) => { const now = Number(priceOf(p).price), was = Number(p.compareAt); return now > 0 && was > now ? Math.round((1 - now / was) * 100) : 0; };
	const saleOn = (p) => saleEnd(p) > Date.now();
	/** Позначки на фото: знижка, «Новинка» (сама зникає, коли мине строк) і власна. */
	function flagsHTML(p) {
		if (!feature("badges")) return "";
		const days = Number(D.site.features?.newDays) || 0, fresh = days > 0 && p.published ? Date.parse(p.published) + days * 864e5 : 0;
		const all = [saleOf(p) > 0 && `<span class="flag flag--sale">${H("saleBadge", { n: saleOf(p) })}</span>`, fresh > Date.now() && `<span class="flag" data-until="${new Date(fresh).toISOString()}">${H("newBadge")}</span>`, has(p.badge) && `<span class="flag">${esc(String(p.badge).trim())}</span>`].filter(Boolean);
		return all.length ? `<div class="flags">${all.join("")}</div>` : "";
	}
	const toolBtn = (attr, text, pic, p, more = "") => `<button class="tool" type="button" ${attr}${more} title="${H(text)}" aria-label="${H(text)}: ${esc(p.title)}">${icon(pic)}</button>`;
	/** Сердечко й порівняння: чи товар уже в списку, ставить скрипт. */
	const listTools = (p) => [["wishlist", "wish", "wishAdd", "heart"], ["compare", "compare", "compareAdd", "compare"]].filter(([k]) => feature(k)).map(([, k, text, pic]) => toolBtn(`data-${k}="${esc(p.slug)}"`, text, pic, p, ' aria-pressed="false"'));
	/** Поверх картки в каталозі. */
	function cardExtras(p, ctx) {
		const tools = rich(ctx) ? [...listTools(p), feature("quickView") && toolBtn("data-quick", "quickView", "eye", p)].filter(Boolean) : [];
		return flagsHTML(p) + (tools.length ? `<div class="goods__tools">${tools.join("")}</div>` : "");
	}
	/** Перелік товарів для пошуку в шапці, бажаного, порівняння й переглянутих: <каталог>/page/goods.json. */
	const goodsFile = () => shopDir() + "page/goods.json";
	const needGoods = () => ["search", "wishlist", "compare", "recent"].some(feature);
	const fromRoot = (u) => (/^[a-z][\w+.-]*:|^\/\//i.test(u) ? u : encodePath(String(u).replace(/^\/+/, "")));
	/** s — slug, u — адреса, t — назва, i — мале фото, p і w — ціна й стара ціна написом, a — є в наявності, n — ціни немає, o — є вибір розміру, k — слова для пошуку, d — характеристики;
	 * id, crm, sku, m (копійки), cur, big — для кошика. */
	function goodsItem(p) {
		const src = imgSrc(p.image), some = (x) => x || undefined;
		return {
			s: p.slug, u: productDir(p).split("/").map(encodeURIComponent).join("/"), t: p.title, i: src ? fromRoot(sizedImg(src, "sm").src) : undefined, p: priceText(p), w: saleOf(p) ? money(p.compareAt, p.currency) : undefined,
			a: isAvail(p) ? 1 : 0, n: unpriced(p) ? 1 : undefined, o: variantsOf(p).length ? 1 : undefined, id: p.id, crm: some(p.crmId), sku: some(p.sku), m: Math.round((Number(p.price) || 0) * 100), cur: p.currency || "UAH", big: p.noPostomat ? 1 : undefined,
			k: [p.sku, brandOf(p), siteCat(p)?.title, colorOf(p), ...mpnsOf(p)].filter(has).join(" ") || undefined,
			d: feature("compare") ? [...specsOf(p).map(([, k, x]) => [k, x]), ...listsOf(p).map(([k, list]) => [k, list.join(", ")])] : undefined,
		};
	}
	/** Нижнє меню телефона, «Нагору» і дані для скриптів — у кінці сторінки. */
	function shopLayer(ctx) {
		const up = feature("toTop") ? `<button class="to-top" type="button" data-to-top aria-label="${H("toTop")}" title="${H("toTop")}" hidden>${icon("up")}</button>\n` : "";
		if (!ctx.hasCart) return up;
		const here = (url) => (ctx.dir != null && "/" + ctx.dir.replace(/\/$/, "") === url ? ' aria-current="page"' : ""), count = (k) => `<span class="nav__cart-count" data-${k}-count hidden>0</span>`;
		const item = (tag, attr, pic, text, more = "") => `<${tag} class="dock__item" ${attr}>${icon(pic)}${more}<span>${H(text)}</span></${tag}>`;
		const dock = !feature("bottomBar") ? "" : `<nav class="dock" aria-label="${H("quickMenu")}">${[
			item("a", `href="/"${here("/")}`, "home", "home"), item("a", `href="${esc(shopURL())}"${here(shopURL())}`, "grid", "catalog"),
			rich(ctx) && feature("search") && item("button", 'type="button" data-open="search"', "search", "search"),
			rich(ctx) && feature("wishlist") && item("button", 'type="button" data-open="wish"', "heart", "wishlist", count("wish")),
			item("a", `href="${esc(cartURL())}"${here(cartURL())}${feature("miniCart") ? ' data-open="cart"' : ""}`, "cart", "cart", count("cart")),
		].filter(Boolean).join("")}</nav>\n`;
		const free = Math.round(freeFrom() * 100);
		const data = [["root", "/"], ["cart-url", cartURL()], rich(ctx) && needGoods() && ["goods", "/" + goodsFile()], shopProducts().length > 5 && ["results", shopURL()], free > 0 && ["free", free], usdRate() && ["usd-rate", usdRate()]].filter(Boolean);
		return `${dock}${up}<div data-shop-layer${data.map(([k, v]) => ` data-${k}="${esc(v)}"`).join("")} hidden></div>\n`;
	}
	let QUICK = null; // розмітка сторінок товарів без текстів: стилі й скрипти для них потрібні й там, де їх показує швидкий перегляд
	const skeleton = (html) => html.replace(/(\s(?!class=)[\w-]+)="[^"]*"/g, '$1=""').replace(/>[^<]+</g, "><");
	const quickLook = () => (QUICK ??= uniqList(shopProducts().map((p) => skeleton(CUSTOM.shop_product_detail({}, { product: p, hasCart: true })))).join(""));
	let KIN = null; // категорія → її товари з ціною й наявністю: рахується раз на збірку, бо товарів буває й тисяча
	function kinOf(p, c) {
		if (!KIN) { KIN = new Map(); for (const x of shopProducts()) { const k = siteCat(x); if (!k) continue; if (!KIN.has(k)) KIN.set(k, []); KIN.get(k).push({ x, cost: sortPrice(x), avail: +isAvail(x) }); } }
		const own = new Set([p, ...sameModel(p)]), cost = sortPrice(p), top = [];
		for (const y of KIN.get(c) || []) {
			if (own.has(y.x)) continue;
			const z = { x: y.x, avail: y.avail, far: Math.abs(y.cost - cost) }, i = top.findIndex((t) => z.avail > t.avail || (z.avail === t.avail && z.far < t.far));
			if (i >= 0) top.splice(i, 0, z); else if (top.length < 4) top.push(z);
			if (top.length > 4) top.pop();
		}
		return top.map((t) => t.x);
	}
	/** Під товаром: схожі (та сама категорія, найближчі за ціною, спершу ті, що є) і місце для переглянутих. blocks — блоки шаблону товару. */
	function afterProduct(p, blocks, ctx) {
		const c = siteCat(p), kin = !feature("related") || !c || blocks.some((b) => b._type === "shop_products") ? [] : kinOf(p, c);
		return (kin.length ? "\n\n" + renderBlock({ _type: "shop_products", values: { headline: T("related"), _products: kin } }, ctx) : "")
			+ (feature("recent") && rich(ctx) ? `\n\n<section class="wrap sec" data-recent="${esc(p.slug)}" hidden><header class="head"><h2 class="heading">${H("recent")}</h2></header><ul class="grid grid--tiles" role="list" style="--cols: 4"></ul></section>` : "");
	}

	/** now — на сторінці товару: ціну в позначці data-price-now скрипт міняє на ціну обраного розміру. */
	const priceHTML = (p, now = false) =>
		unpriced(p) ? `<span class="strong">${H("priceAsk")}</span>` : `<span class="strong"><span class="visually-hidden">${H("price")}: </span>${now && priceOf(p).many ? `<span data-price-now>${esc(priceText(p))}</span>` : esc(priceText(p))}</span>${p.compareAt > priceOf(p).price ? ` <s class="card__was"${now && priceOf(p).many ? ` data-price-was="${Math.round(p.compareAt * 100)}"` : ""}><span class="visually-hidden">${H("oldPrice")}: </span>${esc(money(p.compareAt, p.currency))}</s>` : ""}`;
	const cartData = (p) =>
		`data-add-to-cart data-product-slug="${esc(p.slug)}" data-product-id="${esc(p.id)}" data-product-crm-id="${esc(p.crmId || "")}" data-product-currency="${esc(p.currency || "UAH")}" data-product-sku="${esc(p.sku || "")}" data-product-title="${esc(p.title)}" data-product-price-minor="${Math.round((p.price || 0) * 100)}"${p.noPostomat ? " data-product-big" : ""}${variantsOf(p).length ? " data-product-options" : ""}${imgSrc(p.image) ? ` data-product-image="${esc(sizedImg(imgSrc(p.image), "sm").src)}"` : ""} aria-label="${H("addToCart")}: ${esc(p.title)}"`;
	/** here — сторінка самого товару, де розмір обирають. Деінде товар із розмірами веде туди: покласти його в кошик без розміру не можна. */
	const cartButton = (p, label, cls, unavailable, here = false) =>
		!isAvail(p) ? `<span class="card__soldout">${esc(unavailable || T("outOfStock"))}</span>`
			: unpriced(p) ? askButton(p, cls)
			: variantsOf(p).length && !here ? `<a class="${cls}" href="${esc(itemPath("products", p))}" aria-label="${esc(label || T("chooseOption"))}: ${esc(p.title)}">${esc(label || T("chooseOption"))}</a>` : `<button class="${cls}" type="button" ${cartData(p)}>${esc(label || T("addToCart"))}</button>`;

	/** ID товару чи розміру у фіді: той самий іде в події лічильників, щоб реклама впізнала товар. */
	const feedId = (p, v) => (v ? `${p.id}-${v.id || slugify(v.name)}` : p.id);
	/** Товар для події «перегляд»; з розмірами — перший, який є в наявності. Лише з лічильниками. */
	function viewItem(p) {
		if (!consentOn()) return "";
		const all = variantsOf(p), v = all.find((x) => x.inStock !== false) || all[0];
		return ` data-view-item="${esc(JSON.stringify({ feed: feedId(p, v), title: p.title, currency: p.currency || "UAH", price: Math.round(((v ? variantPrice(p, v) : p.price) || 0) * 100), qty: 1 }))}"`;
	}
	/** Вибір розміру на сторінці товару: кожен несе свій ID у CRM, назву й ціну для кошика. Розпроданий видно, але не обрати. */
	const optionsHTML = (p) => !variantsOf(p).length ? "" : `<fieldset class="product-options" data-options data-currency="${esc(p.currency || "UAH")}"><legend>${esc(fieldLabel(variantField()))}</legend><div class="product-options__list">${variantsOf(p).map((v) => [v, !unpriced(p) && !(Number(variantPrice(p, v)) > 0)]).map(([v, ask]) => `<label class="product-options__item"><input type="radio" name="option" value="${esc(String(v.name).trim())}" data-crm-id="${esc(v.crmId || "")}" data-sku="${esc(v.sku || p.sku || "")}" data-title="${esc(variantTitle(p, v))}" data-price-minor="${Math.round((variantPrice(p, v) || 0) * 100)}"${v.inStock === false || ask ? " disabled" : ""}${consentOn() ? ` data-feed="${esc(feedId(p, v))}"` : ""} autocomplete="off"><span>${esc(String(v.name).trim())}${v.inStock === false || ask ? `<span class="visually-hidden"> — ${H(ask ? "priceAsk" : "outOfStock")}</span>` : ""}</span></label>`).join("")}</div><p class="product-options__note" data-options-note role="status"></p></fieldset>`;
	/** Кольори тієї самої моделі: посилання на сусідні товари, з фото замість кружечка. */
	function colorsHTML(p) {
		const list = sameModel(p);
		if (list.length < 2) return "";
		const f = siteFields().find((x) => x.site.role === "color"), own = colorOf(p);
		return `<nav class="product-colors" aria-label="${H("otherColors")}">${f && own ? `<p>${esc(fieldLabel(f))}: <b>${esc(own)}</b></p>` : ""}<ul>${list.map((x) => { const name = colorOf(x) || x.title, img = imgTag(x.image, name, "", "sm"); return `<li><a href="${esc(itemPath("products", x))}" title="${esc(name)}"${x === p ? ' aria-current="page"' : ""}>${img || `<span class="product-colors__name">${esc(name)}</span>`}</a></li>`; }).join("")}</ul></nav>`;
	}
	function sizeChartHTML(p) {
		const t = sizeChartOf(p);
		if (!t) return "";
		const cols = Math.max(...t.map((r) => r.length)), row = (r, tag) => Array.from({ length: cols }, (_, i) => tag(esc(r[i] ?? ""), i)).join("");
		return `<details class="product-sizes"><summary>${H("sizeChart")}</summary><div class="product-sizes__scroll"><table><thead><tr>${row(t[0], (x) => `<th scope="col">${x}</th>`)}</tr></thead><tbody>${t.slice(1).map((r) => `<tr>${row(r, (x, i) => (i ? `<td>${x}</td>` : `<th scope="row">${x}</th>`))}</tr>`).join("")}</tbody></table></div></details>`;
	}
	/** Форма фото товару в каталозі й на його сторінці (тема → photoRatio): квадрат, вертикальне 4:5 або пропорції самого фото.
	 * src — фото, якому форма потрібна: без нього (товар без фото) «як саме фото» — квадрат, бо підлаштовуватись ні до чого. */
	const photoRatio = (src) => {
		const want = D.theme?.enabled !== false && D.theme?.photoRatio;
		return want === "portrait" ? "ratio-4x5" : want === "auto" && src ? "ratio-auto" : "ratio-1";
	};

	/** «Пн-Пт 09:00-18:00» → OpeningHoursSpecification. Назви днів — напис weekDays; рядки іншого вигляду пропускаються. */
	function hoursSpec(text) {
		const names = splitList(T("weekDays")).map((x) => x.toLowerCase());
		const out = [];
		for (const l of lines(text)) {
			const m = l.match(/^(\p{L}+)\.?(?:\s*[-–—]\s*(\p{L}+)\.?)?\s*[:,]?\s+(\d{1,2}[:.]\d{2})\s*[-–—]\s*(\d{1,2}[:.]\d{2})$/u);
			if (!m) continue;
			const i = names.indexOf(m[1].toLowerCase()), j = m[2] ? names.indexOf(m[2].toLowerCase()) : i;
			if (i < 0 || j < 0) continue;
			const days = [];
			for (let k = i; days.length < 7; k = (k + 1) % 7) { days.push(DAYS_EN[k]); if (k === j) break; }
			const t = (s) => s.replace(".", ":").padStart(5, "0");
			out.push({ "@type": "OpeningHoursSpecification", dayOfWeek: days, opens: t(m[3]), closes: t(m[4]) });
		}
		return out;
	}
	/** Місця, до яких веде «#…»: ID блоків на цих сторінках. */
	const anchorsOf = (pages) => new Set(["main", "top", ...pages.flatMap((p) => p?.blocks || []).map((b) => String(b.values?.anchor_id ?? "").trim())]);
	/** Куди веде посилання: true — на сторінку, яка є; текст — що з ним не так; null — в інше місце (інший сайт, файл, телефон) і записано правильно.
	 * page — сторінка, на якій воно стоїть: для адрес «#місце». Без неї (меню, підвал) досить, щоб місце було на будь-якій сторінці. */
	function checkLink(u, page) {
		u = String(u || "").trim();
		if (!u) return null;
		const footer = pubOf(D.pages).filter((p) => p.slug === "footer");
		const noPlace = (hash, pages) => (!hash || anchorsOf([...pages, ...footer]).has(decodeSafe(hash)) ? null : `немає блока з ID секції «${decodeSafe(hash)}»`);
		if (u === "#") return "нікуди не веде";
		if (u.startsWith("#")) return noPlace(u.slice(1), page && !SERVICE_PAGES.has(page.slug) ? [page] : pubOf(D.pages));
		const own = siteBase();
		if (own && u.startsWith(own) && /^([/?#]|$)/.test(u.slice(own.length))) u = "/" + u.slice(own.length).replace(/^\//, ""); // повна адреса цього ж сайту
		if (u.startsWith("media/")) return null;
		if (!u.startsWith("/") || u.startsWith("//")) {
			const bad = linkTypo(u.startsWith("//") ? "https:" + u : u);
			return !bad ? null : !/«\/»/.test(bad) ? bad : checkLink("/" + u) === true ? `${bad}: має бути «/${u}»` : `це не адреса: сторінка сайту починається з «/», інший сайт — з «https://»`;
		}
		const [, before, hash = ""] = /^([^?#]*)(?:\?[^#]*)?(?:#(.*))?$/s.exec(u);
		const path = decodeSafe(before.replace(/^\/+|\/+$/g, "")).replace(/(^|\/)index\.html$/, "");
		if (path.startsWith("media/") || (/\.[a-z0-9]{1,5}$/i.test(path) && !/\.html?$/i.test(path))) return null;
		const pages = D.pages.filter((p) => !p.deleted && p.slug === (path || "home"));
		if (!pages.length && (!path || path === "home")) return true; // головна є завжди: без своєї сторінки вона збирається сама
		if (SERVICE_PAGES.has(path)) return "це службова сторінка, окремої адреси вона не має";
		if (pages.some((p) => p.status === "published")) return noPlace(hash, pages) || true;
		if (pages.length) return !path || path === "home" || "сторінка не опублікована";
		const hit = (arr, slug, no) => {
			const it = live(arr).find((x) => x.slug === slug);
			return !it ? no[0] : it.status !== "published" ? no[1] : it.active === false ? no[2] : true;
		};
		const P = paths(), goods = shopProducts().length > 0;
		if (path.startsWith(P.category + "/")) return goods ? hit(D.categories, path.slice(P.category.length + 1), ["такої категорії немає", "категорія не опублікована"]) : "каталогу немає, доки немає опублікованих товарів";
		if (path.startsWith(P.shop + "/")) return hit(D.products, path.slice(P.shop.length + 1), ["такого товару немає", "товар не опубліковано", "товар приховано з магазину"]);
		if (path === P.shop || path === P.cart) return goods ? true : "каталогу немає, доки немає опублікованих товарів";
		return "такої сторінки немає";
	}
	/** Категорія товару — явне поле category (id категорії); видалена або відсутня → null. */
	const catOf = (prod) => (prod?.category ? live(D.categories).find((c) => c.id === prod.category) || null : null);
	/** Категорія товару, яку бачить покупець: чернетка сторінки не має, тож на сайті її не називаємо й посилань на неї не ставимо. */
	const siteCat = (prod) => { const c = catOf(prod); return c?.status === "published" ? c : null; };
	const mediaOf = (src) => (src ? D.media.find((x) => x.src === src) : null);
	/** Alt картинки: з медіатеки, а без нього — fallback (назва картки, підпис блоку). Підпис: свій у блоці, а без нього — з медіатеки. */
	const altOf = (v, fallback) => { const a = mediaOf(imgSrc(v))?.alt; return has(a) ? a : fallback || ""; };
	const captionOf = (v, own) => (has(own) ? own : mediaOf(imgSrc(v))?.caption || "");
	const prodAlt = (p) => (has(p.imageAlt) ? p.imageAlt : altOf(p.image, p.title));
	/** Варіант картинки потрібного розміру: { src, width, height } (або сам файл, якщо варіанта немає). */
	function sizedImg(src, size) {
		const m = mediaOf(src);
		const v = size && m?.sizes?.[size];
		return v ? { src: v.src, width: v.width, height: v.height, m } : { src, width: m?.width, height: m?.height, m };
	}
	/** Логотип у шапці/підвалі (до 180×40): старий логотип без зменшеної копії (logoSize) — з копії 300 медіатеки,
	 * а не оригінал на тисячі пікселів. */
	function logoImg(cls) {
		const src = D.site.logo, alt = esc(D.site.title);
		const m = !D.site.logoSize && !isSvg(src) ? mediaOf(src) : null;
		if (!m?.sizes?.sm || !m.width || !m.height) {
			const sz = D.site.logoSize;
			return `<img class="${cls}" src="${esc(src)}" alt="${alt}"${sz ? ` width="${sz.width}" height="${sz.height}"` : ""}>`;
		}
		const sm = m.sizes.sm;
		return `<img class="${cls}" src="${esc(sm.src)}" width="${sm.width}" height="${sm.height}" alt="${alt}">`;
	}
	/** srcset із наявних варіантів (300w, 800w, оригінал) — лише для великих фото; картки й мініатюри завжди 300. */
	function srcsetOf(src) {
		const m = mediaOf(src);
		if (!m?.sizes) return "";
		const out = [];
		for (const k of ["sm", "md"]) { const v = m.sizes[k]; if (v) out.push(`${v.src} ${v.width}w`); }
		if (m.width) out.push(`${m.src} ${m.width}w`);
		return out.length > 1 ? out.join(", ") : "";
	}
	const iconSource = () => D.site.favicon || D.site.logoSource || D.site.logo || null;
	const iconSet = () => { const i = D.site.icons; return i && i.from === iconSource() && ICON_SIZES.every((n) => i[n]) ? i : null; };
	/** Шрифт меню: власний font-family перекриває готовий набір. */
	/** Шрифт теми: key — Body, Display, Heading чи Nav; свій font-family важливіший за вибір зі списку. Порожньо — як у токенах. */
	const themeFont = (key, t = D.theme || {}) => (t[`font${key}Custom`] || "").trim() || FONT_STACKS[t[`font${key}`]]?.[1] || "";
	const navFontFamily = (t) => themeFont("Nav", t);
	/** Адреса довідника Нової Пошти: своя з налаштувань або сусідня з API замовлень (…/order → …/np). Порожньо — без підказок. */
	function npUrl() {
		const C = D.site.checkout || {}, own = String(C.npApiUrl || "").trim().replace(/\/+$/, "");
		if (C.npDirectory === false) return "";
		return own || apiNear("np");
	}
	/** Сусідня з API замовлень адреса: …/order → …/name. Порожньо — API немає або його адреса іншого вигляду. */
	function apiNear(name) {
		const api = String(D.site.orderApiUrl || "").trim();
		return /\/order\/?$/.test(api) ? api.replace(/\/order\/?$/, "/" + name) : "";
	}
	/** Куди форма зв'язку надсилає повідомлення. Порожньо — нікуди, тож форми на сайті немає. */
	const contactUrl = () => apiNear("contact");
	const blockByName = (n) => C.blocks.find((b) => b.name === n);

	/* ---------- тема сайту → CSS-змінні поверх токенів ---------- */
	function themeDecls(t = D.theme || {}) {
		if (t.enabled === false) return {};
		const tok = bs.tokens();
		const out = {};
		for (const [k, prop] of Object.entries(THEME_TOKENS)) {
			const L = t[k + "Light"], Dk = t[k + "Dark"];
			if (!L && !Dk) continue;
			const [dl, dd] = splitLD(tok[prop]);
			out[prop] = `light-dark(${L || dl}, ${Dk || dd})`;
		}
		for (const k of ["Body", "Display", "Heading"]) if (themeFont(k, t)) out[`--font-${k.toLowerCase()}`] = themeFont(k, t);
		if (t.fontWeightHeading) out["--font-weight-heading"] = t.fontWeightHeading;
		if (t.fontWeightDisplay) out["--font-weight-display"] = t.fontWeightDisplay;
		if (t.fontSizeBase) out["--font-size-base"] = t.fontSizeBase + "px";
		if (navFontFamily(t)) out["--font-nav"] = navFontFamily(t);
		if (t.fontWeightNav) out["--font-weight-nav"] = t.fontWeightNav;
		if (t.fontSizeNav) out["--font-size-nav"] = t.fontSizeNav + "px";
		if (t.navUppercase) Object.assign(out, { "--nav-text-transform": "uppercase", "--nav-letter-spacing": "0.06em" });
		if (t.wideWidth) out["--wide-width"] = t.wideWidth + "px";
		if (SPACE[t.sectionSpace]) out["--section-space"] = SPACE[t.sectionSpace];
		if (RADIUS[t.radius]) ["--radius", "--radius-lg", "--radius-xl", "--radius-media", "--radius-sheet"].forEach((p, i) => (out[p] = RADIUS[t.radius][i] + "px"));
		if (t.glows === false) out["--glow-daylight"] = out["--glow-dusk"] = "none";
		return out;
	}
	/** CSS теми: unlayered :root перекриває токени з @layer base. t — інша тема, ніж у сайту (зразки готових дизайнів). */
	function themeCSS(withImport = false, t = D.theme || {}) {
		const decls = Object.entries(themeDecls(t)).filter(([, v]) => !cssFault(v)); // незакрита лапка у «Власному font-family» стерла б і кольори
		const parts = [];
		if (withImport && t.enabled !== false && t.fontStylesheetUrl) parts.push(`@import url("${t.fontStylesheetUrl.replace(/"/g, "%22")}");`);
		if (templateOf(t).css) parts.push(templateOf(t).css.trim()); // перед рештою: своє налаштування власника сильніше за шаблон
		if (decls.length) parts.push(`:root {\n${decls.map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}`);
		if (t.enabled !== false && /^[1-9]00$/.test(t.fontWeightBody)) parts.push(`body {\n  font-weight: ${t.fontWeightBody};\n}`); // токена для цього немає; у заголовків, кнопок і меню насиченість своя
		if (t.enabled !== false && t.fontPlain === true) parts.push("body {\n  font-feature-settings: normal;\n}"); // шаблони вмикають cv11 і ss01: в Inter це інші «а» та цифри
		if (t.enabled !== false) parts.push(...[buttonCSS(t), cardCSS(t)].filter(Boolean));
		if (t.enabled !== false && t.customCss?.trim()) parts.push(t.customCss.trim());
		return parts.join("\n\n") + (parts.length ? "\n" : "");
	}

	/* ---------- іконки ---------- */
	let PHI = null; // шляхи іконок Phosphor, зібрані з <symbol> у HTML блоків
	function phIcons() {
		if (PHI) return PHI;
		PHI = {};
		for (const b of C.blocks) for (const m of String(b.html).matchAll(/<symbol id="ai:ph:([\w-]+)"[^>]*>([\s\S]*?)<\/symbol>/g)) PHI[m[1]] ??= m[2];
		return PHI;
	}
	function icon(name) {
		const ph = phIcons()[ICON_ALIAS[name] || name];
		if (ph) return `<svg width="1em" height="1em" viewBox="0 0 256 256" aria-hidden="true">${ph}</svg>`;
		if (LINE[name]) return `<svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LINE[name]}</svg>`;
		return name === "check" ? "" : icon("check");
	}

	/* ---------- робота з шаблоном блоку ---------- */
	function frag(name) {
		const b = blockByName(name);
		if (!b) return null;
		const t = document.createElement("template");
		t.innerHTML = b.html;
		return t.content;
	}

	/** size: "sm" — мініатюри й квадратні картки товарів (лише мала копія, без srcset: ширшим за неї місцям не годиться), "md" — слайдер (800×800); без size — основний файл. */
	function image(img, v, alt, size) {
		const src = imgSrc(v);
		if (!img || !src) return false;
		const r = sizedImg(src, size);
		img.setAttribute("src", r.src);
		["style", "srcset", "sizes", "fetchpriority"].forEach((a) => img.removeAttribute(a));
		if (r.width && r.height) { img.setAttribute("width", r.width); img.setAttribute("height", r.height); }
		else { img.removeAttribute("width"); img.removeAttribute("height"); }
		// без size — картинки блоків: усі варіанти (300/800/оригінал), браузер бере найменший достатній
		const set = !size || size === "full" ? srcsetOf(src) : "";
		if (set) {
			img.setAttribute("srcset", set);
			img.setAttribute("sizes", size === "full" ? "100vw" : BLOCK_SIZES);
			if (!size && !img.hasAttribute("loading")) img.setAttribute("loading", "lazy"); // sizes=auto працює лише з lazy
		}
		img.setAttribute("alt", alt ?? r.m?.alt ?? "");
		return true;
	}
	const imgTag = (v, alt, extra = "", size, first = false) => { // first — головне фото сторінки: вантажиться одразу
		const src = imgSrc(v);
		if (!src) return "";
		const r = sizedImg(src, size);
		return `<img src="${esc(r.src)}" alt="${esc(alt ?? r.m?.alt ?? "")}" ${first ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"${r.width ? ` width="${r.width}" height="${r.height}"` : ""}${extra}>`;
	};
	const checkItem = (li, t) => { li.innerHTML = `<span class="dot dot--sm" aria-hidden="true">${icon("tick")}</span>`; li.append(t); };
	function byline(bl, name, meta, photo) {
		if (!bl) return;
		if (!has(name) && !has(meta)) return bl.remove();
		const av = q(bl, ".avatar");
		if (av) {
			if (imgSrc(photo)) {
				av.innerHTML = imgTag(photo, "", ' style="width:100%;height:100%;object-fit:cover;border-radius:inherit"', "sm");
			} else av.textContent = initials(name);
		}
		const span = av ? av.nextElementSibling : q(bl, "span");
		if (span) {
			span.textContent = has(name) ? String(name).trim() : "";
			if (has(meta)) {
				const m = mk(span, "span", "meta");
				m.textContent = String(meta).trim();
				span.append(" ", m);
			}
		}
	}

	/* ---------- магазин ---------- */
	/** Запис за адресою, нинішньою або колишньою: у блоці могла лишитися стара. */
	const bySlug = (list, slug) => list.find((x) => x.slug === slug) || list.find((x) => x.oldSlugs?.includes(slug));
	const findCategory = (slug) => bySlug(live(D.categories), slug);
	/** Товари магазину; catSlug — лише цієї категорії. Немає такої категорії — немає й товарів: усі підряд були б не ті. */
	function shopProducts(catSlug) {
		const all = pubOf(D.products).filter((p) => p.active !== false); // порядок — як у списку «Товари»
		if (!has(catSlug)) return all;
		const c = findCategory(catSlug);
		return c ? all.filter((p) => catOf(p)?.id === c.id) : [];
	}
	const findProduct = (slug) => {
		const all = shopProducts();
		const norm = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
		return bySlug(all, slug) || all.find((p) => norm(p.title) === norm(slug) || slugify(p.title) === slugify(slug));
	};

	/* ---------- блоки з шаблоном у components.json: тип → заповнення ---------- */
	const FILL = {
		marketing_banner(f, v) {
			put(q(f, ".banner .title"), v.text);
			link(q(f, ".banner a"), v.link_label, v.link_url);
			const box = q(f, ".banner");
			box?.classList.remove("bg-dark", "bg-soft", "bg-brand");
			box?.classList.add({ night: "bg-dark", brand: "bg-brand" }[v.tone] || "bg-soft");
		},
		marketing_hero(f, v) {
			q(f, ".hero")?.classList.toggle("hero--center", !!v.centered);
			link(q(f, "a.pill"), v.eyebrow, v.eyebrow_url || "#");
			put(q(f, ".hero-title"), v.headline);
			put(q(f, ".hero-row .lead"), v.subheadline, true);
			const a = qa(f, ".hero-row .row a");
			link(a[0], v.primary_cta_label, v.primary_cta_url);
			link(a[1], v.secondary_cta_label, v.secondary_cta_url);
			const fig = q(f, "figure.hero-media");
			if (fig) image(q(fig, "img"), v.image, altOf(v.image, captionOf(v.image, v.image_caption))) ? put(q(fig, "figcaption"), captionOf(v.image, v.image_caption)) : fig.remove();
		},
		marketing_logos(f, v) {
			put(q(f, "h2.eyebrow"), v.headline);
			const logos = (v.logos || []).filter((l) => has(l.name) || imgSrc(l.logo));
			if (!logos.length) return q(f, ".marquee-box")?.remove();
			q(f, ".marquee")?.setAttribute("style", `--logo-count: ${logos.length}`);
			q(f, ".marquee-toggle")?.setAttribute("aria-label", T("pauseLogos")); // стан кнопки каже aria-pressed
			for (const ul of qa(f, ".marquee-group"))
				list(ul, logos, (li, l) => {
					if (imgSrc(l.logo)) li.innerHTML = imgTag(l.logo, altOf(l.logo, l.name), "", "sm");
					else li.textContent = l.name;
				});
		},
		marketing_features(f, v) {
			eyebrow(f, v.eyebrow);
			head(q(f, ".heading"), v.headline, v.subheadline);
			list(q(f, "ul.grid"), v.features, (li, it) => {
				const d = q(li, ".dot");
				if (d) d.innerHTML = icon(it.icon || ICON_DEFAULT.marketing_features);
				put(q(li, ".title"), it.title);
				put(q(li, ".text"), it.description, true);
			});
		},
		marketing_split(f, v) {
			const col = q(f, ".split > div");
			put(q(col, ".eyebrow"), v.eyebrow);
			put(q(col, ".heading"), v.headline);
			const bodies = qa(col, "p.body");
			bodies.slice(1).forEach((b) => b.remove());
			if (bodies[0]) {
				const ps = paras(v.body);
				let prev = bodies[0];
				if (!ps.length) prev.remove();
				ps.forEach((t, i) => {
					const p = i ? bodies[0].cloneNode() : bodies[0];
					p.innerHTML = brText(t);
					if (i) prev.after(p);
					prev = p;
				});
			}
			const ul = q(col, "ul.checks");
			const pts = lines(v.points);
			if (!pts.length) ul?.remove();
			else list(ul, pts, checkItem);
			link(q(col, "a.link"), v.cta_label, v.cta_url);
			const fig = q(f, ".split > figure");
			const split = q(f, ".split");
			if (fig) {
				if (image(q(fig, "img"), v.image, altOf(v.image, captionOf(v.image, v.image_caption)))) put(q(fig, "figcaption"), captionOf(v.image, v.image_caption));
				else { fig.remove(); split?.classList.add("split--solo"); }
			}
			if (v.image_first) split?.classList.add("split--flip");
		},
		marketing_stats(f, v) {
			head(q(f, ".heading"), v.headline, v.subheadline);
			const st = v.stats || [];
			const dl = q(f, "dl.stats");
			dl?.setAttribute("style", `--cols: ${Math.min(4, Math.max(1, st.length))}; --cols-sm: 2`);
			list(dl, st, (d, s) => { put(q(d, "dt"), s.label); put(q(d, "dd"), s.value); });
		},
		marketing_steps(f, v) {
			eyebrow(f, v.eyebrow);
			head(q(f, ".heading"), v.headline, v.subheadline);
			const st = v.steps || [];
			const ol = q(f, "ol.grid");
			ol?.setAttribute("style", `--cols: ${Math.min(4, Math.max(1, st.length))}`);
			list(ol, st, (li, it, i) => {
				put(q(li, ".num"), String(i + 1).padStart(2, "0"));
				put(q(li, ".title"), it.title);
				put(q(li, ".text"), it.description, true);
			});
		},
		marketing_bento(f, v) {
			eyebrow(f, v.eyebrow);
			head(q(f, ".heading"), v.headline, v.subheadline);
			list(q(f, "ul.bento"), v.items, (li, it) => {
				li.classList.remove("bento-wide", "bento-tall");
				if (it.size === "wide" || it.size === "tall") li.classList.add("bento-" + it.size);
				put(q(li, ".title"), it.title);
				put(q(li, ".text"), it.description, true);
				const m = q(li, ".bento-media");
				if (m && !image(q(m, "img"), it.image, altOf(it.image, it.title))) m.remove();
			});
		},
		marketing_cards(f, v) {
			eyebrow(f, v.eyebrow);
			head(q(f, ".heading"), v.headline, v.subheadline);
			list(q(f, "ul.grid"), v.cards, (li, c) => {
				const m = q(li, ".media");
				if (m && !image(q(m, "img"), c.image, altOf(c.image, c.title))) m.remove();
				put(q(li, ".pad > .eyebrow"), c.label);
				const t = q(li, ".title");
				const a = q(t, "a");
				if (has(c.title) && has(c.link_url) && a) { a.textContent = c.title.trim(); a.setAttribute("href", c.link_url.trim()); }
				else put(t, c.title);
				put(q(li, ".text"), c.description, true);
				const more = q(li, "span.link.foot");
				if (more) has(c.link_label) && has(c.link_url) ? relabel(more, c.link_label.trim()) : more.remove();
			});
		},
		marketing_testimonials(f, v) {
			put(q(f, "h2.eyebrow"), v.headline);
			const t = (v.testimonials || []).filter((x) => has(x.quote));
			const big = q(f, "figure.quote"), grid = q(f, ".grid");
			const fill = (fig, x) => {
				const bq = q(fig, "blockquote");
				if (bq) bq.innerHTML = paras(x.quote).map((p) => `<p>${brText(p)}</p>`).join("");
				byline(q(fig, ".byline"), x.author, [x.role, x.company].filter(has).join(", "), x.avatar);
			};
			if (!t.length) return big?.remove(), grid?.remove();
			if (big) fill(big, t[0]);
			if (grid) t.length < 2 ? grid.remove() : list(grid, t.slice(1), fill);
		},
		marketing_quote(f, v) {
			const bq = q(f, "blockquote");
			if (bq) bq.innerHTML = paras(v.quote).map((p) => `<p>${brText(p)}</p>`).join("");
			byline(q(f, ".byline"), v.author, v.role, v.photo);
		},
		marketing_comparison(f, v) {
			head(q(f, ".heading"), v.headline, v.subheadline);
			const ths = qa(f, "thead th");
			if (ths[0]) ths[0].textContent = v.left_label || "";
			if (ths[1]) ths[1].textContent = v.right_label || "";
			const yes = q(f, "tbody td .dot:not(.off)")?.cloneNode(true);
			const no = q(f, "tbody td .dot.off")?.cloneNode(true);
			list(q(f, "tbody"), v.rows, (tr, r) => {
				const th = q(tr, "th");
				if (th) th.textContent = r.label || "";
				qa(tr, "td").forEach((td, i) => {
					const val = i ? r.right : r.left;
					const k = cmpVal(val);
					td.replaceChildren();
					if (k === true && yes) td.append(yes.cloneNode(true));
					else if (k === false && no) td.append(no.cloneNode(true));
					else td.textContent = val ?? "";
				});
			});
		},
		marketing_pricing(f, v) {
			head(q(f, ".heading"), v.headline, v.subheadline);
			list(q(f, "ul.grid"), v.plans, (li, p) => {
				li.classList.toggle("bg-dark", !!p.highlighted);
				put(q(li, ".plan-head .eyebrow"), p.name);
				const ph = q(li, ".plan-head");
				let pill = q(ph, ".pill");
				if (has(p.badge) && ph) {
					pill ??= ph.appendChild(mk(ph, "span", "pill"));
					pill.textContent = p.badge.trim();
				} else pill?.remove();
				put(q(li, ".price .num"), p.price);
				put(q(li, ".price .meta"), p.period);
				if (!has(p.price) && !has(p.period)) q(li, ".price")?.remove();
				put(q(li, "p.text"), p.description, true);
				const fs = lines(p.features);
				const ul = q(li, "ul.checks");
				if (!fs.length) ul?.remove();
				else list(ul, fs, checkItem);
				link(q(li, ".foot a"), p.cta_label, p.cta_url)?.classList.toggle("btn--soft", !p.highlighted);
			});
		},
		marketing_timeline(f, v) {
			eyebrow(f, v.eyebrow);
			head(q(f, ".heading"), v.headline, v.subheadline);
			list(q(f, "ol.stack"), v.items, (li, it) => {
				put(q(li, ".pill"), it.date);
				put(q(li, ".title"), it.title);
				put(q(li, ".text"), it.description, true);
			});
		},
		marketing_team(f, v) {
			eyebrow(f, v.eyebrow);
			head(q(f, ".heading"), v.headline, v.subheadline);
			const ul = q(f, "ul.grid");
			if (!ul) return;
			const kids = [...ul.children];
			const withPhoto = kids.find((k) => q(k, "img"))?.cloneNode(true);
			const noPhoto = kids.find((k) => q(k, ".media--initials"))?.cloneNode(true);
			ul.replaceChildren();
			for (const m of v.members || []) {
				const photo = imgSrc(m.photo) && withPhoto;
				const li = (photo ? withPhoto : noPhoto || withPhoto)?.cloneNode(true);
				if (!li) continue;
				if (photo) image(q(li, "img"), m.photo, altOf(m.photo, m.name));
				else {
					const md = q(li, ".media");
					if (md && !q(md, ".avatar")) { md.className = "ratio-4x5 media media--initials"; md.innerHTML = '<span class="dot avatar dot--xl"></span>'; md.setAttribute("aria-hidden", "true"); }
					const av = q(li, ".avatar");
					if (av) av.textContent = initials(m.name);
				}
				put(q(li, ".title"), m.name);
				put(q(li, ".meta"), m.role);
				let t = q(li, "p.text");
				if (!t && has(m.bio)) t = li.appendChild(mk(li, "p", "text"));
				put(t, m.bio, true);
				ul.append(li);
			}
		},
		marketing_gallery(f, v) {
			head(q(f, ".heading"), v.headline, v.subheadline);
			const ul = q(f, "ul.grid");
			const min = GALLERY_MIN.get(v.size), shape = GALLERY_RATIO.get(v.ratio);
			ul?.setAttribute("style", min ? `--min: ${min}` : `--cols: ${v.columns || 3}`);
			if (min) ul?.classList.add("grid--sized");
			list(ul, (v.images || []).filter((x) => imgSrc(x.image)), (li, it) => {
				const text = captionOf(it.image, it.caption);
				if (shape) q(li, "figure")?.classList.replace("ratio-4x3", shape);
				image(q(li, "img"), it.image, altOf(it.image, text));
				let cap = q(li, "figcaption");
				if (!cap && has(text)) cap = q(li, "figure")?.appendChild(mk(li, "figcaption", "chip"));
				put(cap, text);
			});
		},
		marketing_video(f, v) {
			head(q(f, ".heading"), v.headline, v.subheadline);
			const src = embedURL(v.video_url);
			const box = q(f, ".video-frame");
			if (!src) return q(f, "figure")?.remove();
			if (/\.(mp4|webm|ogg|mov)(\?|#|$)/i.test(src)) {
				if (box) box.innerHTML = `<video src="${esc(src)}" controls preload="metadata" playsinline style="width:100%;height:100%"></video>`;
			} else {
				const fr = q(box, "iframe");
				fr?.setAttribute("src", src);
				fr?.setAttribute("title", v.title || v.headline || T("video"));
			}
			put(q(f, "figcaption"), v.caption);
		},
		marketing_faq(f, v, ctx, b) {
			put(q(f, ".sticky .heading"), v.headline);
			put(q(f, ".sticky .lead"), v.subheadline, true);
			const name = "faq-" + (String(b?._key || "").replace(/[^\w-]/g, "").slice(0, 16) || Math.random().toString(36).slice(2, 8));
			list(q(f, ".acc"), (v.items || []).filter((x) => has(x.question)), (d, it) => {
				d.setAttribute("name", name);
				const s = q(d, "summary > span");
				if (s) s.textContent = it.question.trim();
				const a = q(d, ".acc-a");
				if (a) a.innerHTML = paras(it.answer).map((p) => `<p>${brText(p)}</p>`).join("");
			});
		},
		marketing_text(f, v) {
			put(q(f, ".heading"), v.headline);
			const pr = q(f, ".prose");
			const src = typeof v.body === "string" ? v.body : v.body?.pt;
			if (pr) has(src) ? (pr.innerHTML = richText(src)) : pr.remove();
		},
		shop_categories(f, v) {
			put(q(f, ".heading"), v.headline);
			put(q(f, ".head .lead"), v.subheadline, true);
			const cats = pubOf(D.categories);
			const ul = q(f, "ul.grid");
			if (!cats.length) return ul?.replaceWith(htmlEl(ul, `<p class="categories__empty">${H("noCategories")}</p>`));
			list(ul, cats, (li, c) => {
				q(li, "a.tile")?.setAttribute("href", itemPath("product_categories", c));
				const m = q(li, ".media");
				if (m && !image(q(m, "img"), c.image, altOf(c.image, c.title))) m.innerHTML = `<span class="category__empty">${esc(initials(c.title))}</span>`;
				put(q(li, ".title"), c.title);
			});
		},
		shop_products(f, v, ctx) {
			put(q(f, ".heading"), v.headline);
			put(q(f, ".head .lead"), v.subheadline, true);
			let prods = v._part?.prods || v._products || shopProducts(v.category_slug);
			if (Number(v.limit) > 0) prods = prods.slice(0, Number(v.limit));
			const ul = q(f, "ul.grid"), big = templateOf(D.theme).photos === "big"; // картки шаблону ширші за малу копію фото
			if (!prods.length) return ul?.replaceWith(htmlEl(ul, `<p class="categories__empty">${esc(v._empty || T("noProducts"))}</p>`));
			// фільтри — лише там, де весь каталог чи категорія: на сторінці каталогу, зібраній самим сайтом або власником, але не в добірці на головній
			const catalog = v._filter || (ctx?.page?.slug === paths().shop && !(Number(v.limit) > 0)), { filters, tools } = v._part || { filters: catalog ? filtersOf(prods) : [], tools: catalog ? catalogTools(prods) : {} };
			const bar = filters.length > 0 || tools.search || tools.sort;
			const part = v._part || (catalog && ctx?.parts && prods.length > PAGE_SIZE ? catalogPart(ctx, { v, prods, filters, tools }) : null);
			if (bar && ul) {
				ul.before(htmlEl(ul, filterHTML(filters, tools)));
				ul.after(htmlEl(ul, `<p class="categories__empty shop-filter__none" data-filter-none hidden>${H("filterNone")}</p>`));
			}
			if (part && ul) {
				const form = q(f, "[data-shop-filter]");
				form.setAttribute("data-cards", "/" + part.file);
				form.setAttribute("data-root", "/");
				ul.after(htmlEl(ul, pagerHTML(part, v._page || 1)));
			}
			if (v._part) { ctx.look = part.look + (feature("quickView") ? quickLook() : ""); ul.innerHTML = partCards(part, v._page); return; }
			list(ul, prods, (li, p) => {
				const url = itemPath("products", p);
				if (bar) {
					li.classList.add("shop-item");
					if (tools.sort) li.setAttribute("data-price", sortPrice(p));
					if (tools.search) li.setAttribute("data-find", [p.sku, brandOf(p), siteCat(p)?.title].filter(has).join(" "));
					li.setAttribute("data-fv", JSON.stringify(Object.fromEntries(filters.map((x) => [x.slug, x.of(p)]).filter(([, x]) => x.length))));
				}
				const a = q(li, "a.media");
				a?.setAttribute("href", url);
				const shape = photoRatio(imgSrc(p.image)); // копія 300×300 — лише для квадрата: у вертикального вона завузька
				a?.classList.replace("ratio-1", shape);
				if (a && !image(q(a, "img"), p.image, prodAlt(p), shape === "ratio-1" && !big ? "sm" : undefined)) a.innerHTML = `<span class="card__empty">${H("noPhoto")}</span>`;
				const ta = q(li, ".title a");
				if (ta) { ta.textContent = p.title; ta.setAttribute("href", url); }
				const pr = q(li, ".price");
				if (pr) pr.innerHTML = priceHTML(p);
				if (freeVariants(p).length) pr?.after(htmlEl(li, `<p class="card__options">${esc(fieldText(variantField(), p))}</p>`));
				q(li, "[data-add-to-cart]")?.replaceWith(htmlEl(li, cartButton(p, "", "btn btn--sm")));
				const art = q(li, "article"), extra = cardExtras(p, ctx), next = feature("hoverPhoto") && imgSrc(p.image) && (p.gallery || []).map(imgSrc).find((x) => x && x !== imgSrc(p.image));
				if (extra) { art?.classList.add("goods"); art?.append(htmlEl(li, extra)); }
				if (next && a) { art?.classList.add("goods"); a.setAttribute("data-hover", sizedImg(next, shape === "ratio-1" && !big ? "sm" : "md").src); }
			});
			if (ctx && ctx.dir != null && rich(ctx) && feature("quickView")) ctx.look = (ctx.look || "") + quickLook();
			if (part) return () => { // картки вже остаточні: тут лишається перша сторінка, решта — в catalogPart
				part.cards = [...ul.children].map((li) => li.outerHTML);
				part.look = [...new Set(part.cards.map((c) => c.replace(/(\s(?!class=)[\w-]+)="[^"]*"/g, '$1=""').replace(/>[^<]+</g, "><")))].join("");
				ctx.look = (ctx.look || "") + part.look;
				ul.innerHTML = partCards(part, 1);
			};
		},
		shop_benefits(f, v) {
			put(q(f, ".heading"), v.headline);
			list(q(f, "ul.grid"), v.items, (li, it) => { put(q(li, ".title"), it.title); put(q(li, ".text"), it.description, true); });
		},
		shop_promo(f, v) {
			const bg = q(f, ".cover-bg");
			if (bg && !image(q(bg, "img"), v.image, "", "full")) bg.remove();
			put(q(f, ".eyebrow"), v.eyebrow);
			put(q(f, ".heading"), v.headline);
			put(q(f, ".body"), v.body, true);
			link(q(f, "a.btn"), v.button_label, v.button_url);
		},
		marketing_contact(f, v) {
			eyebrow(f, v.eyebrow);
			head(q(f, ".heading"), v.headline, v.subheadline);
			list(q(f, "ul.grid"), v.options, (li, o) => {
				const d = q(li, ".dot");
				if (d) d.innerHTML = icon(o.icon || ICON_DEFAULT.marketing_contact);
				put(q(li, ".title"), o.title);
				put(q(li, ".text"), o.description, true);
				if (!link(q(li, ".foot a"), o.link_label, o.link_url)) q(li, ".foot")?.remove();
			});
		},
		marketing_map(f, v) {
			eyebrow(f, v.eyebrow);
			head(q(f, ".heading"), v.headline, v.subheadline);
			const addr = String(v.address || "").trim();
			const qs = encodeURIComponent(addr);
			const custom = /<iframe[^>]+src=["']([^"']+)["']/i.exec(v.embed_code || "")?.[1]?.replace(/&amp;/g, "&");
			const frame = q(f, ".map-frame");
			if (frame) {
				const ifr = q(frame, "iframe");
				if (custom || addr) {
					ifr?.setAttribute("src", custom || `https://maps.google.com/maps?q=${qs}&z=${Number(v.zoom) || 15}&hl=${encodeURIComponent(siteLang())}&output=embed`);
					ifr?.setAttribute("title", `${T("map")}: ${addr || v.headline || ""}`);
				} else frame.remove();
			}
			const card = q(f, ".map-card");
			if (addr) put(q(card, ".title span"), addr);
			else q(card, ".title")?.remove();
			const ds = lines(v.details);
			const ul = q(card, "ul");
			if (!ds.length) ul?.remove();
			else list(ul, ds, (li, t) => (li.textContent = t));
			const a = qa(card, ".row a");
			if (addr) {
				link(a[0], T("route"), `https://www.google.com/maps/dir/?api=1&destination=${qs}`);
				link(a[1], v.link_label || T("openMap"), `https://www.google.com/maps/search/?api=1&query=${qs}`);
			} else q(card, ".row")?.remove();
			if (card && !card.children.length) card.remove();
		},
		marketing_cta(f, v) {
			const bg = q(f, ".cover-bg");
			if (bg && !image(q(bg, "img"), v.image, "", "full")) bg.remove();
			put(q(f, "h2"), v.headline);
			put(q(f, ".body"), v.body, true);
			const a = qa(f, ".row a");
			link(a[0], v.primary_cta_label, v.primary_cta_url);
			link(a[1], v.secondary_cta_label, v.secondary_cta_url);
		},
	};

	/* ---------- блоки без шаблону: розмітка зі стилів components.json ---------- */
	const CUSTOM = {
		site_footer: () => "", // дані підвалу; малюється в siteFooter()
		marketing_code(v) {
			if (!has(v.html) && !has(v.css) && !has(v.js)) return "";
			const SC = "script";
			const doc = `<!doctype html><html><head><meta charset="utf-8"><base target="_top"><style>body{margin:0;font-family:system-ui,sans-serif;line-height:1.5}${v.css || ""}</style></head><body>${v.html || ""}${has(v.js) ? `<${SC}>${v.js}</${SC}>` : ""}<${SC}>(()=>{const r=()=>parent.postMessage({type:"site:html-block",height:document.documentElement.scrollHeight},"*");new ResizeObserver(r).observe(document.documentElement);addEventListener("load",r)})()</${SC}></body></html>`;
			return `<section class="wrap sec"><iframe class="html-block" data-html-block sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation" title="${H("htmlBlock")}" loading="lazy" srcdoc="${esc(doc)}"></iframe></section>`;
		},
		marketing_form(v, ctx) {
			const api = contactUrl();
			if (!api) return ""; // повідомлення нікуди не дійшло б
			const phone = v.show_phone !== false, email = v.show_email !== false || !phone, must = phone && email ? "" : " required"; // з двох досить одного, це перевіряє скрипт
			// TODO: повернути перед запуском — Turnstile тимчасово вимкнено, як і в handleContact (crm-public)
			const key = ""; // String(D.site.turnstileSiteKey || "").trim();
			if (key) ctx.scripts?.add('<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>');
			const top = (has(v.eyebrow) ? `<p class="eyebrow">${esc(String(v.eyebrow).trim())}</p>` : "")
				+ (has(v.headline) || has(v.subheadline) ? `<h2 class="heading">${esc(String(v.headline || "").trim())}${has(v.subheadline) ? ` <span class="muted">${esc(String(v.subheadline).trim())}</span>` : ""}</h2>` : "");
			return `<section class="wrap sec contact-form" data-contact-form data-api="${esc(api)}">${top ? `<header class="head">${top}</header>` : ""}
<p class="lead" data-contact-done tabindex="-1" role="status" hidden>${brText(has(v.success_message) ? v.success_message : T("formDone"))}</p>
<form class="cart__form contact-form__form">
<label>${H("nameLabel")}<input name="name" required maxlength="120" autocomplete="given-name"></label>
<label>${H("surnameLabel")}<input name="surname" required maxlength="120" autocomplete="family-name"></label>
${phone ? `<label>${H("phoneLabel")}<input name="phone" type="tel"${must} maxlength="40" autocomplete="tel" placeholder="${H("phoneExample")}"></label>\n` : ""}${email ? `<label>${H("emailLabel")}<input name="email" type="email"${must} maxlength="200" autocomplete="email"></label>\n` : ""}<label>${H("messageLabel")}<textarea name="message" required maxlength="4000" rows="5"></textarea></label>
<div class="cart__honeypot" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
${key ? `<div class="cf-turnstile cart__captcha" data-sitekey="${esc(key)}" data-size="flexible" data-language="${esc(siteLang())}"></div>\n` : ""}<label class="cart__consent"><input type="checkbox" name="consent" value="1" required><span>${H("formConsent")}${privacyUrl() ? ` <a href="${esc(privacyUrl())}" target="_blank" rel="noopener">${H("privacyLink")}</a>` : ""}</span></label>
<button class="btn btn--lg" type="submit">${esc(has(v.submit_label) ? v.submit_label : T("formSubmit"))}</button>
<p class="cart__status" data-contact-status role="status"></p>
</form></section>`;
		},
		shop_featured(v) {
			const p = has(v.product_slug) ? findProduct(v.product_slug) : shopProducts()[0]; // обраного вже немає — іншого замість нього не радимо
			if (!p) return "";
			const url = itemPath("products", p);
			return `<section class="wrap sec">${has(v.headline) ? `<h2 class="heading featured__heading">${esc(v.headline)}</h2>` : ""}<div class="featured__layout">
<a class="featured__media${photoRatio(imgSrc(p.image)) === "ratio-auto" ? " ratio-auto" : ""}" href="${esc(url)}">${imgTag(p.image, prodAlt(p), "", "md") || `<span class="featured__empty">${H("noPhoto")}</span>`}</a>
<div><h3 class="display featured__title"><a href="${esc(url)}">${esc(p.title)}</a></h3>${has(p.description) ? `<p class="featured__desc">${esc(excerpt(mdText(p.description), 240))}</p>` : ""}
<p class="featured__price">${priceHTML(p)}</p><div class="featured__actions">${cartButton(p, v.button_label, "btn")}<a class="btn btn--soft" href="${esc(url)}">${H("details")}</a></div></div></div></section>`;
		},
		shop_product_detail(v, ctx) {
			const p = ctx.product;
			if (!p) return "";
			const pics = [imgSrc(p.image), ...(v.show_gallery === false ? [] : (p.gallery || []).map(imgSrc))].filter(Boolean);
			// слайдер: головне фото 800×800, мініатюри 300×300; повний розмір (до 3000) — лише у повноекранному перегляді
			const main = pics[0]
				? `<figure class="media ${photoRatio(pics[0])} product-main"><a class="media-img product-zoom" href="${esc(pics[0])}" data-gallery-zoom aria-label="${H("openPhoto")}">${imgTag(pics[0], imgSrc(p.image) ? prodAlt(p) : altOf(pics[0], p.title), " data-gallery-main", "md", true)}</a>${flagsHTML(p)}</figure>`
				: `<div class="media ${photoRatio()} product-main"><span class="card__empty" style="height:100%">${H("noPhoto")}</span></div>`;
			const thumbs = pics.length > 1 ? `<ul class="grid product-thumbs" role="list">${pics.map((src, i) => `<li><button type="button" class="media ${photoRatio()}" data-gallery-thumb data-i="${i}" data-md="${esc(sizedImg(src, "md").src)}" data-full="${esc(src)}" aria-label="${H("photoWord")} ${i + 1}"${i ? "" : ' aria-current="true"'}>${imgTag(src, !i && has(p.imageAlt) && imgSrc(p.image) ? p.imageAlt : altOf(src, `${p.title}, ${T("photoWord").toLowerCase()} ${i + 1}`), "", "sm")}</button></li>`).join("")}</ul>` : "";
			const desc = v.show_description !== false && has(p.description) ? `<div class="prose">${richText(p.description)}</div>` : "";
			const specs = specsOf(p).filter(([f]) => f.type !== "variants"); // розміри — у виборі нижче
			const faq = prodFaq(p);
			const extra = (specs.length ? `<dl class="product-specs">${specs.map(([, k, x]) => `<div><dt>${esc(k)}</dt><dd>${esc(x)}</dd></div>`).join("")}</dl>` : "")
				+ listsOf(p).map(([k, list]) => `<div class="product-compat"><h2 class="heading">${esc(k)}</h2><ul>${list.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("");
			const faqHtml = faq.length ? `<div class="product-faq"><h2 class="heading">${H("productFaq")}</h2>${faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${brText(f.a)}</p></details>`).join("")}</div>` : "";
			const avail = isAvail(p) && !unpriced(p), sale = saleOn(p) && !unpriced(p) ? `<p class="product-sale" data-until="${esc(p.sale_until)}T23:59:59">${H("saleEnds", { date: new Date(p.sale_until + "T12:00:00").toLocaleDateString(numLocale()) })} <b data-left aria-hidden="true"></b></p>\n` : "";
			const qty = avail && feature("quantity") ? `<div class="cart__qty product-qty" data-qty><button type="button" data-step="-1" aria-label="${H("cartLess")}">−</button><input type="text" inputmode="numeric" maxlength="3" value="1" autocomplete="off" aria-label="${H("quantity")}"><button type="button" data-step="1" aria-label="${H("cartMore")}">+</button></div>` : "";
			const now = avail && feature("buyNow") ? `<button class="btn btn--lg btn--soft" type="button" ${cartData(p).replace(/ aria-label="[^"]*"$/, "")} data-buy-now>${H("buyNow")}</button>` : "";
			const tools = rich(ctx) ? listTools(p).join("") : "", share = feature("share") ? toolBtn("data-share", "share", "share", p) : "";
			const bar = avail && feature("stickyBuy") && ctx.dir != null ? `<div class="buybar" data-buybar hidden><div class="wrap buybar__in">${imgTag(pics[0], "", "", "sm")}<b class="buybar__title">${esc(p.title)}</b><span class="price">${priceHTML(p, true)}</span><button class="btn btn--sm" type="button">${esc(v.button_label || T("addToCart"))}</button></div></div>` : "";
			return `<section class="wrap sec product-detail"${viewItem(p)}>
${breadcrumbNav(crumbsFor("product", p))}${has(v.back_label) ? `<p class="product-back"><a class="link" href="${esc(v.back_url || "/")}">${esc(v.back_label)}</a></p>` : ""}
<div class="split"><div class="stack">${main}${thumbs}</div>
<div class="stack product-info"><h1 class="display d3">${esc(p.title)}</h1>${has(p.sku) ? `<p class="meta">${H("sku")}: ${esc(p.sku)}</p>` : ""}
<div class="price product-price">${priceHTML(p, true)}</div>
${sale}${[colorsHTML(p), optionsHTML(p), sizeChartHTML(p)].filter(Boolean).map((x) => x + "\n").join("")}<div class="row product-buy">${qty}${cartButton(p, v.button_label, "btn btn--lg", v.unavailable_label, true)}${now}${tools || share ? `<div class="row product-tools">${tools}${share}</div>` : ""}</div>
${has(v.payment_note) ? `<p class="meta">${brText(v.payment_note)}</p>` : ""}${desc}${extra}</div></div>${faqHtml}${bar}</section>`;
		},
		shop_cart(v, ctx) {
			const L = (k) => esc(has(v[k]) ? v[k] : T(CART_TEXTS[k])); // своє в блоці «Кошик», інакше — напис сайту
			return `<section class="wrap sec shop-cart" data-cart data-api="${esc(D.site.orderApiUrl || "")}" data-np="${esc(npUrl())}" data-order-fields="${D.site.checkout?.separateFields === false ? "0" : "1"}"${usdRate() ? ` data-usd-rate="${usdRate()}"` : ""} data-each="${L("each_label")}" data-remove="${L("remove_label")}" data-success="${L("success_message")}" data-ref="${L("reference_label")}" data-error="${L("error_message")}" data-price-changed="${L("price_changed_message")}">
<h1 class="display d3">${esc(ctx.page?.title || T("cart"))}</h1>
<div class="cart__empty" data-cart-empty><p>${L("empty_text")} ${has(v.empty_link_label) ? `<a href="${esc(v.empty_link_url || "/")}">${esc(v.empty_link_label)}</a>` : ""}</p></div>
<p class="lead" data-cart-done tabindex="-1" role="status" hidden></p>
<div data-cart-full hidden>
<div class="cart__lines" data-cart-lines></div>
<p class="cart__total"><span>${L("total_label")}</span> <b data-cart-total></b></p>
<div class="freebar" data-freebar hidden><p></p><progress max="100" value="0" aria-hidden="true"></progress></div>
${has(v.payment_note) ? `<p class="cart__pay-note">${brText(v.payment_note)}</p>` : ""}
<form class="cart__form" data-cart-form>
<h2>${L("form_heading")}</h2>
<label>${L("name_label")}<input name="name" required autocomplete="given-name"></label>
<label>${H("surnameLabel")}<input name="surname" required autocomplete="family-name"></label>
<label>${L("phone_label")}<input name="phone" type="tel" required minlength="10" autocomplete="tel" placeholder="${H("phoneExample")}"></label>
<label><span>${L("email_label")} <span class="cart__optional">${L("optional_label")}</span></span><input name="email" type="email" autocomplete="email"></label>
${contactWaysHTML()}${checkoutHTML()}<label><span>${H("commentLabel")} <span class="cart__optional">${L("optional_label")}</span></span><textarea name="comment" maxlength="500" rows="3" placeholder="${H("commentExample")}"></textarea></label>
<div class="cart__honeypot" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
${/* TODO: повернути перед запуском — Turnstile тимчасово вимкнено
	has(D.site.turnstileSiteKey) ? `<div class="cf-turnstile cart__captcha" data-sitekey="${esc(D.site.turnstileSiteKey.trim())}" data-size="flexible" data-language="${esc(siteLang())}"></div><script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer><\/script>` : "" */ ""}
<label class="cart__consent"><input type="checkbox" name="consent" value="1" required><span>${L("consent_text")}${privacyUrl() ? ` <a href="${esc(privacyUrl())}" target="_blank" rel="noopener">${L("consent_link_label")}</a>` : ""}</span></label>
<button class="btn btn--lg" type="submit">${L("submit_label")}</button>
<p class="cart__status" data-cart-status role="status"></p>
</form></div></section>`;
		},
		...moreBlocks({ esc, has, lines, paras, brText, imgSrc, tableRows, T, H, icon, imgTag, altOf, srcsetOf, sizedImg, itemPath, shopProducts, findProduct, findCategory, saleOf, priceHTML, cartButton, goodsCards, lang: numLocale }),
	};
	/** Картки товарів для сіток поза каталогом (карусель, вкладки): ті самі <li>, що й у блоці «Товари». Немає товарів — порожньо. */
	function goodsCards(prods, ctx) {
		if (!prods.length) return "";
		const box = document.createElement("template");
		box.innerHTML = renderBlock({ _type: "shop_products", values: { _products: prods, limit: prods.length } }, ctx);
		return box.content.querySelector("ul.grid")?.innerHTML || "";
	}

	const anchorAttr = (v) => (has(v.anchor_id) ? ` id="${esc(v.anchor_id.trim())}"` : "");
	/** HTML одного блоку сторінки з підставленими полями. */
	function renderBlock(b, ctx) {
		const v = b?.values || {};
		if (CUSTOM[b?._type]) return (CUSTOM[b._type](v, ctx, b) || "").replace(/^<\w+/, (tag) => tag + anchorAttr(v));
		const f = FILL[b?._type] && frag(TYPE2COMP[b._type]);
		if (!f) return "";
		const done = FILL[b._type](f, v, ctx, b);
		const root = f.firstElementChild;
		if (root && root.tagName !== "SCRIPT") has(v.anchor_id) ? root.setAttribute("id", v.anchor_id.trim()) : root.removeAttribute("id");
		// іконки: <use href="#ai:ph:…"> → вбудований шлях, щоб не залежати від <symbol> в інших блоках
		const ph = phIcons();
		for (const u of qa(f, "svg use")) {
			const name = (u.getAttribute("href") || "").replace(/^#ai:ph:/, "");
			if (ph[name]) u.outerHTML = ph[name];
		}
		qa(f, "symbol").forEach((s) => s.remove());
		qa(f, "svg[data-icon]:not([viewBox])").forEach((s) => s.setAttribute("viewBox", "0 0 256 256"));
		// скрипти блоків — один раз у кінці сторінки
		for (const s of qa(f, "script")) { ctx.scripts?.add(s.outerHTML); s.remove(); }
		// порожні обгортки після прибраних полів
		for (let i = 0; i < 2; i++)
			qa(f, ".head, .row, .foot, .hero-row, .sticky, .byline, .plan-head, .pad, figure, .split > div").forEach((el) => !el.children.length && !el.textContent.trim() && el.remove());
		if (typeof done === "function") done();
		const box = document.createElement("div");
		box.append(f);
		return box.innerHTML;
	}
	const renderBlocks = (blocks, ctx) => (blocks || []).map((b) => renderBlock(b, ctx)).filter(Boolean).join("\n\n");

	/* ---------- шапка, підвал, сторінка ---------- */
	const menuItems = (name) => (D.menus.find((m) => m.name === name)?.items || []).filter((i) => has(i.label)).map((i) => ({ ...i, children: (i.children || []).filter((c) => has(c.label)) }));
	/** Меню-колонки підвалу: усі, крім шапки, у порядку списку меню. */
	const footerMenus = () => D.menus.filter((m) => m.name !== "primary" && menuItems(m.name).length);
	/** Посилання меню. «Відкривати в новій вкладці», доки не чіпали, — так для адрес інших сайтів (newTab). */
	const menuLink = (i, cls = "") => `<a${cls || i.classes ? ` class="${esc([cls, i.classes].filter(Boolean).join(" "))}"` : ""} href="${esc(i.url)}"${has(i.title) ? ` title="${esc(i.title)}"` : ""}${newTab(i) ? ' target="_blank" rel="noopener"' : ""}>${esc(i.label)}</a>`;
	const socials = () => Object.entries(D.site.social || {}).filter(([, u]) => has(u)).map(([k, u]) => ({ k, u: u.trim(), label: SOCIAL[k] || k }));

	function topbar(headerStyle) {
		const t = D.theme || {};
		if (!t.topbarEnabled) return "";
		const style = { night: "topbar--night", brand: "topbar--brand", plain: "topbar--plain" }[t.topbarStyle] || "";
		const under = { solid: "topbar--on-solid", minimal: "topbar--on-minimal" }[headerStyle] || "";
		const info = [
			has(t.topbarText) && `<li class="topbar__text">${icon("time")}<span>${esc(t.topbarText)}</span></li>`,
			has(t.topbarAddress) && `<li class="topbar__wide">${icon("pin")}<span>${esc(t.topbarAddress)}</span></li>`,
			has(t.topbarEmail) && `<li class="topbar__wide"><a href="mailto:${esc(t.topbarEmail.trim())}">${icon("email")}${esc(t.topbarEmail)}</a></li>`,
		].filter(Boolean);
		const custom = lines(t.topbarLinks).map((l) => {
			const [label, url] = l.includes("|") ? l.split("|").map((x) => x.trim()) : [l, l];
			return `<li class="topbar__wide"><a href="${esc(url)}">${esc(label)}</a></li>`;
		});
		const links = [
			...custom,
			has(t.topbarPhone) && `<li><a class="topbar__phone" href="${esc(telHref(t.topbarPhone))}">${icon("phone")}${esc(t.topbarPhone)}</a></li>`,
			...(t.topbarSocial !== false ? socials().map((s) => `<li><a class="topbar__icon" href="${esc(s.u)}" aria-label="${esc(s.label)}" target="_blank" rel="noopener">${icon(s.k)}</a></li>`) : []),
		].filter(Boolean);
		if (!info.length && !links.length) return "";
		return `<div class="topbar ${style} ${under}"><div class="topbar__inner"><ul class="topbar__group topbar__info" role="list">${info.join("")}</ul><ul class="topbar__group topbar__links" role="list">${links.join("")}</ul></div></div>`;
	}

	/* Вигляд шапки й підвалу — з теми; ctx.headerStyle і ctx.footerStyle показують інший варіант (екран «Тема сайту»). */
	function siteHeader(ctx) {
		const kind = ctx.headerStyle || D.theme?.headerStyle;
		const style = { solid: "header--solid", minimal: "header--minimal", dark: "header--night" }[kind] || "";
		const items = menuItems("primary");
		const logo = D.site.logo ? logoImg("nav__logo-img") : esc(D.site.title);
		const tool = (name, attr, pic, text, count) => (rich(ctx) && feature(name) ? `<button class="nav__cart nav__tool" type="button" data-open="${attr}" aria-label="${H(text)}" title="${H(text)}"${attr === "compare" ? " hidden" : ""}>${icon(pic)}${count ? `<span class="nav__cart-count" data-${attr}-count hidden>0</span>` : ""}</button>` : "");
		const tools = tool("search", "search", "search", "search") + tool("compare", "compare", "compare", "compare", true) + tool("wishlist", "wish", "heart", "wishlist", true);
		const cart = ctx.hasCart ? `<a class="nav__cart" href="${esc(cartURL())}"${feature("miniCart") ? ' data-open="cart"' : ""} aria-label="${H("cart")}">${icon("cart")}<span class="nav__cart-count" data-cart-count hidden>0</span></a>` : "";
		const btn = items.length ? `<button class="nav__menu-btn" type="button" aria-expanded="false" aria-controls="nav-panel" aria-label="${H("menu")}"><span class="nav__menu-open">${icon("menu")}</span><span class="nav__menu-close">${icon("close")}</span></button>` : "";
		return `${topbar(kind)}<header class="site-header ${style}"><nav class="nav" aria-label="${H("mainMenu")}">
<a class="nav__logo" href="/">${logo}</a>
<div class="nav__links">${items.map((i) => i.children.length ? `<div class="nav__item nav__item--sub">${menuLink(i)}<div class="nav__sub">${i.children.map((c) => menuLink(c)).join("")}</div></div>` : menuLink(i)).join("")}</div>
<div class="nav__actions">${tools}${cart}${btn}</div>
${items.length ? `<div class="nav__panel" id="nav-panel" hidden>${items.map((i) => menuLink(i) + (i.children.length ? `<div class="nav__panel-sub">${i.children.map((c) => menuLink(c)).join("")}</div>` : "")).join("")}</div>` : ""}
</nav></header>`;
	}

	function siteFooter(ctx) {
		const fp = pubOf(D.pages).find((p) => p.slug === "footer");
		const fv = fp?.blocks?.find((b) => b._type === "site_footer")?.values || {};
		const style = { simple: "footer--simple", panel: "footer--night" }[ctx.footerStyle || D.theme?.footerStyle] || "";
		const extra = renderBlocks((fp?.blocks || []).filter((b) => b._type !== "site_footer"), ctx);
		const logo = D.site.logo ? logoImg("footer__logo-img") : esc(D.site.title);
		const tagline = has(fv.tagline) ? fv.tagline : D.site.tagline;
		const soc = socials();
		const copy = String(has(fv.copyright) ? fv.copyright : "© {year} {site}").replace(/\{year\}/g, new Date().getFullYear()).replace(/\{site\}/g, D.site.title || "");
		const switcher = fv.show_theme_switcher === false ? "" : `<div class="theme-switcher" role="group" aria-label="${H("themeSwitch")}">${Object.entries(FOOTER_TEXTS).map(([f, t]) => [f.replace("_label", ""), fv[f] || T(t)]).map(([k, l]) => `<button type="button" class="theme-btn" data-theme-set="${k}" aria-pressed="${k === "system"}">${esc(l)}</button>`).join("")}</div>`;
		const title = String(D.site.title || "");
		return `<footer class="site-footer ${style}"${anchorAttr(fv)}>${extra ? `<div class="footer__blocks">${extra}</div>` : ""}<div class="wrap">
<div class="footer__grid"><div class="footer__brand"><a class="footer__logo" href="/">${logo}</a>${has(tagline) ? `<p class="footer__tagline">${brText(tagline)}</p>` : ""}${soc.length ? `<div class="footer__social">${soc.map((s) => `<a href="${esc(s.u)}" aria-label="${esc(s.label)}" target="_blank" rel="noopener">${icon(s.k)}</a>`).join("")}</div>` : ""}</div>
${footerMenus().map((m) => `<div><h2 class="footer__heading">${esc(m.label)}</h2><ul class="footer__links" role="list">${menuItems(m.name).map((i) => `<li>${menuLink(i, "footer__link")}${i.children.length ? `<ul class="footer__sub" role="list">${i.children.map((c) => `<li>${menuLink(c, "footer__link")}</li>`).join("")}</ul>` : ""}</li>`).join("")}</ul></div>`).join("\n")}</div>
<div class="footer__legal"><p>${esc(copy)}</p>${consentOn() ? `<button type="button" class="footer__cookie" data-consent="open">${esc(has(D.site.consent?.settingsLabel) ? D.site.consent.settingsLabel : T("cookieSettings"))}</button>` : ""}${switcher}</div>
</div>${fv.show_wordmark !== false && title ? `<div class="footer__wordmark" aria-hidden="true" style="--wordmark-length: ${Math.max(3, [...title].length)}">${esc(title)}</div>` : ""}</footer>`;
	}

	/** Написи сайту, замість яких покупець бачить інший текст: ключ → [{ text, title, where, page }]; page — сторінка з блоком, null — банер cookie. */
	function textOverrides() {
		const out = {};
		const add = (map, vals, o) => { for (const [f, key] of Object.entries(map)) if (has(vals?.[f])) (out[key] ??= []).push({ text: String(vals[f]).trim(), ...o }); };
		for (const page of pubOf(D.pages)) for (const b of page.blocks || []) {
			const [map, where = ""] = BLOCK_TEXTS[b._type] || [];
			if (map) add(map, b.values, { page, title: page.title, where });
		}
		if (consentOn()) add(CONSENT_TEXTS, D.site.consent, { page: null, title: "Банер cookie", where: "" });
		return out;
	}

	/** Абсолютна адреса файлу чи сторінки сайту: з URL сайту, а без нього — відносна для цієї сторінки. */
	const absURL = (u, ctx = { prefix: "/" }) => {
		if (!has(u)) return "";
		if (/^(?:https?:)?\/\//i.test(u)) return u;
		const b = siteBase();
		return b ? b + "/" + encodePath(String(u).replace(/^\/+/, "")) : siteURL(u.startsWith("media/") ? u : "/" + u.replace(/^\/+/, ""), ctx);
	};
	const pageURL = (dir) => (siteBase() ? siteBase() + "/" + dir.split("/").filter(Boolean).map(encodeURIComponent).join("/") + (dir ? "/" : "") : "");

	/** <head>: favicon, canonical, hreflang, Open Graph і Twitter Card. */
	function headMeta({ title, description, ctx, seo }) {
		const out = [];
		const S = D.site.seo || {};
		const fav = D.site.favicon || D.site.logo;
		const ico = iconSet();
		if (ico) {
			if (isSvg(D.site.favicon)) out.push(`<link rel="icon" href="${esc(D.site.favicon)}" type="image/svg+xml">`);
			out.push(`<link rel="icon" href="${esc(ico[32])}" type="image/png" sizes="32x32">`, `<link rel="icon" href="${esc(ico[192])}" type="image/png" sizes="192x192">`, `<link rel="apple-touch-icon" href="${esc(ico[180])}" sizes="180x180">`);
		} else if (has(fav)) { // іконок ще не створено: копія 300 з медіатеки, а не оригінал на сотні кілобайтів
			const small = isSvg(fav) ? fav : sizedImg(fav, "sm").src;
			const type = ICON_TYPE[String(small).split(/[?#]/)[0].split(".").pop().toLowerCase()];
			out.push(`<link rel="icon" href="${esc(small)}"${type ? ` type="${type}"` : ""}>`, `<link rel="apple-touch-icon" href="${esc(small)}">`);
		} else if (letterIcon()) out.push('<link rel="icon" href="/favicon.svg" type="image/svg+xml">');
		if (!seo) return out.join("\n");
		const canonical = has(seo.canonical) ? seo.canonical : seo.dir != null ? pageURL(seo.dir) : "";
		if (has(canonical)) out.push(`<link rel="canonical" href="${esc(canonical)}">`);
		if (seo.dir != null && !seo.noindex && !seo.part) out.push(...hreflangLinks(seo.dir));
		const pic = seo.image || D.site.seo?.image || seo.share;
		const img = absURL(pic, ctx);
		const ogTitle = seo.title || title, imgAlt = img ? seo.imageAlt || altOf(pic, ogTitle) : "";
		const desc = has(description) ? excerpt(description, 200) : "";
		const og = [
			["og:type", seo.type || "website"],
			["og:site_name", D.site.title],
			["og:locale", siteLocale()],
			["og:title", ogTitle],
			["og:description", desc],
			["og:url", canonical],
			["og:image", img],
			["og:image:alt", imgAlt],
			...(seo.og || []),
		];
		for (const [k, v] of og) if (has(v)) out.push(`<meta property="${k}" content="${esc(v)}">`);
		const m = img && D.media.find((x) => x.src === pic);
		if (m?.width && m?.height) out.push(`<meta property="og:image:width" content="${m.width}">`, `<meta property="og:image:height" content="${m.height}">`);
		out.push(`<meta name="twitter:card" content="${img ? "summary_large_image" : "summary"}">`);
		const tw = xName(S.twitterSite) ? "@" + xName(S.twitterSite) : "";
		for (const [k, v] of [["twitter:site", tw], ["twitter:title", ogTitle], ["twitter:description", desc], ["twitter:image", img], ["twitter:image:alt", imgAlt]]) if (has(v)) out.push(`<meta name="${k}" content="${esc(v)}">`);
		return out.join("\n");
	}

	function sitePage({ title, body, ctx, description = "", noindex = false, seo = null, ld = null }) {
		const t = D.theme || {};
		const S = D.site.seo || {};
		const meta = headMeta({ title, description, ctx, seo: seo && { ...seo, noindex } });
		const SC = "script";
		let font = "";
		if (t.enabled !== false && has(t.fontStylesheetUrl)) {
			try {
				const o = new URL(t.fontStylesheetUrl).origin;
				font += `<link rel="preconnect" href="${esc(o)}">\n`;
				if (/googleapis\.com$/.test(new URL(o).hostname)) font += `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n`;
			} catch {}
			// шрифти вантажаться у фоні й не затримують показу сторінки; без JS — звичайним підключенням
			const css = `<link rel="stylesheet" href="${esc(t.fontStylesheetUrl)}"`;
			font += `${css} media="print" onload="this.onload=null;this.media='all'">\n<noscript>${css}></noscript>\n`;
		}
		const robots = noindex ? "noindex" : seo && S.advancedRobots !== false ? "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" : "";
		const verify = [...[["google-site-verification", S.google], ["msvalidate.01", S.bing], ["facebook-domain-verification", S.metaDomain], ["p:domain_verify", S.pinterest]].map(([k, v]) => [k, metaValue(v)]), ["theme-color", cssColor(S.themeColor)]].filter(([, v]) => has(v)).map(([k, v]) => `<meta name="${k}" content="${esc(v)}">\n`).join("");
		const manifest = S.manifest !== false && has(D.site.favicon || D.site.logo) ? `<link rel="manifest" href="/manifest.json">\n` : "";
		const head = siteHeader(ctx), foot = siteFooter(ctx), cookie = cookieBanner();
		// скрипти блоків: модулі й файли — у <head> (виконуються після розбору сторінки), звичайні вбудовані — у кінці <body>, як написані
		const scripts = [...ctx.scripts], late = scripts.filter((s) => !/^<script\b[^>]*\s(?:src=|type="module")/i.test(s));
		const early = scripts.filter((s) => !late.includes(s)).map((s) => (/^<script\b[^>]*\s(?:async|defer|type="module")/i.test(s) ? s : s.replace(/^<script/i, "<script defer")));
		const html = `<!doctype html>
<html lang="${esc(siteLang())}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${has(description) ? `<meta name="description" content="${esc(excerpt(description, 180))}">\n` : ""}${robots ? `<meta name="robots" content="${robots}">\n` : ""}${verify}<${SC}>try{var t=localStorage.getItem("site-theme");if(t==="light"||t==="dark")document.documentElement.classList.add(t)}catch(e){}</${SC}>
${meta ? meta + "\n" : ""}${manifest}${ld ? `<${SC} type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</${SC}>\n` : ""}${analyticsHead()}${font}@@site-assets@@
</head>
<body>
<a class="skip-link" href="#main">${H("skipLink")}</a>
${head}
<main id="main" class="page-blocks">
${body}
</main>
${foot}
${shopLayer(ctx)}${late.join("\n")}
${cookie}</body>
</html>
`;
		// відбір — за готовим HTML сторінки, разом зі службовими обгортками (skip-link, page-blocks)
		const seen = html + (ctx.look || ""); // look — розмітка карток, які скрипт каталогу додасть із cards.json
		const js = siteJS(seen, fillRuntime);
		const css = siteCSS(pageTokens(seen, scripts.join("\n"), js), ctx.prefix);
		// CSS і JS вставляються після localize, щоб заміна адрес їх не чіпала
		return localize(html.replace("@@site-assets@@", () => (early.length ? early.join("\n") + "\n" : "") + "@@site-assets@@"), ctx)
			.replace("@@site-assets@@", () => `<style>\n${css}\n</style>${js ? `\n<${SC}>\n${js}\n</${SC}>` : ""}`);
	}

	/** «Зручний спосіб зв'язку» в кошику: список — напис contactWays. data-login — месенджери, де за номером телефону людину не знайти. */
	function contactWaysHTML() {
		const ways = T("contactWays").split(",").map((x) => x.trim()).filter(Boolean), opt = `<span class="cart__optional">${H("optional")}</span>`;
		return `<label><span>${H("contactWayLabel")} ${opt}</span><select name="messenger"><option value="">—</option>${ways.map((w) => `<option${/telegram|instagram|signal|messenger|facebook/i.test(w) ? " data-login" : ""}>${esc(w)}</option>`).join("")}</select></label>
<label hidden><span>${H("contactLogin")} ${opt}</span><input name="messengerContact" maxlength="100" autocomplete="off" placeholder="@login"></label>
`;
	}
	/** Доставка й оплата у формі кошика (Налаштування → Доставка й оплата). Порожньо, якщо нічого не ввімкнено. */
	function checkoutHTML() {
		const C = D.site.checkout || {}, ways = checkoutOn(C.delivery).map((x) => deliveryType(x.type)[0]);
		const pl = checkoutOn(C.payment).filter((x) => !ways.length || !x.when || ways.some((t) => (x.when === "np" ? /^np_/.test(t) : (t === "pickup") === (x.when === "pickup")))); // самовивозу немає — немає й оплати для нього
		const isPostomat = (x) => deliveryType(x.type)[0] === "np_postomat", onlyCod = pl.length > 0 && pl.every(isCodPay);
		const dl = checkoutOn(C.delivery).filter((x) => !(onlyCod && isPostomat(x)));
		const choice = (name, x, one, extra = "", why = "") => `<label class="cart__choice"><input type="radio" name="${name}" value="${esc(x.id || x.label)}" data-label="${esc(x.label)}" ${extra}required${one ? " checked" : ""}><span><b>${esc(x.label)}</b>${has(x.note) ? `<small>${esc(x.note)}</small>` : ""}${why ? `<small data-why hidden>${why}</small>` : ""}</span></label>`;
		let out = "";
		if (dl.length) out += `<fieldset class="cart__choices" data-delivery><legend>${esc(has(C.deliveryHeading) ? C.deliveryHeading : T("delivery"))}</legend>
${dl.map((x) => { const [type, , f, bl] = deliveryType(x.type); return choice("delivery", x, dl.length === 1, `data-type="${type}" data-fields="${f.join(",")}" data-branch-label="${bl ? H(bl) : ""}" `, isPostomat(x) ? H("postomatBig") : ""); }).join("\n")}
<div class="cart__delivery">
<div data-dfield="city" hidden><label>${H("cityLabel")}<input name="city" autocomplete="address-level2" placeholder="${H("cityExample")}"></label><div class="cart__suggest" data-np-list="city" id="np-city" role="listbox" aria-label="${H("cityLabel")}" hidden></div><p class="cart__note" data-np-note role="status"></p></div>
<div data-dfield="branch" hidden><label><span data-branch-label>${H("branchLabel")}</span><input name="branch" autocomplete="off"></label><div class="cart__suggest" data-np-list="branch" id="np-branch" role="listbox" aria-label="${H("branchLabel")}" hidden></div><p class="cart__note" data-np-note role="status"></p></div>
<div data-dfield="street" hidden><label>${H("streetLabel")}<input name="street" autocomplete="off"></label><div class="cart__suggest" data-np-list="street" id="np-street" role="listbox" aria-label="${H("streetLabel")}" hidden></div><p class="cart__note" data-np-note role="status"></p></div>
<div data-dfield="building" hidden><label>${H("buildingLabel")}<input name="building" autocomplete="off"></label></div>
<div data-dfield="flat" hidden><label><span>${H("flatLabel")} <span class="cart__optional">${H("optional")}</span></span><input name="flat" autocomplete="off" data-optional></label></div>
<div data-dfield="address" hidden><label>${H("addressLabel")}<input name="address" autocomplete="street-address"></label></div>
</div></fieldset>
`;
		const chosen = (x) => pl.length === 1 || (has(C.paymentDefault) && x.id === C.paymentDefault);
		if (pl.length) out += `<fieldset class="cart__choices" data-payment><legend>${esc(has(C.paymentHeading) ? C.paymentHeading : T("payment"))}</legend>
${pl.map((x) => { const cod = isCodPay(x) && dl.some(isPostomat); return choice("payment", x, chosen(x), (cod ? "data-cod " : "") + (dl.length && ["pickup", "delivery", "np"].includes(x.when) ? `data-when="${x.when}" ` : ""), cod ? H("postomatCod") : ""); }).join("\n")}
</fieldset>
`;
		return out;
	}
	let SITE_CSS_TREE = null; // розібраний CSS блоків і магазину + тема; скидає buildSite
	function siteCSS(tokens, prefix) {
		const c = (SITE_CSS_TREE ||= { tree: parseCSS(bs.exportCSS() + "\n" + SITE_CSS), theme: themeCSS(false).trim() });
		return (filterCSS(c.tree, tokens) + (c.theme ? "\n" + c.theme : ""))
			// адреси файлів були відносно /styles.css — тепер відносно сторінки
			.replace(/url\((['"]?)(?:\/(?=media\/)|(?![a-z][\w+.-]*:|[/#]))([^'")]+)/gi, (m, q, u) => `url(${q}${prefix}${u}`)
			.replace(/<\/(style)/gi, "<\\/$1");
	}

	/* ---------- SEO: заголовки й описи ---------- */
	const biz = () => D.site.business || {};
	const titleSep = () => ` ${D.site.seo?.titleSeparator || "—"} `;
	const condOf = (p) => (hasField("condition") && p.condition) || D.site.seo?.defaultCondition || "";
	function seoVars(slug, it) {
		const c = slug === "products" ? siteCat(it) : null;
		return { title: it.title || "", site: D.site.title || "", tagline: D.site.tagline || "", category: c?.title || "", price: slug === "products" && has(priceOf(it).price) ? priceText(it) : "", brand: slug === "products" ? brandOf(it) : "", sku: it.sku || "", city: biz().city || "" };
	}
	/** Повний <title> запису: власний SEO-заголовок, інакше шаблон з налаштувань, інакше «Назва — Сайт». На головній власний — без додатків, інакше «Сайт — слоган». */
	function seoTitle(slug, it) {
		const site = D.site.title || "", sep = titleSep(), own = it.seo?.title, S = D.site.seo || {};
		if (slug === "pages" && it.slug === "home") return has(own) ? own : site + (has(D.site.tagline) ? sep + D.site.tagline : "");
		const tpl = slug === "products" ? S.titleProduct : slug === "product_categories" ? S.titleCategory : "";
		if (!has(own) && has(tpl)) return fillTpl(tpl, seoVars(slug, it));
		return (has(own) ? own : it.title) + sep + site;
	}
	/** Метаопис запису: власний → шаблон → автоматичний (опис, абзац сторінки, слоган). */
	function seoDesc(slug, it) {
		if (has(it.seo?.description)) return it.seo.description;
		const S = D.site.seo || {};
		const tpl = slug === "products" ? S.descProduct : slug === "product_categories" ? S.descCategory : "";
		if (has(tpl)) { // ціни немає — без речення про неї; назва була саме в ньому — краще автоматичний опис
			const own = slug === "products" && unpriced(it) ? noPrice(tpl) : tpl, t = /\{title\}/.test(tpl) && !/\{title\}/.test(own) ? "" : fillTpl(own, seoVars(slug, it));
			if (t) return excerpt(t, 160);
		}
		if (slug === "products") return has(it.description) ? excerpt(mdText(it.description), 160) : (unpriced(it) ? noPrice(T("descProduct")) : T("descProduct")).replace(/\{(\w+)\}/g, (m, k) => ({ title: it.title, price: priceText(it), stock: T(isAvail(it) ? "inStock" : "outOfStock") })[k] ?? m);
		if (slug === "product_categories") return has(it.description) ? excerpt(plain(it.description), 160) : has(it.title) ? T("descCategory", { title: it.title, site: D.site.title }) : "";
		if (it.slug === "home") return D.site.tagline || pageAutoDesc(it);
		return pageAutoDesc(it) || D.site.tagline || "";
	}

	/* ---------- JSON-LD ---------- */
	function orgLD() {
		const b = biz(), base = siteBase(), sc = D.site.social || {};
		const lat = parseFloat(String(b.lat).replace(",", ".")), lng = parseFloat(String(b.lng).replace(",", "."));
		return {
			"@type": b.type || (has(b.city) ? "LocalBusiness" : "Organization"), "@id": base + "/#organization",
			name: b.name || D.site.title, legalName: b.legalName, url: base + "/",
			logo: has(D.site.logo) ? { "@type": "ImageObject", url: absURL(D.site.logo) } : undefined,
			image: absURL(D.site.seo?.image || D.site.logo) || undefined,
			description: b.description || D.site.tagline, telephone: b.phone, email: b.email, priceRange: b.priceRange,
			address: { "@type": "PostalAddress", streetAddress: b.street, addressLocality: b.city, addressRegion: b.region, postalCode: b.postal, addressCountry: b.country || (has(b.city) ? "UA" : "") },
			geo: Number.isFinite(lat) && Number.isFinite(lng) ? { "@type": "GeoCoordinates", latitude: lat, longitude: lng } : undefined,
			openingHoursSpecification: hoursSpec(b.hours), areaServed: lines(b.areaServed),
			sameAs: [...Object.values(sc), ...lines(b.sameAs)].filter((u) => /^https?:\/\//i.test(u)),
		};
	}
	function productLD(p, url) {
		const base = siteBase(), c = siteCat(p), cond = CONDITIONS[condOf(p)]?.[0], mpns = mpnsOf(p), brand = brandOf(p), list = variantsOf(p), model = modelOf(p), kin = sameModel(p).filter((x) => x !== p), age = ageOf(p);
		const imgs = [p.image, ...(p.gallery || [])].map(imgSrc).filter(Boolean).map((u) => absURL(u));
		const offer = (price, avail, at = url) => { const num = Number(price); return num > 0 && Number.isFinite(num) ? { "@type": "Offer", url: at, price: num, priceCurrency: p.currency || "UAH", priceValidUntil: saleOf(p) && saleOn(p) ? p.sale_until : undefined, availability: "https://schema.org/" + (avail ? "InStock" : "OutOfStock"), itemCondition: cond ? "https://schema.org/" + cond : undefined, seller: { "@id": base + "/#organization" } } : undefined; };
		// Розміри — ProductGroup: у кожного своя ціна й наявність; інші кольори моделі мають власні сторінки, тож на них лише посилання
		const color = colorOf(p) || undefined, group = list.length ? {
			"@type": "ProductGroup", productGroupID: model || p.id, variesBy: ["https://schema.org/size", ...(kin.length ? ["https://schema.org/color"] : [])],
			hasVariant: [...list.map((v) => { const at = optionURL(url, v); return { "@type": "Product", "@id": at + "#option", name: variantTitle(p, v), description: mdText(p.description) || p.title, sku: v.sku || undefined, size: String(v.name).trim(), color, image: imgs[0], offers: offer(variantPrice(p, v), v.inStock !== false, at) }; }), ...kin.map((x) => ({ "@type": "Product", url: pageURL(productDir(x)) }))],
		} : { "@type": "Product", inProductGroupWithID: model || undefined };
		return {
			...group, "@id": url + "#product", name: p.title, description: mdText(p.description) || undefined, sku: p.sku || undefined,
			mpn: mpns[0], gtin: gtinOf(p), brand: brand ? { "@type": "Brand", name: brand } : undefined, image: imgs, category: c?.title, url,
			itemCondition: cond ? "https://schema.org/" + cond : undefined,
			isAccessoryOrSparePartFor: [["vehicle", "Vehicle"], ["product", "Product"]].flatMap(([role, type]) => byRole(p, role).flatMap((f) => lines(p[f.slug])).map((n) => ({ "@type": type, name: n }))),
			additionalProperty: siteFields().filter((f) => ["mpn", "property"].includes(f.site.role) && has(fieldText(f, p))).map((f) => ({ "@type": "PropertyValue", name: fieldLabel(f), value: fieldText(f, p) })),
			color, material: byRole(p, "material").map((f) => fieldText(f, p))[0], pattern: byRole(p, "pattern").map((f) => fieldText(f, p))[0],
			audience: genderOf(p) || age ? { "@type": "PeopleAudience", suggestedGender: genderOf(p) || undefined, suggestedMinAge: age?.[1], suggestedMaxAge: age?.[2] } : undefined,
			offers: list.length ? undefined : offer(p.price, isAvail(p)),
		};
	}
	/** Адреса товару з уже обраним розміром. */
	const optionURL = (url, v) => url + "?option=" + encodeURIComponent(String(v.name).trim());
	/** Граф schema.org для сторінки. kind: home | page | product | category | shop. */
	function buildLD({ dir, kind, title, desc, item, image, crumbs = [], faq = [], list = [], product = null }) {
		const base = siteBase();
		if (!base) return null;
		const url = pageURL(dir);
		const org = orgLD();
		const g = [org, { "@type": "WebSite", "@id": base + "/#website", url: base + "/", name: D.site.title, description: D.site.tagline, inLanguage: siteLang(), publisher: { "@id": org["@id"] } }];
		const type = { product: "ItemPage", category: "CollectionPage", shop: "CollectionPage" }[kind] || PAGE_KINDS[pageKind(item)]?.[0] || "WebPage";
		const page = { "@type": type, "@id": url + "#webpage", url, name: title, description: desc, inLanguage: siteLang(), isPartOf: { "@id": base + "/#website" }, about: kind === "home" ? { "@id": org["@id"] } : undefined, datePublished: item?.published, dateModified: item?.updated, primaryImageOfPage: image ? { "@type": "ImageObject", url: image } : undefined, breadcrumb: crumbs.length > 1 ? { "@id": url + "#breadcrumb" } : undefined };
		g.push(page);
		if (crumbs.length > 1) g.push({ "@type": "BreadcrumbList", "@id": url + "#breadcrumb", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: pageURL(c.dir) })) });
		if (product) { g.push(productLD(product, url)); page.mainEntity = { "@id": url + "#product" }; }
		if (list.length) page.mainEntity = { "@type": "ItemList", numberOfItems: list.length, itemListElement: list.slice(0, 50).map((p, i) => ({ "@type": "ListItem", position: i + 1, url: pageURL(productDir(p)), name: p.title })) };
		if (faq.length) g.push({ "@type": "FAQPage", "@id": url + "#faq", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) });
		return cleanLD({ "@context": "https://schema.org", "@graph": g });
	}
	/** Хлібні крихти: [{name, dir}], dir "" — головна. */
	function crumbsFor(kind, it) {
		const home = { name: T("home"), dir: "" }, shop = { name: T("catalog"), dir: shopDir() };
		if (kind === "home") return [home];
		if (kind === "page") return [home, { name: it.title, dir: safeSlug(it.slug) + "/" }];
		if (kind === "shop") return [home, shop];
		if (kind === "category") return [home, shop, { name: it.title, dir: categoryDir(it) }];
		const c = siteCat(it);
		return [home, shop, ...(c ? [{ name: c.title, dir: categoryDir(c) }] : []), { name: it.title, dir: productDir(it) }];
	}
	const breadcrumbNav = (crumbs) => D.site.seo?.breadcrumbs === false || crumbs.length < 2 ? "" :
		`<nav class="breadcrumbs" aria-label="${H("breadcrumbs")}"><ol>${crumbs.map((c, i) => i === crumbs.length - 1 ? `<li><span aria-current="page">${esc(c.name)}</span></li>` : `<li><a href="/${esc(c.dir)}">${esc(c.name)}</a></li>`).join("")}</ol></nav>`;
	const consentOn = () => ANALYTICS_NAMES.some(([k]) => has(D.site.analytics?.[k]));
	const consentDefaultText = () => T("cookieText", { names: ANALYTICS_NAMES.filter(([k]) => has(D.site.analytics?.[k])).map(([, n]) => n).join(", ") || "лічильники" });

	function analyticsHead() {
		if (!consentOn()) return "";
		const a = D.site.analytics || {}, SC = "script";
		const cfg = JSON.stringify({ gtm: has(a.gtm) ? idOnly(a.gtm) : "", ga: has(a.ga4) ? idOnly(a.ga4) : "", px: has(a.metaPixel) ? idOnly(a.metaPixel) : "" });
		return `<${SC}>(${consentRuntime.toString()})(${cfg});</${SC}>\n`;
	}

	/** Адреса політики конфіденційності (банер cookie, згода в кошику): з налаштувань або сторінка /privacy, якщо вона опублікована. */
	const privacyUrl = () => (has(D.site.consent?.policyUrl) ? D.site.consent.policyUrl.trim() : checkLink("/privacy") === true ? "/privacy" : "");

	/** Банер згоди на cookie (Налаштування → Аналітика та IndexNow). Прихований, доки consentRuntime не покаже його. */
	function cookieBanner() {
		if (!consentOn()) return "";
		const C = D.site.consent || {}, url = privacyUrl();
		const pol = url ? ` <a href="${esc(url)}">${esc(has(C.policyLabel) ? C.policyLabel : T("cookieMore"))}</a>` : "";
		return `<div class="cookie-banner" id="cookie-banner" role="region" aria-label="${H("cookieRegion")}" hidden>
<p class="cookie-banner__text">${esc(has(C.text) ? C.text : consentDefaultText())}${pol}</p>
<div class="cookie-banner__btns"><button type="button" class="btn btn--soft btn--sm" data-consent="denied">${esc(has(C.decline) ? C.decline : T("cookieDecline"))}</button><button type="button" class="btn btn--sm" data-consent="granted">${esc(has(C.accept) ? C.accept : T("cookieAccept"))}</button></div>
</div>
`;
	}

	/* ---------- Мови (hreflang) ---------- */
	function hreflangLinks(dir) {
		const alts = (D.site.seo?.alternates || []).map((a) => ({ lang: a.lang, url: String(a.url || "").trim() })).filter((a) => has(a.lang) && /^https?:\/\//i.test(a.url));
		const base = siteBase();
		if (!alts.length || !base) return [];
		const path = dir.split("/").filter(Boolean).map(encodeURIComponent).join("/") + (dir ? "/" : "");
		const out = [[siteLang(), base + "/" + path], ...alts.map((a) => [a.lang.trim(), a.url.replace(/\/+$/, "") + "/" + path])];
		out.push(["x-default", base + "/" + path]);
		return out.map(([l, h]) => `<link rel="alternate" hreflang="${esc(l)}" href="${esc(h)}">`);
	}

	/* ---------- Редіректи ---------- */
	function redirectList() {
		const out = [];
		const cols = [["pages", D.pages], ["products", D.products], ["product_categories", D.categories]];
		const livePaths = new Set(cols.flatMap(([s, a]) => pubOf(a).map((it) => itemPath(s, it).replace(/\/$/, "") || "/")));
		const own = (D.redirects || []).filter((r) => has(r.from) && has(r.to)), flat = (u) => decodeSafe(String(u).trim()).replace(/\/+$/, ""), mine = new Set(own.map((r) => flat(r.from))); // власний редірект сильніший: хостинг виконує перший за списком, а автоматичні стоять вище
		for (const [slug, arr] of cols) for (const it of pubOf(arr)) {
			if (slug === "pages" && (SERVICE_PAGES.has(it.slug) || it.slug === "home")) continue;
			const to = itemPath(slug, it);
			for (const old of it.oldSlugs || []) {
				const from = itemPath(slug, { ...it, slug: old });
				if (from !== to && !livePaths.has(from) && !mine.has(flat(from))) out.push({ from, to, code: 301, auto: true, title: it.title, old, item: it });
			}
		}
		// адреси каталогу й кошика змінили в налаштуваннях: з кожної колишньої — на нинішню
		const now = paths(), seen = new Set(out.map((r) => r.from));
		const moved = (from, to) => { if (from !== to && !livePaths.has(from) && !seen.has(from) && !mine.has(flat(from))) { seen.add(from); out.push({ from, to, code: 301, auto: true, moved: true }); } };
		for (const p of [now.shop, now.cart]) livePaths.add("/" + p);
		for (const old of (D.site.oldPaths || []).map(fullPaths)) {
			moved("/" + old.shop, "/" + now.shop);
			moved("/" + old.cart, "/" + now.cart);
			for (const [slug, arr] of cols.slice(1)) for (const it of pubOf(arr)) for (const s of [it.slug, ...(it.oldSlugs || [])]) moved(itemPath(slug, { slug: s }, old), itemPath(slug, it));
		}
		for (const r of own) out.push({ from: String(r.from).trim(), to: String(r.to).trim(), code: +r.code === 302 ? 302 : 301 });
		return out;
	}
	function redirectFiles(existing) {
		const list = redirectList();
		if (!list.length) return [];
		const byNeed = [...list].sort((a, b) => !!a.moved - !!b.moved); // Cloudflare читає до 2000 рядків: змінені гуртом — останні, їх підстрахує запасна сторінка нижче
		const files = [["_redirects", "# Створено адмінкою: Cloudflare Workers/Pages, Netlify\n" + byNeed.flatMap((r) => { const a = encPath(r.from).replace(/\/+$/, "") || "/", b = /^https?:/i.test(r.to) ? r.to : encPath(r.to); return a === "/" ? [`/ ${b} ${r.code}`] : [`${a} ${b} ${r.code}`, `${a}/ ${b} ${r.code}`]; }).slice(0, 2000).join("\n") + "\n"]];
		// запасний варіант для хостингів без _redirects: сторінка з meta refresh і canonical
		const taken = new Set(existing.map((f) => f[0]));
		for (const r of list) {
			const dir = r.from.replace(/^\/+|\/+$/g, "");
			if (!dir || /\.[a-z0-9]{1,5}$/i.test(dir) || taken.has(dir + "/index.html")) continue;
			const to = /^https?:/i.test(r.to) ? r.to : siteBase() + encPath(r.to.startsWith("/") ? r.to : "/" + r.to);
			taken.add(dir + "/index.html");
			files.push([dir + "/index.html", `<!doctype html>\n<html lang="${esc(siteLang())}"><head><meta charset="utf-8"><title>${H("moved")}</title><meta name="robots" content="noindex"><link rel="canonical" href="${esc(to)}"><meta http-equiv="refresh" content="0; url=${esc(to)}"></head><body><p><a href="${esc(to)}">${H("movedLink")}</a></p></body></html>\n`]);
		}
		return files;
	}

	/* ---------- Зміст для AI: llms.txt, llms-full.txt ---------- */
	const ctaLink = (dir) => pageURL(dir) || "/" + dir;
	function indexable() {
		const pages = pubOf(D.pages).filter((p) => !SERVICE_PAGES.has(p.slug) && p.slug !== paths().cart && !p.seo?.noindex);
		const products = shopProducts().filter((p) => !p.seo?.noindex);
		const cats = shopProducts().length ? pubOf(D.categories).filter((c) => !c.seo?.noindex) : []; // без товарів каталогу й категорій на сайті немає
		return { pages, products, cats };
	}
	function bizLines() {
		const b = biz(), out = [];
		if (has(b.phone)) out.push(`${T("phoneLabel")}: ${b.phone}`);
		if (has(b.email)) out.push(`E-mail: ${b.email}`);
		const addr = [b.postal, b.city, b.street].filter(has).join(", ");
		if (addr) out.push(`${T("address")}: ${addr}${has(b.region) ? ` (${b.region})` : ""}`);
		if (lines(b.hours).length) out.push(`${T("hours")}: ${lines(b.hours).join("; ")}`);
		if (lines(b.areaServed).length) out.push(`${T("area")}: ${lines(b.areaServed).join(", ")}`);
		return out;
	}
	function llmsTxt(full) {
		const S = D.site.seo || {}, b = biz(), { pages, products, cats } = indexable();
		const name = b.name || D.site.title || T("siteName"), desc = b.description || D.site.tagline || "";
		const o = [`# ${name}`, ""];
		if (has(desc)) o.push(`> ${plain(desc)}`, "");
		if (has(S.llmsIntro)) o.push(String(S.llmsIntro).trim(), "");
		const bl = bizLines();
		if (bl.length) o.push(`## ${T("llmsContacts")}`, "", ...bl.map((x) => `- ${x}`), "");
		if (pages.length) {
			o.push(`## ${T("llmsPages")}`, "");
			for (const p of pages) {
				const dir = p.slug === "home" ? "" : safeSlug(p.slug) + "/";
				o.push(`- [${p.title}](${ctaLink(dir)})${has(seoDesc("pages", p)) ? `: ${plain(seoDesc("pages", p))}` : ""}`);
			}
			o.push("");
		}
		if (cats.length) { o.push(`## ${T("llmsCategories")}`, ""); for (const c of cats) o.push(`- [${c.title}](${ctaLink(categoryDir(c))})${has(c.description) ? `: ${excerpt(plain(c.description), 140)}` : ""}`); o.push(""); }
		if (products.length) {
			const lim = full ? products.length : Math.max(1, +S.llmsLimit || 200);
			o.push(`## ${T("products")}${products.length > lim ? " " + T("llmsFirst", { n: lim, total: products.length }) : ""}`, "");
			for (const p of products.slice(0, lim)) {
				const meta = [has(priceOf(p).price) ? priceText(p) : "", T(isAvail(p) ? "inStock" : "outOfStock").toLowerCase(), condLabel(p), brandOf(p)].filter(has).join(", ");
				o.push(`- [${p.title}](${ctaLink(productDir(p))})${meta ? `: ${meta}` : ""}`);
			}
			o.push("");
		}
		if (full) {
			o.push("---", "");
			for (const p of pages) { const t = blocksText(p.blocks); if (t.length) o.push(`## ${p.title}`, `${T("address")}: ${ctaLink(p.slug === "home" ? "" : safeSlug(p.slug) + "/")}`, "", t.join("\n\n"), ""); }
			for (const p of products) {
				const fq = prodFaq(p), specs = specsOf(p), std = (s) => specs.filter(([f]) => f.slug === s), rest = specs.filter(([f]) => f.slug !== "condition" && f.slug !== "brand");
				o.push(`## ${p.title}`, `${T("address")}: ${ctaLink(productDir(p))}`, "",
					...[has(priceOf(p).price) ? `${T("price")}: ${priceText(p)}` : "", `${T("stock")}: ${T(isAvail(p) ? "stockYes" : "stockNo")}`, ...[...std("condition"), ...std("brand"), [0, T("sku"), p.sku], ...rest].map(([, k, x]) => has(x) && `${k}: ${x}`)].filter(Boolean).map((x) => `- ${x}`),
					...listsOf(p).flatMap(([k, list]) => ["", `${k}:`, ...list.map((x) => `- ${x}`)]),
					...(has(p.description) ? ["", mdText(p.description)] : []),
					...fq.flatMap((f) => ["", `**${f.q}**`, f.a]), "");
			}
		}
		if (has(S.llmsExtra)) o.push(String(S.llmsExtra).trim(), "");
		return o.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
	}
	function robotsTxt() {
		const S = D.site.seo || {};
		let t = String(S.robots ?? defaultRobots()).replace(/\r\n?/g, "\n").trimEnd();
		const sm = /^\s*sitemap:.*$/gim;
		const sitemaps = t.match(sm) || [];
		t = t.replace(sm, "").trimEnd();
		const bots = Object.entries(S.aiBots || {}).filter(([n, v]) => v === "allow" || v === "disallow");
		if (bots.length) t += "\n\n# AI-боти\n" + bots.map(([n, v]) => `User-agent: ${n}\n${v === "allow" ? "Allow" : "Disallow"}: /`).join("\n\n");
		if (siteBase() && !sitemaps.length) sitemaps.push(`Sitemap: ${siteBase()}/sitemap.xml`);
		if (sitemaps.length) t += "\n\n" + sitemaps.map((x) => x.trim()).join("\n");
		return t + "\n";
	}

	/* ---------- Фід товарів (Google Merchant Center) ---------- */
	function feedXml() {
		const base = siteBase();
		if (!base) return "";
		const items = shopProducts().filter((p) => !p.seo?.noindex).flatMap((p) => (variantsOf(p).length ? variantsOf(p).map((v) => ({ p, v, price: variantPrice(p, v) })) : [{ p, v: null, price: p.price }])).filter((x) => Number(x.price) > 0); // кожен розмір — окремий товар фіду
		if (!items.length) return "";
		const tag = (k, v) => (has(v) ? `<g:${k}>${esc(v)}</g:${k}>` : "");
		const body = items.map(({ p, v, price }) => {
			const imgs = [p.image, ...(p.gallery || [])].map(imgSrc).filter(Boolean).map((u) => absURL(u));
			const mpn = mpnsOf(p)[0], gtin = gtinOf(p), brand = brandOf(p); // лише номер виробника: внутрішній артикул Google вважає чужим кодом
			const field = (role) => byRole(p, role).map((f) => fieldText(f, p))[0], group = modelOf(p) ? slugify(modelOf(p)).slice(0, 50) : v ? p.id : "", url = pageURL(productDir(p));
			const wear = tag("item_group_id", group) + (v ? tag("size", String(v.name).trim()) : "") + tag("color", splitList(colorOf(p)).slice(0, 3).join("/")) + tag("material", field("material")) + tag("pattern", field("pattern")) + tag("gender", genderOf(p)) + tag("age_group", ageOf(p)?.[0]);
			return `<item>${tag("id", feedId(p, v))}<title>${esc(excerpt(v ? variantTitle(p, v) : p.title, 150))}</title><description>${esc(excerpt(mdText(p.description) || p.title, 4800))}</description><link>${esc(v ? optionURL(url, v) : url)}</link>${tag("image_link", imgs[0])}${imgs.slice(1, 10).map((u) => tag("additional_image_link", u)).join("")}${tag("availability", (v ? v.inStock === false : !isAvail(p)) ? "out of stock" : "in stock")}${tag("price", `${Number(price).toFixed(2)} ${p.currency || "UAH"}`)}${tag("condition", CONDITIONS[condOf(p)]?.[1] || "new")}${tag("brand", brand)}${tag("gtin", gtin)}${tag("mpn", mpn)}${brand || gtin || has(mpn) ? "" : "<g:identifier_exists>no</g:identifier_exists>"}${tag("product_type", siteCat(p)?.title)}${wear}</item>`;
		}).join("\n");
		return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${esc(D.site.title)}</title><link>${esc(base)}/</link><description>${esc(D.site.tagline || D.site.title)}</description>\n${body}\n</channel></rss>\n`;
	}
	/** Іконка вкладки, доки немає ні favicon, ні логотипа: літери назви сайту на кольорі кнопок. */
	const letterIcon = () => !has(D.site.favicon || D.site.logo) && has(D.site.title);
	function letterSvg() {
		const t = { ...bs.tokens(), ...themeDecls() }, color = (k, or) => { const c = splitLD(t[k])[0]; return has(c) && !/var\(/.test(c) ? c : or; }, text = initials(D.site.title);
		return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${esc(color("--color-brand", "#333"))}"/><text x="32" y="33" fill="${esc(color("--color-on-brand", "#fff"))}" font-family="system-ui, sans-serif" font-weight="700" font-size="${[...text].length > 1 ? 32 : 40}" text-anchor="middle" dominant-baseline="central">${esc(text)}</text></svg>\n`;
	}
	/* Шляхи в маніфесті — від нього самого: сайт може лежати й у теці домену */
	function webManifest() {
		const icon = D.site.favicon || D.site.logo;
		const type = ICON_TYPE[String(icon || "").split(/[?#]/)[0].split(".").pop().toLowerCase()];
		return JSON.stringify({ name: D.site.title, short_name: excerpt(D.site.title, 12), description: D.site.tagline || undefined, lang: siteLang(), start_url: "./", display: "browser", background_color: cssColor(D.site.seo?.themeColor) || undefined, theme_color: cssColor(D.site.seo?.themeColor) || undefined, icons: iconSet() ? [192, 512].map((n) => ({ src: iconSet()[n].replace(/^\/+/, ""), sizes: `${n}x${n}`, type: "image/png" })) : has(icon) ? [{ src: /^https?:/i.test(icon) ? icon : String(icon).replace(/^\/+/, ""), sizes: "any", type: type || undefined }] : [] }, null, 1) + "\n";
	}
	/** Усі адреси для IndexNow (ті самі, що в sitemap.xml). */
	function indexNowUrls() {
		const { pages, products, cats } = indexable();
		const dirOf = (p) => (p.slug === "home" ? "" : safeSlug(p.slug) + "/"), own = new Set(sitePages().map(dirOf)); // головна й каталог без своєї сторінки збираються самі
		return [...(own.has("") ? [] : [""]), ...pages.map(dirOf), ...cats.map(categoryDir), ...products.map(productDir), ...(shopProducts().length && !own.has(shopDir()) ? [shopDir()] : [])].map(pageURL).filter(Boolean);
	}

	/** Корінь сайту на його домені: «/», а для сайту в теці — «/назва/». */
	const rootPath = () => { try { return new URL(siteBase()).pathname.replace(/\/*$/, "/"); } catch { return "/"; } };
	/** «URL сайту» без «/» у кінці. Без «https://» це не адреса: canonical, карта сайту й розмітка з нею вийшли б зламані, тож її ніби немає. */
	const siteBase = () => { const u = String(D.site.url || "").trim().replace(/\/+$/, ""); return /^https?:\/\/[^/\s]+/i.test(u) ? u : ""; };
	function sitemapXml(urls) {
		const b = siteBase();
		const day = (d) => (d && !Number.isNaN(Date.parse(d)) ? new Date(d).toISOString().slice(0, 10) : "");
		const loc = (dir) => b + "/" + dir.split("/").filter(Boolean).map(encodeURIComponent).join("/") + (dir ? "/" : "");
		return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.map(({ dir, lastmod, images = [] }) => `<url><loc>${esc(loc(dir))}</loc>${day(lastmod) ? `<lastmod>${day(lastmod)}</lastmod>` : ""}${images.map((u) => `<image:image><image:loc>${esc(absURL(u))}</image:loc></image:image>`).join("")}</url>`).join("\n")}\n</urlset>\n`;
	}

	const sitePages = () => pubOf(D.pages).filter((p) => !SERVICE_PAGES.has(p.slug));
	/** Своя сторінка кошика без блока «Кошик»: замовити на сайті було б ніде, тож блок стає першим сам (як картка товару в product-template). */
	const cartMissing = (p) => p.slug === paths().cart && shopProducts().length > 0 && !(p.blocks || []).some((b) => b._type === "shop_cart");
	const pageBlocks = (p) => (cartMissing(p) ? [{ _type: "shop_cart", values: {} }, ...(p.blocks || [])] : p.blocks);
	/** Вміст головної: блоки сторінки home, а без неї — каталог або перелік сторінок. */
	function homeBody(ctx) {
		const home = sitePages().find((p) => p.slug === "home");
		if (home) return renderBlocks(home.blocks, ctx);
		return ctx.hasCart
			? renderBlocks([{ _type: "shop_categories", values: { headline: T("catalog") } }, { _type: "shop_products", values: { headline: T("products"), limit: 24 } }], ctx)
			: `<section class="wrap sec"><h1 class="display d2">${esc(D.site.title || "")}</h1><ul class="stack">${sitePages().map((p) => `<li><a class="link" href="/${esc(p.slug)}">${esc(p.title)}</a></li>`).join("")}</ul></section>`;
	}
	/** Усі файли сайту: [[шлях від кореня сайту, вміст], …]. fileLinks — посилання з index.html у кінці (сайт відкривається з диска). */
	function buildSite({ fileLinks = false } = {}) {
		resetTheme();
		MODELS = modelMap();
		QUICK = KIN = null;
		try { return buildFiles(fileLinks); } finally { MODELS = QUICK = KIN = null; } // поза збіркою (перегляди в адмінці) товари міняються
	}
	function buildFiles(fileLinks) {
		const files = [];
		const sep = ` ${D.site.seo?.titleSeparator || "—"} `;
		const site = D.site.title || "";
		const homeH1 = [site, D.site.tagline].filter(has).join(sep);
		const pages = sitePages();
		const products = shopProducts();
		const hasCart = products.length > 0;
		const ctxFor = (dir, extra = {}) => ({ prefix: "../".repeat(dir.split("/").filter(Boolean).length), fileLinks, scripts: new Set(), hasCart, dir, ...(fileLinks ? {} : { parts: [] }), ...extra }); // з диска cards.json не прочитати, тож там каталог — однією сторінкою
		const urls = [];
		const emit = (dir, title, body, ctx, description, meta = {}) => {
			body = withH1(body, meta.h1 || homeH1);
			const seo = { dir, type: "website", ...(meta.seo || {}) };
			if (!has(seo.image) && !has(D.site.seo?.image) && seo.type !== "product") seo.share = sharePic(meta.blocks) || homePic();
			const ld = meta.noindex || !meta.ld ? null : buildLD({ dir, title: seo.title || title, desc: description, image: absURL(seo.image || D.site.seo?.image) || "", ...meta.ld });
			files.push([dir + "index.html", sitePage({ title, body, ctx, description, noindex: meta.noindex, seo, ld })]);
			if (!meta.noindex && !meta.seo?.part) urls.push({ dir, lastmod: meta.lastmod, images: [...new Set((meta.images || []).filter(Boolean))].slice(0, 20) });
		};
		const pageTitle = (p) => seoTitle("pages", p);
		// Фото для соцмереж, коли власного немає ні в сторінки, ні в налаштуваннях: перше фото самої сторінки, потім головної, потім першого товару
		const sharePic = (blocks) => (siteBase() ? blockImgs(blocks).find((u) => /\.(png|jpe?g|webp|gif)$/i.test(u)) : "") || "";
		const homePic = () => sharePic(pages.find((p) => p.slug === "home")?.blocks) || sharePic([{ values: products.map((p) => imgSrc(p.image)) }]);
		const blockImgs = (blocks) => { const o = []; const w = (v) => { if (typeof v === "string") { if (/^media\/.+\.(png|jpe?g|webp|gif|avif)$/i.test(v)) o.push(v); } else if (Array.isArray(v)) v.forEach(w); else if (v && typeof v === "object") Object.values(v).forEach(w); }; (blocks || []).forEach((b) => w(b.values)); return o; };
		const ogExtra = (p) => [["og:updated_time", p.updated], ...(has(priceOf(p).price) ? [["product:price:amount", priceOf(p).price], ["product:price:currency", p.currency || "UAH"], ["product:availability", isAvail(p) ? "in stock" : "out of stock"], ["product:condition", CONDITIONS[condOf(p)]?.[1]], ["product:brand", brandOf(p)]] : [])];
		const header = (title, sub, crumb, nav = "") => `<section class="wrap sec page-header">${nav}<header class="head">${crumb && !nav ? `<p class="eyebrow"><a href="${esc(shopURL())}">${esc(crumb)}</a></p>` : ""}<h1 class="display d2">${esc(title)}</h1>${has(sub) ? `<p class="lead">${brText(sub)}</p>` : ""}</header></section>`;

		/** Друга й далі сторінки довгого каталогу (catalogPart) і файл з усіма його картками. name — назва каталогу, crumbs — хлібні крихти до нього. */
		const emitParts = (ctx, { title, name, desc, crumbs, kind, item, noindex }) => {
			for (const part of ctx.parts || []) {
				files.push([part.file, `{"catalog":[\n${part.cards.map((c) => JSON.stringify(localize(c, { prefix: CARD_ROOT }))).join(",\n")}\n]}\n`]);
				for (let n = 2; n <= part.count; n++) {
					const dir = part.at(n), label = T("pageNumber", { n }), own = ctxFor(dir, { page: ctx.page }), way = [...crumbs, { name: label, dir }], nav = breadcrumbNav(way), prods = part.prods.slice((n - 1) * PAGE_SIZE, n * PAGE_SIZE);
					emit(dir, title + sep + label, header(name, nav ? "" : label, "", nav) + renderBlock({ _type: "shop_products", values: { ...part.v, _part: part, _page: n } }, own), own, has(desc) ? `${label}. ${desc}` : "", { blocks: [{ values: prods.map((p) => imgSrc(p.image)) }], noindex, ld: { kind, item, crumbs: way, list: prods }, seo: { part: true, title: name + sep + label } });
				}
			}
		};

		const taken = new Set();
		for (const p of pages) {
			const dir = p.slug === "home" ? "" : safeSlug(p.slug) + "/";
			if (taken.has(dir)) continue;
			taken.add(dir);
			const ctx = ctxFor(dir, { page: p });
			const kind = p.slug === "home" ? "home" : "page";
			emit(dir, pageTitle(p), renderBlocks(pageBlocks(p), ctx), ctx, seoDesc("pages", p), { blocks: p.blocks, h1: p.slug === "home" ? "" : p.title, noindex: p.seo?.noindex || p.slug === paths().cart, lastmod: p.updated, images: [p.seo?.image, ...blockImgs(p.blocks)], ld: { kind, item: p, crumbs: crumbsFor(kind, p), faq: pageFaq(p.blocks) }, seo: { title: p.seo?.title || (p.slug === "home" ? site : p.title), canonical: p.seo?.canonical, image: p.seo?.image, og: [["og:updated_time", p.updated]] } });
			emitParts(ctx, { title: pageTitle(p), name: p.title, desc: seoDesc("pages", p), crumbs: crumbsFor(kind, p), kind, item: p, noindex: p.seo?.noindex });
		}
		if (!taken.has("")) {
			const ctx = ctxFor("");
			emit("", site, homeBody(ctx), ctx, D.site.tagline, { lastmod: D.pages.find((x) => x.slug === "home")?.updated, ld: { kind: "home", crumbs: [], list: products.slice(0, 24) } });
		}

		if (hasCart) {
			if (needGoods() && !fileLinks) files.push([goodsFile(), `{"goods":[\n${products.map((p) => JSON.stringify(goodsItem(p))).join(",\n")}\n]}\n`]);
			const tpl = pubOf(D.pages).find((p) => p.slug === "product-template");
			let blocks = tpl?.blocks?.length ? tpl.blocks : [];
			if (!blocks.some((b) => b._type === "shop_product_detail")) blocks = [{ _type: "shop_product_detail", values: { back_label: T("backToCatalog"), back_url: shopURL() } }, ...blocks];
			for (const p of products) {
				const dir = productDir(p);
				const ctx = ctxFor(dir, { product: p });
				emit(dir, seoTitle("products", p), renderBlocks(blocks, ctx) + afterProduct(p, blocks, ctx), ctx, seoDesc("products", p), { noindex: p.seo?.noindex, lastmod: p.updated, images: [p.image, ...(p.gallery || [])].map(imgSrc), ld: { kind: "product", item: p, product: p, crumbs: crumbsFor("product", p), faq: [...pageFaq(blocks), ...prodFaq(p)] }, seo: { type: "product", title: p.seo?.title || p.title, canonical: p.seo?.canonical, image: p.seo?.image || p.image || p.gallery?.[0], imageAlt: p.seo?.image || !p.image ? "" : prodAlt(p), og: ogExtra(p) } });
			}
			for (const c of pubOf(D.categories)) {
				const dir = categoryDir(c);
				const ctx = ctxFor(dir);
				emit(dir, seoTitle("product_categories", c), header(c.title, c.description, T("catalog"), breadcrumbNav(crumbsFor("category", c))) + renderBlock({ _type: "shop_products", values: { _products: shopProducts(c.slug), _empty: T("emptyCategory"), _filter: true } }, ctx), ctx, seoDesc("product_categories", c), { blocks: [{ values: shopProducts(c.slug).map((p) => imgSrc(p.image)) }], noindex: c.seo?.noindex, lastmod: c.updated, images: [c.image], ld: { kind: "category", item: c, crumbs: crumbsFor("category", c), list: shopProducts(c.slug) }, seo: { title: c.seo?.title || c.title, canonical: c.seo?.canonical, image: c.seo?.image || c.image, og: [["og:updated_time", c.updated]] } });
				emitParts(ctx, { title: seoTitle("product_categories", c), name: c.title, desc: seoDesc("product_categories", c), crumbs: crumbsFor("category", c), kind: "category", item: c, noindex: c.seo?.noindex });
			}
			if (!taken.has(shopDir())) {
				const ctx = ctxFor(shopDir());
				emit(shopDir(), T("catalog") + sep + site, header(T("catalog")) + renderBlocks([{ _type: "shop_categories", values: {} }, { _type: "shop_products", values: { headline: T("allProducts"), _filter: true } }], ctx), ctx, T("descCatalog", { tagline: D.site.tagline || site }), { lastmod: nowISO(), ld: { kind: "shop", crumbs: crumbsFor("shop"), list: products } });
				emitParts(ctx, { title: T("catalog") + sep + site, name: T("catalog"), desc: T("descCatalog", { tagline: D.site.tagline || site }), crumbs: crumbsFor("shop"), kind: "shop" });
			}
			if (!taken.has(paths().cart + "/")) {
				const dir = paths().cart + "/", ctx = ctxFor(dir, { page: { title: T("cart") } });
				emit(dir, T("cart") + sep + site, renderBlock({ _type: "shop_cart", values: {} }, ctx), ctx, "", { noindex: true });
			}
		}

		// 404.html віддає хостинг за будь-якою адресою, тож шляхи в ній від кореня сайту, а він буває й у теці: власник.github.io/назва/
		const c404 = { prefix: rootPath(), fileLinks: false, scripts: new Set(), hasCart };
		files.push(["404.html", sitePage({ title: T("notFound") + sep + site, noindex: true, ctx: c404, body: `<section class="wrap sec site-404"><p class="eyebrow">404</p><h1 class="display d2">${H("notFound")}</h1><p class="lead">${H("notFoundText")}</p><div class="row"><a class="btn" href="/">${H("toHome")}</a>${hasCart ? `<a class="btn btn--soft" href="${esc(shopURL())}">${H("catalog")}</a>` : ""}</div></section>` })]);

		files.push(["robots.txt", robotsTxt()]);
		const SEOC = D.site.seo || {};
		if (siteBase()) files.push(["sitemap.xml", sitemapXml(urls)]);
		if (SEOC.llms !== false) { files.push(["llms.txt", llmsTxt(false)]); if (SEOC.llmsFull !== false) files.push(["llms-full.txt", llmsTxt(true)]); }
		if (siteBase() && SEOC.feed !== false) { const fx = feedXml(); if (fx) files.push(["feed.xml", fx]); }
		if (SEOC.manifest !== false && has(D.site.favicon || D.site.logo)) files.push(["manifest.json", webManifest()]);
		if (letterIcon()) files.push(["favicon.svg", letterSvg()]);
		if (/^[a-f0-9]{16,64}$/i.test(SEOC.indexNowKey || "")) files.push([SEOC.indexNowKey + ".txt", SEOC.indexNowKey]);
		files.push(...redirectFiles(files), ["_headers", SITE_HEADERS], [".assetsignore", SITE_IGNORE]);
		return files;
	}

	return {
		feature, sizeChartOf, buildSite, indexNowUrls, llmsTxt, redirectList, indexable,
		resetTheme,
		checkLink, privacyUrl, textOverrides, sizedImg, catOf, TYPE2COMP, siteBase, pageURL, icon, iconSource,
		navFontFamily, seoTitle, seoDesc, orgLD, consentOn, consentDefaultText, condOf, iconSet,
		npUrl, contactUrl, themeCSS, blockByName, themeDecls, siteHeader, siteFooter, homeBody, pageBlocks, cartMissing, shopProducts, findProduct, findCategory, renderBlocks,
		variantField, variantsOf, variantTitle, variantPrice, isAvail, priceOf, priceText, modelOf, colorOf,
		siteText: T, money, usdRate, freeFrom, hoursSpec, itemPath, paths, shopURL, cartURL, productDir, siteFields, fieldLabel,
	};
}

/** Дані + тема → файли сайту. options: { fileLinks }. */
export const generateSite = (data, theme, options) => createGenerator(data, theme).buildSite(options);
