/* Інтерфейс додаткового розділу «Послуги» (сервер — services.js). Воркер віддає цей файл на /ui/services.js, CRM довантажує його, лише коли розділ увімкнено.
   Класичний скрипт, як reports.ui.js: бере state, settings, api, esc, openSheet та інші помічники з index.html, а віддає svc.
   Що саме за справа, код не знає: назва, етапи, чекліст, поля й строки — у налаштуваннях services_*. Новий вид справи — запис у KINDS */
svc = (() => {
  document.head.insertAdjacentHTML("beforeend", `<style>
    table.svc tbody tr{cursor:pointer}
    table.svc td:first-child{min-width:170px}
    table.svc select{width:auto;min-width:140px;max-width:190px;padding:6px 9px}
    .svc-sub{font-size:13px;color:var(--muted)}
    .svc-sub a,.svc-link{color:var(--accent-text);overflow-wrap:anywhere}
    .svc-pay{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;padding:10px 0}
    .svc-pay .flt input{padding:7px 9px;font-size:14px;color:var(--ink)}
    .svc-pay input[type=number]{width:96px}.svc-pay input[type=date]{width:150px}
    .svc-row{display:flex;gap:8px;margin-bottom:6px}
    .svc-row input{flex:1 1 0;min-width:0}
    .svc-row input[type=date]{flex:0 0 150px}
    .svc-check{display:flex;gap:9px;align-items:flex-start;padding:4px 0;cursor:pointer}
    .svc-check input{margin-top:5px}
    .svc-check.on span{color:var(--muted);text-decoration:line-through}
    #svcCard .items-table .chk{margin:0;justify-content:flex-end}
    @media(max-width:560px){#svcCard .items-table .chk{white-space:normal}}
    .svc-price{display:flex;align-items:center;gap:8px;white-space:nowrap}
    .svc-price input{width:110px}
    #svcCard .items-table .svc-price{justify-content:flex-end;margin-bottom:4px}
    #svcCard .items-table .svc-price input{width:84px;padding:5px 8px;font-size:14px;text-align:right}
    #svcSettings textarea{margin-top:6px}
  </style>`);

  /* Готові набори: з чого почати. Далі все міняється в налаштуваннях */
  const KINDS = [
    ["Сайти й хостинг", { name:"Сайти", steps:["Заявка","Обговорення","Матеріали","Робимо","Перевірка"], fields:["Репозиторій","Де куплено домен"], deadlines:["Домен"],
      checklist:["Тексти","Фото","Логотип","Домен","Дані продавця для оферти","Сповіщення в Telegram","Перевірка на телефоні"] }],
    ["Абонементи й заняття", { name:"Абонементи", steps:["Заявка","Пробне заняття"], fields:["Група","Розклад"], deadlines:[], checklist:["Розклад узгоджено","Правила пояснено"] }],
    ["Оренда", { name:"Оренда", steps:["Заявка","Огляд","Договір"], fields:["Адреса","Завдаток"], deadlines:["Договір"], checklist:["Договір підписано","Завдаток отримано","Показники лічильників записано","Ключі передано"] }],
    ["Обслуговування техніки", { name:"Обслуговування", steps:["Заявка","Огляд","Кошторис"], fields:["Модель","Серійний номер"], deadlines:["Гарантія","Плановий огляд"], checklist:["Кошторис погоджено"] }],
  ];
  const USUAL = { steps:["Заявка","Обговорення","Підготовка"], checklist:[], fields:[], deadlines:[] };
  const PERIODS = [[1,"щомісяця"],[2,"раз на 2 місяці"],[3,"раз на 3 місяці"],[6,"раз на пів року"],[12,"щороку"],[24,"раз на 2 роки"],[0,"без регулярної оплати"]];

  const x = () => settings.x || {};
  const lines = (v) => String(v || "").split("\n").map(s => s.trim()).filter(Boolean);
  const own = (k, raw = x()) => raw["services_" + k] === undefined ? USUAL[k] : lines(raw["services_" + k]);
  const days = (k, usual, raw = x()) => { const v = raw[k]; return v !== undefined && v !== "" && Number(v) >= 0 ? Number(v) : usual; };
  const payDays = (raw) => days("services_pay_days", 3, raw), deadlineDays = (raw) => days("services_deadline_days", 30, raw);
  const parse = (v) => { try { return JSON.parse(v || "[]") || []; } catch (e) { return []; } };
  const all = () => state.data.services || [];
  const byId = (id) => all().find(s => s.id === id);
  const uah = (minor) => num((Number(minor) || 0) / 100) + " ₴";
  const today = () => (all()[0] || {}).today || ymd(Date.now()); // за годинником сервера: він приймає оплату й рахує борг, а тутешній може поспішати
  const dash = '<span class="muted">—</span>';
  const isPaying = (s) => s.price_minor > 0 && s.period_months > 0;
  const must = () => settings.services_must_pay; // ні — оплата добровільна: next_pay показуємо як «оплачено до», а не як борг
  const isPaid = (s) => s.state === "active" && isPaying(s) && s.next_pay > today();
  const nextLabel = () => must() ? "Наступна оплата" : "Оплачено до";
  const clientOf = (s) => contactName(s.contact_id) || s.client || "";
  const phoneOf = (s) => { const c = state.data.contacts.find(x => x.id === s.contact_id); return (c ? c.phone : s.client_phone) || ""; }; // номер могли щойно змінити в контакті, а послуги перечитуються рідше
  const per = (s) => "₴ / " + (s.period_months === 1 ? "міс" : s.period_months === 12 ? "рік" : s.period_months + " міс");
  const priceText = (s) => !s.period_months ? "без регулярної оплати" : num((Number(s.price_minor) || 0) / 100) + " " + per(s);
  const minor = (v) => Math.round(Number(v) * 100);
  const stateText = (s) => s.state === "prep" ? s.step || SERVICE_STATES.prep : SERVICE_STATES[s.state];

  /* Дата, що наближається: червона — минула, жовта — лишилося не більше за lead днів */
  function dayHtml(day, lead, lateText) {
    const now = today();
    if (day < now) return '<b class="bad-num">' + esc(fmtDate(day)) + '</b>' + (lateText ? '<div class="bad-num" style="font-size:12px">' + lateText + '</div>' : '');
    return day === now ? '<span class="pill lead">сьогодні</span>' : day <= addDays(now, lead) ? '<span class="pill lead">' + esc(fmtDate(day)) + '</span>' : esc(fmtDate(day));
  }
  const payHtml = (s) => !isPaying(s) || s.state === "closed" ? dash : s.state === "paused" ? '<span class="muted">призупинено</span>'
    : !must() && s.state === "active" ? (isPaid(s) ? esc(fmtDate(s.next_pay)) : '<span class="muted">не оплачено</span>')
    : !s.next_pay ? dash : s.state === "prep" ? esc(fmtDate(s.next_pay)) : dayHtml(s.next_pay, payDays(), "прострочено");
  const deadlineHtml = (d) => esc(d.label) + ": " + dayHtml(d.date, deadlineDays(), "минув");

  function stateOptions(s) {
    const list = own("steps"), cur = s.state === "prep" ? "prep:" + (s.step || "") : s.state;
    const steps = [...new Set([...(list.length ? list : [""]), ...(s.state === "prep" ? [s.step || ""] : [])])]; // етап перейменували в налаштуваннях — старий у записі лишається
    const opt = (v, l) => '<option value="' + esc(v) + '"' + (v === cur ? " selected" : "") + '>' + esc(l) + '</option>';
    return '<optgroup label="Готується">' + steps.map(t => opt("prep:" + t, t || SERVICE_STATES.prep)).join("") + '</optgroup><optgroup label="Стан">' +
      ["active", "paused", "closed"].map(k => opt(k, SERVICE_STATES[k])).join("") + '</optgroup>';
  }
  const readState = (v) => v.startsWith("prep:") ? { state:"prep", step: v.slice(5) } : { state: v };
  const closeOk = async (s, next) => next !== "closed" || !s || !(s.debt_minor > 0) || await ask("Борг " + uah(s.debt_minor) + " у завершеному записі вже не рахуватиметься. Завершити?", "Завершити");

  /* ---------- Список ---------- */
  state.f.svc = { kind:"current" };
  const rep = { rows:null, busy:false, err:"" };
  async function loadReport() {
    if (rep.busy) return;
    Object.assign(rep, { busy:true, err:"" });
    try { rep.rows = await api("/services/report"); } catch (e) { rep.err = e.message; }
    rep.busy = false;
    if (state.tab === "services" && !typingInView()) render();
  }
  /* Вхід у розділ: борг рахує сервер на сьогодні, а вкладка могла стояти відкритою з учора */
  function enter() {
    loadReport();
    loadLists(["services"]).then(() => { if (state.tab === "services" && !typingInView()) render(); });
  }

  const MONTHS = ["січень","лютий","березень","квітень","травень","червень","липень","серпень","вересень","жовтень","листопад","грудень"];
  function view() {
    const f = state.f.svc, q = state.q.trim().toLowerCase(), rank = { prep:0, active:1, paused:2, closed:3 };
    let rows = all().filter(s => f.kind === "all" || (f.kind === "current" ? s.state !== "closed" : f.kind === "debt" ? s.debt_minor > 0 : f.kind === "paid" ? isPaid(s) : s.state === f.kind));
    if (q) rows = rows.filter(s => matchQ([s.name, s.url, stateText(s), clientOf(s), phoneOf(s), s.notes, ...parse(s.fields).map(v => v.value), ...parse(s.deadlines).map(d => d.label)].join(" "), onlyDigits(phoneOf(s)), q));
    rows = [...rows].sort((a, b) => (b.debt_minor > 0) - (a.debt_minor > 0) || rank[a.state] - rank[b.state] || cmp(a.next_pay || "9", b.next_pay || "9") || b.id - a.id);

    const on = all().filter(s => s.state === "active"), debtors = all().filter(s => s.debt_minor > 0), sum = (list, fn) => list.reduce((n, s) => n + fn(s), 0);
    const now = rep.rows && rep.rows[0], card = (k, v, s) => '<div class="card"><div class="k">' + k + '</div><div class="v">' + v + '</div><div class="s">' + s + '</div></div>';
    const cards = '<div class="cards">' +
      card("Дохід на місяць", uah(sum(on.filter(must() ? isPaying : isPaid), s => s.price_minor / s.period_months)), must() ? "за регулярними оплатами" : "оплачених зараз: " + on.filter(isPaid).length) +
      card("Борг", debtors.length ? '<span class="bad-num">' + uah(sum(debtors, s => s.debt_minor)) + '</span>' : uah(0), debtors.length ? "записів: " + debtors.length : must() ? "усе оплачено" : "за зроблені роботи") +
      card("Отримано цього місяця", now ? uah(now.period_minor + now.work_minor) : "…", now && now.work_minor ? "з них роботи: " + uah(now.work_minor) : "за датою оплати") +
      card("Працює", on.length, "готується: " + all().filter(s => s.state === "prep").length + ", призупинено: " + all().filter(s => s.state === "paused").length) + '</div>';

    const body = rows.map(s => {
      const next = s.state === "closed" ? null : parse(s.deadlines).sort((a, b) => cmp(a.date, b.date))[0], phone = phoneOf(s), link = safeUrl(s.url);
      return '<tr data-svc="' + s.id + '"><td><b>' + esc(s.name) + '</b>' + (link ? '<div class="svc-sub"><a href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(link.replace(/^https?:\/\/(www\.)?|\/$/g, "")) + '</a></div>' : '') +
          (s.open_works ? '<div class="svc-sub">робіт: ' + s.open_works + '</div>' : '') + '</td>' +
        '<td>' + ([esc(clientOf(s)), phone ? '<a class="tel" href="tel:' + esc(telHref(phone)) + '">' + esc(phone) + '</a>' : ""].filter(Boolean).join("<br>") || dash) + '</td>' +
        '<td><select data-svc-state="' + s.id + '" aria-label="Стан: ' + esc(s.name) + '">' + stateOptions(s) + '</select></td>' +
        '<td style="white-space:nowrap">' + (s.period_months ? priceText(s) : dash) + '</td><td>' + payHtml(s) + '</td><td>' + (next ? deadlineHtml(next) : dash) + '</td>' +
        '<td style="white-space:nowrap">' + (s.debt_minor > 0 ? '<span class="bad-num">' + uah(s.debt_minor) + '</span>' : dash) + '</td>' +
        '<td class="actions">' + rowMenu("svc-" + s.id, '<button class="btn" data-svc-edit="' + s.id + '">Редагувати</button>' +
          (settings.delete_buttons ? '<button class="btn danger" data-svc-del="' + s.id + '">Видалити</button>' : '')) + '</td></tr>';
    }).join("");

    const bar = '<div class="filters">' + filterSelect("svc.kind", "Показати", [["current","Поточні"],["paid","Оплачені зараз"],["debt","З боргом"],["prep","Готуються"],["active","Працюють"],["paused","Призупинені"],["closed","Завершені"],["all","Усі"]], f.kind) +
      '<span class="grow-sp"></span>' + csvLink("services") + csvLink("service_entries", "", "CSV оплат") + '</div>';
    const empty = !all().length ? 'Тут — те, за що клієнти платять регулярно. Натисніть «+ Новий», щоб додати перший запис. Назву розділу, етапи й поля задають у «Налаштуваннях».' : 'Немає записів за ' + (q ? "вашим пошуком" : "цим фільтром") + '.';
    return cards + '<div class="panel" style="margin-bottom:18px">' + bar + '<div class="table-wrap">' + (rows.length
      ? '<table class="svc"><thead><tr><th>Назва</th><th>Клієнт</th><th>Стан</th><th>Ціна</th><th>' + nextLabel() + '</th><th>Строк</th><th>Борг</th><th></th></tr></thead><tbody>' + body + '</tbody></table>'
      : '<div class="empty">' + empty + '</div>') + '</div></div>' + reportHtml();
  }
  function reportHtml() {
    const zero = (n) => n || '<span class="muted">0</span>';
    return foldOpen("svcReport", "За 12 місяців") + (rep.rows
      ? '<div class="table-wrap"><table><thead><tr><th>Місяць</th><th>Регулярні оплати</th><th>Роботи</th><th>Разом</th><th>Почали</th><th>Завершили</th></tr></thead><tbody>' + rep.rows.map(r =>
        '<tr><td>' + MONTHS[Number(r.month.slice(5)) - 1] + ' ' + r.month.slice(0, 4) + '</td><td>' + uah(r.period_minor) + '</td><td>' + uah(r.work_minor) + '</td><td><b>' + uah(r.period_minor + r.work_minor) + '</b></td><td>' +
        zero(r.started) + '</td><td>' + zero(r.closed) + '</td></tr>').join("") + '</tbody></table></div>'
      : '<div class="empty">' + (rep.err ? "Не вдалося порахувати: " + esc(rep.err) : "Рахуємо…") + '</div>') + '</details>';
  }

  /* Після дії: список і звіт. Її вже виконано, тож збій оновлення — не її помилка (refresh каже про нього сам) */
  async function after(id, focus) {
    await refresh();
    loadReport();
    if (id) await paint(id, focus);
  }
  async function setState(id, v) {
    const s = byId(id), body = readState(v);
    if (!await closeOk(s, body.state)) return false;
    const row = await api("/services/" + id, {method:"PUT", body: JSON.stringify(body)});
    toast("Стан: " + stateText(row) + (row.state === "paused" ? ". Оплата не нараховується, доки не відновите" : must() && row.state === "active" && isPaying(row) && s && s.state !== "active" ? ". Наступна оплата: " + fmtDate(row.next_pay) : ""));
    return row;
  }
  async function remove(id) {
    const s = byId(id);
    if (!await ask("Видалити «" + (s ? s.name : "№" + id) + "» разом з усіма оплатами й роботами?\n\nСуми зникнуть і зі звіту, повернути їх не можна. Клієнт пішов — краще поставте стан «Завершено».")) return;
    try { await api("/services/" + id, {method:"DELETE"}); await after(); toast("Видалено"); } catch (e) { fail("Не вдалося видалити")(e); }
  }

  function bind() {
    if (!rep.rows && !rep.busy && !rep.err) loadReport();
    document.querySelectorAll("tr[data-svc]").forEach(tr => tr.onclick = (e) => { if (!e.target.closest("a, select, button, .actions") && !String(getSelection())) open(Number(tr.dataset.svc)); });
    document.querySelectorAll("#view [data-svc-state]").forEach(sel => sel.onchange = async () => {
      const id = Number(sel.dataset.svcState);
      try { if (!await setState(id, sel.value)) return render(); } catch (e) { fail("Стан не змінено")(e); }
      sel.blur(); // інакше список вважався б таким, у якому ще набирають
      after();
    });
    document.querySelectorAll("[data-svc-edit]").forEach(b => b.onclick = () => {
      const s = byId(Number(b.dataset.svcEdit));
      if (s) return openForm(s);
      toast("Запису вже немає: його могли видалити", true); // рядок ще на екрані; без запису відкрилася б форма нового
      render();
    });
    document.querySelectorAll("[data-svc-del]").forEach(b => b.onclick = () => remove(Number(b.dataset.svcDel)));
  }

  /* ---------- Картка: стан, ціна, оплата, чекліст, роботи, історія. Кожна дія зберігається сама ---------- */
  let queue = Promise.resolve(); // дії картки йдуть по черзі: ціну змінили й одразу натиснули «Записати оплату»
  const TYPED = ["#svcWork", "#svcWorkSum", "#svcPeriods", "#svcAmount", "#svcPaidAt"]; // поля, які не зберігаються, доки не натиснуть їхню кнопку
  function open(id) {
    const s = byId(id);
    if (!s) return toast("Запису вже немає: його могли видалити", true);
    openSheet(s.name, { resource:null, id:null }, '<div id="svcCard" data-id="' + id + '"><div class="empty">Завантаження…</div></div>');
    $("#saveBtn").style.display = "none";
    return paint(id);
  }
  /* focus — кнопка чи галочка, яку щойно натиснули: картку перемальовано, а з клавіатури йдуть далі від того самого місця */
  async function paint(id, focus) {
    const here = () => { const el = $("#svcCard"); return $("#modal").open && el && Number(el.dataset.id) === id ? el : null; }; // тим часом закрили чи відкрили інше
    if (!here()) return;
    let entries;
    try { entries = await api("/services/" + id); }
    catch (e) { if (here()) here().innerHTML = '<div class="empty" role="alert">Не завантажено: ' + esc(e.message) + '</div>'; return; }
    const el = here(), s = byId(id);
    if (!el || !s) return;
    const works = entries.filter(e => e.kind === "work"), paid = entries.filter(e => e.kind === "period"), checks = parse(s.checklist), link = safeUrl(s.url), phone = phoneOf(s);
    const field = (label, html) => '<div class="field"><span class="lbl">' + label + '</span><div>' + html + '</div></div>';
    $("#formTitle").textContent = s.name;
    const sent = focus === "#svcWorkAdd" ? "#svcWork" : focus === "#svcPayBtn" ? "#svcP,#svcAmount" : ""; // щойно записане вдруге не потрібне
    const drafted = !focus ? [] : TYPED.filter(k => $(k) && $(k).value !== $(k).defaultValue && !sent.split(",").some(p => p && k.startsWith(p))).map(k => [k, $(k).value]); // почали вписувати, а натиснули інше
    const at = focus && el.contains(document.activeElement) && document.activeElement.id; // із ціни вже перейшли далі
    el.innerHTML =
      '<div class="row">' + field("Клієнт", (s.contact_id ? '<button type="button" class="linky" data-svc-client="1">' + (esc(clientOf(s)) || "№" + s.contact_id) + '</button>' : dash) +
          (phone ? ' <a class="tel" href="tel:' + esc(telHref(phone)) + '">' + esc(phone) + '</a>' : '')) +
        '<div class="field"><label for="svcState">Стан</label><select id="svcState">' + stateOptions(s) + '</select></div></div>' +
      '<div class="row">' + (s.period_months ? '<div class="field"><label for="svcCost">Ціна</label><div class="svc-price"><input type="number" id="svcCost" min="0" step="any" value="' + s.price_minor / 100 + '" title="Нова ціна зберігається одразу. Записані оплати не змінюються"><span class="muted">' + per(s) + '</span></div></div>' : field("Ціна", esc(priceText(s)))) + field("Початок", s.started_at ? esc(fmtDate(s.started_at)) : dash) + '</div>' +
      (link ? field("Посилання", '<a class="svc-link" href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(link) + '</a>') : '') +
      (parse(s.deadlines).length ? field("Строки", parse(s.deadlines).map(d => '<div>' + deadlineHtml(d) + '</div>').join("")) : '') +
      parse(s.fields).map(v => field(esc(v.label), '<span style="overflow-wrap:anywhere">' + (safeUrl(v.value) ? '<a class="svc-link" href="' + esc(v.value) + '" target="_blank" rel="noopener">' + esc(v.value) + '</a>' : esc(v.value)) + '</span>')).join("") +
      (s.notes ? field("Нотатки", '<div style="white-space:pre-wrap;font-size:14px;overflow-wrap:anywhere">' + esc(s.notes) + '</div>') : '') +
      (checks.length ? '<div class="deal-card-items"><h4>Чекліст: ' + checks.filter(c => c.done).length + ' із ' + checks.length + '</h4>' + checks.map((c, i) =>
        '<label class="svc-check' + (c.done ? " on" : "") + '"><input type="checkbox" data-svc-check="' + i + '"' + (c.done ? " checked" : "") + '><span>' + esc(c.text) + '</span></label>').join("") + '</div>' : '') +
      (s.period_months ? '<div class="deal-card-items"><h4>Оплата</h4><div class="np-status" style="margin:0"><div class="np-row"><span>' + nextLabel() + '</span><span>' + payHtml(s) + '</span></div>' +
          (s.debt_minor > 0 ? '<div class="np-row"><span>' + (must() ? 'Борг, разом із роботами' : 'Борг за роботи') + '</span><span class="bad-num">' + uah(s.debt_minor) + '</span></div>' : '') + '</div>' +
        '<div class="svc-pay"><label class="flt"><span>Періодів</span><input type="number" id="svcPeriods" min="1" max="60" step="1" value="1"></label>' +
          '<label class="flt"><span>Сума, ₴</span><input type="number" id="svcAmount" min="0" step="any" value="' + (s.price_minor ? s.price_minor / 100 : "") + '"></label>' +
          '<label class="flt"><span>Коли</span><input type="date" id="svcPaidAt" max="' + today() + '" value="' + today() + '"></label>' +
          '<button type="button" class="btn primary" id="svcPayBtn">Записати оплату</button></div>' +
        (paid.length ? '<table class="items-table"><tbody>' + paid.map((e, i) => '<tr><td>' + esc(fmtDate(e.paid_at)) + '</td><td class="muted" style="font-size:13px">' + esc(fmtDate(e.period_from)) + ' – ' + esc(fmtDate(e.period_to)) + '</td>' +
          '<td style="text-align:right;white-space:nowrap"><b>' + uah(e.amount_minor) + '</b></td><td style="width:44px;text-align:right">' +
          (i ? '' : '<button type="button" class="btn sm danger" data-svc-drop="' + e.id + '" title="Видалити оплату" aria-label="Видалити оплату ' + esc(fmtDate(e.paid_at)) + '">&times;</button>') + '</td></tr>').join("") + '</tbody></table>' : '<div class="svc-sub">Оплат ще не було.</div>') + '</div>' : '') +
      '<div class="deal-card-items"><h4>Разові роботи</h4>' + (works.length ? '<table class="items-table"><tbody>' + works.map(e =>
          '<tr><td style="width:34px"><input type="checkbox" data-svc-done="' + e.id + '" aria-label="Зроблено: ' + esc(e.title) + '" title="Зроблено"' + (e.done ? " checked" : "") + '></td><td>' + esc(e.title) + '</td>' +
          '<td style="white-space:nowrap;text-align:right">' + (e.paid_at ? '<b>' + uah(e.amount_minor) + '</b>' : '<div class="svc-price"><input type="number" data-svc-sum="' + e.id + '" min="0" step="any" value="' + (e.amount_minor ? e.amount_minor / 100 : "") + '" placeholder="0" aria-label="Ціна, ₴: ' + esc(e.title) + '"><span class="muted">₴</span></div>') +
            (e.amount_minor ? '<label class="chk"><input type="checkbox" data-svc-paid="' + e.id + '"' + (e.paid_at ? " checked" : "") + '> ' + (e.paid_at ? "оплачено " + esc(fmtDate(e.paid_at)) : "оплачено") + '</label>' : '<span class="svc-sub">без оплати</span>') + '</td>' +
          '<td style="width:44px;text-align:right"><button type="button" class="btn sm danger" data-svc-drop="' + e.id + '" title="Видалити роботу" aria-label="Видалити роботу: ' + esc(e.title) + '">&times;</button></td></tr>').join("") + '</tbody></table>' : '') +
        '<div class="item-add" style="padding:10px 0"><input type="text" id="svcWork" maxlength="200" placeholder="Що зробити: підключення, зміни, ремонт…" aria-label="Нова робота">' +
          '<input type="number" id="svcWorkSum" min="0" step="any" placeholder="Ціна, ₴" aria-label="Ціна роботи, ₴"><button type="button" class="btn" id="svcWorkAdd">Додати</button></div></div>' +
      '<div class="np-pair"><button type="button" class="np-wide" id="svcEdit">Редагувати</button><button type="button" class="np-wide" id="svcTask">+ Створити завдання</button></div>';

    drafted.forEach(([k, v]) => { if ($(k)) $(k).value = v; });
    if (focus && [document.body, $("#modal"), $("#form")].includes(document.activeElement)) el.querySelector(at ? "#" + at : focus)?.focus({ preventScroll:true });

    const err = (t) => { $("#formErr").textContent = t || ""; };
    /* «Наступна оплата», яку бачить менеджер: з нею сервер звіряє оплату, щоб не записати її двічі. Зрушити її могли й ціна чи стан, щойно змінені тут-таки:
       оплату натиснули, доки картку ще не перемальовано. Чужих змін сюди не беремо навмисно */
    let nextSeen = s.next_pay;
    /* Одна дія картки: доки вона йде, кнопку вдруге не натиснути; після неї картка перемальовується */
    const act = (btn, job, back) => async () => {
      if (btn.disabled) return;
      const key = [...btn.attributes].find(a => a.name.startsWith("data-svc-"));
      err(); btn.disabled = true;
      const mine = queue.then(job);
      queue = mine.catch(() => {});
      try { if (await mine !== false) await after(id, key ? "[" + key.name + '="' + key.value + '"]' : "#" + btn.id); else btn.disabled = false; }
      catch (e) { btn.disabled = false; if (back) back(); if (here()) err(e.message); else fail("Не збережено «" + s.name + "»")(e); } // картку вже закрили: помилка не для іншого вікна
    };
    const send = (method, path, body) => api("/services/" + id + path, {method, body: body && JSON.stringify(body)});
    const on = (sel, ev, make) => el.querySelectorAll(sel).forEach(b => { b[ev] = make(b); });
    const uncheck = (b) => () => { b.checked = !b.checked; };
    on("#svcState", "onchange", (b) => act(b, async () => { const done = await setState(id, b.value); if (done) nextSeen = done.next_pay; else b.value = [...b.options].find(o => o.defaultSelected).value; return done; }, () => { b.value = [...b.options].find(o => o.defaultSelected).value; }));
    const enter = (inp, go) => { inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } }; };
    /* Ціна: зберігається, щойно з поля вийшли чи натиснули Enter; порожнє чи хибне — лишається попередня */
    const price = (inp, path, body) => {
      const save = act(inp, async () => {
        if (inp.value.trim() === "" || !(Number(inp.value) >= 0)) throw new Error("Ціна — число від 0");
        const row = await send("PUT", path, body(minor(inp.value)));
        if (!path && !s.price_minor) nextSeen = row.next_pay; // першу ціну вписано: день оплати щойно зʼявився
        toast("Ціну змінено: " + uah(minor(inp.value)));
      }, () => { inp.value = inp.defaultValue; });
      inp.onchange = () => { if (inp.value !== inp.defaultValue) save(); };
      enter(inp, inp.onchange);
    };
    for (const b of el.querySelectorAll("[data-svc-sum]")) price(b, "/works/" + b.dataset.svcSum, (v) => ({ amount_minor: v }));
    on("[data-svc-check]", "onchange", (b) => act(b, () => send("PUT", "/check", { i: Number(b.dataset.svcCheck), text: checks[b.dataset.svcCheck].text, done: b.checked }), uncheck(b)));
    on("[data-svc-done]", "onchange", (b) => act(b, () => send("PUT", "/works/" + b.dataset.svcDone, { done: b.checked }), uncheck(b)));
    on("[data-svc-paid]", "onchange", (b) => act(b, () => send("PUT", "/works/" + b.dataset.svcPaid, { paid: b.checked }), uncheck(b)));
    on("[data-svc-drop]", "onclick", (b) => act(b, async () => {
      const e = entries.find(r => r.id === Number(b.dataset.svcDrop)), pay = e.kind === "period";
      if (!await ask(pay ? "Видалити оплату " + uah(e.amount_minor) + " від " + fmtDate(e.paid_at) + "? «" + nextLabel() + "» " + (!e.undone ? "після неї міняли руками, тож лишиться як є" : e.back ? "повернеться на " + fmtDate(e.back) : "знову буде без дати") + "." : "Видалити роботу «" + e.title + "»" + (e.paid_at ? " разом з оплатою " + uah(e.amount_minor) : "") + "?")) return false;
      const r = await send("DELETE", "/entries/" + e.id);
      if (pay && r.undone === false) toast("Оплату видалено. «Наступну оплату» після неї міняли руками, тож вона лишилася як була: перевірте її", true); else toast("Видалено");
    }));
    if ($("#svcPayBtn")) {
      const periods = $("#svcPeriods"), amount = $("#svcAmount");
      const cost = $("#svcCost"), sum = (one) => Math.floor(Number(periods.value)) * minor(one) / 100;
      let mine = Number(amount.value) !== sum(cost.value); // суму вписали руками: знижка чи доплата
      amount.oninput = () => { mine = true; };
      periods.oninput = cost.oninput = () => { if (!mine && Number(cost.value) > 0 && Number(periods.value) >= 1) amount.value = sum(cost.value); };
      price(cost, "", (v) => ({ price_minor: v }));
      const go = $("#svcPayBtn").onclick = act($("#svcPayBtn"), async () => {
        const { service } = await send("POST", "/pay", { amount_minor: Math.round(Number(amount.value) * 100), periods: Number(periods.value), paid_at: $("#svcPaidAt").value === $("#svcPaidAt").defaultValue ? undefined : $("#svcPaidAt").value, next_was: nextSeen });
        toast("Оплату записано. " + nextLabel() + ": " + fmtDate(service.next_pay));
      });
      for (const inp of [periods, amount, $("#svcPaidAt")]) enter(inp, go);
    }
    const add = $("#svcWorkAdd").onclick = act($("#svcWorkAdd"), () => send("POST", "/works", { title: $("#svcWork").value, amount_minor: Math.round(Number($("#svcWorkSum").value || 0) * 100) }));
    for (const inp of [$("#svcWork"), $("#svcWorkSum")]) enter(inp, add);
    $("#svcEdit").onclick = () => openForm(byId(id) || s);
    $("#svcTask").onclick = () => window.openForm("activities", null, { contact_id: s.contact_id || "", subject: s.name + ": " });
    on("[data-svc-client]", "onclick", () => () => {
      const c = state.data.contacts.find(r => r.id === s.contact_id);
      if (c) window.openForm("contacts", c); else toast("Контакт старіший за завантажені. Змінити: Налаштування → «Скільки записів показувати»", true);
    });
  }

  /* ---------- Форма ---------- */
  /* Значення поля з бази — словами, для питання «тим часом змінено» */
  const fieldText = (k, v) => !v && v !== 0 ? "" : k === "contact_id" ? contactName(v) || "№" + v : k === "state" ? SERVICE_STATES[v] : k === "price_minor" ? uah(v) : ["started_at", "next_pay"].includes(k) ? fmtDate(v)
    : k === "deadlines" ? parse(v).map(d => d.label + " " + fmtDate(d.date)).join(", ") : k === "fields" ? parse(v).map(f => f.label + ": " + f.value).join(", ") : k === "checklist" ? parse(v).map(c => (c.done ? "✓ " : "") + c.text).join(", ") : String(v);
  function openForm(record, from) {
    const s = record || { state:"prep", step: own("steps")[0] || "", period_months:1, price_minor:0, ...from };
    const known = (k, saved) => [...saved, ...own(k).filter(l => !saved.some(v => v.label === l)).map(label => ({ label }))];
    const row = (kind, v = {}) => '<div class="svc-row" data-svc-' + kind + '><input type="text" maxlength="60" placeholder="' + (kind === "date" ? "Що закінчується" : "Назва поля") + '" aria-label="Назва" value="' + esc(v.label) + '">' +
      (kind === "date" ? '<input type="date" aria-label="Дата" value="' + esc(v.date) + '">' : '<input type="text" maxlength="500" placeholder="Значення" aria-label="Значення" value="' + esc(v.value) + '">') +
      '<button type="button" class="btn sm danger" data-svc-less aria-label="Прибрати рядок">&times;</button></div>';
    const field = (id, label, input, hint) => '<div class="field"><label for="' + id + '">' + label + '</label>' + input + (hint ? '<div class="np-hint">' + hint + '</div>' : '') + '</div>';
    const periods = PERIODS.some(p => p[0] === s.period_months) ? PERIODS : [...PERIODS, [s.period_months, "раз на " + s.period_months + " міс"]];
    const contacts = state.data.contacts, kept = s.contact_id && !contacts.some(c => c.id === s.contact_id);
    const value = (id) => $("#" + id).value.trim();
    const pairs = (kind, key) => [...document.querySelectorAll("[data-svc-" + kind + "]")].map(r => { const [a, b] = r.querySelectorAll("input"); return { label: a.value.trim(), [key]: b.value.trim() }; }).filter(r => r[key]);
    const checks = parse(s.checklist);
    const read = () => {
      const price = value("svcPrice").replace(",", ".");
      return { name: value("svcName"), contact_id: $("#f_contact_id").value === "new" ? "new" : Number($("#f_contact_id").value) || null, url: value("svcUrl"), step: "", ...readState($("#svcFormState").value),
        price_minor: Math.round(Number(price || 0) * 100), period_months: Number($("#svcPeriod").value), started_at: value("svcStart"), next_pay: value("svcNext"),
        deadlines: pairs("date", "date"), fields: pairs("field", "value"), notes: value("svcNotes"),
        checklist: lines($("#svcChecks").value).map(text => ({ text, done: checks.some(c => c.text === text && c.done) })) };
    };
    let was = null;
    openSheet((record ? "Редагувати: " : "Новий запис: ") + (record ? s.name : settings.services_name), { resource:"services", id: record ? record.id : null, save: async (here) => { // here() — ця форма ще відкрита: доки зберігалось, її могли закрити й відкрити іншу
      const now = read();
      if (!now.name) throw new Error("Вкажіть назву");
      if (now.contact_id === "new" && !(now.contact_id = Number(await createClient("Взяти для запису цей контакт?")) || null)) return;
      if (!await closeOk(record, record && now.state !== record.state ? now.state : "")) return;
      // У наявному записі — лише змінені поля: решту за цей час міг змінити хтось інший
      const body = was ? Object.fromEntries(Object.entries(now).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k]))) : now;
      if (!Object.keys(body).length) return closeForm();
      const saved = record ? await putRow("services", record.id, Object.fromEntries(Object.keys(body).map(k => [k, record[k]])), () => body, (k, there) => meanwhile("Поле «" + (k === "next_pay" ? nextLabel() : AUDIT_SERVICES[k] || AUDIT_FIELDS[k]) + "»", fieldText(k, there)))
        : await api("/services", {method:"POST", body: JSON.stringify(body)});
      if (!saved) throw new Error("Не збережено: у CRM лишилося те, що записали тим часом");
      await refresh();
      loadReport();
      if (!here()) return toast("Збережено «" + now.name + "»");
      if (byId(saved.id)) open(saved.id); else closeForm(); // список не оновився, а форму лишати не можна: збережуть удруге
      toast("Збережено");
    } },
      field("svcName", "Назва", '<input type="text" id="svcName" maxlength="200" value="' + esc(s.name) + '">') +
      field("f_contact_id", "Клієнт", '<select id="f_contact_id"><option value="">—</option><option value="new">+ Новий клієнт</option>' + (kept ? '<option value="' + s.contact_id + '" selected>' + esc(s.client || "№" + s.contact_id) + '</option>' : '') +
        contacts.map(c => '<option value="' + c.id + '"' + (c.id === s.contact_id ? " selected" : "") + '>' + esc(contactLabel(c)) + '</option>').join("") + '</select>' +
        '<div id="newClient" hidden><div class="row" style="margin-top:10px">' + field("ncName", "Ім&#39;я та прізвище", '<input type="text" id="ncName">') + field("ncPhone", "Телефон", '<input type="text" inputmode="tel" id="ncPhone">') + '</div></div>') +
      '<div class="row">' + field("svcFormState", "Стан", '<select id="svcFormState">' + stateOptions(s) + '</select>') + field("svcUrl", "Посилання", '<input type="text" id="svcUrl" inputmode="url" maxlength="500" placeholder="https://…" value="' + esc(s.url) + '">') + '</div>' +
      '<div class="row">' + field("svcPrice", "Ціна за період, ₴", '<input type="number" id="svcPrice" min="0" step="any" value="' + (s.price_minor ? s.price_minor / 100 : "") + '">') +
        field("svcPeriod", "Оплата", '<select id="svcPeriod">' + periods.map(([v, l]) => '<option value="' + v + '"' + (v === s.period_months ? " selected" : "") + '>' + l + '</option>').join("") + '</select>') + '</div>' +
      '<div class="row">' + field("svcStart", "Початок", '<input type="date" id="svcStart" value="' + esc(s.started_at) + '">') + field("svcNext", nextLabel(), '<input type="date" id="svcNext" value="' + esc(s.next_pay) + '">') + '</div>' +
      '<div class="np-hint" style="margin:-6px 0 12px">' + (must() ? 'Порожня «Наступна оплата» заповниться сама, коли запис почне працювати. Далі її рухають записані оплати.' : 'Дату «Оплачено до» рухають записані оплати. Оплата добровільна: боргу CRM не рахує.') + '</div>' +
      '<div class="field"><span class="lbl">Строки</span><div id="svcDates">' + known("deadlines", parse(s.deadlines)).map(v => row("date", v)).join("") + '</div><button type="button" class="btn sm" data-svc-more="date">+ Строк</button>' +
        '<div class="np-hint">Домен, договір, гарантія… CRM нагадає заздалегідь. Рядок без дати не зберігається.</div></div>' +
      '<div class="field"><span class="lbl">Додаткові поля</span><div id="svcFields">' + known("fields", parse(s.fields)).map(v => row("field", v)).join("") + '</div><button type="button" class="btn sm" data-svc-more="field">+ Поле</button>' +
        '<div class="np-hint">Паролів і токенів тут не зберігайте: їх побачить кожен, хто має вхід у CRM.</div></div>' +
      field("svcChecks", "Чекліст", '<textarea id="svcChecks" rows="4" placeholder="Кожен пункт — з нового рядка">' + esc((record ? checks.map(c => c.text) : own("checklist")).join("\n")) + '</textarea>') +
      field("svcNotes", "Нотатки", '<textarea id="svcNotes" rows="3">' + esc(s.notes) + '</textarea>'));

    $("#f_contact_id").onchange = () => { $("#newClient").hidden = $("#f_contact_id").value !== "new"; };
    $("#fields").onclick = (e) => { // рядки додаються й зникають: один обробник на всю форму
      const more = e.target.closest("[data-svc-more]"), less = e.target.closest("[data-svc-less]");
      if (less) less.closest(".svc-row").remove();
      if (!more) return;
      const box = $(more.dataset.svcMore === "date" ? "#svcDates" : "#svcFields");
      box.insertAdjacentHTML("beforeend", row(more.dataset.svcMore));
      box.lastElementChild.querySelector("input").focus();
    };
    if (record) was = read();
  }

  /* ---------- Інші розділи ---------- */
  /* Вікно контакта: що він має. Усі записи завантажено, тож базу не питаємо */
  function contactHtml(id) {
    const rows = all().filter(s => s.contact_id === id);
    return !rows.length ? "" : '<div class="deal-card-items"><h4>' + esc(settings.services_name) + ': ' + rows.length + '</h4><table class="items-table"><tbody>' + rows.map(s =>
      '<tr><td><button type="button" class="linky" data-svc-open="' + s.id + '">' + esc(s.name) + '</button><div class="svc-sub">' + esc(stateText(s)) + '</div></td><td>' + payHtml(s) + '</td><td style="text-align:right;white-space:nowrap">' +
      (s.debt_minor > 0 ? '<span class="bad-num">борг ' + uah(s.debt_minor) + '</span>' : esc(priceText(s))) + '</td></tr>').join("") + '</tbody></table></div>';
  }

  /* ---------- Налаштування ---------- */
  /* Що видно в полі налаштування k, коли в базі raw (shownSetting в index.html) */
  const shown = (k, raw) => k === "services_name" ? String(raw[k] || "").trim() || "Послуги" : k === "services_pay_days" ? String(payDays(raw)) : k === "services_deadline_days" ? String(deadlineDays(raw)) : own(k.slice(9), raw).join("\n");
  const TEXTS = [["steps", "Етапи підготовки", "Шлях від заявки до початку роботи: після останнього запис переводять у «Працює»"], ["checklist", "Чекліст для нового запису", "У наявних записах чекліст не зміниться"],
    ["fields", "Додаткові поля", "Назви полів, які CRM запропонує у формі"], ["deadlines", "Строки", "Що закінчується: домен, договір, гарантія"]];
  function viewSettings() {
    const area = ([k, t, h]) => '<div class="setting"><div style="flex:1"><label class="setting-t" for="svcSet_' + k + '">' + t + '</label><div class="hint">' + h + '. Кожен — з нового рядка</div>' +
      '<textarea id="svcSet_' + k + '" rows="4">' + esc(own(k).join("\n")) + '</textarea></div></div>';
    const dayField = (id, t, v) => '<div class="setting"><div><label class="setting-t" for="' + id + '">' + t + '</label></div><input type="number" id="' + id + '" min="0" max="365" step="1" value="' + v + '" style="width:90px"></div>';
    return foldOpen("svc", "Послуги й підписки", "Назва розділу, етапи, чекліст, строки, нагадування") + '<div class="settings">' +
      '<div class="setting"><div><label class="setting-t" for="svcKind">Готовий набір</label><div class="hint">Заповнить поля нижче під вашу справу. Діє після «Зберегти»</div></div>' +
        '<select id="svcKind"><option value="">Оберіть…</option>' + KINDS.map(([l], i) => '<option value="' + i + '">' + l + '</option>').join("") + '</select></div>' +
      '<div class="setting"><div style="flex:1"><label class="setting-t" for="svcSet_name">Назва розділу</label><div class="hint">Так він зветься в меню</div><input type="text" id="svcSet_name" maxlength="30" style="margin-top:6px" value="' + esc(settings.services_name) + '"></div></div>' +
      TEXTS.map(area).join("") + '<div class="setting"><div><div class="setting-t">Оплата обовʼязкова</div><div class="hint">Увімкнено — CRM рахує борг за кожен неоплачений період і нагадує про оплату. Вимкнено — лише показує, до якого дня оплачено</div></div>' +
        '<label class="switch"><input type="checkbox" aria-label="Оплата обовʼязкова" data-setting="services_must_pay"' + (must() ? " checked" : "") + '><span class="slider"></span></label></div>' +
      dayField("svcPayDays", "Нагадати про обовʼязкову оплату, за скільки днів", payDays()) + dayField("svcDeadlineDays", "Нагадати про строк, за скільки днів", deadlineDays()) +
      '<div class="setting"><div><div class="setting-t">Нагадування в Telegram</div><div class="hint">Після 9:00. Про строк (домен, договір) — один раз. Про оплату — лише коли вона обовʼязкова</div></div>' +
        '<label class="switch"><input type="checkbox" aria-label="Нагадування в Telegram про оплати й строки" data-setting="tg_notify_services"' + (settings.tg_notify_services ? " checked" : "") + '><span class="slider"></span></label></div>' +
      '<div class="setting"><div class="hint">Оплати послуг рахуються в самому розділі. У «Звітах» — лише замовлення.</div><button type="button" class="btn primary" id="svcSetSave">Зберегти</button></div></div></details>';
  }
  function bindSettings() {
    if (!$("#svcSetSave")) return;
    $("#svcKind").onchange = (e) => {
      const kind = e.target.value !== "" && KINDS[e.target.value][1];
      if (!kind) return;
      $("#svcSet_name").value = kind.name;
      for (const [k] of TEXTS) $("#svcSet_" + k).value = kind[k].join("\n");
      toast("Набір підставлено. Перевірте й натисніть «Зберегти»");
    };
    $("#svcSetSave").onclick = async (e) => {
      const btn = e.target, kind = $("#svcKind"), fields = Object.entries(SETTING_FIELDS).filter(([k]) => k.startsWith("services_")).map(([k, id]) => [k, $("#" + id)]);
      const wrong = fields.find(([, el]) => !el.checkValidity());
      if (wrong) { toast("Днів — ціле число від 0 до 365", true); return wrong[1].focus(); }
      for (const [, el] of fields) el.value = el.matches("textarea") ? lines(el.value).join("\n") : el.value.trim(); // у полях — те, що й запишеться
      btn.disabled = true;
      try {
        if (!await putSettings(Object.fromEntries(fields.map(([k, el]) => [k, el.value])))) return toast(NOT_SAVED, true);
        kind.value = ""; // набір уже в полях
        for (const [, el] of fields) if (!el.value) el.value = el.defaultValue; // стерте — знову звичне
        toast("Збережено");
      }
      catch (err) { fail("Не вдалося зберегти")(err); }
      finally { btn.disabled = false; }
    };
  }

  return { view, bind, enter, open, openForm, contactHtml, viewSettings, bindSettings, shown };
})();
