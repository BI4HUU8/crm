/* Інтерфейс розділу «Звіти». Воркер віддає цей файл на /ui/reports.js, CRM довантажує його при вході у «Звіти».
   Класичний скрипт: використовує state, api, esc, num, render та інші помічники з index.html. */
document.head.insertAdjacentHTML("beforeend", `<style>
  .rep-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;padding:12px 16px;border-bottom:1px solid var(--line)}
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

state.report = { from:"", to:"", picked:null, data:null, err:"", busy:false, preset:"30d", asked:0 }; // picked — дати в полях, доки не натиснуто «Показати»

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
  '</div>';

  if (r.busy || (!r.data && !r.err)) return '<div class="panel">' + bar + '<div class="empty">Рахуємо…</div></div>';
  if (r.err) return '<div class="panel">' + bar + '<div class="empty">Не вдалося побудувати звіт: ' + esc(r.err) + '</div></div>';

  const d = r.data, t = d.totals || {};
  const card = (k, v, s) => '<div class="card"><div class="k">' + k + '</div><div class="v">' + v + '</div>' + (s ? '<div class="s">' + s + '</div>' : '') + '</div>';
  const cards = '<div class="cards" style="margin:18px 0 0">' +
    card("Замовлень", t.orders || 0, "клієнтів: " + (t.customers || 0) + ", повторних: " + (t.repeat_customers || 0)) +
    card("Продажі", num(t.sales) + " ₴", "без відмов · " + (t.sales_count || 0) + " замовл.") +
    card("Середній чек", num(t.avg_check) + " ₴") +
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
      '<div class="panel"><h2>Топ товарів</h2>' + top + '</div>' +
      '<div class="panel"><h2>Способи оплати</h2>' + pay + '</div>' +
      '<div class="panel"><h2>За статусами</h2>' + st + '</div>' +
      '<div class="panel"><h2>Закінчується на складі</h2>' + low + '</div>' +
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
  if (!state.report.data && !state.report.busy && !state.report.err) loadReport();
}
