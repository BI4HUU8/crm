/*
 * crop.js — обрізання фото медіатеки: вікно з рамкою, заміна фото на всьому сайті, повернення оригіналу.
 * Підвантажується з index.html (loadCrop), коли вперше натиснуто «Обрізати» чи «Повернути оригінал».
 * Обрізане — завжди новий файл: наявні в media/ не перезаписуються. Необрізаний файл із його копіями лишається в m.before
 * ({ src, mime, size, width, height, original?, sizes?, crop: [x, y, ширина, висота] }): його читають історія версій і повторне обрізання,
 * яке завжди починається з нього, а не з уже обрізаного. Файли попереднього обрізання стирає найближче збереження (Store.drop),
 * а їхні адреси лишаються в m.was: версія запису з історії, де стоїть таке фото, дістає нинішнє (photosNow в index.html).
 * Назва обрізаного файлу щоразу нова: під звільненою браузери й Cloudflare ще показували б попереднє обрізання.
 * Спільні змінні й функції адмінки приходять через ctx: потрібна ще одна — допиши її і тут, і в loadCrop.
 */
import { decodeSafe, esc, nowISO, slugify } from "./generator.js";

const RATIOS = [["", "Довільні"], ["same", "Як у всього фото"], ["1", "1:1 — квадрат"], ["0.8", "4:5 — вертикальне"], ["0.75", "3:4 — вертикальне"], ["1.3333", "4:3"], ["1.5", "3:2"], ["1.7778", "16:9 — широке"], ["0.5625", "9:16 — на весь телефон"]];
const EXACT = { 1.3333: 4 / 3, 1.7778: 16 / 9 };
const HANDLES = [["nw", -1, -1], ["n", 0, -1], ["ne", 1, -1], ["e", 1, 0], ["se", 1, 1], ["s", 0, 1], ["sw", -1, 1], ["w", -1, 0]];
const MIN = 16; // найменша сторона рамки, пікселів фото
const WAS = 60; // скільки стертих адрес памʼятає запис: 20 версій в історії × (фото й дві копії)
const FILE = ["src", "mime", "size", "width", "height", "original", "sizes"]; // поля запису медіатеки, які описують сам файл
const CSS = `
.crop-stage { text-align: center; padding: 16px; background: var(--bg-muted); border-radius: var(--radius); }
.crop-box { position: relative; display: inline-block; max-width: 100%; line-height: 0; touch-action: none; user-select: none; -webkit-user-select: none; }
.crop-box canvas { display: block; max-width: 100%; max-height: min(52vh, 560px); }
.crop-shade { position: absolute; inset: 0; background: rgba(0, 0, 0, 0.55); pointer-events: none; }
.crop-frame { position: absolute; border: 1px solid #fff; outline: 1px solid rgba(0, 0, 0, 0.6); cursor: move; }
.crop-frame:focus-visible { outline: 2px solid var(--brand); }
.crop-frame i { position: absolute; width: 28px; height: 28px; translate: -50% -50%; display: grid; place-items: center; }
.crop-frame i::after { content: ""; width: 12px; height: 12px; background: #fff; border: 1px solid rgba(0, 0, 0, 0.6); border-radius: 3px; }
.crop-tools { display: flex; flex-wrap: wrap; gap: 12px; align-items: end; margin-top: 14px; }
.crop-tools .field { margin: 0; }
.crop-tools .input { width: 100px; }`;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

export default function initCrop(ctx) {
	const { D, C, S, Store, ic, uid, toast, modal, rerender, rerenderSoon, openMediaDetail, mediaName, ownFiles, loadImg, fitIn, scaleTo, encodeImg, prepSizes, putImages, resizeOn, EXT, imgSet, setLogo, setFavicon, WORK_MS } = ctx;

	/** Поставити рамку r у межі фото W×H цілими пікселями. */
	const fix = (r, W, H) => {
		const w = clamp(Math.round(r.w), 1, W), h = clamp(Math.round(r.h), 1, H);
		return { x: clamp(Math.round(r.x), 0, W - w), y: clamp(Math.round(r.y), 0, H - h), w, h };
	};
	/** Найбільша рамка з пропорціями k навколо середини рамки r. */
	const fitRatio = (r, k, W, H) => {
		const w = Math.min(W, H * k), h = w / k;
		return fix({ x: r.x + r.w / 2 - w / 2, y: r.y + r.h / 2 - h / 2, w, h }, W, H);
	};
	/** Потягнути за край (hx, hy: −1, 0, 1) на dx, dy пікселів фото; протилежний край стоїть. k — пропорції або 0. */
	function stretch(r, hx, hy, dx, dy, k, W, H) {
		const mw = Math.min(MIN, W), mh = Math.min(MIN, H);
		let x1 = r.x, y1 = r.y, x2 = r.x + r.w, y2 = r.y + r.h;
		if (hx < 0) x1 = clamp(x1 + dx, 0, Math.max(0, x2 - mw));
		if (hx > 0) x2 = clamp(x2 + dx, Math.min(W, x1 + mw), W);
		if (hy < 0) y1 = clamp(y1 + dy, 0, Math.max(0, y2 - mh));
		if (hy > 0) y2 = clamp(y2 + dy, Math.min(H, y1 + mh), H);
		if (!k) return fix({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 }, W, H);
		const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
		const maxW = hx < 0 ? x2 : hx > 0 ? W - x1 : 2 * Math.min(cx, W - cx), maxH = hy < 0 ? y2 : hy > 0 ? H - y1 : 2 * Math.min(cy, H - cy);
		const w = Math.min(hx && hy ? Math.max(x2 - x1, (y2 - y1) * k) : hx ? x2 - x1 : (y2 - y1) * k, maxW, maxH * k), h = w / k;
		return fix({ x: hx < 0 ? x2 - w : hx > 0 ? x1 : cx - w / 2, y: hy < 0 ? y2 - h : hy > 0 ? y1 : cy - h / 2, w, h }, W, H);
	}

	/** Яким стане вирізане: більше за межу медіатеки зменшується. */
	const outSize = (r) => (resizeOn() ? fitIn(r.w, r.h, imgSet().max) : [r.w, r.h]);

	/** Файли обрізаного фото: основний і зменшені копії, одним комітом. → поля FILE для запису медіатеки. */
	async function cutFiles(m, img, r) {
		const from = m.before || m, list = [], rec = { src: "" };
		let pic = Object.assign(document.createElement("canvas"), { width: r.w, height: r.h });
		pic.getContext("2d").drawImage(img, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
		const [w, h] = outSize(r);
		if (w < r.w || h < r.h) pic = scaleTo(pic, w, h);
		const blob = await encodeImg(pic, from.mime);
		if (!blob) throw new Error("браузер не зміг записати зображення");
		const stem = (slugify(decodeSafe(String(from.src).split(/[?#]/)[0].split("/").pop().replace(/\.[^.]+$/, ""))) || "image") + "-crop-" + Date.now().toString(36);
		list.push([`media/${stem}${EXT[blob.type] || ".webp"}`, blob, (path) => (rec.src = path)]);
		const sizes = resizeOn() || from.sizes ? await prepSizes(list, pic, stem, from.mime) : {};
		await putImages(list, `Адмінка: обрізано фото ${mediaName(m).slice(0, 100)}`);
		return Object.assign(rec, { mime: blob.type, size: blob.size, width: pic.width, height: pic.height, ...(Object.keys(sizes).length ? { sizes } : {}) });
	}

	/** Замінити адреси фото в усіх рядках o. to: адреса → нова адреса. → скільки рядків змінено. */
	function swapIn(o, to, skip = []) {
		let n = 0;
		const one = (s) => to.get(s) ?? s.replace(/(?<![\w.-]\/|[\w.-])(\/?)(media\/[^"'()\s?#<>\\]+\.(?:png|jpe?g|webp|gif|avif))/gi, (all, slash, rel) => { const v = to.get(decodeSafe(rel)); return v ? slash + v : all; });
		const walk = (x, top) => {
			for (const [k, v] of Object.entries(x || {})) {
				if (top && skip.includes(k)) continue;
				if (v && typeof v === "object") walk(v);
				else if (typeof v === "string") { const s = one(v); if (s !== v) { x[k] = s; n++; } }
			}
		};
		walk(o, true);
		return n;
	}

	/** Записати в m інший файл (next — поля FILE) і поставити його всюди, де стояв попередній. before — необрізаний файл або null. */
	async function swap(m, next, before) {
		const was = { src: m.src, sizes: m.sizes }, site = D.site;
		const logo = [site.logoSource, site.logo].includes(was.src), favicon = site.favicon === was.src;
		for (const k of FILE) delete m[k];
		Object.assign(m, next);
		if (before) m.before = before; else delete m.before;
		const to = new Map([[was.src, m.src], [decodeSafe(was.src), m.src]]);
		for (const [k, v] of Object.entries(was.sizes || {})) if (v?.src) to.set(decodeSafe(v.src), m.sizes?.[k]?.src || m.src); // копію могли вписати в CSS
		for (const it of new Set([...D.pages, ...D.products, ...D.categories, S.current?.item])) swapIn(it, to, ["slug", "id"]);
		swapIn(D.theme, to);
		swapIn(site, to, ["logo", "logoSource", "logoSize", "favicon", "icons"]); // у логотипа й іконок свої зменшені копії
		if (swapIn(C.blocks, to) + swapIn(C.styles, to)) Store.touch("comp");
		const keep = new Set([...ownFiles(m), ...(before ? ownFiles(before) : [])]), dead = ownFiles(was).filter((p) => p && !keep.has(p));
		if (dead.length) {
			m.was = [...new Set([...(m.was || []), ...dead])].slice(-WAS);
			Store.drop(dead);
		}
		Store.touch("base");
		if (logo) await setLogo(m.src);
		if (favicon) await setFavicon(m.src);
	}

	/** Показати результат у вікні файлу, якщо вікно досі те, з якого почали. Його закрили чи відкрили інше, доки фото записувалося, — не заважаємо: скаже повідомлення. */
	const show = (m, box) => {
		if (!box?.isConnected) return rerenderSoon();
		rerender();
		openMediaDetail(m.id);
	};

	async function restore(m, box) {
		if (!m.before) return;
		toast("Повертаю оригінал…", false, WORK_MS);
		const { crop, ...file } = m.before;
		await swap(m, file, null);
		show(m, box);
		toast("Оригінал повернуто. Натисніть «Зберегти»");
	}

	/** win — вікно, де натиснули «Обрізати»: його закрили чи відкрили інше, доки фото завантажувалося, — обрізання вже не потрібне. */
	async function open(id, win) {
		const m = D.media.find((x) => x.id === id);
		if (!m) return;
		const from = m.before || m;
		toast("Відкриваю фото…");
		const img = await loadImg(from.src);
		if (win && !win.isConnected) return;
		const W = img.naturalWidth, H = img.naturalHeight, old = m.before?.crop;
		let k = 0, r = { x: 0, y: 0, w: W, h: H };
		if (Array.isArray(old) && old.length === 4 && old.every(Number.isFinite)) r = fix({ x: old[0], y: old[1], w: old[2], h: old[3] }, W, H);

		modal(`<div class="modal modal-lg"><style>${CSS}</style>
			<div class="modal-head"><h3>Обрізати: ${esc(mediaName(m))}</h3><button class="btn btn-ghost btn-sm btn-icon" data-act="close" aria-label="Закрити">${ic("x")}</button></div>
			<div class="modal-body">
				<div class="crop-stage"><div class="crop-box"><div class="crop-shade"></div>
					<div class="crop-frame" tabindex="0" role="group" aria-label="Рамка: стрілки пересувають, стрілки з Shift міняють розмір">${HANDLES.map(([n, x, y]) => `<i data-h="${n}" style="left:${(x + 1) * 50}%;top:${(y + 1) * 50}%;cursor:${n}-resize"></i>`).join("")}</div></div></div>
				<div class="crop-tools">
					<div class="field"><label for="crop-ratio">Пропорції</label><select class="select select-sm" id="crop-ratio">${RATIOS.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></div>
					<div class="field"><label for="crop-w">Ширина, px</label><input class="input input-sm" id="crop-w" type="number" min="1" max="${W}"></div>
					<div class="field"><label for="crop-h">Висота, px</label><input class="input input-sm" id="crop-h" type="number" min="1" max="${H}"></div>
					<button type="button" class="btn btn-sm" data-crop="all">Усе фото</button>
				</div>
				<div class="hint" id="crop-note" aria-live="polite"></div>
				<div class="hint">«Обрізати» замінить фото скрізь, де воно стоїть на сайті. Оригінал лишиться, його можна повернути. «Зберегти копією» додасть обрізане фото в медіатеку окремо.</div>
			</div>
			<div class="modal-foot"><button type="button" class="btn" data-crop="back" style="margin-inline-end:auto">Назад</button><button type="button" class="btn" data-crop="copy">${ic("copy", "i-sm")} Зберегти копією</button><button type="button" class="btn btn-primary" data-crop="cut">${ic("crop", "i-sm")} Обрізати</button></div></div>`);
		const box = document.querySelector("#overlay .modal"), $ = (s) => box.querySelector(s);
		const stage = $(".crop-box"), frame = $(".crop-frame"), shade = $(".crop-shade"), wIn = $("#crop-w"), hIn = $("#crop-h"), note = $("#crop-note");
		stage.prepend(scaleTo(img, ...fitIn(W, H, 1600)));

		const whole = () => r.w === W && r.h === H;
		function draw() {
			const [l, t, w, h] = [r.x / W, r.y / H, r.w / W, r.h / H].map((v) => v * 100), R = l + w, B = t + h;
			Object.assign(frame.style, { left: l + "%", top: t + "%", width: w + "%", height: h + "%" });
			shade.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${l}% ${t}%, ${R}% ${t}%, ${R}% ${B}%, ${l}% ${B}%, ${l}% ${t}%)`;
			if (document.activeElement !== wIn) wIn.value = r.w;
			if (document.activeElement !== hIn) hIn.value = r.h;
			const [ow, oh] = outSize(r), less = ow < r.w || oh < r.h ? ` Рамка — ${r.w} × ${r.h}, але фото, більші за ${imgSet().max} px, медіатека зменшує.` : "";
			note.textContent = whole() ? `Рамка займає все фото: ${W} × ${H}. Потягніть за кут чи край.` : `Було ${W} × ${H}, стане ${ow} × ${oh}.${less}${Math.max(ow, oh) < imgSet().md ? " Для великого фото товару цього замало: буде нечітко." : ""}`;
			$('[data-crop="copy"]').disabled = whole();
			$('[data-crop="cut"]').disabled = whole() && !m.before;
		}
		draw();
		frame.focus({ preventScroll: true });

		stage.addEventListener("pointerdown", (e) => {
			if (e.button || !e.target.closest(".crop-frame")) return;
			e.preventDefault();
			frame.focus({ preventScroll: true });
			const [, hx, hy] = HANDLES.find(([n]) => n === e.target.dataset.h) || [], start = r, area = stage.getBoundingClientRect();
			stage.setPointerCapture(e.pointerId);
			const move = (ev) => {
				if (ev.pointerId !== e.pointerId) return;
				const dx = (ev.clientX - e.clientX) * W / area.width, dy = (ev.clientY - e.clientY) * H / area.height;
				r = hx === undefined ? fix({ ...start, x: start.x + dx, y: start.y + dy }, W, H) : stretch(start, hx, hy, dx, dy, k, W, H);
				draw();
			};
			const end = (ev) => { if (ev.pointerId === e.pointerId) for (const [n, f] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) stage.removeEventListener(n, f); };
			stage.addEventListener("pointermove", move);
			stage.addEventListener("pointerup", end);
			stage.addEventListener("pointercancel", end);
		});
		frame.addEventListener("keydown", (e) => {
			const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
			if (!d || e.ctrlKey || e.metaKey || e.altKey) return;
			e.preventDefault();
			const step = Math.max(1, Math.round(Math.max(W, H) / 100)), [dx, dy] = d.map((v) => v * step);
			r = e.shiftKey ? stretch(r, dx ? 1 : 0, dy ? 1 : 0, dx, dy, k, W, H) : fix({ ...r, x: r.x + dx, y: r.y + dy }, W, H);
			draw();
		});
		$("#crop-ratio").addEventListener("change", (e) => {
			const v = e.target.value;
			k = !v ? 0 : v === "same" ? W / H : EXACT[v] || Number(v);
			if (k) r = fitRatio(r, k, W, H);
			draw();
		});
		const typed = (e) => {
			const v = Number(e.target.value), wide = e.target === wIn;
			if (v >= 1) {
				let w = wide ? Math.min(v, W) : k ? v * k : r.w, h = wide ? (k ? w / k : r.h) : Math.min(v, H);
				if (k) { w = Math.min(w, W, H * k); h = w / k; }
				r = fix({ x: r.x, y: r.y, w, h }, W, H);
			}
			draw();
		};
		for (const el of [wIn, hIn]) {
			el.addEventListener("input", typed);
			el.addEventListener("blur", () => { el.value = el === wIn ? r.w : r.h; }); // завелике чи порожнє — те, що вийшло
		}

		box.addEventListener("click", async (e) => {
			const act = e.target.closest("[data-crop]")?.dataset.crop;
			if (!act) return;
			if (act === "back") return openMediaDetail(m.id);
			if (act === "all") { k = 0; $("#crop-ratio").value = ""; r = { x: 0, y: 0, w: W, h: H }; return draw(); }
			const cut = { ...r };
			box.querySelectorAll("button, input, select").forEach((x) => (x.disabled = x.dataset.act !== "close"));
			box.querySelector(".crop-box").inert = true;
			try {
				if (act === "cut" && whole()) return await restore(m, box);
				toast("Обрізаю й записую…", false, WORK_MS);
				const file = await cutFiles(m, img, cut);
				if (act === "copy") {
					const name = mediaName(m), dot = name.lastIndexOf(".") > 0 ? name.lastIndexOf(".") : name.length;
					const copy = { id: uid(), filename: `${name.slice(0, dot)} (обрізане)${file.src.slice(file.src.lastIndexOf("."))}`, alt: m.alt || "", created: nowISO(), ...file };
					if (m.caption) copy.caption = m.caption;
					D.media.unshift(copy);
					Store.touch("base");
					show(copy, box);
					return toast(`Копію ${file.width} × ${file.height} додано в медіатеку. Натисніть «Зберегти»`);
				}
				if (!D.media.includes(m)) { // доки записувалося, фото видалили
					Store.drop(ownFiles(file).filter(Boolean));
					return toast("Фото не обрізано: його тим часом видалили з медіатеки");
				}
				const { crop, ...orig } = m.before || Object.fromEntries(FILE.filter((f) => m[f] !== undefined).map((f) => [f, m[f]]));
				await swap(m, file, { ...orig, crop: [cut.x, cut.y, cut.w, cut.h] });
				show(m, box);
				toast(`Обрізано: ${file.width} × ${file.height}. Натисніть «Зберегти», потім опублікуйте сайт`, false, 5000);
			} catch (err) {
				toast(`Фото не обрізано: ${err.message}`, true, 8000);
				if (!box.isConnected) return;
				box.querySelectorAll("button, input, select").forEach((x) => (x.disabled = false));
				box.querySelector(".crop-box").inert = false;
				draw();
			}
		});
	}

	return { open, restore: (id, win) => { const m = D.media.find((x) => x.id === id); return m ? restore(m, win) : null; } };
}
