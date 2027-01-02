/*
 * fill.js — екран «Наповнення» (#/fill): товари разом із фото, категоріями, меню, складом CRM і публікацією за один запуск, та готові набори за тематикою.
 * Підвантажується з index.html (loadFill), спільне приходить через ctx. Додатковий шлях: «Медіа», «Товари → Імпорт» і «Синхронізувати з CRM» працюють, як працювали.
 *
 * Пакет — будь-які файли, тека чи ZIP: products.csv (або YML) — ті самі колонки, що в «Товари → Імпорт»; categories.csv — title, slug, description, image, size_chart, menu;
 * фото — за назвою файлу з колонок image і gallery, а без них — за артикулом: «A-15.jpg», «A-15-2.jpg».
 * З Instagram той самий пакет складається сам: дописи дає CRM (/api/messengers/instagram/media), підписи розбирає ig-parse.js.
 * Нічого не міняється, доки не натиснули «Виконати» (run); новий товар, де щось незрозуміло, стає чернеткою, а опублікований лишається на сайті.
 */
import { esc, has, imgSrc, live, nowISO, slugify } from "./generator.js";
import { decodeFile } from "./products-io.js";
import { NO_PRICE, toRows } from "./ig-parse.js";
import { sameLegal } from "./launch.js";

const PHOTO = /\.(jpe?g|png|webp|gif|avif|svg)$/i, LIST = /\.(csv|yml|xml|txt)$/i;
const base = (p) => String(p).split(/[\\/]/).pop(), stem = (p) => base(p).replace(/\.[a-z0-9]+$/i, ""), low = (s) => String(s ?? "").normalize("NFC").trim().toLowerCase(); // NFC: macOS пише в назвах файлів «й» і «ї» двома знаками
const SHOWN = 50, UNZIP_MAX = 600e6;
/** Колонки, яких у таблиці категорій не буває. Ціна й артикул товару необовʼязкові, тож за самими ними товарів не впізнати. */
const GOODS_COLS = ["price", "sku", "compareAt", "category", "categorySlug", "gallery", "variants"];

/** ZIP → [{ path, file }]: лише таблиці й фото. Назви з Windows без позначки UTF-8 — кодування 866. */
export async function unzip(blob) {
	const b = new Uint8Array(await blob.arrayBuffer()), v = new DataView(b.buffer), out = [];
	let e = b.length - 22, total = 0;
	while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
	if (e < 0) throw new Error("це не ZIP або архів пошкоджено");
	for (let n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); n--;) {
		if (p + 46 > b.length || v.getUint32(p, true) !== 0x02014b50) throw new Error("архів пошкоджено або він завеликий");
		const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), packed = v.getUint32(p + 20, true), at = v.getUint32(p + 42, true), len = v.getUint16(p + 28, true), raw = b.subarray(p + 46, p + 46 + len);
		p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
		let path;
		try { path = new TextDecoder("utf-8", { fatal: true }).decode(raw); } catch { path = new TextDecoder("ibm866").decode(raw); }
		if (/(^|\/)(__MACOSX\/|\.)/.test(path) || !(PHOTO.test(path) || LIST.test(path))) continue;
		if (flags & 1) throw new Error("архів із паролем");
		if (method !== 0 && method !== 8) throw new Error(`«${path}» стиснуто способом, якого браузер не знає. Запакуйте звичайним ZIP`);
		const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), part = new Blob([b.subarray(start, start + packed)]);
		const data = method ? await new Response(part.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob() : part;
		if ((total += data.size) > UNZIP_MAX) throw new Error("в архіві понад 600 МБ. Поділіть його на частини");
		out.push({ path, file: new File([data], base(path), { type: typeOf(path) }) });
	}
	return out;
}
const typeOf = (p) => ({ jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", avif: "image/avif", svg: "image/svg+xml" })[/\.([a-z]+)$/i.exec(p)?.[1].toLowerCase()] || "";

export default function initFill(ctx) {
	const { D, S, Store, CRM, COL, CANCEL, PIO, kinds, legal, ic, uid, plural, bind, pick, pickFiles, toast, rerender, rerenderSoon, downloadFile, zip, storeImages, crmLinkNew, saveAll, deployGitHub, addKindFields, kitItems, uniqueSlug, itemPath, catOf, mediaRel } = ctx;
	const F = (S.fill ??= { kind: "", ig: { user: "", token: "" }, opt: { crm: true, publish: true, cover: true }, pack: null, log: [], off: new Set() });
	const goods = (n) => `${n} ${plural(n, "товар", "товари", "товарів")}`;
	const act = (fn) => pick(() => { fn(); return CANCEL; }); // кнопка екрана: даних сайту сама не міняє
	const kitOn = () => kinds.find((k) => k.id === F.kind);
	const chartField = () => COL.product_categories.fields.some((f) => f.slug === "size_chart");
	/** Категорія набору для цієї назви: точний збіг або слово з find. */
	const kitCat = (kind, title) => { const l = kind?.kit?.categories || []; return l.find((c) => low(c.title) === low(title)) || l.find((c) => c.find && new RegExp(`(?<!\\p{L})(?:${c.find})`, "iu").test(title)); };
	const findCat = (x) => live(D.categories).find((c) => (has(x.slug) && low(c.slug) === low(x.slug)) || low(c.title) === low(x.title));
	/** Тематика, на яку схожі нинішні категорії. */
	F.kind ||= kinds.map((k) => [k.id, (k.kit?.categories || []).filter((c) => findCat(c)).length + (k.id === "clothes" ? 0 : 0.1)]).sort((a, b) => b[1] - a[1]).find(([, n]) => n >= 1)?.[0] || "";

	/* ================= Готовий набір за тематикою ================= */
	/** Чого з набору тут бракує: { key, label, what, on(): застосувати }. */
	function kitTodo(kind) {
		if (!kind) return [];
		const out = [], { charts = {}, categories = [] } = kind.kit || {}, items = kitItems(kind);
		const miss = Object.entries(kind.fields || {}).flatMap(([slug, l]) => l.filter((f) => COL[slug] && !COL[slug].fields.some((x) => x.slug === f.slug)));
		if (miss.length) out.push({ key: "fields", what: "Поля товару", label: miss.map((f) => f.label).join(", "), run: () => addKindFields(D.collections, kind) });
		for (const c of live(D.categories)) {
			const k = kitCat(kind, c.title);
			if (!k) continue;
			if (charts[k.chart] && !has(c.size_chart)) out.push({ key: "chart:" + c.id, what: "Таблиці розмірів", label: `«${c.title}»`, note: charts[k.chart].split("\n")[0].replace(/ \| /g, ", "), run: () => { c.size_chart = charts[k.chart]; c.updated = nowISO(); } });
			if (!has(c.description) && has(k.description)) out.push({ key: "desc:" + c.id, what: "Описи категорій", label: `«${c.title}»`, note: k.description, run: () => { c.description = k.description; c.updated = nowISO(); } });
		}
		for (const [i, c] of items.categories.entries()) if (!findCat(c) && !live(D.categories).some((x) => kitCat(kind, x.title) === categories[i])) out.push({ key: "cat:" + c.slug, what: "Нові категорії", label: c.title, note: c.description, run: () => D.categories.push({ ...c, slug: uniqueSlug(D.categories, c.slug) }) });
		const old = (kind.starter?.pages || []).map(({ id, ...p }) => ({ ...structuredClone(p), id: uid(), status: "draft", updated: nowISO(), published: null }));
		for (const p of [...old, ...items.pages, ...kitItems({ kit: { pages: legal } }).pages]) if (!live(D.pages).some((x) => low(x.slug) === low(p.slug) || low(x.title) === low(p.title) || sameLegal(x, p))) out.push({ key: "page:" + p.slug, what: "Сторінки", label: p.title, run: () => D.pages.push({ ...p, slug: uniqueSlug(D.pages, p.slug) }) });
		return out;
	}
	function kitPanel() {
		const kind = kitOn(), todo = kitTodo(kind), on = todo.filter((x) => !F.off.has(x.key));
		return `<div class="panel"><h3>Готовий набір за тематикою</h3>
			<div class="field"><label for="fl-kind">Що продає сайт</label><select class="select" id="fl-kind" ${bind(F, "kind", { store: false, after: () => rerender() })}><option value="">Оберіть</option>${kinds.map((k) => `<option value="${esc(k.id)}" ${k.id === F.kind ? "selected" : ""}>${esc(k.label)}</option>`).join("")}</select>
				<div class="hint">Додає лише те, чого тут бракує: наявні описи, таблиці й сторінки не змінюються.</div></div>
			${!kind ? "" : !todo.length ? '<p class="hint" style="margin:0">Усе з цього набору вже є.</p>' : `${[...new Set(todo.map((x) => x.what))].map((what) => `<div class="field" style="margin-bottom:12px"><b style="font-weight:500;font-size:13.5px">${what}</b>${todo.filter((x) => x.what === what).map((x) => `<label class="check-row" style="align-items:flex-start;margin-top:6px;font-size:13.5px"><input type="checkbox" class="checkbox" data-kit="${esc(x.key)}" ${F.off.has(x.key) ? "" : "checked"} ${bind(F, "", { store: false, set: (v) => (v ? F.off.delete(x.key) : F.off.add(x.key)) })}><span>${esc(x.label)}${x.note ? ` <span class="faint">${esc(x.note)}</span>` : ""}</span></label>`).join("")}</div>`).join("")}
			<div class="hint" style="margin-bottom:12px">Нові категорії й сторінки стануть чернетками. Числа в таблицях орієнтовні: звірте їх зі своїм товаром.</div>
			<button class="btn btn-primary" data-act="run" ${pick(() => {
				const list = todo.filter((x) => !F.off.has(x.key));
				if (!list.length) { toast("Нічого не позначено", true); return CANCEL; }
				for (const x of list) x.run();
				toast(`Додано з набору: ${list.length}. Перегляньте й натисніть «Зберегти»`, false, 5000);
			})}>${ic("plus", "i-sm")} Додати позначене${on.length ? `: ${on.length}` : ""}</button>`}</div>`;
	}

	/* ================= Пакет: файли ================= */
	const WAIT_IG = "Зачекайте: ще читаю дописи Instagram"; // їхня відповідь замінила б пакет
	async function openFiles(files) {
		if (!files?.length || F.busy) return;
		if (F.loading) return toast(WAIT_IG, true);
		try {
			const all = (await Promise.all([...files].map(async (f) => (/\.zip$/i.test(f.name) ? unzip(f).catch((e) => { throw new Error(`${f.name}: ${e.message}`); }) : [{ path: f.webkitRelativePath || f.name, file: f }])))).flat();
			const photos = all.filter((x) => PHOTO.test(x.path)), cats = [], tables = [], notes = [];
			for (const { path, file } of all.filter((x) => LIST.test(x.path))) {
				const { text } = decodeFile(await file.arrayBuffer()), yml = /^\s*(?:\uFEFF)?\s*</.test(text);
				if (/\.txt$/i.test(path) && !/[;\t,].*\n/.test(text)) continue; // примітка, а не таблиця
				const rows = yml ? PIO.parseYML(text) : PIO.parseCSV(text);
				if (!yml && !/^(product|товар)/i.test(base(path)) && (/^(categor|катего)/i.test(base(path)) || (rows.length && !rows.some((r) => GOODS_COLS.some((k) => k in r))))) cats.push(...rows);
				else if (rows.length) tables.push({ path, rows });
			}
			const records = tables.flatMap(({ path, rows }) => rows.map((r, i) => ({ ...r, _line: tables.length > 1 ? `${r._line ?? i + 2} (${base(path)})` : r._line ?? i + 2 }))); // номер рядка — у своєму файлі
			if (!records.length && !cats.length) throw new Error(photos.length ? "є лише фото, немає таблиці товарів. Самі фото завантажуйте в «Медіа»" : "немає ні products.csv, ні categories.csv");
			setPack({ from: [...files].length === 1 ? files[0].name : `файлів: ${all.length}`, photos, cats, records, notes });
		} catch (e) { toast(`Пакет не відкрито: ${e.message}`, true, 9000); }
	}
	/** Знайти фото пакета за тим, що вписано в таблиці: шлях (повний чи його кінець: тека пакета й архів додають спереду свою назву), назва файлу або назва без розширення. */
	function photoIndex(photos) {
		const norm = (p) => low(p).replace(/\\/g, "/").replace(/^\.?\//, ""), bare = (p) => p.replace(/\.[a-z0-9]+$/, "");
		const full = new Map(photos.map((x) => [norm(x.path), x])), by = new Map(), add = (k, x) => (by.has(k) ? by.get(k).includes(x) || by.get(k).push(x) : by.set(k, [x]));
		for (const x of photos) norm(x.path).split("/").forEach((_, i, all) => { const end = all.slice(i).join("/"); add(end, x); add(bare(end), x); });
		return (ref) => { const r = norm(ref); return full.has(r) ? [full.get(r)] : by.get(r) || by.get(bare(r)) || by.get(base(r)) || by.get(stem(r)) || []; };
	}
	const split = (v) => String(v || "").split(/\s*\|\s*|\n/).filter(Boolean);
	function setPack({ from, photos, cats, records, notes = [], ig = false }) {
		const find = photoIndex(photos), known = (ref) => /^https?:/i.test(ref) || D.media.some((m) => m.src === mediaRel(ref));
		const bySku = new Map(), skus = new Set(records.map((r) => low(r.sku)).filter(Boolean));
		for (const x of photos) {
			const s = low(stem(x.path)), keys = skus.has(s) ? [s] : new Set([s, s.replace(/[-_ ]\d{1,2}$/, "")]); // артикул «100-2» є в таблиці — це його фото, а не друге фото «100»
			for (const k of keys) (bySku.get(k) || bySku.set(k, []).get(k)).push(x);
		}
		const first = PIO.planImport(records), have = new Map(first.update.map((x) => [x.r, x.target])), dates = new Set(first.dates.map((x) => x.r));
		const rows = records.map((r) => {
			const old = have.get(r), checks = [...(r.checks || []), ...split(r["перевірити"]), ...(dates.has(r) ? [`«${r.saleUntil}» — не дата акції${old && has(old.sale_until) ? ", лишиться нинішня" : ""}`] : [])];
			if (!has(r.image) && !has(r.gallery) && has(r.sku)) { // фото за артикулом
				const own = (bySku.get(low(r.sku)) || []).toSorted((a, b) => stem(a.path).localeCompare(stem(b.path), "uk", { numeric: true })); // за назвою без розширення: «A-1» раніше за «A-1-2»
				if (own.length) r = { ...r, image: own[0].path, gallery: own.slice(1).map((x) => x.path).join(" | ") };
			}
			for (const ref of [r.image, ...split(r.gallery)].filter(has)) {
				const n = find(ref).length;
				if (!n && !known(ref)) checks.push(`немає фото «${base(ref)}»${old && ref === r.image && has(imgSrc(old.image)) ? ", лишиться нинішнє" : ""}`);
				else if (n > 1) checks.push(`кілька фото з назвою «${base(ref)}»${old && ref === r.image && has(imgSrc(old.image)) ? ", лишиться нинішнє" : ""}`);
			}
			const fine = !checks.some((x) => x !== NO_PRICE);
			const shown = old?.status === "published" && (!old.deleted || fine); // викинутий у кошик на сайті не стоїть: із зауваженням повертається чернеткою
			return { r: { ...r }, title: r.title, old, checks, on: true, live: r.status !== "draft" && (shown || (fine && (!old || has(r.status)))) }; // одрук у таблиці не знімає товар із сайту; чернетка без колонки status лишається чернеткою
		});
		const list = [], put = (x) => { if (has(x.title) && !list.some((y) => low(y.title) === low(x.title))) list.push(x); };
		for (const c of cats) put({ title: c.title, slug: c.slug, description: c.description, image: c.image, size_chart: c.size_chart ?? c["таблиця розмірів"], menu: c.menu ?? c["меню"], own: true });
		// товар називає категорію лише адресою: беремо її назву, інакше та сама категорія зʼявилася б двічі
		for (const { r } of rows) if (!has(r.category) && has(r.categorySlug)) r.category = [...list, ...live(D.categories)].find((c) => has(c.slug) && low(c.slug) === low(r.categorySlug))?.title || r.category;
		F.pack = { from, photos, find, rows, cats: list, notes, ig, shown: SHOWN };
		F.log = [];
		syncCats();
		rerender();
	}
	/** Категорії, які зʼявляться: з таблиці та ті, що названі в товарах. */
	function syncCats() {
		const P = F.pack, kind = kitOn();
		for (const { r } of P.rows) {
			const title = r.category || r.categorySlug;
			if (has(title) && !P.cats.some((c) => low(c.title) === low(title)) && !findCat({ title, slug: r.categorySlug || title })) P.cats.push({ title: String(title).trim() });
		}
		for (const c of P.cats) {
			c.old = findCat(c);
			const kit = c.old ? null : kitCat(kind, c.title), auto = { description: kit?.description || "", chart: (!has(c.size_chart) && chartField() && kit?.chart) || "" };
			for (const k of ["description", "chart"]) if (c[k] == null || c[k] === c.auto?.[k]) c[k] = auto[k]; // тематику міняють і після пакета; вписане людиною лишається
			c.auto = auto;
			c.inMenu ??= has(c.menu) ? !/^(0|ні|no|false)$/i.test(String(c.menu).trim()) : !c.old;
		}
	}
	/** План імпорту позначених рядків. record(x) — рядок для імпорту. Товар шукаємо за назвою з файлу, а вписану людиною ставимо потім: інакше виправлена назва загубила б сам товар. */
	function planRows(rows, record = (x) => x.r) {
		const of = new Map(rows.map((x) => { const r = record(x); return [x.typed && x.old ? { ...r, title: x.title } : r, x]; })), plan = PIO.planImport([...of.keys()]);
		for (const u of plan.update) {
			const x = of.get(u.r), title = x.typed ? String(x.r.title || "").trim() : "";
			if (title) { u.named = true; u.to = { ...u.to, title: title !== u.target.title ? title : "" }; }
		}
		return { plan, bad: new Map(plan.bad.map(({ r, why }) => [of.get(r), why])) };
	}
	const usedCats = () => { const names = new Set(F.pack.rows.filter((x) => x.on).map((x) => low(x.r.category || x.r.categorySlug))); return F.pack.cats.filter((c) => c.own || names.has(low(c.title))); };

	/* ================= Пакет: Instagram ================= */
	const ask = async (path, headers) => {
		const { r, j } = await CRM.ask(location.origin + "/api/messengers/instagram/" + path, { redirect: "manual", headers });
		if (r.type === "opaqueredirect") throw new Error("сесія входу в CRM закінчилась: перезавантажте сторінку й увійдіть знову");
		if (!j) throw new Error("це працює лише в адмінці, відкритій у CRM");
		if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
		return j;
	};
	async function openIG(more = false) {
		if (F.loading || F.busy) return;
		F.loading = true;
		rerender();
		try {
			const [j, W] = await Promise.all([
				ask(`media?${new URLSearchParams({ username: F.ig.user.trim(), after: more ? F.ig.next : "" })}`, F.ig.token.trim() ? { "x-ig-token": F.ig.token.trim() } : {}),
				fetch("ig-words.json", { cache: "no-cache", signal: AbortSignal.timeout(30000) }).then((r) => { if (!r.ok) throw new Error(`не прочитано ig-words.json (HTTP ${r.status})`); return r.json(); }),
			]);
			F.ig.posts = more ? [...F.ig.posts, ...j.posts] : j.posts;
			[F.ig.next, F.ig.account] = [j.next, j.account];
			const taken = { sku: new Set(D.products.map((p) => low(p.sku)).filter(Boolean)), titles: new Set(live(D.products).map((p) => low(p.title))), media: new Set(D.media.map((m) => stem(m.src || ""))) };
			const prev = more && F.pack?.ig ? F.pack : null; // вписане в таблиці й категоріях лишається
			const { rows, shots, skipped, known } = toRows(F.ig.posts, W, taken), old = new Map((prev?.rows || []).map((x) => [x.r.sku, x]));
			const notes = [`Дописів прочитано: ${F.ig.posts.length}${known.length ? `, уже на сайті товарів: ${known.length}` : ""}${skipped.length ? `, без товару: ${skipped.length}` : ""}.`];
			setPack({ from: `@${j.account}`, ig: true, notes, cats: [], photos: shots.map((x) => ({ path: `${x.name}.webp`, url: x.src })), records: rows.map((r) => ({ ...r, price: r.price ?? "" })) });
			for (const x of F.pack.rows) { const was = old.get(x.r.sku); if (was) Object.assign(x, { on: was.on, live: was.live, r: { ...x.r, title: was.r.title, price: was.r.price, category: was.r.category } }); }
			syncCats();
			for (const c of F.pack.cats) { const was = prev?.cats.find((x) => low(x.title) === low(c.title)); if (was) Object.assign(c, { description: was.description, chart: was.chart, inMenu: was.inMenu, auto: was.auto }); }
			if (prev) F.pack.shown = prev.shown;
		} catch (e) { toast(`Instagram: ${e.message.replace(/^Instagram: /, "")}`, true, 12000); }
		F.loading = false;
		rerender();
	}
	/** Фото допису → файл. Спершу напряму, а як браузер не дав — через CRM (не більше 60 на хвилину, тож за потреби чекає). */
	async function igFile({ path, url }) {
		let r = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(30000) }).catch(() => null);
		for (let n = 0; !r?.ok && n < 5; n++) {
			r = await fetch(`${location.origin}/api/messengers/instagram/photo?url=${encodeURIComponent(url)}`, { redirect: "manual", signal: AbortSignal.timeout(30000) }).catch(() => null);
			if (r?.status !== 429) break;
			step("Instagram просить зачекати, фото підуть далі за хвилину…");
			await new Promise((ok) => setTimeout(ok, 20000));
		}
		if (!r?.ok) throw new Error((await r?.json?.().catch(() => null))?.error || "фото не завантажилось");
		const b = await r.blob();
		return new File([b], `${stem(path)}.${{ "image/png": "png", "image/webp": "webp" }[b.type] || "jpg"}`, { type: b.type });
	}

	/* ================= Виконання ================= */
	const step = (text, state = "") => {
		if (state || !F.log.length || F.log.at(-1).state) F.log.push({ text, state }); else F.log.at(-1).text = text;
		const el = document.getElementById("fl-log");
		if (el) el.innerHTML = logHTML();
	};
	const done = (text, state = "ok") => { if (F.log.length && !F.log.at(-1).state) F.log.pop(); step(text, state); };
	const logHTML = () => F.log.map((x) => `<div class="row" style="height:auto;padding-block:11px"><span class="badge ${{ ok: "badge-success", warn: "badge-warning", error: "badge-danger" }[x.state] || ""}">${{ ok: "готово", warn: "увага", error: "помилка" }[x.state] || "…"}</span><span class="grow" style="white-space:normal;overflow-wrap:anywhere">${esc(x.text)}</span></div>`).join("");

	/** Фото пакета, які потрібні позначеним товарам і категоріям → Map(фото пакета → src у медіатеці). Уже завантажене тим самим файлом не дублюється. */
	async function putPhotos(need) {
		const src = new Map(), bad = [], todo = [];
		const same = (f) => D.media.find((m) => m.filename === f.name && (m.original?.size ?? m.size) === f.size);
		for (let i = 0; i < need.length; i += 10) { // десятками: один коміт на десять фото, і памʼяті вистачить на сотні
			const files = new Map();
			step(`Фото: ${i} з ${need.length}…`);
			await Promise.all(need.slice(i, i + 10).map(async (x) => {
				try {
					const f = x.file || await igFile(x), m = same(f);
					m ? src.set(x, m.src) : files.set(f, x);
				} catch (e) { bad.push(`${base(x.path)}: ${e.message}`); }
			}));
			for (const { f, rec } of await storeImages([...files.keys()], (f, e) => bad.push(`${f.name}: ${e.message}`))) { src.set(files.get(f), rec.src); todo.push(rec); }
		}
		if (need.length) done(`Фото в медіатеці: ${src.size}${src.size > todo.length ? ` (уже були: ${src.size - todo.length})` : ""}`);
		if (bad.length) done(`Не вийшло з фото: ${bad.length} — ${bad.slice(0, 4).join("; ")}${bad.length > 4 ? "…" : ""}. Нові товари без головного фото стануть чернетками`, "warn");
		return src;
	}
	async function run() {
		const P = F.pack, rows = P?.rows.filter((x) => x.on) || [];
		if (!P || F.busy || S.saving || S.deploying) return;
		if (F.loading) return toast(WAIT_IG, true);
		if (!Store.canWrite) return toast("Підключіть GitHub (Налаштування → Сховище і GitHub)", true);
		if (Store.dirtyAny) return toast("Є незбережені зміни. Збережіть або відкиньте їх: інакше вони пішли б разом із пакетом", true, 7000);
		const cats = usedCats();
		if (!rows.length && !cats.length) return toast("Нічого не позначено", true);
		F.busy = S.filling = true;
		F.log = [];
		rerender();
		const { opt } = F;
		let failed = false;
		try {
			/* фото */
			/** old — товар уже є: з кількох однаково названих фото навмання не беремо, лишається нинішнє. */
			const get = (ref, old) => { const l = has(ref) ? P.find(ref) : []; return old && l.length > 1 ? null : l[0]; };
			const need = [...rows.flatMap(({ r, old }) => [r.image, ...split(r.gallery)].map((ref) => get(ref, old))), ...cats.map((c) => get(c.image))];
			const src = await putPhotos([...new Set(need.filter(Boolean))]);
			const place = (ref, old) => { const x = get(ref, old); return !has(ref) ? "" : x ? src.get(x) || "" : /^https?:/i.test(ref) ? ref : D.media.some((m) => m.src === mediaRel(ref)) ? mediaRel(ref) : ""; };

			/* категорії */
			const now = nowISO(), charts = kitOn()?.kit?.charts || {}, made = [];
			for (const c of cats) {
				let to = findCat(c);
				if (!to) D.categories.push(made[made.push(to = { id: uid(), slug: uniqueSlug(D.categories, slugify(c.slug || c.title) || uid().toLowerCase()), title: c.title, status: "draft", description: "", image: null, created: now, updated: now, published: null, deleted: null }) - 1]);
				const put = (k, v) => { if (has(v) && to[k] !== v) { to[k] = v; to.updated = now; } };
				put("description", c.description);
				put("image", place(c.image));
				if (chartField()) put("size_chart", c.size_chart || (!has(to.size_chart) ? charts[c.chart] : ""));
			}

			/* товари */
			const record = ({ r, old, live: on }) => {
				const { checks, sizes, post, ...x } = r, image = place(r.image, old);
				if (sizes && !P.ig) x.sizes = sizes; // розміри з YML; у рядка з Instagram вони вже у variants
				return { ...x, price: has(r.price) ? String(r.price) : "", image, gallery: split(r.gallery).map((ref) => place(ref, old)).filter(Boolean).join(" | "), status: on && (image || !has(r.image) || old?.status === "published" || has(imgSrc(old?.image))) ? "published" : "draft" };
			};
			const { plan } = planRows(rows, record), before = new Set(D.products), wereOn = plan.update.map((x) => x.target).filter((p) => p.status === "published"), res = PIO.applyImport(plan, { makeCats: true });
			const fresh = D.products.filter((p) => !before.has(p)), touched = [...fresh, ...plan.update.map((x) => x.target)];
			if (rows.length) done(`Товари: створено ${res.cr}, оновлено ${res.up}${fresh.some((p) => p.status === "draft") ? `, з нових чернеток ${fresh.filter((p) => p.status === "draft").length}` : ""}${wereOn.some((p) => p.status === "draft") ? `, знято з сайту ${wereOn.filter((p) => p.status === "draft").length}` : ""}`);
			const bad = plan.bad.map(({ r, why }) => `${r._line ? `рядок ${r._line}` : r.sku}: ${why}`); // у дописів рядків немає
			if (bad.length) done(`Пропущено рядків: ${bad.length} — ${bad.slice(0, 4).join("; ")}${bad.length > 4 ? "…" : ""}`, "warn");

			/* категорія видима, щойно в ній є товар (нова без них — чернетка, у меню не йде); обкладинка — фото товару */
			let shown = 0;
			for (const c of new Set(touched.filter((p) => p.status === "published" && p.active !== false).map(catOf).filter(Boolean))) if (c.status === "draft") { Object.assign(c, { status: "published", published: now, updated: now }); if (!made.includes(c)) shown++; }
			if (opt.cover) for (const c of live(D.categories)) {
				const pic = has(imgSrc(c.image)) ? "" : imgSrc(touched.find((p) => p.category === c.id && has(imgSrc(p.image)))?.image);
				if (pic) { c.image = pic; c.updated = now; }
			}
			const menu = D.menus.find((m) => m.name === opt.menu), added = [];
			for (const c of menu ? cats.filter((x) => x.inMenu) : []) {
				const to = findCat(c), url = to && itemPath("product_categories", to);
				if (!to || to.status !== "published" || JSON.stringify(menu.items).includes(JSON.stringify(url))) continue;
				menu.items.push({ label: to.title, url, type: "collection", classes: "" });
				added.push(to.title);
			}
			if (cats.length || shown) done(`Категорії: нових ${made.length}${shown ? `, показано ${shown}` : ""}${added.length ? `; у меню «${menu.label}»: ${added.join(", ")}` : ""}`);
			const empty = made.filter((c) => c.status === "draft").map((c) => c.title);
			if (empty.length) done(`Нові категорії без товарів на сайті лишились чернетками, у меню їх немає: ${empty.slice(0, 4).join(", ")}${empty.length > 4 ? "…" : ""}`, "warn");
			Store.touch("base");

			/* CRM: без неї замовлення нового товару відхилили б */
			if (opt.crm && touched.length) {
				if (!CRM.ready()) done("CRM недоступна: замовлень на нові товари вона не прийме. " + CRM.notHere(), "warn");
				else try {
					step("Додаю в склад CRM…");
					const { sent, taken, long } = await crmLinkNew(touched);
					done(sent ? `Склад CRM: додано позицій ${sent}, без обліку залишку` : "Склад CRM: нових позицій немає");
					if (taken.length) done(`У CRM уже є інший товар із таким ID: ${taken.slice(0, 4).join(", ")}${taken.length > 4 ? "…" : ""}. Змініть «ID у CRM» у цих товарах`, "warn");
					if (long.length) done(`«ID у CRM» довший за 100 символів, CRM такого не приймає: ${long.slice(0, 4).join(", ")}${long.length > 4 ? "…" : ""}. Вкоротіть його в цих товарах`, "warn");
				} catch (e) { done(`CRM: ${e.message}. Товари збережено, звʼяжіть їх кнопкою «Синхронізувати з CRM»`, "warn"); }
			}

			step("Зберігаю…");
			if (!(await saveAll({ note: `наповнення: ${P.from}` }))) throw new Error("зміни не збережено. Вони лишились чернеткою: натисніть «Зберегти» або «Відкинути незбережені зміни»");
			done("Збережено в GitHub");
			F.pack = null; // те саме вдруге не потрібно
			F.ig.posts = [];
			if (opt.publish) {
				step("Публікую сайт…");
				const p = await deployGitHub();
				p?.ok ? done(`Сайт опубліковано: змінено файлів ${p.changed}`) : done(p?.lost && !p.cancelled ? `Сайт опубліковано, але без фото: ${p.lost}. Які саме — в «Експорті»` : p?.cancelled ? "Публікацію скасовано. Зміни збережено" : "Сайт не опубліковано. Зміни збережено: натисніть «Опублікувати сайт»", "warn");
			}
		} catch (e) {
			console.error(e);
			failed = true;
			done(e.message, "error");
		}
		F.busy = S.filling = false;
		rerender();
		toast(failed ? "Наповнення зупинилось: причина — на екрані" : "Наповнення завершено", failed, 5000);
	}

	/* ================= Екран ================= */
	function sample() {
		const kind = kitOn(), sizes = COL.products.fields.some((f) => f.type === "variants"), [a, b] = [kind?.kit?.categories?.[0]?.title || "Категорія 1", kind?.kit?.categories?.[1]?.title || "Категорія 2"];
		const csv = (rows) => "\uFEFF" + rows.map((r) => r.map((x) => (/[";\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x)).join(";")).join("\r\n") + "\r\n";
		const files = [
			["products.csv", csv([["sku", "title", "price", "category", "description", "image", "gallery", ...(sizes ? ["variants"] : [])], ["A-1", "Назва товару 1", "500", a, "Опис товару", "A-1.jpg", "A-1-2.jpg | A-1-3.jpg", ...(sizes ? ["S | M | L=550"] : [])], ["A-2", "Назва товару 2", "700", b, "", "", "", ...(sizes ? ["M (немає) | L"] : [])]])],
			["categories.csv", csv([["title", "description", "image", ...(chartField() ? ["size_chart"] : []), "menu"], [a, "Опис категорії", "", ...(chartField() ? ["Розмір | Груди, см\nS | 84–88\nM | 88–92"] : []), "так"], [b, "", "", ...(chartField() ? [""] : []), "ні"]])],
			["photo/ЯК НАЗВАТИ ФОТО.txt", "Фото кладіть у цю теку.\r\nНазва — як у колонці image або як артикул: A-2.jpg, A-2-2.jpg, A-2-3.jpg.\r\nГотову теку запакуйте в ZIP і відкрийте в «Наповненні».\r\n"],
		];
		downloadFile("zrazok-paketa.zip", zip(files));
	}
	const thumb = (x) => { // адреса мініатюри: файл пакета, Instagram або медіатека
		const p = has(x.r.image) ? F.pack.find(x.r.image)[0] : null;
		return p ? p.url || (p.view ??= URL.createObjectURL(p.file)) : /^(https?:|media\/)/.test(x.r.image || "") ? x.r.image : "";
	};
	function packPanel() {
		syncCats(); // тематику, поля чи категорії могли змінити після того, як пакет відкрили
		const P = F.pack, on = P.rows.filter((x) => x.on), { bad, plan } = planRows(on), take = on.length - bad.size, noPrice = plan.unpriced, cats = usedCats();
		const names = [...new Set([...live(D.categories).map((c) => c.title), ...(kitOn()?.kit?.categories || []).map((c) => c.title)])], charts = Object.keys(kitOn()?.kit?.charts || {});
		F.opt.menu ??= (D.menus.find((m) => m.name === "footer_company") || D.menus[0])?.name || "";
		return `<div class="panel" id="fl-pack"><div class="btn-row" style="justify-content:space-between;margin-bottom:12px"><h3 style="margin:0">Пакет: ${esc(P.from)}</h3><button class="btn btn-ghost btn-sm" data-act="run" ${act(() => { F.pack = null; rerender(); })}>${ic("x", "i-sm")} Прибрати</button></div>
			${P.notes.map((n) => `<p class="hint" style="margin:0 0 10px">${esc(n)}</p>`).join("")}
			${P.rows.length ? `<div class="table-scroll"><table class="table"><thead><tr><th class="w-check"><span class="sr-only">Взяти</span></th><th><span class="sr-only">Фото</span></th><th>Товар</th><th>Ціна</th><th>Категорія</th><th>На сайт</th></tr></thead><tbody>${P.rows.slice(0, P.shown).map((x) => `<tr data-sku="${esc(x.r.sku || "")}">
				<td class="w-check"><input type="checkbox" class="checkbox" aria-label="Взяти: ${esc(x.r.title || x.r.sku || "")}" ${x.on ? "checked" : ""} ${bind(x, "on", { store: false, after: rerenderSoon })}></td>
				<td>${((s) => (s ? `<img class="thumb" src="${esc(s)}" alt="" loading="lazy" referrerpolicy="no-referrer" ${P.ig && /^https?:/.test(s) ? 'crossorigin="anonymous"' : ""}>` : ""))(thumb(x))}</td>
				<td style="min-width:210px;padding-block:8px"><input class="input input-sm" aria-label="Назва" value="${esc(x.r.title || "")}" placeholder="${esc(x.old?.title || "Назва")}" ${bind(x.r, "title", { store: false, after: () => { x.typed = true; rerenderSoon(); } })}><div class="hint" style="margin:4px 0 0">${x.old ? "оновити · " : ""}${esc([x.r.sku, x.r.variants].filter(has).join(" · "))}${bad.has(x) ? ` <span class="err">Рядок буде пропущено: ${esc(bad.get(x))}.</span>` : ""}${x.checks.length ? ` <span class="err">${esc([...new Set(x.checks)].join("; "))}</span>` : ""}${/^https:\/\/www\.instagram\.com\//.test(x.r["допис"] || "") ? ` <a href="${esc(x.r["допис"])}" target="_blank" rel="noopener">допис</a>` : ""}</div></td>
				<td><input class="input input-sm" style="width:92px;padding-inline:8px" aria-label="Ціна" inputmode="decimal" value="${esc(x.r.price ?? "")}" ${bind(x.r, "price", { store: false, after: rerenderSoon })}></td>
				<td><input class="input input-sm" style="min-width:130px" aria-label="Категорія" list="fl-cats" value="${esc(x.r.category || x.r.categorySlug || "")}" ${bind(x.r, "category", { store: false, after: () => { delete x.r.categorySlug; syncCats(); rerenderSoon(); } })}></td>
				<td><input type="checkbox" class="checkbox" aria-label="Показати на сайті: ${esc(x.r.title || x.r.sku || "")}" title="Без позначки товар стане чернеткою" ${x.live ? "checked" : ""} ${bind(x, "live", { store: false })}></td></tr>`).join("")}</tbody></table></div>
			<datalist id="fl-cats">${names.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
			<div class="btn-row" style="margin-top:10px">${P.rows.length > P.shown ? `<button class="btn btn-sm" data-act="run" ${act(() => { P.shown += 100; rerender(); })}>Показати ще (${P.rows.length - P.shown})</button>` : ""}${P.ig && F.ig.next ? `<button class="btn btn-sm" data-act="run" ${act(() => openIG(true))} ${F.loading ? "disabled" : ""}>${F.loading ? "Читаю…" : "Старіші дописи"}</button>` : ""}
				<button class="btn btn-ghost btn-sm" data-act="run" ${act(() => { const all = P.rows.some((x) => !x.on); for (const x of P.rows) x.on = all; rerender(); })}>${P.rows.some((x) => !x.on) ? "Позначити всі" : "Зняти всі"}</button></div>
			<div class="hint" style="margin-top:8px">Без позначки «На сайт» товар стане чернеткою, а опублікований зникне із сайту. Новий товар із зауваженням теж іде в чернетки.${noPrice ? ` <span class="err">Без ціни: ${noPrice}. На сайті буде «Ціну уточнюйте», у кошик їх не покласти.</span>` : ""}</div>` : ""}
			${cats.length ? `<h3 style="margin:18px 0 10px">Категорії</h3>${cats.map((c) => `<div class="size-row" style="margin-bottom:10px"><label class="wide"><span>${esc(c.title)} <span class="badge">${c.old ? "оновити" : "нова"}</span></span><input class="input input-sm" placeholder="Опис: один рядок для покупця й Google" value="${esc(c.description || "")}" ${bind(c, "description", { store: false })}></label>
				${charts.length && chartField() && !has(c.size_chart) && !has(c.old?.size_chart) ? `<label>Таблиця розмірів<select class="select select-sm" ${bind(c, "chart", { store: false })}><option value="">Без таблиці</option>${charts.map((k) => `<option value="${esc(k)}" ${c.chart === k ? "selected" : ""}>${esc(kitOn().kit.charts[k].split("\n")[0].split(" | ").slice(0, 2).join(", "))}</option>`).join("")}</select></label>` : ""}
				<label class="check-row" style="display:flex;flex:0 0 auto"><input type="checkbox" class="checkbox" ${c.inMenu ? "checked" : ""} ${bind(c, "inMenu", { store: false })}> У меню</label></div>`).join("")}` : ""}
			<h3 style="margin:18px 0 10px">Разом із цим</h3>
			${cats.length ? `<div class="field"><label for="fl-menu">Меню для категорій</label><select class="select" id="fl-menu" ${bind(F.opt, "menu", { store: false })}>${D.menus.map((m) => `<option value="${esc(m.name)}" ${F.opt.menu === m.name ? "selected" : ""}>${esc(m.label)}</option>`).join("")}</select></div>` : ""}
			${[["cover", "Категоріям без фото поставити фото їхнього товару"], ["crm", "Додати нові товари в склад CRM (без цього замовлення на них не пройдуть)"], ["publish", "Опублікувати сайт"]].map(([k, t]) => `<label class="check-row" style="margin-bottom:8px"><input type="checkbox" class="checkbox" ${F.opt[k] ? "checked" : ""} ${bind(F.opt, k, { store: false })}> ${t}</label>`).join("")}
			<div class="btn-row" style="margin-top:12px"><button class="btn btn-primary" id="fl-run" data-act="run" ${act(run)} ${(take || cats.length) && !F.loading ? "" : "disabled"}>Виконати${take ? `: ${goods(take)}` : ""}</button></div>
		</div>`;
	}
	function viewFill() {
		const head = `<div class="page-head"><div><h1>Наповнення</h1><p>Товари з фото, категорії, склад CRM і публікація — за один раз</p></div></div>`;
		const log = F.log.length ? `<div class="card" style="margin-bottom:18px"><div class="card-head">${F.busy ? "Виконую. Не закривайте сторінку" : "Що зроблено"}</div><div class="rows" id="fl-log" role="status">${logHTML()}</div></div>` : "";
		if (F.busy) return `<div class="page">${head}${log}</div>`;
		return `<div class="page">${head}${log}
			${F.pack ? packPanel() : ""}
			<div class="panel" id="fl-files"><h3>З файлів</h3>
				<p class="hint" style="margin:0 0 12px">Таблиця товарів (CSV з Excel чи Google Таблиць або YML), за бажання — <span class="tag">categories.csv</span>, і фото. Усе разом: ZIP, тека або кілька файлів. Фото знаходяться за назвою з таблиці або за артикулом. Готова тека ручного імпорту з Instagram теж підходить.</p>
				<div class="btn-row"><button class="btn btn-primary" data-act="run" ${act(() => pickFiles(".zip,.csv,.yml,.xml,.txt,image/*", true).then(openFiles))}>${ic("upload", "i-sm")} Обрати файли або ZIP</button><button class="btn" data-act="run" ${act(() => { const i = Object.assign(document.createElement("input"), { type: "file", webkitdirectory: true, onchange: () => openFiles([...i.files]) }); i.click(); })}>Обрати теку</button><button class="btn btn-ghost" data-act="run" ${act(sample)}>${ic("download", "i-sm")} Зразок пакета</button></div></div>
			<div class="panel" id="fl-ig"><h3>З Instagram</h3>
				<p class="hint" style="margin:0 0 12px">Читає дописи профілю, підключеного в CRM (Налаштування → Месенджери), і складає з них товари. Уже додані дописи пропускає. Вручну, без підключення: збережена сторінка профілю або архів, далі — «З файлів».</p>
				<div class="two-col"><div class="field"><label for="fl-user">Акаунт</label><input class="input" id="fl-user" placeholder="підключений у CRM" value="${esc(F.ig.user)}" ${bind(F.ig, "user", { store: false })}><div class="hint">Інший професійний акаунт можна прочитати, лише коли в CRM токен сторінки Facebook.</div></div>
				<div class="field"><label for="fl-token">Разовий токен</label><input class="input mono-input" id="fl-token" type="password" autocomplete="off" spellcheck="false" placeholder="токен клієнта" value="${esc(F.ig.token)}" ${bind(F.ig, "token", { store: false })}><div class="hint">Необовʼязково: для акаунта, якого немає в CRM. Ніде не зберігається.</div></div></div>
				<button class="btn btn-primary" data-act="run" ${act(() => openIG())} ${F.loading ? "disabled" : ""}>${F.loading ? "Читаю…" : "Показати нові товари"}</button></div>
			${kitPanel()}</div>`;
	}
	return { viewFill, openFiles, openIG, run, setPack };
}
