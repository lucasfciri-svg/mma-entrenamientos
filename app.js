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
    if (d && Array.isArray(d.sessions)) return { types: DEFAULT_TYPES, weights: [], goal: 5, foods: [], profile: {}, chat: [], events: [], journal: [], ...d };
  } catch (e) { /* vacío */ }
  return { sessions: [], weights: [], types: DEFAULT_TYPES, goal: 5, foods: [], profile: {}, chat: [], events: [], journal: [] };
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
$('#btn-settings').onclick = () => show('ajustes');
function show(v) {
  current = v;
  $('#fab').style.display = v === 'ia' || v === 'ajustes' ? 'none' : '';
  $$('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  $('#btn-settings').classList.toggle('active', v === 'ajustes');
  $$('.view').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
  render();
  window.scrollTo(0, 0);
}
function render() {
  ({ hoy: renderHoy, plan: renderPlan, eventos: renderEventos, comida: renderComida, ia: renderIA, historial: renderHistorial, progreso: renderProgreso, ajustes: renderAjustes })[current]();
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
  const fight = nextFight(), recs = [...journalRecs(), ...generalRecs()], jt = journalOn(t);
  el.innerHTML = `
    <h2 style="text-transform:capitalize">${fmtDay(t)}</h2>
    <div class="stats">
      <div class="stat"><b>${w.n}/${db.goal}</b><small>Sesiones esta semana</small></div>
      <div class="stat"><b>${fmtMin(w.min)}</b><small>Tiempo esta semana</small></div>
      <div class="stat"><b>${streak()}</b><small>Días seguidos entrenando</small></div>
      <div class="stat"><b>${lastW ? lastW.kg + ' kg' : '—'}</b><small>Último peso${lastW ? ' (' + fmtShort(lastW.date) + ')' : ''}</small></div>
      ${profileOk() ? (() => { const l = dayBudget(t).target - sum(foodsOn(t), 'kcal'); return `<div class="stat" data-goto="comida" style="cursor:pointer"><b>${Math.abs(l)}</b><small>${l >= 0 ? 'kcal restantes hoy' : 'kcal pasado hoy'}</small></div>`; })() : ''}
    </div>
    ${fight && fightStatus(fight).dW <= 14 ? fightCard(fight, { compact: true }) : ''}
    ${recs.length ? `<h3>Recomendaciones</h3><div class="card">${recsHtml(recs.slice(0, 4))}</div>` : ''}
    <h3>Diario de hoy</h3>
    ${jt ? journalItem(jt, { date: false }) : '<div class="card jempty"><span class="muted small">¿Cómo te sentiste hoy? Energía, sueño, molestias y lo que aprendiste.</span><button class="btn primary sm" id="j-open">Anotar</button></div>'}
    <h3>Hoy</h3>
    <div id="hoy-list">${todays.map(s => sessItem(s, { check: true })).join('') || '<div class="empty">Nada para hoy. Tocá + para registrar una sesión.</div>'}</div>
    <h3>Próximas planificadas</h3>
    <div id="next-list">${next.map(s => sessItem(s, { showDate: true, check: true })).join('') || '<div class="empty">No hay sesiones planificadas. Armá tu semana en Plan.</div>'}</div>
    <div class="list-actions" style="margin-top:12px">
      <button class="btn" id="btn-weight">Registrar peso</button>
    </div>`;
  bindSess(el);
  $('#btn-weight').onclick = openWeight;
  $$('[data-j]', el).forEach(x => x.onclick = () => openJournal(t));
  $('#j-open') && ($('#j-open').onclick = () => openJournal(t));
  $$('[data-goto]', el).forEach(b => b.onclick = () => show(b.dataset.goto));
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
let histType = '', histRange = '30', histMode = 'sesiones';
function renderHistorial() {
  const el = $('#view-historial');
  const from = histRange === 'all' ? '0000' : addDays(today(), -Number(histRange));
  const modeBar = `<div class="seg" style="margin-bottom:12px">${[['sesiones', 'Sesiones'], ['diario', 'Diario']].map(([v, l]) => `<button type="button" data-hm="${v}" class="${histMode === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const rangeSel = `<select id="h-range">${[['7', '7 días'], ['30', '30 días'], ['90', '90 días'], ['365', '1 año'], ['all', 'Todo']].map(([v, l]) => `<option value="${v}" ${v === histRange ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  if (histMode === 'diario') {
    const js = db.journal.filter(j => j.date >= from).sort((a, b) => b.date.localeCompare(a.date));
    const avg = k => { const v = js.filter(j => j[k]).map(j => j[k]); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : '—'; };
    el.innerHTML = `${modeBar}<div class="filters">${rangeSel}<button class="btn primary" id="j-new">+ Entrada</button></div>
      ${js.length ? `<p class="muted small">${js.length} entradas · promedio ⚡ ${avg('energy')} · 🙂 ${avg('mood')} · 🔥 ${avg('motivation')} · 😴 ${avg('sleep')} h</p>` : ''}
      ${js.map(j => journalItem(j)).join('') || '<div class="empty">Sin entradas en este período. Anotá cómo te sentís después de entrenar.</div>'}`;
    $$('[data-hm]', el).forEach(b => b.onclick = () => { histMode = b.dataset.hm; renderHistorial(); });
    $('#h-range').onchange = e => { histRange = e.target.value; renderHistorial(); };
    $('#j-new').onclick = () => openJournal(today());
    $$('[data-j]', el).forEach(x => x.onclick = () => openJournal(db.journal.find(j => j.id === x.dataset.j).date));
    return;
  }
  const ss = done().filter(s => s.date >= from && (!histType || s.type === histType)).sort((a, b) => sortSess(b, a));
  const min = ss.reduce((a, s) => a + s.duration, 0);
  el.innerHTML = `${modeBar}
    <div class="filters">
      <select id="h-type"><option value="">Todas las disciplinas</option>${db.types.map(t => `<option value="${t.id}" ${t.id === histType ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
      ${rangeSel}
    </div>
    <p class="muted small">${ss.length} sesiones · ${fmtMin(min)}</p>
    ${ss.map(s => sessItem(s, { showDate: true })).join('') || '<div class="empty">Sin sesiones registradas en este período.</div>'}`;
  bindSess(el);
  $('#h-type').onchange = e => { histType = e.target.value; renderHistorial(); };
  $$('[data-hm]', el).forEach(b => b.onclick = () => { histMode = b.dataset.hm; renderHistorial(); });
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

// ---------- COMIDA / CALORÍAS ----------
// MET aproximados (Compendium of Physical Activities) a RPE 5
const MET = { striking: 7.5, bjj: 7, wrestling: 7, sparring: 8.5, fisico: 5, cardio: 7, movilidad: 2.5 };
const ACTIVITY = [
  [1.2, 'Sedentario (oficina, poco movimiento)'],
  [1.375, 'Liviano (camino bastante)'],
  [1.55, 'Moderado (trabajo de pie)'],
  [1.725, 'Alto (trabajo físico pesado)'],
];
const RATES = [[0, 'Mantener peso'], [0.25, 'Bajar 0,25 kg/semana (suave)'], [0.5, 'Bajar 0,5 kg/semana (recomendado)'], [0.75, 'Bajar 0,75 kg/semana'], [1, 'Bajar 1 kg/semana (agresivo)']];
const KCAL_PER_KG = 7700;
const MEALS = ['desayuno', 'almuerzo', 'merienda', 'cena', 'snack'];
let foodDay = today();

function weightOn(date) {
  const ws = db.weights.filter(w => w.date <= date).sort((a, b) => a.date.localeCompare(b.date));
  return (ws.pop() || db.weights.slice().sort((a, b) => a.date.localeCompare(b.date))[0] || {}).kg;
}
function profileOk() { const p = db.profile; return p.sex && p.age && p.height && weightOn(today()); }
function bmr(kg) {
  const p = db.profile;
  return 10 * kg + 6.25 * p.height - 5 * p.age + (p.sex === 'm' ? 5 : -161);
}
function trainingKcal(date, kg) {
  return Math.round(done().filter(s => s.date === date).reduce((a, s) => {
    const met = MET[s.type] ?? 7;
    const eff = met * (0.7 + 0.06 * (s.rpe || 5));
    return a + Math.max(0, eff - 1) * kg * s.duration / 60;
  }, 0));
}
function dayBudget(date) {
  const kg = weightOn(date);
  const b = bmr(kg);
  const base = Math.round(b * (db.profile.activity || 1.2));
  const train = trainingKcal(date, kg);
  const deficit = Math.round((db.profile.rate || 0) * KCAL_PER_KG / 7);
  const floor = db.profile.sex === 'm' ? 1500 : 1200;
  const target = Math.max(Math.round(b), floor, base + train - deficit);
  return { kg, bmr: Math.round(b), base, train, deficit, tdee: base + train, target, capped: target > base + train - deficit };
}
const foodsOn = d => db.foods.filter(f => f.date === d);
const sum = (a, k) => a.reduce((x, f) => x + (Number(f[k]) || 0), 0);

function renderComida() {
  const el = $('#view-comida');
  const p = db.profile;
  const prof = `<details class="card" ${profileOk() ? '' : 'open'}><summary>Perfil y objetivo</summary>
    <form id="form-prof">
      <div class="row">
        <label>Sexo <select name="sex"><option value="">—</option><option value="m" ${p.sex === 'm' ? 'selected' : ''}>Hombre</option><option value="f" ${p.sex === 'f' ? 'selected' : ''}>Mujer</option></select></label>
        <label>Edad <input type="number" name="age" min="12" max="99" value="${p.age || ''}"></label>
      </div>
      <div class="row">
        <label>Altura (cm) <input type="number" name="height" min="120" max="230" value="${p.height || ''}"></label>
        <label>Peso actual (kg) <input type="number" name="kg" min="30" max="250" step="0.1" value="${weightOn(today()) || ''}"></label>
      </div>
      <label>Actividad fuera del entrenamiento <select name="activity">${ACTIVITY.map(([v, l]) => `<option value="${v}" ${Number(p.activity || 1.2) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="row">
        <label>Peso meta (kg) <input type="number" name="targetKg" min="30" max="250" step="0.1" value="${p.targetKg || ''}"></label>
        <label>Ritmo <select name="rate">${RATES.map(([v, l]) => `<option value="${v}" ${Number(p.rate ?? 0.5) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <p class="muted small" style="margin:0">Las calorías del entreno se suman solas cada día según las sesiones que marcás como hechas, así que no las cuentes en la actividad.</p>
      <button class="btn primary" type="submit">Guardar perfil</button>
    </form></details>`;

  if (!profileOk()) {
    el.innerHTML = `<div class="card"><b>Configurá tu perfil</b><p class="muted small">Con sexo, edad, altura y peso calculo tu gasto diario y tu objetivo de calorías.</p></div>${prof}`;
    bindProfile(el); return;
  }

  const d = foodDay, B = dayBudget(d), fs = foodsOn(d);
  const eaten = sum(fs, 'kcal'), prot = sum(fs, 'protein');
  const left = B.target - eaten;
  const protTarget = Math.round(B.kg * 2);
  const pct = Math.min(100, eaten / B.target * 100);

  // resumen 14 días
  const days = []; for (let i = 13; i >= 0; i--) days.push(addDays(today(), -i));
  const logged = days.filter(x => foodsOn(x).length);
  const real = logged.map(x => { const b = dayBudget(x); return { d: x, eaten: sum(foodsOn(x), 'kcal'), tdee: b.tdee }; });
  const avgDef = real.length ? Math.round(real.reduce((a, r) => a + (r.tdee - r.eaten), 0) / real.length) : 0;
  const totDef = real.reduce((a, r) => a + (r.tdee - r.eaten), 0);

  let eta = '';
  if (p.targetKg && p.rate > 0 && B.kg > p.targetKg) {
    const weeks = (B.kg - p.targetKg) / p.rate;
    const dt = addDays(today(), Math.round(weeks * 7));
    eta = `<div class="kc-row"><span>Meta ${p.targetKg} kg</span><span>${parse(dt).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' })} (~${Math.ceil(weeks)} semanas)</span></div>`;
  }

  el.innerHTML = `
    <div class="weekbar">
      <button class="btn" id="fd-prev">‹</button>
      <div class="lbl" style="text-transform:capitalize">${d === today() ? 'Hoy' : fmtDay(d)}</div>
      <button class="btn" id="fd-next">›</button>
    </div>
    <div class="card">
      <div class="kc-big"><b>${left >= 0 ? left : -left}</b><span class="muted">${left >= 0 ? 'kcal restantes' : 'kcal pasado del objetivo'}</span></div>
      <div class="prog"><div class="${left < 0 ? 'over' : ''}" style="width:${pct}%"></div></div>
      <div class="kc-row"><span>Consumido</span><span>${eaten} / ${B.target} kcal</span></div>
      <div class="kc-row"><span>Proteína</span><span>${prot} / ${protTarget} g</span></div>
      <h3>Cómo se calcula</h3>
      <div class="kc-row"><span>Metabolismo basal</span><span>${B.bmr} kcal</span></div>
      <div class="kc-row"><span>Gasto diario sin entrenar</span><span>${B.base} kcal</span></div>
      <div class="kc-row"><span>Entrenamiento del día</span><span>+${B.train} kcal</span></div>
      <div class="kc-row"><span>Déficit objetivo</span><span>−${B.deficit} kcal</span></div>
      ${eta}
      ${B.capped ? `<div class="warn">El objetivo quedó en el mínimo seguro (${B.target} kcal). Bajá el ritmo de déficit para no comer por debajo de tu metabolismo basal.</div>` : ''}
    </div>
    ${MEALS.map(m => { const mf = fs.filter(f => f.meal === m); return `<div class="card">
      <div class="meal-h"><b>${m}</b><span class="muted small">${sum(mf, 'kcal')} kcal</span></div>
      ${mf.map(f => `<div class="food" data-food="${f.id}"><span class="n">${esc(f.name)}</span><span class="k">${f.kcal} kcal${f.protein ? ' · ' + f.protein + ' g P' : ''}</span></div>`).join('')}
      <button class="add-day" data-meal="${m}" style="margin-top:6px">+ Agregar</button></div>`; }).join('')}
    <div class="card"><h3 style="margin-top:0">Últimos 14 días</h3>${kcalChart(days)}
      <div class="legend"><span><i style="background:#2ec27e"></i>Consumido (en déficit)</span><span><i style="background:#e63946"></i>Consumido (en superávit)</span><span><i style="background:#ffd43b"></i>Gasto estimado</span></div>
      <div class="kc-row" style="margin-top:10px"><span>Días registrados</span><span>${logged.length} de 14</span></div>
      <div class="kc-row"><span>Déficit promedio</span><span>${avgDef} kcal/día</span></div>
      <div class="kc-row"><span>Grasa estimada perdida</span><span>${(totDef / KCAL_PER_KG).toFixed(2)} kg</span></div>
    </div>
    ${prof}`;
  $('#fd-prev').onclick = () => { foodDay = addDays(foodDay, -1); renderComida(); };
  $('#fd-next').onclick = () => { foodDay = addDays(foodDay, 1); renderComida(); };
  $$('[data-meal]', el).forEach(b => b.onclick = () => openFood(null, { date: d, meal: b.dataset.meal }));
  $$('[data-food]', el).forEach(r => r.onclick = () => openFood(db.foods.find(f => f.id === r.dataset.food)));
  bindProfile(el);
}
function bindProfile(el) {
  const f = $('#form-prof', el);
  f.onsubmit = e => {
    e.preventDefault();
    db.profile = {
      sex: f.sex.value, age: Number(f.age.value) || null, height: Number(f.height.value) || null,
      activity: Number(f.activity.value), targetKg: Number(f.targetKg.value) || null, rate: Number(f.rate.value),
    };
    const kg = Number(f.kg.value);
    if (kg && kg !== weightOn(today())) {
      db.weights = db.weights.filter(w => w.date !== today());
      db.weights.push({ id: uid(), date: today(), kg });
    }
    save(); renderComida(); toast('Perfil guardado');
  };
}
function kcalChart(days) {
  const W = 600, H = 190, padL = 38, padB = 20, gap = 5;
  const bw = (W - padL - gap * (days.length - 1)) / days.length;
  const data = days.map(d => ({ d, eaten: sum(foodsOn(d), 'kcal'), tdee: dayBudget(d).tdee }));
  const max = Math.max(2000, ...data.map(x => Math.max(x.eaten, x.tdee))) * 1.05;
  const y = v => H - padB - v / max * (H - padB - 10);
  let out = `<text x="0" y="14" fill="#8f97a8" font-size="10">${Math.round(max)}</text><line x1="${padL}" x2="${W}" y1="${H - padB}" y2="${H - padB}" stroke="#2e333f"/>`;
  data.forEach((x, i) => {
    const X = padL + i * (bw + gap);
    if (x.eaten) out += `<rect x="${X}" y="${y(x.eaten)}" width="${bw}" height="${H - padB - y(x.eaten)}" fill="${x.eaten <= x.tdee ? '#2ec27e' : '#e63946'}" rx="2"><title>${fmtShort(x.d)}: ${x.eaten} kcal</title></rect>`;
    out += `<line x1="${X}" x2="${X + bw}" y1="${y(x.tdee)}" y2="${y(x.tdee)}" stroke="#ffd43b" stroke-width="2.5"><title>Gasto ${x.tdee}</title></line>`;
    if (i % 2 === 0) out += `<text x="${X + bw / 2}" y="${H - 4}" fill="#8f97a8" font-size="10" text-anchor="middle">${parse(x.d).getDate()}</text>`;
  });
  return svgWrap(W, H, out);
}

const dlgF = $('#dlg-food'), formF = $('#form-food');
let editingFood = null;
function guessMeal() { const h = new Date().getHours(); return h < 11 ? 'desayuno' : h < 15 ? 'almuerzo' : h < 19 ? 'merienda' : 'cena'; }
function recentFoods() {
  const m = new Map();
  db.foods.slice().reverse().forEach(f => { const k = f.name.toLowerCase(); if (!m.has(k)) m.set(k, { ...f, n: 0 }); m.get(k).n++; });
  return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 10);
}
function openFood(f, opts = {}) {
  editingFood = f;
  const rec = recentFoods();
  $('#food-list').innerHTML = rec.map(r => `<option value="${esc(r.name)}">`).join('');
  $('#food-chips').innerHTML = f ? '' : rec.map((r, i) => `<button type="button" class="chip" data-r="${i}">${esc(r.name)} · ${r.kcal}</button>`).join('');
  $$('#food-chips .chip').forEach(c => c.onclick = () => { const r = rec[c.dataset.r]; formF.name.value = r.name; formF.kcal.value = r.kcal; formF.protein.value = r.protein || ''; });
  formF.date.value = f ? f.date : (opts.date || today());
  formF.meal.value = f ? f.meal : (opts.meal || guessMeal());
  formF.name.value = f ? f.name : (opts.name || ''); formF.kcal.value = f ? f.kcal : (opts.kcal ?? ''); formF.protein.value = f && f.protein ? f.protein : (opts.protein || '');
  $('#food-title').textContent = f ? 'Editar comida' : 'Agregar comida';
  $('#food-ai-out').textContent = '';
  $('#food-ai').textContent = aiKey() ? '✦ Calcular kcal con IA' : '↗ Calcular kcal en ChatGPT';
  $('#food-delete').style.visibility = f ? 'visible' : 'hidden';
  dlgF.showModal();
}
formF.name.onchange = () => {
  const r = recentFoods().find(x => x.name.toLowerCase() === formF.name.value.trim().toLowerCase());
  if (r && !formF.kcal.value) { formF.kcal.value = r.kcal; formF.protein.value = r.protein || ''; }
};
formF.onsubmit = e => {
  e.preventDefault();
  const data = { date: formF.date.value, meal: formF.meal.value, name: formF.name.value.trim(), kcal: Math.round(Number(formF.kcal.value) || 0), protein: Math.round(Number(formF.protein.value) || 0) };
  if (editingFood) Object.assign(editingFood, data); else db.foods.push({ id: uid(), ...data });
  foodDay = data.date;
  save(); dlgF.close(); render(); toast('Comida guardada');
};
$('[data-close]', dlgF).onclick = () => dlgF.close();
async function aiEstimate(text) {
  const j = await aiFetch('chat/completions', { method: 'POST', body: JSON.stringify({ model: aiModel(), ...(aiProv() === 'openai' ? { response_format: { type: 'json_object' } } : {}), messages: [
    { role: 'system', content: 'Sos un nutricionista. Estimá calorías y proteína de lo que comió el usuario usando valores nutricionales estándar (alimentos argentinos comunes). Si falta la cantidad, asumí una porción típica e indicala en el detalle. Respondé SOLO un JSON: {"items":[{"alimento":"200 g pechuga de pollo cocida","kcal":330,"proteina":62}],"kcal":0,"proteina":0} con los totales sumados.' },
    { role: 'user', content: text },
  ] }) });
  const raw = j.choices?.[0]?.message?.content || '';
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('La IA no devolvió un cálculo válido');
  const r = JSON.parse(m[0]);
  const items = Array.isArray(r.items) ? r.items : [];
  const kcal = Math.round(Number(r.kcal) || items.reduce((a, i) => a + (Number(i.kcal) || 0), 0));
  const protein = Math.round(Number(r.proteina) || items.reduce((a, i) => a + (Number(i.proteina) || 0), 0));
  return { items, kcal, protein };
}
$('#food-ai').onclick = async () => {
  const out = $('#food-ai-out'), btn = $('#food-ai');
  const text = formF.name.value.trim();
  if (!text) { out.textContent = 'Escribí en "Alimento" qué comiste y cuánto (ej: 200 g pollo, 1 taza de arroz).'; formF.name.focus(); return; }
  if (!aiKey()) { chatgptAsk('Calculá kcal y proteína aproximadas, con desglose por ingrediente y total, de: ' + text, false); out.textContent = 'Se abrió ChatGPT. Copiá el total acá abajo.'; return; }
  btn.disabled = true; out.textContent = 'Calculando…';
  try {
    const r = await aiEstimate(text);
    formF.kcal.value = r.kcal; formF.protein.value = r.protein;
    out.innerHTML = r.items.map(i => `• ${esc(i.alimento)}: ${Math.round(i.kcal)} kcal · ${Math.round(i.proteina || 0)} g P`).join('<br>') + `<br><b style="color:var(--tx)">Total aprox: ${r.kcal} kcal · ${r.protein} g proteína</b>`;
  } catch (e) { out.textContent = e.message === 'Failed to fetch' ? 'No me pude conectar con ' + aiName() + '.' : e.message; }
  btn.disabled = false;
};
$('#food-delete').onclick = () => {
  if (!editingFood || !confirm('¿Borrar esta comida?')) return;
  db.foods = db.foods.filter(f => f !== editingFood); save(); dlgF.close(); render();
};

// ---------- IA (Gemini gratis u OpenAI) ----------
const AI_KEY = 'mma-openai-key', AI_MODEL = 'mma-openai-model';
const PROVIDERS = {
  gemini: { name: 'Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai/', fallback: 'gemini-2.5-flash' },
  openai: { name: 'OpenAI', base: 'https://api.openai.com/v1/', fallback: 'gpt-4o-mini' },
};
const OPENAI_PREFS = ['gpt-5-mini', 'gpt-4.1-mini', 'gpt-4o-mini', 'gpt-5', 'gpt-4.1', 'gpt-4o'];
const aiKey = () => localStorage.getItem(AI_KEY) || '';
const aiProv = () => aiKey().startsWith('AIza') ? 'gemini' : 'openai';
const aiName = () => PROVIDERS[aiProv()].name;
const aiModel = () => localStorage.getItem(AI_MODEL) || PROVIDERS[aiProv()].fallback;
let aiBusy = false;
const QUICK = [
  'Receta para la cena con lo que me queda hoy',
  'Desayuno alto en proteína y fácil',
  'Snack pre-entreno para dentro de 1 hora',
  'Armame las comidas de mañana para cumplir el déficit',
  '¿Cómo vengo con el déficit y la proteína esta semana?',
  'Calcular kcal de: ',
  'Tengo en la heladera: ',
];

function aiContext() {
  const t = today(), lines = [`Fecha: ${fmtDay(t)}.`];
  const p = db.profile;
  if (profileOk()) {
    const B = dayBudget(t), fs = foodsOn(t);
    lines.push(`Perfil: ${p.sex === 'm' ? 'hombre' : 'mujer'}, ${p.age} años, ${p.height} cm, ${B.kg} kg${p.targetKg ? `, peso meta ${p.targetKg} kg` : ''}, ritmo objetivo ${p.rate || 0} kg/semana.`);
    lines.push(`Hoy: objetivo ${B.target} kcal (basal ${B.bmr}, gasto sin entreno ${B.base}, entreno +${B.train}, déficit −${B.deficit}). Consumido ${sum(fs, 'kcal')} kcal y ${sum(fs, 'protein')} g de proteína (objetivo ${Math.round(B.kg * 2)} g). Restan ${B.target - sum(fs, 'kcal')} kcal.`);
    if (fs.length) lines.push('Comidas de hoy: ' + fs.map(f => `${f.meal}: ${f.name} (${f.kcal} kcal, ${f.protein || 0} g P)`).join('; ') + '.');
  } else lines.push('El usuario todavía no completó su perfil nutricional.');
  const wk = done().filter(s => s.date >= addDays(t, -7)).sort(sortSess);
  lines.push(wk.length ? 'Entrenos últimos 7 días: ' + wk.map(s => `${fmtShort(s.date)} ${typeOf(s.type).name} ${s.duration} min RPE ${s.rpe}${s.focus ? ' (' + s.focus + ')' : ''}`).join('; ') + '.' : 'Sin entrenos registrados en los últimos 7 días.');
  const next = db.sessions.filter(s => s.status === 'planificada' && s.date >= t).sort(sortSess).slice(0, 4);
  if (next.length) lines.push('Próximos entrenos planificados: ' + next.map(s => `${fmtShort(s.date)}${s.time ? ' ' + s.time : ''} ${typeOf(s.type).name} ${s.duration} min`).join('; ') + '.');
  const ws = db.weights.slice().sort((a, b) => a.date.localeCompare(b.date)).slice(-5);
  const evs = db.events.filter(e => e.date >= t).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  if (evs.length) lines.push('Próximos eventos: ' + evs.map(e => `${fmtShort(e.date)} ${EV_TYPES[e.type].name}${e.title ? ' "' + e.title + '"' : ''}${e.limitKg ? ' (límite ' + e.limitKg + ' kg, pesaje ' + (e.sameDay ? 'el mismo día' : 'el día anterior') + ')' : ''}`).join('; ') + '.');
  const nf = nextFight();
  if (nf) { const fs = fightStatus(nf); lines.push(`Pelea en ${fs.dF} días, pesaje en ${fs.dW} días${fs.has ? `; le faltan ${Math.max(0, fs.over)} kg (${Math.max(0, fs.pct).toFixed(1)}%)` : ''}. Fase actual: ${fightPhase(fs, nf)}.${fs.dW <= 7 ? ' Está en FIGHT WEEK: priorizá recomendaciones seguras de corte de peso (bajo residuo, sodio, glucógeno, rehidratación post-pesaje) y nunca diuréticos, laxantes ni deshidratación extrema.' : ''}`); }
  const jr = db.journal.filter(j => j.date >= addDays(t, -7)).sort((a, b) => a.date.localeCompare(b.date)).slice(-5);
  if (jr.length) lines.push('Diario de sensaciones (últimos días): ' + jr.map(j => `${fmtShort(j.date)}: ${[j.energy && 'energía ' + j.energy + '/5', j.mood && 'ánimo ' + j.mood + '/5', j.motivation && 'motivación ' + j.motivation + '/5', j.sleep && 'sueño ' + j.sleep + ' h', j.pain && 'molestia ' + (j.painZone || '') + ' ' + j.pain + '/10', j.text && '"' + j.text + '"', j.improve && 'a mejorar: ' + j.improve].filter(Boolean).join(', ')}`).join('; ') + '.');
  if (ws.length > 1) lines.push('Pesos recientes: ' + ws.map(w => `${fmtShort(w.date)} ${w.kg} kg`).join(', ') + '.');
  return lines.join('\n');
}
function chatgptAsk(q, ctx = true) {
  const prompt = (ctx ? `Sos mi coach de MMA y nutricionista deportivo. Respondé en español rioplatense, corto y práctico. Recetas con gramos, pasos cortos y total de kcal y proteína. Mis datos:\n${aiContext()}\n\n` : '') + q;
  navigator.clipboard?.writeText(prompt).catch(() => {});
  window.open('https://chatgpt.com/?q=' + encodeURIComponent(prompt), '_blank');
}
function aiSystem() {
  return `Sos un coach de MMA y nutricionista deportivo. Hablás en español rioplatense (voseo), directo y práctico, con respuestas cortas.
Usá los datos del usuario para personalizar todo. Priorizá proteína alta, comida real y fácil de conseguir en Argentina. Respetá el objetivo de calorías del día; no recomiendes bajar de su metabolismo basal ni cortes de peso peligrosos (deshidratación extrema, etc.). Si algo es médico, sugerí consultar a un profesional.
Cuando el usuario te pase alimentos con cantidades (o te pida calcular calorías), estimá kcal y proteína por ingrediente con valores nutricionales estándar (si no da cantidad, asumí una porción típica y aclaralo), mostrá el desglose en lista y el total, y agregá el bloque receta de abajo con el total.
Cuando des una receta: título, ingredientes con cantidades en gramos, pasos cortos y el total de kcal y proteína. Al final de CADA receta agregá un bloque exactamente así (una línea JSON):
\`\`\`receta
{"nombre":"...","kcal":123,"proteina":45,"comida":"desayuno|almuerzo|merienda|cena|snack"}
\`\`\`

Datos actuales del usuario:
${aiContext()}`;
}
async function aiFetch(path, opts = {}) {
  const r = await fetch(PROVIDERS[aiProv()].base + path, { ...opts, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + aiKey(), ...(opts.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = Array.isArray(j) ? j[0]?.error : j.error;
    const m = e?.message || r.statusText;
    if (r.status === 401 || r.status === 403 || /api key/i.test(m)) throw new Error('Clave inválida. Revisala en Ajustes.');
    if (r.status === 429) throw new Error(aiProv() === 'gemini'
      ? 'Llegaste al límite gratuito de Gemini por ahora. Esperá un minuto y probá de nuevo.'
      : 'OpenAI rechazó el pedido por límite o falta de saldo. Revisá Billing en platform.openai.com.');
    throw new Error(`Error de ${aiName()} (${r.status}): ${m}`);
  }
  return j;
}
async function pickModel() {
  const j = await aiFetch('models');
  const ids = (j.data || []).map(m => String(m.id).replace(/^models\//, ''));
  let m;
  if (aiProv() === 'gemini') {
    const ver = id => parseFloat((id.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1]) || 0;
    const ok = ids.filter(x => /^gemini-\d+(\.\d+)?-flash$/.test(x)).sort((a, b) => ver(b) - ver(a));
    m = ok[0] || (ids.includes('gemini-flash-latest') && 'gemini-flash-latest') || PROVIDERS.gemini.fallback;
  } else {
    m = OPENAI_PREFS.find(x => ids.includes(x)) || ids.find(x => /^gpt-/.test(x) && !/(audio|realtime|image|tts|transcribe|search)/.test(x)) || PROVIDERS.openai.fallback;
  }
  localStorage.setItem(AI_MODEL, m);
  return m;
}
async function aiSend(text) {
  if (aiBusy || !text.trim()) return;
  db.chat.push({ role: 'user', content: text.trim() });
  db.chat = db.chat.slice(-40); save();
  aiBusy = true; renderIA();
  try {
    const j = await aiFetch('chat/completions', { method: 'POST', body: JSON.stringify({ model: aiModel(), messages: [{ role: 'system', content: aiSystem() }, ...db.chat.filter(m => m.role !== 'error').slice(-12)] }) });
    db.chat.push({ role: 'assistant', content: j.choices?.[0]?.message?.content || '(sin respuesta)' });
  } catch (e) {
    db.chat.push({ role: 'error', content: e.message === 'Failed to fetch' ? 'No me pude conectar con ' + aiName() + '. Revisá tu conexión.' : e.message });
  }
  aiBusy = false; save();
  if (current === 'ia') renderIA();
}
function md(src) {
  const recipes = [];
  src = src.replace(/```receta\s*([\s\S]*?)```/g, (_, j) => { try { recipes.push(JSON.parse(j.trim())); return `\u0000R${recipes.length - 1}\u0000`; } catch { return ''; } });
  const inline = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>');
  let html = '', list = null;
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  for (const line of src.split('\n')) {
    let m;
    if ((m = line.match(/^\u0000R(\d+)\u0000$/))) { close(); const r = recipes[m[1]]; html += `<div class="recipe"><div><b>${esc(r.nombre)}</b><span class="muted small">${Math.round(r.kcal)} kcal · ${Math.round(r.proteina || 0)} g proteína</span></div><button class="btn sm primary" data-recipe='${esc(JSON.stringify(r))}'>Agregar</button></div>`; continue; }
    if ((m = line.match(/^#{1,4}\s+(.*)/))) { close(); html += `<h4>${inline(m[1])}</h4>`; continue; }
    if ((m = line.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; continue; }
    if ((m = line.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; continue; }
    close();
    if (line.trim()) html += `<p>${inline(line)}</p>`;
  }
  close();
  return html.replace(/\u0000R(\d+)\u0000/g, '');
}
function renderIA() {
  const el = $('#view-ia');
  if (!aiKey()) {
    el.innerHTML = `
    <div class="chips scroll">${QUICK.map((q, i) => `<button class="chip" data-q="${i}">${esc(q)}</button>`).join('')}</div>
    <div class="card"><b>Modo ChatGPT (gratis, sin clave)</b>
      <p class="muted small">Tu pregunta se abre en ChatGPT con tus calorías de hoy, tus entrenos y tu objetivo ya incluidos (también queda copiada por si hay que pegarla). Las kcal de las recetas las cargás a mano en Comida.</p>
      <p class="muted small">Para que responda acá adentro y cargue las recetas con un toque, pegá una clave gratis de Gemini en <a href="#" data-goto="ajustes" style="color:var(--acc2)">Ajustes</a>.</p></div>
    <div class="composer"><textarea id="ai-input" rows="1" placeholder="Escribí tu pregunta…"></textarea><button id="ai-send">↗</button></div>`;
    const inp = $('#ai-input');
    const ask = q => { if (q.trim()) chatgptAsk(q.trim()); };
    $('#ai-send').onclick = () => { ask(inp.value); inp.value = ''; };
    $$('[data-q]', el).forEach(b => b.onclick = () => { const q = QUICK[b.dataset.q]; if (q.endsWith(': ')) { inp.value = q; inp.focus(); } else ask(q); });
    $$('[data-goto]', el).forEach(b => b.onclick = e => { e.preventDefault(); show(b.dataset.goto); });
    return;
  }
  const draft = $('#ai-input')?.value || '';
  el.innerHTML = `
    <div class="chips scroll">${db.chat.length ? '<button class="chip" id="ai-clear">↺ Nueva conversación</button>' : ''}${QUICK.map((q, i) => `<button class="chip" data-q="${i}">${esc(q)}</button>`).join('')}</div>
    <div class="chat">${db.chat.length ? db.chat.map(m => m.role === 'user' ? `<div class="msg user">${esc(m.content)}</div>` : m.role === 'error' ? `<div class="msg err">${esc(m.content)}</div>` : `<div class="msg assistant">${md(m.content)}</div>`).join('') : '<div class="empty">Preguntame lo que quieras sobre tu dieta, recetas o entrenamiento. Ya conozco tus calorías de hoy y tus últimos entrenos.</div>'}
      ${aiBusy ? '<div class="typing">Pensando…</div>' : ''}</div>
    <div class="composer"><textarea id="ai-input" rows="1" placeholder="Escribí tu pregunta…">${esc(draft)}</textarea><button id="ai-send" ${aiBusy ? 'disabled' : ''}>➤</button></div>
`;
  const inp = $('#ai-input');
  const send = () => { const v = inp.value; inp.value = ''; aiSend(v); };
  $('#ai-send').onclick = send;
  inp.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); send(); } };
  $$('[data-q]', el).forEach(b => b.onclick = () => { const q = QUICK[b.dataset.q]; if (q.endsWith(': ')) { inp.value = q; inp.focus(); } else aiSend(q); });
  $$('[data-recipe]', el).forEach(b => b.onclick = () => { const r = JSON.parse(b.dataset.recipe); openFood(null, { date: today(), meal: MEALS.includes(r.comida) ? r.comida : guessMeal(), name: r.nombre, kcal: Math.round(r.kcal), protein: Math.round(r.proteina || 0) }); });
  $('#ai-clear') && ($('#ai-clear').onclick = () => { db.chat = []; save(); renderIA(); });
  if (db.chat.length || aiBusy) $('.composer', el).scrollIntoView({ block: 'end' });
}

// ---------- EVENTOS / FIGHT WEEK ----------
const EV_TYPES = {
  pelea: { name: 'Pelea', ic: '🥊' }, torneo: { name: 'Torneo', ic: '🏆' },
  seminario: { name: 'Seminario', ic: '📚' }, otro: { name: 'Evento', ic: '★' },
};
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const isFight = e => e.type === 'pelea' || e.type === 'torneo';
const weighDate = e => e.sameDay ? e.date : addDays(e.date, -1);
const evName = e => e.title || EV_TYPES[e.type]?.name || 'Evento';
const inDays = n => n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`;
let calMonth = today().slice(0, 7), calSel = today();

function nextFight() {
  const t = today();
  return db.events.filter(e => isFight(e) && e.date >= t).sort((a, b) => a.date.localeCompare(b.date))[0];
}
function fightStatus(e) {
  const t = today(), wd = weighDate(e);
  const dW = daysBetween(t, wd), dF = daysBetween(t, e.date);
  const kg = weightOn(t), lim = Number(e.limitKg) || 0;
  const has = !!(kg && lim);
  const over = has ? Math.round((kg - lim) * 10) / 10 : 0;
  const pct = has ? over / lim * 100 : 0;
  const okPct = e.sameDay ? 1.5 : 3, modPct = e.sameDay ? 3 : 5;
  const arrive = lim ? Math.round(lim * (1 + okPct / 100) * 10) / 10 : 0;
  let level = 'ok', rate = 0;
  if (has && over > 0) {
    if (dW <= 7) level = pct <= okPct ? 'ok' : pct <= modPct ? 'mod' : 'alto';
    else {
      const weeks = (dW - 7) / 7, need = Math.max(0, kg - arrive);
      rate = need / weeks;
      const r = rate / kg * 100, ord = ['ok', 'mod', 'alto'];
      const byRate = need === 0 || r <= 1 ? 'ok' : r <= 1.5 ? 'mod' : 'alto';
      const byPct = pct <= okPct ? 'ok' : pct <= modPct ? 'mod' : 'alto';
      level = ord[Math.min(ord.indexOf(byRate), ord.indexOf(byPct))];
    }
    if (pct > 8 && dW <= 21) level = 'alto';
  }
  return { wd, dW, dF, kg, lim, has, over, pct, okPct, arrive, rate, level };
}
const LEVEL_TXT = {
  ok: ['ok', 'Vas bien: lo que te falta se puede bajar sin deshidratarte.'],
  mod: ['warn', 'Corte exigente: hacelo con tu entrenador y sin métodos extremos.'],
  alto: ['bad', 'Corte riesgoso para tu salud y tu rendimiento. Hablalo con tu coach o un médico y considerá subir de categoría o pedir catchweight.'],
};
function fightPhase(s, e) {
  if (s.dF === 0) return 'Día de pelea';
  if (s.dW === 0) return 'Día del pesaje';
  if (s.dW === 1) return 'Día previo al pesaje';
  if (s.dW <= 4) return 'Bajo residuo y sodio';
  if (s.dW <= 7) return 'Fight week · puesta a punto';
  return s.dF <= 13 ? 'Campamento · descarga' : 'Campamento';
}
function fightRecs(e, s = fightStatus(e)) {
  const R = [], kg = s.kg || 75, L = (kg * 0.04).toFixed(1);
  const needCut = s.has && s.over > 0;
  if (s.dF < 0) return R;
  if (s.dF === 0) {
    if (e.sameDay) R.push(['⚖️', 'Pesate al despertar después de ir al baño. Apenas des el peso, tomá 500-750 ml de bebida con electrolitos en sorbos y comé carbohidratos livianos.']);
    R.push(['🍽', 'Desayuno conocido 3-4 h antes: carbohidrato + algo de proteína (ej: arroz o pan blanco con huevo, avena con banana). Nada nuevo.']);
    R.push(['🍌', 'Snack chico 60-90 min antes: banana, pan con miel o una barrita que ya conozcas.']);
    R.push(['💧', 'Sorbos de agua o electrolitos durante el día; no te llenes antes de pelear.']);
    R.push(['🔥', 'Entrada en calor completa y confiá en tu preparación.']);
    return R;
  }
  if (s.dW === 0) {
    R.push(['⚖️', 'Pesate al despertar, después de ir al baño, antes de comer o tomar algo.']);
    R.push(['💧', `Después del pesaje: 1-1,5 L de suero oral o bebida con electrolitos en la primera hora, en sorbos. Después seguí hasta reponer 1,5 L por cada kg que bajaste.`]);
    R.push(['🍚', `Carbohidratos hasta la pelea: ${Math.round(5 * (s.lim || kg))}-${Math.round(8 * (s.lim || kg))} g repartidos cada 2-3 h (arroz, fideos, papa, pan blanco, banana, miel). Poca fibra y poca grasa.`]);
    R.push(['🧂', 'Poné sal en las comidas para retener el líquido que tomás.']);
    R.push(['🚫', 'Nada de atracones ni comidas nuevas: comé de a poco y lo que ya conocés.']);
    return R;
  }
  if (s.dW === 1) {
    R.push(['🍽', 'Comidas chicas, livianas y de poco volumen (huevos, pollo, arroz blanco, yogur). Evitá fibra y comida pesada.']);
    if (!needCut) R.push(['💧', `Ya estás en peso: tomá agua normal (~${L} L) y no cortes nada.`]);
    else if (s.pct <= 1) R.push(['💧', 'Te falta poco: podés tomar menos agua a la tarde y a la noche, en sorbos. Durmiendo se bajan 0,5-1 kg.']);
    else R.push(['⚠️', `Te faltan ${s.over} kg (${s.pct.toFixed(1)}%). Si hace falta sacar agua (transpirar, baño caliente), hacelo solo con tu coach presente y controlando cómo te sentís. Nunca diuréticos, laxantes ni vómitos.`]);
    R.push(['🥋', 'Entreno: shadow suelto o drills livianos 15-20 min. Nada que te canse.']);
    R.push(['⚖️', 'Pesate a la mañana y a la noche para saber cuánto bajás durmiendo.']);
    return R;
  }
  if (s.dW <= 4) {
    if (needCut && s.pct > 1) R.push(['🥗', 'Dieta de bajo residuo: arroz blanco, pan blanco, pollo, huevos, pescado, yogur. Evitá verduras crudas, legumbres, integrales y frutas con cáscara. Saca 1-2% del peso del intestino.']);
    if (needCut && s.pct > 2.5) R.push(['🍚', 'Bajá los carbohidratos a ~50 g por día hasta el pesaje: vacía el glucógeno y el agua que retiene.']);
    R.push(['🧂', 'Sal: no le agregues y evitá fiambres, snacks, salsas y comida procesada.']);
    R.push(['💧', `Seguí tomando agua normal (~${L} L por día). Cortar el agua desde ahora es peligroso y te hace rendir peor.`]);
    R.push(['🥋', 'Entreno: 20-30 min suave para mantener timing y velocidad (pads livianos, shadow). Sin sparring.']);
    return R;
  }
  if (s.dW <= 7) {
    R.push(['🥋', 'Entreno: técnica, pads livianos y shadow, 30-45 min con RPE 6 o menos. El último sparring duro ya quedó atrás.']);
    R.push(['💧', `Agua normal: ~${L} L por día.`]);
    R.push(['🍗', `Proteína alta (~${Math.round(kg * 2)} g) y un déficit chico. ${needCut && s.pct > 1 ? 'Empezá a bajar la fibra en la cena.' : 'Comé normal y limpio.'}`]);
    R.push(['😴', 'Dormí 8 h o más: es lo que más te recupera esta semana.']);
    R.push(['⚖️', 'Pesate todos los días al despertar para ver la tendencia.']);
    return R;
  }
  if (needCut) R.push(['📉', `Te faltan ${s.over} kg. Llegá a fight week con ${s.arrive} kg o menos bajando ~${s.rate.toFixed(2)} kg por semana con déficit (Comida → ritmo).`]);
  else if (s.has) R.push(['✅', `Estás ${Math.abs(s.over)} kg abajo del límite: mantené el peso y enfocate en rendir.`]);
  else if (!s.lim) R.push(['⚖️', 'Cargá el límite de tu categoría en el evento para calcular el corte.']);
  else R.push(['⚖️', 'Registrá tu peso para calcular cuánto te falta.']);
  R.push(['🥋', s.dF <= 13 ? 'Descarga: último sparring duro unos 7-10 días antes de la pelea; después bajá el volumen.' : 'Campamento: es momento de sparring, rounds duros y trabajo específico de pelea.']);
  R.push(['🍗', `Proteína ~${Math.round(kg * 2)} g por día y nada de dietas extremas: el peso se baja de a poco.`]);
  return R;
}
function fightTimeline(e) {
  const wd = weighDate(e), rows = [];
  for (let d = addDays(wd, -7); d <= e.date; d = addDays(d, 1)) {
    const s = { dW: daysBetween(d, wd), dF: daysBetween(d, e.date) };
    rows.push(`<div class="tl ${d === today() ? 'now' : d < today() ? 'past' : ''}"><span>${fmtShort(d)}</span><b>${fightPhase(s, e)}</b><small>${s.dF === 0 ? '🥊' : s.dW === 0 ? '⚖️' : 'D-' + s.dF}</small></div>`);
  }
  return rows.join('');
}
function recsHtml(R) { return `<div class="recs">${R.map(([ic, t]) => `<div class="rec"><span>${ic}</span><p>${esc(t)}</p></div>`).join('')}</div>`; }
function fightCard(e, { compact = false } = {}) {
  const s = fightStatus(e), [cls, txt] = LEVEL_TXT[s.level];
  const R = fightRecs(e, s);
  const week = s.dW <= 7;
  return `<div class="card fight ${week ? 'week' : ''}">
    <div class="fight-h"><div><small>${week ? '🔥 FIGHT WEEK' : '🥊 PRÓXIMA PELEA'}</small><b>${esc(evName(e))}</b><span class="muted small">${fmtDay(e.date)}${e.time ? ' · ' + e.time : ''}</span></div>
      <div class="count"><b>${s.dF}</b><small>${s.dF === 1 ? 'día' : 'días'}</small></div></div>
    <div class="kc-row"><span>Pesaje</span><span>${s.wd === e.date ? 'mismo día' : fmtShort(s.wd)} (${inDays(s.dW)})</span></div>
    ${s.lim ? `<div class="kc-row"><span>Límite</span><span>${s.lim} kg</span></div>` : ''}
    ${s.has && s.dW >= 0 ? `<div class="kc-row"><span>Peso actual</span><span>${s.kg} kg · ${s.over > 0 ? `faltan <b>${s.over} kg</b> (${s.pct.toFixed(1)}%)` : 'en peso ✓'}</span></div>
      ${s.over > 0 ? `<div class="lvl ${cls}">${txt}</div>` : ''}` : ''}
    ${compact ? `<h4 class="rec-h">Hoy: ${fightPhase(s, e)}</h4>${recsHtml(R.slice(0, 3))}<button class="btn sm" data-goto="eventos" style="margin-top:8px">Ver plan completo</button>`
      : `<h4 class="rec-h">Recomendaciones de hoy · ${fightPhase(s, e)}</h4>${recsHtml(R)}
      ${week || s.dW <= 10 ? `<h4 class="rec-h">Plan de la semana</h4>${fightTimeline(e)}` : `<details style="margin-top:10px"><summary class="muted small">Ver plan de fight week</summary>${fightTimeline(e)}</details>`}
      <p class="muted small" style="margin-bottom:0">Son pautas generales. Si cortás más de 5% del peso, hacelo con un profesional.</p>`}
  </div>`;
}

function generalRecs() {
  const R = [], t = today();
  const lastW = db.weights.slice().sort((a, b) => a.date.localeCompare(b.date)).pop();
  if (!lastW) R.push(['⚖️', 'Registrá tu peso para que te calcule calorías y cortes.']);
  else if (daysBetween(lastW.date, t) >= 7) R.push(['⚖️', `Hace ${daysBetween(lastW.date, t)} días que no registrás tu peso.`]);
  const cur = weekStats(weekStart(t)), prev = [1, 2, 3].map(i => weekStats(addDays(weekStart(t), -7 * i)).load).filter(x => x > 0);
  const avg = prev.length >= 2 ? prev.reduce((a, b) => a + b, 0) / prev.length : 0;
  if (avg > 0 && cur.load > avg * 1.3) R.push(['📈', `Tu carga de esta semana va ${Math.round((cur.load / avg - 1) * 100)}% arriba de tu promedio: bajá la intensidad o metete un día técnico.`]);
  const st = streak();
  if (st >= 6) R.push(['😴', `Llevás ${st} días seguidos entrenando: tomate un día de descanso o movilidad.`]);
  const last3 = done().sort(sortSess).slice(-3);
  if (last3.length === 3 && last3.every(s => s.rpe >= 8)) R.push(['🔋', `Tus últimas 3 sesiones fueron muy intensas (RPE ${last3.map(s => s.rpe).join(', ')}): priorizá dormir y una sesión liviana.`]);
  if (profileOk()) {
    const B = dayBudget(t), fs = foodsOn(t), k = sum(fs, 'kcal'), p = sum(fs, 'protein'), pt = Math.round(B.kg * 2);
    if (k > B.target) R.push(['🍽', `Hoy te pasaste ${k - B.target} kcal del objetivo: compensá un poco mañana, sin saltear comidas.`]);
    else if (new Date().getHours() >= 15 && p < pt * 0.6) R.push(['🍗', `Te faltan ${pt - p} g de proteína hoy: sumá pollo, huevos, atún, carne magra o yogur.`]);
  } else R.push(['📝', 'Completá tu perfil en Comida para recibir recomendaciones de calorías.']);
  if (!db.sessions.some(s => s.status === 'planificada' && s.date >= t && s.date <= addDays(t, 7))) R.push(['🗓', 'No tenés entrenos planificados para los próximos 7 días: armá tu semana en Plan.']);
  const ev = db.events.filter(e => !isFight(e) && e.date >= t && e.date <= addDays(t, 14)).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (ev) R.push([EV_TYPES[ev.type].ic, `${evName(ev)} ${inDays(daysBetween(t, ev.date))}.`]);
  return R;
}

function renderEventos() {
  const el = $('#view-eventos'), t = today();
  const [y, m] = calMonth.split('-').map(Number);
  const last = iso(new Date(y, m, 0));
  const days = [];
  for (let d = weekStart(calMonth + '-01'); d <= last || (parse(d).getDay() + 6) % 7 !== 0; d = addDays(d, 1)) days.push(d);
  const evOn = d => db.events.filter(e => e.date === d);
  const weighOn = d => db.events.filter(e => isFight(e) && !e.sameDay && weighDate(e) === d);
  const cell = d => {
    const ss = db.sessions.filter(s => s.date === d);
    const ics = evOn(d).map(e => EV_TYPES[e.type].ic).concat(weighOn(d).map(() => '⚖️')).slice(0, 2).join('');
    return `<button class="cd ${d.slice(0, 7) === calMonth ? '' : 'out'} ${d === t ? 'today' : ''} ${d === calSel ? 'sel' : ''}" data-d="${d}">
      <span>${parse(d).getDate()}</span><i>${ics}</i><em>${ss.slice(0, 3).map(s => `<u style="background:${typeOf(s.type).color};opacity:${s.status === 'hecha' ? 1 : .45}"></u>`).join('')}</em></button>`;
  };
  const selEv = evOn(calSel), selW = weighOn(calSel), selS = db.sessions.filter(s => s.date === calSel).sort(sortSess);
  const evItem = e => `<div class="sess ev" data-ev="${e.id}"><div class="ev-ic">${EV_TYPES[e.type].ic}</div><div class="info"><div class="t">${esc(evName(e))}</div><div class="m">${esc([EV_TYPES[e.type].name, e.time, e.limitKg ? e.limitKg + ' kg' : '', e.notes].filter(Boolean).join(' · '))}</div></div></div>`;
  const up = db.events.filter(e => e.date >= t).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  const f = nextFight();
  el.innerHTML = `
    ${f ? fightCard(f) : `<div class="card"><b>🥊 Fight Week</b><p class="muted small" style="margin-bottom:8px">Cargá tu próxima pelea con la fecha del pesaje y el límite de tu categoría. La última semana te arma el plan día por día con recomendaciones de entreno, comida, agua y sodio.</p><button class="btn primary sm" id="add-fight">+ Cargar pelea</button></div>`}
    <div class="weekbar"><button class="btn" id="cal-prev">‹</button><div class="lbl">${(m => m[0].toUpperCase() + m.slice(1))(parse(calMonth + '-01').toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }))}</div><button class="btn" id="cal-next">›</button></div>
    <div class="cal">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => `<div class="cw">${d}</div>`).join('')}${days.map(cell).join('')}</div>
    <div class="day-h" style="margin:14px 0 8px"><b style="text-transform:capitalize">${fmtDay(calSel)}</b><span class="list-actions"><button class="btn sm" id="add-ev">+ Evento</button><button class="btn sm" id="add-ss">+ Sesión</button></span></div>
    ${selEv.map(evItem).join('')}${selW.map(e => `<div class="sess ev" data-ev="${e.id}"><div class="ev-ic">⚖️</div><div class="info"><div class="t">Pesaje · ${esc(evName(e))}</div><div class="m">${e.limitKg ? 'Límite ' + e.limitKg + ' kg' : ''}</div></div></div>`).join('')}
    ${selS.map(s => sessItem(s, { check: true })).join('')}
    ${!selEv.length && !selW.length && !selS.length ? '<div class="empty">Nada este día.</div>' : ''}
    <h3>Próximos eventos</h3>
    ${up.map(e => `<div class="sess ev" data-ev="${e.id}"><div class="ev-ic">${EV_TYPES[e.type].ic}</div><div class="info"><div class="t">${esc(evName(e))}</div><div class="m">${fmtDay(e.date)}${e.time ? ' · ' + e.time : ''}</div></div><span class="badge plan">${inDays(daysBetween(t, e.date))}</span></div>`).join('') || '<div class="empty">No tenés eventos cargados. Tocá + para agregar uno.</div>'}`;
  bindSess(el);
  $$('[data-ev]', el).forEach(x => x.onclick = () => openEvent(db.events.find(e => e.id === x.dataset.ev)));
  $$('[data-d]', el).forEach(b => b.onclick = () => { calSel = b.dataset.d; calMonth = calSel.slice(0, 7); renderEventos(); });
  const mv = n => { const d = parse(calMonth + '-01'); d.setMonth(d.getMonth() + n); calMonth = iso(d).slice(0, 7); renderEventos(); };
  $('#cal-prev').onclick = () => mv(-1); $('#cal-next').onclick = () => mv(1);
  $('#add-ev').onclick = () => openEvent(null, { date: calSel });
  $('#add-ss').onclick = () => openSession(null, { date: calSel, status: calSel >= t ? 'planificada' : 'hecha' });
  $('#add-fight') && ($('#add-fight').onclick = () => openEvent(null, { type: 'pelea', date: calSel > t ? calSel : addDays(t, 28) }));
}

const dlgE = $('#dlg-event'), formE = $('#form-event');
let editingEv = null;
const syncEvForm = () => $('.only-fight', formE).style.display = isFight({ type: formE.type.value }) ? '' : 'none';
formE.type.onchange = syncEvForm;
function openEvent(e, opts = {}) {
  editingEv = e || null;
  const v = e || { type: opts.type || 'pelea', title: '', date: opts.date || today(), time: '', limitKg: '', sameDay: false, notes: '' };
  formE.type.value = v.type; formE.title.value = v.title || ''; formE.date.value = v.date; formE.time.value = v.time || '';
  formE.limitKg.value = v.limitKg || ''; formE.weigh.value = v.sameDay ? 'mismo' : 'antes'; formE.notes.value = v.notes || '';
  $('#ev-title').textContent = e ? 'Editar evento' : 'Nuevo evento';
  $('#ev-delete').style.visibility = e ? 'visible' : 'hidden';
  syncEvForm(); dlgE.showModal();
}
formE.onsubmit = ev => {
  ev.preventDefault();
  const fight = isFight({ type: formE.type.value });
  const data = { type: formE.type.value, title: formE.title.value.trim(), date: formE.date.value, time: formE.time.value,
    limitKg: fight ? Number(formE.limitKg.value) || '' : '', sameDay: fight && formE.weigh.value === 'mismo', notes: formE.notes.value.trim() };
  if (editingEv) Object.assign(editingEv, data); else db.events.push({ id: uid(), ...data });
  calSel = data.date; calMonth = data.date.slice(0, 7);
  save(); dlgE.close(); render(); toast('Evento guardado');
};
$('[data-close]', dlgE).onclick = () => dlgE.close();
$('#ev-delete').onclick = () => {
  if (!editingEv || !confirm('¿Borrar este evento?')) return;
  db.events = db.events.filter(e => e !== editingEv); save(); dlgE.close(); render(); toast('Evento borrado');
};

// ---------- DIARIO ----------
const RATE_KEYS = [['energy', 'Energía', '⚡'], ['mood', 'Ánimo', '🙂'], ['motivation', 'Motivación', '🔥']];
const journalOn = d => db.journal.find(j => j.date === d);
function journalChips(j) {
  return `<div class="jchips">${RATE_KEYS.filter(([k]) => j[k]).map(([k, n, ic]) => `<span title="${n}">${ic} ${j[k]}/5</span>`).join('')}${j.sleep ? `<span>😴 ${j.sleep} h</span>` : ''}${j.pain ? `<span class="${j.pain >= 5 ? 'bad' : ''}">🩹 ${esc(j.painZone || 'molestia')} ${j.pain}/10</span>` : ''}</div>`;
}
function journalItem(j, { date = true } = {}) {
  const ss = done().filter(s => s.date === j.date).map(s => typeOf(s.type).name);
  return `<div class="card jentry" data-j="${j.id}">${date ? `<div class="meal-h"><b>${fmtDay(j.date)}</b><span class="muted small">${esc(ss.join(', '))}</span></div>` : ''}
    ${journalChips(j)}
    ${j.text ? `<p>${esc(j.text)}</p>` : ''}${j.learned ? `<p><span class="muted">Aprendí:</span> ${esc(j.learned)}</p>` : ''}${j.improve ? `<p><span class="muted">A mejorar:</span> ${esc(j.improve)}</p>` : ''}</div>`;
}
function journalRecs() {
  const R = [], t = today();
  const recent = db.journal.filter(j => j.date >= addDays(t, -1)).sort((a, b) => b.date.localeCompare(a.date));
  const j = recent[0];
  if (j) {
    if (j.sleep && j.sleep < 6) R.push(['😴', `Dormiste ${j.sleep} h: hoy bajá la intensidad y tratá de acostarte más temprano.`]);
    if (j.energy && j.energy <= 2) R.push(['🔋', 'Anotaste energía baja: hacé una sesión técnica o liviana en vez de sparring.']);
    if (j.pain >= 5) R.push(['🩹', `Molestia fuerte${j.painZone ? ' en ' + j.painZone : ''} (${j.pain}/10): no cargues esa zona y si sigue o empeora consultá a un médico o kinesiólogo.`]);
  }
  const last3 = db.journal.filter(x => x.date >= addDays(t, -7)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  if (last3.length === 3) {
    const zone = (last3[0].painZone || '').trim().toLowerCase();
    if (zone && last3.every(x => x.pain >= 3 && (x.painZone || '').trim().toLowerCase() === zone) && !(j && j.pain >= 5)) R.push(['🩹', `Hace 3 entradas que anotás molestia en ${last3[0].painZone}: conviene hacerla ver antes de que sea lesión.`]);
    if (last3.every(x => (x.motivation && x.motivation <= 2) || (x.mood && x.mood <= 2))) R.push(['🧠', 'Venís con el ánimo o la motivación bajos: probá variar el entreno, entrenar con alguien o tomarte un día libre.']);
  }
  return R;
}

const dlgJ = $('#dlg-journal'), formJ = $('#form-journal');
let editingJ = null, jRates = {};
function setRates() { $$('.rate', formJ).forEach(r => $$('button', r).forEach(b => b.classList.toggle('on', Number(b.dataset.v) === jRates[r.dataset.k]))); }
$$('.rate', formJ).forEach(r => {
  r.innerHTML = [1, 2, 3, 4, 5].map(v => `<button type="button" data-v="${v}">${v}</button>`).join('');
  $$('button', r).forEach(b => b.onclick = () => { const v = Number(b.dataset.v); jRates[r.dataset.k] = jRates[r.dataset.k] === v ? 0 : v; setRates(); });
});
formJ.pain.oninput = () => $('#pain-out').textContent = formJ.pain.value;
function openJournal(date = today()) {
  const j = journalOn(date);
  editingJ = j || null;
  jRates = { energy: j?.energy || 0, mood: j?.mood || 0, motivation: j?.motivation || 0 };
  formJ.date.value = date; formJ.sleep.value = j?.sleep || ''; formJ.pain.value = j?.pain || 0; formJ.painZone.value = j?.painZone || '';
  formJ.text.value = j?.text || ''; formJ.learned.value = j?.learned || ''; formJ.improve.value = j?.improve || '';
  $('#pain-out').textContent = formJ.pain.value;
  $('#j-delete').style.visibility = j ? 'visible' : 'hidden';
  setRates(); dlgJ.showModal();
}
formJ.date.onchange = () => { const d = formJ.date.value; if (d && journalOn(d) !== editingJ) { dlgJ.close(); openJournal(d); } };
formJ.onsubmit = e => {
  e.preventDefault();
  const data = { date: formJ.date.value, ...jRates, sleep: Number(formJ.sleep.value) || '', pain: Number(formJ.pain.value) || 0, painZone: formJ.painZone.value.trim(),
    text: formJ.text.value.trim(), learned: formJ.learned.value.trim(), improve: formJ.improve.value.trim() };
  const other = journalOn(data.date);
  if (other && other !== editingJ) db.journal = db.journal.filter(x => x !== other);
  if (editingJ) Object.assign(editingJ, data); else db.journal.push({ id: uid(), ...data });
  save(); dlgJ.close(); render(); toast('Diario guardado');
};
$('[data-close]', dlgJ).onclick = () => dlgJ.close();
$('#j-delete').onclick = () => {
  if (!editingJ || !confirm('¿Borrar esta entrada del diario?')) return;
  db.journal = db.journal.filter(x => x !== editingJ); save(); dlgJ.close(); render(); toast('Entrada borrada');
};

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
    <div class="card"><h3 style="margin-top:0">IA</h3>
      <p class="muted small">${aiKey() ? `Conectada a ${aiName()} · modelo <b>${esc(aiModel())}</b>` : '<b>Gratis:</b> entrá a <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" style="color:var(--acc2)">aistudio.google.com/apikey</a>, tocá "Create API key" y pegala acá (empieza con AIza). También acepta claves de OpenAI (sk-…), que son pagas. Queda guardada solo en este dispositivo y no se incluye en el backup.'}</p>
      ${aiKey() ? '<div class="list-actions"><button class="btn sm" id="ai-test">Probar conexión</button><button class="btn sm danger" id="ai-del">Quitar clave</button></div>'
        : '<div class="list-actions"><input type="password" id="ai-key" placeholder="AIza… o sk-…" autocomplete="off" style="flex:1"><button class="btn primary" id="ai-save">Guardar</button></div>'}</div>
    <div class="card"><h3 style="margin-top:0">Backup</h3>
      <p class="muted small">Los datos se guardan solo en este dispositivo/navegador. Exportá un backup para pasarlos a otro celu o no perderlos.</p>
      <div class="list-actions">
        <button class="btn primary" id="exp">Exportar backup</button>
        <label class="btn" style="flex-direction:row;color:var(--tx);cursor:pointer">Importar backup<input type="file" id="imp" accept="application/json,.json" hidden></label>
        <button class="btn danger" id="wipe">Borrar todo</button>
      </div></div>
    <p class="muted small" style="text-align:center">Tip: en el celu, abrí el menú del navegador → "Agregar a pantalla de inicio" para usarla como app.</p>`;
  if ($('#ai-save')) $('#ai-save').onclick = async () => {
    const k = $('#ai-key').value.trim();
    if (!k) return;
    localStorage.setItem(AI_KEY, k); localStorage.removeItem(AI_MODEL); toast('Verificando clave…');
    try { const m = await pickModel(); toast('IA conectada (' + m + ')'); }
    catch (e) { localStorage.removeItem(AI_KEY); toast(e.message === 'Failed to fetch' ? 'Sin conexión con la IA' : e.message); }
    renderAjustes();
  };
  if ($('#ai-test')) $('#ai-test').onclick = async () => { try { const m = await pickModel(); toast('Funciona · ' + m); renderAjustes(); } catch (e) { toast(e.message); } };
  if ($('#ai-del')) $('#ai-del').onclick = () => { localStorage.removeItem(AI_KEY); localStorage.removeItem(AI_MODEL); renderAjustes(); toast('Clave quitada'); };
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
      db = { types: DEFAULT_TYPES, weights: [], goal: 5, foods: [], profile: {}, chat: [], events: [], journal: [], ...d }; save(); toast('Backup importado'); renderAjustes();
    } catch { toast('Archivo inválido'); }
  };
  $('#wipe').onclick = () => {
    if (!confirm('¿Borrar TODAS las sesiones, pesos, comidas, eventos y el diario? No se puede deshacer.')) return;
    db = { sessions: [], weights: [], foods: [], chat: [], events: [], journal: [], types: db.types, goal: db.goal, profile: db.profile }; save(); renderAjustes(); toast('Datos borrados');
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
$('#fab').onclick = () => current === 'eventos' ? openEvent(null, { date: calSel }) : current === 'comida' ? openFood(null, { date: foodDay }) : openSession(null, current === 'plan' ? { date: today() > planWeek && today() <= addDays(planWeek, 6) ? today() : planWeek, status: 'planificada' } : {});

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
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
render();
