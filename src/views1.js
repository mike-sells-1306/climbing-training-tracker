/* Views: loading, setup, today, log */
const ledCls = s => { const st = sessionStatus(s); return st === 'done' ? 'hand' : st === 'modified' ? 'hand mod' : st === 'skipped' ? 'foot' : st === 'missed' ? 'finish' : 'start'; };
const sessionsOn = d => L.sorted(D).filter(s => s.date === d);
const uchip = (label, path, val, cur, num) => chip(label, 'uset', { path, val, ...(num ? { num: 1 } : {}) }, String(cur) === String(val));
const dchip = (label, path, val, cur, num) => chip(label, 'dset', { path, val, ...(num ? { num: 1 } : {}) }, String(cur) === String(val));
const pchip = (label, path, val, cur, num) => chip(label, 'pset', { path, val, ...(num ? { num: 1 } : {}) }, String(cur) === String(val));
const schip = (label, path, val, cur, num) => chip(label, 'sset', { path, val, ...(num ? { num: 1 } : {}) }, String(cur) === String(val));
const field = (label, inner, hint = '') => `<label class="field"><span>${label}</span>${inner}${hint ? `<small class="muted">${hint}</small>` : ''}</label>`;
const numIn = (bind, val, attrs = '') => `<input inputmode="decimal" type="number" step="any" ${bind} data-num value="${esc(val ?? '')}" ${attrs}>`;

VIEWS.loading = () => `<section class="band"><p class="lead">Loading your training log…</p></section>`;

/* ---------- first-run setup (PRF-01..03, PLAN-01) ---------- */
VIEWS.setup = () => {
  const s = ui.setup || (ui.setup = { boulderScale: 'V', units: 'kg', bw: null, eq: { hangboard: true, edges: '20, 15, 10', board: 'none', boardAngle: 40, pullupBar: true, weights: false, gauge: false },
    av: { 0: 60, 1: 0, 2: 60, 3: 0, 4: 60, 5: 120, 6: 0 }, limitV: '', goal: { type: 'outcome', title: '', metric: 'grade', target: '', deadline: L.addDays(L.today(), 84) }, focus: 'base', weeks: 4, fill: true, err: '' });
  const ws = L.weekStart(L.today());
  return `<section class="band setup">
  <h1>Set up your tracker</h1>
  <p class="lead">Two minutes now so the planner only suggests what you can do, on the days you can do it. Everything can be changed later in Settings.</p>
  <div class="card"><h2>Climbing</h2>
    <p class="small muted">v1 covers bouldering and board climbing. Sport climbing arrives in v2.</p>
    <div class="row">${chip('Bouldering', 'noop', {}, true)}${chip('Board', 'noop', {}, true)}${chip('Sport (v2)', 'noop', {}, false, 'disabled')}</div>
    <div class="grid2">${field('Grade scale', `<div class="row">${uchip('V scale', 'setup.boulderScale', 'V', s.boulderScale)}${uchip('Font', 'setup.boulderScale', 'Font', s.boulderScale)}</div>`)}
    ${field('Units', `<div class="row">${uchip('kg', 'setup.units', 'kg', s.units)}${uchip('lb', 'setup.units', 'lb', s.units)}</div>`)}</div>
    ${field(`Bodyweight today (${s.units})`, `<input type="number" inputmode="decimal" step="any" data-ubind="setup.bw" data-num value="${esc(s.bw ?? '')}">`, 'Needed for % bodyweight on hang and pull-up tests.')}
    ${field('Hardest boulder grade you send now (optional)', `<select data-ubind="setup.limitV"><option value="">Not sure</option>${L.V_GRADES.map(v => `<option value="${v}" ${String(s.limitV) === String(v) ? 'selected' : ''}>${esc(L.vToDisplay(v, s.boulderScale))}</option>`).join('')}</select>`, 'Used to count near-limit attempts until you have logged some sends.')}
  </div>
  <div class="card"><h2>Equipment</h2>
    <div class="row wrap">${chip('Hangboard', 'utoggle', { path: 'setup.eq.hangboard' }, s.eq.hangboard)}${chip('Pull-up bar', 'utoggle', { path: 'setup.eq.pullupBar' }, s.eq.pullupBar)}${chip('Weights', 'utoggle', { path: 'setup.eq.weights' }, s.eq.weights)}${chip('Force gauge', 'utoggle', { path: 'setup.eq.gauge' }, s.eq.gauge)}</div>
    ${s.eq.hangboard ? field('Hangboard edges (mm)', `<input data-ubind="setup.eq.edges" value="${esc(s.eq.edges)}">`) : ''}
    ${field('Training board', `<div class="row wrap">${['none', 'Kilter', 'Moon', 'Tension', 'Other'].map(b => uchip(b === 'none' ? 'None' : b, 'setup.eq.board', b, s.eq.board)).join('')}</div>`)}
    ${s.eq.board !== 'none' ? field('Usual board angle (°)', `<input type="number" inputmode="numeric" data-ubind="setup.eq.boardAngle" data-num value="${esc(s.eq.boardAngle)}">`) : ''}
  </div>
  <div class="card"><h2>When you can train</h2><p class="small muted">Minutes available each day. The planner only schedules into these.</p>
    ${L.DOW.map((dn, i) => `<div class="avail"><span>${dn}</span><div class="row">${[0, 45, 60, 90, 120].map(m => uchip(m ? m + '' : 'Off', `setup.av.${i}`, m, s.av[i], true)).join('')}</div></div>`).join('')}
  </div>
  <div class="card"><h2>First goal</h2>
    <div class="row">${[['outcome', 'Send a grade'], ['performance', 'Get stronger'], ['process', 'Train consistently']].map(([v, l]) => uchip(l, 'setup.goal.type', v, s.goal.type)).join('')}</div>
    ${s.goal.type === 'outcome' ? field('Target grade', `<select data-ubind="setup.goal.target">${L.V_GRADES.map(v => `<option value="${v}" ${String(s.goal.target) === String(v) ? 'selected' : ''}>${esc(L.vToDisplay(v, s.boulderScale))}</option>`).join('')}</select>`)
      : s.goal.type === 'performance' ? field(`Max hang target (${s.units} added, 10 s on 20 mm)`, `<input type="number" inputmode="decimal" data-ubind="setup.goal.target" data-num value="${esc(s.goal.target)}">`)
      : field('Sessions per week', `<input type="number" inputmode="numeric" data-ubind="setup.goal.target" data-num value="${esc(s.goal.target)}">`)}
    ${field('Deadline', `<input type="date" data-ubind="setup.goal.deadline" value="${esc(s.goal.deadline)}">`)}
  </div>
  <div class="card"><h2>First training block</h2>
    <p class="small muted">Starts Monday ${esc(fmtShort(ws))}. A benchmark retest is scheduled on its last available day.</p>
    ${field('Focus', `<div class="row wrap">${L.FOCI.filter(f => f.id !== 'rest').map(f => uchip(f.label, 'setup.focus', f.id, s.focus)).join('')}</div>`)}
    ${field('Length', `<div class="row">${[3, 4, 5, 6].map(w => uchip(w + ' weeks', 'setup.weeks', w, s.weeks, true)).join('')}</div>`)}
    <label class="check"><input type="checkbox" data-ubind="setup.fill" ${s.fill ? 'checked' : ''}> Plan the rest of this week for me</label>
  </div>
  <p class="small muted">This tracker is a training log, not medical advice. Its flags are rules of thumb with published sources (see Settings), and it never diagnoses an injury.</p>
  ${s.err ? `<p class="err">${esc(s.err)}</p>` : ''}
  ${btn('Start training', 'finish-setup', {}, 'primary big')}
  </section>`;
};

/* ---------- Today ---------- */
VIEWS.today = () => {
  const today = L.today(), T = L.T(D), ws = L.weekStart(today), sel = ui.day || today;
  const block = L.blockFor(D, today), season = L.seasonFor(D, block);
  const flags = L.flags(D, today, T), wc = L.weekCheck(D, ws, T);
  const days = [...Array(7)].map((_, i) => L.addDays(ws, i));
  const strip = days.map(d => { const ss = sessionsOn(d); return `<button type="button" class="day ${d === today ? 'today' : ''} ${d === sel ? 'sel' : ''}" data-act="day" data-date="${d}" aria-label="${esc(fmtDay(d))}">
    <span class="dn">${L.DOW[L.dow(d)].slice(0, 2)}</span><b>${L.parseD(d).getDate()}</b><span class="leds">${ss.length ? ss.map(s => `<i class="led led-${ledCls(s)}"></i>`).join('') : '<i class="led led-off"></i>'}</span></button>`; }).join('');
  const list = sessionsOn(sel);
  const lastTypes = [...new Map(L.sorted(D).filter(L.isDone).reverse().map(s => [s.type, s])).values()].slice(0, 3);
  const climbSet = L.climbDays(D); const streak = L.streakEnding(climbSet, today) || L.streakEnding(climbSet, L.addDays(today, -1));
  const done = new Set(D.sessions.filter(s => L.isDone(s) && s.date >= ws && s.date <= today && !['rest', 'mobility'].includes(s.type)).map(s => s.date));
  const rest = L.diffDays(ws, today) + 1 - done.size;
  const goals = (D.goals || []).filter(g => g.status !== 'done' && g.status !== 'dropped');
  const conflicts = D.sessions.filter(s => s.conflict);
  return `<section class="band hero">
    <p class="eyebrow">${esc(fmtDay(today))}</p>
    <h1>${block ? `${esc(L.focusLabel(block.focus))} block, week ${L.weekOfBlock(block, today)} of ${L.blockWeeks(block)}` : 'No training block today'}</h1>
    <p class="muted">${season ? esc(season.name) + ' · ' : ''}${block ? `ends ${esc(fmtShort(block.end))}` : `${btn('Plan a block', 'tab', { tab: 'plan' }, 'link')}`}</p>
    <div class="week" role="group" aria-label="This week">${strip}</div>
    <div class="legend small muted"><span><i class="led led-start"></i>planned</span><span><i class="led led-hand"></i>done</span><span><i class="led led-foot"></i>skipped</span><span><i class="led led-finish"></i>missed</span></div>
  </section>
  <section class="band">
    ${conflicts.map(s => conflictBanner(s)).join('')}
    <div class="sec-h"><h2>${sel === today ? 'Today' : esc(fmtDay(sel))}</h2>${sel !== today ? btn('Back to today', 'day', { date: today }, 'link') : ''}</div>
    ${list.length ? list.map(s => sessionCard(s)).join('') : `<div class="card empty-day"><p>${sel > today ? 'Nothing planned.' : 'Nothing logged yet.'}</p>
      ${sel <= today ? `<div class="row wrap">${btn('Log a session', 'log-new', {}, 'primary')}${lastTypes.map(s => btn('Repeat ' + esc(sessionTitle(s).toLowerCase()), 'log-repeat', { id: s.id })).join('')}</div>` : btn('Add a session', 'add', { date: sel })}</div>`}
    ${list.length && sel <= today ? `<div class="row">${btn('Log another session', 'log-new', {}, 'ghost')}</div>` : ''}
  </section>
  ${backupNudge()}
  <section class="band">
    <div class="sec-h"><h2>Flags</h2><span class="count">${flags.length}</span></div>
    ${flags.length ? flags.map(flagCard).join('') : `<p class="muted">No flags. Load, finger load, spacing and pain are all inside your limits.</p>`}
  </section>
  <section class="band two">
    <div class="card"><h2>This week</h2>${loadPanel(wc, T)}
      <div class="kv"><span>Climbing days in a row</span><b>${streak}</b><span class="muted">limit ${T.maxConsecutive}</span></div>
      <div class="kv"><span>Rest days so far</span><b>${rest}</b><span class="muted">of ${L.diffDays(ws, today) + 1} days</span></div></div>
    <div class="card"><h2>Goals</h2>${goals.length ? goals.map(goalRow).join('') : `<p class="muted">No active goals.</p>`}${btn('Add a goal', 'goal-new', {}, 'link')}</div>
  </section>
  <section class="band"><div class="row wrap">${btn('Log pain', 'pain', {}, 'ghost')}${btn('Bodyweight', 'bw', {}, 'ghost')}${btn('Import runs', 'runs', {}, 'ghost')}</div>
    <p class="small muted note">Not medical advice. Flags are rules of thumb with sources listed in Settings.</p></section>`;
};
function backupAge() { const t = P().lastExport; return t ? L.diffDays(t.slice(0, 10), L.today()) : null; }
function backupNudge() {
  const age = backupAge(); const logged = D.sessions.filter(L.isDone).length;
  if (!logged || (age != null && age < 7)) return '';
  return `<section class="band"><div class="card backup"><div class="sec-h"><h2>Back up your log</h2></div>
    <p class="small">${age == null ? 'No backup yet.' : `Last backup ${age} days ago.`} Your log lives only on this device; a backup in iCloud Drive or Google Drive keeps it safe if the phone is lost or the app is removed.</p>
    ${btn('Back up now', 'backup', {}, 'primary')}</div></section>`;
}
function loadPanel(wc, T) {
  if (wc.baseWeeks < 2) return `<div class="kv"><span>Load so far</span><b>${Math.round(wc.load)}</b><span class="muted">RPE × min</span></div><div class="kv"><span>Finger load</span><b>${Math.round(wc.finger)}</b><span class="muted">${wc.tut} s hanging · ${wc.near} limit tries</span></div>
    <p class="small muted">Spike flags start once you have 2 weeks of logs to compare against.</p>`;
  const gauge = (v, avg, ratio) => { const max = Math.max(v, avg * ratio) * 1.15 || 1; return `<div class="gauge"><i style="width:${Math.min(100, 100 * v / max)}%" class="${v >= avg * ratio ? 'over' : ''}"></i><b style="left:${100 * avg / max}%" title="4-week average"></b><b class="lim" style="left:${100 * avg * ratio / max}%" title="flag line"></b></div>`; };
  return `<div class="kv"><span>Load</span><b>${Math.round(wc.load)}</b><span class="muted">avg ${Math.round(wc.chronic)} · ${r1(wc.ratio)}×</span></div>${gauge(wc.load, wc.chronic, T.spikeRatio)}
    <div class="kv"><span>Finger load</span><b>${Math.round(wc.finger)}</b><span class="muted">avg ${Math.round(wc.fChronic || 0)}${wc.fRatio != null && isFinite(wc.fRatio) ? ' · ' + r1(wc.fRatio) + '×' : ''}</span></div>${gauge(wc.finger, wc.fChronic || 0, T.fingerSpikeRatio)}
    <p class="small muted">Tick = 4-week average, magenta tick = flag line.</p>`;
}
function goalRow(g) {
  const p = L.goalProgress(D, g); const fmt = v => v == null ? '–' : g.metric === 'grade' ? L.vToDisplay(v, scale()) : String(g.metric).startsWith('bench:') && (L.bench(g.metric.slice(6)) || {}).bw ? U.w(v) + ' ' + U.u() : v;
  return `<div class="goal"><div class="kv"><span>${esc(g.title || 'Goal')}</span><b>${esc(fmt(p.current))}</b><span class="muted">of ${esc(fmt(p.target))}${p.daysLeft != null ? ` · ${p.daysLeft >= 0 ? p.daysLeft + ' days left' : 'past deadline'}` : ''}</span></div>${meter(p.pct || 0, 100)}<button type="button" class="link small" data-act="goal-edit" data-id="${esc(g.id)}">Edit</button></div>`;
}
function conflictBanner(s) {
  const t = s.conflict.theirs || {};
  return `<div class="card conflict"><strong>${esc(sessionTitle(s))} on ${esc(fmtShort(s.date))} was edited in two places.</strong>
    <p class="small">This version: ${sessionSummary(s)}. Other version: ${sessionSummary({ ...t, status: t.status || 'done' })}.</p>
    <div class="row">${btn('Keep this version', 'conflict-keep', { id: s.id })}${btn('Use the other version', 'conflict-theirs', { id: s.id })}</div></div>`;
}
function sessionCard(s, opts = {}) {
  const st = sessionStatus(s); const planned = s.status === 'planned';
  return `<article class="card sess">
    <div class="sess-h"><span class="led big led-${ledCls(s)}"></span><div class="grow"><h3>${esc(sessionTitle(s))}</h3><p class="muted small">${opts.date ? esc(fmtDay(s.date)) + ' · ' : ''}${sessionSummary(s)}</p></div>${pill(st)}</div>
    ${planned && s.planned ? `<ul class="targets">${(s.planned.items || []).map(i => `<li><span>${esc(i.name)}</span><span>${esc(L.itemTarget(i))}</span></li>`).join('')}</ul>${s.planned.warmup ? `<p class="small muted">Warm-up: ${esc(s.planned.warmup)}</p>` : ''}` : ''}
    <div class="row wrap">${planned ? btn('Log it', 'log-plan', { id: s.id }, 'primary') + btn('Skip', 'skip', { id: s.id }) + btn('Move', 'move', { id: s.id })
      : s.status === 'skipped' ? btn('Undo skip', 'unskip', { id: s.id }) + btn('Move', 'move', { id: s.id }) : btn('Edit', 'edit', { id: s.id }) + btn('Log pain', 'pain', { session: s.id })}</div>
  </article>`;
}

/* ---------- Log (LOG-01..05, LOG-09 runs, PROG-01 benchmarks) ---------- */
VIEWS.log = () => {
  const d = ui.draft || (ui.draft = newDraft());
  const climbing = ['bouldering', 'board', 'routes'].includes(d.type);
  const setsT = ['hangboard', 'strength', 'mobility'].includes(d.type);
  const types = L.TYPES.filter(t => t.id !== 'routes');
  return `<section class="band">
    <div class="sec-h"><h1>${d._isNew ? 'Log a session' : d._fromPlan ? 'Log: ' + esc(sessionTitle(d)) : 'Edit session'}</h1>${btn('Cancel', 'draft-cancel', {}, 'link')}</div>
    ${ui.draftConflict ? `<p class="err">This session changed on another device while you were editing. Saving keeps both versions for you to choose.</p>` : ''}
    ${d._fromPlan && d.planned ? `<div class="card plan-note"><strong>Plan</strong><ul class="targets">${(d.planned.items || []).map(i => `<li><span>${esc(i.name)}</span><span>${esc(L.itemTarget(i))}</span></li>`).join('')}</ul>
      <p class="small muted">Targets are filled in. Change anything you did differently, then add your RPE.</p></div>` : ''}
    <div class="card">
      <div class="row wrap types">${types.map(t => dchip(t.label, 'type', t.id, d.type)).join('')}</div>
      <div class="grid2">${field('Date', `<input type="date" data-bind="date" value="${esc(d.date)}" max="${L.addDays(L.today(), 0)}">`)}${field('Start time', `<input type="time" data-bind="time" value="${esc(d.time || '')}">`)}</div>
      ${d.type !== 'rest' ? `<div class="grid2">${field('Where', `<div class="row">${dchip('Indoor', 'venue.io', 'indoor', d.venue.io)}${dchip('Outdoor', 'venue.io', 'outdoor', d.venue.io)}</div>`)}
        ${field(d.venue.io === 'outdoor' ? 'Crag' : 'Gym', `<input data-bind="venue.name" value="${esc(d.venue.name || '')}" list="venues" autocomplete="off"><datalist id="venues">${[...new Set(D.sessions.map(s => s.venue && s.venue.name).filter(Boolean))].slice(0, 12).map(v => `<option value="${esc(v)}">`).join('')}</datalist>`)}</div>` : ''}
    </div>
    ${d.type !== 'rest' ? `<div class="card">
      <h2>Duration <span class="muted small">minutes</span></h2>
      <div class="row wrap">${[30, 45, 60, 75, 90, 120].map(m => dchip(String(m), 'durationMin', m, d.durationMin, true)).join('')}
        <span class="stepper">${btn('−5', 'dur', { delta: -5 })}<input class="num-mid" type="number" inputmode="numeric" data-bind="durationMin" data-num data-live value="${esc(d.durationMin ?? '')}" aria-label="Minutes">${btn('+5', 'dur', { delta: 5 })}</span></div>
      <h2>Session RPE <span class="muted small">how hard was the whole session, 0–10</span></h2>
      <div class="rpe">${[...Array(11)].map((_, i) => `<button type="button" class="${d.rpe === i ? 'on' : ''}" data-act="dset" data-path="rpe" data-val="${i}" data-num="1" aria-pressed="${d.rpe === i}">${i}</button>`).join('')}</div>
      <p class="small"><span class="muted">${d.rpe != null ? esc(RPE_LABEL[d.rpe]) : 'Rate it about 30 minutes after you finish.'}</span> · <b id="load-preview">${d.durationMin && d.rpe != null ? 'Load ' + Math.round(d.durationMin * d.rpe) : 'Load –'}</b></p>
    </div>` : ''}
    ${climbing ? climbsBlock(d) : ''}
    ${setsT ? setsBlock(d) : ''}
    ${d.type === 'benchmark' ? benchBlock(d) : ''}
    ${d.type === 'running' ? `<div class="card"><h2>Run</h2><div class="grid2">${field('Distance (km)', numIn('data-bind="run.distanceKm"', d.run.distanceKm))}${field('Average heart rate', numIn('data-bind="run.avgHr"', d.run.avgHr))}</div>${d.run.source ? `<p class="small muted">Imported from ${esc(d.run.source.toUpperCase())}</p>` : ''}</div>` : ''}
    <div class="card">
      ${L.isClimbDay(d.type) ? `<label class="check"><input type="checkbox" data-bind="warmupDone" ${d.warmupDone ? 'checked' : ''}> Warmed up properly</label>` : ''}
      ${field('Notes', `<textarea data-bind="notes" rows="2">${esc(d.notes || '')}</textarea>`)}
      ${btn('Log pain from this session', 'pain', { session: d.id }, 'ghost')}
    </div>
    <div id="draft-warns">${draftWarnings()}</div>
    <div class="savebar">${btn(d._fromPlan ? 'Save as done' : 'Save session', 'draft-save', {}, 'primary big')}
      ${d._fromPlan ? btn('Skip instead', 'skip', { id: d.id }) : ''}${!d._isNew && !d._fromPlan ? btn('History', 'history', { id: d.id }) + btn('Delete', 'del-session', { id: d.id }, 'danger') : ''}</div>
  </section>`;
};
function climbsBlock(d) {
  const c = d._cfg; const sc = scale(); const lim = L.limitV(D, d.date).v; const mid = lim ?? 4;
  const vs = L.V_GRADES.filter(v => v >= Math.max(-1, mid - 5) && v <= mid + 4);
  const grades = sc === 'Font' ? L.FONT.slice(1).filter(f => { const v = L.gradeV(f, 'Font'); return v >= Math.max(-1, mid - 5) && v <= mid + 4; }) : vs.map(L.vLabel);
  const near = lim != null ? lim - 1 : null;
  const list = (d.climbs || []).map((x, i) => ({ x, i })).reverse();
  return `<div class="card">
    <h2>Climbs <span class="muted small">${(d.climbs || []).length} logged · tap a grade to add</span></h2>
    <div class="row wrap">${['flash', 'redpoint', 'repeat', 'attempt'].map(s => dchip(s === 'attempt' ? 'Not sent' : s[0].toUpperCase() + s.slice(1), '_cfg.style', s, c.style)).join('')}</div>
    <div class="row"><span class="muted small">Attempts</span><span class="stepper">${btn('−', 'cfg-att', { delta: -1 })}<b class="num-mid">${c.attempts}</b>${btn('+', 'cfg-att', { delta: 1 })}</span></div>
    ${d.type === 'board' ? `<div class="grid2">${field('Board', `<div class="row wrap">${['Kilter', 'Moon', 'Tension', 'Other'].map(b => dchip(b, '_cfg.board', b, c.board)).join('')}</div>`)}${field('Angle (°)', numIn('data-bind="_cfg.boardAngle"', c.boardAngle))}</div>`
      : `<div class="row wrap"><span class="muted small">Angle</span>${L.ANGLES.map(a => dchip(a, '_cfg.angle', c.angle === a ? '' : a, c.angle === a ? '' : '__')).join('')}</div>`}
    <button type="button" class="link small" data-act="dtoggle" data-path="_cfg.tags">${c.tags ? 'Hide' : 'Add'} hold and move tags</button>
    ${c.tags ? `<div class="row wrap">${L.HOLDS.map(h => chip(h, 'cfg-tag', { field: 'holds', val: h }, c.holds.includes(h))).join('')}</div><div class="row wrap">${L.MOVES.map(m => chip(m, 'cfg-tag', { field: 'moves', val: m }, c.moves.includes(m))).join('')}</div>` : ''}
    <div class="grades">${grades.map(g => { const v = L.gradeV(g, sc); return `<button type="button" class="grade ${near != null && v >= near ? 'near' : ''}" data-act="climb-add" data-grade="${esc(g)}">${esc(g)}</button>`; }).join('')}</div>
    ${lim != null ? `<p class="small muted">Outlined grades count as near-limit finger load (your limit: ${esc(L.vToDisplay(lim, sc))}, ${esc(L.limitV(D, d.date).basis)}).</p>` : ''}
    <ul class="climbs">${list.map(({ x, i }) => `<li><span class="g">${esc(L.displayGrade(x.grade, x.scale, sc))}</span><span class="grow small">${esc([x.sent ? (x.style || 'sent') : 'not sent', x.board ? `${x.board} ${x.boardAngle || ''}°` : x.angle, ...(x.holds || []), ...(x.moves || [])].filter(Boolean).join(' · '))}</span>
      <span class="ctl"><span class="stepper" title="attempts">${btn('−', 'climb-att', { i, delta: -1 })}<b class="num-mid" aria-label="attempts">${x.attempts}×</b>${btn('+', 'climb-att', { i, delta: 1 })}</span>
      ${chip(x.sent ? 'Sent' : 'Not sent', 'climb-sent', { i }, x.sent)}<button type="button" class="icon-btn" data-act="climb-del" data-i="${i}" aria-label="Remove climb">${ICON.close}</button></span></li>`).join('')}</ul>
  </div>`;
}
function setsBlock(d) {
  const planned = d.planned ? d.planned.items || [] : [];
  const row = (x, i) => { const tgt = planned.find(p => p.name === x.name); const b = k => `data-bind="sets.${i}.${k}"`;
    return `<div class="setrow"><div class="row"><input class="grow" ${b('name')} value="${esc(x.name || '')}" aria-label="Exercise name"><button type="button" class="icon-btn" data-act="set-del" data-i="${i}" aria-label="Remove">${ICON.close}</button></div>
    ${tgt ? `<p class="small muted">Target: ${esc(L.itemTarget(tgt))}</p>` : ''}
    ${x.kind === 'hang' ? `<div class="grid4">${field('Sets', numIn(b('sets'), x.sets))}${field('Reps', numIn(b('reps'), x.reps))}${field('Hang s', numIn(b('hangS'), x.hangS))}${field('Edge mm', numIn(b('edgeMm'), x.edgeMm))}
      ${field(`Added ${U.u()}`, `<input type="number" inputmode="decimal" step="any" ${b('addedKg')} data-kg value="${esc(U.w(x.addedKg))}">`)}${field('Rest reps s', numIn(b('restRepS'), x.restRepS))}${field('Rest sets s', numIn(b('restSetS'), x.restSetS))}
      ${field('Grip', `<select ${b('grip')}>${L.GRIPS.map(g => `<option ${x.grip === g ? 'selected' : ''}>${g}</option>`).join('')}</select>`)}</div>`
      : `<div class="grid4">${field('Sets', numIn(b('sets'), x.sets))}${field('Reps', numIn(b('reps'), x.reps))}${field(`Load ${U.u()}`, `<input type="number" inputmode="decimal" step="any" ${b('loadKg')} data-kg value="${esc(U.w(x.loadKg))}">`)}</div>`}</div>`; };
  return `<div class="card"><h2>Exercises</h2>${(d.sets || []).map(row).join('') || '<p class="muted small">No exercises yet.</p>'}
    <div class="row wrap">${btn('+ Hang', 'set-add', { kind: 'hang' })}${btn('+ Exercise', 'set-add', { kind: 'ex' })}${(d.sets || []).length ? btn('Repeat last row', 'set-copy') : ''}</div></div>`;
}
function benchBlock(d) {
  const tests = L.BENCH.filter(t => L.hasEquipment(P(), t.requires));
  return `<div class="card"><h2>Benchmarks</h2><p class="small muted">Same protocol, same warm-up, every time. Record conditions so tests stay comparable.</p>
    <div class="grid2">${field(`Bodyweight today (${U.u()})`, `<input type="number" inputmode="decimal" step="any" data-bind="_bw" data-kg data-live value="${esc(U.w(d._bw))}">`)}${field('Temperature (°C)', numIn('data-bind="_cond.temp"', d._cond.temp))}</div>
    ${field('Conditions', `<input data-bind="_cond.notes" value="${esc(d._cond.notes || '')}" placeholder="e.g. evening, home board, humid">`)}
    ${tests.map(t => { const b = (d._bench[t.id] = d._bench[t.id] || { value: null, edgeMm: t.id === 'maxhang' ? 20 : null, grip: t.id === 'maxhang' ? 'half crimp' : null });
      return `<div class="bench"><div class="kv"><strong>${esc(t.name)}</strong><span class="muted small">${esc(t.unit === 'kg added' ? U.u() + ' added' : t.unit)}</span></div><p class="small muted">${esc(t.protocol)}</p>
      <div class="grid4">${field('Result', `<input type="number" inputmode="decimal" step="any" data-bind="_bench.${t.id}.value" ${t.bw ? 'data-kg' : 'data-num'} data-live value="${esc(t.bw ? U.w(b.value) : b.value ?? '')}">`)}
      ${t.id === 'maxhang' ? field('Edge mm', numIn(`data-bind="_bench.${t.id}.edgeMm"`, b.edgeMm)) + field('Grip', `<select data-bind="_bench.${t.id}.grip">${L.GRIPS.map(g => `<option ${b.grip === g ? 'selected' : ''}>${g}</option>`).join('')}</select>`) : ''}</div>
      ${t.bw ? `<p class="small"><b data-pctbw="${t.id}"></b></p>` : ''}</div>`; }).join('')}
    ${tests.length < L.BENCH.length ? `<p class="small muted">Hidden: ${L.BENCH.filter(t => !tests.includes(t)).map(t => esc(t.name)).join(', ')} (needs equipment you have not listed).</p>` : ''}</div>`;
}
