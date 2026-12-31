/*
 * more-blocks.js — десять блоків за зразком тем WoodMart, Flatsome, Blocksy, Kadence, Astra (30.12.2026):
 * слайдер, банери плиткою, карусель товарів, товари у вкладках, зворотний відлік, «до і після», фото з позначками, вкладки, прайс-лист, спливне вікно.
 *
 * Розмітка, стилі й скрипти — тут, а не в components.json: у кожного сайту своя копія components.json, а цей файл спільний, тож блоки є одразу в усіх.
 * Під'єднує generator.js (сам файл нічого не імпортує):
 *   MORE_BLOCKS   — поля для редактора; у base.json їх дописує ensureSeoSchema (index.html);
 *   moreBlocks(t) — тип → розмітка; t — функції генератора;
 *   MORE_CSS      — додається до SITE_CSS;
 *   MORE_RUNTIME  — частини RUNTIME: потрапляють лише на сторінки, де є їхній атрибут.
 * Правила ті самі, що й для generator.js: написи — T()/H() і «@@ключ@@», класи зі скриптів — className = "…", нічого від конкретного магазину.
 * Після зміни: node tests/blocks.mjs і node tests/generator.mjs
 */

/* ---------- поля ---------- */
const S = (slug, label, more) => ({ slug, label, type: "string", ...more });
const X = (slug, label, more) => ({ slug, label, type: "text", ...more });
const IMG = (slug, label, more) => ({ slug, label, type: "image", ...more });
const PICK = (slug, label, options, more) => ({ slug, label, type: "select", options, ...more });
const LIST = (slug, label, maxItems, subFields, more) => ({ slug, label, type: "repeater", required: true, maxItems, subFields, ...more });
const MUST = { required: true };
const ANCHOR = S("anchor_id", "ID секції (малими літерами, для посилань /#pricing)");
const HEAD = [S("headline", "Заголовок"), S("eyebrow", "Підпис над заголовком"), X("subheadline", "Підзаголовок")];
const SOURCE = PICK("source", "Які товари", [["", "Усі, у порядку каталогу"], ["new", "Найновіші"], ["sale", "Зі знижкою"], ["badge", "З власною позначкою на фото"]]);
const CATEGORY = S("category_slug", "Категорія (порожньо — усі товари)");

const block = (type, label, description, icon, fields) => ({ type, label, description, icon, category: type.startsWith("shop_") ? "Shop" : "Marketing", version: 1, fields: [...fields, ANCHOR] });
export const MORE_BLOCKS = [
	block("marketing_slider", "Слайдер", "Великі банери, що гортаються: фото, заголовок і кнопка", "image", [
		LIST("slides", "Слайди", 8, [S("title", "Заголовок", MUST), S("eyebrow", "Підпис над заголовком"), X("text", "Текст"), S("button_label", "Кнопка: напис"), S("button_url", "Кнопка: посилання"), IMG("image", "Фото")]),
		PICK("height", "Висота", [["", "Середня"], ["low", "Низька"], ["tall", "На весь екран"]]),
		PICK("interval", "Гортання", [["", "Лише вручну"], ["4", "Саме, кожні 4 секунди"], ["6", "Саме, кожні 6 секунд"], ["10", "Саме, кожні 10 секунд"]]),
	]),
	block("marketing_tiles", "Банери плиткою", "Кілька банерів різного розміру: текст поверх фото, увесь банер — посилання", "layout", [
		...HEAD,
		LIST("tiles", "Банери", 8, [S("title", "Заголовок", MUST), X("text", "Текст"), S("url", "Куди веде банер"), S("link_label", "Напис унизу, напр. «Переглянути»"), IMG("image", "Фото"), PICK("size", "Розмір", [["", "Звичайний"], ["wide", "Широкий"], ["tall", "Високий"], ["big", "Великий: широкий і високий"]])]),
		PICK("columns", "Колонок на компʼютері", [["2", "2"], ["3", "3"], ["4", "4"]], { defaultValue: "3" }),
	]),
	block("shop_carousel", "Карусель товарів", "Товари в один ряд, що гортається: новинки, знижки чи категорія", "cards", [
		...HEAD, CATEGORY, S("link_label", "Посилання під товарами: напис"), S("link_url", "Посилання під товарами: адреса"), SOURCE, { slug: "limit", label: "Скільки товарів щонайбільше", type: "number", defaultValue: 12 },
	]),
	block("shop_tabs", "Товари у вкладках", "Кілька добірок товарів в одному місці: покупець перемикає вкладки", "shopping-cart", [
		...HEAD, LIST("tabs", "Вкладки", 6, [S("title", "Назва (порожньо — назва категорії)"), CATEGORY, SOURCE]), { slug: "limit", label: "Товарів у вкладці щонайбільше", type: "number", defaultValue: 8 },
	]),
	block("marketing_countdown", "Зворотний відлік", "Скільки лишилося до кінця акції чи до події", "history", [
		S("headline", "Заголовок", MUST), S("eyebrow", "Підпис над заголовком"), X("body", "Текст"), { slug: "until", label: "Кінець відліку", type: "datetime", ...MUST }, X("done_text", "Текст, коли час вийшов (порожньо — блок зникає)"),
		S("button_label", "Кнопка"), S("button_url", "Кнопка: посилання"), IMG("image", "Фото на тлі"), PICK("tone", "Панель без фото", [["", "Темна"], ["soft", "Світла"]]),
	]),
	block("marketing_before_after", "До і після", "Два фото одного місця: повзунок показує, що змінилося", "square-half", [
		...HEAD, LIST("pairs", "Пари фото", 6, [S("title", "Підпис"), IMG("before", "Фото «до»", MUST), IMG("after", "Фото «після»", MUST)]),
		S("before_label", "Напис на фото «до» (порожньо — «До»)"), S("after_label", "Напис на фото «після» (порожньо — «Після»)"),
		PICK("ratio", "Форма фото", [["", "Горизонтальні, 4:3"], ["16x9", "Широкі, 16:9"], ["1x1", "Квадратні"], ["4x5", "Вертикальні, 4:5"]]),
	]),
	block("shop_look", "Фото з позначками", "Позначки на фото: натиснули — видно товар із ціною або пояснення", "map-pin", [
		...HEAD, IMG("image", "Фото", MUST),
		LIST("points", "Позначки", 12, [S("title", "Назва (порожньо — назва товару)"), S("product_slug", "Товар"), X("text", "Пояснення"), { slug: "x", label: "Зліва, %", type: "number", min: 0, max: 100 }, { slug: "y", label: "Згори, %", type: "number", min: 0, max: 100 }], { spots: "image" }),
	]),
	block("marketing_tabs", "Вкладки", "Текст, розкладений по вкладках: умови, опис, поради", "panelL", [
		...HEAD, LIST("tabs", "Вкладки", 8, [S("title", "Назва вкладки", MUST), X("body", "Текст"), X("points", "Список (по одному на рядок)"), S("link_label", "Посилання: напис"), S("link_url", "Посилання: адреса"), IMG("image", "Фото")]),
	]),
	block("marketing_price_list", "Прайс-лист", "Послуги чи позиції з цінами, за розділами", "receipt", [
		...HEAD, LIST("groups", "Розділи", 12, [S("title", "Назва розділу"), X("rows", "Рядки: назва | ціна | пояснення (кожна позиція — з нового рядка)", MUST)]),
		X("note", "Примітка під цінами"), S("cta_label", "Кнопка"), S("cta_url", "Кнопка: посилання"), PICK("columns", "Розділи", [["", "Один під одним"], ["2", "У дві колонки"]]),
	]),
	block("marketing_popup", "Спливне вікно", "Вікно з пропозицією чи оголошенням поверх сторінки. На всіх сторінках — коли стоїть на сторінці Footer", "message", [
		S("headline", "Заголовок", MUST), S("eyebrow", "Підпис над заголовком"), X("body", "Текст"), S("button_label", "Кнопка"), S("button_url", "Кнопка: посилання"), IMG("image", "Фото"),
		PICK("delay", "Коли відкривати", [["5", "Через 5 секунд"], ["15", "Через 15 секунд"], ["30", "Через 30 секунд"], ["60", "Через хвилину"], ["link", "Лише за посиланням на «ID секції» (нижче, «Розширені»)"]], { defaultValue: "15" }),
		PICK("days", "Показувати тій самій людині", [["1", "Раз на день"], ["7", "Раз на тиждень"], ["30", "Раз на місяць"], ["0", "Щоразу, як відкриє сторінку"]], { defaultValue: "7" }),
	]),
];

/* ---------- розмітка ---------- */
const RATIO = { "16x9": "ratio-16x9", "1x1": "ratio-1", "4x5": "ratio-4x5" };
const own = (map, key) => (Object.hasOwn(map, key ?? "") ? map[key] : undefined);
/** Число з поля в межах; порожнє чи хибне — def. */
const within = (v, min, max, def) => { const n = Number(String(v ?? "").replace(",", ".")); return String(v ?? "").trim() !== "" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
/** «2027-01-31T18:00» або лише дата (тоді — кінець дня) → запис без часового поясу: відлік іде за годинником того, хто дивиться. Хибне — "". */
export const untilOf = (v) => {
	const m = /^(\d{4}-\d\d-\d\d)(?:[T ](\d\d:\d\d)(?::\d\d)?)?$/.exec(String(v ?? "").trim()), s = m ? `${m[1]}T${m[2] ? m[2] + ":00" : "23:59:59"}` : "";
	return Number.isNaN(Date.parse(s)) ? "" : s;
};

/** Чому від блока нічого не видно, коли справа не в порожніх полях (підказка в адмінці); "" — сказати нічого. */
export function blockWhy({ _type, values: v = {} }) {
	if (_type === "marketing_countdown") return !untilOf(v.until) ? "не вказано, до якого часу відлік" : Date.parse(untilOf(v.until)) <= Date.now() ? "час вийшов: на сайті його вже не видно" : "";
	if (_type === "marketing_popup" && v.delay === "link" && !String(v.anchor_id ?? "").trim()) return "відкривається лише за посиланням, а «ID секції» не вказано";
	return "";
}

export function moreBlocks(t) {
	const { esc, has, lines, paras, brText, imgSrc, imgTag, altOf, srcsetOf, tableRows, T, H, icon, lang } = t;
	const text = (v) => esc(String(v).trim());
	const some = (tag, cls, v) => (has(v) ? `<${tag}${cls ? ` class="${cls}"` : ""}>${brText(v)}</${tag}>` : "");
	const head = (v) => {
		const h = [has(v.headline) ? text(v.headline) : "", has(v.subheadline) ? `<span class="muted">${text(v.subheadline)}</span>` : ""].filter(Boolean).join(" ");
		return h || has(v.eyebrow) ? `<header class="head">${some("p", "eyebrow", v.eyebrow)}${h ? `<h2 class="heading">${h}</h2>` : ""}</header>` : "";
	};
	const arrow = () => icon("arrow-right").replace("<svg", '<svg class="arrow"');
	const button = (label, url, cls = "btn") => (has(label) ? `<a class="${cls}" href="${has(url) ? text(url) : "#"}">${text(label)}</a>` : "");
	const more = (label, url) => (has(label) ? `<a class="link" href="${has(url) ? text(url) : "#"}">${text(label)} ${arrow()}</a>` : "");
	/** Фото з усіма копіями: браузер бере найменшу достатню. sizes — яку частину екрана воно займає. */
	const photo = (v, alt, sizes, cls = "", first = false) => { const set = srcsetOf(imgSrc(v)); return imgTag(v, alt, `${set ? ` srcset="${esc(set)}" sizes="${sizes}"` : ""}${cls ? ` class="${cls}"` : ""}`, undefined, first); };
	/** Номер вкладок чи позначок на сторінці: з них складаються id, тож двох однакових бути не може. */
	const nth = (ctx) => (ctx.blockNo = (ctx.blockNo || 0) + 1);
	const rail = (kind, items, { cls = "", dots = 0, auto = 0, label = "" } = {}) => `<div class="rail rail--${kind}" data-rail${auto ? ` data-auto="${auto}"` : ""} role="group"${has(label) ? ` aria-label="${text(label)}"` : ""}>
<ul class="rail__track${cls}" data-rail-track role="list" tabindex="0">${items}</ul>
<div class="rail__nav" data-rail-nav hidden><button type="button" class="rail__btn" data-rail-prev aria-label="${H("railPrev")}">${icon("prev")}</button>${dots ? `<span class="rail__dots">${Array.from({ length: dots }, (_, i) => `<button type="button" class="rail__dot" data-rail-dot aria-label="${H("slideNumber", { n: i + 1 })}"></button>`).join("")}</span>` : ""}${auto ? `<button type="button" class="rail__btn rail__pause" data-rail-pause aria-pressed="false" aria-label="${H("slidePause")}">${icon("pause")}</button>` : ""}<button type="button" class="rail__btn" data-rail-next aria-label="${H("railNext")}">${icon("next")}</button></div>
</div>`;
	/** Вкладки: list — [назва, вміст]. Одна — без перемикача. */
	const tabs = (list, ctx, label) => {
		if (list.length < 2) return list.map(([, html]) => html).join("");
		const id = "tab-" + nth(ctx);
		return `<div class="tabs" data-tabs><div class="tabs__list" role="tablist"${has(label) ? ` aria-label="${text(label)}"` : ""}>${list.map(([name], i) => `<button type="button" class="tabs__tab" role="tab" data-tab id="${id}-${i + 1}" aria-controls="${id}-${i + 1}-panel" aria-selected="${!i}"${i ? ' tabindex="-1"' : ""}>${text(name)}</button>`).join("")}</div>
${list.map(([, html], i) => `<div class="tabs__panel" role="tabpanel" id="${id}-${i + 1}-panel" aria-labelledby="${id}-${i + 1}" tabindex="0"${i ? " hidden" : ""}>${html}</div>`).join("\n")}</div>`;
	};
	const since = (p) => Date.parse(p.published || p.updated || "") || 0;
	/** Товари добірки: source — що саме, категорія — з якої. */
	function goodsOf({ source, category_slug }, limit) {
		const all = t.shopProducts(category_slug), fits = { sale: (p) => t.saleOf(p) > 0, badge: (p) => has(p.badge) }[source];
		const list = fits ? all.filter(fits) : source === "new" ? [...all].sort((a, b) => since(b) - since(a)) : all;
		return list.slice(0, limit);
	}

	return {
		marketing_slider(v, ctx, b) {
			const list = (v.slides || []).filter((s) => has(s.title) || has(s.text) || imgSrc(s.image)), top = !!b && ctx?.page?.blocks?.[0] === b;
			if (!list.length) return "";
			const slides = list.map((s, i) => `<li class="slide bg-dark">${photo(s.image, "", "100vw", "slide__bg", top && !i)}<div class="wrap slide__in">${some("p", "eyebrow", s.eyebrow)}${some("h2", "display d2", s.title)}${some("p", "body", s.text)}${button(s.button_label, s.button_url)}</div></li>`).join("");
			return `<section class="panel sec slider${v.height === "low" || v.height === "tall" ? " slider--" + v.height : ""}">${rail("slides", slides, { dots: list.length, auto: list.length > 1 ? within(v.interval, 3, 60, 0) : 0, label: list[0].title })}</section>`;
		},
		marketing_tiles(v) {
			const list = (v.tiles || []).filter((x) => has(x.title) || imgSrc(x.image)), cols = within(v.columns, 2, 4, 3);
			if (!list.length) return "";
			return `<section class="wrap sec">${head(v)}<ul class="grid tiles" role="list" style="--cols: ${cols}">${list.map((x) => {
				const name = has(x.title) ? text(x.title) : "", size = ["wide", "tall", "big"].includes(x.size) ? ` promo--${x.size}` : "", go = has(x.url) ? text(x.url) : "";
				return `<li class="promo bg-dark${size}">${photo(x.image, name ? "" : altOf(x.image), "(max-width: 640px) 100vw, 50vw", "promo__bg")}<div class="promo__in">${name ? `<h3 class="promo__title">${go ? `<a class="stretch" href="${go}">${name}</a>` : name}</h3>` : go ? `<a class="stretch" href="${go}" aria-label="${text(altOf(x.image, x.link_label || T("details")))}"></a>` : ""}${some("p", "text", x.text)}${go && has(x.link_label) ? `<span class="link">${text(x.link_label)} ${arrow()}</span>` : ""}</div></li>`;
			}).join("")}</ul></section>`;
		},
		shop_carousel(v, ctx) {
			const cards = t.goodsCards(goodsOf(v, within(v.limit, 1, 24, 12)), ctx);
			return cards && `<section class="wrap sec">${head(v)}${rail("goods", cards, { cls: " grid--tiles", label: v.headline })}${has(v.link_label) ? `<p class="rail__more">${more(v.link_label, v.link_url)}</p>` : ""}</section>`;
		},
		shop_tabs(v, ctx) {
			const list = (v.tabs || []).map((x) => [has(x.title) ? x.title : t.findCategory(x.category_slug)?.title || T("allProducts"), t.goodsCards(goodsOf(x, within(v.limit, 1, 24, 8)), ctx)]).filter(([, cards]) => cards);
			return list.length ? `<section class="wrap sec">${head(v)}${tabs(list.map(([name, cards]) => [name, `<ul class="grid grid--tiles" role="list" style="--cols: 4">${cards}</ul>`]), ctx, v.headline)}</section>` : "";
		},
		marketing_countdown(v, ctx) {
			const until = untilOf(v.until), pic = imgSrc(v.image);
			if (!until || (!has(v.done_text) && Date.parse(until) <= Date.now())) return "";
			const still = ctx?.dir == null, left = Math.max(0, Math.floor((Date.parse(until) - Date.now()) / 1000)); // у перегляді адмінки скриптів немає: показуємо, скільки лишилося зараз
			const now = { day: Math.floor(left / 86400), hour: Math.floor(left / 3600) % 24, minute: Math.floor(left / 60) % 60, second: left % 60 };
			const unit = (u) => { try { return new Intl.NumberFormat(lang(), { style: "unit", unit: u, unitDisplay: "long" }).formatToParts(still ? now[u] : 0).find((x) => x.type === "unit").value; } catch { return ""; } };
			return `<section class="panel sec countdown ${v.tone === "soft" && !pic ? "bg-soft" : "bg-dark"}${pic ? " cover" : ""}">${pic ? `<div class="cover-bg">${photo(v.image, "", "100vw")}</div>` : ""}<div class="wrap panel-body countdown__in"><div>${some("p", "eyebrow", v.eyebrow)}${some("h2", "heading", v.headline)}${some("p", "body", v.body)}</div>
<div class="countdown__side"><div class="count" data-countdown="${until}" role="timer">${["day", "hour", "minute", "second"].map((u) => `<div class="count__cell"><b data-n="${u}">${still ? String(now[u]).padStart(2, "0") : "–"}</b><span data-u="${u}">${esc(unit(u))}</span></div>`).join("")}</div>${has(v.done_text) ? `<p class="lead" data-count-done hidden>${brText(v.done_text)}</p>` : ""}${button(v.button_label, v.button_url)}</div></div></section>`;
		},
		marketing_before_after(v) {
			const list = (v.pairs || []).filter((x) => imgSrc(x.before) && imgSrc(x.after)), shape = own(RATIO, v.ratio) || "ratio-4x3";
			const was = has(v.before_label) ? text(v.before_label) : H("photoBefore"), now = has(v.after_label) ? text(v.after_label) : H("photoAfter"), sizes = list.length > 1 ? "(max-width: 960px) 100vw, 50vw" : "(max-width: 960px) 100vw, 960px";
			if (!list.length) return "";
			return `<section class="wrap sec">${head(v)}<div class="${list.length > 1 ? "grid ba-grid" : "w-lg ba-one"}"${list.length > 1 ? "" : ` style="--r: ${{ "16x9": 1.778, "1x1": 1, "4x5": 0.8 }[v.ratio] || 1.333}"`}>${list.map((x) => `<figure class="ba"><div class="media ${shape} ba__box" data-before-after>${photo(x.after, altOf(x.after, has(x.title) ? `${x.title}: ${T("photoAfter")}` : T("photoAfter")), sizes)}${photo(x.before, altOf(x.before, has(x.title) ? `${x.title}: ${T("photoBefore")}` : T("photoBefore")), sizes, "ba__top")}<span class="ba__tag">${was}</span><span class="ba__tag ba__tag--now">${now}</span><input class="ba__range" type="range" min="0" max="100" value="50" aria-label="${H("compareHandle")}"><span class="ba__line" aria-hidden="true"><span class="ba__knob">${icon("prev")}${icon("next")}</span></span></div>${some("figcaption", "text", x.title)}</figure>`).join("")}</div></section>`;
		},
		shop_look(v, ctx) {
			if (!imgSrc(v.image)) return "";
			const name = "look-" + nth(ctx), pic = t.sizedImg(imgSrc(v.image)); // --r — форма фото: вертикальне не має бути вищим за екран
			const spots = (v.points || []).map((x) => ({ x, p: has(x.product_slug) ? t.findProduct(x.product_slug) : null })).filter(({ x, p }) => p || (!has(x.product_slug) && (has(x.title) || has(x.text))));
			return `<section class="wrap sec">${head(v)}<div class="look" data-look${pic.width && pic.height ? ` style="--r: ${(pic.width / pic.height).toFixed(3)}"` : ""}>${photo(v.image, altOf(v.image, v.headline), "(max-width: 1280px) 100vw, 1280px", "look__photo")}${spots.map(({ x, p }) => {
				const title = has(x.title) ? x.title : p?.title || lines(x.text)[0], left = within(x.x, 2, 98, 50), top = within(x.y, 3, 97, 50), url = p ? esc(t.itemPath("products", p)) : "";
				return `<details class="look__spot${top > 50 ? " look__spot--low" : ""}" name="${name}" style="--x: ${left}%; --y: ${top}%"><summary aria-label="${text(title)}"><span class="look__dot"></span></summary><div class="look__card">${p ? `<a class="look__pic" href="${url}" tabindex="-1" aria-hidden="true">${imgTag(p.image, "", "", "sm")}</a>` : ""}<div class="look__info"><p class="title">${p ? `<a href="${url}">${text(title)}</a>` : text(title)}</p>${p ? `<div class="price">${t.priceHTML(p)}</div>` : ""}${has(x.title) || p ? some("p", "text", x.text) : some("p", "text", lines(x.text).slice(1).join("\n"))}${p ? t.cartButton(p, "", "btn btn--sm") : ""}</div></div></details>`;
			}).join("")}</div></section>`;
		},
		marketing_tabs(v, ctx) {
			const list = (v.tabs || []).filter((x) => has(x.title)).map((x) => {
				const points = lines(x.points), words = paras(x.body).map((p) => `<p class="body">${brText(p)}</p>`).join("") + (points.length ? `<ul class="checks" role="list">${points.map((p) => `<li><span class="dot dot--sm" aria-hidden="true">${icon("tick")}</span>${esc(p)}</li>`).join("")}</ul>` : "") + more(x.link_label, x.link_url);
				const pic = imgSrc(x.image) ? `<figure class="media ratio-4x3">${photo(x.image, altOf(x.image, x.title), "(max-width: 960px) 100vw, 50vw")}</figure>` : "";
				return [x.title, pic && words ? `<div class="split"><div>${words}</div>${pic}</div>` : pic || (words && `<div class="w-prose">${words}</div>`)];
			}).filter(([, html]) => html);
			return list.length ? `<section class="wrap sec">${head(v)}${tabs(list, ctx, v.headline)}</section>` : "";
		},
		marketing_price_list(v) {
			const list = (v.groups || []).map((g) => [g.title, tableRows(g.rows).filter((r) => has(r[0]))]).filter(([, rows]) => rows.length);
			if (!list.length) return "";
			return `<section class="wrap sec">${head(v)}<div class="prices${v.columns === "2" && list.length > 1 ? " prices--two" : ""}">${list.map(([title, rows]) => `<div class="prices__group">${some("h3", "prices__title", title)}<ul role="list">${rows.map(([name, price, ...rest]) => `<li class="prices__row"><span class="prices__name">${esc(name)}</span>${has(price) ? `<span class="prices__dots" aria-hidden="true"></span><b class="prices__sum">${esc(price)}</b>` : ""}${rest.some(has) ? `<span class="text prices__note">${esc(rest.filter(has).join(", "))}</span>` : ""}</li>`).join("")}</ul></div>`).join("")}</div>${has(v.note) || has(v.cta_label) ? `<div class="prices__foot">${some("p", "text", v.note)}${button(v.cta_label, v.cta_url)}</div>` : ""}</section>`;
		},
		marketing_popup(v, ctx) {
			const byLink = v.delay === "link", id = [v.headline, v.body].map((x) => String(x ?? "").trim()).join("|");
			if ((!has(v.headline) && !has(v.body)) || (byLink && !has(v.anchor_id))) return ""; // за посиланням без «ID секції» вікна ніхто б не відкрив
			let key = 7; // інший текст — інше вікно: хто закрив минуле, побачить нове
			for (const c of id) key = (key * 31 + c.codePointAt(0)) >>> 0;
			const still = ctx?.dir == null; // перегляд в адмінці: скриптів немає, тож вікно одразу розкрите й стоїть серед блоків
			return `<dialog class="popup${still ? " popup--still" : ""}"${still ? " open" : ""} data-popup="${key.toString(36)}" data-root="/"${byLink ? "" : ` data-delay="${within(v.delay, 1, 600, 15)}" data-days="${within(v.days, 0, 365, 7)}"`} aria-label="${text(has(v.headline) ? v.headline : lines(v.body)[0])}"><button type="button" class="popup__close" data-popup-close aria-label="${H("close")}">×</button>${imgSrc(v.image) ? `<div class="popup__pic">${photo(v.image, altOf(v.image, ""), "(max-width: 520px) 100vw, 480px")}</div>` : ""}<div class="popup__in">${some("p", "eyebrow", v.eyebrow)}${some("h2", "display d4", v.headline)}${some("p", "body", v.body)}${button(v.button_label, v.button_url)}</div></dialog>`;
		},
	};
}

/* ---------- стилі ---------- */
export const MORE_CSS = `
@layer chrome {
  .rail { position: relative; }
  .rail__track { display: flex; gap: var(--gap); margin: 0; padding: 0; list-style: none; overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x mandatory; scrollbar-width: none; }
  .rail__track::-webkit-scrollbar { display: none; }
  .rail__track > li { flex: 0 0 calc((100% - (var(--n) - 1) * var(--gap)) / var(--n)); min-width: 0; scroll-snap-align: start; }
  @media (prefers-reduced-motion: no-preference) { .rail__track { scroll-behavior: smooth; } }
  .rail__nav[hidden] { display: none; }
  .rail__btn { display: grid; place-items: center; flex: none; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 999px; background: var(--color-surface); color: var(--color-text); box-shadow: 0 0 0 1px var(--color-border-strong); font-size: 20px; cursor: pointer; }
  .rail__btn:hover { background: var(--color-sunken); }
  .rail__btn[aria-disabled="true"] { opacity: .35; cursor: default; }
  .rail--goods { --n: 4; }
  .rail--goods .rail__track { margin: -6px; padding: 6px; scroll-padding-inline: 6px; }
  .rail--goods .rail__nav { display: flex; justify-content: center; gap: 10px; margin-block-start: 24px; }
  .rail--goods .rail__nav[hidden] { display: none; }
  .rail__more { margin: 24px 0 0; text-align: center; }
  @media (max-width: 960px) { .rail--goods { --n: 3; } }
  @media (max-width: 640px) { .rail--goods { --n: 2.15; } .rail--goods .rail__track { --gap: 14px; } }
  .rail--slides { --n: 1; --gap: 0px; }
  .slide { position: relative; isolation: isolate; display: grid; align-items: center; min-height: clamp(400px, 44vw, 600px); }
  .slider--low .slide { min-height: clamp(300px, 30vw, 400px); }
  .slider--tall .slide { min-height: max(460px, 100svh - 110px); }
  .slide__bg { position: absolute; inset: 0; z-index: -2; width: 100%; max-width: none; height: 100%; object-fit: cover; }
  .slide:has(> .slide__bg)::before { content: ""; position: absolute; inset: 0; z-index: -1; background: linear-gradient(90deg, #0f0e0dd9, #0f0e0d99 45%, #0f0e0d33 85%); }
  .slide__in { padding-block: 56px 88px; }
  .slide__in > * { max-width: 640px; }
  .slide__in .display, .countdown__in .heading { margin-inline: 0; text-align: start; }
  .slide__in .body { max-width: 46ch; color: #ffffffd9; }
  .slide__in .eyebrow { margin-block-end: 14px; color: #ffffffd9; }
  .slide__in .btn { width: fit-content; margin-block-start: 28px; }
  .rail--slides .rail__nav { position: absolute; z-index: 2; inset-inline: 0; inset-block-end: 20px; display: flex; align-items: center; justify-content: center; gap: 10px; width: fit-content; margin-inline: auto; }
  .rail--slides .rail__nav[hidden] { display: none; }
  .rail--slides .rail__btn { background: #ffffff29; color: #fff; box-shadow: none; }
  .rail--slides .rail__btn:hover { background: #ffffff47; }
  .rail__pause[aria-pressed="true"] { opacity: .5; }
  .rail__dots { display: flex; }
  .rail__dot { display: grid; place-items: center; width: 24px; height: 44px; padding: 0; border: 0; background: none; cursor: pointer; }
  .rail__dot::before { content: ""; width: 8px; height: 8px; border-radius: 999px; background: #ffffff80; transition: width var(--transition-base), background-color var(--transition-base); }
  .rail__dot[aria-current="true"]::before { width: 20px; background: #fff; }
  @media (max-width: 640px) { .slide { align-items: end; } .slide:has(> .slide__bg)::before { background: linear-gradient(#0f0e0d33, #0f0e0da6 45%, #0f0e0de6); } .slide__in { padding-block: 120px 84px; } }

  .tiles { grid-auto-rows: minmax(260px, auto); grid-auto-flow: dense; }
  .promo { position: relative; isolation: isolate; display: flex; align-items: flex-end; min-height: 260px; overflow: hidden; border-radius: var(--radius-xl); }
  .promo--wide, .promo--big { grid-column: span 2; }
  .promo--tall, .promo--big { grid-row: span 2; }
  .promo__bg { position: absolute; inset: 0; z-index: -2; width: 100%; max-width: none; height: 100%; object-fit: cover; transition: scale var(--transition-base); }
  .promo:hover .promo__bg { scale: 1.03; }
  .promo:has(> .promo__bg):has(.promo__title)::before { content: ""; position: absolute; inset: 0; z-index: -1; background: linear-gradient(#0f0e0d0d, #0f0e0d73 50%, #0f0e0de0); }
  .promo__in { display: grid; gap: 8px; padding: clamp(20px, 2.4vw, 32px); }
  .promo__title { margin: 0; font-family: var(--font-display); font-size: clamp(22px, 2.2vw, 30px); font-weight: var(--font-weight-display); line-height: 1.12; text-wrap: balance; }
  .promo--big .promo__title { font-size: clamp(26px, 3.2vw, 42px); }
  .promo .text { margin: 0; color: #ffffffd9; }
  .promo .link { margin-block-start: 4px; }
  .promo .stretch::after { z-index: 1; }
  .promo:has(.stretch:focus-visible) { outline: 2px solid var(--color-text); outline-offset: 3px; }
  @media (max-width: 640px) { .tiles { grid-auto-rows: auto; } .promo--wide, .promo--big { grid-column: auto; } .promo--tall, .promo--big { grid-row: auto; min-height: 340px; } }

  .tabs__list { display: flex; gap: 6px; width: fit-content; max-width: 100%; margin: 0 auto 28px; padding: 5px; overflow-x: auto; scrollbar-width: none; border-radius: 999px; background: var(--color-sunken); }
  .tabs__list::-webkit-scrollbar { display: none; }
  .tabs__tab { flex: none; min-height: 44px; padding: 8px 20px; border: 0; border-radius: 999px; background: none; color: var(--color-text-secondary); font: inherit; font-size: var(--fs-sm, 14px); font-weight: 500; white-space: nowrap; cursor: pointer; }
  .tabs__tab:hover { color: var(--color-text); }
  .tabs__tab:focus-visible { outline-offset: -2px; }
  .tabs__tab[aria-selected="true"] { background: var(--color-surface); color: var(--color-text); box-shadow: var(--shadow-card); }
  .tabs__panel[hidden] { display: none; }

  .countdown[hidden] { display: none; }
  .countdown__in { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 32px 56px; padding-block: clamp(40px, 5vw, 72px); }
  .countdown__in > * { flex: 1 1 340px; }
  .countdown__side { display: grid; justify-items: start; gap: 24px; }
  .countdown__side .lead { margin: 0; color: inherit; }
  .count { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; width: 100%; max-width: 460px; }
  .count[hidden] { display: none; }
  .count__cell { display: grid; justify-items: center; gap: 4px; padding: 16px 4px 12px; border-radius: var(--radius-lg); background: color-mix(in srgb, currentColor 10%, transparent); }
  .count__cell b { font-size: clamp(28px, 3.6vw, 44px); font-weight: 600; line-height: 1; font-variant-numeric: tabular-nums; }
  .count__cell span { font-size: var(--fs-xs, 12px); }

  .ba-grid { --cols: 2; }
  .ba { margin: 0; }
  .ba-one .ba { max-width: max(420px, 80vh * var(--r)); margin-inline: auto; }
  .ba figcaption { margin-block-start: 12px; }
  .ba__box { --at: 50%; touch-action: pan-y; cursor: ew-resize; user-select: none; }
  .ba__box img { position: absolute; inset: 0; pointer-events: none; }
  .ba__box .ba__top { clip-path: inset(0 calc(100% - var(--at)) 0 0); }
  .ba__tag { position: absolute; z-index: 1; inset-block-start: 14px; left: 14px; padding: 5px 12px; border-radius: 999px; background: #0f0e0db3; color: #fff; font-size: var(--fs-xs, 12px); font-weight: 500; pointer-events: none; }
  .ba__tag--now { left: auto; right: 14px; }
  .ba__range { position: absolute; z-index: 2; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; pointer-events: none; }
  .ba__line { position: absolute; z-index: 1; inset-block: 0; left: var(--at); width: 2px; translate: -1px 0; background: #fff; box-shadow: 0 0 6px #0006; pointer-events: none; }
  .ba__knob { position: absolute; inset-block-start: 50%; left: 50%; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; translate: -50% -50%; border-radius: 999px; background: #fff; color: #141312; box-shadow: 0 2px 10px #0006; font-size: 15px; }
  .ba__range:focus-visible + .ba__line .ba__knob { outline: 3px solid var(--color-brand); outline-offset: 2px; }

  .look { position: relative; max-width: max(420px, 88vh * var(--r, 99)); margin-inline: auto; }
  .look__photo { width: 100%; height: auto; border-radius: var(--radius-media); }
  .look__spot summary { position: absolute; z-index: 1; left: var(--x); top: var(--y); display: grid; place-items: center; width: 44px; height: 44px; translate: -50% -50%; border-radius: 999px; list-style: none; cursor: pointer; }
  .look__spot summary::-webkit-details-marker { display: none; }
  .look__dot { position: relative; width: 26px; height: 26px; border: 8px solid #fff; border-radius: 999px; background: #141312; box-shadow: 0 2px 10px #0007; transition: scale var(--transition-fast); }
  .look__spot summary:hover .look__dot, .look__spot[open] .look__dot { scale: 1.2; }
  .look__dot::after { content: ""; position: absolute; inset: -8px; border-radius: inherit; box-shadow: 0 0 0 2px #fff; opacity: 0; }
  @media (prefers-reduced-motion: no-preference) { .look__spot:not([open]) .look__dot::after { animation: look-pulse 2.4s var(--ease-out) infinite; } }
  @keyframes look-pulse { 0% { opacity: .8; scale: 1; } 70%, 100% { opacity: 0; scale: 1.8; } }
  .look__card { position: absolute; z-index: 3; left: clamp(12px, calc(var(--x) - 150px), calc(100% - 312px)); top: calc(var(--y) + 28px); display: flex; gap: 14px; width: 300px; padding: 14px; border-radius: var(--radius-lg); background: var(--color-surface); color: var(--color-text); box-shadow: 0 12px 40px #0000004d, 0 0 0 1px var(--color-border); }
  .look__spot--low .look__card { top: auto; bottom: calc(100% - var(--y) + 28px); }
  .look__pic { flex: none; width: 76px; height: 92px; overflow: hidden; border-radius: 10px; background: var(--color-sunken); }
  .look__pic img { width: 100%; height: 100%; object-fit: cover; }
  .look__pic:not(:has(img)) { display: none; }
  .look__info { display: grid; align-content: start; justify-items: start; gap: 6px; min-width: 0; }
  .look__info > * { margin: 0; }
  @media (max-width: 640px) { .look__card, .look__spot--low .look__card { inset: auto 10px 10px; width: auto; } .look__spot--low .look__card { inset: 10px 10px auto; } }

  .prices { display: grid; gap: 40px 64px; max-width: 780px; margin-inline: auto; }
  .prices--two { grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); max-width: none; align-items: start; }
  .prices ul { margin: 0; padding: 0; list-style: none; }
  .prices__title { margin: 0 0 10px; font-size: 19px; font-weight: 600; line-height: 1.3; }
  .prices__row { display: grid; grid-template-columns: minmax(0, max-content) minmax(16px, 1fr) fit-content(45%); align-items: baseline; align-items: last baseline; gap: 2px 10px; padding-block: 11px; border-block-end: 1px solid var(--color-border); }
  .prices__name { overflow-wrap: anywhere; }
  .prices__name:only-child, .prices__note { grid-column: 1 / -1; }
  .prices__dots { border-block-end: 1px dotted var(--color-muted); }
  .prices__sum { text-align: end; font-weight: 600; font-variant-numeric: tabular-nums; }
  .prices__foot { display: grid; justify-items: center; gap: 20px; margin-block-start: 32px; text-align: center; }
  .prices__foot > * { margin: 0; }

  .popup { width: min(480px, 100vw - 32px); max-width: none; max-height: calc(100dvh - 32px); margin: auto; padding: 0; border: 0; border-radius: var(--radius-xl); overflow: auto; overscroll-behavior: contain; background: var(--color-surface); color: var(--color-text); box-shadow: 0 24px 80px #00000066; }
  .popup::backdrop { background: rgb(0 0 0 / .5); }
  .popup__close { position: absolute; z-index: 1; inset-block-start: 10px; inset-inline-end: 10px; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 999px; background: var(--color-surface); color: var(--color-text); box-shadow: 0 0 0 1px var(--color-border); font-size: 26px; line-height: 1; cursor: pointer; }
  .popup__close:hover { background: var(--color-sunken); }
  .popup__pic img { width: 100%; height: auto; max-height: 38dvh; object-fit: cover; }
  .popup__in { padding: 32px; text-align: center; }
  .popup__in:first-of-type { padding-block-start: 44px; }
  .popup__pic + .popup__in { padding-block-start: 28px; }
  .popup__in .body { margin-inline: auto; }
  .popup__in .btn { margin-block-start: 24px; }
  .popup--still { position: relative; inset: auto; margin-block: 40px; }
  @media (pointer: coarse) { html:has(.popup[open]:not(.popup--still)) { overflow: hidden; } }
}
`;

/* ---------- скрипти ---------- */
export const MORE_RUNTIME = [
	/* Ряд, що гортається: слайдер і карусель товарів. Пальцем гортається й без скрипту, він додає кнопки, крапки й саморух */
	{ when: /\sdata-rail(?=[\s=>])/, run: function rail({ $$ }) {
	$$("[data-rail]").forEach((box) => {
		const track = box.querySelector("[data-rail-track]"), nav = box.querySelector("[data-rail-nav]"), prev = nav.querySelector("[data-rail-prev]"), next = nav.querySelector("[data-rail-next]"), pause = nav.querySelector("[data-rail-pause]");
		const dots = $$("[data-rail-dot]", nav), loop = dots.length > 0, items = track.children, most = () => track.scrollWidth - track.clientWidth;
		const step = () => (items[1] ? items[1].offsetLeft - items[0].offsetLeft : track.clientWidth) || 1;
		// куди вже їде: друге швидке натискання рахує від цілі, а не з півдороги
		let aim = null, rest = 0;
		const go = (left) => { aim = left; track.scrollTo({ left }); };
		const sync = () => {
			const now = track.scrollLeft, end = most();
			nav.hidden = end < 8;
			if (!loop) { prev.setAttribute("aria-disabled", String(now < 8)); next.setAttribute("aria-disabled", String(now > end - 8)); }
			dots.forEach((d, i) => d.setAttribute("aria-current", String(i === Math.round(now / step()))));
		};
		const turn = (way) => {
			const now = aim ?? track.scrollLeft, end = most(), jump = Math.max(1, Math.floor((track.clientWidth + 4) / step())) * step();
			if (loop && way > 0 && now > end - 8) return go(0);
			if (loop && way < 0 && now < 8) return go(end);
			go(Math.min(end, Math.max(0, (Math.round(now / step()) * step()) + way * jump)));
		};
		let off = false;
		const stop = () => { off = true; if (pause) pause.setAttribute("aria-pressed", "true"); };
		prev.addEventListener("click", () => { stop(); turn(-1); });
		next.addEventListener("click", () => { stop(); turn(1); });
		dots.forEach((d, i) => d.addEventListener("click", () => { stop(); go(i * step()); }));
		track.addEventListener("scroll", () => { clearTimeout(rest); rest = setTimeout(() => { aim = null; }, 150); sync(); }, { passive: true });
		new ResizeObserver(sync).observe(track);
		sync();
		if (!pause) return;
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) return pause.remove(); // людина просила без руху
		let seen = false, over = false;
		new IntersectionObserver(([x]) => { seen = x.isIntersecting; }, { threshold: 0.4 }).observe(box);
		box.addEventListener("pointerenter", (e) => { over = e.pointerType === "mouse"; });
		box.addEventListener("pointerleave", () => { over = false; });
		track.addEventListener("pointerdown", stop);
		pause.addEventListener("click", () => { off = !off; pause.setAttribute("aria-pressed", String(off)); });
		setInterval(() => { if (!off && seen && !over && !document.hidden && !track.matches(":focus-within")) turn(1); }, Number(box.dataset.auto) * 1000);
	});
	} },
	{ when: /\sdata-tabs(?=[\s=>])/, run: function tabs({ $$ }) {
	$$("[data-tabs]").forEach((box) => {
		const all = $$("[data-tab]", box);
		const open = (tab) => all.forEach((x) => {
			const on = x === tab;
			x.setAttribute("aria-selected", String(on));
			x.tabIndex = on ? 0 : -1;
			document.getElementById(x.getAttribute("aria-controls")).hidden = !on;
		});
		all.forEach((tab, i) => {
			tab.addEventListener("click", () => open(tab));
			tab.addEventListener("keydown", (e) => {
				const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
				if (to == null) return;
				e.preventDefault();
				const next = all[(to + all.length) % all.length];
				open(next);
				next.focus();
			});
		});
	});
	} },
	{ when: /\sdata-countdown=/, run: function countdownBlock({ $$, root }) {
	const unit = (n, u) => { try { return new Intl.NumberFormat(root.lang, { style: "unit", unit: u, unitDisplay: "long" }).formatToParts(n).find((x) => x.type === "unit").value; } catch (e) { return ""; } };
	const tick = () => $$("[data-countdown]:not([hidden])").forEach((box) => {
		const s = Math.floor((Date.parse(box.dataset.countdown) - Date.now()) / 1000);
		if (!(s > 0)) {
			const done = box.parentElement.querySelector("[data-count-done]");
			box.hidden = true;
			if (done) done.hidden = false; else box.closest("section").hidden = true;
			return;
		}
		const left = { day: Math.floor(s / 86400), hour: Math.floor(s / 3600) % 24, minute: Math.floor(s / 60) % 60, second: s % 60 };
		for (const u in left) {
			const n = box.querySelector('[data-n="' + u + '"]'), text = String(left[u]).padStart(2, "0");
			if (n.textContent === text && n.dataset.on) continue;
			n.dataset.on = "1";
			n.textContent = text;
			const name = unit(left[u], u);
			if (name) box.querySelector('[data-u="' + u + '"]').textContent = name;
		}
	});
	tick();
	setInterval(tick, 1000);
	} },
	/* «До і після»: тягнути можна будь-де на фото, з клавіатури — стрілками (повзунок під фото) */
	{ when: /\sdata-before-after(?=[\s=>])/, run: function beforeAfter({ $$ }) {
	$$("[data-before-after]").forEach((box) => {
		const range = box.querySelector("input"), set = (v) => { range.value = v; box.style.setProperty("--at", range.value + "%"); };
		const move = (e) => { const r = box.getBoundingClientRect(); set(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100))); };
		range.addEventListener("input", () => set(range.value));
		box.addEventListener("pointerdown", (e) => { if (e.button) return; box.setPointerCapture(e.pointerId); move(e); });
		box.addEventListener("pointermove", (e) => { if (box.hasPointerCapture(e.pointerId)) move(e); });
	});
	} },
	/* Фото з позначками: розкриває браузер (details), скрипт закриває — натисканням поруч і клавішею Esc */
	{ when: /\sdata-look(?=[\s=>])/, run: function look({ $$ }) {
	const close = (but) => $$("[data-look] details[open]").forEach((d) => { if (d !== but) d.open = false; });
	document.addEventListener("click", (e) => close(e.target.closest("[data-look] details")));
	document.addEventListener("keydown", (e) => {
		const d = e.key === "Escape" && document.querySelector("[data-look] details[open]");
		if (!d) return;
		if (d.contains(document.activeElement)) d.querySelector("summary").focus();
		close();
	});
	} },
	/* Спливне вікно: саме — раз на стільки-то днів, не в кошику, не поверх іншого вікна чи питання про cookie і не посеред набору тексту; за посиланням #id — щоразу */
	{ when: /\sdata-popup=/, run: function popup({ $$ }) {
	$$("dialog[data-popup]").forEach((d) => {
		const L = d.dataset, key = "site-popup:" + new URL(L.root, location.href).pathname + L.popup;
		const show = () => { if (!d.open) d.showModal(); };
		const mine = (url) => {
			let at = url.hash.slice(1);
			// «#%E0» — не адреса, але й не помилка
			try { at = decodeURIComponent(at); } catch (e) {}
			return d.id && at === d.id && url.pathname === location.pathname;
		};
		d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-popup-close], a[href]")) d.close(); });
		document.addEventListener("click", (e) => {
			const a = e.target.closest("a[href]");
			if (!a || !mine(a)) return;
			e.preventDefault();
			$$("dialog[open]").forEach((x) => x !== d && x.close());
			show();
		});
		if (mine(location)) return show();
		if (!L.delay || document.querySelector("[data-cart]")) return;
		let last = 0;
		try { last = Number(localStorage.getItem(key)) || 0; } catch (e) {}
		if (last && Date.now() - last < Number(L.days) * 864e5) return;
		const later = (ms) => setTimeout(() => {
			const busy = document.hidden || document.querySelector("dialog[open], .lightbox:not([hidden]), .cookie-banner:not([hidden])") || document.activeElement?.matches('input:not([type="range"], [type="checkbox"], [type="radio"]), textarea, select');
			if (busy) return later(3000);
			show();
			try { localStorage.setItem(key, String(Date.now())); } catch (e) {}
		}, ms);
		later(Number(L.delay) * 1000);
	});
	} },
];
