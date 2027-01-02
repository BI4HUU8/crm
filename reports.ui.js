/* Інтерфейс розділу «Звіти». Воркер віддає цей файл на /ui/reports.js, CRM довантажує його при вході у «Звіти».
   Класичний скрипт: використовує state, api, esc, num, render та інші помічники з index.html. */
document.head.insertAdjacentHTML("beforeend", `<style>
  .rep-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;padding:12px 16px;border-bottom:1px solid var(--line)}
  .spend{display:flex;flex-wrap:wrap;gap:8px;padding:12px 16px}
  .spend input{flex:1 1 130px;min-width:0;width:auto}.spend input[type=number]{flex:0 1 110px}.spend input[type=date]{flex:0 1 150px}
  .profit td:last-child{text-align:right;white-space:nowrap}.profit tr:last-child td{font-weight:700;font-size:17px;border-top:2px solid var(--line)}
  .rep-bar .btn.on{background:var(--accent-soft);border-color:var(--accent);color:var(--accent-text);font-weight:600}
  .rep-bar input[type=date]{width:auto}
  .rep-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin-top:18px}
  .chart{padding:12px 16px 8px}
  .chart svg{width:100%;height:auto;max-height:210px;display:block}
  .rep-grid .table-wrap table{min-width:0}
  .chart .bar-r{fill:var(--accent)}
  .chart .bar-r:hover{fill:var(--accent-text)}
  .chart text{font-size:10px;fill:var(--muted)}
</style>`);

state.report = { from:"", to:"", picked:null, data:null, err:"", busy:false, preset:"30d", asked:0, spend:{} }; // spend — набране в полях нової витрати // picked — дати в полях, доки не натиснуто «Показати»

/* ====================== Звіти ====================== */
function setReportPreset(p) {
  const today = ymd(Date.now()); // у часовому поясі з налаштувань
  let from = today;
  if (p === "7d") from = addDays(today, -6);
  else if (p === "30d") from = addDays(today, -29);
  else if (p === "90d") from = addDays(today, -89);
  else if (p === "month") from = today.slice(0, 8) + "01";
  else if (p === "year") from = today.slice(0, 5) + "01-01";
  Object.assign(state.report, { preset: p, from, to: today, picked: null, data: null, err: "" });
}

/* Вхід у розділ: звіт рахуємо заново — за цей час могли додатися замовлення або настати новий день */
function resetReport() {
  const r = state.report;
  r.asked++; // відповідь на попередній запит уже не потрібна
  r.busy = false;
  if (!["category", "sum", "note"].some(k => r.spend[k])) r.spend = {}; // день минулої витрати — лише доки їх вписують поспіль: завтра він був би вчорашнім
  if (r.preset === "custom") Object.assign(r, { picked: null, data: null, err: "" });
  else setReportPreset(r.preset);
}

async function loadReport() {
  const r = state.report, asked = ++r.asked, show = () => { if (state.tab === "reports") render(); }; // розділ уже інший — його не чіпаємо
  r.busy = true; r.err = "";
  show();
  let data = null, err = "";
  try { data = await api("/reports?from=" + r.from + "&to=" + r.to); }
  catch (e) { err = e.message; }
  if (asked !== r.asked) return; // тим часом обрали інший період
  Object.assign(r, { data, err, busy: false });
  show();
}

/* Довгий період — стовпчик на тиждень (з понеділка), місяць або рік: день був би тонший за піксель. Весь період видно завжди */
const CHART_STEPS = [
  [120, "день", (d) => d, (d) => addDays(d, 1)],
  [731, "тиждень", (d) => addDays(d, -(new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7), (d) => addDays(d, 7)],
  [3660, "місяць", (d) => d.slice(0, 8) + "01", (d) => addDays(d.slice(0, 8) + "28", 4).slice(0, 8) + "01"],
  [Infinity, "рік", (d) => d.slice(0, 5) + "01-01", (d) => addDays(d.slice(0, 5) + "12-31", 1)],
];
function salesChart(rows, from, to) {
  if (rows.length) { // до першого замовлення показувати нічого
    const first = rows.reduce((m, r) => r.day < m ? r.day : m, rows[0].day);
    if ((Date.parse(first) - Date.parse(from)) / 864e5 > 120) from = first;
  }
  const [, step, start, next] = CHART_STEPS.find(([max]) => (Date.parse(to) - Date.parse(from)) / 864e5 < max);
  const map = new Map();
  for (const r of rows) {
    const k = start(r.day), sum = map.get(k) || { sales:0, orders:0 };
    map.set(k, { sales: sum.sales + (Number(r.sales) || 0), orders: sum.orders + (Number(r.orders) || 0) });
  }
  const days = [];
  for (let d = start(from); d <= to && days.length < 3000; d = next(d)) days.push(d);
  if (!days.length) return "";
  const name = (d) => step === "місяць" ? d.slice(0, 7) : step === "рік" ? d.slice(0, 4) : step === "тиждень" ? "тиждень з " + d : d;
  const vals = days.map(d => Number((map.get(d) || {}).sales) || 0);
  const max = Math.max(1, ...vals);
  const W = 640, H = 150, L = 8, T = 18, B = 22;
  const bw = (W - L * 2) / days.length;
  const bars = days.map((d, i) => {
    const h = Math.round((vals[i] / max) * (H - T - B));
    const r = map.get(d) || {};
    return '<rect class="bar-r" x="' + (L + i * bw + bw * 0.12).toFixed(1) + '" y="' + (H - B - h) + '" width="' + Math.max(1, bw * 0.76).toFixed(1) +
      '" height="' + Math.max(vals[i] > 0 ? 1 : 0, h) + '" rx="2"><title>' + esc(name(d)) + ": " + num(vals[i]) + " ₴, замовлень: " + (r.orders || 0) + '</title></rect>';
  }).join("");
  return '<svg viewBox="0 0 ' + W + ' ' + (H + 4) + '" role="img" aria-label="Продажі: стовпчик — ' + step + '">' +
    '<text x="' + L + '" y="11">макс. ' + esc(num(max)) + ' ₴ за ' + step + '</text>' + bars +
    '<line x1="' + L + '" x2="' + (W - L) + '" y1="' + (H - B) + '" y2="' + (H - B) + '" style="stroke:var(--line)"/>' +
    '<text x="' + L + '" y="' + (H - 6) + '">' + esc(from) + '</text>' +
    '<text x="' + (W - L) + '" y="' + (H - 6) + '" text-anchor="end">' + esc(to) + '</text></svg>';
}

function miniTable(heads, rows, empty) {
  if (!rows.length) return '<div class="empty">' + esc(empty) + '</div>';
  return '<div class="table-wrap"><table><thead><tr>' + heads.map(h => '<th>' + h + '</th>').join("") + '</tr></thead><tbody>' +
    rows.map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join("") + '</tr>').join("") + '</tbody></table></div>';
}

/* Прибуток: виконані замовлення мінус собівартість товару, списане й витрати */
function profitHtml(p) {
  const line = (k, v, title) => '<tr' + (title ? ' title="' + title + '"' : '') + '><td>' + k + '</td><td>' + v + '</td></tr>', minus = (v) => v ? (v > 0 ? "− " : "+ ") + uah(Math.abs(v)) : uah(0);
  const gaps = [p.unknown && "позицій без собівартості: " + num(p.unknown), p.bare && "замовлень без товарів: " + num(p.bare)].filter(Boolean);
  return '<div class="table-wrap profit"><table><tbody>' +
    line("Виконані замовлення", uah(p.revenue)) + line("Собівартість проданого", minus(p.cost)) +
    line("Списано зі складу", minus(p.written), "Брак, списання, різниця після інвентаризації й повернене не на склад — за собівартістю") + line("Витрати", minus(p.expenses)) +
    line("Прибуток", '<span class="' + (p.total < 0 ? "bad-num" : "ok-num") + '">' + uah(p.total) + '</span>') + '</tbody></table></div>' +
    (gaps.length ? '<div class="np-hint" style="padding:0 16px 12px">⚠ Прибуток може бути меншим: ' + gaps.join(", ") + '. ' + (p.unknown ? 'Собівартість вписують у «Складі»: «⋯» → «Редагувати» або «Прихід». Минулі продажі без неї CRM дорахує сама.' : '') + '</div>' : '');
}
/* Повернення: що найчастіше вертають і чому */
function returnsReport(list, period) {
  return miniTable(["Причина", "Штук", "Сума, ₴"], list.map(r => [esc(r.reason), num(r.qty), num(r.sum_minor / 100)]), "Повернень за період немає.") +
    (list.length ? '<div style="padding:10px 16px">' + csvLink("deal_returns", period, "CSV повернень") + '</div>' : '');
}
/* Відмови: чому замовлення не відбулися */
function refusalsReport(list) {
  return miniTable(["Причина", "Замовлень", "Сума, ₴"], list.map(r => [r.reason ? esc(r.reason) : '<span class="muted">Не вказано</span>', num(r.orders), num(r.sum)]), "Відмов за період немає.");
}
const SPEND_USUAL = ["Реклама", "Пакування", "Доставка", "Оренда", "Зарплата", "Податки", "Комісія банку"];
function expensesHtml(e) {
  const s = state.report.spend, val = (k, usual = "") => ' value="' + esc(s[k] ?? usual) + '"';
  const names = [...new Set([...e.by_category.map(c => c.category), ...SPEND_USUAL])];
  return '<div class="spend">' +
      '<input type="text" id="spWhat" data-spend="category" list="spWhats" maxlength="100" autocomplete="off" placeholder="На що" aria-label="На що витрачено"' + val("category") + '>' +
      '<datalist id="spWhats">' + names.map(n => '<option value="' + esc(n) + '">').join("") + '</datalist>' +
      '<input type="number" id="spSum" data-spend="sum" min="0" step="any" placeholder="Сума, ₴" aria-label="Сума витрати, ₴"' + val("sum") + '>' +
      '<input type="date" id="spDay" data-spend="day" aria-label="Дата витрати"' + val("day", ymd(Date.now())) + '>' +
      '<input type="text" id="spNote" data-spend="note" maxlength="200" placeholder="Примітка" aria-label="Примітка до витрати"' + val("note") + '>' +
      '<button type="button" class="btn primary" id="spAdd">Додати</button></div>' +
    (e.by_category.length > 1 ? '<div class="np-hint" style="padding:0 16px 10px;margin:0">' + e.by_category.map(c => esc(c.category) + ": " + uah(c.sum_minor)).join(" · ") + '</div>' : '') +
    miniTable(["Дата", "На що", "Сума, ₴", ""], e.rows.map(x => [esc(fmtDate(x.spent_at)), esc(x.category) + (x.note ? '<div class="muted">' + esc(x.note) + '</div>' : ''), num(x.amount_minor / 100),
      '<button type="button" class="btn sm danger" data-spend-del="' + x.id + '" title="Прибрати витрату" aria-label="Прибрати витрату: ' + esc(x.category) + '">&times;</button>']), "Витрат за період не записано.") +
    (e.count > e.rows.length ? '<div class="np-hint" style="padding:0 16px 12px">Показано останні ' + num(e.rows.length) + ' із ' + num(e.count) + ', решта — у CSV.</div>' : '');
}

function viewReports() {
  const r = state.report;
  if (!r.from) setReportPreset(r.preset || "30d");
  const dates = r.picked || r; // розділ могло перемалювати нове замовлення
  const presets = [["today","Сьогодні"],["7d","7 днів"],["30d","30 днів"],["90d","90 днів"],["month","Цей місяць"],["year","Цей рік"]];
  const bar = '<div class="rep-bar">' +
    presets.map(([k, l]) => '<button class="btn sm' + (r.preset === k ? " on" : "") + '" data-rep-preset="' + k + '">' + l + '</button>').join("") +
    '<label class="flt"><span>Від</span><input type="date" id="repFrom" value="' + esc(dates.from) + '"></label>' +
    '<label class="flt"><span>До</span><input type="date" id="repTo" value="' + esc(dates.to) + '"></label>' +
    '<button class="btn sm primary" id="repApply">Показати</button>' +
    '<span class="grow-sp"></span>' +
    csvLink("deals", "&from=" + r.from + "&to=" + r.to, "CSV замовлень") + csvLink("deal_items", "&from=" + r.from + "&to=" + r.to, "CSV позицій") +
    csvLink("deal_payments", "&from=" + r.from + "&to=" + r.to, "CSV оплат") + csvLink("expenses", "&from=" + r.from + "&to=" + r.to, "CSV витрат") +
  '</div>';

  if (r.busy || (!r.data && !r.err)) return '<div class="panel">' + bar + '<div class="empty">Рахуємо…</div></div>';
  if (r.err) return '<div class="panel">' + bar + '<div class="empty">Не вдалося побудувати звіт: ' + esc(r.err) + '</div></div>';

  const d = r.data, t = d.totals || {};
  const card = (k, v, s) => '<div class="card"><div class="k">' + k + '</div><div class="v">' + v + '</div>' + (s ? '<div class="s">' + s + '</div>' : '') + '</div>';
  const cards = '<div class="cards" style="margin:18px 0 0">' +
    card("Замовлень", t.orders || 0, "клієнтів: " + (t.customers || 0) + ", повторних: " + (t.repeat_customers || 0)) +
    card("Продажі", num(t.sales) + " ₴", "без відмов · " + (t.sales_count || 0) + " замовл.") +
    card("Середній чек", num(t.avg_check) + " ₴") +
    card("Отримано грошей", uah(d.paid.sum_minor), "за датою оплати · записів: " + num(d.paid.cnt)) +
    card("Ще не оплачено", uah(d.debt.sum_minor), num(d.debt.cnt) + " замовл. за період") +
    card("Виконано", num(t.won_sum) + " ₴", (t.won_count || 0) + " замовл.") +
    card("У роботі", num(t.open_sum) + " ₴", (t.open_count || 0) + " замовл.") +
    card("Відмови", (t.lost_count || 0), num(t.lost_sum) + " ₴") +
    card("Очікується накладений платіж", num((d.cod_pending || {}).sum) + " ₴", ((d.cod_pending || {}).cnt || 0) + " посилок") +
  '</div>';

  const top = miniTable(["Товар", "К-ть", "Сума, ₴"],
    (d.top_products || []).map(p => [esc(p.name || p.k), num(p.qty), num((Number(p.sum_minor) || 0) / 100)]), "Немає продажів за період.");
  const pay = miniTable(["Оплата", "Замовлень", "Продажі, ₴"],
    (d.by_payment || []).map(p => [esc(p.method), p.orders, num(p.sales)]), "Немає даних.");
  const st = miniTable(["Статус", "Замовлень", "Сума, ₴"],
    (d.by_stage || []).map(p => [esc(stageLabel(p.stage)), p.orders, num(p.sum)]), "Немає даних.");
  const low = miniTable(["Товар", "Залишок", "Мінімум"],
    (d.low_stock || []).map(p => [esc(p.name || p.slug), '<b class="bad-num">' + p.stock + '</b>', p.min_stock]), "Усе в наявності.");

  return '<div class="panel">' + bar + '<div class="chart">' + salesChart(d.by_day || [], d.from, d.to) + '</div></div>' + cards +
    '<div class="rep-grid">' +
      '<div class="panel"><h2>Прибуток</h2>' + profitHtml(d.profit) + '</div>' +
      '<div class="panel"><h2>Витрати</h2>' + expensesHtml(d.expenses) + '</div>' +
      '<div class="panel"><h2>Топ товарів</h2>' + top + '</div>' +
      '<div class="panel"><h2>Способи оплати</h2>' + pay + '</div>' +
      '<div class="panel"><h2>За статусами</h2>' + st + '</div>' +
      '<div class="panel"><h2>Причини відмов</h2>' + refusalsReport(d.refusals) + '</div>' +
      '<div class="panel"><h2>Повернення</h2>' + returnsReport(d.returns, "&from=" + r.from + "&to=" + r.to) + '</div>' +
      '<div class="panel"><h2>Закінчується на складі</h2>' + low + '<div style="padding:10px 16px"><button type="button" class="btn sm" data-buying="1">Список закупівлі</button></div></div>' +
    '</div>';
}

/* Події; викликається з bindExtra() після кожного render() */
function bindReports() {
  document.querySelectorAll("[data-rep-preset]").forEach(b => b.onclick = () => { setReportPreset(b.dataset.repPreset); loadReport(); });
  const repApply = $("#repApply");
  for (const q of ["#repFrom", "#repTo"]) if ($(q)) $(q).oninput = () => { state.report.picked = { from: $("#repFrom").value, to: $("#repTo").value }; };
  if (repApply) repApply.onclick = () => {
    const from = $("#repFrom").value, to = $("#repTo").value;
    if (!from || !to || from > to) { toast("Вкажіть коректний період", true); return; }
    Object.assign(state.report, { from, to, picked: null, preset: "custom", data: null, err: "" });
    loadReport();
  };
  document.querySelectorAll("[data-spend]").forEach(el => {
    el.oninput = () => { state.report.spend[el.dataset.spend] = el.value; };
    el.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); $("#spAdd").click(); } };
  });
  if ($("#spAdd")) $("#spAdd").onclick = async (e) => {
    const btn = e.currentTarget, what = $("#spWhat"), sum = $("#spSum"), minor = Math.round(Number(sum.value) * 100);
    if (!what.value.trim()) { toast("Вкажіть, на що витрачено", true); return what.focus(); }
    if (!(minor > 0)) { toast("Вкажіть суму витрати", true); return sum.focus(); }
    btn.disabled = true;
    try {
      const row = await api("/expenses", {method:"POST", body: JSON.stringify({ category: what.value, amount_minor: minor, spent_at: $("#spDay").value, note: $("#spNote").value })});
      state.report.spend = row.spent_at === ymd(Date.now()) ? {} : { day: row.spent_at }; // кілька витрат одного минулого дня вписують поспіль
      toast("Витрату записано" + (row.spent_at < state.report.from || row.spent_at > state.report.to ? ". У цьому періоді її не видно" : ""));
      await loadReport();
    } catch (err) { fail("Витрату не записано")(err); }
    finally { btn.disabled = false; }
  };
  document.querySelectorAll("[data-spend-del]").forEach(b => b.onclick = async () => {
    const x = state.report.data.expenses.rows.find(r => r.id === Number(b.dataset.spendDel));
    if (!await ask("Прибрати витрату «" + x.category + "», " + uah(x.amount_minor) + "?", "Прибрати")) return;
    try { await api("/expenses/" + x.id, {method:"DELETE"}); toast("Витрату прибрано"); await loadReport(); }
    catch (err) { fail("Витрату не прибрано")(err); }
  });
  if (!state.report.data && !state.report.busy && !state.report.err) loadReport();
}
