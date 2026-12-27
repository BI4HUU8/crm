/*
 * theme.js — екран адмінки «Тема сайту»: палітри, кольори, шапка й підвал, шрифти, дії його кнопок і перегляд: справжні шапка,
 * головна й підвал сайту в рамках (розмітку дає generator.js, рамку малює renderFrame з index.html).
 * Підвантажується з index.html (loadTheme) при першому вході в «Тему сайту»; стилі теми для сайту збирає generator.js.
 * Спільні змінні й функції адмінки приходять через ctx: потрібна ще одна — допиши її і тут, і в loadTheme.
 */
import { FONT_STACKS, SITE_CSS, THEME_TOKENS, esc, has } from "./generator.js";

export default function initTheme(ctx) {
	const {
		D, S, Store, ic, bind, pick, sw, toast, rerender, dropdown, closeDropdown, downloadFile, pickFiles, navFontFamily, openBlocksPreview,
		C, bs, renderFrame, frameFont, openPreview, themeCSS, themeDecls, siteHeader, siteFooter, homeBody, shopProducts, resetTheme,
	} = ctx;

	const COLORS = [
		["bg", "Фон сторінки"],
		["surface", "Фон карток і меню"],
		["sunken", "Фон панелей (Features, іконки)"],
		["text", "Основний текст"],
		["textSecondary", "Другорядний текст (ліди, посилання меню)"],
		["muted", "Приглушений текст"],
		["brand", "Колір кнопок (бренд)"],
		["onBrand", "Текст на кнопках"],
		["accent", "Акцент (лапки у відгуку)"],
		["night", "Темні панелі (Stats, виділений тариф, CTA)"],
		["onNight", "Текст на темних панелях"],
	];
	/* Варіанти полів — для екрана й для перевірки файлу теми (THEME_FIELDS): [значення, назва, опис] */
	const HEADERS = [["glass", "Скляна плаваюча капсула (стандарт)", "Напівпрозора, прилипає зверху з відступом"], ["solid", "Суцільна смуга на всю ширину", "Біла смуга від краю до краю, з тінню"], ["minimal", "Мінімальний, напівпрозорий з розмиттям", "Смуга на всю ширину, фон 50% прозорості з розмиттям, прилипає зверху"], ["dark", "Темна капсула", "Капсула кольору темних панелей"]];
	const FOOTERS = [["columns", "Колонки з великим логотипом (стандарт)", "Логотип, колонки меню і великий напис внизу"], ["simple", "Простий, в один рядок по центру", "Усе по центру, без заголовків колонок і великого напису"], ["panel", "Темна панель", "Заокруглена темна панель з відступом від країв"]];
	const BAR_STYLES = [["sunken", "Світла смуга"], ["plain", "Прозора"], ["night", "Темна"], ["brand", "Колір кнопок"]];
	const RADII = [["", "За замовчуванням"], ["none", "Прямі кути"], ["sm", "Малі заокруглення"], ["lg", "Великі заокруглення"]];
	const PHOTOS = [["", "Квадратні"], ["portrait", "Вертикальні, 4:5"], ["auto", "Як саме фото"]];
	const SPACES = [["", "За замовчуванням"], ["compact", "Компактно"], ["spacious", "Просторо"]];
	const WEIGHTS = [["", "За замовчуванням"], ["300", "300 — тонкий"], ["400", "400 — звичайний"], ["500", "500 — середній"], ["600", "600 — напівжирний"], ["700", "700 — жирний"]];
	const RANGES = { fontSizeBase: [17, 14, 20, 1], fontSizeNav: [14.5, 12, 18, 0.5], wideWidth: [1200, 960, 1600, 20] }; // типово, від, до, крок
	/** Піксель, на якому браузер показує, що за колір вийшов. */
	const px = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
	/** Непрозорий колір у будь-якому записі CSS → #rrggbb; "" — не колір або прозорий. */
	function toHex(color) {
		const seen = ["#000", "#fff"].map((start) => { // незрозумілий запис fillStyle пропускає — тоді лишається те, з чого почали
			px.clearRect(0, 0, 1, 1);
			px.fillStyle = start;
			px.fillStyle = color;
			px.fillRect(0, 0, 1, 1);
			const [r, g, b, a] = px.getImageData(0, 0, 1, 1).data;
			return a === 255 ? "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("") : "";
		});
		return seen[0] === seen[1] ? seen[0] : "";
	}
	/** Кольори, якими малює сайт: токени компонентів, поверх них decls (themeDecls). { bgLight: "#ffffff", bgDark: "#0c0b0a", … }.
	 * Рахує браузер: у токені може бути будь-який запис кольору й посилання на інший токен. */
	function siteColors(decls = {}) {
		const out = {}, el = document.body.appendChild(document.createElement("i"));
		for (const [k, v] of Object.entries({ ...bs.tokens(), ...decls })) el.style.setProperty(k, v);
		for (const mode of ["Light", "Dark"]) {
			el.style.colorScheme = mode.toLowerCase();
			for (const [k] of COLORS) {
				el.style.color = `var(${THEME_TOKENS[k]})`;
				px.clearRect(0, 0, 1, 1);
				px.fillStyle = getComputedStyle(el).color;
				px.fillRect(0, 0, 1, 1);
				out[k + mode] = "#" + [...px.getImageData(0, 0, 1, 1).data].slice(0, 3).map((x) => x.toString(16).padStart(2, "0")).join("");
			}
		}
		el.remove();
		return out;
	}
	let shown = {}; // нинішні кольори сайту: поля без свого кольору показують їх
	/** Готові палітри: [id, назва, відтінок і насиченість сірих, відтінок і насиченість кнопок (0 — чорно-білі), відтінок акценту]. */
	const PRESETS = [
		["default", "Стандартна"],
		["ocean", "Океан", 240, 0.012, 250, 0.15, 65],
		["forest", "Ліс", 150, 0.012, 155, 0.11, 85],
		["plum", "Слива", 320, 0.012, 320, 0.14, 70],
		["terracotta", "Теракота", 50, 0.012, 38, 0.14, 90],
		["graphite", "Графіт", 260, 0.004, 260, 0, 250],
		["sand", "Пісок", 80, 0.018, 60, 0.09, 30],
		["mint", "М'ята", 175, 0.01, 180, 0.1, 25],
		["berry", "Ягода", 10, 0.01, 5, 0.17, 75],
	];
	/** oklch → #rrggbb (тема зберігає hex); колір, якого екран не покаже, — найближчий менш насичений. */
	function oklchHex(l, c, h) {
		const a = c * Math.cos(h * Math.PI / 180), b = c * Math.sin(h * Math.PI / 180);
		const [L, M, N] = [l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.291485548 * b].map((x) => x ** 3);
		const rgb = [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * N, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * N, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * N];
		if (c > 0.001 && rgb.some((x) => x < -0.0005 || x > 1.0005)) return oklchHex(l, c - 0.002, h);
		return "#" + rgb.map((x) => Math.min(1, Math.max(0, x))).map((x) => Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)).toString(16).padStart(2, "0")).join("");
	}
	/** Кольори палітри: { bgLight: "#…", bgDark: "#…", … }; «Стандартна» — усі порожні, тобто токени компонентів. */
	function presetColors([id, , hue, tint, bh, bc, ah]) {
		if (id === "default") return Object.fromEntries(COLORS.flatMap(([k]) => [[k + "Light", ""], [k + "Dark", ""]]));
		const grey = (l, k = 1) => oklchHex(l, tint * k, hue);
		const pairs = {
			bg: [grey(0.97), grey(0.15)], surface: ["#ffffff", grey(0.19)], sunken: [grey(0.95), grey(0.215)],
			text: [grey(0.17), grey(0.985, 0.3)], textSecondary: [grey(0.37, 1.4), grey(0.84)], muted: [grey(0.51, 1.4), grey(0.7, 1.4)],
			brand: bc ? [oklchHex(0.48, bc, bh), oklchHex(0.8, bc * 0.7, bh)] : [grey(0.2, 1.4), grey(0.97)], onBrand: ["#ffffff", grey(0.19)],
			accent: [oklchHex(0.56, 0.16, ah), oklchHex(0.8, 0.14, ah)], night: [grey(0.21, 2), grey(0.24, 2)], onNight: ["#ffffff", "#ffffff"],
		};
		return Object.fromEntries(Object.entries(pairs).flatMap(([k, [l, d]]) => [[k + "Light", l], [k + "Dark", d]]));
	}
	const PALETTES = PRESETS.map((p) => ({ id: p[0], name: p[1], colors: presetColors(p) }));
	/** Палітра, чиї кольори зараз у темі; undefined — кольори підібрано вручну. */
	const currentPalette = () => PALETTES.find((p) => Object.entries(p.colors).every(([k, v]) => (D.theme[k] || "") === v));
	/** Кольори змінилися (el — поле, де їх міняють): показати їх на екрані й у рамках. Без перемальовування — воно закрило б вибір кольору й прокрутило перегляд на початок. */
	function syncColors(el) {
		Store.touch("base");
		shown = siteColors(themeDecls());
		for (const [k] of COLORS) {
			const btn = document.querySelector(`[data-act="color-reset"][data-key="${k}"]`), changed = !!(D.theme[k + "Light"] || D.theme[k + "Dark"]);
			btn.disabled = !changed;
			btn.closest("tr").querySelector(".badge").hidden = !changed;
			for (const mode of ["Light", "Dark"]) for (const x of document.querySelectorAll(`[data-act-input][data-key="${k + mode}"]`)) if (x !== el) x.value = themeVal(k, mode);
		}
		const cur = currentPalette()?.id;
		document.querySelectorAll(".preset").forEach((b) => b.classList.toggle("active", b.dataset.id === cur));
		for (const mode of ["Light", "Dark"]) document.querySelector(`#pv-${mode} .contrast`).innerHTML = contrastRows(mode);
		draw();
	}
	const themeVal = (key, mode) => D.theme[key + mode] || shown[key + mode];
	function lum(hex) {
		const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
		if (!m) return 0;
		const [r, g, b] = [0, 2, 4].map((i) => {
			const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
			return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	}
	const contrast = (a, b) => {
		const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
		return (x + 0.05) / (y + 0.05);
	};
	function contrastRows(mode) {
		const c = (k) => themeVal(k, mode);
		const rows = [["Текст на фоні", c("text"), c("bg")], ["Другорядний текст", c("textSecondary"), c("bg")], ["Текст на кнопці", c("onBrand"), c("brand")], ["Текст на темній панелі", c("onNight"), c("night")]];
		return rows.map(([l, f, b]) => { const r = contrast(f, b); return `<div><span>${l}</span><span class="${r >= 4.5 ? "ok" : ""}" style="${r < 4.5 ? "color:var(--danger)" : ""}">${r.toFixed(1)}:1 ${r >= 4.5 ? "✓" : "!"}</span></div>`; }).join("");
	}
	function previewSite(mode) {
		return `<div class="pv ${mobile() ? "pv-mobile" : ""}" id="pv-${mode}">
			<div class="pv-head">${mode === "Light" ? "Світла тема" : "Темна тема"} · ${mobile() ? "телефон" : "комп'ютер"}</div>
			${frameBox("site", { scheme: mode.toLowerCase(), height: mobile() ? 380 : 250 })}
			<div class="contrast">${contrastRows(mode)}</div>
		</div>`;
	}

	/* ---------- справжній сайт у рамках ----------
	 * Кожна рамка — справжня розмітка сайту з його стилями й нинішньою темою. Скриптів у ній немає, натиснути в ній нічого не можна;
	 * головну можна прокрутити. Кольори й шрифти міняються одразу, без перемальовування рамки. */
	const mobile = () => S.themeDevice === "mobile";
	const screenWidth = () => (mobile() ? 390 : 1200), screenName = () => (mobile() ? "телефон (390 px)" : "комп'ютер");
	/** Місце під рамку: part — "header", "footer" чи "site" (уся головна), id — варіант шапки чи підвалу, height — висота на екрані (без неї — за вмістом). */
	const frameBox = (part, { id = "", scheme = "light", height = "" } = {}) => `<div class="site-view" data-part="${part}" data-id="${id}" data-scheme="${scheme}" data-height="${height}"><iframe sandbox="allow-same-origin" tabindex="-1" title="${{ header: "Шапка сайту", footer: "Підвал сайту", site: "Головна сторінка сайту" }[part]}" ${part === "site" ? "" : 'aria-hidden="true" inert scrolling="no"'}></iframe></div>`;
	let home = ""; // блоки головної: від теми не залежать, тож складаються раз на відкриття екрана
	function partHTML(part, id = "") {
		const ctx = { prefix: "", scripts: new Set(), hasCart: shopProducts().length > 0, [part + "Style"]: id };
		if (part === "footer") return siteFooter(ctx);
		const main = `<main id="main" class="page-blocks">${home}</main>`;
		return part === "header" ? siteHeader(ctx) + main : siteHeader(ctx) + main + siteFooter(ctx);
	}
	const drawFrame = (f, html, scheme, css = "") => renderFrame(f, html, Object.keys(C.styles), { scheme, bare: true, css: SITE_CSS + css });
	function paint(box) {
		const f = box.firstElementChild, { part, id, scheme } = box.dataset, html = partHTML(part, id);
		if (f._html === html) { f._themeSheet.replaceSync(themeCSS()); frameFont(f.contentDocument); }
		else {
			drawFrame(f, html, scheme, "html { scrollbar-width: none; }"); // смуга прокрутки забрала б ширину екрана
			f._html = html;
			f.contentDocument.body.inert = true; // Tab не заходить у посилання перегляду
		}
		fit(box);
	}
	/** Рамка завширшки зі справжній екран — у місце, яке для неї є. */
	function fit(box) {
		const f = box.firstElementChild, k = box.clientWidth / screenWidth(), { part, height } = box.dataset;
		if (!k || !f._html) return;
		Object.assign(f.style, { width: screenWidth() + "px", transform: `scale(${k})` });
		const doc = f.contentDocument, tall = (sel) => doc.querySelector(sel).getBoundingClientRect();
		const h = height ? height / k : part === "header" ? tall(".site-header").bottom + 36 : Math.min(tall(".site-footer").height, mobile() ? 760 : 900);
		f.style.height = h + "px";
		box.style.height = Math.round(h * k) + "px";
	}
	let timer = 0;
	const boxes = () => document.querySelectorAll(".site-view");
	const watch = new ResizeObserver(() => requestAnimationFrame(() => boxes().forEach(fit))); // не одразу: fit міняє висоту того самого місця
	const draw = () => { clearTimeout(timer); boxes().forEach(paint); };
	// будь-яке поле екрана міняє вигляд сайту; рамки оновлюються, щойно людина на мить спиниться
	for (const ev of ["input", "change"]) document.addEventListener(ev, (e) => {
		const { actInput, late } = e.target.dataset; // кольори малює syncColors; data-late — лише коли поле дописали
		if (!document.getElementById("theme-preview") || actInput || (ev === "input" && late !== undefined)) return;
		clearTimeout(timer);
		timer = setTimeout(draw, 80);
	});
	/** Екран щойно намальовано. */
	function mounted() {
		navSample();
		resetTheme();
		home = homeBody({ prefix: "", scripts: new Set(), hasCart: shopProducts().length > 0 });
		draw();
		watch.disconnect();
		boxes().forEach((b) => watch.observe(b));
	}
	const fontOptions = (first, cur) => `<option value="">${first}</option>` + Object.entries(FONT_STACKS).map(([k, [l]]) => `<option value="${k}" ${cur === k ? "selected" : ""}>${l}</option>`).join("");
	/** Оновити зразок «Шрифт меню» в редакторі теми. */
	function navSample() {
		const el = document.getElementById("nav-sample");
		if (!el) return;
		const t = D.theme || {};
		Object.assign(el.style, { fontFamily: navFontFamily(t) || "inherit", fontWeight: t.fontWeightNav || "", fontSize: (t.fontSizeNav || 14.5) + "px", textTransform: t.navUppercase ? "uppercase" : "", letterSpacing: t.navUppercase ? "0.06em" : "" });
	}
	const weightOpts = (cur) => WEIGHTS.map(([v, l]) => `<option value="${v}" ${String(cur || "") === v ? "selected" : ""}>${l}</option>`).join("");
	function fontBlock(title, sample, key, defFamily = "inherit") {
		const ck = `font${key}Custom`;
		const wk = `fontWeight${key}`;
		const family = () => (D.theme[ck] || "").trim() || FONT_STACKS[D.theme[`font${key}`]]?.[1] || defFamily;
		const after = (v, el) => (el.closest(".panel").querySelector(".font-sample").style.fontFamily = family());
		return `<div class="panel" style="padding:14px;margin-bottom:12px"><div class="font-sample" style="font-family:${esc(family())}">${sample}</div><div class="two-col">
			<div class="field" style="margin:0"><label>${title}</label><select class="select select-sm" ${bind(D.theme, `font${key}`, { after })}>${fontOptions("За замовчуванням", D.theme[`font${key}`])}</select></div>
			<div class="field" style="margin:0"><label>Насиченість</label><select class="select select-sm" ${bind(D.theme, wk)}>${weightOpts(D.theme[wk])}</select></div></div>
			<input class="input input-sm mono-input" style="margin-top:10px" placeholder="Власний font-family, напр. 'Manrope', sans-serif" value="${esc(D.theme[ck])}" ${bind(D.theme, ck, { after })}><div class="hint">Перекриває вибір вище.</div></div>`;
	}

	/** Вміст міні-надменю; порожні поля на сайті не показуються. */
	function topbarFields(t) {
		const inp = (key, label, ph) => `<div class="field"><label>${label}</label><input class="input input-sm" value="${esc(t[key])}" placeholder="${esc(ph)}" ${bind(t, key)}></div>`;
		return `<div class="two-col" style="margin-top:14px">
			${inp("topbarText", "Текст", "Пн–Сб 9:00–18:00")}${inp("topbarPhone", "Телефон", "+380 50 123 45 67")}
			${inp("topbarEmail", "Пошта", "shop@example.com")}${inp("topbarAddress", "Адреса", "Київ, вул. Хрещатик, 1")}</div>
			<div class="field"><label>Посилання</label><textarea class="textarea" rows="3" placeholder="Доставка | /dostavka" ${bind(t, "topbarLinks")}>${esc(t.topbarLinks)}</textarea><div class="hint">По одному на рядок: назва | адреса.</div></div>
			<div class="field"><label>Вигляд</label><select class="select select-sm" style="max-width:220px" ${bind(t, "topbarStyle")}>${BAR_STYLES.map(([v, l]) => `<option value="${v}" ${(t.topbarStyle || "sunken") === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
			<div class="check-row">${sw(t.topbarSocial !== false, bind(t, "topbarSocial"))} <span>Іконки соцмереж (Налаштування → Соціальні посилання)</span></div>`;
	}

	function viewTheme() {
		const t = D.theme, palette = currentPalette()?.id, standard = siteColors();
		shown = siteColors(themeDecls());
		const choices = (group, list) => list.map(([id, ti, d]) => {
			const on = id === (t[group + "Style"] || list[0][0]);
			return `<div class="choice ${on ? "active" : ""}" data-act="choice" data-group="${group}" data-id="${id}"><button type="button" class="row-btn" aria-pressed="${on}"><b>${ti} <span class="badge badge-info" ${on ? "" : "hidden"}>обрано</span></b><small>${d}</small></button>${frameBox(group, { id })}</div>`;
		}).join("");
		const range = (key, label, [def, min, max, step] = RANGES[key]) => `<div class="range-row"><span>${label}: ${t[key] ? esc(t[key]) + "px" : `за замовчуванням (${def}px)`}</span><input type="range" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${esc(t[key] || def)}" ${bind(t, key, { after: (v, el) => ((el.previousElementSibling.textContent = `${label}: ${v}px`), navSample()) })}><button class="btn btn-ghost btn-sm" data-act="run" ${pick(() => (t[key] = 0))}>Скинути</button></div>`;
		const opts = (key, list) => list.map(([v, l]) => `<option value="${v}" ${(t[key] || "") === v ? "selected" : ""}>${l}</option>`).join("");
		return `<div class="page" style="max-width:1400px">
			<div class="page-head"><div><h1>Тема сайту</h1><p>Кольори, шрифти, форма, шапка й підвал. Значення накладаються на токени компонентів і потрапляють в експорт <span class="tag">theme.css</span>.</p></div>
				<div class="btn-row"><button class="btn" data-act="theme-more">Ще ${ic("chevD", "i-sm")}</button><a class="btn" href="#/components/tokens">${ic("component", "i-sm")} Токени компонентів</a><button class="btn btn-primary" data-act="save">Зберегти</button></div></div>
			<div class="panel" style="display:flex;gap:14px;align-items:flex-start">${sw(t.enabled !== false, bind(t, "enabled"))}<div><b style="font-weight:500">Застосовувати ці налаштування</b><div class="hint" style="margin:2px 0 0">Вимкніть, щоб тимчасово повернути стандартний вигляд, не стираючи значень. Шапка й підвал діють завжди.</div></div></div>

			<div class="theme-layout">
				<div>
					<h2 class="section-title" style="margin-top:6px">Готові палітри</h2>
					<div class="presets">${PALETTES.map(({ id, name, colors }) => {
						const c = (k) => colors[k + "Light"] || standard[k + "Light"];
						return `<button class="preset ${palette === id ? "active" : ""}" data-act="preset" data-id="${id}">
						<div class="sw" style="background:${c("bg")}">${["brand", "accent", "night"].map((k) => `<i style="background:${c(k)}"></i>`).join("")}</div>${name}</button>`;
					}).join("")}</div>

					<h2 class="section-title">Кольори</h2>
					<div class="card"><table class="table color-table"><thead><tr><th>Елемент</th><th>Світла</th><th>Темна</th><th style="width:60px">Скинути</th></tr></thead><tbody>
						${COLORS.map(([k, label]) => {
							const changed = t[k + "Light"] || t[k + "Dark"];
							return `<tr><td>${esc(label)} <span class="badge badge-info" style="height:18px;font-size:11px" ${changed ? "" : "hidden"}>змінено</span></td>
							${["Light", "Dark"].map((mode) => `<td><div class="color-cell"><input type="color" class="chip" value="${esc(themeVal(k, mode))}" data-act-input="color" data-key="${k}${mode}" style="padding:0" aria-label="${esc(label)}, ${mode === "Light" ? "світла" : "темна"} тема"><input class="input input-sm" value="${esc(themeVal(k, mode))}" data-act-input="hex" data-key="${k}${mode}" data-hex="${k}${mode}" aria-label="${esc(label)}, ${mode === "Light" ? "світла" : "темна"} тема, код кольору"></div></td>`).join("")}
							<td><button class="btn btn-ghost btn-sm btn-icon" data-act="color-reset" data-key="${k}" title="Повернути стандартний колір" ${changed ? "" : "disabled"}>${ic("undo", "i-sm")}</button></td></tr>`;
						}).join("")}
					</tbody></table></div>

					<h2 class="section-title">Шапка і підвал</h2>
					<p class="hint" style="margin:-6px 0 12px">Це справжні шапка й підвал вашого сайту: з його назвою, логотипом, меню, поточними кольорами та шрифтами. Клацніть варіант, щоб обрати.</p>
					<div class="btn-row" style="margin-bottom:14px;gap:2px"><button class="btn btn-sm ${S.themeDevice === "desktop" ? "" : "btn-ghost"}" data-act="device" data-v="desktop">${ic("monitor", "i-sm")} Комп'ютер</button><button class="btn btn-sm ${S.themeDevice === "mobile" ? "" : "btn-ghost"}" data-act="device" data-v="mobile">${ic("phone", "i-sm")} Телефон</button></div>
					<div class="panel"><h3>Міні-надменю</h3><div class="check-row">${sw(t.topbarEnabled, bind(t, "topbarEnabled", { after: () => rerender() }))} <span>Показувати міні-надменю над шапкою</span></div>
						<div class="hint">Тонка смуга з графіком роботи, телефоном, поштою, адресою, посиланнями й соцмережами. Прокручується разом зі сторінкою; на телефоні лишаються текст, телефон та іконки.</div>${t.topbarEnabled ? topbarFields(t) : ""}</div>
					<h3 style="font-size:14px;margin:0 0 10px">Шапка</h3>
					<div class="choice-grid ${mobile() ? "" : "wide"}">${choices("header", HEADERS)}</div>
					<h3 style="font-size:14px;margin:18px 0 10px">Підвал</h3>
					<div class="choice-grid ${mobile() ? "" : "wide"}">${choices("footer", FOOTERS)}</div>

					<h2 class="section-title">Шрифти</h2>
					<p class="hint" style="margin:-6px 0 12px">Системні шрифти не завантажуються з інтернету, тож сторінки відкриваються швидше. Вебшрифт підключайте посиланням на Google Fonts або Bunny Fonts з кирилицею.</p>
					${fontBlock("Основний текст", '<span style="font-size:15px">Зразок тексту</span>', "Body")}
					${fontBlock("Великі заголовки", "<span>Зразок заголовка</span>", "Display", "Georgia, serif")}
					${fontBlock("Малі заголовки", '<span style="font-size:17px;font-weight:500">Зразок заголовка</span>', "Heading")}
					<div class="field"><label>Посилання на вебшрифти</label><input class="input input-sm mono-input" placeholder="https://fonts.googleapis.com/css2?family=…&subset=cyrillic" value="${esc(t.fontStylesheetUrl)}" data-late ${bind(t, "fontStylesheetUrl")}><div class="hint">Наприклад, з Google Fonts або Bunny Fonts. Назву шрифту впишіть у «Власний font-family».</div></div>
					${range("fontSizeBase", "Розмір основного тексту")}

					<h2 class="section-title">Шрифт меню</h2>
					<p class="hint" style="margin:-6px 0 12px">Пункти меню в шапці та в мобільному меню. Порожні поля — як основний текст.</p>
					<div class="panel"><div id="nav-sample" style="display:flex;flex-wrap:wrap;gap:4px 18px;margin-bottom:12px;font-size:14.5px"><span>Головна</span><span>Каталог</span><span>Доставка</span><span>Контакти</span></div>
						<div class="two-col"><div class="field"><label>Шрифт</label><select class="select select-sm" ${bind(t, "fontNav", { after: navSample })}>${fontOptions("Як основний текст", t.fontNav)}</select></div><div class="field"><label>Насиченість</label><select class="select select-sm" ${bind(t, "fontWeightNav", { after: navSample })}>${weightOpts(t.fontWeightNav)}</select></div></div>
						<input class="input input-sm mono-input" style="margin-bottom:4px" placeholder="Власний font-family, напр. 'Manrope', sans-serif" value="${esc(t.fontNavCustom)}" ${bind(t, "fontNavCustom", { after: navSample })}><div class="hint" style="margin-bottom:12px">Перекриває вибір вище. Вебшрифт підключіть у «Посилання на вебшрифти».</div>
						<div style="margin-bottom:12px">${range("fontSizeNav", "Розмір")}</div>
						<div class="check-row">${sw(t.navUppercase, bind(t, "navUppercase", { after: navSample }))} <div><b style="font-weight:500">Великі літери</b><div class="hint" style="margin:0">ПУНКТИ МЕНЮ ВЕЛИКИМИ ЛІТЕРАМИ з невеликою розрядкою.</div></div></div></div>

					<h2 class="section-title">Форма і відступи</h2>
					<div class="panel"><div class="two-col">
						<div class="field"><label>Заокруглення кутів</label><select class="select select-sm" ${bind(t, "radius")}>${opts("radius", RADII)}</select></div>
						<div class="field"><label>Відстань між блоками</label><select class="select select-sm" ${bind(t, "sectionSpace")}>${opts("sectionSpace", SPACES)}</select></div></div>
						<div class="field"><label>Фото товарів</label><select class="select select-sm" ${bind(t, "photoRatio")}>${opts("photoRatio", PHOTOS)}</select><div class="hint">У каталозі й на сторінці товару. Вертикальні — для одягу: річ видно в повний зріст. «Як саме фото» — картка підлаштовується під пропорції, нічого не обрізається.</div></div>
						<div style="margin-bottom:14px">${range("wideWidth", "Ширина контенту")}</div>
						<div class="check-row">${sw(t.glows !== false, bind(t, "glows"))} <div><b style="font-weight:500">Світіння на панелях</b><div class="hint" style="margin:0">Теплі радіальні відблиски на панелях Features і Stats.</div></div></div></div>

					<h2 class="section-title">Додатковий CSS</h2>
					<div class="field"><label>Правила, що додаються після всіх стилів сайту</label><textarea class="textarea code-area" placeholder=".heading { letter-spacing: 0; }" ${bind(t, "customCss", { after: (v, el) => (el.nextElementSibling.textContent = `Наприклад: .heading { letter-spacing: 0; } · ${v.length} символів`) })}>${esc(t.customCss)}</textarea><div class="hint">Наприклад: .heading { letter-spacing: 0; } · ${(t.customCss || "").length} символів</div></div>
				</div>
				<div class="sticky"><h2 class="section-title" style="margin-top:6px">Попередній перегляд</h2><p class="hint" style="margin:-6px 0 10px">Головна вашого сайту з цією темою. Її можна прокрутити.</p><div id="theme-preview">${previewSite("Light")}${previewSite("Dark")}</div>
					<div class="btn-row"><button class="btn" style="flex:1;justify-content:center" data-act="theme-zoom">${ic("expand", "i-sm")} На весь екран</button><button class="btn" style="flex:1;justify-content:center" data-act="theme-blocks">${ic("eye", "i-sm")} На зразках блоків</button></div></div>
			</div>
		</div>`;
	}

	/* ---------- файл теми ----------
	 * Файл буває з іншого сайту, з іншої версії адмінки або зовсім не темою. Що тема може мати, каже THEME_FIELDS (нове поле теми допиши й сюди):
	 * поле → перевірка, яка дає значення для теми або undefined, коли воно не підходить. */
	const listed = (list) => (v) => (list.some(([x]) => x === String(v ?? "")) ? String(v ?? "") : undefined);
	const string = (v) => (typeof v === "string" ? v : v == null ? "" : undefined), flag = (v) => (typeof v === "boolean" ? v : undefined);
	const color = (v) => (v === "" || v == null ? "" : (typeof v === "string" && toHex(v)) || undefined);
	const size = ([, min, max]) => (v) => (!v ? 0 : ["number", "string"].includes(typeof v) && +v >= min && +v <= max ? +v : undefined);
	const link = (v) => (!has(v) ? "" : typeof v === "string" && /^https?:\/\//i.test(v.trim()) && URL.canParse(v.trim()) ? v.trim() : undefined);
	/** Вміст міні-надменю — контакти сайту, а не вигляд: з чужим файлом сам не переходить. */
	const BAR_TEXTS = { topbarText: "Текст", topbarPhone: "Телефон", topbarEmail: "Пошта", topbarAddress: "Адреса", topbarLinks: "Посилання" };
	const THEME_FIELDS = {
		...Object.fromEntries(COLORS.flatMap(([k]) => [[k + "Light", color], [k + "Dark", color]])),
		...Object.fromEntries(["Body", "Display", "Heading", "Nav"].flatMap((k) => [[`font${k}`, listed([[""], ...Object.entries(FONT_STACKS)])], [`font${k}Custom`, string], [`fontWeight${k}`, listed(WEIGHTS)]])),
		...Object.fromEntries(Object.entries(RANGES).map(([k, r]) => [k, size(r)])),
		...Object.fromEntries(["enabled", "glows", "navUppercase", "topbarEnabled", "topbarSocial"].map((k) => [k, flag])),
		...Object.fromEntries(Object.keys(BAR_TEXTS).map((k) => [k, string])),
		headerStyle: listed(HEADERS), footerStyle: listed(FOOTERS), topbarStyle: listed(BAR_STYLES), radius: listed(RADII), sectionSpace: listed(SPACES), photoRatio: listed(PHOTOS),
		fontStylesheetUrl: link, customCss: string,
	};
	/** Файл → { theme: що взяти, bad: поля, значення яких не підходять }; null — це не тема: полів теми в ньому немає або їх менше, ніж чужих. */
	function readTheme(file) {
		if (!file || typeof file !== "object" || Array.isArray(file)) return null;
		const keys = Object.keys(file), known = keys.filter((k) => Object.hasOwn(THEME_FIELDS, k)), theme = {}, bad = [];
		if (!known.length || known.length * 2 < keys.length) return null;
		for (const k of known) {
			const v = THEME_FIELDS[k](file[k]);
			if (v === undefined) bad.push(k); else theme[k] = v;
		}
		return Object.keys(theme).length ? { theme, bad } : null;
	}
	async function importTheme() {
		const [f] = await pickFiles(".json,application/json");
		if (!f) return;
		let file;
		try { file = JSON.parse(await f.text()); } catch { return toast("Це не JSON теми", true); }
		const got = readTheme(file);
		if (!got) return toast(`${f.name} — не файл теми. Тему зберігає «Ще» → «Експортувати тему» на цьому ж екрані`, true, 6000);
		const { theme, bad } = got, texts = Object.keys(BAR_TEXTS), other = texts.filter((k) => has(theme[k]) && theme[k] !== (D.theme[k] || ""));
		const take = other.length > 0 && confirm(`У файлі є вміст міні-надменю, можливо, з іншого сайту:\n\n${other.map((k) => `• ${BAR_TEXTS[k]}: ${theme[k].replace(/\s*\n\s*/g, "; ").slice(0, 120)}`).join("\n")}\n\nПоставити його й на цей сайт? «Скасувати» — лишити свій, а решту теми взяти.`);
		if (!take) for (const k of texts) delete theme[k];
		Object.assign(D.theme, theme);
		Store.touch("base");
		rerender();
		toast(`Тему імпортовано${other.length && !take ? ", вміст міні-надменю лишився свій" : ""}${bad.length ? `. Не взято, бо значення не підходять (${bad.length}): ${bad.slice(0, 5).join(", ")}${bad.length > 5 ? "…" : ""}` : ""}`, bad.length > 0, bad.length ? 9000 : undefined);
	}

	/** Кнопки екрана: data-act; список цих дій — у switch в index.html. */
	function act(name, el) {
		switch (name) {
			case "theme-more":
				dropdown(el, [{ label: "Експортувати тему (JSON)", icon: "download", act: "theme-export" }, { label: "Імпортувати тему", icon: "upload", act: "theme-import" }, "-", { label: "Скинути кольори до стандартних", icon: "undo", danger: true, act: "theme-reset" }]);
				break;
			case "preset": {
				const p = PALETTES.find((x) => x.id === el.dataset.id);
				if (!currentPalette() && !confirm(`Кольори теми підібрано вручну. Замінити їх палітрою «${p.name}»?`)) break;
				Object.assign(D.theme, p.colors);
				syncColors();
				toast(`Палітру «${p.name}» застосовано`);
				break;
			}
			case "choice":
				D.theme[el.dataset.group + "Style"] = el.dataset.id;
				Store.touch("base");
				for (const x of document.querySelectorAll(`.choice[data-group="${el.dataset.group}"]`)) {
					const on = x === el;
					x.classList.toggle("active", on);
					x.querySelector(".row-btn").ariaPressed = on;
					x.querySelector(".badge").hidden = !on;
				}
				draw();
				break;
			case "device":
				S.themeDevice = el.dataset.v;
				rerender();
				break;
			case "color-reset":
				D.theme[el.dataset.key + "Light"] = D.theme[el.dataset.key + "Dark"] = "";
				syncColors();
				break;
			case "theme-export":
				closeDropdown();
				downloadFile("theme.json", JSON.stringify(D.theme, null, 1) + "\n", "application/json");
				break;
			case "theme-import":
				closeDropdown();
				importTheme();
				break;
			case "theme-reset":
				closeDropdown();
				if (!confirm("Скинути всі кольори теми до стандартних?")) break;
				for (const [k] of COLORS) D.theme[k + "Light"] = D.theme[k + "Dark"] = "";
				syncColors();
				toast("Кольори скинуто");
				break;
			case "theme-zoom":
				openPreview(`Головна сторінка з цією темою · ${screenName()}`, (f, scheme) => drawFrame(f, partHTML("site"), scheme), { mobile: mobile() });
				break;
			case "theme-blocks":
				openBlocksPreview(`Тема сайту на зразках блоків · ${screenName()}`, ["hero", "benefits", "cards", "stats", "cta"], { mobile: mobile() });
				break;
		}
	}

	/** Поле кольору: kind — "color" (вибір) або "hex" (код). Поки код пишуть, діє лише повний #rrggbb. */
	function setColor(kind, el) {
		const val = el.value.trim().toLowerCase();
		if (kind === "hex" && !/^#[0-9a-f]{6}$/.test(val)) return;
		D.theme[el.dataset.key] = val;
		syncColors(el);
	}
	/** Код дописали: #f00, f00, rgb(…) і назви стають #rrggbb, порожнє поле — стандартним кольором, а не колір — попереднім значенням. */
	document.addEventListener("change", ({ target: el }) => {
		if (el.dataset?.actInput !== "hex") return;
		const text = el.value.trim().toLowerCase(), key = el.dataset.key, mode = /Light$/.test(key) ? "Light" : "Dark", name = key.slice(0, -mode.length);
		const val = text && text !== "currentcolor" ? toHex(/^([0-9a-f]{3}|[0-9a-f]{6})$/.test(text) ? "#" + text : text) : "";
		if (text && !val) toast(`«${el.value.trim()}» — не код кольору. Приклад: #1a2b3c або #f00`, true);
		else if (val ? val !== themeVal(name, mode) : D.theme[key]) { D.theme[key] = val; syncColors(el); }
		el.value = themeVal(name, mode);
	});

	return { viewTheme, mounted, act, setColor };
}
