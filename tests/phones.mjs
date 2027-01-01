/*
 * Клік по телефону набирає сам номер, без цифр із примітки; правило те саме, що й у пошуку клієнта (phoneKey у shared.js).
 *   node tests/phones.mjs
 */
import { site, page, br, ok, result } from "./crm-page.mjs";
import { phoneKey } from "../shared.js";

const NUMBERS = { // що в полі → що набрати
	"0671234567": "0671234567", "+38 (067) 123-45-67": "+380671234567", "0000002380 (Олена, після 18)": "0000002380",
	"0671234567 (Олена, після 18)": "0671234567", "+380 67 222–33–44 після 18:00": "+380672223344", "0673334455 дод. 12": "0673334455",
	"Олена: 067,666,77,88": "0676667788", "0677778899 / 0501112233": "0677778899", "+48 600 123 456 (до 20)": "+48600123456",
	"\u202a+380675556677\u202c": "+380675556677", "102": "102", "немає": "", "": "",
	"8 067 123 45 67": "+380671234567", "80671234567": "+380671234567", "380671234567": "+380671234567", "00380671234567": "+380671234567", "00 48 600 123 456": "+48600123456",
};
try {
	const s = await site("later"), { run, tab } = await page(s);
	for (const [phone, dial] of Object.entries(NUMBERS)) {
		const [tel, tail] = await run(`[telHref(${JSON.stringify(phone)}), phoneTail(${JSON.stringify(phone)})]`);
		ok(`«${phone}» → ${dial || "нічого"}`, tel === dial && (!phoneKey(phone) || tail === phoneKey(phone)), { tel, tail, key: phoneKey(phone) });
	}
	const viber = await run('viberCall("0671234567 (після 18)")');
	ok("Viber — той самий номер", viber.includes('number=%2B380671234567"'), viber);
	const old = await run('["8 067 123 45 67", "00380671234567", "+38 (067) 123-45-67"].map((v) => (viberCall(v).match(/number=([^"]*)/) || [])[1])');
	ok("Viber — і з давнім набором «8 067», «00380»", old.every((n) => n === "%2B380671234567"), old);
	const saved = await run('[dealBuyer({ delivery: JSON.stringify({ name: "Оля", phone: "0671234567" }) }, { phone: "0671234567 (після 18)" }).savedPhone]');
	ok("номер із приміткою — той самий, другим не показано", saved[0] === "", saved);
	ok("помилок на сторінці немає", !tab.errors.length, tab.errors);
} finally { await br.close(); }
process.exit(result.bad ? 1 : 0);
