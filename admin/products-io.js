/*
 * products-io.js — імпорт і експорт товарів: CSV і YML. Підвантажується з index.html (loadProductsIO) при першому імпорті чи експорті.
 * CSV — роздільник «;», UTF-8 з BOM (відкривається в Excel): усі товари. YML — Yandex Market Language (Rozetka, Prom, Hotline):
 * лише те, що продається на сайті, — опубліковані товари з ціною, без прихованих.
 * Імпорт зіставляє товари за id, потім за артикулом, потім за slug (живий товар важливіший за той, що в кошику); порожні комірки не чіпають наявні поля.
 * Один товар оновлює один рядок файлу (matchRows): спільний артикул розрізняє назва, а не вийшло — рядок пропускається з поясненням. Товар без змін лишається зі своєю датою.
 * Назву й адресу наявного товару міняє лише з галочкою у вікні: сама вона стоїть, коли збіг за id (файл із цієї адмінки).
 * Розміри — одна комірка: «S | M=1350 | L (немає)», тобто назва, своя ціна, якщо інша, і позначка, що його немає; у YML кожен розмір — окремий offer зі спільним group_id.
 * Offer із розміром без group_id — окремий товар зі своїм розміром; наявному товару, в якого є й інші розміри, такий offer не міняє ні розмірів, ні ціни.
 * Файл може бути чужий: id — лише безпечні символи (SAFE_ID), адреси фото — лише http(s) і media/.
 * Спільні змінні й функції адмінки приходять через ctx: потрібна ще одна — допиши її і тут, і в loadProductsIO.
 */
import { PRODUCT_FIELDS, decodeSafe, encodePath, esc, has, htmlToText, imgSrc, lines, live, mdFeedHTML, nowISO, safeSlug, slugify } from "./generator.js";

const SAFE_ID = /^(?!new$)[\w-]{1,64}$/; // id потрапляє в адреси й атрибути адмінки; «new» — адреса створення запису
/** Колонки CSV: [назва, значення(товар)]. attrs — характеристики зі схеми; самі назви потрібні й settings.js: полем товару вони бути не можуть. */
export const csvCols = (attrs, catOf) => [
	["id", (p) => p.id], ["slug", (p) => p.slug], ["title", (p) => p.title], ["status", (p) => p.status], ["sku", (p) => p.sku],
	["price", (p) => p.price], ["compareAt", (p) => p.compareAt], ["saleUntil", (p) => p.sale_until], ["badge", (p) => p.badge], ["currency", (p) => p.currency], ["inStock", (p) => (p.inStock === false ? 0 : 1)], ["active", (p) => (p.active === false ? 0 : 1)], ["noPostomat", (p) => (p.noPostomat ? 1 : 0)],
	["category", (p) => catOf(p)?.title || ""], ["categorySlug", (p) => catOf(p)?.slug || ""], ...attrs.map((f) => [f.slug, (p) => (f.type === "variants" ? sizesText(p[f.slug]) : p[f.slug])]),
	["description", (p) => p.description], ["image", (p) => imgSrc(p.image)], ["gallery", (p) => (p.gallery || []).map(imgSrc).filter(Boolean).join(" | ")], ["imageAlt", (p) => p.imageAlt],
	["crmId", (p) => p.crmId], ["seoTitle", (p) => p.seo?.title], ["seoDescription", (p) => p.seo?.description],
];
/** Розміри одним рядком: «S | M=1350 | L (немає)». */
const sizesText = (list) => (Array.isArray(list) ? list : []).filter((v) => has(v?.name)).map((v) => String(v.name).trim() + (has(v.price) ? `=${v.price}` : "") + (v.inStock === false ? " (немає)" : "")).join(" | ");
/** Чи каже примітка в дужках біля розміру, що його немає. Лише певне: «(0-3 міс)» і «(не маломірить)» — це про сам розмір, а не про наявність. */
const sizeOut = (v) => {
	const t = String(v).trim().toLowerCase().replace(/[\s_]+/g, " ");
	return /^([-–—]+|0+([.,]0+)?( ?(шт|од|pcs)\.?)?|ні|немає|нема|нет|no|none|false|out)$/.test(t) || /^(немає|нема|нет|не|ні|not|no) (?:(?:в|у|на|in|on) )?(наявн|налич|склад|продаж|stock|sale)/.test(t) || NO_STOCK_WORDS.some((re) => re.test(t));
};
/** І назад: [{ name, price, inStock }]. Дужки, які не про наявність («S (44)», «56 (0-3 міс)»), — частина назви; повтори — раз. Ціна — і з валютою: «M=1350 грн». */
const sizesFrom = (text) => {
	const seen = new Set();
	return String(text ?? "").split(/\s*[|\n]\s*/).map((x) => {
		const out = /\s*\(([^()]*)\)\s*$/.exec(x), no = !!out && sizeOut(out[1]), m = /^(.*?)\s*=\s*([\d\s.,]*\d)\s*([^\d\s=]*)$/.exec(no ? x.slice(0, out.index) : x), price = m && (!m[3].replace(/[.,]/g, "") || currencyOf(m[3])) ? num(m[2]) : null;
		return { name: (price ? m[1] : no ? x.slice(0, out.index) : x).trim(), price: price || null, inStock: !no };
	}).filter((x) => x.name && !seen.has(x.name.toLowerCase()) && seen.add(x.name.toLowerCase()));
};
/** Найдовша назва розміру: довшу форма товару (addSizes) обрізає. */
const SIZE_MAX = 60;
/** Param чужого YML, який каже розмір, хоч би як звався розмір у цьому магазині: «Размер», «Size», «Розмір (UA)». */
const SIZE_PARAM = /^(розмір|размер|size|rozmiar|größe)[иыsy]?(\s*\([^)]*\))?$/i;
const csvCell = (v) => { const t = v == null ? "" : String(v); return /[";\n\r]/.test(t) || /^\s|\s$/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const xmlEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
const cdata = (s) => `<![CDATA[${String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
const num = (v) => { if (!has(v)) return null; const n = Number(String(v).replace(/\s/g, "").replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
/** Дата з файлу → «2027-01-05»: «05.01.2027» і «5.1.27» (так її переписує Excel), «1/25/2027», «2027-01-05», і з часом теж; "" — прибрати дату (0 або прочерк); null — не дата. */
const dayOf = (v) => {
	const t = String(v).trim().replace(/[T ]\d{1,2}:\d\d\S*(\s*[ap]m)?$/i, "");
	if (/^(0|[-–—])$/.test(t)) return "";
	const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d\d)$/.exec(t), us = m && t.includes("/") && +m[2] > 12; // місяця після 12-го немає: отже, спершу місяць, а потім день
	const [y, mo, d] = m ? [m[3].length < 4 ? "20" + m[3] : m[3], us ? m[1] : m[2], us ? m[2] : m[1]] : t.split(/[-./]/), day = [y, mo?.padStart(2, "0"), d?.padStart(2, "0")].join("-");
	const at = /^\d{4}-\d\d-\d\d$/.test(day) ? new Date(day + "T00:00:00Z") : NaN;
	return Number.isNaN(+at) || at.toISOString().slice(0, 10) !== day ? null : day; // 31.02 браузер мовчки зробив би 3 березня
};
const yes = (v) => !/^(0|ні|no|false|немає|нет|out)$/i.test(String(v).trim());
const NO_STOCK_WORDS = [/відсутн|отсутств|недоступ|закінчи|закончи|розпродан|распродан|unavailable|sold\s*out|out\s*of\s*stock/, /(під|под)\s+(замовлен|заказ)|pre-?order|back-?order|очіку|ожида/];
/** Наявність у файлі буває словами й числом: «немає в наявності», «нет в наличии», «out of stock», «під замовлення», «0 шт», «-». */
const NO_STOCK = [
	/^[-–—]/, /^0+([.,]0+)?(?![\d.,])/, // прочерк, відʼємний залишок, нуль з одиницею чи без
	/^(ні|немає|нема|нет|не|no|not|none|false|out)(?!\p{L})/u, /(?<!\p{L})(немає|нема|нет)$/u,
	/(?<!\p{L})(немає|нема|нет|не)\s+(в|у|на)\s/u, ...NO_STOCK_WORDS,
];
const inStockOf = (v) => { const t = String(v).trim().toLowerCase().replace(/[\s_]+/g, " "); return !NO_STOCK.some((re) => re.test(t)); };
const CUR_NAMES = [["UAH", /^(₴|грн|гривн[яіаюи]|гривень|hrn|grn)$/], ["USD", /^(\$|us\$|дол|долар(и|ів)?|доллар(ы|ов)?)$/], ["EUR", /^(€|євро|евро)$/], ["PLN", /^(zł|zl|злот(ий|і|их))$/], ["RUB", /^rur$/]];
const CURRENCIES = new Set(Intl.supportedValuesOf?.("currency") || ["UAH", "USD", "EUR", "PLN", "GBP", "RUB"]);
/** Валюта з файлу → код ISO («грн.» → UAH, «$» → USD); "" — не впізнано («у.о.»), вгадувати не беремося. */
function currencyOf(v) {
	const t = String(v).trim().toLowerCase().replace(/\.+$/, ""), code = CUR_NAMES.find(([, re]) => re.test(t))?.[0] || t.toUpperCase();
	return CURRENCIES.has(code) ? code : "";
}
/** Файл → { text, encoding }. Excel зберігає CSV у Windows-1251 або UTF-16, постачальники YML — у Windows-1251. Оголошенню в самому XML віримо,
 * лише коли це не UTF-8: файл могли перезберегти. Кілька пошкоджених літер кодування не міняють. */
export function decodeFile(buf) {
	const b = new Uint8Array(buf), bom = b[0] === 0xff && b[1] === 0xfe ? "utf-16le" : b[0] === 0xfe && b[1] === 0xff ? "utf-16be" : "";
	if (bom) return { text: new TextDecoder(bom).decode(b), encoding: bom };
	const text = new TextDecoder("utf-8").decode(b), bad = text.split("\uFFFD").length - 1;
	if (!bad || (text.match(/[^\x00-\x7f\uFFFD]/g) || []).length > bad) return { text, encoding: "utf-8" };
	const said = /^\s*<\?xml[^>]*encoding=["']([\w-]+)["']/i.exec(text)?.[1] || "";
	for (const encoding of [/^utf-?8$/i.test(said) ? "" : said, "windows-1251"]) if (encoding) try { return { text: new TextDecoder(encoding).decode(b), encoding: encoding.toLowerCase() }; } catch {} // невідома назва
}

export default function initProductsIO(ctx) {
	const {
		D, Store, ic, uid, toast, modal, closeModal, rerender, downloadFile, attrFields, fieldLabel, newItem, uniqueSlug,
		catOf, siteBase, pageURL, itemPath, productDir, shopProducts, moveSlug, crmLocked, crmIdOf, variantField, variantsOf, variantPrice, isAvail, addSizes, dropSize,
	} = ctx;
	let pending = null; // план імпорту, показаний у вікні

	const exportList = () => live(D.products);
	/** Опис товару в YML; без опису — назва. */
	const descHTML = (p) => mdFeedHTML(p.description) || xmlEsc(p.title);
	/** HTML опису з YML → текст; пункти списків лишаються пунктами. */
	const descText = (html) => htmlToText(String(html).replace(/<li\b[^>]*>\s*/gi, "- ").replace(/\s*<\/li>\s*/gi, "<br>").replace(/<\/?[uo]l\b[^>]*>/gi, "</p>"));
	const offersOf = (p) => (variantsOf(p).length ? variantsOf(p).map((v) => [p, v]) : [[p, null]]).filter(([, v]) => Number(v ? variantPrice(p, v) : p.price) > 0); // ціна буває й лише в розмірах
	const saleList = () => shopProducts().filter((p) => offersOf(p).length); // те саме, що й у feed.xml сайту
	function productsCSV(list = exportList()) {
		const cols = csvCols(attrFields(), catOf);
		return "\uFEFF" + [cols.map(([k]) => k).join(";"), ...list.map((p) => cols.map(([, f]) => csvCell(f(p))).join(";"))].join("\r\n") + "\r\n";
	}
	function productsYML(list = saleList()) {
		const base = siteBase();
		const abs = (u) => (!u ? "" : /^(?:https?:)?\/\//i.test(u) ? u : base ? base + "/" + encodePath(String(u).replace(/^\/+/, "")) : u);
		const cats = live(D.categories);
		const catId = new Map(cats.map((c, i) => [c.id, i + 1]));
		const curs = [...new Set(list.map((p) => p.currency || "UAH"))];
		const d = new Date(), pad = (n) => String(n).padStart(2, "0");
		const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
		const param = (n, v) => (has(v) ? `<param name="${xmlEsc(n)}">${xmlEsc(v)}</param>` : "");
		const group = (p) => [...(String(attrFields().filter((f) => f.site.role === "model").map((f) => p[f.slug])[0] ?? "").trim().toLowerCase() || p.id)].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 999999937, 7); // майданчики чекають число
		const offers = list.flatMap(offersOf).map(([p, v]) => {
			const cost = v ? variantPrice(p, v) : p.price, sku = v && has(v.sku) ? v.sku : p.sku;
			const pics = [p.image, ...(p.gallery || [])].map(imgSrc).filter(Boolean).map(abs).slice(0, 15);
			return `<offer id="${xmlEsc(v ? `${p.id}-${v.id}` : p.id)}"${v ? ` group_id="${group(p)}"` : ""} available="${(v ? v.inStock !== false : isAvail(p)) ? "true" : "false"}">
<url>${xmlEsc(base ? pageURL(productDir(p)) : itemPath("products", p) + "/")}</url>
<price>${xmlEsc(cost ?? "")}</price>${Number(p.compareAt) > Number(cost) ? `<oldprice>${xmlEsc(p.compareAt)}</oldprice>` : ""}
<currencyId>${xmlEsc(p.currency || "UAH")}</currencyId>${catId.has(p.category) ? `<categoryId>${catId.get(p.category)}</categoryId>` : ""}
${pics.map((u) => `<picture>${xmlEsc(u)}</picture>`).join("")}
<name>${xmlEsc(p.title)}</name>${has(p.brand) ? `<vendor>${xmlEsc(p.brand)}</vendor>` : ""}${has(sku) ? `<vendorCode>${xmlEsc(sku)}</vendorCode>` : ""}
<description>${cdata(descHTML(p))}</description>
${attrFields().filter((f) => f.slug !== "brand").map((f) => param(fieldLabel(f), f.type === "variants" ? v?.name : f.type === "text" ? lines(p[f.slug]).join("; ") : p[f.slug])).join("")}
</offer>`;
		});
		return `<?xml version="1.0" encoding="UTF-8"?>
<yml_catalog date="${date}">
<shop>
<name>${xmlEsc(D.site.title)}</name>
<company>${xmlEsc(D.site.business?.legalName || D.site.business?.name || D.site.title)}</company>
<url>${xmlEsc(base || "")}</url>
<currencies>${curs.map((c) => `<currency id="${xmlEsc(c)}" rate="${c === "UAH" ? 1 : "CB"}"/>`).join("")}</currencies>
<categories>
${cats.map((c) => `<category id="${catId.get(c.id)}">${xmlEsc(c.title)}</category>`).join("\n")}
</categories>
<offers>
${offers.join("\n")}
</offers>
</shop>
</yml_catalog>
`;
	}
	function exportProducts(kind) {
		const all = exportList(), list = kind === "yml" ? saleList() : all, left = all.length - list.length;
		if (!all.length) return toast("Немає товарів для експорту", true);
		if (!list.length) return toast("У YML ідуть лише опубліковані товари з ціною, а таких немає. Усі товари — в CSV", true);
		const day = new Date().toISOString().slice(0, 10);
		if (kind === "yml") downloadFile(`products-${day}.yml`, productsYML(list), "application/xml");
		else downloadFile(`products-${day}.csv`, productsCSV(list), "text/csv;charset=utf-8");
		toast(`Експортовано товарів: ${list.length}${left ? `. Чернетки, приховані й товари без ціни в YML не йдуть: ${left}` : ""}`, false, left ? 5000 : undefined);
	}

	/** Типові підписи готових полів до 26.12.2026: з ними лишилися збережені раніше файли. */
	const OLD_NAMES = { "oem-номер": "oem", "oem-номери": "oem", "oem-номери (через кому)": "oem", "сумісність: марка, модель, роки, двигун (по одному на рядок)": "compat" };
	/** Назви характеристик у чужому файлі → поле товару: за типовим підписом (файл міг бути збережений до перейменування), нинішнім і за ключем. */
	const attrNames = () => {
		const own = attrFields(), mine = (slug) => own.some((f) => f.slug === slug);
		return Object.fromEntries([...Object.entries(OLD_NAMES).filter(([, slug]) => mine(slug)), ...[...PRODUCT_FIELDS.filter((d) => mine(d.slug)), ...own].flatMap((f) => [f.label, f.site.label, f.slug].filter(has).map((x) => [x.trim().toLowerCase(), f.slug]))]);
	};

	/** CSV за RFC 4180; роздільник (; , або табуляція) визначається за першим рядком або рядком «sep=;» від Excel.
	 * _line — номер рядка таблиці, як у Excel: порожні рядки рахуються, а комірка на кілька рядків — ні. */
	function parseCSV(text) {
		text = text.replace(/^\uFEFF/, "");
		const sep = /^"?sep=([;,\t])"?[;,\t]*(?:\r\n|\r|\n)/i.exec(text);
		if (sep) text = text.slice(sep[0].length);
		const first = text.slice(0, text.search(/\r?\n|$/));
		const delim = sep?.[1] || [";", ",", "\t"].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
		const rows = [], at = []; // at — номер кожного рядка rows
		let row = [], cell = "", q = false, line = sep ? 2 : 1;
		const end = () => { if (row.some((x) => x !== "")) { rows.push(row); at.push(line); } row = []; line++; };
		for (let i = 0; i < text.length; i++) {
			const c = text[i];
			if (q) {
				if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
				else cell += c;
			} else if (c === '"' && cell === "") q = true;
			else if (c === delim) { row.push(cell); cell = ""; }
			else if (c === "\n" || c === "\r") {
				if (c === "\r" && text[i + 1] === "\n") i++;
				row.push(cell); cell = "";
				end();
			} else cell += c;
		}
		row.push(cell);
		end();
		if (!rows.length) return [];
		const ALIAS = { ...attrNames(), назва: "title", name: "title", артикул: "sku", ціна: "price", "стара ціна": "compareAt", oldprice: "compareAt", "акція діє до": "saleUntil", "позначка на фото": "badge", валюта: "currency", категорія: "category", опис: "description", фото: "image", picture: "image", vendor: "brand", vendorcode: "sku", наявність: "inStock", available: "inStock" };
		const known = new Map(csvCols(attrFields(), catOf).map(([k]) => [k.toLowerCase(), k]));
		const head = rows[0].map((h) => { const k = h.trim().toLowerCase(); return known.get(k) || ALIAS[k] || h.trim(); });
		return rows.slice(1).map((r, n) => {
			const o = { _line: at[n + 1] };
			head.forEach((h, i) => { if (h && r[i] !== undefined) o[h] = r[i].trim(); });
			return o;
		});
	}
	function parseYML(text) {
		const doc = new DOMParser().parseFromString(text, "application/xml");
		if (doc.querySelector("parsererror")) throw new Error("файл не схожий на XML");
		const cats = new Map([...doc.querySelectorAll("categories > category")].map((c) => [c.getAttribute("id"), c.textContent.trim()]));
		const txt = (el, sel) => el.querySelector(sel)?.textContent.trim() ?? undefined;
		const PARAM = { ...attrNames(), "показувати в магазині": "active" };
		const sizeKey = variantField()?.slug, anySize = !!sizeKey && SIZE_PARAM.test(fieldLabel(variantField()).trim()), multi = new Set(attrFields().filter((f) => f.type === "text").map((f) => f.slug));
		const site = siteBase(), own = (u) => /^\/(?!\/)/.test(u) || (site && u.toLowerCase().startsWith(site.toLowerCase() + "/")); // з адреси чужого сайту slug не беремо
		return joinSizes([...doc.querySelectorAll("offers > offer")].map((o) => {
			const r = { id: o.getAttribute("id") || undefined, title: txt(o, "name") ?? txt(o, "model"), price: txt(o, "price"), compareAt: txt(o, "oldprice"), currency: txt(o, "currencyId"), sku: txt(o, "vendorCode"), brand: txt(o, "vendor") };
			const av = o.getAttribute("available");
			if (av != null) r.inStock = av !== "false" ? "1" : "0";
			const cid = txt(o, "categoryId");
			if (cid && cats.has(cid)) r.category = cats.get(cid);
			const pics = [...o.querySelectorAll("picture")].map((x) => x.textContent.trim()).filter(Boolean);
			if (pics.length) { r.image = pics[0]; r.gallery = pics.slice(1).join(" | "); }
			const d = o.querySelector("description");
			if (d) { r.description = descText(d.textContent); r.plain = true; } // plain — опис без оформлення, навіть коли в товарі воно є
			const url = txt(o, "url");
			if (url && own(url)) r.slug = decodeSafe(url.replace(/[?#].*$/, "").replace(/\/+$/, "").split("/").pop() || "");
			for (const p of o.querySelectorAll("param")) {
				const name = (p.getAttribute("name") || "").trim(), k = PARAM[name.toLowerCase()] || (anySize && SIZE_PARAM.test(name) ? sizeKey : "");
				if (!k) continue;
				if (k === sizeKey && has(r[k])) { r[k] += "\n" + p.textContent.trim(); continue; } // кілька розмірів в одному offer
				r[k] = k === "active" ? (/^(ні|no|0|false)$/i.test(p.textContent.trim()) ? "0" : "1") : multi.has(k) ? p.textContent.split(/;\s*/).join("\n") : p.textContent.trim();
			}
			r.group = o.getAttribute("group_id") || undefined;
			r.color = r.color ?? [...o.querySelectorAll("param")].find((p) => /^(колір|цвет|colou?r|kolor|farbe)$/i.test((p.getAttribute("name") || "").trim()))?.textContent.trim();
			for (const k of Object.keys(r)) if (r[k] === undefined) delete r[k];
			return r;
		}));
	}
	/** Розміри одного товару в YML — окремі offer зі спільним group_id: складаємо їх назад в один товар. Різний колір — різні товари.
	 * Без group_id offer — сам по собі товар зі своїм розміром (lone): наявному товару такий розмір не дістається, бо решти його розмірів файл не знає (knowsAll). */
	function joinSizes(rows) {
		const f = variantField(), out = [], groups = new Map(), mine = new Map(D.products.flatMap((p) => variantsOf(p).map((v) => [`${p.id}-${v.id}`, p.id])));
		for (const { group, ...r } of rows) {
			const names = f ? lines(r[f.slug]) : [], key = `${group}|${r.color || ""}|${mine.get(r.id) || ""}`;
			if (f) delete r[f.slug];
			if (!names.length) { out.push(r); continue; }
			const own = names.map((name) => ({ name, price: num(r.price), sku: r.sku || "", inStock: r.inStock !== "0" }));
			if (group && groups.has(key)) { const x = groups.get(key); x.sizes.push(...own); x.titles.add(r.title); continue; }
			const x = { ...r, id: mine.get(r.id) || r.id, sizes: own, ...(group ? {} : { lone: true }) };
			if (group) Object.assign(x, { titles: new Set([r.title]), known: mine.has(r.id) });
			groups.set(group ? key : x, x);
			out.push(x);
		}
		for (const x of groups.values()) {
			// розмір у назві («Сукня, розмір S») зайвий. Назви всіх розмірів однакові — він не в назві: «Кросівки 42» лишаються при своїй
			if (x.titles?.size > 1 || (x.titles && !x.known && x.sizes.length === 1)) x.title = noSize(x.title, x.sizes[0].name, f);
			delete x.titles;
			delete x.known;
			const sku = new Set(x.sizes.map((s) => s.sku));
			if (sku.size > 1) delete x.sku; // артикул у кожного розміру свій
			x.sizes = x.sizes.filter((s, i, all) => all.findIndex((y) => y.name.toLowerCase() === s.name.toLowerCase()) === i).map((s) => ({ ...s, price: s.price && s.price !== num(x.price) ? s.price : null, sku: sku.size > 1 ? s.sku : "" }));
			x.inStock = x.sizes.some((s) => s.inStock) ? "1" : "0";
		}
		return out;
	}
	/** Назва без розміру в кінці. Лише окремим словом: «Костюм» не закінчується розміром «М», а «Кросівки 2026» — розміром «26». */
	function noSize(title, size, f) {
		const at = has(title) && title.toLowerCase().endsWith(size.toLowerCase()) ? title.length - size.length : 0;
		if (!at || /[\p{L}\p{N}]/u.test(title[at - 1])) return title;
		return title.slice(0, at).replace(new RegExp(`[\\s,(-]*(${fieldLabel(f).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}|розмір|размер|size|р\\.)?[\\s:(-]*$`, "i"), "") || title;
	}

	/** Назва й адреса наявного товару у файлі, якщо вони інші: { title, slug }. Адреса, зайнята іншим товаром, не береться. */
	function renamed(p, r) {
		const title = has(r.title) ? r.title.replace(/\r/g, "") : "", slug = has(r.slug) ? safeSlug(r.slug) : "", own = String(p.title || "").trim();
		const same = title === own || (r.lone && r.sizes.length === 1 && noSize(title, r.sizes[0].name, variantField()) === own); // «Костюм, розмір M» — той самий «Костюм»
		return {
			title: same ? "" : title,
			slug: slug !== p.slug && !D.products.some((x) => x !== p && !x.deleted && x.slug.toLowerCase() === slug.toLowerCase()) ? slug : "",
		};
	}
	/** Чи можна взяти «ID у CRM» із файлу. Товар уже звʼязаний зі «Складом» — ні, як і у формі: замовлення й залишок лишилися б під старим ID. */
	const crmFree = (p, id) => !crmIdOf(p) || crmIdOf(p) === String(id).trim() || !crmLocked(p);
	/** Адреса, яку товар із кошика отримає, коли повернеться: своя або, якщо її вже має інший товар, вільна — як у нового. */
	const backSlug = (p) => uniqueSlug(D.products, p.slug || slugify(p.title) || uid().toLowerCase());
	const code = (s) => String(s ?? "").trim().toLowerCase();
	/** Розміри з рядка файлу: [{ name, price, … }] — назви не довші, ніж їх тримає форма, і без повторів; null — у файлі про них нічого. */
	const rowSizes = (r) => {
		const f = variantField(), list = f ? r.sizes || (has(r[f.slug]) ? sizesFrom(r[f.slug]) : null) : null;
		return list && list.map((x) => ({ ...x, name: x.name.slice(0, SIZE_MAX).trim() })).filter((x, i, all) => all.findIndex((y) => code(y.name) === code(x.name)) === i);
	};
	/** Чи знає рядок про всі розміри товару. Offer без group_id (lone) називає лише свій: його ціна й наявність — не ціна й наявність усього товару. */
	const knowsAll = (p, r) => !r.lone || (variantsOf(p).length > 0 && variantsOf(p).every((v) => r.sizes.some((x) => code(x.name) === code(v.name))));
	/** id із файлу → id товару: безпечний лишається, у решті («x.1», кирилиця) небезпечні знаки стають кодами. Завжди однаково, тож наступний імпорт того самого файлу знайде той самий товар. */
	const fileId = (id) => {
		const own = String(id ?? "").trim(), safe = SAFE_ID.test(own) ? own : own.replace(/[^a-z\d-]/gi, (c) => "_" + c.codePointAt(0).toString(16));
		return SAFE_ID.test(safe) ? safe : "";
	};
	const lineOf = (records, i) => records[i]._line ?? i + 2; // «Наповнення» дає частину рядків файлу, тож їхній номер приходить із ними
	/**
	 * Який товар оновлює кожен рядок файлу: [{ target, same, why }]. Один товар — один рядок: інакше лишилась би ціна останнього.
	 * Спершу — за id, далі — за артикулом, далі — за адресою. Той самий артикул у кількох рядків або товарів розрізняє назва; не розрізнила —
	 * рядок пропускається з поясненням (why), а не вгадується. ok(i) — рядок без помилок, товар може забрати лише такий.
	 */
	function matchRows(records, ok) {
		const all = D.products, alive = live(all), out = records.map(() => ({ target: null, same: false, why: "" })), taken = new Map(); // товар → рядок файлу
		const bySku = (list) => { const m = new Map(); for (const p of list) if (has(p.sku)) m.set(code(p.sku), [...(m.get(code(p.sku)) || []), p]); return m; };
		const byId = new Map(all.map((p) => [p.id, p])), groups = new Map(), skuAlive = bySku(alive), skuAll = bySku(all);
		const again = (i, what, p) => { out[i].why = `${what}, що в рядку ${lineOf(records, taken.get(p))}`; };
		const take = (i, p) => { out[i].target = p; if (ok(i)) taken.set(p, i); };
		records.forEach((r, i) => {
			const p = has(r.id) && (byId.get(r.id) || byId.get(fileId(r.id)));
			if (!p) { if (has(r.sku)) groups.set(code(r.sku), [...(groups.get(code(r.sku)) || []), i]); return; }
			out[i].same = true;
			if (taken.has(p)) again(i, `id «${r.id}» той самий`, p); else take(i, p);
		});
		for (const [sku, rows] of groups) {
			const mine = skuAlive.get(sku) || (skuAll.get(sku) || []).slice(-1); // з кошика — лише коли живого немає
			const free = mine.filter((p) => !taken.has(p)), titled = (p, i) => has(records[i].title) && code(p.title) === code(records[i].title);
			if (mine.length === 1 && free.length === 1 && rows.length === 1) { take(rows[0], free[0]); continue; }
			const rest = rows.filter((i) => {
				const named = mine.filter((p) => titled(p, i));
				if (named.length !== 1) return true;
				if (taken.has(named[0])) { if (has(records[i].id)) return true; again(i, `артикул «${records[i].sku}» і назва ті самі`, named[0]); } else take(i, named[0]);
				return false;
			});
			const left = mine.filter((p) => !taken.has(p));
			for (const i of rest) {
				if (left.length) out[i].why = `артикул «${records[i].sku}» ${mine.length > 1 ? `мають кілька товарів (${mine.length})` : `у файлі мають кілька рядків (${rows.length})`}, а за назвою не видно, який оновити. Додайте id або точну назву`;
				else if (mine.length && !has(records[i].id)) again(i, `артикул «${records[i].sku}» той самий`, mine[0]); // з іншим id — ще один варіант, новий товар
			}
		}
		const bySlug = new Map([...all.filter((p) => p.deleted), ...alive].filter((p) => has(p.slug)).map((p) => [code(p.slug), p])); // живі — останні: та сама адреса в кошику їх не перекриває
		records.forEach((r, i) => {
			const p = !out[i].target && !out[i].why && has(r.slug) && !skuAlive.has(code(r.sku)) && bySlug.get(code(r.slug));
			if (p) taken.has(p) ? again(i, `адреса «${r.slug}» та сама`, p) : take(i, p);
		});
		return out;
	}
	/** План імпорту: що оновити, що створити, які рядки пропустити (skip — з номером рядка, bad — { r, why }); names — оновлювані товари з іншою назвою чи адресою;
	 * dates — рядки, де «Акція діє до» — не дата (у товарі лишається, як було); lone — наявні товари, яким не дістався розмір із offer без group_id. */
	function planImport(records) {
		const plan = { update: [], create: [], unpriced: 0, skip: [], bad: [], names: [], back: [], crmKept: [], dates: [], lone: [], newCats: new Set() };
		const fresh = []; // нові товари з файлу: той самий товар двічі не створювати
		const catFind = (r) => live(D.categories).find((c) => (has(r.categorySlug) && code(c.slug) === code(r.categorySlug)) || (has(r.category) && (code(c.title) === code(r.category) || code(c.slug) === code(r.category))));
		const notNum = (r) => [["ціна", r.price], ["стара ціна", r.compareAt]].find(([, v]) => Number.isNaN(num(v)));
		const faults = records.map((r) => notNum(r) ? `${notNum(r)[0]} «${notNum(r)[1]}» — не число`
			: has(r.currency) && !currencyOf(r.currency) ? `валюта «${r.currency}» невідома, впишіть код, напр. UAH або USD` : "");
		const found = matchRows(records, (i) => !faults[i]);
		records.forEach((r, i) => {
			const line = lineOf(records, i), { target, same, why } = found[i], name = has(r.title) ? `«${r.title}» — ` : "";
			const skip = (text) => { plan.skip.push(`рядок ${line}: ${text}`); plan.bad.push({ r, why: text }); };
			if (faults[i]) return skip(faults[i]);
			if (why) return skip(name + why);
			if (!target && !has(r.title)) return skip("немає назви");
			if (!target) {
				// однаковий артикул при різних id — різні товари (варіанти в YML); без id товар впізнають за артикулом, як і наявні
				const twin = fresh.find((x) => (has(r.id) && has(x.r.id) ? code(x.r.id) === code(r.id) : has(r.sku) && code(x.r.sku) === code(r.sku)));
				if (twin) return skip(`«${r.title}» — ${has(r.id) && has(twin.r.id) ? `id «${r.id}»` : `артикул «${r.sku}»`} той самий, що в рядку ${twin.line}`);
				fresh.push({ r, line });
				if (!(num(r.price) > 0) && !rowSizes(r)?.some((x) => x.price > 0)) plan.unpriced++; // на сайті — «Ціну уточнюйте»
			}
			if ((has(r.category) || has(r.categorySlug)) && !catFind(r)) plan.newCats.add(r.category || r.categorySlug);
			const x = { r, target, catFind, byId: same, to: target && renamed(target, r) };
			(target ? plan.update : plan.create).push(x);
			if (x.to?.title || x.to?.slug) plan.names.push(x);
			if (has(r.saleUntil) && dayOf(r.saleUntil) == null) plan.dates.push({ r, line });
			if (target && !knowsAll(target, r)) plan.lone.push(target);
			if (target?.deleted && has(r.title)) plan.back.push(target);
			if (target && has(r.crmId) && !crmFree(target, r.crmId)) plan.crmKept.push(target);
		});
		plan.own = plan.names.every((x) => x.byId);
		return plan;
	}
	function applyImport(plan, { create = true, draft = false, makeCats = true, names = plan.own } = {}) {
		const now = nowISO();
		const catBy = (name) => {
			const k = String(name || "").trim().toLowerCase();
			let c = live(D.categories).find((x) => x.title.toLowerCase() === k || x.slug.toLowerCase() === k);
			if (!c && makeCats && k) {
				c = { id: uid(), slug: uniqueSlug(D.categories, slugify(name) || uid().toLowerCase()), title: String(name).trim(), status: "published", description: "", image: null, created: now, updated: now, published: now, deleted: null };
				D.categories.push(c);
			}
			return c;
		};
		/** Свої адреси (https://сайт/media/x.webp) → шлях медіатеки media/x.webp, щоб працювали зменшені копії. */
		const base = siteBase();
		const localPic = (u) => {
			u = String(u || "").trim();
			if (base && u.toLowerCase().startsWith(base.toLowerCase() + "/media/")) u = u.slice(base.length + 1);
			else if (/^\/media\//.test(u)) u = u.slice(1);
			if (/^[a-z][a-z\d+.-]*:/i.test(u) && !/^https?:/i.test(u)) return ""; // javascript:, data: тощо
			if (/^media\//.test(u)) u = decodeSafe(u);
			return u;
		};
		/** Заповнені комірки → у товар: порожня нічого не стирає, те саме значення в іншому записі («100» і 100, фото рядком чи обʼєктом) — не зміна; назва й адреса — окремо. */
		const fill = (p, r) => {
			const put = (k, v, mean = lines) => { if (JSON.stringify(mean(p[k])) !== JSON.stringify(mean(v))) p[k] = v; };
			const text = (v) => String(v ?? "").replace(/\r/g, "").trim(), shown = (v) => v !== false;
			if (has(r.crmId) && crmFree(p, r.crmId)) put("crmId", r.crmId.trim());
			const whole = knowsAll(p, r) || !variantsOf(p).length; // артикул і ціна одного розміру — не артикул і ціна товару
			for (const k of [...(whole ? ["sku"] : []), "imageAlt", ...attrFields().filter((f) => f.type !== "variants").map((f) => f.slug)]) if (has(r[k])) put(k, r[k].replace(/\r/g, ""));
			if (has(r.description) && !(r.plain && text(r.description) === descText(descHTML(p)))) put("description", r.description.replace(/\r/g, ""), text);
			if (whole && has(r.price)) put("price", num(r.price), num);
			if (whole && has(r.compareAt)) put("compareAt", num(r.compareAt) || null, (v) => num(v) || null); // 0 — прибрати стару ціну
			if (has(r.saleUntil) && dayOf(r.saleUntil) != null) put("sale_until", dayOf(r.saleUntil), (v) => v || "");
			if (has(r.badge)) put("badge", r.badge.trim());
			if (has(r.currency)) put("currency", currencyOf(r.currency) || p.currency, (v) => v || "UAH");
			if (has(r.inStock)) put("inStock", inStockOf(r.inStock), shown);
			if (has(r.active)) put("active", yes(r.active), shown);
			if (has(r.noPostomat)) put("noPostomat", yes(r.noPostomat), Boolean);
			if (has(r.status) && ["published", "draft"].includes(r.status)) p.status = r.status;
			if (has(r.image) && localPic(r.image)) put("image", localPic(r.image), imgSrc);
			if (has(r.gallery)) put("gallery", r.gallery.split(/\s*\|\s*|\n/).map(localPic).filter(Boolean).slice(0, 12), (v) => (v || []).map(imgSrc));
			if (has(r.category) || has(r.categorySlug)) put("category", (r.categorySlug && live(D.categories).find((c) => c.slug.toLowerCase() === String(r.categorySlug).toLowerCase())) ?.id || catBy(r.category || r.categorySlug)?.id || p.category || null, (v) => v || null);
			for (const [k, v] of [["title", r.seoTitle], ["description", r.seoDescription]]) if (has(v) && text(p.seo?.[k]) !== text(v)) (p.seo ??= {})[k] = v;
		};
		/** Розміри з файлу — увесь список: чого в ньому немає, те з товару зникає (позиція в CRM лишається). Наявний розмір упізнаємо за назвою, його ID і залишок у CRM не чіпаємо. */
		const sizes = (p, r) => {
			const list = rowSizes(r);
			if (list?.length && sizesText(list) !== sizesText(p.variants)) {
				for (const v of variantsOf(p)) if (!list.some((x) => code(x.name) === code(v.name))) dropSize(p, v);
				addSizes(p, list.map((x) => x.name), true);
				p.variants = list.map((x) => {
					const v = p.variants.find((y) => code(y.name) === code(x.name));
					Object.assign(v, { price: x.price }, has(x.sku) ? { sku: x.sku } : {});
					if (!v.crmLinked && !v.crmPending) v.inStock = x.inStock; // далі наявність рахує залишок CRM
					return v;
				});
			}
			if (variantsOf(p).length) p.inStock = isAvail(p);
		};
		let up = 0, cr = 0;
		for (const { r, target, to, named } of plan.update) { // named — назву вписала людина, а не файл
			const was = JSON.stringify(target), hidden = target.status !== "published";
			if ((names || named) && to.title) target.title = to.title;
			if (names && to.slug && renamed(target, r).slug) moveSlug(target, to.slug); // ще раз: адресу міг щойно зайняти інший рядок файлу
			fill(target, r);
			if (hidden && target.status === "published") target.published ||= now;
			sizes(target, knowsAll(target, r) ? r : {});
			if (target.deleted && has(r.title)) {
				target.slug = backSlug(target); // без moveSlug: стара адреса й посилання на неї — вже іншого товару
				target.deleted = null;
			}
			if (JSON.stringify(target) === was) continue; // те саме, що й було: дата «Оновлено» і lastmod у sitemap лишаються
			target.updated = now;
			up++;
		}
		if (create) for (const { r } of plan.create) {
			const p = { ...newItem("products"), title: r.title.replace(/\r/g, ""), id: D.products.some((x) => x.id === fileId(r.id)) ? uid() : fileId(r.id) || uid(), status: draft ? "draft" : "published", created: now, updated: now, published: null, deleted: null };
			delete p.isNew;
			fill(p, r);
			if (draft) p.status = "draft";
			p.slug = uniqueSlug(D.products, has(r.slug) ? safeSlug(r.slug) : slugify(p.title) || uid().toLowerCase());
			if (p.status === "published") p.published = now;
			sizes(p, r);
			D.products.push(p);
			cr++;
		}
		if (up || cr) Store.touch("base");
		return { up, cr, same: plan.update.length - up };
	}
	const titles = (list) => list.slice(0, 3).map((p) => p.title).join(", ") + (list.length > 3 ? "…" : "");
	/** Прочитати файл і показати план; записує applyPlanned — кнопка «Імпортувати» у вікні. */
	async function openImport(f) {
		let records, encoding;
		try {
			const file = decodeFile(await f.arrayBuffer()), text = file.text;
			encoding = file.encoding;
			records = /^\s*(?:\uFEFF)?\s*</.test(text) ? parseYML(text) : parseCSV(text);
		} catch (e) {
			return toast(`${f.name}: ${e.message}`, true);
		}
		if (!records.length) return toast(`${f.name}: товарів не знайдено`, true);
		const plan = pending = planImport(records), at = (p, slug = p.slug) => esc(itemPath("products", { ...p, slug }));
		modal(`<div class="modal">
			<div class="modal-head"><h3>Імпорт товарів</h3><button class="btn btn-ghost btn-sm btn-icon" data-act="close">${ic("x")}</button></div>
			<div class="modal-body">
				<p class="muted" style="margin-top:0">${esc(f.name)} · рядків: ${records.length}${encoding === "utf-8" ? "" : ` · кодування ${esc(encoding)}`}</p>
				<dl class="dl"><dt>Оновити</dt><dd><b>${plan.update.length}</b> ${plan.update.length ? `<span class="faint">(${esc(titles(plan.update.map((x) => x.target)))})</span>` : ""}</dd>
					<dt>Створити</dt><dd><b>${plan.create.length}</b></dd>
					${plan.back.length ? `<dt>Повернути з кошика</dt><dd><b>${plan.back.length}</b> <span class="faint">(${esc(titles(plan.back))})</span>${((moved) => (moved.length ? `<div class="hint">Адресу вже має інший товар, тож буде нова: ${moved.slice(0, 5).map((p) => `«${esc(p.title)}» → ${at(p, backSlug(p))}`).join("<br>")}${moved.length > 5 ? "<br>…" : ""}</div>` : ""))(plan.back.filter((p) => backSlug(p) !== p.slug))}</dd>` : ""}
					${plan.crmKept.length ? `<dt>«ID у CRM» лишиться свій</dt><dd><b>${plan.crmKept.length}</b> <span class="faint">(${esc(titles(plan.crmKept))})</span><div class="hint">Товар уже звʼязаний зі «Складом» CRM: інший ID з файлу розірвав би звʼязок із замовленнями.</div></dd>` : ""}
					${plan.dates.length ? `<dt>Не дата акції</dt><dd><b>${plan.dates.length}</b><div class="hint err">${plan.dates.slice(0, 5).map(({ r, line }) => `рядок ${esc(line)}: «${esc(r.saleUntil)}»`).join("<br>")}${plan.dates.length > 5 ? "<br>…" : ""}</div><div class="hint">Решту рядка буде взято, а «Акція діє до» лишиться, як є. Дату пишіть так: 31.01.2027.</div></dd>` : ""}
					${plan.lone.length ? `<dt>Розмір не взято</dt><dd><b>${plan.lone.length}</b> <span class="faint">(${esc(titles(plan.lone))})</span><div class="hint">У файлі ці розміри не зібрано в один товар (немає group_id), тож розміри наявних товарів лишаться, як є. Ціна товару, у якого є й інші розміри, — теж.</div></dd>` : ""}
					${plan.names.length ? `<dt>Інша назва чи адреса</dt><dd><b>${plan.names.length}</b><div class="hint">${plan.names.slice(0, 5).map(({ target: p, to }) => `«${esc(p.title)}»${to.title ? ` → «${esc(to.title)}»` : ""}${to.slug ? `${to.title ? "; " : ": "}${at(p)} → ${at(p, to.slug)}` : ""}`).join("<br>")}${plan.names.length > 5 ? "<br>…" : ""}</div></dd>` : ""}
					${plan.newCats.size ? `<dt>Нові категорії</dt><dd>${[...plan.newCats].map((c) => `<span class="tag">${esc(c)}</span>`).join(" ")}</dd>` : ""}
					${plan.unpriced ? `<dt>Нові без ціни</dt><dd>${plan.unpriced}<div class="hint">На сайті буде «Ціну уточнюйте», у кошик їх не покласти. Ціну впишете пізніше.</div></dd>` : ""}
					${plan.skip.length ? `<dt>Пропущено</dt><dd><b>${plan.skip.length}</b><div class="hint err">${plan.skip.slice(0, 6).map(esc).join("<br>")}${plan.skip.length > 6 ? "<br>…" : ""}</div></dd>` : ""}</dl>
				${plan.names.length ? `<label class="check-row" style="margin-top:12px"><input type="checkbox" class="checkbox" id="imp-names" ${plan.own ? "checked" : ""}> Взяти назви й адреси наявних товарів із файлу</label>
				${plan.own ? (plan.names.some((x) => x.to.slug) ? `<div class="hint">Зі старої адреси опублікованого товару буде перенаправлення на нову.</div>` : "") : `<div class="hint">Ці товари знайдено не за id, тож файл, мабуть, не з цієї адмінки. Без позначки назви й адреси лишаться вашими, а ціна, опис, фото й решта полів — з файлу.</div>`}` : ""}
				<label class="check-row" style="margin-top:12px"><input type="checkbox" class="checkbox" id="imp-create" ${plan.create.length ? "checked" : "disabled"}> Створювати нові товари</label>
				<label class="check-row"><input type="checkbox" class="checkbox" id="imp-draft"> Нові товари — як чернетки</label>
				<label class="check-row"><input type="checkbox" class="checkbox" id="imp-cats" ${plan.newCats.size ? "checked" : "disabled"}> Створювати відсутні категорії</label>
				<div class="hint">Збіг шукається за id, артикулом і slug; один товар оновлює лише один рядок файлу. Порожні комірки не змінюють наявні поля; щоб прибрати стару ціну чи дату акції, впишіть 0. До «Зберегти» все можна скасувати через ⋯ → «Відкинути незбережені зміни»; після збереження попередні версії лишаються в ревізіях.</div>
			</div>
			<div class="modal-foot"><button class="btn" data-act="close">Скасувати</button><button class="btn btn-primary" data-act="import-apply" ${plan.update.length + plan.create.length ? "" : "disabled"}>Імпортувати</button></div></div>`);
	}
	function applyPlanned() {
		if (!pending) return;
		const on = (id) => document.getElementById(id)?.checked;
		const r = applyImport(pending, { create: on("imp-create"), draft: on("imp-draft"), makeCats: on("imp-cats"), names: on("imp-names") });
		pending = null;
		closeModal();
		rerender();
		toast(r.up || r.cr ? `Імпорт: оновлено ${r.up}, створено ${r.cr}${r.same ? `, без змін ${r.same}` : ""}. Натисніть «Зберегти»` : "Імпорт: змін немає, у товарах уже те саме, що й у файлі");
	}

	return { productsCSV, productsYML, exportProducts, parseCSV, parseYML, planImport, applyImport, openImport, applyPlanned };
}
