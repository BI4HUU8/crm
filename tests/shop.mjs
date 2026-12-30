/*
 * Зібраний сайт очима покупця: лічильник кошика, межа кількості, підказки Нової Пошти з клавіатури, посилання підвалу під палець,
 * прізвище для Нової Пошти, типова оплата, повтор замовлення після обриву звʼязку, категорія-чернетка, своя сторінка кошика без блока «Кошик».
 *
 *   node tests/shop.mjs
 *
 * Сайт збирає справжня адмінка з робочої теки, сторінки відкриває Google Chrome (див. chrome.mjs); довідник НП і CRM — підробка: у мережу нічого не йде.
 */
import { work, chrome, newTab, adminFiles } from "./chrome.mjs";

const TAIL = `globalThis.READY = { D, buildSite, validateSite };`;
const API = "https://api.test/api/public/order";
const out = [];
const ok = (name, x, more = "") => { out.push(!!x); console.log(`${x ? "✓" : "✗"} ${name}${x ? "" : `\n    ${JSON.stringify(more)?.slice(0, 1500)}`}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const base = JSON.parse(work("base.json"));
base.site.orderApiUrl = API;
base.site.checkout.paymentDefault = "cod";
// Свої способи, а не ті, що зараз у base.json: власник їх міняє
base.site.checkout.delivery = base.site.checkout.delivery.filter((x) => /^np_/.test(x.type));
base.site.checkout.payment = base.site.checkout.payment.filter((x) => ["cod", "card"].includes(x.id)).map((x) => ({ ...x, when: "" }));
base.site.checkout.delivery.push({ id: "ukr", type: "ukrposhta", label: "Укрпошта", note: "", enabled: true });
const br = await chrome();
try {
	const admin = await newTab(br, adminFiles(work, base, JSON.parse(work("components.json")), TAIL));
	await admin.open("index.html");
	const build = (patch = "") => admin.run(`(() => { ${patch}; return READY.buildSite().filter(([, t]) => typeof t === "string"); })()`);
	const files = new Map(await build());
	const product = await admin.run(`(() => { const p = READY.D.products.find((p) => !p.deleted && p.status === "published" && p.active !== false && p.price && p.category && READY.D.categories.some((c) => c.id === p.category && c.status === "published" && !c.deleted)); return { slug: p.slug, category: p.category }; })()`);
	const path = `shop/${product.slug}/index.html`;

	/* ---------- сторінки в браузері ---------- */
	const asked = [], sent = [];
	let reply = null; // відповідь сервера на замовлення; null — прийнято
	const net = ({ url, method, body }) => {
		if (/\/np\//.test(url.pathname)) {
			asked.push(url.pathname.split("/").pop() + "?" + decodeURIComponent(url.search.slice(1)));
			const q = url.searchParams.get("q"), items = /cities/.test(url.pathname) ? (q === "Ніде" ? [] : [["Київ", "a"], ["Київець", "b"], ["Київка", "c"]]) : [["Відділення №1", "d"], ["Відділення №2", "e"]];
			return { status: 200, body: JSON.stringify({ items: items.map(([name, ref]) => ({ name, label: name + ", обл.", ref, region: "Обл." })) }) };
		}
		if (/\/order$/.test(url.pathname) && method === "POST") { sent.push(JSON.parse(body)); if (reply) return reply; return { status: 201, body: '{"ok":true,"orderNumber":"7"}' }; }
		return null;
	};
	const s = await newTab(br, (f) => files.get(f) ?? files.get(f.replace(/\/?$/, "/index.html")) ?? null, { net });
	const go = async (f) => { await s.open(f); await s.run("(globalThis.READY = 1)", `document.readyState === "complete" && location.pathname === "/${f}"`); };
	const key = async (k, code) => { for (const type of ["keyDown", "keyUp"]) await s.send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: code }); await sleep(60); };

	await go(path);
	const count = `(() => { const b = document.querySelector(".nav [data-cart-count]"), r = b.getBoundingClientRect(); return [b.hidden, r.width > 0, b.textContent.trim()]; })()`;
	const empty = await s.run(count);
	await s.run(`(document.querySelector("[data-add-to-cart], .shop-add, [data-add]")?.click(), 1)`);
	const one = await s.run(count);
	ok("порожній кошик: лічильника не видно, з товаром — видно «1»", empty[1] === false && one[1] === true && one[2] === "1", [empty, one]);

	await go("cart/index.html");
	const cartKey = await s.run(`Object.keys(localStorage).find((k) => /cart/.test(k) && localStorage[k].includes("qty"))`);
	const qty = (n) => s.run(`(() => { const c = JSON.parse(localStorage["${cartKey}"]); (c.items || c)[0].qty = ${n}; localStorage["${cartKey}"] = JSON.stringify(c); return 1; })()`);
	await qty(998);
	await go("cart/index.html");
	const plus = `(() => { document.querySelector('[data-q="1"]').click(); return [document.querySelector(".cart__count").textContent, document.querySelector('[data-q="1"]').disabled]; })()`;
	const max = [await s.run(plus), await s.run(plus)];
	ok("кількість: не більше 999, далі «+» вимкнено", max.every((x) => x.join() === "999,true"), max);
	await qty(2);
	await go("cart/index.html");

	/* ---------- підказки Нової Пошти ---------- */
	await s.run(`(() => { const r = [...document.querySelectorAll("[name=delivery]")].find((x) => /^np_(branch|warehouse)?/.test(x.dataset.type || "") && /city/.test(x.dataset.fields) && /branch/.test(x.dataset.fields)); r.click(); document.querySelector("[name=city]").focus(); return 1; })()`);
	const state = (n) => s.run(`(() => { const i = document.querySelector("[name=${n}]"), b = document.getElementById(i.getAttribute("aria-controls")), a = document.getElementById(i.getAttribute("aria-activedescendant")); return { role: i.getAttribute("role"), open: i.getAttribute("aria-expanded"), box: b?.getAttribute("role"), label: b?.getAttribute("aria-label"), shown: b && !b.hidden, options: [...(b?.querySelectorAll("[role=option]") || [])].length, active: a && [a.textContent, a.getAttribute("aria-selected")].join(), focus: document.activeElement === i, value: i.value, note: b?.parentElement.querySelector("[role=status]").textContent }; })()`);
	const shut = await state("city");
	await s.send("Input.insertText", { text: "Киї" });
	await sleep(500);
	const list = await state("city");
	ok("підказки НП: поле — combobox, список — listbox з назвою", shut.role === "combobox" && shut.open === "false" && list.open === "true" && list.box === "listbox" && list.label && list.options === 3 && !list.active, [shut, list]);
	await key("ArrowDown", 40); await key("ArrowDown", 40);
	const second = await state("city");
	await key("ArrowUp", 38);
	const first = await state("city");
	ok("підказки НП: стрілки ходять списком, фокус лишається в полі", second.active === "Київець, обл.,true" && first.active === "Київ, обл.,true" && second.focus && first.focus, [second, first]);
	await key("ArrowDown", 40); await key("Enter", 13);
	const picked = await state("city");
	ok("підказки НП: Enter бере обране й закриває список, форма не надсилається", picked.value === "Київець" && !picked.shown && picked.open === "false" && !picked.active && !sent.length, picked);
	await s.run(`(document.querySelector("[name=branch]").focus(), 1)`);
	await sleep(400);
	const branches = await state("branch");
	await key("Escape", 27);
	ok("підказки НП: відділення — обраного міста; Escape закриває", asked.some((a) => a.startsWith("warehouses?city=b&")) && branches.options === 2 && !(await state("branch")).shown, [asked, branches]);
	await s.run(`(() => { const c = document.querySelector("[name=city]"); c.focus(); c.value = "Ніде"; c.dispatchEvent(new Event("input", { bubbles: true })); return 1; })()`);
	await sleep(500);
	const none = await state("city");
	ok("підказки НП: нічого не знайдено — про це каже role=status, а не порожній список", !none.shown && none.note.length > 5, none);
	await s.run(`(() => { const r = [...document.querySelectorAll("[name=delivery]")].find((x) => !/^np_/.test(x.dataset.type || "")); r?.click(); return 1; })()`);
	ok("інший спосіб доставки: поле міста — звичайне", !(await s.run(`document.querySelector("[name=city]").hasAttribute("role")`)));

	/* ---------- прізвище й типова оплата ---------- */
	const plain = await s.run(`localStorage["${cartKey}"]`);
	await s.run(`(() => { const c = JSON.parse(localStorage["${cartKey}"]); (c.items || c).forEach((x) => delete x.big); localStorage["${cartKey}"] = JSON.stringify(c); return 1; })()`);
	await go("cart/index.html");
	const pay = `(document.querySelector("[name=payment]:checked")?.value || "")`;
	const pick = (type) => s.run(`(() => { document.querySelector('[name=delivery][data-type="${type}"]').click(); const f = document.querySelector("[name=surname]"); return [${pay}, f.getClientRects().length > 0, f.required].join(); })()`);
	const pays = [await s.run(pay), await pick("np_branch"), await pick("np_postomat"), await pick("np_courier"), await pick("ukrposhta")];
	ok("накладений платіж обрано одразу; поштомат його знімає, інша доставка повертає", pays.map((x) => x.split(",")[0]).join() === "cod,cod,,cod,cod", pays);
	ok("прізвище: обовʼязкове поле за будь-якої доставки", pays.slice(1).map((x) => x.split(",").slice(1).join()).join("|") === "true,true|true,true|true,true|true,true", pays);
	await s.run(`(document.querySelector('[name=payment][value="card"]').click(), 1)`);
	const byHand = [await pick("np_postomat"), await pick("np_branch")];
	ok("обрану покупцем оплату зміна доставки не чіпає", byHand.every((x) => x.startsWith("card,")), byHand);
	const np = async (name, surname) => {
		const n = sent.length;
		await s.run(`(() => { const form = document.querySelector("[name=surname]").form, E = form.elements;
			E.name.value = ${JSON.stringify(name)}; E.surname.value = ${JSON.stringify(surname)}; E.phone.value = "+380000000050"; E.consent.checked = true; form.noValidate = true; form.requestSubmit(); return 1; })()`);
		await s.run("1", `!document.querySelector("[name=surname]").form.querySelector("[type=submit]").disabled`);
		return { sent: sent.length - n, name: sent.at(-1)?.name, parts: [sent.at(-1)?.firstName, sent.at(-1)?.lastName].join("|"), delivery: sent.at(-1)?.delivery, status: await s.run(`document.querySelector("[data-cart-status]").textContent`), focus: await s.run("document.activeElement.name") };
	};
	reply = { fail: true };
	await s.run(`(() => { const c = document.querySelector("[name=city]"); c.focus(); window.scrollBy({ top: c.getBoundingClientRect().bottom - innerHeight + 4, behavior: "instant" }); return 1; })()`);
	await s.send("Input.insertText", { text: "Киї" });
	await sleep(1200);
	const view = await s.run(`(() => { const r = document.getElementById("np-city").getBoundingClientRect(); return [r.height > 0, r.top >= 0, r.bottom <= innerHeight + 1, r.top, r.bottom, innerHeight]; })()`);
	ok("підказки НП: поле біля нижнього краю екрана — список видно", view.slice(0, 3).every(Boolean), view);
	await s.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 330, deviceScaleFactor: 2, mobile: true });
	await s.run(`(() => { const c = document.querySelector("[name=city]"); c.value = "Киї"; c.dispatchEvent(new Event("input", { bubbles: true })); return 1; })()`);
	await sleep(900);
	const low = await s.run(`(() => { const r = document.getElementById("np-city").getBoundingClientRect(), f = document.querySelector("[name=city]").getBoundingClientRect(), n = document.querySelector(".site-header .nav").getBoundingClientRect(); return [r.height > 0, f.top >= n.bottom, r.bottom <= innerHeight, document.documentElement.scrollWidth <= innerWidth, f.top, n.bottom, r.bottom]; })()`);
	ok("телефон із клавіатурою: видно і поле, і список, шапка їх не закриває", low.slice(0, 4).every(Boolean), low);
	await s.send("Emulation.clearDeviceMetricsOverride");
	await key("Enter", 13);
	const noSurname = await np("Іван", " ");
	ok("прізвище: без нього замовлення не йде, курсор — у полі", !noSurname.sent && noSurname.focus === "surname" && noSurname.status.length > 5, noSurname);
	const noName = await np(" ", "Петренко");
	ok("імʼя: без нього замовлення не йде, курсор — у полі", !noName.sent && noName.focus === "name", noName);
	const full = await np("Іван", " Петренко "), double = await np("Іван Петренко", "Петренко");
	ok("прізвище: отримувач — «Імʼя Прізвище», без повтору; в адресу не потрапляє", full.sent === 1 && full.name === "Іван Петренко" && double.name === "Іван Петренко" && full.parts === "Іван|Петренко" && double.parts === "Іван|Петренко" && !("surname" in full.delivery) && full.delivery.cityRef === "a", [full, double]);
	await pick("ukrposhta");
	const other1 = await np("Іван", "Петренко");
	ok("прізвище окремо й без Нової Пошти", other1.sent === 1 && other1.parts === "Іван|Петренко", other1);
	reply = null;
	await s.run(`(localStorage["${cartKey}"] = ${JSON.stringify(plain)}, 1)`);
	await go("cart/index.html");

	/* ---------- Delivery, самовивіз і оплата під них ---------- */
	const extra = new Map(await build(`{ const C = READY.D.site.checkout; globalThis.WAS = JSON.stringify(C);
		C.delivery.push({ id: "dlv", type: "carrier", label: "Delivery — склад", note: "", enabled: true }, { id: "pickup", type: "pickup", label: "Самовивіз", note: "Черкаси", enabled: true });
		C.payment.find((x) => x.id === "cod").when = "np"; C.payment.push({ id: "store", label: "Оплата в магазині", when: "pickup", enabled: true }); }`));
	const noNp = new Map(await build('READY.D.site.checkout.delivery = READY.D.site.checkout.delivery.filter((x) => !/^np_/.test(x.type))'));
	await admin.run("(READY.D.site.checkout = JSON.parse(WAS), 1)");
	ok("«Лише Нова Пошта» без Нової Пошти в кошик не потрапляє", /value="cod"/.test(extra.get("cart/index.html")) && !/value="cod"/.test(noNp.get("cart/index.html")));
	const old = files.get("cart/index.html");
	files.set("cart/index.html", extra.get("cart/index.html"));
	await go("cart/index.html");
	const paysOf = (type) => s.run(`(() => { ${type ? `document.querySelector('[name=delivery][data-type="${type}"]').click();` : ""} return [...document.querySelectorAll("[name=payment]")].filter((r) => !r.disabled && r.closest("label").getClientRects().length).map((r) => r.value + (r.checked ? "*" : "")).join(); })()`);
	const under = [await paysOf(""), await paysOf("np_branch"), await paysOf("carrier"), await paysOf("pickup"), await paysOf("ukrposhta")];
	ok("оплата під доставку: накладений — лише Нова Пошта, у магазині — лише самовивіз", under.join(" | ") === "cod*,card | cod*,card | card | card,store* | card", under);
	const fieldsOf = await s.run(`(() => { document.querySelector('[data-type="carrier"]').click(); const f = document.querySelector("[name=branch]"); return [[...document.querySelectorAll("[data-dfield]")].filter((x) => !x.hidden).map((x) => x.dataset.dfield).join(), document.querySelector("span[data-branch-label]").textContent, f.required, f.hasAttribute("role")]; })()`);
	ok("Delivery: місто й склад вписують самі, без довідника Нової Пошти", fieldsOf[0] === "city,branch" && /^Склад/.test(fieldsOf[1]) && fieldsOf[2] && !fieldsOf[3], fieldsOf);
	await s.run(`(() => { const E = document.querySelector("[name=surname]").form.elements; E.city.value = "Умань"; E.branch.value = "2"; document.querySelector('[name=payment][value="card"]').click(); return 1; })()`);
	const byCarrier = await np("Іван", "Петренко");
	ok("Delivery: у CRM ідуть спосіб, місто, склад і оплата", byCarrier.sent === 1 && JSON.stringify(byCarrier.delivery) === '{"method":"Delivery — склад","type":"carrier","city":"Умань","branch":"2"}' && /Доставка: Delivery — склад, Умань, Склад або відділення: 2/.test(sent.at(-1).notes) && /Оплата: Передоплата/.test(sent.at(-1).notes), [byCarrier, sent.at(-1).notes]);
	files.set("cart/index.html", old);
	await s.run(`(localStorage["${cartKey}"] = ${JSON.stringify(plain)}, 1)`);
	await go("cart/index.html");

	/* ---------- повтор замовлення ---------- */
	const cartNow = await s.run(`localStorage["${cartKey}"]`);
	const fresh = async (keep) => { if (!keep) await s.run(`(localStorage["${cartKey}"] = ${JSON.stringify(cartNow)}, 1)`); await go("cart/index.html"); };
	/** Заповнити форму й надіслати; answer — що станеться із запитом. Повертає orderId цього запиту. */
	const order = async (answer, { name = "Іван Тест", phone = "+380000000050" } = {}) => {
		reply = answer;
		const n = sent.length;
		await s.run(`(() => { const f = document.querySelector("[data-cart-form]"); const form = f.matches("form") ? f : f.querySelector("form") || f.closest("form");
			[...form.querySelectorAll("[name=delivery]")].find((x) => !/^np_/.test(x.dataset.type || "")).click();
			for (const i of form.querySelectorAll("input:not([type=radio]):not([type=checkbox]):not([name=website])")) if (i.name && !i.value) i.value = "1";
			form.elements.name.value = ${JSON.stringify(name)}; form.elements.surname.value = "Тестовий"; form.elements.phone.value = ${JSON.stringify(phone)}; form.elements.email && (form.elements.email.value = "");
			form.elements.consent.checked = true; form.noValidate = true; form.requestSubmit(); return 1; })()`);
		await s.run("1", `!document.querySelector("[data-cart-form] [type=submit], form[data-cart-form] [type=submit]").disabled`);
		if (sent.length !== n + 1) throw new Error("замовлення не надіслано: " + (await s.run(`document.querySelector("[data-cart-status]").textContent`)));
		return sent.at(-1).orderId;
	};
	const LOST = { fail: true }, DOWN = { status: 502, body: "" }, BUSY = { status: 429, body: '{"error":"Забагато запитів"}' };
	await fresh();
	const ids = [await order(LOST), await order(DOWN), await order(BUSY)];
	await fresh(true);
	ids.push(await order(LOST, { phone: "+38 000 000 00 50" }));
	ok("замовлення: обрив, збій сервера, відмова й оновлення сторінки — номер той самий", ids[0]?.length > 10 && new Set(ids).size === 1, ids);
	const kept = await s.run(`localStorage["site-order"]`);
	ok("замовлення: даних покупця браузер не зберігає", kept && !/Іван|0000050/.test(kept), kept);
	const other = await order(LOST, { name: "Інша Людина" });
	ok("замовлення: інші дані — інше замовлення", other !== ids[0], other);
	await qty(3);
	await fresh(true);
	const more = await order(LOST, { name: "Інша Людина" });
	ok("замовлення: змінили кошик — інше замовлення", more !== other, more);
	const last = await order(null, { name: "Інша Людина" }), left = await s.run(`[localStorage["site-order"] ?? null, JSON.parse(localStorage["${cartKey}"]).length]`);
	ok("замовлення: сервер прийняв повтор — номер той самий, кошик порожній", last === more && left.join() === ",0", [last, more, left]);
	await fresh();
	const again = await order(LOST);
	await fresh();
	await s.run(`(() => { const o = JSON.parse(localStorage["site-order"]); o.at -= 25 * 36e5; localStorage["site-order"] = JSON.stringify(o); return 1; })()`);
	ok("замовлення: таке саме після прийнятого чи через добу — нове", !ids.includes(again) && (await order(null)) !== again, [ids[0], again]);

	/* ---------- підвал ---------- */
	await go("index.html");
	const heights = `[...document.querySelectorAll(".footer__link")].map((a) => Math.round(a.getBoundingClientRect().height))`;
	const mouse = await s.run(heights);
	await s.send("Emulation.setTouchEmulationEnabled", { enabled: true });
	await s.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 800, deviceScaleFactor: 2, mobile: true });
	await go("index.html");
	const finger = await s.run(`matchMedia("(pointer: coarse)").matches && ${heights}`), wide = await s.run("document.documentElement.scrollWidth");
	ok("підвал: посилання — від 24 px для мишки, від 44 px для пальця", mouse.length > 3 && mouse.every((h) => h >= 24) && finger && finger.every((h) => h >= 44) && wide <= 390, [mouse, finger, wide]);
	ok("на сторінках сайту немає помилок", !s.errors.length, s.errors);
	await s.close();

	/* ---------- категорія-чернетка ---------- */
	// посилання на неї в меню чи тексті — справа власника: про них каже перевірка посилань
	const seen = (html) => ({ crumbs: (/<nav class="breadcrumbs".*?<\/nav>/s.exec(html)?.[0].match(/<li/g) || []).length, ld: (/"@type":"BreadcrumbList".*?\]/s.exec(html)?.[0].match(/"ListItem"/g) || []).length });
	const was = seen(files.get(path));
	const draft = new Map(await build(`const c = READY.D.categories.find((x) => x.id === "${product.category}"); c.status = "draft"`));
	const slug = await admin.run(`READY.D.categories.find((x) => x.id === "${product.category}").slug`), now = draft.get(path);
	const main = now.replace(/<header.*?<\/header>|<footer.*?<\/footer>/gs, "");
	ok("категорія-чернетка: ні в крихтах, ні в BreadcrumbList, ні посиланням", was.crumbs > 2 && was.ld === was.crumbs && seen(now).crumbs === was.crumbs - 1 && seen(now).ld === was.ld - 1 && !main.includes(slug), [was, seen(now), slug]);
	await admin.run(`(READY.D.categories.find((x) => x.id === "${product.category}").status = "published", 1)`);

	/* ---------- своя сторінка кошика без блока «Кошик» ---------- */
	const cart = `READY.D.pages.find((p) => p.slug === "cart" && !p.deleted)`;
	const warned = () => admin.run(`READY.validateSite().filter((x) => /сторінка кошика/.test(x.msg)).map((x) => x.level + " " + x.href)`);
	const before = await warned();
	const own = new Map(await build(`${cart}.status = "published"; ${cart}.blocks = [{ _type: "marketing_text", _key: "t", values: { headline: "Свій текст" } }]`)).get("cart/index.html");
	const id = await admin.run(`${cart}.id`);
	ok("кошик без блока: форма замовлення є й стоїть першою, свій текст лишився", (own.match(/<form[^>]*data-cart-form/g) || []).length === 1 && own.indexOf("<form") < own.indexOf("Свій текст"), own.length);
	ok("кошик без блока: адмінка про це каже; з блоком — ні", !before.length && (await warned()).join() === `warn #/content/pages/${id}`, [before, await warned()]);
	const none2 = new Map(await build(`READY.D.products.forEach((p) => (p.status = "draft"))`)).get("cart/index.html");
	ok("товарів немає — форма не з'являється", !/<form[^>]*data-cart-form/.test(none2));
	ok("адмінка: помилок немає", !admin.errors.length, admin.errors);
	await admin.close();
} finally {
	await br.close();
}
const bad = out.filter((x) => !x).length;
console.log(bad ? `Не пройшло: ${bad}` : `Усе добре: ${out.length}`);
process.exit(bad ? 1 : 0);
