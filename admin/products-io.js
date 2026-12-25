/*
 * products-io.js — імпорт і експорт товарів: CSV і YML. Підвантажується з index.html (loadProductsIO) при першому імпорті чи експорті.
 * CSV — роздільник «;», UTF-8 з BOM (відкривається в Excel): усі товари. YML — Yandex Market Language (Rozetka, Prom, Hotline):
 * лише те, що продається на сайті, — опубліковані товари з ціною, без прихованих.
 * Імпорт зіставляє товари за id, потім за артикулом, потім за slug (живий товар важливіший за той, що в кошику); порожні комірки не чіпають наявні поля.
 * Назву й адресу наявного товару міняє лише з галочкою у вікні: сама вона стоїть, коли збіг за id (файл із цієї адмінки).
 * Файл може бути чужий: id — лише безпечні символи (SAFE_ID), адреси фото — лише http(s) і media/.
 * Спільні змінні й функції адмінки приходять через ctx: потрібна ще одна — допиши її і тут, і в loadProductsIO.
 */
import { PRODUCT_FIELDS, decodeSafe, encodePath, esc, has, htmlToText, imgSrc, lines, live, nowISO, paras, safeSlug, slugify, uncenter } from "./generator.js";

const SAFE_ID = /^(?!new$)[\w-]{1,64}$/; // id потрапляє в адреси й атрибути адмінки; «new» — адреса створення запису
/** Колонки CSV: [назва, значення(товар)]. attrs — характеристики зі схеми; самі назви потрібні й settings.js: полем товару вони бути не можуть. */
export const csvCols = (attrs, catOf) => [
	["id", (p) => p.id], ["slug", (p) => p.slug], ["title", (p) => p.title], ["status", (p) => p.status], ["sku", (p) => p.sku],
	["price", (p) => p.price], ["compareAt", (p) => p.compareAt], ["currency", (p) => p.currency], ["inStock", (p) => (p.inStock === false ? 0 : 1)], ["active", (p) => (p.active === false ? 0 : 1)], ["noPostomat", (p) => (p.noPostomat ? 1 : 0)],
	["category", (p) => catOf(p)?.title || ""], ["categorySlug", (p) => catOf(p)?.slug || ""], ...attrs.map((f) => [f.slug, (p) => p[f.slug]]),
	["description", (p) => p.description], ["image", (p) => imgSrc(p.image)], ["gallery", (p) => (p.gallery || []).map(imgSrc).filter(Boolean).join(" | ")], ["imageAlt", (p) => p.imageAlt],
	["crmId", (p) => p.crmId], ["seoTitle", (p) => p.seo?.title], ["seoDescription", (p) => p.seo?.description],
];
const csvCell = (v) => { const t = v == null ? "" : String(v); return /[";\n\r]/.test(t) || /^\s|\s$/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const xmlEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
const cdata = (s) => `<![CDATA[${String(s ?? "").replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
const num = (v) => { if (!has(v)) return null; const n = Number(String(v).replace(/\s/g, "").replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
const yes = (v) => !/^(0|ні|no|false|немає|нет|out)$/i.test(String(v).trim());
/** Наявність у файлі буває словами й числом: «немає в наявності», «нет в наличии», «out of stock», «під замовлення», «0 шт», «-». */
const NO_STOCK = [
	/^[-–—]/, /^0+([.,]0+)?(?![\d.,])/, // прочерк, відʼємний залишок, нуль з одиницею чи без
	/^(ні|немає|нема|нет|не|no|not|none|false|out)(?!\p{L})/u, /(?<!\p{L})(немає|нема|нет)$/u,
	/(?<!\p{L})(немає|нема|нет|не)\s+(в|у|на)\s/u, /відсутн|отсутств|недоступ|закінчи|закончи|розпродан|распродан|unavailable|sold\s*out|out\s*of\s*stock/,
	/(під|под)\s+(замовлен|заказ)|pre-?order|back-?order|очіку|ожида/,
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
		catOf, siteBase, pageURL, itemPath, productDir, shopProducts, moveSlug, crmLocked, crmIdOf,
	} = ctx;
	let pending = null; // план імпорту, показаний у вікні

	const exportList = () => live(D.products);
	const saleList = () => shopProducts().filter((p) => Number(p.price) > 0); // те саме, що й у feed.xml сайту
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
		const offers = list.map((p) => {
			const pics = [p.image, ...(p.gallery || [])].map(imgSrc).filter(Boolean).map(abs).slice(0, 15);
			const desc = paras(uncenter(p.description)).map((x) => `<p>${xmlEsc(x).replace(/\n/g, "<br>")}</p>`).join("");
			return `<offer id="${xmlEsc(p.id)}" available="${p.inStock === false ? "false" : "true"}">
<url>${xmlEsc(base ? pageURL(productDir(p)) : itemPath("products", p) + "/")}</url>
<price>${xmlEsc(p.price ?? "")}</price>${Number(p.compareAt) > Number(p.price) ? `<oldprice>${xmlEsc(p.compareAt)}</oldprice>` : ""}
<currencyId>${xmlEsc(p.currency || "UAH")}</currencyId>${catId.has(p.category) ? `<categoryId>${catId.get(p.category)}</categoryId>` : ""}
${pics.map((u) => `<picture>${xmlEsc(u)}</picture>`).join("")}
<name>${xmlEsc(p.title)}</name>${has(p.brand) ? `<vendor>${xmlEsc(p.brand)}</vendor>` : ""}${has(p.sku) ? `<vendorCode>${xmlEsc(p.sku)}</vendorCode>` : ""}
<description>${cdata(desc || xmlEsc(p.title))}</description>
${attrFields().filter((f) => f.slug !== "brand").map((f) => param(fieldLabel(f), f.type === "text" ? lines(p[f.slug]).join("; ") : p[f.slug])).join("")}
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

	/** Назви характеристик у чужому файлі → поле товару: за типовим підписом (файл міг бути збережений до перейменування), нинішнім і за ключем. */
	const attrNames = () => Object.fromEntries([...PRODUCT_FIELDS.filter((d) => attrFields().some((f) => f.slug === d.slug)), ...attrFields()].flatMap((f) => [f.label, f.site.label, f.slug].filter(has).map((x) => [x.trim().toLowerCase(), f.slug])));

	/** CSV за RFC 4180; роздільник (; , або табуляція) визначається за першим рядком. */
	function parseCSV(text) {
		text = text.replace(/^\uFEFF/, "");
		const first = text.slice(0, text.search(/\r?\n|$/));
		const delim = [";", ",", "\t"].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
		const rows = [];
		let row = [], cell = "", q = false;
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
				if (row.some((x) => x !== "")) rows.push(row);
				row = [];
			} else cell += c;
		}
		row.push(cell);
		if (row.some((x) => x !== "")) rows.push(row);
		if (!rows.length) return [];
		const ALIAS = { ...attrNames(), назва: "title", name: "title", артикул: "sku", ціна: "price", "стара ціна": "compareAt", oldprice: "compareAt", валюта: "currency", категорія: "category", опис: "description", фото: "image", picture: "image", vendor: "brand", vendorcode: "sku", наявність: "inStock", available: "inStock" };
		const known = new Map(csvCols(attrFields(), catOf).map(([k]) => [k.toLowerCase(), k]));
		const head = rows[0].map((h) => { const k = h.trim().toLowerCase(); return known.get(k) || ALIAS[k] || h.trim(); });
		return rows.slice(1).map((r) => {
			const o = {};
			head.forEach((h, i) => { if (h && r[i] !== undefined) o[h] = r[i].trim(); });
			return o;
		});
	}
	function parseYML(text) {
		const doc = new DOMParser().parseFromString(text, "application/xml");
		if (doc.querySelector("parsererror")) throw new Error("файл не схожий на XML");
		const cats = new Map([...doc.querySelectorAll("categories > category")].map((c) => [c.getAttribute("id"), c.textContent.trim()]));
		const txt = (el, sel) => el.querySelector(sel)?.textContent.trim() ?? undefined;
		const PARAM = { ...attrNames(), "oem-номер": "oem", "показувати в магазині": "active" };
		const multi = new Set(attrFields().filter((f) => f.type === "text").map((f) => f.slug));
		const site = siteBase(), own = (u) => /^\/(?!\/)/.test(u) || (site && u.toLowerCase().startsWith(site.toLowerCase() + "/")); // з адреси чужого сайту slug не беремо
		return [...doc.querySelectorAll("offers > offer")].map((o) => {
			const r = { id: o.getAttribute("id") || undefined, title: txt(o, "name") ?? txt(o, "model"), price: txt(o, "price"), compareAt: txt(o, "oldprice"), currency: txt(o, "currencyId"), sku: txt(o, "vendorCode"), brand: txt(o, "vendor") };
			const av = o.getAttribute("available");
			if (av != null) r.inStock = av !== "false" ? "1" : "0";
			const cid = txt(o, "categoryId");
			if (cid && cats.has(cid)) r.category = cats.get(cid);
			const pics = [...o.querySelectorAll("picture")].map((x) => x.textContent.trim()).filter(Boolean);
			if (pics.length) { r.image = pics[0]; r.gallery = pics.slice(1).join(" | "); }
			const d = o.querySelector("description");
			if (d) r.description = htmlToText(d.textContent);
			const url = txt(o, "url");
			if (url && own(url)) r.slug = decodeSafe(url.replace(/[?#].*$/, "").replace(/\/+$/, "").split("/").pop() || "");
			for (const p of o.querySelectorAll("param")) {
				const k = PARAM[(p.getAttribute("name") || "").trim().toLowerCase()];
				if (!k) continue;
				r[k] = k === "active" ? (/^(ні|no|0|false)$/i.test(p.textContent.trim()) ? "0" : "1") : multi.has(k) ? p.textContent.split(/;\s*/).join("\n") : p.textContent.trim();
			}
			for (const k of Object.keys(r)) if (r[k] === undefined) delete r[k];
			return r;
		});
	}

	/** Назва й адреса наявного товару у файлі, якщо вони інші: { title, slug }. Адреса, зайнята іншим товаром, не береться. */
	function renamed(p, r) {
		const title = has(r.title) ? r.title.replace(/\r/g, "") : "", slug = has(r.slug) ? safeSlug(r.slug) : "";
		return {
			title: title !== String(p.title || "").trim() ? title : "",
			slug: slug !== p.slug && !D.products.some((x) => x !== p && !x.deleted && x.slug.toLowerCase() === slug.toLowerCase()) ? slug : "",
		};
	}
	/** Чи можна взяти «ID у CRM» із файлу. Товар уже звʼязаний зі «Складом» — ні, як і у формі: замовлення й залишок лишилися б під старим ID. */
	const crmFree = (p, id) => !crmIdOf(p) || crmIdOf(p) === String(id).trim() || !crmLocked(p);
	/** Адреса, яку товар із кошика отримає, коли повернеться: своя або, якщо її вже має інший товар, вільна — як у нового. */
	const backSlug = (p) => uniqueSlug(D.products, p.slug || slugify(p.title) || uid().toLowerCase());
	/** План імпорту: що оновити, що створити, які рядки пропустити; names — оновлювані товари з іншою назвою чи адресою. */
	function planImport(records) {
		const all = D.products;
		const byId = new Map(all.map((p) => [p.id, p])), bySku = new Map(), bySlug = new Map();
		for (const p of [...all.filter((x) => x.deleted), ...live(all)]) { // живі — останні: той самий артикул чи адреса в кошику їх не перекриває
			if (has(p.sku)) bySku.set(String(p.sku).trim().toLowerCase(), p);
			if (has(p.slug)) bySlug.set(String(p.slug).toLowerCase(), p);
		}
		const plan = { update: [], create: [], skip: [], names: [], back: [], crmKept: [], newCats: new Set() };
		const fresh = []; // нові товари з файлу: той самий товар двічі не створювати
		const code = (s) => String(s || "").trim().toLowerCase();
		const catKey = (s) => String(s || "").trim().toLowerCase();
		const catFind = (r) => live(D.categories).find((c) => (has(r.categorySlug) && c.slug.toLowerCase() === catKey(r.categorySlug)) || (has(r.category) && (catKey(c.title) === catKey(r.category) || c.slug.toLowerCase() === catKey(r.category))));
		records.forEach((r, i) => {
			const line = i + 2;
			const same = (r.id && byId.get(r.id)) || null, target = same || (has(r.sku) && bySku.get(String(r.sku).trim().toLowerCase())) || (has(r.slug) && bySlug.get(String(r.slug).toLowerCase())) || null;
			const price = num(r.price), old = num(r.compareAt);
			if (Number.isNaN(price) || Number.isNaN(old)) return plan.skip.push(`рядок ${line}: ціна «${r.price ?? r.compareAt}» — не число`);
			if (has(r.currency) && !currencyOf(r.currency)) return plan.skip.push(`рядок ${line}: валюта «${r.currency}» невідома, впишіть код, напр. UAH або USD`);
			if (!target && !has(r.title)) return plan.skip.push(`рядок ${line}: немає назви`);
			if (!target && price == null) return plan.skip.push(`рядок ${line}: «${r.title}» — немає ціни`);
			if (!target) {
				// однаковий артикул при різних id — різні товари (варіанти в YML); без id товар впізнають за артикулом, як і наявні
				const twin = fresh.find((x) => (has(r.id) && has(x.r.id) ? code(x.r.id) === code(r.id) : has(r.sku) && code(x.r.sku) === code(r.sku)));
				if (twin) return plan.skip.push(`рядок ${line}: «${r.title}» — ${has(r.id) && has(twin.r.id) ? `id «${r.id}»` : `артикул «${r.sku}»`} той самий, що в рядку ${twin.line}`);
				fresh.push({ r, line });
			}
			if ((has(r.category) || has(r.categorySlug)) && !catFind(r)) plan.newCats.add(r.category || r.categorySlug);
			const x = { r, target, catFind, byId: !!same, to: target && renamed(target, r) };
			(target ? plan.update : plan.create).push(x);
			if (x.to?.title || x.to?.slug) plan.names.push(x);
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
		/** Свої адреси (https://сайт/media/x.webp) → шлях медіатеки media/x.webp, щоб працювали копії 800 / 300. */
		const base = siteBase();
		const localPic = (u) => {
			u = String(u || "").trim();
			if (base && u.toLowerCase().startsWith(base.toLowerCase() + "/media/")) u = u.slice(base.length + 1);
			else if (/^\/media\//.test(u)) u = u.slice(1);
			if (/^[a-z][a-z\d+.-]*:/i.test(u) && !/^https?:/i.test(u)) return ""; // javascript:, data: тощо
			if (/^media\//.test(u)) u = decodeSafe(u);
			return u;
		};
		const fill = (p, r) => { // лише заповнені комірки: порожня нічого не стирає; назва й адреса — окремо
			if (has(r.crmId) && crmFree(p, r.crmId)) p.crmId = r.crmId.trim();
			for (const k of ["sku", "imageAlt", ...attrFields().map((f) => f.slug)]) if (has(r[k])) p[k] = r[k].replace(/\r/g, "");
			if (has(r.description)) p.description = r.description.replace(/\r/g, "");
			if (has(r.price)) p.price = num(r.price);
			if (has(r.compareAt)) p.compareAt = num(r.compareAt) || null; // 0 — прибрати стару ціну
			if (has(r.currency)) p.currency = currencyOf(r.currency) || p.currency;
			if (has(r.inStock)) p.inStock = inStockOf(r.inStock);
			if (has(r.active)) p.active = yes(r.active);
			if (has(r.noPostomat) && yes(r.noPostomat) !== !!p.noPostomat) p.noPostomat = yes(r.noPostomat);
			if (has(r.status) && ["published", "draft"].includes(r.status)) p.status = r.status;
			if (has(r.image)) p.image = localPic(r.image) || p.image;
			if (has(r.gallery)) p.gallery = r.gallery.split(/\s*\|\s*|\n/).map(localPic).filter(Boolean).slice(0, 12);
			if (has(r.category) || has(r.categorySlug)) p.category = (r.categorySlug && live(D.categories).find((c) => c.slug.toLowerCase() === String(r.categorySlug).toLowerCase())) ?.id || catBy(r.category || r.categorySlug)?.id || p.category || null;
			if (has(r.seoTitle) || has(r.seoDescription)) { p.seo ??= {}; if (has(r.seoTitle)) p.seo.title = r.seoTitle; if (has(r.seoDescription)) p.seo.description = r.seoDescription; }
		};
		let up = 0, cr = 0;
		for (const { r, target, to } of plan.update) {
			if (names && to.title) target.title = to.title;
			if (names && to.slug && renamed(target, r).slug) moveSlug(target, to.slug); // ще раз: адресу міг щойно зайняти інший рядок файлу
			fill(target, r);
			if (target.deleted && has(r.title)) {
				target.slug = backSlug(target); // без moveSlug: стара адреса й посилання на неї — вже іншого товару
				target.deleted = null;
			}
			target.updated = now;
			up++;
		}
		if (create) for (const { r } of plan.create) {
			const p = { ...newItem("products"), title: r.title.replace(/\r/g, ""), id: SAFE_ID.test(r.id || "") && !D.products.some((x) => x.id === r.id) ? r.id : uid(), status: draft ? "draft" : "published", created: now, updated: now, published: null, deleted: null };
			delete p.isNew;
			fill(p, r);
			if (draft) p.status = "draft";
			p.slug = uniqueSlug(D.products, has(r.slug) ? safeSlug(r.slug) : slugify(p.title) || uid().toLowerCase());
			if (p.status === "published") p.published = now;
			D.products.push(p);
			cr++;
		}
		if (up || cr) Store.touch("base");
		return { up, cr };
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
					${plan.names.length ? `<dt>Інша назва чи адреса</dt><dd><b>${plan.names.length}</b><div class="hint">${plan.names.slice(0, 5).map(({ target: p, to }) => `«${esc(p.title)}»${to.title ? ` → «${esc(to.title)}»` : ""}${to.slug ? `${to.title ? "; " : ": "}${at(p)} → ${at(p, to.slug)}` : ""}`).join("<br>")}${plan.names.length > 5 ? "<br>…" : ""}</div></dd>` : ""}
					${plan.newCats.size ? `<dt>Нові категорії</dt><dd>${[...plan.newCats].map((c) => `<span class="tag">${esc(c)}</span>`).join(" ")}</dd>` : ""}
					${plan.skip.length ? `<dt>Пропущено</dt><dd><b>${plan.skip.length}</b><div class="hint err">${plan.skip.slice(0, 6).map(esc).join("<br>")}${plan.skip.length > 6 ? "<br>…" : ""}</div></dd>` : ""}</dl>
				${plan.names.length ? `<label class="check-row" style="margin-top:12px"><input type="checkbox" class="checkbox" id="imp-names" ${plan.own ? "checked" : ""}> Взяти назви й адреси наявних товарів із файлу</label>
				${plan.own ? (plan.names.some((x) => x.to.slug) ? `<div class="hint">Зі старої адреси опублікованого товару буде перенаправлення на нову.</div>` : "") : `<div class="hint">Ці товари знайдено не за id, тож файл, мабуть, не з цієї адмінки. Без позначки назви й адреси лишаться вашими, а ціна, опис, фото й решта полів — з файлу.</div>`}` : ""}
				<label class="check-row" style="margin-top:12px"><input type="checkbox" class="checkbox" id="imp-create" ${plan.create.length ? "checked" : "disabled"}> Створювати нові товари</label>
				<label class="check-row"><input type="checkbox" class="checkbox" id="imp-draft"> Нові товари — як чернетки</label>
				<label class="check-row"><input type="checkbox" class="checkbox" id="imp-cats" ${plan.newCats.size ? "checked" : "disabled"}> Створювати відсутні категорії</label>
				<div class="hint">Збіг шукається за id, артикулом і slug. Порожні комірки не змінюють наявні поля; щоб прибрати стару ціну, впишіть 0. До «Зберегти» все можна скасувати через ⋯ → «Відкинути незбережені зміни»; після збереження попередні версії лишаються в ревізіях.</div>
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
		toast(`Імпорт: оновлено ${r.up}, створено ${r.cr}. Натисніть «Зберегти»`);
	}

	return { productsCSV, productsYML, exportProducts, parseCSV, parseYML, planImport, applyImport, openImport, applyPlanned };
}
