/* UI core: helpers, units, charts, binding, actions. Views live in views.js. */
const L = window.Logic;
const D = Store.data;
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r1 = x => Math.round(x * 10) / 10;
const pad2 = n => String(n).padStart(2, '0');
const clone = x => JSON.parse(JSON.stringify(x));
const fmtDay = s => L.parseD(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const fmtShort = s => L.parseD(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const nowTime = () => { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const P = () => D.profile || {};
const scale = () => P().boulderScale || 'V';
const U = {
  lb: () => P().units === 'lb',
  u: () => U.lb() ? 'lb' : 'kg',
  w: kg => kg == null || kg === '' || isNaN(kg) ? '' : U.lb() ? r1(+kg * 2.20462) : r1(+kg),
  toKg: v => v === '' || v == null || isNaN(v) ? null : Math.round((U.lb() ? +v / 2.20462 : +v) * 100) / 100
};
const RPE_LABEL = ['Rest', 'Very easy', 'Easy', 'Moderate', 'Somewhat hard', 'Hard', 'Hard+', 'Very hard', 'Very hard+', 'Near max', 'Maximal'];

const ui = { tab: 'today', day: null, weekWs: null, draft: null, sheet: null, open: {}, toast: null, status: { mode: 'starting' }, dirty: false,
  prog: { period: '84', io: 'all', disc: 'all', test: 'maxhang', pct: false }, rev: { view: 'week', ws: null, blockId: null }, draftChanged: false };

/* ---------- small components ---------- */
const btn = (label, act, data = {}, cls = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>${label}</button>`;
const chip = (label, act, data = {}, on = false, cls = '') => `<button type="button" class="chip ${on ? 'on' : ''} ${cls}" aria-pressed="${on}" data-act="${act}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>${label}</button>`;
const pill = (status) => `<span class="pill p-${esc(status)}">${{ planned: 'Planned', done: 'Done', modified: 'Modified', skipped: 'Skipped', missed: 'Missed' }[status] || esc(status)}</span>`;
const sessionStatus = s => s.status === 'planned' && s.date < L.today() ? 'missed' : s.status;
const empty = (msg, extra = '') => `<div class="empty"><p>${msg}</p>${extra}</div>`;
const meter = (v, max, cls = '') => `<div class="meter ${cls}"><i style="width:${Math.max(0, Math.min(100, max ? 100 * v / max : 0))}%"></i></div>`;
const srcLink = key => { const s = L.SOURCES[key]; if (!s) return ''; return s.url && /^https:\/\//.test(s.url) ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a> <span class="muted">· ${esc(s.strength)}</span>` : `${esc(s.label)}`; };
function flagCard(f, i) {
  const open = ui.open[f.id];
  return `<article class="flag ${f.level === 'info' ? 'info' : ''}">
    <div class="flag-h"><span class="led ${f.level === 'info' ? 'led-foot' : 'led-finish'}"></span><div><strong>${esc(f.title)}</strong><p>${esc(f.msg)}</p></div></div>
    <button type="button" class="why-btn" data-act="why" data-id="${esc(f.id)}" aria-expanded="${!!open}">${open ? 'Hide why' : 'Why?'}</button>
    ${open ? `<div class="why"><p>${esc(f.why)}</p>${(f.data || []).length ? `<dl>${f.data.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
      <p class="small">Rule ${esc(f.req)} · Source: ${srcLink(f.src)}</p>
      ${(() => { const dec = (D.decisions || []).find(x => x.flagId === f.id); return dec ? `<p class="small ok">You changed your plan because of this (${esc(fmtShort(dec.date))}). <button type="button" class="link small" data-act="decide" data-id="${esc(f.id)}">Undo</button></p>`
        : `<button type="button" class="btn ghost small" data-act="decide" data-id="${esc(f.id)}" data-title="${esc(f.title)}" data-req="${esc(f.req)}">I changed my plan because of this</button>`; })()}</div>` : ''}
  </article>`;
}
function warnList(ws) {
  if (!ws.length) return '';
  return `<div class="warns">${ws.map(w => `<div class="warn ${w.info ? 'info' : ''}"><span class="led ${w.info ? 'led-foot' : 'led-finish'}"></span><div><strong>${esc(w.msg)}</strong><p class="small">${esc(w.why)} <span class="muted">(${esc(w.req)})</span></p></div></div>`).join('')}</div>`;
}
function sessionTitle(s) { return s.templateName || L.typeLabel(s.type); }
function sessionSummary(s) {
  const bits = [];
  if (L.isDone(s)) { if (s.durationMin) bits.push(`${s.durationMin} min`); if (s.rpe != null) bits.push(`RPE ${s.rpe}`); bits.push(`load ${L.sessionLoad(s)}`); }
  else if (s.planned) bits.push(`${s.planned.durationMin} min · RPE ${s.planned.rpe} target`);
  const cl = s.climbs || []; if (cl.length) { const sends = cl.filter(c => c.sent); const best = sends.map(c => L.gradeV(c.grade, c.scale)).filter(v => v != null).sort((a, b) => b - a)[0];
    bits.push(`${cl.length} climb${cl.length > 1 ? 's' : ''}, ${sends.length} sent${best != null ? ', best ' + L.vToDisplay(best, scale()) : ''}`); }
  if ((s.sets || []).length) bits.push(`${s.sets.length} exercise${s.sets.length > 1 ? 's' : ''}`);
  if ((s.bench || []).length) bits.push(`${s.bench.length} test${s.bench.length > 1 ? 's' : ''}`);
  if (s.run && s.run.distanceKm) bits.push(`${s.run.distanceKm} km`);
  if (s.status === 'skipped') bits.push(`skipped: ${s.skipReason || 'no reason'}`);
  return esc(bits.join(' · '));
}

/* ---------- charts (SVG drawn at real pixel size) ---------- */
let charts = {}; let observers = [];
function chart(id, h, fn, label) { charts[id] = fn; return `<div class="fig" style="min-height:${h}px"><svg id="${id}" role="img" aria-label="${esc(label || '')}"></svg></div>`; }
function drawCharts() {
  for (const o of observers) o.disconnect(); observers = [];
  for (const [id, fn] of Object.entries(charts)) {
    const s = document.getElementById(id); if (!s) continue;
    const draw = () => { const W = s.clientWidth, H = s.clientHeight; if (W > 0 && H > 0) s.innerHTML = fn(W, H); };
    draw(); const ro = new ResizeObserver(draw); ro.observe(s); observers.push(ro);
  }
}
const niceMax = v => { if (!v || v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; };
function barLine(W, H, { labels, bars, line, hi = [], unit = '' }) {
  const narrow = W < 520; const padL = narrow ? 8 : 40, padR = 8, padT = 12, padB = 24;
  const max = niceMax(Math.max(1, ...bars, ...(line || []).filter(x => x != null)));
  const cw = (W - padL - padR) / bars.length; const y = v => padT + (H - padT - padB) * (1 - v / max);
  let g = '';
  if (!narrow) for (const t of [0, max / 2, max]) g += `<line x1="${padL}" x2="${W - padR}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${padL - 6}" y="${y(t) + 4}" class="tick" text-anchor="end">${Math.round(t)}</text>`;
  bars.forEach((v, i) => { const x = padL + i * cw + cw * 0.18, w = cw * 0.64; g += `<rect x="${x}" y="${y(v)}" width="${w}" height="${Math.max(0, y(0) - y(v))}" rx="2" class="${hi[i] ? 'bar hi' : 'bar'}"><title>${esc(labels[i])}: ${Math.round(v)}${unit}</title></rect>`;
    if (!narrow || i % 2 === bars.length % 2) g += `<text x="${x + w / 2}" y="${H - 6}" class="tick" text-anchor="middle">${esc(labels[i])}</text>`; });
  if (line) { let d = '', pen = false; line.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${padL + i * cw + cw / 2},${y(v)} `; pen = true; }); if (d) g += `<path d="${d}" class="avg"/>`; }
  return g;
}
function lineChart(W, H, { series, from, to, yMin = 0, yMax, vlines = [], fmt = v => v }) {
  const narrow = W < 520; const padL = narrow ? 30 : 44, padR = 10, padT = 12, padB = 24;
  const x0 = L.parseD(from).getTime(), x1 = Math.max(x0 + 864e5, L.parseD(to).getTime());
  const all = series.flatMap(s => s.pts.map(p => p.y)); let hi, lo;
  if (yMin == null) { const mn = Math.min(...all), mx = Math.max(...all), sp = (mx - mn) || Math.abs(mx) * 0.1 || 1; lo = mn - sp * 0.3; hi = mx + sp * 0.3; }
  else { hi = yMax != null ? yMax : niceMax(Math.max(...all, 1)); lo = Math.min(yMin, ...all); }
  const X = d => padL + (W - padL - padR) * (L.parseD(d).getTime() - x0) / (x1 - x0); const Y = v => padT + (H - padT - padB) * (1 - (v - lo) / ((hi - lo) || 1));
  let g = '';
  for (const t of [lo, (lo + hi) / 2, hi]) g += `<line x1="${padL}" x2="${W - padR}" y1="${Y(t)}" y2="${Y(t)}" class="grid"/><text x="${padL - 6}" y="${Y(t) + 4}" class="tick" text-anchor="end">${esc(fmt(r1(t)))}</text>`;
  for (const v of vlines) if (v.date >= from && v.date <= to) g += `<line x1="${X(v.date)}" x2="${X(v.date)}" y1="${padT}" y2="${H - padB}" class="vline"/>${narrow ? '' : `<text x="${X(v.date) + 4}" y="${padT + 10}" class="tick">${esc(v.label)}</text>`}`;
  g += `<text x="${padL}" y="${H - 6}" class="tick">${esc(fmtShort(from))}</text><text x="${W - padR}" y="${H - 6}" class="tick" text-anchor="end">${esc(fmtShort(to))}</text>`;
  series.forEach((s, si) => {
    const pts = s.pts.filter(p => p.date >= from && p.date <= to); if (!pts.length) return;
    g += `<path d="${pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.date)},${Y(p.y)}`).join(' ')}" class="ln s${si}"/>`;
    g += pts.map(p => `<circle cx="${X(p.date)}" cy="${Y(p.y)}" r="4" class="pt s${si}"><title>${esc(s.name)} ${esc(fmtShort(p.date))}: ${esc(fmt(p.y))}</title></circle>`).join('');
  });
  return g;
}

/* ---------- binding: data-bind (draft), data-sbind (sheet), data-pbind (profile) ---------- */
function setPath(obj, path, val) { const ks = path.split('.'); let o = obj; for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = val; }
function getPath(obj, path) { return path.split('.').reduce((o, k) => o == null ? o : o[k], obj); }
function readVal(el) {
  if (el.type === 'checkbox') return el.checked;
  if (el.dataset.num != null || el.dataset.kg != null) { if (el.value === '') return null; const n = parseFloat(el.value); return isNaN(n) ? null : el.dataset.kg != null ? U.toKg(n) : n; }
  return el.value;
}
function onField(e) {
  const el = e.target; if (!el.dataset) return;
  if (el.dataset.bind && ui.draft) { setPath(ui.draft, el.dataset.bind, readVal(el)); ui.draftChanged = true; if (el.dataset.live != null || e.type === 'change') liveDraft(); }
  else if (el.dataset.sbind && ui.sheet) { setPath(ui.sheet, el.dataset.sbind, readVal(el)); if ((e.type === 'change' && (el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'date')) || el.dataset.live != null) renderSheet(); }
  else if (el.dataset.ubind) { setPath(ui, el.dataset.ubind, readVal(el)); if (e.type === 'change' && (el.tagName === 'SELECT' || el.type === 'checkbox')) render(); }
  else if (el.dataset.pbind && e.type === 'change') { const p = clone(P()); setPath(p, el.dataset.pbind, readVal(el)); Store.saveProfile(p); toast('Saved'); render(); }
  else if (el.dataset.tbind && e.type === 'change') { const p = clone(P()); p.thresholds = p.thresholds || {}; const v = readVal(el); if (v == null) delete p.thresholds[el.dataset.tbind]; else p.thresholds[el.dataset.tbind] = v; Store.saveProfile(p); toast('Threshold saved; flags re-evaluated'); render(); }
}
// Live parts of the log form that depend on typed values
function liveDraft() { const d = ui.draft; if (!d) return; const lp = document.getElementById('load-preview'); if (lp) lp.textContent = d.durationMin && d.rpe != null ? `Load ${Math.round(d.durationMin * d.rpe)}` : 'Load –';
  document.querySelectorAll('[data-pctbw]').forEach(el => { const t = L.bench(el.dataset.pctbw); const v = d._bench && d._bench[t.id] && d._bench[t.id].value; const bw = d._bw; el.textContent = v != null && v !== '' && bw ? `${L.pctBW(t, v, bw)}% bodyweight` : ''; });
  const w = document.getElementById('draft-warns'); if (w) w.innerHTML = draftWarnings(); }
function draftWarnings() { const d = ui.draft; if (!d || !d.date) return ''; const s = { ...draftToSession(d), status: 'done' }; return warnList(L.checkPlacement(D, s, d.date).filter(x => !x.info)); }

/* ---------- toast, sheets, rendering ---------- */
let toastTimer = null;
function toast(msg) { ui.toast = msg; const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600); }
const isTyping = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && a.type !== 'checkbox' && a.type !== 'file' && (a.closest('#view') || a.closest('#sheet')); };
function openSheet(s) { ui.sheet = s; renderSheet(); }
function closeSheet() { ui.sheet = null; renderSheet(); }
function renderSheet() {
  const host = $('#sheet');
  if (!ui.sheet) { host.innerHTML = ''; host.hidden = true; document.body.classList.remove('locked'); return; }
  const fn = SHEETS[ui.sheet.kind]; const keepScroll = host.querySelector('.sheet-body') ? host.querySelector('.sheet-body').scrollTop : 0;
  host.hidden = false; document.body.classList.add('locked');
  host.innerHTML = `<div class="scrim" data-act="close-sheet"></div><section class="sheet-card" role="dialog" aria-modal="true" aria-label="${esc(ui.sheet.title || '')}">
    <header class="sheet-h"><h2>${esc(ui.sheet.title || '')}</h2><button type="button" class="icon-btn" data-act="close-sheet" aria-label="Close">${ICON.close}</button></header>
    <div class="sheet-body">${fn ? fn(ui.sheet) : ''}</div></section>`;
  const b = host.querySelector('.sheet-body'); if (b) b.scrollTop = keepScroll;
}
const VIEWS = {}; const SHEETS = {}; const ACT = {};
function render() {
  if (isTyping()) { ui.dirty = true; return; }
  ui.dirty = false; charts = {};
  const st = ui.status; const p = P();
  let tab = ui.tab;
  if (!p.setupDone) tab = (st.mode === 'starting' || (st.mode === 'db' && !st.profileLoaded && !st.stale)) ? 'loading' : 'setup';
  const y = window.scrollY;
  $('#view').innerHTML = (VIEWS[tab] || VIEWS.today)();
  $('#nav').innerHTML = tab === 'setup' || tab === 'loading' ? '' : TABS.map(([id, label]) => `<button type="button" class="tab ${id === tab ? 'on' : ''}" data-act="tab" data-tab="${id}" ${id === tab ? 'aria-current="page"' : ''}>${ICON[id]}<span>${label}</span></button>`).join('');
  $('#sync').innerHTML = syncHTML();
  if (ui.lastTab === tab) window.scrollTo(0, y); ui.lastTab = tab;
  drawCharts(); renderSheet();
}
function syncHTML() {
  const s = ui.status;
  if (s.mode === 'starting') return `<span class="sync"><i class="dot"></i>Connecting</span>`;
  if (s.error) return `<span class="sync warn"><i class="dot"></i>Check data</span>`;
  if (s.mode === 'local') return s.platform === 'pages' ? `<span class="sync ok"><i class="dot"></i>On this device</span>` : `<span class="sync warn"><i class="dot"></i>Device only</span>`;
  if (s.waiting) return `<span class="sync warn"><i class="dot"></i>${s.waiting} waiting to sync</span>`;
  if (s.pending) return `<span class="sync"><i class="dot"></i>Saving</span>`;
  if (s.stale) return `<span class="sync warn"><i class="dot"></i>Offline copy</span>`;
  return `<span class="sync ok"><i class="dot"></i>Saved</span>`;
}
const TABS = [['today', 'Today'], ['log', 'Log'], ['plan', 'Plan'], ['progress', 'Progress'], ['review', 'Review']];
const ICON = {
  today: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>',
  log: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  plan: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 10h16M9 3v4M15 3v4" stroke="currentColor" stroke-width="2"/></svg>',
  progress: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19V11M12 19V6M19 19v-5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  review: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
};

/* ---------- drafts (session editor state) ---------- */
const lastDone = type => L.sorted(D).filter(s => L.isDone(s) && (!type || s.type === type)).pop();
const lastVenue = () => { const s = L.sorted(D).filter(s => L.isDone(s) && s.venue && s.venue.name).pop(); return s ? clone(s.venue) : { io: 'indoor', name: '' }; };
const cfgDefaults = () => ({ style: 'flash', attempts: 1, angle: '', holds: [], moves: [], board: (P().equipment || {}).board && P().equipment.board !== 'none' ? P().equipment.board : '', boardAngle: (P().equipment || {}).boardAngle || 40, tags: false });
function benchDraft(s) { const m = {}; for (const b of s.bench || []) m[b.testId] = { value: b.value, edgeMm: b.edgeMm, grip: b.grip }; return m; }
function decorate(d) { d._t0 = Date.now(); d._cfg = cfgDefaults(); d._bench = benchDraft(d); d._bw = L.bwOn(D, d.date || L.today()); d._bw0 = d._bw; d._cond = (d.bench && d.bench[0] && d.bench[0].conditions) || { temp: null, notes: '' }; d.run = d.run || {}; return d; }
function newDraft(type) {
  const ld = lastDone(); return decorate({ id: L.uid('s_'), date: ui.day && ui.day <= L.today() ? ui.day : L.today(), time: nowTime(), type: type || (ld && ld.type !== 'running' ? ld.type : 'bouldering'), status: 'done', venue: lastVenue(),
    durationMin: null, rpe: null, climbs: [], sets: [], bench: [], run: {}, notes: '', warmupDone: false, _isNew: true });
}
function draftFromPlan(s) {
  const d = decorate(clone(s)); d._baseRev = s.rev; d._fromPlan = true; d.time = s.time || nowTime(); d.durationMin = s.planned.durationMin; d.rpe = null;
  if (!(d.sets || []).length) d.sets = (s.planned.items || []).filter(i => i.kind === 'hang' || i.kind === 'ex').map(i => clone(i));
  if (s.type === 'benchmark') for (const t of L.BENCH.filter(t => L.hasEquipment(P(), t.requires))) d._bench[t.id] = d._bench[t.id] || { value: null, edgeMm: t.id === 'maxhang' ? 20 : null, grip: t.id === 'maxhang' ? 'half crimp' : null };
  const r = (s.planned.items || []).find(i => i.kind === 'run'); if (r) d.durationMin = r.min;
  return d;
}
function draftRepeat(last) { const d = newDraft(last.type); d.durationMin = last.durationMin; d.sets = clone(last.sets || []); d.venue = clone(last.venue || d.venue); d.templateName = last.templateName; d._repeatOf = last.id; return d; }
function draftEdit(s) { const d = decorate(clone(s)); d._baseRev = s.rev; return d; }
function draftToSession(d) {
  const s = Object.fromEntries(Object.entries(d).filter(([k]) => !k.startsWith('_')));
  if (d.type === 'benchmark' || Object.values(d._bench || {}).some(b => b && b.value != null && b.value !== '')) {
    s.bench = Object.entries(d._bench || {}).filter(([, b]) => b && b.value != null && b.value !== '').map(([id, b]) => ({ testId: id, value: +b.value, edgeMm: b.edgeMm ?? null, grip: b.grip ?? null, protocol: L.bench(id).protocol, bwKg: d._bw ?? null, conditions: { temp: d._cond.temp ?? null, notes: d._cond.notes || '' } }));
  }
  if (s.type !== 'running') delete s.run;
  if (!L.TYPES.find(t => t.id === s.type && ['bouldering', 'board', 'routes'].includes(t.id))) s.climbs = s.climbs || [];
  return s;
}
function startLog(d) { ui.draft = d; ui.draftChanged = false; ui.draftConflict = false; if (location.hash !== '#log') location.hash = 'log'; else render(); }
