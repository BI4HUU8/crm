/*
 * Імпорт і експорт товарів (CSV, YML): справжня адмінка в Chrome — products-io.js вантажиться лише при першому використанні,
 * кнопки списку товарів працюють, файл читається назад без втрат, чужий файл не шкодить.
 * Запуск: node tests/products-io.mjs   (файли — з робочої папки; потрібен Google Chrome, шлях — CHROME)
 */
import { adminFiles, chrome, inPage, work } from "./chrome.mjs";

/** Виконується в сторінці адмінки; A — нутрощі її модуля. */
const scenario = async (A) => {
	const out = [], ok = (name, cond, more = "") => out.push([!!cond, name, cond ? "" : String(more).slice(0, 300)]);
	const { D, Store } = A;
	const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
	const go = (h) => { location.hash = h; A.render(); };
	const click = (s) => { const el = $(s); if (!el) throw new Error("Немає " + s); el.click(); };
	const until = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 50)); return !!f(); };
	const loaded = () => performance.getEntriesByType("resource").some((r) => r.name.endsWith("/products-io.js"));
	const toasted = (t) => until(() => $$(".toast").some((x) => x.textContent.includes(t)));
	const alive = () => D.products.filter((p) => !p.deleted);

	// ---------- модуль ----------
	go("#/content/products");
	ok("модуль: на старті й у списку товарів не вантажиться", !A.io() && !loaded());

	// ---------- експорт ----------
	let file = null, name = "";
	const createURL = URL.createObjectURL;
	URL.createObjectURL = (b) => (file = b, createURL.call(URL, b));
	HTMLAnchorElement.prototype.click = function () { name = this.download; }; // самого файлу на диск не треба
	const save = async (kind) => { file = null; click('[data-act="products-export"]'); click(`#dropdown [data-kind="${kind}"]`); await until(() => file); return new TextDecoder("utf-8", { ignoreBOM: true }).decode(await file.arrayBuffer()); };
	const csv = await save("csv");
	ok("експорт CSV: модуль завантажився, файл із BOM і всіма товарами", A.io() && name === "products-2026-12-23.csv" && csv.startsWith("\uFEFFid;slug;title;") && A.io().parseCSV(csv).length === alive().length, name + " " + csv.slice(0, 80));
	const yml = await save("yml");
	ok("експорт YML: файл із усіма товарами", name === "products-2026-12-23.yml" && yml.startsWith("<?xml") && A.io().parseYML(yml).length === alive().length, name + " " + yml.slice(0, 80));
	ok("експорт: дані не змінено", !Store.dirty.base);

	// ---------- імпорт ----------
	const pick = (text, f = "t.csv") => { HTMLInputElement.prototype.click = function () {
		const dt = new DataTransfer(); dt.items.add(new File([text], f));
		this.files = dt.files; this.dispatchEvent(new Event("change", { bubbles: true }));
	}; click('[data-act="products-import"]'); };
	const inputClick = HTMLInputElement.prototype.click;
	const open = async (text, f) => { pick(text, f); HTMLInputElement.prototype.click = inputClick; return until(() => $("#imp-create")); };
	const apply = () => click('[data-act="import-apply"]');
	const clean = () => JSON.stringify(D.products.map(({ updated, ...p }) => p));
	for (const [f, text] of [["t.csv", csv], ["t.yml", yml]]) {
		const before = JSON.parse(clean());
		ok(`${f}: вікно з планом`, await open(text, f) && $(".modal .dl b").textContent === String(alive().length) && $("#imp-create").disabled, $(".modal")?.textContent);
		apply();
		const after = JSON.parse(clean());
		const keys = ["id", "slug", "title", "price", "compareAt", "currency", "sku", "category", "brand", "oem", "compat", "inStock", "active", "status", "image", ...(f === "t.csv" ? ["description", "gallery", "crmId"] : [])];
		const src = (v) => (typeof v === "object" && v?.image) || v || null, norm = (v) => JSON.stringify(Array.isArray(v) ? v.map(src) : src(v));
		const diff = before.flatMap((p, i) => keys.filter((k) => norm(p[k]) !== norm(after[i][k])).map((k) => [p.slug, k, p[k], after[i][k]]));
		ok(`${f}: свій файл назад нічого не міняє`, before.length === after.length && !diff.length, JSON.stringify(diff));
		ok(`${f}: вікно закрито, стало незбереженим`, !$("#overlay") && Store.dirty.base);
	}

	const p = alive().find((x) => x.sku), title = p.title, count = D.products.length, cats = D.categories.length;
	await open(`назва;ціна;артикул;id;категорія;фото;опис\n;777;${p.sku};;;;\nНовий;12,5;NEW-1;"a"" onclick=x";Нова категорія;javascript:alert(1);"два; рядки\nопису"\nБез ціни;;;;;;\nПогана;abc;;;;;\n`);
	ok("чужий CSV: план — оновити 1, створити 1, пропустити 2, нова категорія", $$(".modal .dl b").map((b) => b.textContent).join() === "1,1,2" && $(".modal .tag").textContent === "Нова категорія", $(".modal")?.textContent);
	click('#overlay [data-act="close"]');
	ok("чужий CSV: «Скасувати» нічого не міняє", D.products.length === count && p.price !== 777);
	await open(`назва;ціна;артикул;id;категорія;фото;опис\n;777;${p.sku};;;;\nНовий;12,5;NEW-1;"a"" onclick=x";Нова категорія;javascript:alert(1);"два; рядки\nопису"\n`);
	$("#imp-draft").checked = true;
	apply();
	const n = D.products.at(-1);
	ok("чужий CSV: ціну оновлено за артикулом, порожні комірки нічого не стерли", p.price === 777 && p.title === title);
	ok("чужий CSV: новий товар — чернетка в новій категорії", D.products.length === count + 1 && n.title === "Новий" && n.price === 12.5 && n.status === "draft" && /^nov/.test(n.slug) && D.categories.length === cats + 1 && n.category === D.categories.at(-1).id && n.description === "два; рядки\nопису", JSON.stringify(n));
	ok("чужий CSV: небезпечні id і фото відкинуто", /^[\w-]+$/.test(n.id) && !n.image, n.id + " " + n.image);
	ok("чужий CSV: повідомлення з підсумком", await toasted("оновлено 1, створено 1"));
	ok("екрани після імпорту відкриваються", (go(`#/content/products/${n.id}`), $("#main").textContent.length > 50));
	go("#/content/products");

	const now = JSON.stringify(D.products);
	pick("<html", "bad.xml"); ok("зламаний XML: повідомлення", await toasted("bad.xml: файл не схожий на XML"));
	pick("title;price\n", "empty.csv"); ok("порожній файл: повідомлення", await toasted("empty.csv: товарів не знайдено"));
	ok("погані файли: товари цілі", JSON.stringify(D.products) === now);
	return out;
};
const TAIL = `globalThis.READY = { D, Store, render, io: () => PIO };`;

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
