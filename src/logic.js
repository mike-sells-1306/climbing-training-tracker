/* Climbing tracker: pure logic. No DOM. Runs in the browser and in Node tests. */
(function (root) {
'use strict';
const L = {};

/* ---------- dates (local, date-only strings YYYY-MM-DD) ---------- */
const pad = n => String(n).padStart(2, '0');
L.fmtD = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
L.parseD = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
L.today = () => L.fmtD(new Date());
L.addDays = (s, n) => { const d = L.parseD(s); d.setDate(d.getDate() + n); return L.fmtD(d); };
L.diffDays = (a, b) => Math.round((L.parseD(b) - L.parseD(a)) / 864e5);
L.weekStart = s => { const d = L.parseD(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return L.fmtD(d); };
L.dow = s => (L.parseD(s).getDay() + 6) % 7; // 0 = Monday
L.DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
L.uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
L.nowISO = () => new Date().toISOString();
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const r1 = x => Math.round(x * 10) / 10;

/* ---------- thresholds and their sources (NFR-06) ---------- */
L.SOURCES = {
  foster: { label: 'Foster et al. 2001; Haddad et al. 2017 review', url: 'https://www.frontiersin.org/articles/10.3389/fnins.2017.00612/full', strength: 'Strong' },
  gabbett: { label: 'Gabbett 2016, BJSM 50:273', url: 'https://bjsm.bmj.com/content/50/5/273.abstract', strength: 'Contested (see Impellizzeri et al. 2021)' },
  impellizzeri: { label: 'Impellizzeri et al. 2021, Sports Med 51:581', url: 'https://doi.org/10.1007/s40279-020-01378-6', strength: 'Critique of the ratio' },
  magnusson: { label: 'Magnusson, Langberg & Kjaer 2010, Nat Rev Rheumatol', url: 'https://www.nature.com/nrrheum/journal/v6/n5/full/nrrheum.2010.43.html', strength: 'Moderate (leg tendons, not pulleys)' },
  practice: { label: 'Coaching practice: Olympics.com; Climbing.com', url: 'https://olympics.com/en/news/sport-climbing-training-regime-schedule-recovery-mental-strength-gym', strength: 'Low (practice, not research)' },
  rogerson: { label: 'Rogerson et al. 2024, Sports Med Open 10:26', url: 'https://link.springer.com/article/10.1186/s40798-024-00691-y', strength: 'Low to moderate (strength sports)' },
  silbernagel: { label: 'Silbernagel et al. 2007 pain-monitoring model; Sprague et al. 2021', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7905015', strength: 'Moderate (tendon rehab, not fingers)' },
  nhs: { label: 'NHS: joint pain', url: 'https://www.nhs.uk/conditions/joint-pain/', strength: 'Public-health guidance' },
  acsm: { label: 'ACSM 2009 position stand, MSSE 41:687', url: 'https://pubmed.ncbi.nlm.nih.gov/19204579/', strength: 'Moderate (general strength)' },
  design: { label: 'Design choice (no published source)', url: '', strength: 'None' }
};
L.THRESHOLDS = [
  { key: 'spikeRatio', label: 'Weekly load spike ratio', def: 1.3, step: 0.05, unit: '×', req: 'LOAD-02', src: 'gabbett' },
  { key: 'fingerSpikeRatio', label: 'Finger-load spike ratio', def: 1.3, step: 0.05, unit: '×', req: 'LOAD-03', src: 'design' },
  { key: 'nearLimitWeight', label: 'Finger-load units per near-limit attempt', def: 10, step: 1, unit: 's', req: 'LOAD-03', src: 'design' },
  { key: 'maxConsecutive', label: 'Max consecutive climbing days', def: 2, step: 1, unit: 'days', req: 'LOAD-04', src: 'practice' },
  { key: 'fingerGapH', label: 'Min gap between hard finger sessions', def: 48, step: 6, unit: 'h', req: 'LOAD-05', src: 'magnusson' },
  { key: 'hardRpe', label: 'RPE that makes a finger session "hard"', def: 7, step: 1, unit: 'RPE', req: 'LOAD-05', src: 'design' },
  { key: 'painHigh', label: 'Pain level that raises a flag (above)', def: 5, step: 1, unit: '/10', req: 'INJ-02', src: 'silbernagel' },
  { key: 'painDays', label: 'Pain lasting longer than', def: 14, step: 1, unit: 'days', req: 'INJ-02', src: 'nhs' },
  { key: 'painRiseN', label: 'Rising entries in a row', def: 3, step: 1, unit: 'entries', req: 'INJ-02', src: 'silbernagel' },
  { key: 'deloadWeeks', label: 'Suggest deload after loading weeks', def: 4, step: 1, unit: 'weeks', req: 'LOAD-07', src: 'rogerson' },
  { key: 'consistentN', label: 'Sends needed for a consistent grade', def: 3, step: 1, unit: 'sends', req: 'PROG-04', src: 'design' },
  { key: 'flatBand', label: 'Benchmark "flat" band', def: 2, step: 0.5, unit: '±%', req: 'INS-02', src: 'design' }
];
L.defaultThresholds = () => Object.fromEntries(L.THRESHOLDS.map(t => [t.key, t.def]));
L.T = state => Object.assign(L.defaultThresholds(), (state.profile && state.profile.thresholds) || {});

/* ---------- grades (PRF-04) ---------- */
const FONT = ['3', '4', '4+', '5', '5+', '6A', '6A+', '6B', '6B+', '6C', '6C+', '7A', '7A+', '7B', '7B+', '7C', '7C+', '8A', '8A+', '8B', '8B+', '8C', '8C+', '9A'];
const V_OF_FONT = [-1, 0, 0, 1, 2, 3, 3, 4, 4, 5, 5, 6, 7, 8, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
const FONT_RANGE = { '-1': '3', 0: '4/4+', 1: '5', 2: '5+', 3: '6A/6A+', 4: '6B/6B+', 5: '6C/6C+', 6: '7A', 7: '7A+', 8: '7B/7B+', 9: '7C', 10: '7C+', 11: '8A', 12: '8A+', 13: '8B', 14: '8B+', 15: '8C', 16: '8C+', 17: '9A' };
L.FONT = FONT;
L.V_GRADES = Array.from({ length: 19 }, (_, i) => i - 1);
L.vLabel = v => v == null ? '–' : v < 0 ? 'VB' : 'V' + v;
L.gradeV = (grade, scale) => {
  if (grade == null) return null;
  const g = String(grade).trim().toUpperCase();
  if (scale === 'V' || /^V/.test(g)) {
    if (g === 'VB') return -1;
    const m = g.match(/^V(\d{1,2})/); return m ? +m[1] : null;
  }
  const i = FONT.indexOf(g); return i < 0 ? null : V_OF_FONT[i];
};
L.displayGrade = (grade, scale, disp) => {
  if (!grade) return '–';
  if (scale === disp) return disp === 'Font' ? String(grade).toUpperCase() : grade;
  const v = L.gradeV(grade, scale);
  if (v == null) return grade;
  return disp === 'V' ? L.vLabel(v) : FONT_RANGE[v];
};
L.vToDisplay = (v, disp) => v == null ? '–' : disp === 'Font' ? FONT_RANGE[v] : L.vLabel(v);
L.gradeChoices = scale => scale === 'Font' ? FONT.slice(1) : L.V_GRADES.map(L.vLabel);
// Route scales: approximate equivalence table, used once sport climbing arrives (v2).
L.ROUTES = [['5a', '5.8', '5+'], ['5b', '5.9', '6-'], ['5c', '5.10a', '6'], ['6a', '5.10a', '6+'], ['6a+', '5.10b', '7-'], ['6b', '5.10c', '7'], ['6b+', '5.10d', '7+'], ['6c', '5.11a', '7+/8-'], ['6c+', '5.11b', '8-'], ['7a', '5.11d', '8'], ['7a+', '5.12a', '8+'], ['7b', '5.12b', '8+/9-'], ['7b+', '5.12c', '9-'], ['7c', '5.12d', '9'], ['7c+', '5.13a', '9+'], ['8a', '5.13b', '9+/10-'], ['8a+', '5.13c', '10-'], ['8b', '5.13d', '10'], ['8b+', '5.14a', '10+'], ['8c', '5.14b', '10+/11-'], ['8c+', '5.14c', '11-'], ['9a', '5.14d', '11']];
const RCOL = { French: 0, YDS: 1, UIAA: 2 };
L.convertRoute = (grade, from, to) => { const row = L.ROUTES.find(r => r[RCOL[from]].toLowerCase() === String(grade).toLowerCase()); return row ? row[RCOL[to]] : null; };

/* ---------- catalogues ---------- */
L.TYPES = [
  { id: 'bouldering', label: 'Boulder', climb: true },
  { id: 'board', label: 'Board', climb: true },
  { id: 'hangboard', label: 'Hangboard', climb: true },
  { id: 'strength', label: 'Strength' },
  { id: 'running', label: 'Run' },
  { id: 'mobility', label: 'Mobility' },
  { id: 'benchmark', label: 'Benchmark', climb: true },
  { id: 'routes', label: 'Routes', climb: true },
  { id: 'rest', label: 'Rest' }
];
L.typeLabel = id => (L.TYPES.find(t => t.id === id) || { label: id }).label;
L.isClimbDay = type => !!(L.TYPES.find(t => t.id === type) || {}).climb;
L.STYLES = ['flash', 'redpoint', 'repeat', 'onsight', 'attempt'];
L.ANGLES = ['slab', 'vertical', '20°', '30°', '40°', '45°+', 'roof'];
L.HOLDS = ['crimps', 'slopers', 'pinches', 'pockets', 'jugs'];
L.MOVES = ['crimpy', 'dynamic', 'compression', 'slab', 'technical', 'powerful'];
L.GRIPS = ['half crimp', 'open hand', 'full crimp', 'pinch'];
L.SKIP_REASONS = ['fatigue', 'pain', 'time', 'weather', 'other'];
L.FOCI = [
  { id: 'base', label: 'Base' }, { id: 'strength', label: 'Strength' }, { id: 'power', label: 'Power' },
  { id: 'powerEndurance', label: 'Power endurance' }, { id: 'performance', label: 'Performance' }, { id: 'rest', label: 'Rest' }
];
L.focusLabel = id => (L.FOCI.find(f => f.id === id) || { label: id }).label;
L.PAIN_SITES = ['finger', 'wrist', 'elbow', 'shoulder', 'other'];
L.FINGERS = ['thumb', 'index', 'middle', 'ring', 'little'];
L.FINGER_AREAS = ['A1 (palm)', 'A2', 'A3/PIP joint', 'A4', 'DIP joint', 'tendon', 'not sure'];

L.BENCH = [
  { id: 'maxhang', name: 'Max hang', unit: 'kg added', bw: true, requires: ['hangboard'], protocol: '10 s hang, 20 mm edge, half crimp, both hands. Best of 3 after a full warm-up. Negative = assisted.' },
  { id: 'pullup', name: 'Max weighted pull-up', unit: 'kg added', bw: true, requires: ['pullupBar'], protocol: 'One full rep, dead hang to chin over bar. Best of 3, 3 min rest.' },
  { id: 'lever', name: 'Front lever', unit: 'level', bw: false, requires: ['pullupBar'], protocol: 'Hold 5 s. Level 1 tuck, 2 advanced tuck, 3 one leg, 4 straddle, 5 full.' },
  { id: 'repeaters', name: 'Finger endurance', unit: 'reps', bw: false, requires: ['hangboard'], protocol: '7 s on / 3 s off at bodyweight, 20 mm, half crimp, until failure.' },
  { id: 'maxmove', name: 'Max-distance move', unit: 'cm', bw: false, requires: [], protocol: 'Same start jugs each time; reach-and-catch the furthest marked hold; record the distance in cm.' },
  { id: 'highstep', name: 'Hip mobility: high step', unit: 'cm', bw: false, requires: [], protocol: 'Face the wall, toes 30 cm out; highest foothold you can stand up on without hands, in cm from the floor.' }
];
L.bench = id => L.BENCH.find(b => b.id === id);

/* Built-in session templates (PLAN-02). requires = equipment keys from the profile (PRF-01). */
L.BUILTIN_TEMPLATES = [
  { id: 'bt_maxhang', name: 'Max hangs', type: 'hangboard', focus: ['strength', 'power'], requires: ['hangboard'], durationMin: 45, rpe: 8, finger: true,
    warmup: '10 min pulse raiser, then 6–8 progressive hangs on a big edge', cooldown: 'Forearm and shoulder stretches, 5 min',
    items: [{ kind: 'hang', name: 'Max hang', sets: 5, reps: 1, hangS: 10, edgeMm: 20, grip: 'half crimp', addedKg: 0, restRepS: 0, restSetS: 180 },
      { kind: 'ex', name: 'Scapular pull-up', sets: 2, reps: 8, loadKg: 0 }] },
  { id: 'bt_repeaters', name: 'Repeaters', type: 'hangboard', focus: ['base', 'powerEndurance'], requires: ['hangboard'], durationMin: 40, rpe: 7, finger: true,
    warmup: '10 min pulse raiser, then progressive hangs', cooldown: 'Easy stretching, 5 min',
    items: [{ kind: 'hang', name: 'Repeaters 7:3', sets: 3, reps: 6, hangS: 7, edgeMm: 20, grip: 'half crimp', addedKg: 0, restRepS: 3, restSetS: 180 }] },
  { id: 'bt_limit', name: 'Limit bouldering', type: 'bouldering', focus: ['strength', 'power', 'performance'], requires: [], durationMin: 90, rpe: 8, finger: true,
    warmup: '15 min easy climbing, building to 2 grades below limit', cooldown: '10 min easy traverse, then stretches',
    items: [{ kind: 'climb', name: 'Limit problems', count: 6, note: '3–5 tries each, full rest between', limit: true }] },
  { id: 'bt_board', name: 'Board session', type: 'board', focus: ['power', 'strength', 'performance'], requires: ['board'], durationMin: 75, rpe: 8, finger: true,
    warmup: '15 min easy climbing, then 4 board warm-up problems', cooldown: '5 min easy climbing, stretches',
    items: [{ kind: 'climb', name: 'Board problems near limit', count: 8, note: 'Stop when moves get sloppy', limit: true }] },
  { id: 'bt_volume', name: 'Volume and technique', type: 'bouldering', focus: ['base', 'rest'], requires: [], durationMin: 90, rpe: 5, finger: false,
    warmup: '10 min easy climbing', cooldown: 'Stretches, 5 min',
    items: [{ kind: 'climb', name: 'Problems 2–3 grades below limit', count: 20, note: 'Quiet feet, flow', limit: false }] },
  { id: 'bt_4x4', name: '4×4 power endurance', type: 'bouldering', focus: ['powerEndurance'], requires: [], durationMin: 60, rpe: 8, finger: true,
    warmup: '15 min easy climbing', cooldown: '10 min easy traverse',
    items: [{ kind: 'climb', name: '4×4 circuits', count: 16, note: '4 problems back to back, 4 rounds, 3 min rest', limit: false }] },
  { id: 'bt_strength', name: 'Pull and push strength', type: 'strength', focus: ['base', 'strength', 'power'], requires: ['pullupBar'], durationMin: 50, rpe: 7, finger: false,
    warmup: '5 min band work and scapular activation', cooldown: 'Shoulder stretches',
    items: [{ kind: 'ex', name: 'Weighted pull-up', sets: 4, reps: 3, loadKg: 0 }, { kind: 'ex', name: 'Push-up', sets: 3, reps: 10, loadKg: 0 },
      { kind: 'ex', name: 'Shoulder external rotation', sets: 3, reps: 12, loadKg: 0 }, { kind: 'ex', name: 'Front lever hold (s)', sets: 3, reps: 5, loadKg: 0 }] },
  { id: 'bt_run', name: 'Easy run', type: 'running', focus: ['base', 'strength', 'power', 'powerEndurance', 'performance', 'rest'], requires: [], durationMin: 30, rpe: 4, finger: false,
    warmup: '5 min brisk walk', cooldown: 'Calf and hip stretches', items: [{ kind: 'run', name: 'Easy run, conversational pace', min: 30 }] },
  { id: 'bt_mobility', name: 'Mobility and prehab', type: 'mobility', focus: ['base', 'strength', 'power', 'powerEndurance', 'performance', 'rest'], requires: [], durationMin: 25, rpe: 3, finger: false,
    warmup: '', cooldown: '', items: [{ kind: 'ex', name: 'Hip openers (frog, pigeon)', sets: 2, reps: 60, loadKg: 0 }, { kind: 'ex', name: 'Finger extensor band', sets: 3, reps: 20, loadKg: 0 },
      { kind: 'ex', name: 'Reverse wrist curl', sets: 2, reps: 15, loadKg: 0 }] },
  { id: 'bt_battery', name: 'Benchmark battery', type: 'benchmark', focus: [], requires: [], durationMin: 90, rpe: 8, finger: true,
    warmup: 'Full 20 min warm-up, same routine every test', cooldown: 'Easy stretches', items: [{ kind: 'bench', name: 'Run every benchmark your equipment allows' }] }
];
L.FOCUS_MIX = {
  base: ['bt_volume', 'bt_repeaters', 'bt_strength', 'bt_run', 'bt_mobility', 'bt_volume'],
  strength: ['bt_maxhang', 'bt_limit', 'bt_strength', 'bt_run', 'bt_mobility', 'bt_volume'],
  power: ['bt_board', 'bt_limit', 'bt_maxhang', 'bt_mobility', 'bt_run', 'bt_strength'],
  powerEndurance: ['bt_4x4', 'bt_repeaters', 'bt_limit', 'bt_run', 'bt_mobility'],
  performance: ['bt_limit', 'bt_board', 'bt_mobility', 'bt_run'],
  rest: ['bt_mobility', 'bt_run', 'bt_volume']
};
L.hasEquipment = (profile, req) => { const eq = (profile && profile.equipment) || {}; return (req || []).every(k => k === 'board' ? eq.board && eq.board !== 'none' : !!eq[k]); };
L.templates = state => [...L.BUILTIN_TEMPLATES, ...(state.templates || [])];
L.templatesFor = state => L.templates(state).filter(t => L.hasEquipment(state.profile, t.requires));
L.templateById = (state, id) => L.templates(state).find(t => t.id === id);

/* ---------- sessions, load (LOAD-01..03) ---------- */
L.isDone = s => s.status === 'done' || s.status === 'modified';
L.sessionLoad = s => L.isDone(s) ? (+s.rpe || 0) * (+s.durationMin || 0) : 0;
L.plannedLoad = s => s.planned ? (+s.planned.rpe || 0) * (+s.planned.durationMin || 0) : 0;
L.sorted = state => (state.sessions || []).slice().sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));

// Limit grade as of a date: hardest send in the previous 56 days, else the profile's stated limit, else hardest ever attempted.
// Indexed once per sessions list (the store replaces the list on every change), then answered per date from a memo.
const LIMIT_CACHE = new WeakMap();
const firstAfter = (arr, date) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m][0] <= date) lo = m + 1; else hi = m; } return lo; };
L.limitIndex = state => {
  const list = state.sessions || []; const pl = state.profile && state.profile.limitV;
  const hit = LIMIT_CACHE.get(list); if (hit && hit.len === list.length && hit.pl === pl) return hit.at;
  const sends = [], tries = [];
  for (const s of list) {
    if (!L.isDone(s)) continue;
    for (const c of s.climbs || []) { const v = L.gradeV(c.grade, c.scale); if (v == null) continue; tries.push([s.date, v]); if (c.sent) sends.push([s.date, v]); }
  }
  const byDate = (a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; sends.sort(byDate); tries.sort(byDate);
  const prefMax = []; let mx = null; for (const t of tries) { mx = mx == null || t[1] > mx ? t[1] : mx; prefMax.push(mx); }
  const memo = new Map();
  const at = asOf => {
    if (memo.has(asOf)) return memo.get(asOf);
    const from = L.addDays(asOf, -56); let best = null;
    for (let i = firstAfter(sends, asOf) - 1; i >= 0 && sends[i][0] >= from; i--) if (best == null || sends[i][1] > best) best = sends[i][1];
    const ti = firstAfter(tries, asOf) - 1; const tried = ti >= 0 ? prefMax[ti] : null;
    const r = best != null ? { v: best, basis: 'hardest send in the last 8 weeks' }
      : pl != null && pl !== '' ? { v: +pl, basis: 'limit grade set in your profile' }
      : tried != null ? { v: tried, basis: 'hardest grade attempted' } : { v: null, basis: 'no climbs logged yet' };
    memo.set(asOf, r); return r;
  };
  LIMIT_CACHE.set(list, { len: list.length, pl, at });
  return at;
};
L.limitV = (state, asOf) => L.limitIndex(state)(asOf);
L.sessionFinger = (state, s, T) => {
  T = T || L.T(state);
  const lim = L.limitV(state, s.date);
  let tut = 0, near = 0;
  if (L.isDone(s)) {
    for (const x of s.sets || []) if (x.kind === 'hang') tut += (+x.sets || 1) * (+x.reps || 1) * (+x.hangS || 0);
    for (const b of s.bench || []) if (b.testId === 'maxhang') tut += 10 * 3; else if (b.testId === 'repeaters') tut += 7 * (+b.value || 0);
    if (lim.v != null) for (const c of s.climbs || []) { const v = L.gradeV(c.grade, c.scale); if (v != null && v >= lim.v - 1) near += Math.max(1, +c.attempts || 1); }
  } else if (s.planned) {
    for (const it of s.planned.items || []) {
      if (it.kind === 'hang') tut += (+it.sets || 1) * (+it.reps || 1) * (+it.hangS || 0);
      if (it.kind === 'climb' && it.limit) near += +it.count || 0;
    }
  }
  return { tut, near, total: tut + T.nearLimitWeight * near, limit: lim };
};
L.isHardFinger = (state, s, T) => {
  T = T || L.T(state);
  if (s.status === 'skipped') return false;
  if (L.isDone(s)) return (+s.rpe || 0) >= T.hardRpe && L.sessionFinger(state, s, T).total > 0;
  return !!(s.planned && s.planned.finger && (+s.planned.rpe || 0) >= T.hardRpe);
};

L.weekTotals = (state, ws, T) => {
  T = T || L.T(state); const we = L.addDays(ws, 6); let load = 0, finger = 0, tut = 0, near = 0, n = 0;
  for (const s of state.sessions || []) {
    if (s.date < ws || s.date > we || !L.isDone(s)) continue;
    n++; load += L.sessionLoad(s); const f = L.sessionFinger(state, s, T); finger += f.total; tut += f.tut; near += f.near;
  }
  return { ws, load, finger, tut, near, n };
};
L.firstWeek = state => { const d = (state.sessions || []).filter(L.isDone).map(s => s.date).sort()[0]; return d ? L.weekStart(d) : null; };
// LOAD-02 / LOAD-03: compare a week with the mean of up to 4 previous weeks (only weeks since logging began). Needs 2+ baseline weeks.
L.weekCheck = (state, ws, T) => {
  T = T || L.T(state); const cur = L.weekTotals(state, ws, T); const fw = L.firstWeek(state);
  const base = [];
  for (let i = 1; i <= 4; i++) { const w = L.addDays(ws, -7 * i); if (fw && w >= fw) base.push(L.weekTotals(state, w, T)); }
  const out = { ...cur, baseWeeks: base.length, chronic: null, ratio: null, fChronic: null, fRatio: null, spike: false, fSpike: false };
  if (base.length < 2) return out;
  out.chronic = mean(base.map(b => b.load)); out.fChronic = mean(base.map(b => b.finger));
  if (out.chronic > 0) { out.ratio = cur.load / out.chronic; out.spike = out.ratio >= T.spikeRatio; }
  if (out.fChronic > 0) { out.fRatio = cur.finger / out.fChronic; out.fSpike = out.fRatio >= T.fingerSpikeRatio; }
  else if (cur.finger > 0 && base.length >= 2) { out.fRatio = Infinity; out.fSpike = true; }
  return out;
};
L.weeklySeries = (state, endWs, n, T) => { const out = []; for (let i = n - 1; i >= 0; i--) out.push(L.weekCheck(state, L.addDays(endWs, -7 * i), T)); return out; };

/* ---------- spacing checks (LOAD-04, LOAD-05, PLAN-03) ---------- */
L.climbDays = (state, { includePlanned = false, excludeId = null } = {}) => {
  const set = new Set();
  for (const s of state.sessions || []) {
    if (s.id === excludeId || !L.isClimbDay(s.type)) continue;
    if (L.isDone(s) || (includePlanned && s.status === 'planned')) set.add(s.date);
  }
  return set;
};
L.streakThrough = (set, date) => { // length of the run of consecutive days containing date (date counted as included)
  let n = 1, d = L.addDays(date, -1); while (set.has(d)) { n++; d = L.addDays(d, -1); }
  d = L.addDays(date, 1); while (set.has(d)) { n++; d = L.addDays(d, 1); } return n;
};
L.streakEnding = (set, date) => { let n = 0, d = date; while (set.has(d)) { n++; d = L.addDays(d, -1); } return n; };
const stamp = s => L.parseD(s.date).getTime() + (s.time ? (+s.time.slice(0, 2) * 60 + +s.time.slice(3, 5)) : 12 * 60) * 6e4;
L.gapHours = (a, b) => Math.abs(stamp(a) - stamp(b)) / 36e5;
// Warnings for putting session-like `s` on `date` (used when scheduling, moving and logging).
L.checkPlacement = (state, s, date, T) => {
  T = T || L.T(state); const out = []; const cand = { ...s, date };
  if (L.isClimbDay(s.type)) {
    const set = L.climbDays(state, { includePlanned: true, excludeId: s.id });
    const run = L.streakThrough(set, date);
    if (run > T.maxConsecutive) out.push({ req: 'LOAD-04', src: 'practice', msg: `${run} climbing days in a row (limit ${T.maxConsecutive})`,
      why: `Climbing, board, hangboard and benchmark days are counted as climbing days, planned or done. Putting this session on ${date} makes a run of ${run} consecutive days, above your limit of ${T.maxConsecutive}.` });
  }
  if (L.isHardFinger(state, cand, T)) {
    for (const o of state.sessions || []) {
      if (o.id === s.id || o.status === 'skipped' || !L.isHardFinger(state, o, T)) continue;
      const h = L.gapHours(cand, o);
      if (h < T.fingerGapH) out.push({ req: 'LOAD-05', src: 'magnusson', msg: `Only ${Math.round(h)} h after another hard finger session`,
        why: `${o.date} (${o.templateName || L.typeLabel(o.type)}) and this session both load the fingers at RPE ${T.hardRpe}+. The gap is ${Math.round(h)} h; your minimum is ${T.fingerGapH} h.` });
    }
  }
  const avail = state.profile && state.profile.availability; const mins = avail ? +avail[L.dow(date)] || 0 : null;
  const dur = s.planned ? s.planned.durationMin : s.durationMin;
  if (mins != null && dur && mins < dur) out.push({ req: 'PLAN-03', src: 'design', info: true, msg: mins ? `Only ${mins} min available on ${L.DOW[L.dow(date)]}` : `${L.DOW[L.dow(date)]} is marked unavailable`,
    why: `Your weekly availability allows ${mins} min on ${L.DOW[L.dow(date)]}; this session is planned at ${dur} min.` });
  return out;
};

/* ---------- pain (INJ-01, INJ-02) ---------- */
L.siteKey = p => [p.site, p.side || '', p.finger || '', p.area || ''].join('|');
L.siteLabel = p => {
  const side = p.side === 'L' ? 'Left' : p.side === 'R' ? 'Right' : '';
  if (p.site === 'finger') return `${side} ${p.finger || ''} finger${p.area ? ', ' + p.area : ''}`.trim();
  return `${side} ${p.site === 'other' ? (p.other || 'other') : p.site}`.trim();
};
L.painBySite = state => {
  const m = new Map();
  for (const p of (state.pain || []).slice().sort((a, b) => (a.date + (a.createdAt || '')).localeCompare(b.date + (b.createdAt || '')))) {
    const k = L.siteKey(p); if (!m.has(k)) m.set(k, []); m.get(k).push(p);
  }
  return m;
};
L.painFlags = (state, today, T) => {
  T = T || L.T(state); const out = []; const sessions = state.sessions || [];
  for (const [k, all] of L.painBySite(state)) {
    const list = all.filter(p => p.date <= today); if (!list.length) continue;
    const last = list[list.length - 1]; const label = L.siteLabel(last);
    if (+last.severity <= 0 || L.diffDays(last.date, today) > T.painDays) continue; // resolved or stale
    const advice = 'Consider seeing a physio or doctor. This tracker does not diagnose injuries.';
    if (+last.severity > T.painHigh) out.push({ id: 'painHigh|' + k, req: 'INJ-02', src: 'silbernagel', level: 'warn', title: `${label}: pain ${last.severity}/10`,
      msg: advice, why: `Latest entry on ${last.date} is ${last.severity}/10, above your flag level of ${T.painHigh}/10.`, data: [['Latest', `${last.severity}/10 on ${last.date}`]] });
    const n = T.painRiseN; const tail = list.slice(-n);
    let rising = tail.length === n && tail.every((p, i) => i === 0 || +p.severity > +tail[i - 1].severity);
    const wk = list.filter(p => L.diffDays(p.date, today) < 7).map(p => +p.severity), prev = list.filter(p => { const d = L.diffDays(p.date, today); return d >= 7 && d < 14; }).map(p => +p.severity);
    const wow = wk.length && prev.length ? mean(wk) - mean(prev) : 0;
    if (rising || wow >= 1) out.push({ id: 'painRise|' + k, req: 'INJ-02', src: 'silbernagel', level: 'warn', title: `${label}: pain is rising`, msg: advice,
      why: rising ? `The last ${n} entries rose each time: ${tail.map(p => p.severity).join(' → ')}.` : `Average this week ${r1(mean(wk))}/10 vs ${r1(mean(prev))}/10 the week before (+${r1(wow)}).`,
      data: tail.map(p => [p.date, `${p.severity}/10`]) });
    let start = 0; for (let i = list.length - 1; i >= 0; i--) if (+list[i].severity <= 0) { start = i + 1; break; }
    const ep = list.slice(start); const onset = ep.map(p => p.onset || p.date).sort()[0];
    const days = L.diffDays(onset, today);
    if (days > T.painDays) out.push({ id: 'painLong|' + k, req: 'INJ-02', src: 'nhs', level: 'warn', title: `${label}: pain for ${days} days`, msg: advice,
      why: `Pain at this site has been logged above 0 since ${onset} (${days} days), longer than your limit of ${T.painDays} days.`, data: [['Since', onset], ['Entries', String(ep.length)]] });
    // Not settled: pain the day after a session higher than the last reading before that session
    for (const p of list) {
      if (L.diffDays(p.date, today) > 7) continue;
      const sess = sessions.find(s => L.isDone(s) && s.date === L.addDays(p.date, -1) && L.isClimbDay(s.type));
      if (!sess) continue;
      const before = list.filter(q => q.date < sess.date || (q.date === sess.date && q.sessionId !== sess.id && (q.createdAt || '') < (sess.createdAt || ''))).pop();
      const base = before ? +before.severity : 0;
      if (+p.severity > base && +p.severity > 2) { out.push({ id: 'painMorning|' + k + p.date, req: 'INJ-02', src: 'silbernagel', level: 'warn', title: `${label}: not settled the day after training`, msg: advice,
        why: `Pain on ${p.date} (${p.severity}/10) was higher than before the ${sess.date} session (${base}/10). The pain-monitoring model expects pain back to baseline by the next morning.`, data: [['Before', `${base}/10`], ['Next day', `${p.severity}/10`]] }); break; }
    }
  }
  return out;
};

/* ---------- all current flags (INS-03: each has a why) ---------- */
L.flags = (state, today, T) => {
  T = T || L.T(state); today = today || L.today(); const out = [];
  const ws = L.weekStart(today); const wc = L.weekCheck(state, ws, T);
  if (wc.spike) out.push({ id: 'spike|' + ws, req: 'LOAD-02', src: 'gabbett', level: 'warn', title: `Load is ${r1(wc.ratio)}× your 4-week average`,
    msg: 'Check the week: is the jump planned? A flag is a prompt, not a verdict.',
    why: `This week's load so far is ${Math.round(wc.load)} (RPE × minutes). The mean of the previous ${wc.baseWeeks} weeks is ${Math.round(wc.chronic)}. Your flag ratio is ${T.spikeRatio}.`,
    data: [['This week', Math.round(wc.load)], ['4-week average', Math.round(wc.chronic)], ['Ratio', r1(wc.ratio) + '×']] });
  if (wc.fSpike) out.push({ id: 'fspike|' + ws, req: 'LOAD-03', src: 'design', level: 'warn', title: wc.fRatio === Infinity ? 'Finger load started from zero this week' : `Finger load is ${r1(wc.fRatio)}× your 4-week average`,
    msg: 'Fingers adapt more slowly than muscle. Hold or trim hard hangs and limit attempts.',
    why: `Finger load = hang seconds under tension + ${T.nearLimitWeight} per attempt at or above your limit minus one V-grade. This week ${Math.round(wc.finger)} (${wc.tut} s hanging, ${wc.near} near-limit attempts) vs an average of ${Math.round(wc.fChronic || 0)}. Flag ratio ${T.fingerSpikeRatio}.`,
    data: [['This week', Math.round(wc.finger)], ['4-week average', Math.round(wc.fChronic || 0)]] });
  const days = L.climbDays(state);
  const run = L.streakEnding(days, today) || L.streakEnding(days, L.addDays(today, -1));
  if (run > T.maxConsecutive) out.push({ id: 'streak|' + today, req: 'LOAD-04', src: 'practice', level: 'warn', title: `${run} climbing days in a row`,
    msg: 'Take a rest day before the next climbing or hangboard session.', why: `Done sessions of climbing, board, hangboard or benchmark type on ${run} consecutive days; your limit is ${T.maxConsecutive}.`, data: [['Run', run + ' days']] });
  const hard = L.sorted(state).filter(s => L.isDone(s) && s.date <= today && L.isHardFinger(state, s, T) && L.diffDays(s.date, today) <= 7);
  for (let i = 1; i < hard.length; i++) {
    const h = L.gapHours(hard[i - 1], hard[i]);
    if (h < T.fingerGapH) out.push({ id: 'gap|' + hard[i].id, req: 'LOAD-05', src: 'magnusson', level: 'warn', title: `Hard finger sessions ${Math.round(h)} h apart`,
      msg: `Aim for ${T.fingerGapH} h between hard finger days.`, why: `${hard[i - 1].date} and ${hard[i].date} both had finger load at RPE ${T.hardRpe}+. Gap ${Math.round(h)} h, minimum ${T.fingerGapH} h.`,
      data: [['First', hard[i - 1].date], ['Second', hard[i].date], ['Gap', Math.round(h) + ' h']] });
  }
  out.push(...L.painFlags(state, today, T));
  // deload suggestion (LOAD-07, Should): N consecutive loading weeks (each ≥ 80% of its baseline) without a lighter week
  let streakW = 0; for (let i = 1; i <= 8; i++) { const c = L.weekCheck(state, L.addDays(ws, -7 * i), T); if (c.ratio != null && c.ratio >= 0.8 && c.n > 0) streakW++; else break; }
  if (streakW >= T.deloadWeeks) out.push({ id: 'deload|' + ws, req: 'LOAD-07', src: 'rogerson', level: 'info', title: `${streakW} loading weeks without a lighter one`, msg: 'Consider a deload week: about half the volume, same intensity.',
    why: `Each of the last ${streakW} weeks was at least 0.8× its 4-week average. Your suggestion point is ${T.deloadWeeks} weeks.`, data: [['Loading weeks', streakW]] });
  // missed planned sessions
  const missed = (state.sessions || []).filter(s => s.status === 'planned' && s.date < today && L.diffDays(s.date, today) <= 7);
  if (missed.length) out.push({ id: 'missed|' + today, req: 'PLAN-03', src: 'design', level: 'info', title: `${missed.length} planned session${missed.length > 1 ? 's' : ''} not logged`,
    msg: 'Log, skip with a reason, or reschedule.', why: `Planned before today and still open: ${missed.map(s => s.date + ' ' + (s.templateName || L.typeLabel(s.type))).join('; ')}.`, data: [] });
  return out;
};

/* ---------- plans (PLAN-01..04, PROG-02) ---------- */
L.blockFor = (state, date) => (state.blocks || []).find(b => date >= b.start && date <= b.end) || null;
L.seasonFor = (state, block) => block ? (state.seasons || []).find(s => s.id === block.seasonId) || null : null;
L.weekOfBlock = (block, date) => block ? Math.floor(L.diffDays(block.start, date) / 7) + 1 : null;
L.blockWeeks = block => Math.ceil((L.diffDays(block.start, block.end) + 1) / 7);
L.planFromTemplate = (t, date, extra = {}) => ({
  id: L.uid('s_'), date, time: '', type: t.type, status: 'planned', templateId: t.id, templateName: t.name,
  planned: { durationMin: t.durationMin, rpe: t.rpe, finger: !!t.finger, warmup: t.warmup, cooldown: t.cooldown, items: JSON.parse(JSON.stringify(t.items || [])) },
  venue: { io: 'indoor', name: '' }, climbs: [], sets: [], bench: [], createdAt: L.nowISO(), updatedAt: L.nowISO(), rev: 1, history: [], ...extra
});
// Fill the available days of a week from the block's focus mix, obeying equipment, availability, LOAD-04 and LOAD-05.
L.generateWeek = (state, ws, block, today) => {
  today = today || L.today(); const T = L.T(state); const avail = (state.profile && state.profile.availability) || {};
  const mix = (L.FOCUS_MIX[block.focus] || L.FOCUS_MIX.base).map(id => L.templateById(state, id)).filter(t => t && L.hasEquipment(state.profile, t.requires));
  const work = { ...state, sessions: [...(state.sessions || [])] }; const added = [];
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => L.addDays(ws, i)).filter(d => d >= today && d >= block.start && d <= block.end);
  for (const t of mix) {
    for (const d of days) {
      if (work.sessions.some(s => s.date === d && s.status !== 'skipped')) continue;
      const mins = +avail[L.dow(d)] || 0; if (mins < Math.min(t.durationMin, 30) || mins < t.durationMin * 0.75) continue;
      const cand = L.planFromTemplate(t, d, { blockId: block.id });
      if (L.checkPlacement(work, cand, d, T).some(w => !w.info)) continue;
      work.sessions.push(cand); added.push(cand); break;
    }
  }
  return added;
};
L.batteryFor = (state, block) => (state.sessions || []).find(s => s.blockId === block.id && s.templateId === 'bt_battery') || null;
// PROG-02: a retest on the last day of each block (moved earlier if that day is unavailable).
L.scheduleBattery = (state, block) => {
  const t = L.templateById(state, 'bt_battery'); const avail = (state.profile && state.profile.availability) || {};
  let d = block.end; for (let i = 0; i < 7; i++) { const x = L.addDays(block.end, -i); if (x < block.start) break; if ((+avail[L.dow(x)] || 0) >= 60) { d = x; break; } }
  return L.planFromTemplate(t, d, { blockId: block.id, auto: 'battery' });
};

L.itemTarget = it => it.kind === 'hang' ? `${it.sets}×${it.reps > 1 ? it.reps + '×' : ''}${it.hangS} s · ${it.edgeMm} mm · ${it.grip}${+it.addedKg ? ' · ' + (it.addedKg > 0 ? '+' : '') + it.addedKg + ' kg' : ''}`
  : it.kind === 'ex' ? `${it.sets}×${it.reps}${+it.loadKg ? ' @ ' + it.loadKg + ' kg' : ''}` : it.kind === 'climb' ? `${it.count} ${it.limit ? 'near-limit ' : ''}problems` : it.kind === 'run' ? `${it.min} min` : '';
L.setActual = x => x.kind === 'hang' ? `${x.sets}×${+x.reps > 1 ? x.reps + '×' : ''}${x.hangS} s · ${x.edgeMm} mm · ${x.grip}${+x.addedKg ? ' · ' + (x.addedKg > 0 ? '+' : '') + x.addedKg + ' kg' : ''}`
  : `${x.sets}×${x.reps}${+x.loadKg ? ' @ ' + x.loadKg + ' kg' : ''}`;
// PLAN-04: per planned item, the target and what was actually done.
L.planVsActual = s => {
  if (!s.planned) return [];
  return (s.planned.items || []).map(it => {
    let actual = '–', match = false;
    if (it.kind === 'hang' || it.kind === 'ex') {
      const x = (s.sets || []).find(y => y.name === it.name);
      if (x) { actual = L.setActual(x); match = ['sets', 'reps', 'hangS', 'edgeMm', 'addedKg', 'loadKg'].every(k => it[k] == null || +it[k] === +(x[k] || 0)) && (it.grip == null || it.grip === x.grip); }
    } else if (it.kind === 'climb') { const n = (s.climbs || []).length; actual = `${n} logged`; match = n >= (+it.count || 0) * 0.75; }
    else if (it.kind === 'run') { actual = s.durationMin ? s.durationMin + ' min' : '–'; match = Math.abs((+s.durationMin || 0) - it.min) <= it.min * 0.15; }
    else if (it.kind === 'bench') { actual = `${(s.bench || []).length} tests`; match = (s.bench || []).length > 0; }
    return { name: it.name, target: L.itemTarget(it), actual, match };
  });
};
L.statusFromPlan = s => {
  if (!s.planned) return 'done';
  const durOk = !s.planned.durationMin || Math.abs((+s.durationMin || 0) - s.planned.durationMin) <= s.planned.durationMin * 0.15;
  return durOk && L.planVsActual(s).every(r => r.match) ? 'done' : 'modified';
};
L.weekCompliance = (state, ws, today) => {
  today = today || L.today(); const we = L.addDays(ws, 6);
  const list = (state.sessions || []).filter(s => s.date >= ws && s.date <= we && s.planned);
  const c = { planned: list.length, done: 0, modified: 0, skipped: 0, missed: 0, upcoming: 0, pct: null, rows: [] };
  for (const s of list) {
    if (s.status === 'done') c.done++; else if (s.status === 'modified') c.modified++; else if (s.status === 'skipped') c.skipped++;
    else if (s.date < today) c.missed++; else c.upcoming++;
    if (L.isDone(s)) for (const r of L.planVsActual(s)) c.rows.push({ date: s.date, session: s.templateName || L.typeLabel(s.type), ...r });
  }
  const due = c.planned - c.upcoming; if (due > 0) c.pct = Math.round(100 * (c.done + c.modified) / due);
  return c;
};

/* ---------- bodyweight, benchmarks (PRF-02, PROG-01..03) ---------- */
L.bwOn = (state, date) => {
  const list = (state.bodyweight || []).slice().sort((a, b) => a.date.localeCompare(b.date)); if (!list.length) return null;
  let v = null; for (const b of list) { if (b.date <= date) v = +b.kg; else break; } return v == null ? +list[0].kg : v;
};
L.pctBW = (test, value, bw) => test && test.bw && bw ? r1(100 * (bw + +value) / bw) : null;
L.benchSeries = (state, testId) => {
  const out = []; const test = L.bench(testId);
  for (const s of L.sorted(state)) if (L.isDone(s)) for (const b of s.bench || []) if (b.testId === testId) {
    const bw = b.bwKg != null ? +b.bwKg : L.bwOn(state, s.date);
    out.push({ date: s.date, value: +b.value, bw, pct: L.pctBW(test, b.value, bw), sessionId: s.id, b });
  }
  return out;
};
L.goalProgress = (state, g, today) => {
  today = today || L.today(); let current = null, unit = '';
  if (g.metric === 'grade') {
    let best = null; for (const s of state.sessions || []) if (L.isDone(s)) for (const c of s.climbs || []) { const v = L.gradeV(c.grade, c.scale); if (c.sent && v != null && (best == null || v > best)) best = v; }
    current = best; unit = 'V';
  } else if (String(g.metric).startsWith('bench:')) {
    const ser = L.benchSeries(state, g.metric.slice(6)); current = ser.length ? ser[ser.length - 1].value : null; unit = (L.bench(g.metric.slice(6)) || {}).unit || '';
  } else if (g.metric === 'sessions') {
    const from = L.addDays(today, -27); current = r1((state.sessions || []).filter(s => L.isDone(s) && s.date >= from && s.date <= today && s.type !== 'rest').length / 4); unit = 'per week';
  } else { current = g.current != null && g.current !== '' ? +g.current : null; unit = g.unit || ''; }
  const target = +g.target; const base = g.baseline != null && g.baseline !== '' ? +g.baseline : null;
  let pct = null; if (current != null && target) pct = base != null && target !== base ? Math.max(0, Math.min(100, Math.round(100 * (current - base) / (target - base)))) : Math.max(0, Math.min(100, Math.round(100 * current / target)));
  return { current, target, unit, pct, daysLeft: g.deadline ? L.diffDays(today, g.deadline) : null };
};

/* ---------- grade pyramid (PROG-04) ---------- */
L.pyramid = (state, f = {}) => {
  const T = L.T(state); const rows = new Map(); const styles = {};
  for (const s of state.sessions || []) {
    if (!L.isDone(s)) continue;
    if (f.from && s.date < f.from) continue; if (f.to && s.date > f.to) continue;
    if (f.discipline && f.discipline !== 'all' && s.type !== f.discipline) continue;
    if (!f.discipline || f.discipline === 'all') { if (!['bouldering', 'board'].includes(s.type)) continue; }
    const io = (s.venue && s.venue.io) || 'indoor'; if (f.io && f.io !== 'all' && io !== f.io) continue;
    for (const c of s.climbs || []) {
      const v = L.gradeV(c.grade, c.scale); if (v == null) continue;
      if (!rows.has(v)) rows.set(v, { v, sends: 0, fails: 0 });
      const r = rows.get(v); if (c.sent) { r.sends++; styles[c.style || 'redpoint'] = (styles[c.style || 'redpoint'] || 0) + 1; } else r.fails++;
    }
  }
  const list = [...rows.values()].sort((a, b) => b.v - a.v);
  const cons = list.find(r => r.sends >= T.consistentN);
  return { rows: list, consistent: cons ? cons.v : null, hardest: (list.find(r => r.sends > 0) || {}).v ?? null, styles };
};

/* ---------- reviews (INS-01, INS-02) ---------- */
L.weeklyReview = (state, ws, today) => {
  today = today || L.today(); const T = L.T(state); const we = L.addDays(ws, 6);
  const end = we < today ? we : today;
  const inWeek = (state.sessions || []).filter(s => s.date >= ws && s.date <= we);
  const wc = L.weekCheck(state, ws, T); const comp = L.weekCompliance(state, ws, today);
  const prevWc = L.weekCheck(state, L.addDays(ws, -7), T);
  const doneDays = new Set(inWeek.filter(s => L.isDone(s) && s.type !== 'rest' && s.type !== 'mobility').map(s => s.date));
  const elapsed = L.diffDays(ws, end) + 1; const restDays = Math.max(0, elapsed - doneDays.size);
  const skips = inWeek.filter(s => s.status === 'skipped').map(s => ({ date: s.date, name: s.templateName || L.typeLabel(s.type), reason: s.skipReason || 'no reason' }));
  // new bests: hardest send of the week vs all earlier sends; benchmark PRs
  const bests = [];
  let prevBest = null, wkBest = null;
  for (const s of state.sessions || []) if (L.isDone(s)) for (const c of s.climbs || []) { const v = L.gradeV(c.grade, c.scale); if (!c.sent || v == null) continue; if (s.date < ws) prevBest = Math.max(prevBest ?? -9, v); else if (s.date <= we) wkBest = Math.max(wkBest ?? -9, v); }
  if (wkBest != null && (prevBest == null || wkBest > prevBest)) bests.push({ label: 'Hardest send so far', value: L.vLabel(wkBest) });
  for (const t of L.BENCH) { const ser = L.benchSeries(state, t.id); const before = ser.filter(x => x.date < ws).map(x => x.value); for (const x of ser.filter(x => x.date >= ws && x.date <= we)) if (!before.length || x.value > Math.max(...before)) bests.push({ label: t.name + ' best', value: `${x.value} ${t.unit}` }); }
  // pain trend per site
  const pain = []; for (const [, list] of L.painBySite(state)) {
    const wk = list.filter(p => p.date >= ws && p.date <= we).map(p => +p.severity), pr = list.filter(p => p.date >= L.addDays(ws, -7) && p.date < ws).map(p => +p.severity);
    if (wk.length || pr.length) pain.push({ site: L.siteLabel(list[list.length - 1]), now: wk.length ? r1(mean(wk)) : null, prev: pr.length ? r1(mean(pr)) : null });
  }
  const flags = L.flags(state, end, T);
  const hardS = inWeek.filter(s => L.isDone(s) && L.isHardFinger(state, s, T)); const warm = hardS.filter(s => s.warmupDone).length;
  return { ws, we, done: inWeek.filter(L.isDone).length, comp, wc, prevWc, restDays, skips, bests, pain, flags, warmup: { hard: hardS.length, warm } };
};
L.blockReview = (state, block) => {
  const T = L.T(state); const rows = [];
  for (const t of L.BENCH) {
    const ser = L.benchSeries(state, t.id); if (!ser.length) continue;
    const pre = ser.filter(x => x.date < L.addDays(block.start, 7)); const post = ser.filter(x => x.date >= L.addDays(block.start, 7) && x.date <= L.addDays(block.end, 7));
    const before = pre.length ? pre[pre.length - 1] : null; const after = post.length ? post[post.length - 1] : null;
    let verdict = 'not retested', change = null;
    if (before && after) {
      const a = t.bw && before.pct && after.pct ? before.pct : before.value, b = t.bw && before.pct && after.pct ? after.pct : after.value;
      change = a !== 0 ? r1(100 * (b - a) / Math.abs(a)) : (b > a ? 100 : b < a ? -100 : 0);
      verdict = Math.abs(change) <= T.flatBand ? 'flat' : change > 0 ? 'improved' : 'declined';
    } else if (after && !before) verdict = 'first test';
    rows.push({ test: t, before, after, change, verdict });
  }
  const goals = (state.goals || []).filter(g => (block.goalIds || []).includes(g.id)).map(g => ({ goal: g, p: L.goalProgress(state, g, block.end) }));
  return { rows, goals };
};

/* ---------- tracker health: the success measures, computed from the log ---------- */
const pct = (a, b) => b ? Math.round(100 * a / b) : null;
L.median = xs => { const a = xs.slice().sort((x, y) => x - y); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
L.trackerHealth = (state, from, to, today) => {
  today = today || L.today(); if (to > today) to = today; const T = L.T(state);
  const all = state.sessions || []; const inRange = all.filter(s => s.date >= from && s.date <= to);
  const due = inRange.filter(s => s.planned && !(s.status === 'planned' && s.date >= today));
  const answered = due.filter(s => s.status !== 'planned').length, completed = due.filter(L.isDone).length;
  const timed = inRange.filter(s => L.isDone(s) && +s.logSec > 0).map(s => +s.logSec);
  const ended = (state.blocks || []).filter(b => b.end >= from && b.end <= to && b.end < today);
  const retested = ended.filter(b => all.some(s => L.isDone(s) && (s.bench || []).length && s.date >= L.addDays(b.end, -7) && s.date <= L.addDays(b.end, 7)));
  const flags = L.flags(state, today, T); const decisions = (state.decisions || []).filter(d => d.date >= from && d.date <= to);
  const row = (key, label, value, target, better, detail, note) => ({ key, label, value, target, better, detail, note, ok: value == null ? null : better === 'low' ? value <= target : value >= target });
  return [
    row('logged', 'Planned sessions logged or skipped', pct(answered, due.length), 90, 'high', `${answered} of ${due.length} due`, 'Stands in for "sessions logged out of sessions trained": the app cannot see sessions you never log.'),
    row('time', 'Median time to log a session', timed.length ? Math.round(L.median(timed)) : null, 60, 'low', `${timed.length} log${timed.length === 1 ? '' : 's'} timed`, 'Timed from opening the log to saving it.'),
    row('compliance', 'Planned sessions done or modified', pct(completed, due.length), 80, 'high', `${completed} of ${due.length} due`),
    row('retest', 'Blocks retested at the end', pct(retested.length, ended.length), 100, 'high', `${retested.length} of ${ended.length} finished block${ended.length === 1 ? '' : 's'}`),
    row('why', 'Flags with a "why"', flags.length ? pct(flags.filter(f => f.why && L.SOURCES[f.src]).length, flags.length) : 100, 100, 'high', `${flags.length} flag${flags.length === 1 ? '' : 's'} right now`),
    row('decisions', 'Decisions changed by a flag or review', decisions.length, 1, 'high', 'Tap "I changed my plan because of this" under a flag\'s why.', 'Aim for at least one per block.')
  ];
};

/* ---------- edits with history (NFR-02) ---------- */
L.withHistory = (old, next) => {
  if (!old) return { ...next, createdAt: next.createdAt || L.nowISO(), updatedAt: L.nowISO(), rev: 1, history: [] };
  const { history, ...snap } = old;
  return { ...next, createdAt: old.createdAt, updatedAt: L.nowISO(), rev: (old.rev || 1) + 1, history: [...(history || []).slice(-9), { at: old.updatedAt, snap }] };
};

/* ---------- export / import (NFR-03) ---------- */
L.COLLECTIONS = ['bodyweight', 'goals', 'seasons', 'blocks', 'templates', 'sessions', 'pain', 'decisions'];
/* Data format version. Bump it whenever stored fields change, and add a step to L.migrate.
   1: v1 (3 Dec 2026). 2: adds the decisions list and session.logSec (v1.1). */
L.SCHEMA = 2;
L.schemaOf = data => +((data && data.profile && data.profile.schema) || (data && data.schema) || 1);
// Bring stored or imported data up to the current format. Steps only add or fill fields, so running it twice is harmless.
L.migrate = data => {
  const from = L.schemaOf(data);
  if (from > L.SCHEMA) throw new Error(`This data was saved by a newer version of the tracker (format ${from}, this app reads up to ${L.SCHEMA}). Reload the app to update it first.`);
  const out = { ...data };
  for (const k of L.COLLECTIONS) if (!Array.isArray(out[k])) out[k] = [];      // step 1 -> 2: decisions list
  if (out.profile && out.profile.setupDone && out.profile.schema !== L.SCHEMA) out.profile = { ...out.profile, schema: L.SCHEMA };
  return { data: out, from, changed: from !== L.SCHEMA || L.COLLECTIONS.some(k => !Array.isArray(data[k])) };
};
L.exportData = state => ({ app: 'climbing-training-tracker', schema: L.SCHEMA, exportedAt: L.nowISO(), profile: state.profile || {}, ...Object.fromEntries(L.COLLECTIONS.map(k => [k, state[k] || []])) });
L.importData = obj => {
  if (!obj || obj.app !== 'climbing-training-tracker') throw new Error('Not a tracker export file.');
  const out = { profile: obj.profile || {}, schema: obj.schema };
  for (const k of L.COLLECTIONS) { if (obj[k] != null && !Array.isArray(obj[k])) throw new Error(`"${k}" should be a list.`); out[k] = obj[k] || []; }
  const m = L.migrate(out).data; delete m.schema; return m;
};
const csvCell = v => { if (v == null) return ''; const s = Array.isArray(v) ? v.join(';') : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
L.toCSV = (rows, cols) => [cols.join(','), ...rows.map(r => cols.map(c => csvCell(r[c])).join(','))].join('\n');
L.exportCSVs = state => {
  const T = L.T(state); const ss = L.sorted(state);
  return {
    'sessions.csv': L.toCSV(ss.map(s => ({ ...s, load: L.sessionLoad(s), fingerLoad: L.isDone(s) ? L.sessionFinger(state, s, T).total : '', io: s.venue && s.venue.io, venue: s.venue && s.venue.name, distanceKm: s.run && s.run.distanceKm, avgHr: s.run && s.run.avgHr })),
      ['id', 'date', 'time', 'type', 'status', 'templateName', 'durationMin', 'rpe', 'load', 'fingerLoad', 'io', 'venue', 'skipReason', 'distanceKm', 'avgHr', 'notes', 'updatedAt']),
    'climbs.csv': L.toCSV(ss.flatMap(s => (s.climbs || []).map(c => ({ sessionId: s.id, date: s.date, ...c, v: L.gradeV(c.grade, c.scale), board: c.board, boardAngle: c.boardAngle }))),
      ['sessionId', 'date', 'grade', 'scale', 'v', 'style', 'attempts', 'sent', 'angle', 'holds', 'moves', 'board', 'boardAngle', 'name']),
    'sets.csv': L.toCSV(ss.flatMap(s => (s.sets || []).map(x => ({ sessionId: s.id, date: s.date, ...x }))), ['sessionId', 'date', 'kind', 'name', 'sets', 'reps', 'hangS', 'edgeMm', 'grip', 'addedKg', 'loadKg', 'restRepS', 'restSetS']),
    'benchmarks.csv': L.toCSV(ss.flatMap(s => (s.bench || []).map(b => ({ sessionId: s.id, date: s.date, ...b, unit: (L.bench(b.testId) || {}).unit, pctBW: L.pctBW(L.bench(b.testId), b.value, b.bwKg), temp: b.conditions && b.conditions.temp, conditions: b.conditions && b.conditions.notes }))),
      ['sessionId', 'date', 'testId', 'value', 'unit', 'bwKg', 'pctBW', 'edgeMm', 'grip', 'protocol', 'temp', 'conditions']),
    'pain.csv': L.toCSV(state.pain || [], ['id', 'date', 'site', 'side', 'finger', 'area', 'other', 'severity', 'onset', 'activity', 'sessionId', 'notes']),
    'bodyweight.csv': L.toCSV(state.bodyweight || [], ['id', 'date', 'kg'])
  };
};

/* ---------- run import from watch exports (LOG-09) ---------- */
const hav = (a, b) => { const R = 6371, t = Math.PI / 180; const dLa = (b[0] - a[0]) * t, dLo = (b[1] - a[1]) * t; const x = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * t) * Math.cos(b[0] * t) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const attr = (tag, name) => { const m = tag.match(new RegExp('\\b' + name + '="([^"]+)"')); return m ? +m[1] : null; };
const runOut = (startISO, endISO, km, hrs, source, secs) => {
  const st = new Date(startISO); if (isNaN(st)) throw new Error('No timestamps found in the file.');
  const durMin = secs != null ? secs / 60 : (new Date(endISO) - st) / 6e4;
  return { date: L.fmtD(st), time: `${pad(st.getHours())}:${pad(st.getMinutes())}`, durationMin: Math.round(durMin), distanceKm: km != null ? Math.round(km * 100) / 100 : null, avgHr: hrs.length ? Math.round(mean(hrs)) : null, source };
};
L.parseGPX = text => {
  const pts = []; const re = /<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/g; let m;
  while ((m = re.exec(text))) { const t = (m[2].match(/<time>([^<]+)<\/time>/) || [])[1]; const hr = (m[2].match(/<(?:\w+:)?hr>(\d+)</) || [])[1]; pts.push({ lat: attr(m[1], 'lat'), lon: attr(m[1], 'lon'), t, hr: hr ? +hr : null }); }
  if (!pts.length) throw new Error('No track points found in the GPX file.');
  let km = 0; for (let i = 1; i < pts.length; i++) if (pts[i].lat != null && pts[i - 1].lat != null) km += hav([pts[i - 1].lat, pts[i - 1].lon], [pts[i].lat, pts[i].lon]);
  const ts = pts.filter(p => p.t);
  return runOut(ts[0] && ts[0].t, ts.length && ts[ts.length - 1].t, km, pts.map(p => p.hr).filter(Boolean), 'gpx');
};
L.parseTCX = text => {
  const laps = text.match(/<Lap\b[\s\S]*?<\/Lap>/g) || []; if (!laps.length) throw new Error('No laps found in the TCX file.');
  let secs = 0, km = 0; const hrs = [];
  for (const lap of laps) {
    const head = lap.split(/<Track\b/)[0];
    secs += +((head.match(/<TotalTimeSeconds>([\d.]+)</) || [])[1] || 0); km += +((head.match(/<DistanceMeters>([\d.]+)</) || [])[1] || 0) / 1000;
    for (const h of lap.matchAll(/<HeartRateBpm>\s*<Value>(\d+)<\/Value>/g)) hrs.push(+h[1]);
  }
  const start = (text.match(/<Lap\s+StartTime="([^"]+)"/) || [])[1] || (text.match(/<Time>([^<]+)<\/Time>/) || [])[1];
  // HeartRateBpm inside laps includes the lap averages: use trackpoint values only when present
  const tpHr = [...text.matchAll(/<Trackpoint>[\s\S]*?<HeartRateBpm>\s*<Value>(\d+)<\/Value>[\s\S]*?<\/Trackpoint>/g)].map(x => +x[1]);
  return runOut(start, null, km, tpHr.length ? tpHr : hrs, 'tcx', secs);
};
L.parseCSV = text => {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
};
const toMin = (v, secs) => { v = String(v).trim(); if (/^\d+:\d{2}(:\d{2})?$/.test(v)) { const p = v.split(':').map(Number); return p.length === 3 ? p[0] * 60 + p[1] + p[2] / 60 : p[0] + p[1] / 60; } const n = parseFloat(v); return isNaN(n) ? null : secs ? n / 60 : n; };
L.parseRunCSV = text => {
  const rows = L.parseCSV(text); if (rows.length < 2) throw new Error('The CSV has no data rows.');
  const h = rows[0].map(x => x.trim().toLowerCase());
  const col = (...names) => h.findIndex(x => names.includes(x));
  const iDate = col('date', 'activity date', 'start time', 'start', 'start_time'), iType = col('type', 'activity type', 'sport');
  const iDurS = col('elapsed time', 'moving time', 'duration_s', 'seconds'), iDurM = col('duration_min', 'duration', 'minutes', 'time');
  const iDist = col('distance_km', 'distance', 'distance (km)', 'km'), iHr = col('avg_hr', 'average heart rate', 'avg hr', 'avg heart rate', 'heart rate'), iRpe = col('rpe');
  if (iDate < 0 || (iDurS < 0 && iDurM < 0)) throw new Error('Need at least a date column and a duration column.');
  const out = [];
  for (const r of rows.slice(1)) {
    if (iType >= 0 && r[iType] && !/run/i.test(r[iType])) continue;
    const st = new Date(r[iDate]); if (isNaN(st)) continue;
    const dur = iDurS >= 0 ? toMin(r[iDurS], true) : toMin(r[iDurM], false); if (!dur) continue;
    const hasTime = /\d:\d/.test(r[iDate]);
    out.push({ date: L.fmtD(st), time: hasTime ? `${pad(st.getHours())}:${pad(st.getMinutes())}` : '', durationMin: Math.round(dur), distanceKm: iDist >= 0 && r[iDist] !== '' ? Math.round(parseFloat(String(r[iDist]).replace(/,/g, '')) * 100) / 100 : null, avgHr: iHr >= 0 && r[iHr] !== '' ? Math.round(+r[iHr]) : null, rpe: iRpe >= 0 && r[iRpe] !== '' ? +r[iRpe] : null, source: 'csv' });
  }
  if (!out.length) throw new Error('No runs found in the CSV.');
  return out;
};
L.findDuplicateRun = (state, run) => (state.sessions || []).find(s => s.type === 'running' && s.date === run.date && L.isDone(s) && (
  (s.time && run.time && Math.abs(L.gapHours(s, run)) * 60 <= 15) || Math.abs((+s.durationMin || 0) - run.durationMin) <= Math.max(3, run.durationMin * 0.1))) || null;

if (typeof module !== 'undefined' && module.exports) module.exports = L; else root.Logic = L;
})(typeof window !== 'undefined' ? window : globalThis);
