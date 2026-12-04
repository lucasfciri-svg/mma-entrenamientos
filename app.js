'use strict';
const KEY = 'mma-entrenamientos-v1';
const DEFAULT_TYPES = [
  { id: 'striking', name: 'Striking', color: '#e63946' },
  { id: 'bjj', name: 'BJJ / Grappling', color: '#4dabf7' },
  { id: 'wrestling', name: 'Wrestling', color: '#f4a261' },
  { id: 'sparring', name: 'Sparring MMA', color: '#b197fc' },
  { id: 'fisico', name: 'Fuerza / Físico', color: '#2ec27e' },
  { id: 'cardio', name: 'Cardio', color: '#ffd43b' },
  { id: 'movilidad', name: 'Movilidad', color: '#63e6be' },
];

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- datos ----------
let db = load();
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.sessions)) return { types: DEFAULT_TYPES, weights: [], goal: 5, ...d };
  } catch (e) { /* vacío */ }
  return { sessions: [], weights: [], types: DEFAULT_TYPES, goal: 5 };
}
function save() { localStorage.setItem(KEY, JSON.stringify(db)); }
const typeOf = id => db.types.find(t => t.id === id) || { id, name: id, color: '#888' };

// ---------- fechas ----------
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => iso(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const weekStart = s => { const d = parse(s); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return iso(d); };
const fmtDay = s => parse(s).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'short' });
const fmtShort = s => parse(s).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
const fmtMin = m => m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}` : `${m}m`;

const done = () => db.sessions.filter(s => s.status === 'hecha');
const sortSess = (a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99'));

// ---------- navegación ----------
let current = 'hoy';
let planWeek = weekStart(today());
$$('.tabs button').forEach(b => b.onclick = () => show(b.dataset.view));
function show(v) {
  current = v;
  $$('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  $$('.view').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
  render();
  window.scrollTo(0, 0);
}
function render() {
  ({ hoy: renderHoy, plan: renderPlan, historial: renderHistorial, progreso: renderProgreso, ajustes: renderAjustes })[current]();
}

// ---------- componentes ----------
function sessItem(s, { showDate = false, check = false } = {}) {
  const t = typeOf(s.type);
  const missed = s.status === 'planificada' && s.date < today();
  const badge = s.status === 'hecha'
    ? `<span class="badge done">RPE ${s.rpe}</span>`
    : `<span class="badge ${missed ? 'miss' : 'plan'}">${missed ? 'No hecha' : 'Plan'}</span>`;
  const meta = [showDate ? fmtShort(s.date) : '', s.time, fmtMin(s.duration), s.rounds ? s.rounds + ' rounds' : '', s.focus].filter(Boolean).join(' · ');
  const chk = check ? `<button class="check ${s.status === 'hecha' ? 'on' : ''}" data-check="${s.id}" aria-label="Marcar hecha">✓</button>` : '';
  return `<div class="sess" data-id="${s.id}"><div class="dot" style="background:${t.color}"></div>
    <div class="info"><div class="t">${esc(t.name)}</div><div class="m">${esc(meta)}</div></div>${badge}${chk}</div>`;
}
function bindSess(root) {
  $$('.sess', root).forEach(el => el.onclick = e => {
    const c = e.target.closest('[data-check]');
    const s = db.sessions.find(x => x.id === el.dataset.id);
    if (c) { e.stopPropagation(); toggleDone(s); return; }
    openSession(s);
  });
}
function toggleDone(s) {
  if (s.status === 'hecha') { s.status = 'planificada'; save(); render(); return; }
  openSession(s, { forceDone: true });
}

function streak() {
  const days = new Set(done().map(s => s.date));
  let d = today(), n = 0;
  if (!days.has(d)) d = addDays(d, -1);
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
function weekStats(ws) {
  const we = addDays(ws, 6);
  const ss = done().filter(s => s.date >= ws && s.date <= we);
  const min = ss.reduce((a, s) => a + s.duration, 0);
  const load = ss.reduce((a, s) => a + s.duration * (s.rpe || 0), 0);
  return { n: ss.length, min, load, ss };
}

// ---------- HOY ----------
function renderHoy() {
  const el = $('#view-hoy');
  const t = today();
  const ws = weekStart(t);
  const w = weekStats(ws);
  const todays = db.sessions.filter(s => s.date === t).sort(sortSess);
  const next = db.sessions.filter(s => s.status === 'planificada' && s.date > t).sort(sortSess).slice(0, 5);
  const lastW = db.weights.slice().sort((a, b) => a.date.localeCompare(b.date)).pop();
  el.innerHTML = `
    <h2 style="text-transform:capitalize">${fmtDay(t)}</h2>
    <div class="stats">
      <div class="stat"><b>${w.n}/${db.goal}</b><small>Sesiones esta semana</small></div>
      <div class="stat"><b>${fmtMin(w.min)}</b><small>Tiempo esta semana</small></div>
      <div class="stat"><b>${streak()}</b><small>Días seguidos entrenando</small></div>
      <div class="stat"><b>${lastW ? lastW.kg + ' kg' : '—'}</b><small>Último peso${lastW ? ' (' + fmtShort(lastW.date) + ')' : ''}</small></div>
    </div>
    <h3>Hoy</h3>
    <div id="hoy-list">${todays.map(s => sessItem(s, { check: true })).join('') || '<div class="empty">Nada para hoy. Tocá + para registrar una sesión.</div>'}</div>
    <h3>Próximas planificadas</h3>
    <div id="next-list">${next.map(s => sessItem(s, { showDate: true, check: true })).join('') || '<div class="empty">No hay sesiones planificadas. Armá tu semana en Plan.</div>'}</div>
    <div class="list-actions" style="margin-top:12px">
      <button class="btn" id="btn-weight">Registrar peso</button>
    </div>`;
  bindSess(el);
  $('#btn-weight').onclick = openWeight;
}

// ---------- PLAN ----------
function renderPlan() {
  const el = $('#view-plan');
  const ws = planWeek, we = addDays(ws, 6), t = today();
  const w = weekStats(ws);
  const planned = db.sessions.filter(s => s.date >= ws && s.date <= we);
  const plannedMin = planned.reduce((a, s) => a + s.duration, 0);
  let days = '';
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    const ss = db.sessions.filter(s => s.date === d).sort(sortSess);
    days += `<div class="day ${d === t ? 'today' : ''}">
      <div class="day-h"><div><b>${parse(d).toLocaleDateString('es-AR', { weekday: 'long' })}</b><small>${fmtShort(d)}</small></div></div>
      ${ss.map(s => sessItem(s, { check: true })).join('')}
      <button class="add-day" data-add="${d}">+ Agregar</button></div>`;
  }
  el.innerHTML = `
    <div class="weekbar">
      <button class="btn" id="wk-prev">‹</button>
      <div class="lbl">${fmtShort(ws)} – ${fmtShort(we)}</div>
      <button class="btn" id="wk-next">›</button>
    </div>
    <div class="stats">
      <div class="stat"><b>${w.n}/${planned.length}</b><small>Hechas / total</small></div>
      <div class="stat"><b>${fmtMin(plannedMin)}</b><small>Volumen de la semana</small></div>
    </div>
    <div class="list-actions" style="margin-bottom:12px">
      <button class="btn sm" id="wk-today">Semana actual</button>
      <button class="btn sm" id="wk-copy">Copiar semana anterior como plan</button>
    </div>
    ${days}`;
  bindSess(el);
  $$('[data-add]', el).forEach(b => b.onclick = () => openSession(null, { date: b.dataset.add, status: b.dataset.add < t ? 'hecha' : 'planificada' }));
  $('#wk-prev').onclick = () => { planWeek = addDays(planWeek, -7); renderPlan(); };
  $('#wk-next').onclick = () => { planWeek = addDays(planWeek, 7); renderPlan(); };
  $('#wk-today').onclick = () => { planWeek = weekStart(t); renderPlan(); };
  $('#wk-copy').onclick = () => {
    const prev = db.sessions.filter(s => s.date >= addDays(ws, -7) && s.date <= addDays(ws, -1));
    if (!prev.length) return toast('La semana anterior está vacía');
    prev.forEach(s => db.sessions.push({ id: uid(), date: addDays(s.date, 7), time: s.time, type: s.type, duration: s.duration, rounds: s.rounds, focus: s.focus, notes: '', status: 'planificada' }));
    save(); renderPlan(); toast(`${prev.length} sesiones copiadas`);
  };
}

// ---------- HISTORIAL ----------
let histType = '', histRange = '30';
function renderHistorial() {
  const el = $('#view-historial');
  const from = histRange === 'all' ? '0000' : addDays(today(), -Number(histRange));
  const ss = done().filter(s => s.date >= from && (!histType || s.type === histType)).sort((a, b) => sortSess(b, a));
  const min = ss.reduce((a, s) => a + s.duration, 0);
  el.innerHTML = `
    <div class="filters">
      <select id="h-type"><option value="">Todas las disciplinas</option>${db.types.map(t => `<option value="${t.id}" ${t.id === histType ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
      <select id="h-range">${[['7', '7 días'], ['30', '30 días'], ['90', '90 días'], ['365', '1 año'], ['all', 'Todo']].map(([v, l]) => `<option value="${v}" ${v === histRange ? 'selected' : ''}>${l}</option>`).join('')}</select>
    </div>
    <p class="muted small">${ss.length} sesiones · ${fmtMin(min)}</p>
    ${ss.map(s => sessItem(s, { showDate: true })).join('') || '<div class="empty">Sin sesiones registradas en este período.</div>'}`;
  bindSess(el);
  $('#h-type').onchange = e => { histType = e.target.value; renderHistorial(); };
  $('#h-range').onchange = e => { histRange = e.target.value; renderHistorial(); };
}

// ---------- PROGRESO ----------
let progWeeks = 8;
function renderProgreso() {
  const el = $('#view-progreso');
  const ws0 = weekStart(today());
  const weeks = [];
  for (let i = progWeeks - 1; i >= 0; i--) { const ws = addDays(ws0, -7 * i); weeks.push({ ws, ...weekStats(ws) }); }
  const all = weeks.flatMap(w => w.ss);
  const byType = {};
  all.forEach(s => byType[s.type] = (byType[s.type] || 0) + s.duration);
  const total = all.reduce((a, s) => a + s.duration, 0);
  const maxT = Math.max(1, ...Object.values(byType));
  const avgRpe = all.length ? (all.reduce((a, s) => a + (s.rpe || 0), 0) / all.length).toFixed(1) : '—';

  el.innerHTML = `
    <div class="filters"><select id="p-weeks">${[4, 8, 12, 26, 52].map(n => `<option value="${n}" ${n === progWeeks ? 'selected' : ''}>Últimas ${n} semanas</option>`).join('')}</select></div>
    <div class="stats">
      <div class="stat"><b>${all.length}</b><small>Sesiones</small></div>
      <div class="stat"><b>${fmtMin(total)}</b><small>Tiempo total</small></div>
      <div class="stat"><b>${(all.length / progWeeks).toFixed(1)}</b><small>Sesiones por semana</small></div>
      <div class="stat"><b>${avgRpe}</b><small>RPE promedio</small></div>
    </div>
    <div class="card"><h3 style="margin-top:0">Minutos por semana</h3>${stackedChart(weeks)}
      <div class="legend">${db.types.filter(t => byType[t.id]).map(t => `<span><i style="background:${t.color}"></i>${esc(t.name)}</span>`).join('')}</div></div>
    <div class="card"><h3 style="margin-top:0">Carga semanal (min × RPE)</h3>${loadChart(weeks)}
      <p class="muted small">Subas de más del 30% de una semana a otra aumentan el riesgo de lesión.</p></div>
    <div class="card"><h3 style="margin-top:0">Tiempo por disciplina</h3><div class="bars">
      ${db.types.filter(t => byType[t.id]).sort((a, b) => byType[b.id] - byType[a.id]).map(t => `<div class="b"><span>${esc(t.name)}</span><div class="track"><div class="fill" style="width:${byType[t.id] / maxT * 100}%;background:${t.color}"></div></div><span class="v">${fmtMin(byType[t.id])}</span></div>`).join('') || '<div class="empty">Sin datos todavía</div>'}
    </div></div>
    <div class="card"><h3 style="margin-top:0">Peso corporal</h3>${weightChart()}
      <div class="list-actions" style="margin-top:8px"><button class="btn sm" id="p-weight">Registrar peso</button></div></div>`;
  $('#p-weeks').onchange = e => { progWeeks = Number(e.target.value); renderProgreso(); };
  $('#p-weight').onclick = openWeight;
}

function svgWrap(W, H, inner) { return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">${inner}</svg>`; }
function axisLabels(weeks, W, H, padL, bw, gap) {
  const every = Math.ceil(weeks.length / 8);
  return weeks.map((w, i) => i % every ? '' : `<text x="${padL + i * (bw + gap) + bw / 2}" y="${H - 4}" fill="#8f97a8" font-size="10" text-anchor="middle">${fmtShort(w.ws)}</text>`).join('');
}
function stackedChart(weeks) {
  const W = 600, H = 200, padL = 34, padB = 20, gap = 6;
  const bw = (W - padL - gap * (weeks.length - 1)) / weeks.length;
  const max = Math.max(60, ...weeks.map(w => w.min));
  const sc = (H - padB - 10) / max;
  let out = `<text x="0" y="14" fill="#8f97a8" font-size="10">${fmtMin(max)}</text><line x1="${padL}" x2="${W}" y1="${H - padB}" y2="${H - padB}" stroke="#2e333f"/>`;
  weeks.forEach((w, i) => {
    let y = H - padB;
    db.types.forEach(t => {
      const m = w.ss.filter(s => s.type === t.id).reduce((a, s) => a + s.duration, 0);
      if (!m) return;
      const h = m * sc; y -= h;
      out += `<rect x="${padL + i * (bw + gap)}" y="${y}" width="${bw}" height="${h}" fill="${t.color}" rx="2"><title>${esc(t.name)}: ${fmtMin(m)}</title></rect>`;
    });
  });
  return svgWrap(W, H, out + axisLabels(weeks, W, H, padL, bw, gap));
}
function loadChart(weeks) {
  const W = 600, H = 170, padL = 34, padB = 20, gap = 6;
  const bw = (W - padL - gap * (weeks.length - 1)) / weeks.length;
  const max = Math.max(100, ...weeks.map(w => w.load));
  const sc = (H - padB - 10) / max;
  let out = `<text x="0" y="14" fill="#8f97a8" font-size="10">${max}</text><line x1="${padL}" x2="${W}" y1="${H - padB}" y2="${H - padB}" stroke="#2e333f"/>`;
  weeks.forEach((w, i) => {
    const prev = weeks[i - 1];
    const spike = prev && prev.load > 0 && w.load > prev.load * 1.3;
    const h = w.load * sc;
    out += `<rect x="${padL + i * (bw + gap)}" y="${H - padB - h}" width="${bw}" height="${h}" fill="${spike ? '#f4a261' : '#e63946'}" rx="2"><title>${w.load}</title></rect>`;
  });
  return svgWrap(W, H, out + axisLabels(weeks, W, H, padL, bw, gap));
}
function weightChart() {
  const ws = db.weights.slice().sort((a, b) => a.date.localeCompare(b.date));
  if (ws.length < 2) return `<div class="empty">${ws.length ? 'Registrá al menos 2 pesos para ver la curva.' : 'Sin registros de peso.'}</div>`;
  const W = 600, H = 180, padL = 40, padB = 20, padT = 12;
  const kgs = ws.map(w => w.kg);
  const lo = Math.min(...kgs) - 1, hi = Math.max(...kgs) + 1;
  const t0 = parse(ws[0].date).getTime(), t1 = parse(ws[ws.length - 1].date).getTime() || t0 + 1;
  const x = d => padL + (parse(d).getTime() - t0) / Math.max(1, t1 - t0) * (W - padL - 10);
  const y = k => padT + (hi - k) / (hi - lo) * (H - padB - padT);
  const pts = ws.map(w => `${x(w.date)},${y(w.kg)}`).join(' ');
  let out = `<text x="0" y="${y(hi) + 4}" fill="#8f97a8" font-size="10">${hi.toFixed(1)}</text><text x="0" y="${y(lo)}" fill="#8f97a8" font-size="10">${lo.toFixed(1)}</text>
    <polyline points="${pts}" fill="none" stroke="#4dabf7" stroke-width="2.5"/>`;
  out += ws.map(w => `<circle cx="${x(w.date)}" cy="${y(w.kg)}" r="3.5" fill="#4dabf7"><title>${fmtShort(w.date)}: ${w.kg} kg</title></circle>`).join('');
  out += `<text x="${padL}" y="${H - 4}" fill="#8f97a8" font-size="10">${fmtShort(ws[0].date)}</text><text x="${W - 10}" y="${H - 4}" fill="#8f97a8" font-size="10" text-anchor="end">${fmtShort(ws[ws.length - 1].date)}</text>`;
  const diff = (ws[ws.length - 1].kg - ws[0].kg).toFixed(1);
  return svgWrap(W, H, out) + `<p class="muted small">Variación: ${diff > 0 ? '+' : ''}${diff} kg</p>`;
}

// ---------- AJUSTES ----------
function renderAjustes() {
  const el = $('#view-ajustes');
  el.innerHTML = `
    <div class="card"><h3 style="margin-top:0">Objetivo semanal</h3>
      <label>Sesiones por semana <input type="number" id="goal" min="1" max="21" value="${db.goal}"></label></div>
    <div class="card types-edit"><h3 style="margin-top:0">Disciplinas</h3>
      ${db.types.map(t => `<div class="t-row"><input type="color" value="${t.color}" data-color="${t.id}"><input type="text" value="${esc(t.name)}" data-name="${t.id}"></div>`).join('')}
      <div class="t-row"><input type="color" value="#adb5bd" id="nt-color"><input type="text" id="nt-name" placeholder="Nueva disciplina (ej: Muay Thai)"><button class="btn" id="nt-add">Agregar</button></div></div>
    <div class="card"><h3 style="margin-top:0">Pesos registrados</h3>
      ${db.weights.slice().sort((a, b) => b.date.localeCompare(a.date)).map(w => `<div class="t-row" style="display:flex;justify-content:space-between;margin:6px 0"><span>${fmtShort(w.date)} — <b>${w.kg} kg</b></span><button class="btn sm" data-delw="${w.id}">Borrar</button></div>`).join('') || '<p class="muted small">Ninguno.</p>'}</div>
    <div class="card"><h3 style="margin-top:0">Backup</h3>
      <p class="muted small">Los datos se guardan solo en este dispositivo/navegador. Exportá un backup para pasarlos a otro celu o no perderlos.</p>
      <div class="list-actions">
        <button class="btn primary" id="exp">Exportar backup</button>
        <label class="btn" style="flex-direction:row;color:var(--tx);cursor:pointer">Importar backup<input type="file" id="imp" accept="application/json,.json" hidden></label>
        <button class="btn danger" id="wipe">Borrar todo</button>
      </div></div>
    <p class="muted small" style="text-align:center">Tip: en el celu, abrí el menú del navegador → "Agregar a pantalla de inicio" para usarla como app.</p>`;
  $('#goal').onchange = e => { db.goal = Math.max(1, Number(e.target.value) || 1); save(); toast('Objetivo guardado'); };
  $$('[data-color]', el).forEach(i => i.onchange = () => { typeOf(i.dataset.color).color = i.value; save(); });
  $$('[data-name]', el).forEach(i => i.onchange = () => { if (i.value.trim()) { typeOf(i.dataset.name).name = i.value.trim(); save(); } });
  $('#nt-add').onclick = () => {
    const name = $('#nt-name').value.trim();
    if (!name) return;
    db.types = [...db.types, { id: uid(), name, color: $('#nt-color').value }];
    save(); renderAjustes(); toast('Disciplina agregada');
  };
  $$('[data-delw]', el).forEach(b => b.onclick = () => { db.weights = db.weights.filter(w => w.id !== b.dataset.delw); save(); renderAjustes(); });
  $('#exp').onclick = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `mma-backup-${today()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('#imp').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!Array.isArray(d.sessions)) throw new Error();
      if (!confirm(`Importar ${d.sessions.length} sesiones? Reemplaza los datos actuales.`)) return;
      db = { types: DEFAULT_TYPES, weights: [], goal: 5, ...d }; save(); toast('Backup importado'); renderAjustes();
    } catch { toast('Archivo inválido'); }
  };
  $('#wipe').onclick = () => {
    if (!confirm('¿Borrar TODAS las sesiones y pesos? No se puede deshacer.')) return;
    db = { sessions: [], weights: [], types: db.types, goal: db.goal }; save(); renderAjustes(); toast('Datos borrados');
  };
}

// ---------- diálogo sesión ----------
const dlg = $('#dlg-session'), form = $('#form-session');
let editing = null, status = 'hecha';
function setStatus(v) {
  status = v;
  $$('#seg-status button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $$('.only-done', form).forEach(e => e.style.display = v === 'hecha' ? '' : 'none');
}
$$('#seg-status button').forEach(b => b.onclick = () => setStatus(b.dataset.v));
form.rpe.oninput = () => $('#rpe-out').textContent = form.rpe.value;

function openSession(s, opts = {}) {
  editing = s;
  form.type.innerHTML = db.types.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
  const last = done().sort(sortSess).pop();
  const v = s || { date: opts.date || today(), time: '', type: last ? last.type : db.types[0].id, duration: last ? last.duration : 60, rounds: '', rpe: 6, focus: '', notes: '' };
  form.date.value = v.date; form.time.value = v.time || ''; form.type.value = v.type;
  form.duration.value = v.duration; form.rounds.value = v.rounds || ''; form.rpe.value = v.rpe || 6;
  form.focus.value = v.focus || ''; form.notes.value = v.notes || '';
  $('#rpe-out').textContent = form.rpe.value;
  setStatus(opts.forceDone ? 'hecha' : (s ? s.status : (opts.status || 'hecha')));
  $('#dlg-title').textContent = s ? (opts.forceDone ? 'Completar sesión' : 'Editar sesión') : 'Nueva sesión';
  $('#btn-delete').style.visibility = s ? 'visible' : 'hidden';
  dlg.showModal();
}
form.onsubmit = e => {
  e.preventDefault();
  const data = {
    date: form.date.value, time: form.time.value, type: form.type.value,
    duration: Math.max(1, parseInt(form.duration.value, 10) || 0),
    rounds: parseInt(form.rounds.value, 10) || 0,
    rpe: status === 'hecha' ? Number(form.rpe.value) : (editing?.rpe || null),
    focus: form.focus.value.trim(), notes: form.notes.value.trim(), status,
  };
  if (editing) Object.assign(editing, data);
  else db.sessions.push({ id: uid(), ...data });
  save(); dlg.close(); render();
  toast(status === 'hecha' ? 'Sesión registrada 💪' : 'Sesión planificada');
};
$('#btn-cancel').onclick = () => dlg.close();
$('#btn-delete').onclick = () => {
  if (!editing || !confirm('¿Borrar esta sesión?')) return;
  db.sessions = db.sessions.filter(s => s !== editing);
  save(); dlg.close(); render(); toast('Sesión borrada');
};
$('#fab').onclick = () => openSession(null, current === 'plan' ? { date: today() > planWeek && today() <= addDays(planWeek, 6) ? today() : planWeek, status: 'planificada' } : {});

// ---------- diálogo peso ----------
const dlgW = $('#dlg-weight'), formW = $('#form-weight');
function openWeight() {
  formW.date.value = today();
  const last = db.weights.slice().sort((a, b) => a.date.localeCompare(b.date)).pop();
  formW.kg.value = last ? last.kg : '';
  dlgW.showModal();
}
formW.onsubmit = e => {
  e.preventDefault();
  const date = formW.date.value, kg = Number(formW.kg.value);
  db.weights = db.weights.filter(w => w.date !== date);
  db.weights.push({ id: uid(), date, kg });
  save(); dlgW.close(); render(); toast('Peso guardado');
};
$('[data-close]', dlgW).onclick = () => dlgW.close();

// ---------- toast / init ----------
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800);
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
render();
