/*
 * launch.js — перевірка «Готово до запуску» (#/launch): чужі й незаповнені тексти, фото та їхні описи, адреси-зразки, телефон, кнопки без адреси, магазин.
 * Дивиться лише на те, що побачить покупець: опубліковані записи, меню, тему й налаштування. Нічого не виправляє, веде туди, де виправити.
 * Підвантажується з index.html (loadLaunch); спільне приходить через ctx. Нічого від конкретного сайту тут не зашито:
 * мова — site.lang (чужу впізнає за абеткою й службовими словами, WORDS), зразки — тексти шаблонів із components.json і заготовки starter.json, чужі назви — решта сайтів зі списку.
 * Український текст про інше сама не впізнає: для цього власник вписує «Чужі слова» (D.admin.launchWords).
 * key — за чим памʼятається «Так і треба»: без кількості й назв, інакше позначка злетить, щойно зміниться один товар.
 * level: "error" — заважає запуску, "warn" — варто перевірити, "ok" — перевірено. Позначене «Так і треба» — D.admin.launchOk (ключі).
 */
import { badHost, defaultTexts, deliveryType, esc, has, htmlToText, imgSrc, isCodPay, isDefaultText, live, lines } from "./generator.js";

const AREAS = [["text", "Тексти"], ["photo", "Фото"], ["contact", "Контакти"], ["link", "Кнопки й посилання"], ["shop", "Магазин і замовлення"], ["base", "Основне"]];
const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const cut = (s, n = 60) => { const t = String(s).replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
/** Обовʼязкові сторінки магазину: власник називає їх по-своєму, тож упізнаємо за адресою й назвою. */
const LEGAL = {
	offer: /(?<!\p{L})oferta|оферт|публічн\p{L}* (?:договір|пропозиц)|(?<!\p{L})terms(?!\p{L})|umovy-(?:prodazhu|korystuvannia)|умови (?:продажу|користування)|regulamin|(?<!\p{L})agb(?!\p{L})/iu,
	returns: /povern|obmin|vozvrat|return|refund|zwrot|widerruf|r(?:ü|ue)ckgabe|повернен|обмін|возврат|обмен/iu,
};
const legalIs = (p, re) => re.test(`${p.slug || ""} ${p.title || ""}`);
/** Чи це та сама обовʼязкова сторінка, хоч і названа інакше. */
export const sameLegal = (a, b) => Object.values(LEGAL).some((re) => legalIs(a, re) && legalIs(b, re));
const digits = (s) => String(s ?? "").replace(/\D/g, "");
/** «перше, друге, третє і ще 4» */
const some = (list, n = 3) => list.slice(0, n).join(", ") + (list.length > n ? ` і ще ${list.length - n}` : "");

/* ---------- чужа мова ---------- */
/** Слова, які на сайті будь-якою мовою пишуть латиницею. */
const COMMON = /^(e-?mail|telegram|instagram|facebook|viber|whatsapp|tiktok|youtube|linkedin|github|google|maps|cookie|cookies|faq|vip|vin|oem|sms|api|online|blog|usb|led|pdf|iphone|android)$/i;
/** Службові слова англійської: з ними це вже речення, а не назва марки чи моделі («A 180» — модель). */
const GLUE = /(?:^|[^\p{L}])(?:the|an?(?!\s*\d)|and|or|to|of|for|with|your|you|we|our|is|are|be|in|on|at|from|what|how|every|that|it)(?=$|[^\p{L}])/iu;
/** Службові слова мов із латиницею: за ними видно, якою з них написано речення. Слово, яке є і в мові сайту, чужим не рахується. */
const WORDS = Object.fromEntries(Object.entries({
	en: "a an the and or of to in on at is are be was do i it you we your our for with from this that what how not all as by if can will have has",
	pl: "i w z o a na do to się jest są nie dla oraz lub od po za czy jak ale że przez przy twój nasz nasze jako już tylko może ten tym",
	de: "der die das den dem des ein eine einen und oder ist sind war nicht mit für von zu zum zur auf im in an am bei wie was wir sie ihr ihre unser unsere auch nur aus nach",
}).map(([l, s]) => [l, new Set(s.split(" "))]));
/** Літери, яких немає в решти двох мов. */
const LETTERS = { pl: /[ąćęłńśźż]/i, de: /[äöüß]/i };
/** Чи пише мова кирилицею: uk, ru, bg… */
const cyrillic = (lang) => { try { return new Intl.Locale(lang).maximize().script === "Cyrl"; } catch { return false; } };
/** Чужість рядка: 2 — речення чужою мовою, 1 — окремі слова, 0 — своя мова або назва. */
function foreign(text, lang) {
	const t = String(text).replace(/https?:\/\/\S+|\S*@\S+|\{\w+\}/g, " "), cyr = t.match(/[\u0400-\u04ff]{2,}/g) || [];
	if (!cyrillic(lang)) {
		if (cyr.length) return cyr.length >= 3 ? 2 : 1;
		const own = WORDS[lang], all = [...new Set(t.toLowerCase().match(/\p{L}+/gu) || [])];
		if (!own) return 0; // мови без списку: латиницю від латиниці не відрізнити
		const mine = all.filter((w) => own.has(w)).length + (LETTERS[lang] ? all.filter((w) => LETTERS[lang].test(w)).length : 0);
		const other = Math.max(...Object.keys(WORDS).filter((l) => l !== lang).map((l) => all.filter((w) => !own.has(w) && (WORDS[l].has(w) || LETTERS[l]?.test(w))).length));
		return other >= 2 && other > mine ? 2 : other && !mine && all.length > 1 ? 1 : 0;
	}
	const strange = { uk: /[ыэъё]/gi, ru: /[іїєґ]/gi }[lang];
	if (/[\u0400-\u04ff]/.test(t)) return strange && (t.match(strange) || []).length >= 2 ? 2 : 0;
	const words = (t.match(/[a-z][a-z'’-]{2,}/gi) || []).filter((w) => !COMMON.test(w));
	// без службових слів речення видно з малих літер: «Toyota, Lexus, Nissan, Mazda, Honda» — перелік марок
	return !words.length ? 0 : (words.length >= 2 && GLUE.test(t)) || (words.length >= 5 && words.filter((w) => /^[a-z]/.test(w)).length >= 3) ? 2 : 1;
}

/* ---------- незаповнене ---------- */
/** «- Телефон:» без нічого після двокрапки. */
const EMPTY_ITEM = /^\s*[-*•]\s+\**([\p{L}][\p{L}\p{M} ʼ'’/-]{1,40}):\**\s*$/u;
const FILLER = /[Ll]orem ipsum|LOREM IPSUM|dolor sit amet|\{\{\w+\}\}|(?:^|[^\p{L}])(?:TODO|FIXME|TBD)(?=$|[^\p{L}])/u;
/** Набір літер замість слова: шість і більше малих приголосних поспіль. Адреси й файли («xyzqwr.com») — не набір, а крапка в кінці речення не заважає. */
const GIBBERISH = /(?<![\p{L}\d.@/_-])(?:[bcdfghjklmnpqrstvwxz]{6,}|[бвгґджзклмнпрстфхцчшщ]{6,})(?![\p{L}\d@/_-]|\.[\p{L}\d])/u;
/** Назва поля замість його вмісту: «Заголовок», «Зразок тексту», а в запитаннях — «Запитання?», «Відповідь!». Довші зразки знаходить demoTexts. */
const STUB = /^(заголовок( (блоку|сайту|акції))?|підзаголовок|зразок (тексту|заголовка|фото)|headline|subheadline)[.!…]*$/i, STUB_QA = /^((запитання|питання)( \d+)?|відповідь|текст|зразок тексту|question|answer|text)[?!.…]*$/i;
const TEST_TITLE = /(?<![\p{L}\d])(?:тест|тестов(?:ий|а|е|і)|test|testing|копія)(?![\p{L}\d])/iu;

/** Слово поруч із номером, яке каже, що це телефон, а не код деталі. */
const PHONE_WORD = /(?<!\p{L})(?:тел(?!\p{L})|телеф|зателеф|моб|дзвон|дзвін|звон|phone|call|tel(?!\p{L})|telef|mobil|anruf|zadzwo|viber|вайбер|whats)/iu;
/** Години («09-00 - 18-00») й дати («01-02-2027») — теж цифри через дефіс. */
const TIMES = /(?<!\d)[0-2]?\d[-:. ][0-5]\d\s*[-–—]\s*[0-2]?\d[-:. ][0-5]\d(?!\d)|(?<!\d)[0-3]?\d[-./][01]?\d[-./](?:19|20)\d\d(?!\d)/g;
/** Телефони в тексті. Без «+» номер легко сплутати з кодом деталі: досить десяти цифр на сторінці, а в описі товару (goods) чи для неповного номера треба ще слова поруч. */
function phonesIn(text, goods) {
	return lines(text).flatMap((l) => (l.replace(TIMES, " | ").match(/(?<![\w-])(?:\+\d|0\d)[\d\s()-]{7,}\d(?![\w-])/g) || []).filter((n) => n[0] === "+" || PHONE_WORD.test(l) || (!goods && digits(n).length >= 10)));
}
/** Куди покупець може написати: пошта, месенджер або соцмережа з повідомленнями. */
const WRITE = /mailto:|(?<![\w-])(?:t|telegram|wa|m|ig)\.me\/[\w+]|api\.whatsapp\.com\/|(?<![\w-])(?:instagram|facebook)\.com\/\w|(?<![\w-])(?:viber|tg|whatsapp|signal|skype|fb-messenger):/i;

export default async function initLaunch(ctx) {
	const { D, C, S, AD, Sites, BT, CANCEL, ic, pick, bind, rerender, rerenderSoon, linkIssues, validateSite, siteText, siteBase, biz, dataKey, special, catOf, shopProducts, renderBlocks, crmUrl, mediaIn, mediaName, siteFields, fieldLabel, variantsOf, priceOf, sizeChartOf, paths, consentOn, contactUrl } = ctx;

	/* Тексти заготовки «Новий сайт», які треба замінити своїми: сторінки-чернетки й приклади записів. Не прочиталась — перевірка йде без неї. */
	const starter = new Set(), samples = new Set(), tables = new Set();
	/** Файли, які не прочиталися: без них про зразки сказати нічого. */
	let missed = [];
	/** Готова сторінка: зразок — лише рядок-підказка, решта тексту годиться й так. */
	const hints = (pages) => { for (const p of pages || []) for (const l of lines(p.body)) if (/^(Впишіть|Вкажіть|Опишіть|Перелічіть|Допишіть|Розкажіть) /.test(l)) starter.add(norm(l)); };
	async function read(file, none) {
		try {
			const r = await fetch(file, { cache: "no-cache" });
			if (r.ok) return await r.json();
			if (r.status !== 404) throw new Error(r.status);
		} catch (e) { missed.push(file); console.warn(file + ":", e.message); }
		return none;
	}
	async function loadSamples() {
		missed = [];
		const [j, kinds] = await Promise.all([read("starter.json", {}), read("kinds.json", [])]); // приклади видів магазинів — такі самі зразки
		const all = [j, ...kinds.map((k) => k.starter || {})], of = (k) => all.flatMap((x) => Object.values(x[k] || {}));
		hints(j.legal);
		for (const k of kinds) hints(k.kit?.pages);
		for (const p of of("pages")) if (p.status === "draft") for (const b of p.blocks || []) for (const l of lines(b.values?.body?.pt)) if (!/^\s*(#|[-*•]\s)/.test(l) && l.length >= 20) starter.add(norm(l));
		const ready = new Set(kinds.flatMap((k) => Object.values(k.kit?.charts || {})).flatMap(lines).map(norm)); // готові таблиці розмірів ставить «Наповнення»: вони годяться й так
		for (const x of [...of("products"), ...of("categories")]) {
			if (has(x.title)) samples.add(norm(x.title));
			if (has(x.description)) starter.add(norm(x.description));
			if (has(x.size_chart) && !lines(x.size_chart).every((l) => ready.has(norm(l)))) tables.add(norm(x.size_chart));
		}
	}
	await loadSamples();

	/** Демо-тексти з HTML блоків: на сайт вони потрапляють, коли шаблон скопіювали разом із ними. */
	let demo = null;
	function demoTexts() {
		if (demo) return demo;
		demo = new Set();
		for (const b of C.blocks) {
			const t = document.createElement("template");
			t.innerHTML = b.html;
			t.content.querySelectorAll("script, style, symbol").forEach((el) => el.remove());
			const w = document.createTreeWalker(t.content, NodeFilter.SHOW_TEXT);
			while (w.nextNode()) { const x = norm(w.currentNode.textContent); if (x.length >= 12 && x.split(" ").length >= 3) demo.add(x); }
		}
		return demo;
	}

	const pub = (arr) => live(arr || []).filter((x) => x.status === "published" && x.active !== false);
	const pageHref = (slug, it) => `#/content/${slug}/${it.id}`;

	/** Рядки, які бачить покупець, із полів блока: { text, kind }. kind: text — текст, label — напис на кнопці, name — назва чи імʼя, url, code. */
	function* fieldTexts(fields, o) {
		for (const f of fields || []) {
			const v = o?.[f.slug];
			if (f.type === "repeater") { for (const row of Array.isArray(v) ? v : []) yield* fieldTexts(f.subFields, row); continue; }
			const text = f.type === "portableText" ? v?.pt : v;
			if (typeof text !== "string" || !has(text) || ["select", "image", "boolean", "number", "datetime"].includes(f.type) || /^(anchor_id|css|js)$|_slug$/.test(f.slug)) continue;
			if (f.slug === "html" || f.slug === "embed_code") { yield { text: htmlToText(text), kind: "text" }; yield { text, kind: "code" }; continue; }
			yield { text, kind: /(^|_)(url|href|link)$/.test(f.slug) ? "url" : /_label$/.test(f.slug) ? "label" : /^(name|author|company|role)$/.test(f.slug) ? "name" : "text", qa: /^(question|answer)$/.test(f.slug), head: /^(headline|question)$/.test(f.slug) };
		}
	}
	/** Характеристики товару, які видно на сайті, розміри й позначка на фото. kind "spec" — марки, коди, кольори: мови в них не видно, а цифри — не телефон. Вибір зі списку — не текст. */
	const specs = (p) => [{ text: String(p.badge ?? ""), kind: "text" }, ...variantsOf(p).map((v) => ({ text: String(v.name), kind: "spec" })),
		...siteFields().filter((f) => f.site.place && (f.type === "string" || f.type === "text")).map((f) => ({ text: String(p[f.slug] ?? ""), kind: f.type === "text" && !f.site.role ? "text" : "spec" }))];
	/** Усі місця сайту: { key, where, href, goods, items: [{ text, kind, block }] }; goods — товар чи категорія. */
	function places() {
		const out = [], add = (key, where, href, items, goods = false) => out.push({ key, where, href, goods, items: items.filter((x) => has(x.text)) });
		const seo = (it) => [it.seo?.title, it.seo?.description].map((text) => ({ text, kind: "text" }));
		for (const p of pub(D.pages)) add(p.id, `Сторінка «${p.title || p.slug}»`, pageHref("pages", p), [
			...(special(p.slug) && p.slug !== paths().cart ? [] : [{ text: p.title, kind: "text" }]), ...seo(p), // назву службової сторінки видно лише в адмінці, а кошика — і на сайті: це його заголовок
			...(p.blocks || []).flatMap((b) => [...fieldTexts(BT[b._type]?.fields, b.values)].map((x) => ({ ...x, block: BT[b._type]?.label || b._type }))),
		]);
		for (const [slug, arr, one] of [["products", D.products, "Товар"], ["product_categories", D.categories, "Категорія"]])
			for (const it of pub(arr)) add(it.id, `${one} «${it.title || it.slug}»`, pageHref(slug, it), [{ text: it.title, kind: "name" }, { text: it.size_chart, kind: "table" }, { text: it.description, kind: "text" }, { text: it.imageAlt, kind: "text" }, ...seo(it), ...(it.faq || []).flatMap((f) => [f.q, f.a]).map((text) => ({ text, kind: "text", qa: true })), ...(slug === "products" ? specs(it) : [])], true);
		for (const m of D.menus) add("menu:" + m.name, `Меню «${m.label || m.name}»`, `#/menus/${m.name}`, (m.items || []).flatMap((i) => [i, ...(i.children || [])]).flatMap((i) => [{ text: i.label, kind: "name" }, { text: i.url, kind: "url" }]));
		const shown = new Set(mediaIn([pub(D.pages), pub(D.products), pub(D.categories)])); // опис і підпис фото, яке ніде не стоїть, покупець не прочитає
		add("photos", "Описи фото", "#/media", D.media.filter((m) => shown.has(m.src)).flatMap((m) => [m.alt, m.caption]).map((text) => ({ text, kind: "text" })));
		const t = D.theme || {};
		if (t.topbarEnabled) add("topbar", "Верхня смуга", "#/theme/header", [{ text: t.topbarText, kind: "text" }, { text: t.topbarAddress, kind: "name" }, { text: t.topbarEmail, kind: "url" }]);
		if (t.topbarEnabled) add("toplinks", "Верхня смуга", "#/theme/header", lines(t.topbarLinks).flatMap((l) => { const [label, url] = l.split("|").map((x) => x.trim()); return url ? [{ text: label, kind: "text" }, { text: url, kind: "url" }] : [{ text: label, kind: "url" }]; }));
		if (consentOn()) { const c = D.site.consent || {}; add("consent", "Банер cookie", "#/settings/analytics", [{ text: c.text, kind: "text" }, ...[c.policyLabel, c.decline, c.accept, c.settingsLabel].map((text) => ({ text, kind: "label" }))]); }
		add("site", "Назва і слоган сайту", "#/settings/general", [{ text: D.site.title, kind: "name" }, { text: D.site.tagline, kind: "text" }]);
		add("texts", "Написи сайту", "#/settings/texts", Object.values(D.site.texts || {}).map((text) => ({ text: String(text ?? ""), kind: "text" })));
		add("business", "Бізнес і локація", "#/settings/business", Object.entries(biz()).filter(([k, v]) => typeof v === "string" && k !== "type").map(([k, text]) => ({ text, kind: k === "description" ? "text" : "url" })));
		add("social", "Соцмережі", "#/settings/social", Object.values(D.site.social || {}).map((text) => ({ text, kind: "url" })));
		add("checkout", "Доставка й оплата", "#/settings/checkout", ["delivery", "payment"].flatMap((k) => (D.site.checkout?.[k] || []).filter((x) => x.enabled !== false)).flatMap((x) => [x.label, x.note]).map((text) => ({ text, kind: "text" })));
		return out;
	}

	/* ---------- перевірки ---------- */
	function launchCheck() {
		const out = [], X = places(), lang = D.site.lang || "uk", langName = { uk: "не українською", ru: "не російською", en: "не англійською", pl: "не польською", de: "не німецькою" }[lang] || "не мовою сайту";
		/** Одна перевірка: знайдене або, коли порожньо, рядок «перевірено». */
		const check = (area, okMsg, list) => (list.length ? list.forEach((x) => out.push({ area, key: x.msg, ...x })) : okMsg && out.push({ area, level: "ok", key: okMsg, msg: okMsg }));
		const quotes = (list) => some([...new Set(list.map((x) => `«${cut(x)}»`))]);
		const rows = (items) => items.flatMap((x) => (x.kind === "text" || x.kind === "label" ? lines(x.text).map((l) => ({ ...x, text: l })) : []));

		/* Тексти */
		const own = new Set([...D.pages, ...D.products, ...D.categories].map((x) => norm(x.title))); // зразки блоків робили з живого магазину: його назви там свої
		const isSample = (l) => (demoTexts().has(norm(l)) && !own.has(norm(l))) || starter.has(norm(l));
		check("text", missed.length ? "" : "Текстів-зразків із шаблонів немає", X.flatMap((p) => {
			const hit = p.items.flatMap((x) => x.kind === "url" || x.kind === "code" ? [] : x.kind === "table" ? (tables.has(norm(x.text)) ? lines(x.text).slice(0, 1) : []) // таблиця розмірів — зразок, доки в ній нічого не міняли: заголовок лишають і у своїй
				: lines(x.text).filter((l) => samples.has(norm(l)) || (x.kind !== "name" && x.kind !== "spec" && isSample(l))));
			return hit.length ? [{ level: "error", key: "sample:" + p.key, href: p.href, msg: `${p.where} — текст-зразок, а не ваш: ${quotes(hit)}` }] : [];
		}));
		if (missed.length) check("text", "", [{ level: "warn", key: "samples-off", href: "#/launch", msg: `Не прочитано ${missed.join(" і ")}: чи не лишилося в текстах прикладів із заготовки, не перевірено. Натисніть «Перевірити знову»` }]);
		check("text", "Усі тексти мовою сайту", X.flatMap((p) => {
			if (p.key === "texts" || p.key === "business") return []; // свої написи й назви власник вписує сам
			const hit = rows(p.items).filter((x) => !isSample(x.text) && !FILLER.test(x.text)).map((x) => ({ ...x, n: foreign(x.text, lang) })).filter((x) => x.n);
			const strong = hit.some((x) => x.n === 2), bad = strong ? hit : hit.filter((x) => x.kind === "label");
			if (!bad.length) return [];
			const blocks = [...new Set(bad.map((x) => x.block).filter(Boolean))];
			return [{ level: strong ? "error" : "warn", key: "lang:" + p.key, href: p.href, msg: `${p.where} — ${langName} (${bad.length}): ${quotes([...bad].sort((a, b) => b.n - a.n).map((x) => x.text))}${blocks.length ? `. Блоки: ${some(blocks, 6)}` : ""}` }];
		}));
		const typical = defaultTexts(lang), alien = Object.entries(D.site.texts || {}).filter(([k, v]) => k !== "priceFormat" && has(v) && v !== typical[k] && isDefaultText(k, v)).map(([, text]) => ({ text }));
		check("text", "", alien.length ? [{ level: alien.length >= 3 ? "error" : "warn", key: "lang:texts", href: "#/settings/texts", msg: `Написи сайту — ${langName} (${alien.length}): ${quotes(alien)}. «Повернути всі типові» внизу екрана поставить написи мовою сайту` }] : []);
		const others = Sites.list.filter((s) => dataKey(s.github) !== Sites.key).map((s) => Sites.name(s).trim())
			.filter((n) => n.length >= 5 && !norm(D.site.title).includes(norm(n)) && !norm(n).includes(norm(D.site.title)));
		check("text", others.length ? "Назв інших ваших сайтів у текстах немає" : "", X.flatMap((p) => others.filter((n) => p.items.some((x) => norm(x.text).includes(norm(n)))).map((n) => ({ level: "error", key: `other:${p.key}:${n}`, href: p.href, msg: `${p.where} — згадано інший ваш сайт «${n}»` }))));
		const words = lines(String(AD.launchWords || "").replace(/[,;]/g, "\n")).filter((w) => w.length >= 3);
		check("text", words.length ? `Чужих слів немає (${some(words)})` : "", X.flatMap((p) => words.flatMap((w) => {
			const re = new RegExp("(?<![\\p{L}\\d])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "iu"), hit = p.items.flatMap((x) => lines(x.text)).filter((l) => re.test(l));
			return hit.length ? [{ level: "error", key: `word:${p.key}:${norm(w)}`, href: p.href, msg: `${p.where} — чуже слово «${w}» (${hit.length}): ${quotes(hit)}` }] : [];
		})));
		check("text", "Незаповнених місць і заглушок немає", X.flatMap((p) => {
			const all = p.items.filter((x) => x.kind !== "url" && x.kind !== "code").flatMap((x) => lines(x.text)), stubs = p.items.filter((x) => (x.qa ? STUB_QA : STUB).test(x.text.trim())).map((x) => x.text);
			const blank = all.map((l) => EMPTY_ITEM.exec(l)?.[1]).filter(Boolean), junk = [...all.filter((l) => FILLER.test(l) || GIBBERISH.test(l) || l === "Новий підпункт"), ...stubs];
			return [...(blank.length ? [{ level: "error", key: "blank:" + p.key, href: p.href, msg: `${p.where} — не заповнено: ${quotes(blank.map((x) => x + ":"))}` }] : []),
				...(junk.length ? [{ level: "error", key: "junk:" + p.key, href: p.href, msg: `${p.where} — заглушка замість тексту: ${quotes(junk)}` }] : [])];
		}));
		const tests = [["pages", D.pages], ["products", D.products], ["product_categories", D.categories]].flatMap(([slug, arr]) => pub(arr).filter((x) => TEST_TITLE.test(x.title || "")).map((x) => ({ level: "warn", key: "test:" + x.id, href: pageHref(slug, x), msg: `«${x.title}» схоже на тестовий запис, а він опублікований` })));
		check("text", "Опублікованих тестових записів немає", tests);

		/* Фото */
		const issues = validateSite(), noPic = pub(D.categories).filter((c) => !has(c.image?.image ?? c.image));
		check("photo", "Усі фото, які показує сайт, на місці", issues.filter((x) => x.photo).map((x) => ({ level: "error", href: x.href, msg: x.msg })));
		check("photo", pub(D.categories).length ? "У кожної категорії є фото" : "", noPic.length ? [{ level: "warn", key: "cats-photo", href: "#/content/product_categories", msg: `Категорії без фото (${noPic.length}): ${some(noPic.map((c) => `«${c.title || c.slug}»`))}` }] : []);
		check("photo", "Фото на сторінках мають опис", pub(D.pages).flatMap((p) => {
			const box = document.createElement("template");
			box.innerHTML = renderBlocks(p.blocks || [], { prefix: "", scripts: new Set() });
			const bare = [...box.content.querySelectorAll("img")].filter((i) => !has(i.getAttribute("alt")) && !i.closest(".cover-bg, .avatar")).map((i) => i.getAttribute("src")); // тло й портрет біля імені описувати не треба
			const names = [...new Set(bare)].map((src) => { const m = D.media.find((x) => x.src === src || Object.values(x.sizes || {}).some((v) => v.src === src)); return m ? mediaName(m) : src; });
			return names.length ? [{ level: "warn", key: "alt:" + p.id, href: "#/media", msg: `Сторінка «${p.title || p.slug}» — фото без опису (${names.length}): ${some(names)}. Незрячі покупці й Google не дізнаються, що на них. Опис — «Альтернативний текст» у медіатеці` }] : [];
		}));

		/* Адреси-зразки й компʼютер розробника — у текстах і налаштуваннях; самі посилання перевіряє linkIssues */
		const cfg = [["URL сайту", D.site.url, "general"], ["Адреса API замовлень", D.site.orderApiUrl, "crm"], ["Адреса CRM", D.site.crmUrl, "crm"], ["Адреса довідника Нової Пошти", D.site.checkout?.npApiUrl, "checkout"], ["SEO", JSON.stringify(D.site.seo || {}), "seo"], ["Банер cookie", D.site.consent?.policyUrl, "analytics"]];
		check("link", "Адрес 127.0.0.1, localhost і example.com немає", [
			...X.flatMap((p) => { const hosts = [...new Set(p.items.filter((x) => x.kind !== "url" || p.key === "business" || p.key === "topbar").map((x) => badHost(x.text)).filter(Boolean))]; return hosts.length ? [{ level: "error", key: "host:" + p.key, href: p.href, msg: `${p.where} — адреса, якої покупець не відкриє: ${hosts.join(", ")}` }] : []; }),
			...cfg.filter(([, v]) => badHost(v)).map(([name, v, page]) => ({ level: "error", href: `#/settings/${page}`, msg: `${name} — адреса, якої покупець не відкриє: ${badHost(v)}` })),
		]);
		const links = linkIssues();
		check("link", "Кожна кнопка й кожне посилання ведуть на наявну сторінку", links.map((x) => ({ level: /а не на вашу сторінку$/.test(x.msg) ? "warn" : "error", href: x.href, msg: x.msg })));

		/* Контакти */
		const b = biz(), topPhone = D.theme?.topbarEnabled ? D.theme.topbarPhone : "";
		const urls = X.flatMap((p) => p.items.filter((x) => x.kind === "url").map((x) => ({ ...x, p }))), prose = X.filter((p) => p.key !== "texts").flatMap((p) => p.items.filter((x) => x.kind !== "url").map((x) => ({ ...x, p })));
		const mdTel = prose.flatMap((x) => [...x.text.matchAll(/\]\(tel:([^)\s]*)\)/g)].map((m) => ({ n: m[1], p: x.p })));
		const phones = [
			...(has(b.phone) ? [{ n: b.phone, p: { where: "Бізнес і локація", href: "#/settings/business" } }] : []), ...(has(topPhone) ? [{ n: topPhone, p: { where: "Верхня смуга", href: "#/theme/header" } }] : []),
			...urls.filter((x) => /^\s*tel:/i.test(x.text)).map((x) => ({ n: x.text.replace(/^\s*tel:/i, ""), p: x.p })), ...mdTel,
			...prose.filter((x) => x.kind !== "spec").flatMap((x) => (x.kind === "code" ? [...x.text.matchAll(/\btel:([+\d][\d\s()-]*)/gi)].map((m) => m[1]) : phonesIn(x.text, x.p.goods)).map((n) => ({ n, p: x.p }))),
		];
		const fake = (n) => { const d = digits(n); return d === digits(siteText("phoneExample")) || /(\d)\1{6}|1234567/.test(d) ? "номер-зразок" : d.length < 10 ? "номер неповний" : ""; };
		check("contact", phones.length ? "Телефон є, і номер справжній на вигляд" : "", [...new Map(phones.filter((x) => fake(x.n)).map((x) => [x.p.where + x.n, x])).values()].map((x) => ({ level: "error", href: x.p.href, msg: `${x.p.where} — ${fake(x.n)}: ${x.n.trim() || "порожньо"}` })));
		if (!phones.length) check("contact", "", [{ level: "error", href: "#/settings/business", msg: "Телефону на сайті немає ніде: ні в «Бізнес і локація», ні на сторінках, ні в меню" }]);
		else if (!has(b.phone)) check("contact", "", [{ level: "warn", href: "#/settings/business", msg: "Телефон є на сторінках, але порожній у «Бізнес і локація»: Google, карти й AI-помічники його не побачать" }]);
		const hasForm = !!contactUrl() && pub(D.pages).some((p) => p.blocks?.some((x) => x._type === "marketing_form")); // без адреси API форми на сайті немає
		const write = hasForm || has(b.email) || (D.theme?.topbarEnabled && has(D.theme.topbarEmail)) || has(D.site.social?.telegram) || urls.some((x) => WRITE.test(x.text)) || prose.some((x) => WRITE.test(x.text) || /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(x.text));
		check("contact", "Покупцю є куди написати", write ? [] : [{ level: "warn", href: "#/content/pages", msg: "Написати вам нікуди: немає ні пошти, ні месенджера чи соцмережі, ні блока «Форма зв'язку»" }]);
		if (hasForm) check("contact", "Форму зв'язку захищено перевіркою «я не робот»", /cf-turnstile/.test(renderBlocks([{ _type: "marketing_form", values: {} }], { prefix: "", scripts: new Set() })) ? [] : [{ level: "warn", key: "form-captcha", href: "#/settings/crm", msg: has(D.site.turnstileSiteKey) ? "Форма зв'язку працює без перевірки «я не робот»: ключ Turnstile є, але в коді її тимчасово вимкнено" : "Форма зв'язку працює без перевірки «я не робот»: немає ключа Turnstile" }]);

		// без адреси блок показує лише години: карти покупець не побачить
		const maps = pub(D.pages).filter((p) => p.blocks?.some((x) => x._type === "marketing_map")), blank = maps.filter((p) => p.blocks.some((x) => x._type === "marketing_map" && !has(x.values?.address) && !/<iframe[^>]+src=/i.test(x.values?.embed_code || "")));
		check("contact", maps.length ? "На карті є адреса" : "", blank.map((p) => ({ level: "error", key: "map:" + p.id, href: pageHref("pages", p), msg: `Сторінка «${p.title || p.slug}» — у блоці «Карта Google» немає адреси, тож карти на сайті немає` })));

		/* Магазин */
		const goods = shopProducts(), names = (list) => some(list.map((p) => `«${p.title || p.slug}»`));
		const first = (list) => (list.length === 1 ? pageHref("products", list[0]) : "#/content/products");
		const lack = (list, level, msg) => (list.length ? [{ level, key: "goods:" + msg, href: first(list), msg: `${msg} (${list.length}): ${names(list)}` }] : []);
		if (goods.length) {
			check("shop", `У всіх товарів є ціна, фото й опис (${goods.length})`, [...lack(goods.filter((p) => priceOf(p).price == null), "warn", "Товари без ціни: на сайті «Ціну уточнюйте», у кошик їх не покласти"), ...lack(goods.filter((p) => !has(p.image?.image ?? p.image)), "warn", "Товари без фото"), ...lack(goods.filter((p) => !has(p.description)), "warn", "Товари без опису")]);
			// чого покупець питає перед покупкою: лише поля, які на цьому сайті є
			const role = (r) => siteFields().find((f) => f.site.role === r), stuff = role("material"), care = siteFields().find((f) => f.slug === "care"), sized = goods.filter((p) => variantsOf(p).length);
			check("shop", "Фото з різних боків, склад, догляд і таблиці розмірів є", [
				...lack(goods.filter((p) => has(imgSrc(p.image)) && !(p.gallery || []).some((x) => has(imgSrc(x)))), "warn", "Товари з одним фото"),
				...[stuff, care].filter(Boolean).flatMap((f) => lack(goods.filter((p) => !has(p[f.slug])), "warn", `Товари, де не заповнено «${fieldLabel(f)}»`)),
				...lack(sized.filter((p) => !sizeChartOf(p)), "warn", "Товари з розмірами, але без таблиці розмірів у сантиметрах"),
			]);
			const used = new Set(goods.map((p) => catOf(p)?.id)), idle = pub(D.categories).filter((c) => !used.has(c.id));
			check("shop", "Порожніх категорій немає", idle.length ? [{ level: "warn", key: "empty-cats", href: "#/content/product_categories", msg: `Категорії без жодного товару (${idle.length}): ${names(idle)}` }] : []);
			const ways = (k) => (D.site.checkout?.[k] || []).filter((x) => x.enabled !== false && has(x.label)), on = (k) => ways(k).length > 0;
			check("shop", "Кошик надсилає замовлення, доставку й оплату налаштовано", [
				...(has(D.site.orderApiUrl) ? [] : [{ level: "error", href: "#/settings/crm", msg: "Кошик не надсилає замовлень: немає адреси API замовлень" }]),
				...(on("delivery") ? [] : [{ level: "warn", href: "#/settings/checkout", msg: "Жодного способу доставки: покупець не вкаже, куди надіслати" }]),
				...(on("payment") ? [] : [{ level: "warn", href: "#/settings/checkout", msg: "Жодного способу оплати" }]),
				...(ways("delivery").some((x) => deliveryType(x.type)[0] === "pickup") && ways("payment").some((x) => isCodPay(x) && !x.when) ? [{ level: "warn", href: "#/settings/checkout", msg: "Для самовивозу пропонується накладений платіж: поставте йому «Лише з доставкою» й додайте «Оплату в магазині» з «Лише самовивіз»" }] : []),
			]);
			// продавець і умови мають бути відкриті покупцю до замовлення: сторінка опублікована, і на неї щось веде
			const linked = (p) => X.some((x) => x.key !== p.id && x.items.some((i) => new RegExp(`/${p.slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/?(?=$|[\\s)"'#?])`, "i").test(i.text)));
			const legal = (key, name, section) => {
				const all = live(D.pages).filter((p) => !special(p.slug) && legalIs(p, LEGAL[key])), on = all.filter((p) => p.status === "published");
				if (on.some(linked) || section) return [];
				if (on.length) return [{ level: "warn", key, href: "#/menus", msg: `Сторінка «${on[0].title || on[0].slug}» опублікована, але жодне посилання на неї не веде: додайте її в меню підвалу` }];
				return [all.length ? { level: "warn", key, href: pageHref("pages", all[0]), msg: `Сторінка «${all[0].title || all[0].slug}» — чернетка: допишіть, опублікуйте й додайте в меню підвалу` }
					: { level: "warn", key, href: "#/fill", msg: `${name} на сайті немає. Заготовка — «Наповнення» → «Готовий набір за тематикою»` }];
			};
			const inText = pub(D.pages).some((p) => (p.slug === "home" || linked(p)) && !legalIs(p, LEGAL.offer) && X.find((x) => x.key === p.id).items.some((i) => lines(i.text).some((l) => (i.head || /^#+\s/.test(l)) && LEGAL.returns.test(l)))); // розділ у «Доставка і оплата» теж годиться, а в оферті — ні: вона лише відсилає до умов
			check("shop", "Оферта й умови повернення є на сайті", [...legal("offer", "Публічної оферти"), ...legal("returns", "Умов обміну й повернення", inText)]);
			if (has(D.site.orderApiUrl)) check("shop", "Кошик захищено перевіркою «я не робот»", /cf-turnstile/.test(renderBlocks([{ _type: "shop_cart", values: {} }], { prefix: "", scripts: new Set() })) ? [] : [{ level: "warn", key: "cart-captcha", href: "#/settings/crm", msg: has(D.site.turnstileSiteKey) ? "Кошик приймає замовлення без перевірки «я не робот»: ключ Turnstile є, але в коді її тимчасово вимкнено" : "Кошик приймає замовлення без перевірки «я не робот»: немає ключа Turnstile" }]);
		}

		/* Основне */
		check("base", "Назва, слоган і логотип є", [
			...(has(D.site.title) ? [] : [{ level: "error", href: "#/settings/general", msg: "Немає назви сайту" }]),
			...(has(D.site.tagline) ? [] : [{ level: "warn", href: "#/settings/general", msg: "Немає слогана: він іде в заголовок головної та опис для Google" }]),
			...(has(D.site.favicon || D.site.logo) ? [] : [{ level: "warn", href: "#/settings/general", msg: "Немає ні логотипа, ні favicon: у вкладці браузера — літери назви, а на телефоні іконки не буде" }]),
			...(/^http:\/\//i.test(siteBase()) ? [{ level: "warn", href: "#/settings/general", msg: "URL сайту починається з http://, а не https://" }] : []),
			...(/^https?:\/\/[^/]+\.github\.io(\/|$)/i.test(siteBase()) ? [{ level: "warn", key: "github-pages", href: "#/settings/general", msg: "Сайт на GitHub Pages: файл _headers там не діє, тож заголовків безпеки немає, а base.json із чернетками відкритий усім. Для справжнього магазину підключіть репозиторій до Cloudflare" }] : []),
		]);
		check("base", "Обов'язкові поля заповнено, налаштування без помилок", issues.filter((x) => !x.link && !x.photo).map((x) => ({ level: x.level, href: x.href, msg: x.msg })));

		const hidden = new Set(AD.launchOk || []);
		return out.map((x) => (x.level !== "ok" && hidden.has(x.key) ? { ...x, hidden: true } : x));
	}

	/* ---------- екран ---------- */
	const RANK = { error: 0, warn: 1, ok: 2 };
	const counts = (list = launchCheck()) => ({ errors: list.filter((x) => !x.hidden && x.level === "error").length, warns: list.filter((x) => !x.hidden && x.level === "warn").length });
	function viewLaunch() {
		const all = launchCheck(), { errors, warns } = counts(all), hidden = all.filter((x) => x.hidden);
		const mark = (key, on) => pick(() => { const l = new Set(AD.launchOk || []); on ? l.add(key) : l.delete(key); AD.launchOk = [...l]; if (!l.size) delete AD.launchOk; });
		const row = (x) => x.level === "ok" ? `<div class="issue" style="cursor:default">${ic("checkCircle", "i-sm ok")}<span class="muted">${esc(x.msg)}</span></div>`
			: `<div class="issue-row"><a class="issue ${x.level}" href="${esc(x.href || "#/launch")}">${ic(x.level === "error" ? "alert" : "info", "i-sm")}<span>${esc(x.msg)}</span></a><button type="button" class="btn btn-ghost btn-sm" data-act="run" ${mark(x.key, !x.hidden)} title="${x.hidden ? "Знову показувати серед зауважень" : "Це не помилка: більше не показувати"}">${x.hidden ? "Повернути" : "Так і треба"}</button></div>`;
		const head = errors ? ["badge-danger", "Ще не готово", `Заважає запуску: ${errors}${warns ? `, варто перевірити: ${warns}` : ""}`] : warns ? ["badge-warning", "Можна запускати", `Варто перевірити: ${warns}`] : ["badge-success", "Готово до запуску", "Зауважень немає"];
		return `<div class="page page-narrow">
			<div class="page-head"><div><h1>Готово до запуску</h1><p>Що покупець не має побачити: чужі тексти, адреси-зразки, порожні контакти, кнопки, які нікуди не ведуть.</p></div>
				<button class="btn" data-act="run" ${pick(() => { demo = null; if (missed.length) loadSamples().then(rerenderSoon); rerender(); return CANCEL; })}>${ic("refresh", "i-sm")} Перевірити знову</button></div>
			<div class="card launch-state" role="status"><span class="badge ${head[0]}">${head[1]}</span><span>${head[2]}</span></div>
			${AREAS.map(([id, name]) => {
				const l = all.filter((x) => x.area === id && !x.hidden).sort((x, y) => RANK[x.level] - RANK[y.level]), bad = l.filter((x) => x.level !== "ok");
				return l.length ? `<div class="card launch-area" data-area="${id}"><div class="card-head">${name} <span class="badge ${bad.some((x) => x.level === "error") ? "badge-danger" : bad.length ? "badge-warning" : "badge-success"}">${bad.length || "усе гаразд"}</span></div><div class="issues">${l.map(row).join("")}</div></div>` : "";
			}).join("")}
			${hidden.length ? `<details class="card launch-area"><summary class="card-head">Позначено «Так і треба»: ${hidden.length}</summary><div class="issues">${hidden.map(row).join("")}</div></details>` : ""}
			<div class="card launch-state"><div class="field" style="margin:0;flex:1"><label class="label" for="launch-words">Чужі слова</label><input class="input" id="launch-words" placeholder="напр. назва сайту, з якого копіювали" value="${esc(AD.launchWords || "")}" ${bind(AD, "launchWords", { after: rerenderSoon })}>
				<div class="hint">Через кому: слова, яких на цьому сайті бути не має. Текст мовою сайту, але про інше, перевірка сама не впізнає. Досить початку слова: «вело» знайде й «велосипеди».</div></div></div>
			<p class="hint">Перевіряються дані в адмінці, разом із незбереженими змінами. На сайті виправлене з'явиться після «Опублікувати сайт».${crmUrl() ? "" : " CRM до цього сайту не підключено."}</p>
		</div>`;
	}
	return { launchCheck, counts, viewLaunch };
}
