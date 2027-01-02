/*
 * ig-parse.js — підпис допису Instagram → товари. Без мережі й файлів: лише текст і словник (ig-words.json).
 * Спільне для «Наповнення» (fill.js) і для ручного імпорту зі збереженої сторінки чи архіву (GENERATE/instagram/import.mjs).
 * Що не видно з підпису напевно, не вгадуємо мовчки: пишемо в checks — це колонка «перевірити».
 */
import { slugify } from "./generator.js";

/** Єдине зауваження, яке не робить товар чернеткою: без ціни на сайті «Ціну уточнюйте». */
export const NO_PRICE = "немає ціни";

const rx = (s, flags = "iu") => new RegExp(`(?<!\\p{L})(?:${s})`, flags); // слово починається з цього
const EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u200d\ufe0f\u20e3\u{1f3fb}-\u{1f3ff}\u{e0020}-\u{e007f}]/gu;
const tidy = (s) => s.replace(/^\s*[✔✅☑✓]\ufe0f?\s*/u, "- ").replace(EMOJI, " ").replace(/#[\p{L}\d_]+/gu, " ").replace(/@[\w.]+/g, (m, i, all) => (/[\p{L}\d]/u.test(all[i - 1] || "") ? m : " ")).replace(/[ \t\u00a0]+/g, " ").trim();
const cap = (s) => s && s[0].toUpperCase() + s.slice(1);
const uniq = (a) => [...new Set(a)];

const LETTERS = "(?:\\d?X{0,3}[SL]|M)";
const TOKEN = new RegExp(`(?<![\\p{L}\\d])(?:(\\d{1,3})(?:\\s*([/–—-])\\s*(\\d{1,3}))?(?!\\d)|(${LETTERS})(?![\\p{L}]))`, "gu");
const UNIVERSAL = /^\s*(?:розмір\p{L}*\s*[:–—-]?\s*)?(?:універсальн\p{L}*|one\s*size)(?:\s+розмір\p{L}*)?[\s.,!]*$/iu;
const INSOLE = /(?<!\d)(\d{2})\s*[-–—]\s*(\d{2}[.,]\d(?!\d)(?:\s*см)?|\d{2}\s*см)/gu; // «27-17,5 см»: розмір взуття й довжина устілки

/** «92,98/104» · «0-3,3-6 місяців» · «від 92 до 140 р» · «24-15.8» → { names, checks }; null — це не перелік розмірів. strict — у рядку має бути лише він. */
export function parseSizes(text, W, strict) {
	const names = [], checks = [];
	if (UNIVERSAL.test(text)) return { names: ["Універсальний"], checks };
	let t = text;
	const range = /від\s*(\d{1,3})\s*(?:р\p{L}*\.?|см|м\p{L}*\.?)?\s*до\s*(\d{1,3})\s*(р\p{L}*)?/iu.exec(t);
	if (range) {
		const [a, b] = [+range[1], +range[2]];
		if (a >= b || (strict && t.replace(range[0], "").replace(/[\s.,]/g, ""))) return null;
		const list = b >= 50 ? W.heights.filter((x) => x >= a && x <= b).map(String) : b <= 16 ? Array.from({ length: b - a + 1 }, (_, i) => years(a + i)) : Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
		return { names: list, checks: [`розміри вказано як «${range[0].trim()}» — звірте, які саме є`] };
	}
	t = t.replace(INSOLE, (all, size, cm) => {
		const k = parseFloat(cm.replace(",", ".")) / size; // устілка — близько 2/3 розміру; «18-24,2-3» — це вік
		if (k < 0.55 || k > 0.75) return all;
		names.push(`${size} (${cm.replace(/\s*см/, "").replace(".", ",")} см)`);
		return " ";
	});
	const found = [...t.matchAll(TOKEN)], rest = t.replace(TOKEN, " ");
	const unit = /(?<!\p{L})(міс\p{L}*|м)(?!\p{L})/iu.test(rest) ? "m" : /(?<!\p{L})(рок\p{L}*|рік|р)(?!\p{L})/iu.test(rest) ? "y" : "";
	if (strict && rest.replace(/(?<!\p{L})(міс\p{L}*|м|рок\p{L}*|рік|р|см|та|і|й)(?!\p{L})/giu, "").replace(/[\s.,;|/]/g, "")) return null;
	if (!found.length && !names.length) return null;
	const pairs = found.filter((m) => m[2] && m[2] !== "/"), drop = pairs.findIndex((m, i) => i && +m[1] < +pairs[i - 1][1]); // «12-18, 18-24, 2-3»: після місяців — роки
	for (const m of found) {
		if (m[4]) { names.push(m[4]); continue; }
		const a = +m[1], b = m[3] ? +m[3] : 0;
		if (b && m[2] !== "/" && b <= 24) {
			const i = pairs.indexOf(m), months = unit === "m" || (drop >= 0 ? i < drop : b - a > 2 || (unit !== "y" && a === 0));
			names.push(`${a}–${b} ${months ? "міс" : "років"}`.replace(/^(\d+)–([234]) років$/, "$1–$2 роки"));
		} else if (Math.max(a, b) <= 16 && (unit === "y" || b)) names.push(b ? `${a}–${b} років` : years(a));
		else {
			for (const x of [a, b]) if (x >= 50 && !W.heights.includes(x)) checks.push(`розмір ${x} — схоже на описку`);
			names.push(b ? `${a}/${b}` : String(a));
		}
	}
	if (uniq(names).length < names.length) checks.push("розмір повторюється — можлива описка");
	return { names: uniq(names), checks };
}
const years = (n) => `${n} ${n === 1 ? "рік" : n < 5 ? "роки" : "років"}`;

const MONEY = "(\\d{1,3}(?:[ \\u00a0]\\d{3})+|\\d{2,6})(?:[.,]\\d{2})?";
const PRICE = new RegExp(`(?<!\\p{L})(?:ціна|вартість|цена|стоимость)(?!\\p{L})\\s*([^\\d:–—-]*?)\\s*[:–—-]?\\s*${MONEY}(?!\\d)`, "iu");
const BARE = new RegExp(`^${MONEY}\\s*(?:грн|₴|uah)\\.?(?:\\s*/?\\s*(?:шт|од)\\.?)?$`, "iu");
const OWN = new RegExp(`^розмір\\p{L}*\\s*[:–—-]?\\s*(.+?)\\s*[–—:-]\\s*${MONEY}\\s*(?:грн|₴)`, "iu"); // «Розмір-146 р-2900 грн»
const money = (s) => +s.replace(/\D/g, "");
const CASH = new RegExp(`(?<![\\d.,])${MONEY}\\s*(?:грн|₴|uah)`, "giu");
/** Число після «Ціна» — не завжди ціна: «Ціна на 92-98 р. 450 грн» починається з розмірів, а «450-550 грн» — це дві ціни. → { sum, check }; sum null — не зрозуміти. */
function priceIn(line, pr, W) {
	const sum = money(pr.at(-1)), rest = line.slice(pr.index + pr[0].length), cash = [...line.matchAll(CASH)].map((m) => money(m[1]));
	const upTo = /^\s*[-–—/]\s*(\d[\d \u00a0]*)(?:грн|₴|uah)/iu.exec(rest), top = upTo && money(upTo[1]);
	if (upTo && top > sum && top < sum * 10) return { sum, check: `ціну вказано як «${/\d.*/.exec(line.slice(pr.index))[0].trim()}» — звірте` };
	const size = (sum <= 60 || W.heights.includes(sum)) && /^\s*(?:[-–—/,]\s*\d|(?:р|см|міс\p{L}*|рок\p{L}*|рік)(?!\p{L}))/iu.test(rest);
	if (!size) return { sum };
	return cash.length && !upTo ? { sum: cash[0] } : { sum: null, check: `ціну не зрозуміло: «${line}»` };
}

/** Підпис → [{ title, price, sizes: [{ name, price }], category, brand, …, description, checks }]; порожньо — у дописі товару немає.
 * all — товаром є кожен допис, хоч у ньому немає ні ціни, ні розмірів (магазин пише «ціна в дірект»). */
export function parseCaption(caption, W, all = false) {
	const lines = caption.replace(/\r/g, "").split("\n").map(tidy), sections = [], labelled = [], head = [], text = [], checks = [];
	let open = null, noPrice = false, priced = false;
	const section = (label) => { sections.push(open = { label, names: [], price: null, checks: [], own: [] }); return open; };
	const isType = (s) => W.types.some((t) => rx(t.find).test(s));
	for (const line of lines) {
		if (!line) { text.push(""); continue; }
		const own = OWN.exec(line), sz = own && parseSizes(own[1], W);
		if (sz) { (open || sections.at(-1) || section("")).own.push(...sz.names.map((name) => ({ name, price: money(own[2]) }))); continue; }
		const pr = PRICE.exec(line) || BARE.exec(line);
		if (pr) {
			const { sum, check } = priceIn(line, pr, W), of = pr.length > 2 ? pr[1].replace(/грн.*/iu, "").trim() : "";
			if ((line.match(/\d{2,6}\s*(грн|₴)/giu) || []).length > 1) checks.push(`у рядку кілька цін: «${line}»`);
			if (check) checks.push(check);
			if (sum == null) { noPrice = true; continue; }
			if (of && isType(of)) labelled.push({ label: of, price: sum });
			else {
				const wait = sections.filter((s) => s.price == null);
				if (wait.length) wait.forEach((s) => (s.price = sum));
				else if (!sections.length) section("").price = sum;
				else if (sections.at(-1).price !== sum) checks.push(`ще одна ціна: ${sum}`);
			}
			priced = true; open = null;
			continue;
		}
		if (/(?<!\p{L})ціна(?!\p{L})/iu.test(line)) { noPrice = true; checks.push(`ціни немає: «${line}»`); continue; }
		const word = /розмір\p{L}*/iu.exec(line), colon = line.search(/:(?!\d\d(?!\d))[^:]*$/); // «10:00» — час, а не «назва: розміри»
		const tail = UNIVERSAL.test(line) ? line : colon >= 0 ? line.slice(colon + 1) : word ? line.slice(word.index + word[0].length) : line;
		const list = parseSizes(tail, W, !(word && (colon < 0 || colon > word.index)));
		if (list || (word && colon === line.length - 1)) {
			const before = (word ? line.slice(0, word.index).replace(/(?:\s+(?:в|у|є|наявності|\d+(?:-х)?|останн\p{L}+|два|три))+\s*$/iu, "") : colon >= 0 ? line.slice(0, colon) : "").trim();
			const label = before && (!word || isType(before)) ? before : "";
			// до першого розміру ціна вже могла бути: «Ціна-1450», а розміри — нижче
			if (!open || (open.names.length && (label || word))) { if (sections.length === 1 && !sections[0].names.length && !label) open = sections[0]; else section(label); }
			else if (label) open.label ||= label;
			if (label && word) head.push(label);
			open.names.push(...(list?.names || [])); open.checks.push(...(list?.checks || []));
			continue;
		}
		if (!sections.length) head.push(line);
		text.push(line);
	}
	if (!all && !priced && !noPrice && !sections.some((s) => s.names.length || s.own.length)) return []; // own — «Розмір-146 р-2900 грн»: ціна в кожного розміру своя
	if (!sections.length) section("");

	const whole = [...head, ...text].join("\n"), split = labelled.length || (sections.length > 1 && sections.filter((s) => s.label).length >= sections.length - 1);
	const goods = labelled.length ? labelled.map((l) => ({ ...sections[0], label: l.label, price: l.price }))
		: split ? sections : [merge(sections)];
	return goods.map((g) => build(g, { all: whole, head, text, checks: [...checks, ...(split ? [`у дописі товарів: ${goods.length} — фото в них спільне`] : [])], split }, W));
}
/** Кілька переліків без власних назв — один товар, де розміри мають різну ціну. */
function merge(sections) {
	const main = sections[0];
	return { ...main, names: uniq(sections.flatMap((s) => s.names)), checks: [...sections.flatMap((s) => s.checks), ...(sections.some((s) => s.price !== main.price) ? ["переліки розмірів мають різну ціну — чи це справді один товар"] : [])],
		own: sections.flatMap((s, i) => [...(i && s.price !== main.price ? s.names.map((name) => ({ name, price: s.price })) : []), ...s.own]) };
}
function build(g, post, W) {
	const checks = [...g.checks, ...post.checks];
	/** Найраніше слово в тексті: «комплект: куртка та штани» — комплект. */
	const typeIn = (s) => W.types.map((t) => [rx(t.find).exec(s)?.index ?? -1, t]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0])[0]?.[1];
	const type = typeIn(g.label) || typeIn(post.head.join("\n")) || typeIn(post.all);
	const line = (type && [g.label, ...post.head, ...post.text].find((l) => rx(type.find).test(l))) || post.head[0] || "", near = `${g.label}\n${line}`;
	const about = post.split ? near : post.all, whom = post.split ? `${g.label}\n${post.head.join("\n")}` : post.all, pick = (k, s) => W.fields[k]?.find(([find]) => rx(find).test(s))?.[1] || "";
	const she = W.female.some((x) => rx(x).test(whom)), he = W.male.some((x) => rx(x).test(whom)), sex = she && he ? "both" : she ? "female" : he ? "male" : "";
	const brand = W.fields.brand?.find(([find]) => new RegExp(`(?<![\\p{L}\\d])(?:${find})(?![\\p{L}\\d])`, "iu").test(post.all))?.[1] || "";
	const same = post.split && g.label && (!type || !rx(type.find).test(g.label)) ? g.label.toLowerCase() : "";
	const adj = type ? W.adjectives.filter((a) => beside(near, a.find, type.find)).map((a) => a[type.form]) : [];
	const title = type ? [type.title, ...uniq(adj), brand, sex ? W.gender[sex][1] : ""].filter(Boolean).join(" ") + (same ? `: ${same}` : "") : cap((g.label || line).replace(/[.!…]+$/, "")).slice(0, 70);
	if (!type) checks.push("не впізнано, що за товар: назва й категорія");
	const extra = new Map(g.own.map((x) => [x.name, x.price])), sizes = uniq([...g.names, ...extra.keys()]).map((name) => ({ name, price: extra.has(name) && extra.get(name) !== g.price ? extra.get(name) : null }));
	if (g.price == null && !(sizes.length && sizes.every((s) => s.price))) checks.push(NO_PRICE);
	if (!sizes.length) checks.push("немає розмірів");
	const skip = (l) => W.skip.some((x) => rx(x).test(l));
	const description = post.text.filter((l) => !l || !skip(l)).map((l) => l.replace(/^[•·*✔✓✅—–-]+\s*/u, "- ")).join("\n").replace(/\n{3,}/g, "\n\n").trim();
	return {
		title, price: g.price, sizes, category: type?.category || "", brand, gender: sex ? W.gender[sex][0] : "", season: pick("season", near), material: pick("material", about),
		color: uniq((W.fields.color || []).filter(([find]) => rx(find).test(about)).map(([, x]) => x)).join(", "), age: ageOf(sizes, type, W), description: post.split ? "" : description, checks: uniq(checks),
	};
}
/** Прикметник стосується товару, коли стоїть перед ним або одразу за ним: «фліски актуальні в зимовий період» — не «зимова фліска». */
function beside(text, adj, type) {
	return text.split("\n").some((l) => {
		const t = rx(type).exec(l), a = rx(adj).exec(l);
		return t && a && (a.index <= t.index || /^\p{L}*[\s,]*$/u.test(l.slice(t.index + t[0].length, a.index)));
	});
}
/** Вік — за більшістю розмірів; з розміру взуття (17–46) його не видно. */
function ageOf(sizes, type, W) {
	const votes = sizes.map(({ name }) => {
		const m = /^(\d+)(?:[–/](\d+))?\s*(міс|рок|рік)?/u.exec(name), top = m && +(m[2] || m[1]);
		if (!m || (!m[3] && top < 50)) return "";
		return W.ages.find((a) => (m[3] ? top * (m[3] === "міс" ? 1 : 12) <= a.months : top <= a.height))?.value || "";
	}).filter(Boolean);
	const n = (v) => votes.filter((x) => x === v).length;
	return uniq(votes).sort((a, b) => n(b) - n(a))[0] || "";
}

/* ---------- CSV ---------- */
const COLS = ["sku", "title", "price", "currency", "category", "description", "image", "gallery", "status", "variants", "brand", "color", "gender", "age", "season", "material", "перевірити", "допис"];
const cell = (v) => { const t = v == null ? "" : String(v); return /[";\n\r]/.test(t) || /^\s|\s$/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export const toCSV = (rows) => "\uFEFF" + [COLS.join(";"), ...rows.map((r) => COLS.map((k) => cell(r[k])).join(";"))].join("\r\n") + "\r\n";

/** Дописи → рядки CSV і фото, які до них потрібні. taken — що вже є на сайті: артикули, назви, файли. */
export function toRows(posts, W, taken = { sku: new Set(), titles: new Set(), media: new Set() }, all = false) {
	const rows = [], shots = [], skipped = [], known = [], titles = new Set(taken.titles), stems = new Set(taken.media), seen = new Set();
	const free = (base) => { let s = base, n = 2; while (stems.has(s)) s = `${base}-${n++}`; stems.add(s); return s; };
	for (const p of posts) {
		if (seen.has(p.id)) continue;
		seen.add(p.id);
		const goods = parseCaption(p.caption, W, all);
		if (!goods.length) { skipped.push(p); continue; }
		let names = null;
		goods.forEach((g, i) => {
			const sku = `IG-${p.id}${i ? `-${i + 1}` : ""}`, checks = [...g.checks];
			if (taken.sku.has(sku.toLowerCase())) return known.push(sku);
			if (!names) { // товари одного допису ділять його фото
				names = p.pics.map((src, n) => { const name = free(slugify(g.title).slice(0, 60) + (n ? `-${n + 1}` : "") || `ig-${slugify(p.id)}`); return { src, name }; });
				shots.push(...names.map((x) => ({ ...x, post: p.id })));
			}
			if (!g.title) checks.push("немає назви");
			else if (titles.has(g.title.toLowerCase())) checks.push("така назва вже є — допишіть, чим цей товар інший");
			titles.add(g.title.toLowerCase());
			if (!names.length) checks.push(p.video ? "допис — відео: додайте фото" : "немає фото");
			rows.push({
				...g, sku, currency: "UAH", post: p.id, checks, image: names[0] ? `media/${names[0].name}.webp` : "", gallery: names.slice(1).map((x) => `media/${x.name}.webp`).join(" | "),
				variants: g.sizes.map((s) => s.name + (s.price ? `=${s.price}` : "")).join(" | "), допис: p.url,
			});
		});
	}
	return { rows, shots, skipped, known };
}
