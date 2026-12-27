/*
 * sizes.js — вікно «Розміри фото» медіатеки: до скількох пікселів зменшувати основне фото і його копії (AD.mediaSizes).
 * Підвантажується з index.html (loadSizes), коли вперше натиснуто кнопку з розмірами. Самі розміри читають imgMax() та imgSizes(),
 * копії робить buildSizes — вони в index.html, бо потрібні й без цього вікна.
 * Спільні змінні й функції адмінки приходять через ctx: потрібна ще одна — допиши її і тут, і в loadSizes.
 */
import { esc } from "./generator.js";

const FIELDS = [
	["max", "Основне фото", "Відкривається на весь екран і в блоках сторінок. Діє лише на нові фото."],
	["md", "Копія для сторінки товару", "Головне фото товару й блоки сторінок."],
	["sm", "Копія для карток", "Картки товарів і категорій, мініатюри."],
];

export default function initSizes(ctx) {
	const { AD, D, Store, IMG_DEF, IMG_LIMITS, imgSet, staleSizes, buildSizes, ic, modal, closeModal, rerender, toast, plural } = ctx;

	/** Вписане → { set } або { bad: [поле, чому ні] }. */
	function check(v) {
		for (const [k, name] of FIELDS) {
			const [a, b] = IMG_LIMITS[k];
			if (!Number.isInteger(v[k]) || v[k] < a || v[k] > b) return { bad: [k, `«${name}» — ціле число від ${a} до ${b}`] };
		}
		if (v.sm >= v.md) return { bad: ["sm", "Копія для карток має бути меншою за копію для сторінки товару"] };
		if (v.md >= v.max) return { bad: ["md", "Копія для сторінки товару має бути меншою за основне фото"] };
		return { set: v };
	}

	function open() {
		const now = imgSet();
		modal(`<div class="modal">
			<div class="modal-head"><h3>Розміри фото</h3><button class="btn btn-ghost btn-sm btn-icon" data-act="close" aria-label="Закрити">${ic("x")}</button></div>
			<div class="modal-body">
				<p class="hint" style="margin:0 0 14px">Довша сторона фото в пікселях. Пропорції зберігаються, менші фото не збільшуються. У кожного сайту свої розміри.</p>
				${FIELDS.map(([k, name, about]) => `<div class="field"><label for="size-${k}">${name}, px</label><input class="input input-sm" style="width:120px" type="number" id="size-${k}" min="${IMG_LIMITS[k][0]}" max="${IMG_LIMITS[k][1]}" value="${now[k]}" aria-describedby="size-${k}-about"><div class="hint" id="size-${k}-about">${about} Типово ${IMG_DEF[k]}.</div></div>`).join("")}
				<div class="hint err" id="size-bad" role="alert" hidden></div>
			</div>
			<div class="modal-foot"><button type="button" class="btn" data-size="def" style="margin-inline-end:auto">Типові</button><button type="button" class="btn" data-act="close">Скасувати</button><button type="button" class="btn btn-primary" data-size="ok" data-enter>Застосувати</button></div></div>`);
		const box = document.querySelector("#overlay .modal"), input = (k) => box.querySelector("#size-" + k), bad = box.querySelector("#size-bad");
		input("max").focus();
		box.addEventListener("click", (e) => {
			const act = e.target.closest("[data-size]")?.dataset.size;
			if (act === "def") { for (const [k] of FIELDS) input(k).value = IMG_DEF[k]; bad.hidden = true; }
			if (act === "ok") apply(Object.fromEntries(FIELDS.map(([k]) => [k, input(k).value.trim() === "" ? NaN : Number(input(k).value)])));
		});
		function apply(v) {
			const r = check(v);
			if (r.bad) { bad.innerHTML = esc(r.bad[1]); bad.hidden = false; input(r.bad[0]).focus(); return; }
			closeModal();
			if (FIELDS.every(([k]) => v[k] === now[k])) return toast("Розміри ті самі");
			if (FIELDS.every(([k]) => v[k] === IMG_DEF[k])) delete AD.mediaSizes; else AD.mediaSizes = v;
			Store.touch("base");
			rerender();
			toast(`Нові фото: ${v.max} / ${v.md} / ${v.sm}. Натисніть «Зберегти»`);
			const n = Store.canWrite ? D.media.filter((m) => staleSizes(m).length).length : 0;
			if (n && confirm(`Оновити копії ${n} ${plural(n, "наявного фото", "наявних фото", "наявних фото")} під нові розміри (${v.md} і ${v.sm})?\n\nОсновні фото не зміняться. Старі копії зникнуть після «Зберегти». Можна й пізніше: кнопка «Оновити копії» в медіатеці.`)) return buildSizes(D.media);
		}
	}
	return { open };
}
