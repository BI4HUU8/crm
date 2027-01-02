/*
 * Імпорт і експорт товарів (CSV, YML): справжня адмінка в Chrome — products-io.js вантажиться лише при першому використанні,
 * кнопки списку товарів працюють, файл читається назад без втрат, чужий файл не шкодить і не міняє назв та адрес без згоди,
 * кілька рядків про один товар не вгадують йому ціну, товар без змін лишається зі своєю датою.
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
	const onSale = () => alive().filter((p) => p.status === "published" && p.active !== false && Number(p.price) > 0);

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
	ok("експорт YML: файл із товарами, що продаються", onSale().length && name === "products-2026-12-23.yml" && yml.startsWith("<?xml") && A.io().parseYML(yml).length === onSale().length, name + " " + yml.slice(0, 80));
	const all = [...D.products], extra = (o) => ({ ...structuredClone(onSale()[0]), sku: "", ...o });
	D.products.push(extra({ id: "D-1", slug: "chernetka", title: "Чернетка", status: "draft" }), extra({ id: "H-1", slug: "skhovanyi", title: "Схований", active: false }), extra({ id: "Z-1", slug: "bez-tsiny", title: "Без ціни", price: null }));
	const yml2 = await save("yml"), csv2 = await save("csv");
	ok("експорт YML: чернеток, прихованих і без ціни немає, у CSV є всі", yml2.replace(/ date="[^"]*"/, "") === yml.replace(/ date="[^"]*"/, "") && ["chernetka", "skhovanyi", "bez-tsiny"].every((x) => csv2.includes(x)));
	await save("yml");
	ok("експорт YML: каже, скільки товарів не ввійшло", await toasted(`Чернетки, приховані й товари без ціни в YML не йдуть: ${alive().length - onSale().length}`), $(".toast")?.textContent);
	const kept = D.products.map((p) => p.status);
	D.products.forEach((p) => (p.status = "draft"));
	file = null; click('[data-act="products-export"]'); click('#dropdown [data-kind="yml"]');
	ok("експорт YML: нічого не продається — пояснює, порожнього файлу немає", await toasted("У YML ідуть лише опубліковані товари з ціною") && !file);
	D.products.forEach((p, i) => (p.status = kept[i]));
	D.products.splice(0, D.products.length, ...all);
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
		const before = JSON.parse(clean()), dates = () => D.products.map((p) => p.updated).join(), was = dates();
		ok(`${f}: вікно з планом`, await open(text, f) && $(".modal .dl b").textContent === String((f === "t.csv" ? alive() : onSale()).length) && $("#imp-create").disabled && !$("#imp-names"), $(".modal")?.textContent);
		apply();
		const after = JSON.parse(clean());
		const keys = ["id", "slug", "title", "price", "compareAt", "currency", "sku", "category", "brand", "oem", "compat", "inStock", "active", "status", "image", ...(f === "t.csv" ? ["description", "gallery", "crmId"] : [])];
		const src = (v) => (typeof v === "object" && v?.image) || v || null, norm = (v) => JSON.stringify(Array.isArray(v) ? v.map(src) : src(v));
		const diff = before.flatMap((p, i) => keys.filter((k) => norm(p[k]) !== norm(after[i][k])).map((k) => [p.slug, k, p[k], after[i][k]]));
		ok(`${f}: свій файл назад нічого не міняє`, before.length === after.length && !diff.length, JSON.stringify(diff));
		ok(`${f}: без змін — дати «Оновлено» ті самі, зберігати нічого, і про це сказано`, !$("#overlay") && !Store.dirty.base && dates() === was && await toasted("Імпорт: змін немає"), [Store.dirty.base, dates() === was, $(".toast")?.textContent]);
	}

	const p = alive().find((x) => x.sku), title = p.title, count = D.products.length, cats = D.categories.length;
	await open(`назва;ціна;артикул;id;категорія;фото;опис\n;777;${p.sku};;;;\nНовий;12,5;NEW-1;"a"" onclick=x";Нова категорія;javascript:alert(1);"два; рядки\nопису"\nБез ціни;;;;;;\nПогана;abc;;;;;\n`);
	ok("чужий CSV: план — оновити 1, створити 2 (один без ціни), пропустити 1, нова категорія", $$(".modal .dl b").map((b) => b.textContent).join() === "1,2,1" && $(".modal").textContent.includes("Нові без ціни") && $(".modal .tag").textContent === "Нова категорія", $(".modal")?.textContent);
	click('#overlay [data-act="close"]');
	ok("чужий CSV: «Скасувати» нічого не міняє", D.products.length === count && p.price !== 777);
	await open(`назва;ціна;артикул;id;категорія;фото;опис\n;777;${p.sku};;;;\nНовий;12,5;NEW-1;"a"" onclick=x";Нова категорія;javascript:alert(1);"два; рядки\nопису"\n`);
	$("#imp-draft").checked = true;
	apply();
	const n = D.products.at(-1);
	ok("чужий CSV: ціну оновлено за артикулом, порожні комірки нічого не стерли", p.price === 777 && p.title === title);
	ok("чужий CSV: новий товар — чернетка в новій категорії", D.products.length === count + 1 && n.title === "Новий" && n.price === 12.5 && n.status === "draft" && /^nov/.test(n.slug) && D.categories.length === cats + 1 && n.category === D.categories.at(-1).id && n.description === "два; рядки\nопису", JSON.stringify(n));
	ok("чужий CSV: небезпечні id і фото відкинуто", /^[\w-]+$/.test(n.id) && !n.image, n.id + " " + n.image);
	ok("чужий CSV: стало незбереженим", Store.dirty.base);
	ok("чужий CSV: повідомлення з підсумком", await toasted("оновлено 1, створено 1"));
	ok("екрани після імпорту відкриваються", (go(`#/content/products/${n.id}`), $("#main").textContent.length > 50));
	go("#/content/products");

	// ---------- назви й адреси наявних товарів ----------
	const q = onSale().find((x) => x.sku), was = { title: q.title, slug: q.slug }, base = D.site.url.replace(/\/+$/, "");
	delete q.oldSlugs;
	const offer = (o) => `<yml_catalog><shop><offers><offer id="${o.id || "998877"}"><url>${o.url}</url><price>${o.price}</price><vendorCode>${o.sku ?? q.sku}</vendorCode><name>${o.name}</name></offer></offers></shop></yml_catalog>`;
	const supplier = offer({ url: "https://postach.ua/p998877-bamper.html", price: 555, name: "Бампер ПОСТАЧАЛЬНИКА" });
	await open(supplier, "sup.yml");
	ok("файл постачальника: показує іншу назву, сам її не бере", $(".modal").textContent.includes(`«${was.title}» → «Бампер ПОСТАЧАЛЬНИКА»`) && !$(".modal").textContent.includes("p998877") && $("#imp-names").checked === false, $(".modal")?.textContent);
	apply();
	ok("файл постачальника: ціну оновлено, назва й адреса свої", q.price === 555 && q.title === was.title && q.slug === was.slug && !q.oldSlugs, JSON.stringify([q.price, q.title, q.slug, q.oldSlugs]));
	await open(supplier, "sup.yml");
	$("#imp-names").checked = true;
	apply();
	ok("файл постачальника: з позначкою бере назву, адреса лишається своєю", q.title === "Бампер ПОСТАЧАЛЬНИКА" && q.slug === was.slug, JSON.stringify([q.title, q.slug]));
	await open(offer({ url: "https://postach.ua/p5-novyi.html", price: 40, sku: "SUP-5", name: "Товар постачальника" }), "new.yml");
	apply();
	ok("файл постачальника: адреса нового товару — з назви, а не з чужого сайту", /^tovar-postach/.test(D.products.at(-1).slug), D.products.at(-1).slug);
	await open(offer({ id: q.id, url: `${base}/shop/nova-adresa/`, price: 555, name: was.title }), "own.yml");
	ok("свій файл: нову назву й адресу показано й позначено", $("#imp-names").checked && $(".modal").textContent.includes(`${A.itemPath("products", q)} → ${A.itemPath("products", { slug: "nova-adresa" })}`), $(".modal")?.textContent);
	apply();
	const moved = () => A.redirectList().filter((r) => r.item === q).map((r) => `${r.from} → ${r.to}`).join();
	ok("свій файл: адресу змінено, зі старої — перенаправлення", q.title === was.title && q.slug === "nova-adresa" && moved() === `${A.itemPath("products", was)} → ${A.itemPath("products", q)}`, JSON.stringify([q.title, q.slug, q.oldSlugs, moved()]));
	await open(`id;slug;title\n${q.id};${was.slug};${was.title}\n`);
	apply();
	ok("CSV: адресу повернуто — перенаправлення вже з іншої", q.slug === was.slug && moved() === `${A.itemPath("products", { slug: "nova-adresa" })} → ${A.itemPath("products", was)}`, JSON.stringify([q.slug, q.oldSlugs, moved()]));
	const other = alive().find((x) => x !== q);
	await open(`id;slug;price\n${q.id};${other.slug};556\n`);
	ok("CSV: адресу, зайняту іншим товаром, не пропонує", !$("#imp-names"), $(".modal")?.textContent);
	apply();
	ok("CSV: зайнята адреса лишилась у свого товару", q.slug === was.slug && q.price === 556);

	// ---------- чужі файли: кошик, кодування, наявність і валюта словами, ID у CRM ----------
	const two = structuredClone(q), dead = { ...structuredClone(q), id: "DEAD-1", slug: "dead-1", title: "Викинутий", price: 1, crmId: "", deleted: "2026-12-01T00:00:00.000Z" };
	delete dead.crmLinked;
	D.products.push(dead);
	await open(`sku;title;price\n${q.sku};${q.title};801\n`);
	ok("кошик: у вікні — живий товар", $(".modal").textContent.includes(q.title) && !$(".modal").textContent.includes("Викинутий") && !$(".modal").textContent.includes("Повернути з кошика"), $(".modal")?.textContent);
	apply();
	ok("кошик: той самий артикул — ціну отримав живий, викинутий не повернувся", q.price === 801 && dead.price === 1 && !!dead.deleted, JSON.stringify([q.price, dead.price, dead.deleted]));
	dead.sku = "ONLY-DEAD";
	await open("sku;title;price\nONLY-DEAD;Викинутий;5\n");
	ok("кошик: єдиний збіг — у кошику, вікно про повернення каже", $(".modal").textContent.includes("Повернути з кошика"));
	apply(); ok("кошик: повернувся з новою ціною", !dead.deleted && dead.price === 5);
	// адресу викинутого тим часом узяв інший
	Object.assign(dead, { deleted: "2026-12-01T00:00:00.000Z", slug: q.slug, oldSlugs: undefined });
	const third = { ...structuredClone(dead), id: "DEAD-2", sku: "ONLY-DEAD-2", title: "Викинутий другий" };
	D.products.push(third);
	await open("sku;title;price\nONLY-DEAD;Викинутий;6\nONLY-DEAD-2;Викинутий другий;7\n");
	ok("кошик: адреса зайнята — вікно каже, яка буде", $(".modal").textContent.includes("Адресу вже має інший товар") && $(".modal").textContent.includes(A.itemPath("products", { slug: q.slug + "-2" })), $(".modal").textContent);
	apply();
	ok("кошик: повернуті мають вільні адреси, живий лишився при своїй", new Set([q.slug, dead.slug, third.slug]).size === 3 && !dead.deleted && !third.deleted && q.slug === was.slug, [q.slug, dead.slug, third.slug].join());
	D.products.splice(D.products.indexOf(dead), 1); D.products.splice(D.products.indexOf(third), 1);

	// ---------- той самий новий товар двічі у файлі ----------
	const news = async (text) => { const n = D.products.length; await open(text); const said = $(".modal").textContent; apply(); return [D.products.splice(n).map((x) => x.title).join(), said]; };
	const [byIdTwice, saidId] = await news("id;sku;title;price\nNEW-9;;Раз;1\nnew-9;;Два;2\n");
	ok("двічі новий id: один товар, другий рядок пояснено", byIdTwice === "Раз" && saidId.includes("рядок 3: «Два» — id «new-9» той самий, що в рядку 2"), byIdTwice + saidId);
	const [bySkuTwice, saidSku] = await news("sku;title;price\nART-9;Раз;1\nБез;Інший;1\n art-9 ;Два;2\n");
	ok("двічі новий артикул: один товар, другий рядок пояснено", bySkuTwice === "Раз,Інший" && saidSku.includes("той самий, що в рядку 2") && saidSku.includes("рядок 4"), bySkuTwice + saidSku);
	const [variants] = await news("id;sku;title;price\nV-1;ART-8;Розмір S;1\nV-2;ART-8;Розмір M;1\n;;Без кодів;1\n;;Без кодів;1\n");
	ok("різні id з одним артикулом і рядки без кодів — різні товари", variants === "Розмір S,Розмір M,Без кодів,Без кодів", variants);
	const [afterBad] = await news("sku;title;price\nART-7;Погана ціна;abc\nART-7;З ціною;3\n");
	ok("перший рядок пропущено через помилку — другий створюється", afterBad === "З ціною", afterBad);

	// ---------- кілька рядків файлу про один наявний товар: ціна не вгадується ----------
	const keep = [...D.products], make = (id, title, sku = "TS", price = 1) => { const x = { ...structuredClone(q), id, slug: "t-" + id.toLowerCase(), title, sku, price, updated: "2026-01-01T00:00:00.000Z", crmId: "" }; delete x.oldSlugs; delete x.crmLinked; D.products.push(x); return x; };
	const load = async (text, f) => { const n = D.products.length; await open(text, f); const said = $(".modal").textContent.replace(/\s+/g, " "), dis = $('[data-act="import-apply"]').disabled; if (dis) click('#overlay [data-act="close"]'); else apply(); return { said, added: D.products.slice(n), dis }; };
	const reset = () => D.products.splice(0, D.products.length, ...keep);

	const one = make("ONE", "Футболка");
	let r = await load("sku;title;price\nTS;Розмір S;11\nTS;Розмір M;22\n");
	ok("один товар, два рядки з його артикулом: ціну не вгадано, причину названо", one.price === 1 && r.dis && !r.added.length && /рядок 2: «Розмір S» — артикул «TS» у файлі мають кілька рядків \(2\)/.test(r.said) && r.said.includes("рядок 3: «Розмір M»"), [one.price, r.said]);
	r = await load("sku;price\nts;11\nTS;22\n");
	ok("те саме без назв (прайс «артикул; ціна»)", one.price === 1 && r.dis && r.said.includes("рядок 2: артикул «ts»"), [one.price, r.said]);
	r = await load("sku;title;price\nTS;Розмір S;11\nTS;футболка;22\n");
	ok("назва показала, котрий рядок про цей товар", one.price === 22 && !r.added.length && r.said.includes("рядок 2: «Розмір S» — артикул «TS» той самий, що в рядку 3"), [one.price, r.said]);
	r = await load("id;sku;title;price\nV-1;TS;Футболка;33\nV-2;TS;Футболка M;44\n");
	ok("варіанти з різними id: свій оновлено, другий — новий товар", one.price === 33 && r.added.map((x) => x.id + x.price).join() === "V-244", [one.price, r.added]);
	reset();

	const two1 = make("TW-1", "Розмір S"), two2 = make("TW-2", "Розмір M");
	r = await load("sku;title;price\nTS;Розмір M;22\nTS;Розмір S;11\n");
	ok("два товари з одним артикулом: кожен дістав свою ціну", two1.price === 11 && two2.price === 22 && !r.said.includes("Пропущено"), [two1.price, two2.price, r.said]);
	r = await load("sku;price\nTS;99\n");
	ok("два товари з одним артикулом, рядок без назви: пропущено з поясненням", two1.price === 11 && two2.price === 22 && r.dis && r.said.includes("артикул «TS» мають кілька товарів (2)"), r.said);
	r = await load(`id;sku;title;price\n;TS;Розмір S;12\nTW-1;TS;Розмір S;13\n`);
	ok("id важливіший за артикул, хоч рядок із ним і нижче", two1.price === 13 && two2.price === 22 && !r.added.length && r.said.includes("ті самі, що в рядку 3"), [two1.price, two2.price, r.said]);
	r = await load("id;price\nTW-1;14\nTW-1;15\n");
	ok("той самий id двічі: другий рядок пояснено", two1.price === 14 && r.said.includes("рядок 3: id «TW-1» той самий, що в рядку 2"), [two1.price, r.said]);
	r = await load("sku;title;price\nTS;Розмір S;погано\nTS;Розмір M;23\n");
	ok("рядок з помилкою нічого не забирає", two1.price === 14 && two2.price === 23, [two1.price, two2.price]);
	r = await load("slug;price\nt-tw-1;16\nt-tw-1;17\n");
	ok("та сама адреса двічі: другий рядок пояснено", two1.price === 16 && r.said.includes("адреса «t-tw-1» та сама, що в рядку 2"), [two1.price, r.said]);
	reset();

	const variantsYML = (s, m) => `<yml_catalog><shop><offers>${[["x.1", s], ["роз/2", m]].map(([id, price]) => `<offer id="${id}"><name>Кепка</name><vendorCode>KEP</vendorCode><price>${price}</price></offer>`).join("")}</offers></shop></yml_catalog>`;
	r = await load(variantsYML(10, 20), "v.yml");
	const caps = r.added;
	ok("YML, варіанти з однаковою назвою й незвичними id: два товари з безпечними id", caps.length === 2 && caps.every((x) => /^[\w-]{1,64}$/.test(x.id)) && caps[0].id !== caps[1].id, caps.map((x) => x.id));
	r = await load(variantsYML(11, 22), "v.yml");
	ok("YML удруге: кожен варіант дістав свою ціну, нових немає", caps.map((x) => x.price).join() === "11,22" && !r.added.length && !r.said.includes("Пропущено"), [caps.map((x) => x.price), r.said]);
	reset();

	// ---------- дата акції, помилка в старій ціні, опис у YML ----------
	{
		const sale = make("SALE", "Акційний", "SALE", 100), dates = [];
		Object.assign(sale, { compareAt: 200, description: "## Чому\n\n**Новий** [товар](/contact) & М'який\n\n- перше\n- друге" });
		for (const v of ["31.01.2027", "5.1.27", "05-01-2027", "1/25/2027", "2027-1-5", "2027-01-05T10:00:00Z", "20.01.2027 23:59", "0", "-", "до 20 січня", "31.02.2027", "46042"]) { sale.sale_until = "2027-03-03"; A.io().applyImport(A.io().planImport(A.io().parseCSV(`id;saleUntil\nSALE;${v}\n`))); dates.push(sale.sale_until); }
		ok("дата акції: звичні записи зрозуміло, 0 і «-» прибирають, незрозуміле нічого не стирає", dates.join() === "2027-01-31,2027-01-05,2027-01-05,2027-01-25,2027-01-05,2027-01-05,2027-01-20,,,2027-03-03,2027-03-03,2027-03-03", dates.join());
		await open("id;price;saleUntil\nSALE;150;до 20 січня\n");
		const said = $(".modal").textContent;
		apply();
		ok("дата акції: вікно називає рядок, решту рядка взято", said.includes("рядок 2: «до 20 січня»") && sale.price === 150 && sale.sale_until === "2027-03-03", said);
		ok("хибна стара ціна: названо саме її", A.io().planImport(A.io().parseCSV("id;price;compareAt\nSALE;100;дорого\n")).skip.join() === "рядок 2: стара ціна «дорого» — не число" && A.io().planImport(A.io().parseCSV("id;price;compareAt\nSALE;abc;1\n")).skip.join() === "рядок 2: ціна «abc» — не число");
		const own = A.io().productsYML([sale]), html = /<description><!\[CDATA\[([\s\S]*?)\]\]>/.exec(own)[1];
		ok("YML: опис — HTML без розмітки markdown і без посилань", html === "<h3>Чому</h3><p><strong>Новий</strong> товар &amp; М'який</p><ul><li>перше</li><li>друге</li></ul>", html);
		const before = JSON.stringify(sale);
		A.io().applyImport(A.io().planImport(A.io().parseYML(own)));
		ok("YML: свій файл опису не міняє; у чужому пункти списку лишаються пунктами", JSON.stringify(sale) === before && A.io().parseYML(own)[0].description === "Чому\n\nНовий товар & М'який\n\n- перше\n- друге", JSON.stringify(A.io().parseYML(own)[0].description));
		reset();
	}

	// ---------- без змін: дата товару лишається ----------
	const calm = make("CALM", "Спокійний", "CALM", 100), stirred = make("STIR", "Змінений", "STIR", 100), then = calm.updated;
	calm.description = "**Жирний** опис\n\n- пункт";
	calm.image = { image: "media/a.webp" };
	r = await load(`sku;title;price;наявність;фото\nCALM;Спокійний;100,00;${calm.inStock ? "є" : "немає"};media/a.webp\nSTIR;Змінений;101;;\n`);
	ok("дату міняє лише змінений товар", calm.updated === then && stirred.updated !== then && stirred.price === 101 && calm.image.image === "media/a.webp" && await toasted("оновлено 1, створено 0, без змін 1"), [calm, $(".toast")?.textContent]);
	await load(A.io().productsYML([calm]), "own.yml");
	ok("свій YML не стирає оформлення опису", calm.description === "**Жирний** опис\n\n- пункт" && calm.updated === then, calm);
	reset();

	const cp1251 = (s) => Uint8Array.from([...s].map((c) => { const n = c.charCodeAt(0); return n < 128 ? n : n >= 0x410 && n <= 0x44f ? n - 0x350 : { "і": 0xb3, "І": 0xb2, "ї": 0xbf, "є": 0xba, "ґ": 0xb4 }[c]; }));
	const words = "Опис із її ґатунком, є";
	await open(cp1251(`id;опис\n${q.id};${words}\n`));
	ok("Windows-1251: вікно називає кодування", $(".modal").textContent.includes("кодування windows-1251"), $(".modal")?.textContent);
	apply(); ok("CSV у Windows-1251 читається", q.description === words, q.description);
	await open(cp1251(`<?xml version="1.0" encoding="windows-1251"?>${offer({ id: q.id, url: "", price: 802, name: "Фара її" })}`), "cp.yml");
	$("#imp-names").checked = true; apply(); ok("YML у Windows-1251 читається", q.title === "Фара її" && q.price === 802, q.title);
	await open(Uint8Array.from([0xff, 0xfe, ...[...`id\tопис\n${q.id}\tЮнікод з Excel\n`].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])]));
	apply(); ok("текст Unicode з Excel (UTF-16) читається", q.description === "Юнікод з Excel", q.description);
	await open(new Uint8Array([...new TextEncoder().encode(`id;опис\n${q.id};Довгий опис українською `), 0xc3, 0x0a]));
	ok("UTF-8 з однією пошкодженою літерою лишається UTF-8", !$(".modal").textContent.includes("кодування")); apply();
	ok("UTF-8 з пошкодженою літерою: решта ціла", q.description.startsWith("Довгий опис українською"), q.description);

	const stock = {};
	const no = ["0", "ні", "немає", "Немає в наявності", "нет в наличии", "out of stock", "Товару немає", "-", "0 шт", "0,0", "-2", "відсутній", "під замовлення", "под заказ", "не в наявності", "sold out", "False"], has = ["1", "так", "є", "+", "в наявності", "In stock", "12 шт", "0,5", "10", "true", "закінчується", "недорого, є"];
	for (const w of [...no, ...has]) { q.inStock = !has.includes(w) ; await open(`id;наявність\n${q.id};"${w}"\n`); apply(); stock[w] = q.inStock; }
	ok("наявність словами: немає", no.every((w) => stock[w] === false), JSON.stringify(no.filter((w) => stock[w])));
	ok("наявність словами: є", has.every((w) => stock[w] === true), JSON.stringify(has.filter((w) => !stock[w])));

	const cur = {};
	for (const [w, was] of [["грн.", "USD"], ["Гривня", "USD"], ["₴", "USD"], ["$", "UAH"], ["usd", "UAH"], ["EUR", "UAH"], ["RUR", "UAH"]]) { q.currency = was; await open(`id;currency\n${q.id};${w}\n`); apply(); cur[w] = q.currency; }
	ok("валюта: слова й знаки стають кодом", JSON.stringify(Object.values(cur)) === '["UAH","UAH","UAH","USD","USD","EUR","RUB"]', JSON.stringify(cur));
	q.currency = "UAH"; await open(`id;currency;price\n${q.id};у.о.;7\n${other.id};UAH;557\n`);
	ok("валюта невідома: рядок пропущено, причину названо", $(".modal").textContent.includes("валюта «у.о.» невідома"), $(".modal")?.textContent);
	apply(); ok("валюта невідома: товар цілий, решту оновлено", q.currency === "UAH" && q.price !== 7 && other.price === 557);
	q.currency = "EUR"; go(`#/content/products/${q.id}`);
	ok("форма показує справжню валюту, навіть якої немає у списку", $("#main select[id*=currency]")?.value === "EUR", $("#main select[id*=currency]")?.value);
	go("#/content/products"); q.currency = "UAH";

	q.crmId = "own-id"; q.crmLinked = true;
	await open(`id;crmId;price\n${q.id};foreign-id;803\n`);
	ok("ID у CRM: вікно каже, що лишиться свій", $(".modal").textContent.includes("«ID у CRM» лишиться свій"));
	apply(); ok("ID у CRM: звʼязаний товар свого не змінив, решту полів узято", q.crmId === "own-id" && q.price === 803, q.crmId);
	delete q.crmLinked; await open(`id;crmId\n${q.id};foreign-id\n`);
	apply(); ok("ID у CRM: незвʼязаному файл його дає", q.crmId === "foreign-id", q.crmId);
	for (const k of Object.keys(q)) delete q[k];
	Object.assign(q, two);

	// ---------- розміри й кольори (магазин одягу) ----------
	{
		const kinds = await (await fetch("kinds.json")).json(), fields = D.collections.find((c) => c.slug === "products").fields, own = [...fields], keep = structuredClone(D.products);
		fields.push(...kinds.find((k) => k.id === "clothes").fields.products.filter((f) => !fields.some((x) => x.slug === f.slug)).map(({ after, ...f }) => f));
		const size = (name, o = {}) => ({ id: name.toLowerCase(), name, price: null, sku: "", crmId: `F-1-${name}`, inStock: true, crmLinked: true, ...o });
		const shirt = { ...structuredClone(onSale()[0]), id: "F-1", slug: "futbolka", title: "Футболка", sku: "F-1", price: 400, compareAt: null, crmId: "", model: "M-1", color: "Білий", variants: [size("S"), size("M", { price: 450.5 }), size("L (48)", { inStock: false })] };
		const black = { ...structuredClone(shirt), id: "F-2", slug: "futbolka-chorna", title: "Футболка чорна", sku: "F-2", color: "Чорний", variants: [size("S", { crmId: "F-2-S" })] };
		delete shirt.crmLinked; delete black.crmLinked;
		D.products.push(shirt, black);
		const sCsv = A.io().productsCSV(), sYml = A.io().productsYML(), cell = A.io().parseCSV(sCsv).find((r) => r.id === "F-1").variants;
		ok("розміри в CSV: одна комірка з цінами й наявністю", cell === "S | M=450.5 | L (48) (немає)", cell);
		const doc = new DOMParser().parseFromString(sYml, "application/xml"), offers = [...doc.querySelectorAll("offer[group_id]")];
		ok("розміри в YML: кожен — окремий offer зі своєю ціною, спільний group_id в усіх кольорів моделі", offers.length === 4 && new Set(offers.map((o) => o.getAttribute("group_id"))).size === 1 && offers.map((o) => o.querySelector("price").textContent).join() === "400,450.5,400,400" && offers.map((o) => o.getAttribute("available")).join() === "true,true,false,true" && [...offers[1].querySelectorAll("param")].some((x) => x.getAttribute("name") === "Розмір" && x.textContent === "M"), offers.map((o) => o.outerHTML.slice(0, 80)));
		for (const [f, text] of [["t.csv", sCsv], ["t.yml", sYml]]) {
			const before = clean();
			await open(text, f); apply();
			const diff = JSON.parse(before).map((x, i) => [x, D.products[i]]).filter(([x, y]) => ["title", "price", "variants", "inStock", "crmId", "sku"].some((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k])));
			ok(`розміри, ${f}: свій файл назад нічого не міняє`, before === clean() || !diff.length, JSON.stringify(diff[0]?.map((x) => [x.title, x.price, x.variants])));
		}
		await open("id;variants\nF-1;S=420 | XL | L (48)\n"); apply();
		const now1 = shirt.variants.map((v) => [v.name, v.price, v.crmId]);
		ok("розміри з CSV: новий додано, прибраний зник, наявні лишилися при своїх ID", JSON.stringify(now1) === '[["S",420,"F-1-S"],["XL",null,""],["L (48)",null,"F-1-L (48)"]]', JSON.stringify(now1));
		const far = `<?xml version="1.0"?><yml_catalog><shop><categories><category id="1">Сукні</category></categories><offers>${[["91", "S", "true", 900], ["92", "M", "false", 900], ["93", "L", "true", 950]].map(([id, s, av, pr]) => `<offer id="${id}" group_id="9" available="${av}"><price>${pr}</price><currencyId>UAH</currencyId><categoryId>1</categoryId><name>Сукня літня, розмір ${s}</name><vendorCode>SL-${s}</vendorCode><param name="Розмір">${s}</param><param name="Колір">Синій</param></offer>`).join("")}</offers></shop></yml_catalog>`;
		await open(far, "far.yml");
		const planned = $(".modal .dl").textContent.replace(/\s+/g, " ");
		apply();
		const dress = D.products.find((x) => x.title === "Сукня літня");
		ok("чужий YML: offer з одним group_id — один товар із розмірами", /Створити\s*1/.test(planned) && dress?.variants.map((v) => [v.name, v.price, v.sku, v.inStock].join()).join("|") === "S,,SL-S,true|M,,SL-M,false|L,950,SL-L,true" && dress.price === 900 && dress.color === "Синій" && dress.inStock === true, planned + JSON.stringify(dress));
		// розмір і назва: «Костюм» не закінчується розміром «М», а «(0-3 міс)» — не «немає»
		{
			const was = [...D.products], put = (id, title, variants, o = {}) => { const x = { ...structuredClone(shirt), id, slug: id.toLowerCase(), title, sku: id, model: "", price: 100, variants, ...o }; D.products.push(x); return x; };
			const suit = put("K-1", "Костюм", [size("М"), size("Л")]), jeans = put("K-2", "Джинси Levis", [size("S"), size("M")]), shoes = put("K-3", "Кросівки 42", [size("42"), size("43")]), lone42 = put("K-4", "Кеди 42", [size("42")]);
			const baby = put("K-5", "Боді", [size("56 (0-3 міс)", { crmId: "K-5-56" }), size("62 (не маломірить)", { crmId: "K-5-62" }), size("68 (0-3)", { inStock: false })]);
			const all = [suit, jeans, shoes, lone42, baby], then = JSON.stringify(all);
			for (const [f, text] of [["t.yml", A.io().productsYML(all)], ["t.csv", A.io().productsCSV(all)]]) {
				await open(text, f);
				const said = $(".modal").textContent;
				apply();
				ok(`розміри, ${f}: назви, що схожі на розмір, і примітки в дужках лишаються`, then === JSON.stringify(all) && !said.includes("Інша назва"), JSON.stringify(all.map((x) => [x.title, x.variants.map((v) => [v.name, v.inStock, v.crmId])])));
			}
			const sizes = (cell) => { const n = D.products.length; A.io().applyImport(A.io().planImport(A.io().parseCSV(`title;price;variants\nПроба;1;"${cell}"\n`))); return D.products.splice(n)[0].variants.map((v) => `${v.name}:${v.inStock ? 1 : 0}`).join(); };
			const outs = ["немає", "немає в наявності", "нет в наличии", "ні", "0", "0 шт", "-", "під замовлення", "sold out", "не в наявності", "закінчився"], ins = ["0-3 міс", "0–1", "не маломірить", "не на флісі", "44", "17,5 см", "закінчується"];
			ok("розміри з CSV: «немає» — лише певне слово, решта в дужках — назва", outs.every((x) => sizes(`S (${x})`) === "S:0") && ins.every((x) => sizes(`S (${x})`) === `S (${x}):1`), [...outs, ...ins].map((x) => sizes(`S (${x})`)));
			const offers = (list, more = "") => `<yml_catalog><shop><offers>${list.map(([id, name, sizes, sku = ""]) => `<offer id="${id}" ${more} available="true"><price>100</price><name>${name}</name>${sku && `<vendorCode>${sku}</vendorCode>`}${[].concat(sizes).map((s) => `<param name="Розмір">${s}</param>`).join("")}</offer>`).join("")}</offers></shop></yml_catalog>`;
			const read = (list, more) => A.io().parseYML(offers(list, more)).map((r) => `${r.title}: ${r.sizes?.map((s) => s.name) || "-"}`).join("; "), G = 'group_id="9"';
			const far = [read([["1", "Футболка Adidas", "S"], ["2", "Футболка Adidas", "M"]], G), read([["1", "Кросівки 2026", "26"]], G), read([["1", "Сукня S", "S"], ["2", "Сукня M", "M"]], G), read([["1", "Сукня S", "S"]], G)];
			ok("чужий YML: розмір зникає з назви, лише коли стоїть там окремим словом", far.join(" | ") === "Футболка Adidas: S,M | Кросівки 2026: 26 | Сукня: S,M | Сукня: S", far);
			ok("чужий YML без group_id: розмір не губиться, і кілька в одному товарі теж", read([["1", "Сукня S", "S"], ["2", "Штани", ["M", "L"]], ["3", "Пояс", []]]) === "Сукня S: S; Штани: M,L; Пояс: -", read([["1", "Сукня S", "S"], ["2", "Штани", ["M", "L"]], ["3", "Пояс", []]]));
			const n = D.products.length, kept = JSON.stringify(suit.variants);
			await open(offers([["n-1", "Новий без групи", ["S", "M"]], ["x-1", "Костюм", "М", "K-1"]]), "lone.yml");
			const said = $(".modal").textContent;
			apply();
			ok("YML без group_id: новому товару — розміри, наявному — ні, і вікно про це каже", D.products.length === n + 1 && D.products.at(-1).variants.map((v) => v.name).join() === "S,M" && JSON.stringify(suit.variants) === kept && said.includes("Розмір не взято") && said.includes("Костюм"), [D.products.at(-1).variants, suit.variants, said]);

			// один розмір із файлу — не весь товар: його ціна, артикул і назва з розміром товару не міняють; а коли розмір у товару один — це він і є
			Object.assign(suit.variants[1], { price: 120 });
			const solo = put("K-6", "Шапка", [size("54")]);
			await open(`<yml_catalog><shop><offers><offer id="K-1-л" available="false"><price>120</price><name>Костюм, розмір Л</name><vendorCode>K-1-L</vendorCode><param name="Розмір">Л</param></offer><offer id="K-6-54" available="true"><price>80</price><name>Шапка</name><param name="Розмір">54</param></offer></offers></shop></yml_catalog>`, "one.yml");
			const asked = $(".modal").textContent;
			apply();
			ok("YML без group_id: ціна одного розміру не стає ціною всього товару, назва й артикул теж", [suit.price, suit.sku, suit.title, suit.inStock].join() === "100,K-1,Костюм,true" && suit.variants.map((v) => v.price).join() === ",120" && !asked.includes("Інша назва"), [suit, asked]);
			ok("YML без group_id: у товару один розмір — ціну взято", solo.price === 80 && solo.variants.length === 1, solo);
			// задовга назва розміру обривала імпорт посередині: попередні товари вже додано, решти немає, вікно відкрите
			const from = D.products.length, long = "92-98 (зріст 92-98 см, обхват грудей 54-56 см, обхват талії 50-52 см)";
			await open(`title;price;variants\nПерший;100;S | M=150 грн\nДругий;100;${long} | 104\nТретій;;S=500 | M=600\n`);
			const plan = $(".modal").textContent;
			apply();
			const got = D.products.splice(from), slim = got.map((p) => p.variants.map((v) => v.name + "=" + v.price).join());
			ok("задовга назва розміру імпорту не обриває, «M=150 грн» — ціна", !$(".modal") && slim.join(" | ") === `S=null,M=150 | ${long.slice(0, 60).trim()}=null,104=null | S=500,M=600`, slim);
			ok("ціни лише в розмірах — товар не «без ціни»", !plan.includes("Нові без ціни"), plan);
			ok("чужий YML: розмір упізнаємо й під іншою назвою", ["Размер", "Size", "Розмір (UA)"].every((x) => A.io().parseYML(offers([["1", "Сукня", "S"], ["2", "Сукня", "M"]], G).replaceAll('"Розмір"', `"${x}"`)).map((r) => r.sizes?.length).join() === "2") && A.io().parseYML(offers([["1", "Сукня", "S"]], G).replaceAll('"Розмір"', '"Розмір упаковки"'))[0].sizes === undefined);
			D.products.splice(0, D.products.length, ...was);
		}
		const label = fields.find((x) => x.type === "variants").site, was = label.label;
		label.label = "Розмір (см";
		ok("назва поля розмірів із дужкою імпорту YML не ламає", A.io().parseYML(far.replaceAll('name="Розмір"', 'name="Розмір (см"')).length === 1);
		label.label = was;
		const bySize = { ...structuredClone(shirt), id: "F-3", slug: "lyshe-v-rozmirakh", title: "Ціна лише в розмірах", sku: "F-3", price: null, variants: [size("S", { price: 400 }), size("M", { price: 450 }), size("L")] };
		D.products.push(bySize);
		ok("YML: товар із цінами лише в розмірах є, розмір без ціни — ні", [...new DOMParser().parseFromString(A.io().productsYML(), "application/xml").querySelectorAll("offer")].filter((o) => o.id.startsWith("F-3")).map((o) => o.querySelector("price").textContent).join() === "400,450");
		Object.assign(bySize, { status: "draft", published: null });
		Object.assign(black, { status: "draft", published: "2026-01-05T00:00:00Z" });
		await open("id;status\nF-3;published\nF-2;published\n"); apply();
		ok("чернетка, опублікована з CSV, має дату публікації; повернута на сайт — свою першу", bySize.status === "published" && Date.parse(bySize.published) > 0 && black.status === "published" && black.published === "2026-01-05T00:00:00Z", JSON.stringify([bySize.published, black.published]));
		fields.splice(0, fields.length, ...own);
		const plainRows = A.io().parseYML(far);
		ok("чужий YML у магазині без розмірів: як і досі, окремі товари", plainRows.length === 3 && plainRows.every((r) => !r.sizes), JSON.stringify(plainRows[0]));
		D.products.splice(0, D.products.length, ...keep);
	}

	// ---------- чужі файли: рядок «sep=», порожні рядки, таблиця в описі, не українські назви ----------
	{
		const p = A.io().planImport(A.io().parseCSV('sep=;\r\ntitle;price;description\r\nДобрий;100;"два\r\nрядки"\r\n\r\n\r\nПоганий;сто;\r\n'));
		ok("CSV: «sep=;» від Excel — не заголовок, номер рядка — як в Excel", p.create.length === 1 && p.skip.join() === "рядок 6: «Поганий» — ціна «сто» — не число".replace("«Поганий» — ", ""), [p.create.length, p.skip]);
		const d = A.io().parseYML("<yml_catalog><shop><offers><offer id='1'><name>Т</name><description><![CDATA[<table><tr><th>Розмір</th><td>S</td></tr><tr><th>Груди</th><td>88</td></tr></table>]]></description></offer></offers></shop></yml_catalog>")[0].description;
		ok("YML: клітинки таблиці в описі не злипаються", d === "Розмір S\nГруди 88", d);
		const n = D.products.length;
		A.io().applyImport(A.io().planImport(["Рубашка с вырезом", "Żółta sukienka", "Größe M", "Памʼятка"].map((title) => ({ title, price: "1" }))));
		const slugs = D.products.splice(n).map((x) => x.slug).join();
		ok("адреса з російської, польської й німецької назви: літери не зникають", slugs === "rubashka-s-vyrezom,zolta-sukienka,groesse-m,pamiatka", slugs);
	}

	const now = JSON.stringify(D.products);
	pick("<html", "bad.xml"); ok("зламаний XML: повідомлення", await toasted("bad.xml: файл не схожий на XML"));
	pick("title;price\n", "empty.csv"); ok("порожній файл: повідомлення", await toasted("empty.csv: товарів не знайдено"));
	ok("погані файли: товари цілі", JSON.stringify(D.products) === now);
	return out;
};
const TAIL = `globalThis.READY = { D, Store, render, itemPath, redirectList, io: () => PIO };`;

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
