/*
 * theme.js — екран адмінки «Тема сайту»: палітри, кольори, шапка й підвал, шрифти, превʼю та дії його кнопок.
 * Підвантажується з index.html (loadTheme) при першому вході в «Тему сайту»; стилі теми для сайту збирає generator.js.
 * Спільні змінні й функції адмінки приходять через ctx: потрібна ще одна — допиши її і тут, і в loadTheme.
 */
import { FONT_STACKS, esc } from "./generator.js";

export default function initTheme(ctx) {
	const {
		D, S, Store, ic, bind, pick, sw, toast, rerender, dropdown, closeDropdown, downloadFile, pickFiles, navFontFamily, openBlocksPreview,
	} = ctx;

	const COLORS = [
		["bg", "Фон сторінки", "#f7f6f4", "#0c0b0a"],
		["surface", "Фон карток і меню", "#ffffff", "#141312"],
		["sunken", "Фон панелей (Features, іконки)", "#f7f6f4", "#181715"],
		["text", "Основний текст", "#080706", "#ffffff"],
		["textSecondary", "Другорядний текст (ліди, посилання меню)", "#3f3d3b", "#ccc6be"],
		["muted", "Приглушений текст", "#6b6864", "#a09b94"],
		["brand", "Колір кнопок (бренд)", "#080706", "#ffffff"],
		["onBrand", "Текст на кнопках", "#fafaf9", "#141312"],
		["accent", "Акцент (лапки у відгуку)", "#b45309", "#fbbf24"],
		["night", "Темні панелі (Stats, виділений тариф, CTA)", "#141312", "#1c1b19"],
		["onNight", "Текст на темних панелях", "#ffffff", "#ffffff"],
	];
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
	/** Після зміни кольору: позначки «змінено», кнопки «Скинути», активна палітра й превʼю — без перемальовування, щоб не закрити вибір кольору. */
	function syncColors() {
		for (const [k] of COLORS) {
			const btn = document.querySelector(`[data-act="color-reset"][data-key="${k}"]`), changed = !!(D.theme[k + "Light"] || D.theme[k + "Dark"]);
			btn.disabled = !changed;
			btn.closest("tr").querySelector(".badge").hidden = !changed;
		}
		const cur = currentPalette()?.id;
		document.querySelectorAll(".preset").forEach((b) => b.classList.toggle("active", b.dataset.id === cur));
		document.getElementById("theme-preview").innerHTML = previewSite("Light") + previewSite("Dark");
	}
	const themeVal = (key, mode) => D.theme[key + mode] || COLORS.find((c) => c[0] === key)[mode === "Light" ? 2 : 3];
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
	function previewSite(mode) {
		const c = (k) => themeVal(k, mode);
		const mobile = S.themeDevice === "mobile";
		const rows = [["Текст на фоні", c("text"), c("bg")], ["Другорядний текст", c("textSecondary"), c("bg")], ["Текст на кнопці", c("onBrand"), c("brand")], ["Текст на темній панелі", c("onNight"), c("night")]];
		return `<div class="pv ${mobile ? "pv-mobile" : ""}" id="pv-${mode}">
			<div class="pv-head">${mode === "Light" ? "Світла тема" : "Темна тема"} · ${mobile ? "телефон" : "комп'ютер"}</div>
			<div class="pv-site" style="background:${c("bg")};color:${c("text")}">
				<div class="hdr" style="background:${c("surface")}"><b>Logo</b><span class="links"><span style="color:${c("textSecondary")}">Каталог</span><span style="color:${c("textSecondary")}">Контакти</span><span class="b" style="background:${c("brand")};color:${c("onBrand")}">Купити</span></span><span class="burger" style="color:${c("text")}">☰</span></div>
				<p style="color:${c("muted")};margin-top:12px">Новинка</p>
				<h5>Заголовок секції. <span style="color:${c("muted")}">Друге речення.</span></h5>
				<p style="color:${c("textSecondary")}">Другорядний текст під заголовком.</p>
				<div class="cards"><div style="background:${c("surface")}"><b style="color:${c("accent")};font-size:20px">“</b><br>Картка</div><div style="background:${c("sunken")}">Панель</div><div style="background:${c("night")};color:${c("onNight")}"><b style="font-size:18px">23%</b><br>темна панель</div></div>
			</div>
			<div class="contrast">${rows.map(([l, f, b]) => { const r = contrast(f, b); return `<div><span>${l}</span><span class="${r >= 4.5 ? "ok" : ""}" style="${r < 4.5 ? "color:var(--danger)" : ""}">${r.toFixed(1)}:1 ${r >= 4.5 ? "✓" : "!"}</span></div>`; }).join("")}</div>
		</div>`;
	}
	const fontOptions = (first, cur) => `<option value="">${first}</option>` + Object.entries(FONT_STACKS).map(([k, [l]]) => `<option value="${k}" ${cur === k ? "selected" : ""}>${l}</option>`).join("");
	/** Оновити зразок «Шрифт меню» в редакторі теми. */
	function navSample() {
		const el = document.getElementById("nav-sample");
		if (!el) return;
		const t = D.theme || {};
		Object.assign(el.style, { fontFamily: navFontFamily(t) || "inherit", fontWeight: t.fontWeightNav || "", fontSize: (t.fontSizeNav || 14.5) + "px", textTransform: t.navUppercase ? "uppercase" : "", letterSpacing: t.navUppercase ? "0.06em" : "" });
	}
	const weightOpts = (cur) => [["", "За замовчуванням"], ["300", "300 — тонкий"], ["400", "400 — звичайний"], ["500", "500 — середній"], ["600", "600 — напівжирний"], ["700", "700 — жирний"]].map(([v, l]) => `<option value="${v}" ${String(cur || "") === v ? "selected" : ""}>${l}</option>`).join("");
	function fontBlock(title, sample, key, defFamily = "inherit") {
		const ck = `font${key}Custom`;
		const wk = key === "Body" ? null : `fontWeight${key}`;
		const family = () => (D.theme[ck] || "").trim() || FONT_STACKS[D.theme[`font${key}`]]?.[1] || defFamily;
		const after = (v, el) => (el.closest(".panel").querySelector(".font-sample").style.fontFamily = family());
		return `<div class="panel" style="padding:14px;margin-bottom:12px"><div class="font-sample" style="font-family:${esc(family())}">${sample}</div><div class="two-col">
			<div class="field" style="margin:0"><label>${title}</label><select class="select select-sm" ${bind(D.theme, `font${key}`, { after })}>${fontOptions("За замовчуванням", D.theme[`font${key}`])}</select></div>
			<div class="field" style="margin:0"><label>Насиченість</label><select class="select select-sm" ${wk ? bind(D.theme, wk) : "disabled"}>${weightOpts(wk && D.theme[wk])}</select></div></div>
			<input class="input input-sm mono-input" style="margin-top:10px" placeholder="Власний font-family, напр. 'Manrope', sans-serif" value="${esc(D.theme[ck])}" ${bind(D.theme, ck, { after })}><div class="hint">Перекриває вибір вище.</div></div>`;
	}

	/** Вміст міні-надменю; порожні поля на сайті не показуються. */
	function topbarFields(t) {
		const inp = (key, label, ph) => `<div class="field"><label>${label}</label><input class="input input-sm" value="${esc(t[key])}" placeholder="${esc(ph)}" ${bind(t, key)}></div>`;
		return `<div class="two-col" style="margin-top:14px">
			${inp("topbarText", "Текст", "Пн–Сб 9:00–18:00")}${inp("topbarPhone", "Телефон", "+380 50 123 45 67")}
			${inp("topbarEmail", "Пошта", "shop@example.com")}${inp("topbarAddress", "Адреса", "Київ, вул. Хрещатик, 1")}</div>
			<div class="field"><label>Посилання</label><textarea class="textarea" rows="3" placeholder="Доставка | /dostavka" ${bind(t, "topbarLinks")}>${esc(t.topbarLinks)}</textarea><div class="hint">По одному на рядок: назва | адреса.</div></div>
			<div class="field"><label>Вигляд</label><select class="select select-sm" style="max-width:220px" ${bind(t, "topbarStyle")}>${[["sunken", "Світла смуга"], ["plain", "Прозора"], ["night", "Темна"], ["brand", "Колір кнопок"]].map(([v, l]) => `<option value="${v}" ${(t.topbarStyle || "sunken") === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
			<div class="check-row">${sw(t.topbarSocial !== false, bind(t, "topbarSocial"))} <span>Іконки соцмереж (Налаштування → Соціальні посилання)</span></div>`;
	}

	function viewTheme() {
		const t = D.theme, palette = currentPalette()?.id;
		const headers = [["glass", "Скляна плаваюча капсула (стандарт)", "Напівпрозора, прилипає зверху з відступом", ""], ["solid", "Суцільна смуга на всю ширину", "Біла смуга від краю до краю, з тінню", "full"], ["minimal", "Мінімальний, напівпрозорий з розмиттям", "Смуга на всю ширину, фон 50% прозорості з розмиттям, прилипає зверху", "full"], ["dark", "Темна капсула", "Капсула кольору темних панелей", "dark"]];
		const footers = [["columns", "Колонки з великим логотипом (стандарт)", "Логотип, колонки меню і великий напис внизу"], ["simple", "Простий, в один рядок по центру", "Усе по центру, без заголовків колонок і великого напису"], ["panel", "Темна панель", "Заокруглена темна панель з відступом від країв"]];
		const range = (key, label, def, min, max, step = 1) => `<div class="range-row"><span>${label}: ${t[key] ? t[key] + "px" : `за замовчуванням (${def}px)`}</span><input type="range" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${t[key] || def}" ${bind(t, key, { after: (v, el) => ((el.previousElementSibling.textContent = `${label}: ${v}px`), navSample()) })}><button class="btn btn-ghost btn-sm" data-act="run" ${pick(() => (t[key] = 0))}>Скинути</button></div>`;
		const opts = (key, list) => list.map(([v, l]) => `<option value="${v}" ${(t[key] || "") === v ? "selected" : ""}>${l}</option>`).join("");
		return `<div class="page" style="max-width:1400px">
			<div class="page-head"><div><h1>Тема сайту</h1><p>Кольори, шрифти, форма, шапка й підвал. Значення накладаються на токени компонентів і потрапляють в експорт <span class="tag">theme.css</span>.</p></div>
				<div class="btn-row"><button class="btn" data-act="theme-more">Ще ${ic("chevD", "i-sm")}</button><a class="btn" href="#/components/tokens">${ic("component", "i-sm")} Токени компонентів</a><button class="btn btn-primary" data-act="save">Зберегти</button></div></div>
			<div class="panel" style="display:flex;gap:14px;align-items:flex-start">${sw(t.enabled !== false, bind(t, "enabled"))}<div><b style="font-weight:500">Застосовувати ці налаштування</b><div class="hint" style="margin:2px 0 0">Вимкніть, щоб тимчасово повернути стандартний вигляд, не стираючи значень. Шапка й підвал діють завжди.</div></div></div>

			<div class="theme-layout">
				<div>
					<h2 class="section-title" style="margin-top:6px">Готові палітри</h2>
					<div class="presets">${PALETTES.map(({ id, name, colors }) => {
						const c = (k) => colors[k + "Light"] || COLORS.find((x) => x[0] === k)[2];
						return `<button class="preset ${palette === id ? "active" : ""}" data-act="preset" data-id="${id}">
						<div class="sw" style="background:${c("bg")}">${["brand", "accent", "night"].map((k) => `<i style="background:${c(k)}"></i>`).join("")}</div>${name}</button>`;
					}).join("")}</div>

					<h2 class="section-title">Кольори</h2>
					<div class="card"><table class="table color-table"><thead><tr><th>Елемент</th><th>Світла</th><th>Темна</th><th style="width:60px">Скинути</th></tr></thead><tbody>
						${COLORS.map(([k, label]) => {
							const changed = t[k + "Light"] || t[k + "Dark"];
							return `<tr><td>${esc(label)} <span class="badge badge-info" style="height:18px;font-size:11px" ${changed ? "" : "hidden"}>змінено</span></td>
							${["Light", "Dark"].map((mode) => `<td><div class="color-cell"><input type="color" class="chip" value="${themeVal(k, mode)}" data-act-input="color" data-key="${k}${mode}" style="padding:0" aria-label="${esc(label)}, ${mode === "Light" ? "світла" : "темна"} тема"><input class="input input-sm" value="${themeVal(k, mode)}" data-act-input="hex" data-key="${k}${mode}" data-hex="${k}${mode}" aria-label="${esc(label)}, ${mode === "Light" ? "світла" : "темна"} тема, код кольору"></div></td>`).join("")}
							<td><button class="btn btn-ghost btn-sm btn-icon" data-act="color-reset" data-key="${k}" title="Повернути стандартний колір" ${changed ? "" : "disabled"}>${ic("undo", "i-sm")}</button></td></tr>`;
						}).join("")}
					</tbody></table></div>

					<h2 class="section-title">Шапка і підвал</h2>
					<p class="hint" style="margin:-6px 0 12px">Превю показують вашу назву, логотип, меню й налаштування підвалу з поточними кольорами та шрифтами. Клацніть варіант, щоб обрати.</p>
					<div class="btn-row" style="margin-bottom:14px;gap:2px"><button class="btn btn-sm ${S.themeDevice === "desktop" ? "" : "btn-ghost"}" data-act="device" data-v="desktop">${ic("monitor", "i-sm")} Комп'ютер</button><button class="btn btn-sm ${S.themeDevice === "mobile" ? "" : "btn-ghost"}" data-act="device" data-v="mobile">${ic("phone", "i-sm")} Телефон</button></div>
					<div class="panel"><h3>Міні-надменю</h3><div class="check-row">${sw(t.topbarEnabled, bind(t, "topbarEnabled", { after: () => rerender() }))} <span>Показувати міні-надменю над шапкою</span></div>
						<div class="hint">Тонка смуга з графіком роботи, телефоном, поштою, адресою, посиланнями й соцмережами. Прокручується разом зі сторінкою; на телефоні лишаються текст, телефон та іконки.</div>${t.topbarEnabled ? topbarFields(t) : ""}</div>
					<h3 style="font-size:14px;margin:0 0 10px">Шапка</h3>
					<div class="choice-grid">${headers.map(([id, ti, d, cls]) => `<button class="choice ${S.header === id ? "active" : ""}" data-act="choice" data-group="header" data-id="${id}"><b>${ti}${S.header === id ? ' <span class="badge badge-info">обрано</span>' : ""}</b><small>${d}</small><div class="mock ${cls} ${S.themeDevice === "mobile" ? "m" : ""}"><i>${S.themeDevice === "mobile" ? "<s></s>" : ""}</i></div></button>`).join("")}</div>
					<h3 style="font-size:14px;margin:18px 0 10px">Підвал</h3>
					<div class="choice-grid">${footers.map(([id, ti, d]) => `<button class="choice ${S.footer === id ? "active" : ""}" data-act="choice" data-group="footer" data-id="${id}"><b>${ti}${S.footer === id ? ' <span class="badge badge-info">обрано</span>' : ""}</b><small>${d}</small><div class="mock foot ${id === "panel" ? "dark" : ""} ${S.themeDevice === "mobile" ? "m" : ""}"><i ${id === "panel" ? 'style="background:#1c1b19"' : ""}></i></div></button>`).join("")}</div>

					<h2 class="section-title">Шрифти</h2>
					<p class="hint" style="margin:-6px 0 12px">Системні шрифти не завантажуються з інтернету, тож сторінки відкриваються швидше. Вебшрифт підключайте посиланням на Google Fonts або Bunny Fonts з кирилицею.</p>
					${fontBlock("Основний текст", '<span style="font-size:15px">Оригінальні запчастини з перевіркою перед відправкою.</span>', "Body")}
					${fontBlock("Великі заголовки", "<span>Запчастини для японських авто</span>", "Display", "Georgia, serif")}
					${fontBlock("Малі заголовки", '<span style="font-size:17px;font-weight:500">Двигун і коробка передач</span>', "Heading")}
					<div class="field"><label>Посилання на вебшрифти</label><input class="input input-sm mono-input" placeholder="https://fonts.googleapis.com/css2?family=…&subset=cyrillic" value="${esc(t.fontStylesheetUrl)}" ${bind(t, "fontStylesheetUrl")}><div class="hint">Наприклад, з Google Fonts або Bunny Fonts. Назву шрифту впишіть у «Власний font-family».</div></div>
					${range("fontSizeBase", "Розмір основного тексту", 17, 14, 20)}

					<h2 class="section-title">Шрифт меню</h2>
					<p class="hint" style="margin:-6px 0 12px">Пункти меню в шапці та в мобільному меню. Порожні поля — як основний текст.</p>
					<div class="panel"><div id="nav-sample" style="display:flex;gap:18px;margin-bottom:12px;font-size:14.5px"><span>Головна</span><span>Каталог</span><span>Доставка</span><span>Контакти</span></div>
						<div class="two-col"><div class="field"><label>Шрифт</label><select class="select select-sm" ${bind(t, "fontNav", { after: navSample })}>${fontOptions("Як основний текст", t.fontNav)}</select></div><div class="field"><label>Насиченість</label><select class="select select-sm" ${bind(t, "fontWeightNav", { after: navSample })}>${weightOpts(t.fontWeightNav)}</select></div></div>
						<input class="input input-sm mono-input" style="margin-bottom:4px" placeholder="Власний font-family, напр. 'Manrope', sans-serif" value="${esc(t.fontNavCustom)}" ${bind(t, "fontNavCustom", { after: navSample })}><div class="hint" style="margin-bottom:12px">Перекриває вибір вище. Вебшрифт підключіть у «Посилання на вебшрифти».</div>
						<div style="margin-bottom:12px">${range("fontSizeNav", "Розмір", 14.5, 12, 18, 0.5)}</div>
						<div class="check-row">${sw(t.navUppercase, bind(t, "navUppercase", { after: navSample }))} <div><b style="font-weight:500">Великі літери</b><div class="hint" style="margin:0">ПУНКТИ МЕНЮ ВЕЛИКИМИ ЛІТЕРАМИ з невеликою розрядкою.</div></div></div></div>

					<h2 class="section-title">Форма і відступи</h2>
					<div class="panel"><div class="two-col">
						<div class="field"><label>Заокруглення кутів</label><select class="select select-sm" ${bind(t, "radius")}>${opts("radius", [["", "За замовчуванням"], ["none", "Прямі кути"], ["sm", "Малі заокруглення"], ["lg", "Великі заокруглення"]])}</select></div>
						<div class="field"><label>Відстань між блоками</label><select class="select select-sm" ${bind(t, "sectionSpace")}>${opts("sectionSpace", [["", "За замовчуванням"], ["compact", "Компактно"], ["spacious", "Просторо"]])}</select></div></div>
						<div style="margin-bottom:14px">${range("wideWidth", "Ширина контенту", 1200, 960, 1600, 20)}</div>
						<div class="check-row">${sw(t.glows !== false, bind(t, "glows"))} <div><b style="font-weight:500">Світіння на панелях</b><div class="hint" style="margin:0">Теплі радіальні відблиски на панелях Features і Stats.</div></div></div></div>

					<h2 class="section-title">Додатковий CSS</h2>
					<div class="field"><label>Правила, що додаються після всіх стилів сайту</label><textarea class="textarea code-area" placeholder=".heading { letter-spacing: 0; }" ${bind(t, "customCss", { after: (v, el) => (el.nextElementSibling.textContent = `Наприклад: .heading { letter-spacing: 0; } · ${v.length} символів`) })}>${esc(t.customCss)}</textarea><div class="hint">Наприклад: .heading { letter-spacing: 0; } · ${(t.customCss || "").length} символів</div></div>
				</div>
				<div class="sticky"><h2 class="section-title" style="margin-top:6px">Попередній перегляд</h2><div id="theme-preview">${previewSite("Light")}${previewSite("Dark")}</div>
					<button class="btn" style="width:100%;justify-content:center" data-act="theme-blocks">${ic("eye", "i-sm")} Переглянути на справжніх блоках</button></div>
			</div>
		</div>`;
	}
	async function importTheme() {
		const [f] = await pickFiles(".json,application/json");
		if (!f) return;
		try {
			const t = JSON.parse(await f.text());
			if (!t || typeof t !== "object" || Array.isArray(t)) throw new Error();
			Object.assign(D.theme, t);
			Store.touch("base");
			rerender();
			toast("Тему імпортовано");
		} catch {
			toast("Це не JSON теми", true);
		}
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
				Store.touch("base");
				rerender();
				toast(`Палітру «${p.name}» застосовано`);
				break;
			}
			case "choice":
				S[el.dataset.group] = el.dataset.id;
				D.theme[el.dataset.group + "Style"] = el.dataset.id;
				Store.touch("base");
				rerender();
				break;
			case "device":
				S.themeDevice = el.dataset.v;
				rerender();
				break;
			case "color-reset":
				D.theme[el.dataset.key + "Light"] = D.theme[el.dataset.key + "Dark"] = "";
				Store.touch("base");
				rerender();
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
				Store.touch("base");
				rerender();
				toast("Кольори скинуто");
				break;
			case "theme-blocks":
				openBlocksPreview(`Тема сайту на справжніх блоках · ${S.themeDevice === "mobile" ? "телефон (390 px)" : "комп'ютер"}`, ["hero", "benefits", "cards", "stats", "cta"], { mobile: S.themeDevice === "mobile" });
				break;
		}
	}

	/** Поле кольору: kind — "color" (вибір) або "hex" (код). */
	function setColor(kind, el) {
		const val = el.value.trim().toLowerCase();
		if (kind === "hex" && !/^#[0-9a-f]{6}$/.test(val)) return;
		D.theme[el.dataset.key] = val;
		Store.touch("base");
		const other = document.querySelector(kind === "color" ? `[data-hex="${el.dataset.key}"]` : `input[type="color"][data-key="${el.dataset.key}"]`);
		if (other) other.value = val;
		syncColors();
	}

	return { viewTheme, navSample, act, setColor };
}
