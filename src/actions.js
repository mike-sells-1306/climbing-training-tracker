/* Sheets (bottom dialogs) and actions */
const findS = id => D.sessions.find(s => s.id === id);
const saveS = (old, next) => { const s = L.withHistory(old, next); Store.saveSession(s); return s; };
const parseVal = d => d.num ? (d.val === '' ? null : +d.val) : d.val === 'true' ? true : d.val === 'false' ? false : d.val;

/* ---------- sheets ---------- */
SHEETS.skip = s => `<p>Why are you skipping ${esc(sessionTitle(findS(s.id) || {}))}? The reason shows up in the weekly review.</p>
  <div class="row wrap">${L.SKIP_REASONS.map(r => btn(r[0].toUpperCase() + r.slice(1), 'skip-do', { reason: r }, 'big')).join('')}</div>`;
SHEETS.move = s => { const ses = findS(s.id); if (!ses) return ''; const ws = L.checkPlacement(D, ses, s.date);
  return `<p>Moving <b>${esc(sessionTitle(ses))}</b> from ${esc(fmtDay(ses.date))}. Spacing checks re-run for the new day.</p>
  ${field('New date', `<input type="date" data-sbind="date" value="${esc(s.date)}">`)}
  ${ws.length ? warnList(ws) : `<p class="ok">No spacing problems on ${esc(fmtDay(s.date))}.</p>`}
  <div class="row wrap">${btn(ws.some(w => !w.info) ? 'Move anyway' : 'Move', 'move-do', {}, 'primary')}${btn('Find the next good day', 'move-suggest')}</div>`; };
SHEETS.session = s => { const ses = findS(s.id); if (!ses) return '<p>Session not found.</p>';
  return `${sessionCard(ses, { date: true })}${L.isDone(ses) && ses.planned ? `<table class="stack"><thead><tr><th>Exercise</th><th>Target</th><th>Actual</th></tr></thead><tbody>${L.planVsActual(ses).map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.target)}</td><td>${esc(r.actual)}</td></tr>`).join('')}</tbody></table>` : ''}
  <div class="row wrap">${btn('Delete', 'del-session', { id: ses.id }, 'danger')}</div>`; };
SHEETS.add = s => {
  const tpls = L.templatesFor(D); const t = s.tpl ? L.templateById(D, s.tpl) : null;
  if (t) { const cand = L.planFromTemplate(t, s.date); const ws = L.checkPlacement(D, cand, s.date);
    return `<p><b>${esc(t.name)}</b> on ${esc(fmtDay(s.date))} · ${t.durationMin} min · RPE ${t.rpe}</p><ul class="targets">${t.items.map(i => `<li><span>${esc(i.name)}</span><span>${esc(L.itemTarget(i))}</span></li>`).join('')}</ul>
      ${t.warmup ? `<p class="small muted">Warm-up: ${esc(t.warmup)}. Cool-down: ${esc(t.cooldown || '–')}</p>` : ''}${warnList(ws)}
      <div class="row wrap">${btn(ws.some(w => !w.info) ? 'Add anyway' : 'Add to plan', 'add-do', {}, 'primary')}${btn('Back', 'sset', { path: 'tpl', val: '' })}</div>`; }
  return `<p>Pick a template for ${esc(fmtDay(s.date))}. Only templates your equipment supports are listed.</p><ul class="tpls pick">${tpls.map(x => `<li><button type="button" class="plan-s" data-act="sset" data-path="tpl" data-val="${esc(x.id)}"><span class="grow"><b>${esc(x.name)}</b><small class="muted">${esc(L.typeLabel(x.type))} · ${x.durationMin} min · RPE ${x.rpe}${x.finger ? ' · finger load' : ''}</small></span></button></li>`).join('')}</ul>
    ${s.date <= L.today() ? `<p class="small">Or ${btn('log a session for this day', 'log-new', { date: s.date }, 'link')}</p>` : ''}`;
};
SHEETS.fill = s => s.list.length ? `<p>Suggested for the week of ${esc(fmtShort(s.ws))}, from your block focus, equipment and availability. Each one passes the spacing checks.</p>
  <ul class="plain">${s.list.map(x => `<li class="kv"><span>${esc(fmtDay(x.date))}</span><b>${esc(x.templateName)}</b><span class="muted">${x.planned.durationMin} min</span></li>`).join('')}</ul>${btn(`Add ${s.list.length} sessions`, 'fill-do', {}, 'primary')}`
  : `<p>No free day fits another session this week without breaking availability or spacing rules.</p>`;
SHEETS.block = s => { const b = s.b; const seasons = D.seasons || [];
  return `${field('Focus', `<div class="row wrap">${L.FOCI.map(f => schip(f.label, 'b.focus', f.id, b.focus)).join('')}</div>`)}
  <div class="grid2">${field('Starts (Monday)', `<input type="date" data-sbind="b.start" value="${esc(b.start)}">`)}${field('Length', `<div class="row">${[3, 4, 5, 6].map(w => schip(String(w) + ' wk', 'b.weeks', w, b.weeks, true)).join('')}</div>`)}</div>
  ${field('Season', `<div class="row wrap">${seasons.map(x => schip(esc(x.name), 'b.seasonId', x.id, b.seasonId)).join('')}${schip('New season', 'b.seasonId', 'new', b.seasonId)}</div>`)}
  ${b.seasonId === 'new' ? field('Season name', `<input data-sbind="b.seasonName" value="${esc(b.seasonName || '')}">`) : ''}
  ${field('Goals this block serves', (D.goals || []).length ? `<div class="row wrap">${D.goals.map(g => chip(esc(g.title || 'Goal'), 'b-goal', { id: g.id }, (b.goalIds || []).includes(g.id))).join('')}</div>` : '<span class="muted small">No goals yet.</span>')}
  <p class="small muted">Ends ${esc(fmtShort(L.addDays(b.start, b.weeks * 7 - 1)))}. The benchmark battery is scheduled on its last available day.</p>
  ${s.err ? `<p class="err">${esc(s.err)}</p>` : ''}<div class="row wrap">${btn('Save block', 'block-save', {}, 'primary')}${b.id ? btn('Delete block', 'block-del', {}, 'danger') : ''}</div>`; };
SHEETS.goal = s => { const g = s.g; const metrics = [['grade', 'Hardest boulder sent'], ...L.BENCH.map(t => ['bench:' + t.id, t.name]), ['sessions', 'Sessions per week'], ['custom', 'Something else']];
  const isKg = String(g.metric).startsWith('bench:') && (L.bench(g.metric.slice(6)) || {}).bw;
  const tIn = (k) => g.metric === 'grade' ? `<select data-sbind="g.${k}">${['', ...L.V_GRADES].map(v => `<option value="${v}" ${String(g[k] ?? '') === String(v) ? 'selected' : ''}>${v === '' ? '–' : esc(L.vToDisplay(v, scale()))}</option>`).join('')}</select>`
    : `<input type="number" inputmode="decimal" step="any" data-sbind="g.${k}" ${isKg ? 'data-kg' : 'data-num'} value="${esc(isKg ? U.w(g[k]) : g[k] ?? '')}">`;
  return `${field('Type', `<div class="row">${[['outcome', 'Outcome'], ['performance', 'Performance'], ['process', 'Process']].map(([v, l]) => schip(l, 'g.type', v, g.type)).join('')}</div>`)}
  ${field('Goal', `<input data-sbind="g.title" value="${esc(g.title || '')}" placeholder="e.g. Send V7 at the gym">`)}
  ${field('Measured by', `<select data-sbind="g.metric">${metrics.map(([v, l]) => `<option value="${v}" ${g.metric === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`)}
  <div class="grid2">${field('Starting point', tIn('baseline'))}${field('Target' + (isKg ? ` (${U.u()} added)` : ''), tIn('target'))}</div>
  ${g.metric === 'custom' ? `<div class="grid2">${field('Current value', `<input type="number" step="any" data-sbind="g.current" data-num value="${esc(g.current ?? '')}">`)}${field('Unit', `<input data-sbind="g.unit" value="${esc(g.unit || '')}">`)}</div>` : ''}
  ${field('Deadline', `<input type="date" data-sbind="g.deadline" value="${esc(g.deadline || '')}">`)}
  ${field('Status', `<div class="row">${['active', 'done', 'dropped'].map(v => schip(v, 'g.status', v, g.status || 'active')).join('')}</div>`)}
  ${s.err ? `<p class="err">${esc(s.err)}</p>` : ''}<div class="row wrap">${btn('Save goal', 'goal-save', {}, 'primary')}${D.goals.some(x => x.id === g.id) ? btn('Delete', 'goal-del', {}, 'danger') : ''}</div>`; };
SHEETS.template = s => { const t = s.t; const b = (i, k) => `data-sbind="t.items.${i}.${k}"`;
  return `${field('Name', `<input data-sbind="t.name" value="${esc(t.name || '')}">`)}
  ${field('Type', `<div class="row wrap">${L.TYPES.filter(x => !['rest', 'routes'].includes(x.id)).map(x => schip(x.label, 't.type', x.id, t.type)).join('')}</div>`)}
  <div class="grid2">${field('Minutes', `<input type="number" data-sbind="t.durationMin" data-num value="${esc(t.durationMin)}">`)}${field('Target RPE', `<input type="number" min="0" max="10" data-sbind="t.rpe" data-num value="${esc(t.rpe)}">`)}</div>
  <label class="check"><input type="checkbox" data-sbind="t.finger" ${t.finger ? 'checked' : ''}> Loads the fingers hard (counts for the 48 h check)</label>
  ${field('Warm-up', `<input data-sbind="t.warmup" value="${esc(t.warmup || '')}">`)}${field('Cool-down', `<input data-sbind="t.cooldown" value="${esc(t.cooldown || '')}">`)}
  <h3>Main sets</h3>${t.items.map((it, i) => `<div class="setrow"><div class="row"><input class="grow" ${b(i, 'name')} value="${esc(it.name || '')}"><button type="button" class="icon-btn" data-act="tpl-del-item" data-i="${i}" aria-label="Remove">${ICON.close}</button></div>
    <div class="grid4">${it.kind === 'hang' ? ['sets', 'reps', 'hangS', 'edgeMm', 'addedKg', 'restSetS'].map(k => field(k, `<input type="number" step="any" ${b(i, k)} data-num value="${esc(it[k] ?? '')}">`)).join('') + field('grip', `<select ${b(i, 'grip')}>${L.GRIPS.map(g => `<option ${it.grip === g ? 'selected' : ''}>${g}</option>`).join('')}</select>`)
      : it.kind === 'ex' ? ['sets', 'reps', 'loadKg'].map(k => field(k, `<input type="number" step="any" ${b(i, k)} data-num value="${esc(it[k] ?? '')}">`)).join('')
      : it.kind === 'climb' ? field('problems', `<input type="number" ${b(i, 'count')} data-num value="${esc(it.count ?? '')}">`) + `<label class="check"><input type="checkbox" ${b(i, 'limit')} ${it.limit ? 'checked' : ''}> near limit</label>`
      : it.kind === 'run' ? field('minutes', `<input type="number" ${b(i, 'min')} data-num value="${esc(it.min ?? '')}">`) : ''}</div></div>`).join('')}
  <div class="row wrap">${['hang', 'ex', 'climb', 'run'].map(k => btn('+ ' + { hang: 'Hang', ex: 'Exercise', climb: 'Climbing', run: 'Run' }[k], 'tpl-add-item', { kind: k })).join('')}</div>
  ${s.err ? `<p class="err">${esc(s.err)}</p>` : ''}<div class="row wrap">${btn('Save template', 'tpl-save', {}, 'primary')}${(D.templates || []).some(x => x.id === t.id) ? btn('Delete', 'tpl-del', {}, 'danger') : ''}</div>`; };
SHEETS.pain = s => { const p = s.p; const recent = [...L.painBySite(D).values()].map(l => l[l.length - 1]).filter(x => +x.severity > 0).slice(-4);
  const daySessions = D.sessions.filter(x => x.date === p.date && L.isDone(x));
  return `${recent.length ? field('Same site as before', `<div class="row wrap">${recent.map(r => chip(esc(L.siteLabel(r)), 'pain-repeat', { key: L.siteKey(r) }, L.siteKey(r) === L.siteKey(p))).join('')}</div>`) : ''}
  ${field('Where', `<div class="row wrap">${L.PAIN_SITES.map(x => schip(x, 'p.site', x, p.site)).join('')}</div>`)}
  ${field('Side', `<div class="row">${schip('Left', 'p.side', 'L', p.side)}${schip('Right', 'p.side', 'R', p.side)}${schip('Both / n/a', 'p.side', '', p.side)}</div>`)}
  ${p.site === 'finger' ? field('Finger', `<div class="row wrap">${L.FINGERS.map(x => schip(x, 'p.finger', x, p.finger)).join('')}</div>`) + field('Area', `<div class="row wrap">${L.FINGER_AREAS.map(x => schip(x, 'p.area', x, p.area)).join('')}</div>`) : ''}
  ${p.site === 'other' ? field('Describe', `<input data-sbind="p.other" value="${esc(p.other || '')}">`) : ''}
  ${field('Severity right now (0 = none, 10 = worst)', `<div class="rpe">${[...Array(11)].map((_, i) => `<button type="button" class="${p.severity === i ? 'on' : ''}" data-act="sset" data-path="p.severity" data-val="${i}" data-num="1">${i}</button>`).join('')}</div>`)}
  <div class="grid2">${field('Date', `<input type="date" data-sbind="p.date" value="${esc(p.date)}">`)}${field('Started on', `<input type="date" data-sbind="p.onset" value="${esc(p.onset || p.date)}">`)}</div>
  ${field('During what', `<div class="row wrap">${['bouldering', 'board', 'hangboard', 'strength', 'outside training'].map(x => schip(x, 'p.activity', x, p.activity)).join('')}</div>`)}
  ${daySessions.length ? field('Session', `<select data-sbind="p.sessionId"><option value="">Not linked</option>${daySessions.map(x => `<option value="${esc(x.id)}" ${p.sessionId === x.id ? 'selected' : ''}>${esc(sessionTitle(x))}</option>`).join('')}</select>`) : p.sessionId ? '<p class="small muted">Linked to the session you are logging.</p>' : ''}
  ${field('Notes', `<input data-sbind="p.notes" value="${esc(p.notes || '')}">`)}
  <p class="small muted">Private to you. The tracker charts pain and flags trends; it never diagnoses.</p>
  ${s.err ? `<p class="err">${esc(s.err)}</p>` : ''}${btn('Save', 'pain-save', {}, 'primary big')}`; };
SHEETS.bw = s => `<div class="grid2">${field('Date', `<input type="date" data-sbind="date" value="${esc(s.date)}">`)}${field(`Weight (${U.u()})`, `<input type="number" inputmode="decimal" step="any" data-sbind="kg" data-kg value="${esc(U.w(s.kg))}">`)}</div>${s.err ? `<p class="err">${esc(s.err)}</p>` : ''}${btn('Save', 'bw-save', {}, 'primary')}`;
SHEETS.runs = s => {
  if (!s.runs) return `<p>Choose GPX or TCX files exported from your watch (Garmin Connect, Strava, Coros and others), or a CSV with date, duration and distance columns. Strava’s bulk-export activities.csv works too.</p>
    <input type="file" data-file="runs" accept=".gpx,.tcx,.csv,application/gpx+xml,text/csv" multiple>${s.err ? `<p class="err">${esc(s.err)}</p>` : ''}`;
  const n = s.runs.filter(r => r.include).length; const missing = s.runs.filter(r => r.include && r.rpe == null).length;
  return `<p>${s.runs.length} run${s.runs.length > 1 ? 's' : ''} found. Add an RPE to each so it counts toward your load.</p>
    <div class="row wrap"><span class="small muted">Set all to</span>${[3, 4, 5, 6, 7].map(v => chip(String(v), 'runs-all', { val: v })).join('')}</div>
    <ul class="runs">${s.runs.map((r, i) => `<li class="${r.include ? '' : 'off'}"><label class="check"><input type="checkbox" data-sbind="runs.${i}.include" ${r.include ? 'checked' : ''}><span><b>${esc(fmtDay(r.date))}${r.time ? ' ' + esc(r.time) : ''}</b> · ${r.durationMin} min${r.distanceKm != null ? ' · ' + r.distanceKm + ' km' : ''}${r.avgHr ? ' · ' + r.avgHr + ' bpm' : ''}${r.dup ? ' · <span class="pill p-skipped">already logged</span>' : ''}</span></label>
      <div class="rpe sm">${[...Array(11)].map((_, k) => `<button type="button" class="${r.rpe === k ? 'on' : ''}" data-act="sset" data-path="runs.${i}.rpe" data-val="${k}" data-num="1">${k}</button>`).join('')}</div></li>`).join('')}</ul>
    ${s.errs && s.errs.length ? `<p class="err">${s.errs.map(esc).join('<br>')}</p>` : ''}
    ${missing ? `<p class="small muted">${missing} run${missing > 1 ? 's need' : ' needs'} an RPE.</p>` : ''}${btn(`Import ${n} run${n === 1 ? '' : 's'}`, 'runs-do', {}, 'primary')}`;
};
SHEETS.importJson = s => !s.data ? `<p>Choose a JSON file exported from this tracker.</p><input type="file" data-file="json" accept=".json,application/json">${s.err ? `<p class="err">${esc(s.err)}</p>` : ''}`
  : s.busy ? `<p>Importing… ${s.done || 0} of ${s.total || '?'} items written.</p>`
  : `<p>The file holds ${s.data.sessions.length} sessions, ${s.data.pain.length} pain entries, ${s.data.blocks.length} blocks and ${s.data.goals.length} goals, exported ${esc((s.exportedAt || '').slice(0, 10))}.</p>
    <p class="err">Importing replaces everything currently in the tracker. Export first if you want to keep it.</p>${btn('Replace all data', 'import-do', {}, 'danger')}`;
SHEETS.confirm = s => `<p>${esc(s.msg)}</p><div class="row">${btn('Cancel', 'close-sheet')}${btn(s.label || 'Confirm', s.act, { id: s.id || '' }, 'danger')}</div>`;
SHEETS.history = s => { const ses = findS(s.id) || ui.draft; const h = (ses && ses.history) || [];
  return h.length ? `<p class="small muted">Earlier versions of this session, newest first. Restoring keeps the current one in history.</p><ul class="plain">${h.slice().reverse().map((v, ri) => { const i = h.length - 1 - ri; return `<li class="kv"><span>${esc((v.at || '').replace('T', ' ').slice(0, 16))}</span><span class="small">${sessionSummary(v.snap)}</span>${btn('Restore', 'restore', { id: s.id, i })}</li>`; }).join('')}</ul>` : '<p>No earlier versions.</p>'; };
SHEETS.copy = s => `<p>Downloads are not available here. Copy the text below and save it as <b>${esc(s.filename)}</b>.</p><textarea readonly rows="8" class="mono">${esc(s.text)}</textarea>${btn('Copy', 'copy-text', {}, 'primary')}`;

/* ---------- actions ---------- */
Object.assign(ACT, {
  noop() {},
  tab: d => { if (d.tab === 'log' && !ui.draft) ui.draft = null; location.hash = d.tab; },
  settings: () => { location.hash = 'settings'; },
  why: d => { ui.open[d.id] = !ui.open[d.id]; render(); },
  day: d => { ui.day = d.date === L.today() ? null : d.date; render(); },
  uset: d => { setPath(ui, d.path, parseVal(d)); render(); },
  utoggle: d => { setPath(ui, d.path, !getPath(ui, d.path)); render(); },
  sset: d => { setPath(ui.sheet, d.path, parseVal(d)); renderSheet(); },
  dset: d => { setPath(ui.draft, d.path, parseVal(d)); ui.draftChanged = true; if (d.path === 'type' && ui.draft.type === 'benchmark') ui.draft._bw = ui.draft._bw ?? L.bwOn(D, ui.draft.date); render(); },
  dtoggle: d => { setPath(ui.draft, d.path, !getPath(ui.draft, d.path)); render(); },
  pset: d => { const p = clone(P()); setPath(p, d.path, parseVal(d)); Store.saveProfile(p); render(); },
  ptoggle: d => { const p = clone(P()); setPath(p, d.path, !getPath(p, d.path)); Store.saveProfile(p); render(); },
  dur: d => { ui.draft.durationMin = Math.max(0, (+ui.draft.durationMin || 0) + +d.delta); render(); },
  'cfg-att': d => { const c = ui.draft._cfg; c.attempts = Math.max(1, c.attempts + +d.delta); render(); },
  'cfg-tag': d => { const a = ui.draft._cfg[d.field]; const i = a.indexOf(d.val); if (i >= 0) a.splice(i, 1); else a.push(d.val); render(); },
  'climb-add': d => { ui.draftChanged = true; const c = ui.draft._cfg; const isBoard = ui.draft.type === 'board';
    ui.draft.climbs.push({ id: L.uid('c_'), grade: d.grade, scale: scale(), style: c.style === 'attempt' ? 'attempt' : c.style, sent: c.style !== 'attempt', attempts: c.style === 'flash' || c.style === 'onsight' ? 1 : c.attempts,
      angle: isBoard ? `${c.boardAngle}°` : c.angle, holds: c.holds.slice(), moves: c.moves.slice(), ...(isBoard ? { board: c.board, boardAngle: c.boardAngle } : {}) });
    toast(`${d.grade} added`); render(); },
  'climb-att': d => { const x = ui.draft.climbs[+d.i]; x.attempts = Math.max(1, (+x.attempts || 1) + +d.delta); if (x.attempts > 1 && x.style === 'flash') x.style = 'redpoint'; render(); },
  'climb-sent': d => { const x = ui.draft.climbs[+d.i]; x.sent = !x.sent; x.style = x.sent ? (x.attempts > 1 ? 'redpoint' : 'flash') : 'attempt'; render(); },
  'climb-del': d => { ui.draft.climbs.splice(+d.i, 1); render(); },
  'set-add': d => { const eq = P().equipment || {}; const edge = +(String(eq.edges || '20').split(/[,\s]+/)[0]) || 20;
    ui.draft.sets.push(d.kind === 'hang' ? { kind: 'hang', name: 'Hang', sets: 5, reps: 1, hangS: 10, edgeMm: edge, grip: 'half crimp', addedKg: 0, restRepS: 0, restSetS: 180 } : { kind: 'ex', name: 'Exercise', sets: 3, reps: 8, loadKg: 0 }); render(); },
  'set-copy': () => { const s = ui.draft.sets; s.push(clone(s[s.length - 1])); render(); },
  'set-del': d => { ui.draft.sets.splice(+d.i, 1); render(); },
  'log-new': d => { closeSheet(); const x = newDraft(); if (d.date) { x.date = d.date; x._bw = L.bwOn(D, d.date); } startLog(x); },
  'log-repeat': d => startLog(draftRepeat(findS(d.id))),
  'log-plan': d => { closeSheet(); startLog(draftFromPlan(findS(d.id))); },
  edit: d => startLog(draftEdit(findS(d.id))),
  'draft-cancel': () => { ui.draft = null; ui.draftConflict = false; history.length > 1 ? history.back() : (location.hash = 'today'); },
  'draft-save': () => {
    const d = ui.draft; const err = d.type !== 'rest' && (!d.durationMin || d.durationMin <= 0) ? 'Add a duration.' : d.type !== 'rest' && d.rpe == null ? 'Pick an RPE (0–10).' : !d.date ? 'Add a date.' : d.date > L.today() ? 'You can only log today or earlier. Plan future sessions in Plan.' : '';
    if (err) { toast(err); return; }
    const old = findS(d.id); let s = draftToSession(d);
    if (s.type === 'rest') { s.durationMin = 0; s.rpe = 0; }
    s.status = s.planned ? L.statusFromPlan(s) : 'done'; s.skipReason = null;
    const blk = L.blockFor(D, s.date); s.blockId = blk ? blk.id : null;
    if (old && d._baseRev != null && old.rev !== d._baseRev) s.conflict = { at: L.nowISO(), theirs: Object.fromEntries(Object.entries(old).filter(([k]) => k !== 'history' && k !== 'conflict')) };
    if (s.type === 'benchmark' && d._bw != null && d._bw !== d._bw0) { D.bodyweight = (D.bodyweight || []).filter(b => b.date !== s.date); D.bodyweight.push({ id: L.uid('bw_'), date: s.date, kg: d._bw }); Store.saveList('bodyweight'); }
    if (!old || d._fromPlan) s.logSec = Math.max(1, Math.round((Date.now() - (d._t0 || Date.now())) / 1000));
    const warns = L.checkPlacement(D, s, s.date).filter(w => !w.info);
    s = saveS(old, s); ui.draft = null; ui.day = s.date === L.today() ? null : s.date; ui.draftConflict = false;
    toast(`Saved · load ${L.sessionLoad(s)}${s.status === 'modified' ? ' · marked modified' : ''}${warns.length ? ' · ' + warns[0].msg : ''}${blk ? '' : ' · outside any block'}`);
    location.hash = 'today';
  },
  skip: d => openSheet({ kind: 'skip', title: 'Skip session', id: d.id }),
  'skip-do': d => { const old = findS(ui.sheet.id); if (old) saveS(old, { ...old, status: 'skipped', skipReason: d.reason }); else if (ui.draft) { saveS(null, { ...draftToSession(ui.draft), status: 'skipped', skipReason: d.reason }); }
    if (ui.draft && ui.draft.id === ui.sheet.id) { ui.draft = null; location.hash = 'today'; } closeSheet(); toast('Skipped: ' + d.reason); render(); },
  unskip: d => { const old = findS(d.id); saveS(old, { ...old, status: 'planned', skipReason: null }); render(); },
  move: d => { const s = findS(d.id); openSheet({ kind: 'move', title: 'Move session', id: d.id, date: s.date < L.today() ? L.today() : s.date }); },
  'move-suggest': () => { const s = findS(ui.sheet.id); const avail = P().availability || {}; const dur = s.planned ? s.planned.durationMin : s.durationMin || 60;
    let start = L.today() > s.date ? L.today() : L.addDays(s.date, 1);
    for (let i = 0; i < 14; i++) { const d = L.addDays(start, i); if (D.sessions.some(x => x.id !== s.id && x.date === d && x.status !== 'skipped')) continue;
      if ((+avail[L.dow(d)] || 0) < dur * 0.75) continue; if (L.checkPlacement(D, s, d).some(w => !w.info)) continue; ui.sheet.date = d; renderSheet(); return; }
    toast('No good day in the next two weeks'); },
  'move-do': () => { const old = findS(ui.sheet.id); const date = ui.sheet.date; const blk = L.blockFor(D, date);
    saveS(old, { ...old, date, status: old.status === 'skipped' ? 'planned' : old.status, skipReason: null, blockId: blk ? blk.id : old.blockId }); closeSheet(); toast('Moved to ' + fmtDay(date)); render(); },
  session: d => openSheet({ kind: 'session', title: fmtDay(findS(d.id).date), id: d.id }),
  add: d => openSheet({ kind: 'add', title: 'Add to ' + fmtDay(d.date), date: d.date, tpl: '' }),
  'add-do': () => { const t = L.templateById(D, ui.sheet.tpl); const blk = L.blockFor(D, ui.sheet.date); const s = L.planFromTemplate(t, ui.sheet.date, { blockId: blk ? blk.id : null });
    Store.saveSession(s); closeSheet(); toast(`${t.name} added`); render(); },
  'del-session': d => openSheet({ kind: 'confirm', title: 'Delete session', msg: 'Delete this session? Its load and climbs leave every chart. Export first if unsure.', act: 'del-do', id: d.id, label: 'Delete' }),
  'del-do': d => { Store.deleteSession(d.id); if (ui.draft && ui.draft.id === d.id) { ui.draft = null; location.hash = 'today'; } closeSheet(); toast('Deleted'); render(); },
  'week-nav': d => { ui.weekWs = L.addDays(ui.weekWs || L.weekStart(L.today()), +d.delta); render(); },
  'rev-week': d => { const cur = L.weekStart(L.today()); const ws = L.addDays(ui.rev.ws || L.addDays(cur, -7), +d.delta); ui.rev.ws = ws > cur ? cur : ws; render(); },
  fill: d => { const blk = L.blockFor(D, d.ws) || L.blockFor(D, L.addDays(d.ws, 6)); if (!blk) return toast('Create a block first');
    openSheet({ kind: 'fill', title: 'Plan this week', ws: d.ws, list: L.generateWeek(D, d.ws, blk) }); },
  'fill-do': () => { for (const s of ui.sheet.list) Store.saveSession(s); toast(`${ui.sheet.list.length} sessions planned`); closeSheet(); render(); },
  'block-new': () => { const last = (D.blocks || []).slice().sort((a, b) => b.end.localeCompare(a.end))[0]; const start = last && last.end >= L.today() ? L.addDays(last.end, 1) : L.weekStart(L.today());
    openSheet({ kind: 'block', title: 'New block', b: { focus: 'strength', start, weeks: 4, seasonId: last ? last.seasonId : 'new', seasonName: '', goalIds: (D.goals || []).filter(g => (g.status || 'active') === 'active').map(g => g.id) } }); },
  'block-edit': d => { const b = D.blocks.find(x => x.id === d.id); openSheet({ kind: 'block', title: 'Edit block', b: { ...clone(b), weeks: L.blockWeeks(b) } }); },
  'b-goal': d => { const g = ui.sheet.b.goalIds = ui.sheet.b.goalIds || []; const i = g.indexOf(d.id); if (i >= 0) g.splice(i, 1); else g.push(d.id); renderSheet(); },
  'block-save': () => { const s = ui.sheet; const b = s.b;
    if (!b.start) { s.err = 'Pick a start date.'; return renderSheet(); }
    b.start = L.weekStart(b.start); const end = L.addDays(b.start, b.weeks * 7 - 1);
    const clash = (D.blocks || []).find(x => x.id !== b.id && !(end < x.start || b.start > x.end)); if (clash) { s.err = `Overlaps the ${L.focusLabel(clash.focus)} block (${fmtShort(clash.start)} to ${fmtShort(clash.end)}).`; return renderSheet(); }
    let seasonId = b.seasonId; if (!seasonId || seasonId === 'new') { seasonId = L.uid('se_'); D.seasons.push({ id: seasonId, name: (b.seasonName || '').trim() || `Season from ${fmtShort(b.start)}`, goalIds: b.goalIds || [] }); Store.saveList('seasons'); }
    const block = { id: b.id || L.uid('b_'), seasonId, focus: b.focus, start: b.start, end, goalIds: b.goalIds || [] };
    D.blocks = (D.blocks || []).filter(x => x.id !== block.id); D.blocks.push(block); Store.saveList('blocks');
    const bat = L.batteryFor(D, block); const want = L.scheduleBattery(D, block);
    if (!bat) Store.saveSession(want); else if (bat.status === 'planned' && bat.date !== want.date) saveS(bat, { ...bat, date: want.date });
    closeSheet(); toast(`Block saved · retest on ${fmtShort(want.date)}`); render(); },
  'block-del': () => openSheet({ kind: 'confirm', title: 'Delete block', msg: 'Delete this block? Its sessions stay in your log; planned sessions in it stay too.', act: 'block-del-do', id: ui.sheet.b.id, label: 'Delete block' }),
  'block-del-do': d => { D.blocks = D.blocks.filter(x => x.id !== d.id); Store.saveList('blocks'); closeSheet(); render(); },
  'goal-new': () => openSheet({ kind: 'goal', title: 'Goal', g: { id: L.uid('g_'), type: 'outcome', title: '', metric: 'grade', target: '', baseline: '', deadline: L.addDays(L.today(), 84), status: 'active', createdAt: L.nowISO() } }),
  'goal-edit': d => openSheet({ kind: 'goal', title: 'Goal', g: clone(D.goals.find(g => g.id === d.id)) }),
  'goal-save': () => { const g = ui.sheet.g; if (!(g.title || '').trim()) { ui.sheet.err = 'Name the goal.'; return renderSheet(); } if (g.target === '' || g.target == null) { ui.sheet.err = 'Set a measurable target.'; return renderSheet(); }
    if (g.metric === 'grade') { g.target = +g.target; if (g.baseline !== '' && g.baseline != null) g.baseline = +g.baseline; }
    D.goals = D.goals.filter(x => x.id !== g.id); D.goals.push(g); Store.saveList('goals'); closeSheet(); toast('Goal saved'); render(); },
  'goal-del': () => { D.goals = D.goals.filter(x => x.id !== ui.sheet.g.id); Store.saveList('goals'); closeSheet(); render(); },
  'tpl-new': () => openSheet({ kind: 'template', title: 'New template', t: { id: L.uid('ut_'), name: '', type: 'hangboard', durationMin: 45, rpe: 7, finger: true, requires: [], focus: [], warmup: '', cooldown: '', items: [] } }),
  'tpl-dup': d => { const t = clone(L.templateById(D, d.id)); openSheet({ kind: 'template', title: 'Copy of ' + t.name, t: { ...t, id: L.uid('ut_'), name: t.name + ' (mine)' } }); },
  'tpl-edit': d => openSheet({ kind: 'template', title: 'Edit template', t: clone(D.templates.find(x => x.id === d.id)) }),
  'tpl-add-item': d => { const it = { hang: { kind: 'hang', name: 'Hang', sets: 5, reps: 1, hangS: 10, edgeMm: 20, grip: 'half crimp', addedKg: 0, restRepS: 0, restSetS: 180 }, ex: { kind: 'ex', name: 'Exercise', sets: 3, reps: 8, loadKg: 0 },
    climb: { kind: 'climb', name: 'Problems', count: 6, limit: true }, run: { kind: 'run', name: 'Run', min: 30 } }[d.kind]; ui.sheet.t.items.push(it); renderSheet(); },
  'tpl-del-item': d => { ui.sheet.t.items.splice(+d.i, 1); renderSheet(); },
  'tpl-save': () => { const t = ui.sheet.t; if (!(t.name || '').trim()) { ui.sheet.err = 'Name the template.'; return renderSheet(); }
    t.requires = [...new Set([...(t.items.some(i => i.kind === 'hang') ? ['hangboard'] : []), ...(t.type === 'board' ? ['board'] : [])])];
    D.templates = D.templates.filter(x => x.id !== t.id); D.templates.push(t); Store.saveList('templates'); closeSheet(); toast('Template saved'); render(); },
  'tpl-del': () => { D.templates = D.templates.filter(x => x.id !== ui.sheet.t.id); Store.saveList('templates'); closeSheet(); render(); },
  pain: d => { const sid = d.session || ''; const ses = sid ? (findS(sid) || ui.draft) : null; const date = ses ? ses.date : L.today();
    const last = [...L.painBySite(D).values()].map(l => l[l.length - 1]).filter(x => +x.severity > 0).pop();
    openSheet({ kind: 'pain', title: 'Log pain', p: { id: L.uid('p_'), date, site: last ? last.site : 'finger', side: last ? last.side : 'L', finger: last ? last.finger : 'index', area: last ? last.area : '', other: last ? last.other : '', severity: null, onset: last ? (last.onset || last.date) : date, activity: ses ? ({ bouldering: 'bouldering', board: 'board', hangboard: 'hangboard', strength: 'strength' }[ses.type] || '') : '', sessionId: sid, notes: '' } }); },
  'pain-repeat': d => { const list = L.painBySite(D).get(d.key); if (!list) return; const l = list[list.length - 1]; Object.assign(ui.sheet.p, { site: l.site, side: l.side, finger: l.finger, area: l.area, other: l.other, onset: l.onset || l.date }); renderSheet(); },
  'pain-save': () => { const p = ui.sheet.p; if (p.severity == null) { ui.sheet.err = 'Pick a severity, 0 to 10.'; return renderSheet(); }
    if (p.site !== 'finger') { p.finger = ''; p.area = ''; }
    Store.savePain({ ...p, createdAt: L.nowISO() }); closeSheet();
    const f = L.painFlags(D, L.today()).find(x => x.id.includes(L.siteKey(p))); toast(f ? 'Saved · flag: ' + f.title : 'Pain saved'); render(); },
  bw: () => openSheet({ kind: 'bw', title: 'Bodyweight', date: L.today(), kg: L.bwOn(D, L.today()) }),
  'bw-save': () => { const s = ui.sheet; if (!s.kg) { s.err = 'Enter a weight.'; return renderSheet(); } D.bodyweight = (D.bodyweight || []).filter(b => b.date !== s.date); D.bodyweight.push({ id: L.uid('bw_'), date: s.date, kg: s.kg }); Store.saveList('bodyweight'); closeSheet(); toast('Saved'); render(); },
  'bw-del': d => { D.bodyweight = D.bodyweight.filter(b => b.id !== d.id); Store.saveList('bodyweight'); render(); },
  runs: () => openSheet({ kind: 'runs', title: 'Import runs' }),
  'runs-all': d => { for (const r of ui.sheet.runs) if (r.include) r.rpe = +d.val; renderSheet(); },
  'runs-do': () => { const rs = ui.sheet.runs.filter(r => r.include); if (rs.some(r => r.rpe == null)) { toast('Add an RPE to every run you import'); return; }
    for (const r of rs) { const blk = L.blockFor(D, r.date); Store.saveSession(L.withHistory(null, { id: L.uid('s_'), date: r.date, time: r.time, type: 'running', status: 'done', durationMin: r.durationMin, rpe: r.rpe, venue: { io: 'outdoor', name: '' }, run: { distanceKm: r.distanceKm, avgHr: r.avgHr, source: r.source }, climbs: [], sets: [], bench: [], notes: '', blockId: blk ? blk.id : null })); }
    closeSheet(); toast(`${rs.length} run${rs.length > 1 ? 's' : ''} imported`); render(); },
  'import-json': () => openSheet({ kind: 'importJson', title: 'Import JSON' }),
  'import-do': async () => { const s = ui.sheet; s.busy = true; renderSheet(); await Store.replaceAll(s.data, (a, b) => { s.done = a; s.total = b; renderSheet(); }); closeSheet(); toast('Import complete'); render(); },
  backup: async () => {
    const name = `climbing-tracker-backup-${L.today()}.json`; const text = JSON.stringify(L.exportData(D), null, 1);
    const mark = () => { const p = clone(P()); p.lastExport = L.nowISO(); Store.saveProfile(p); render(); };
    let file = null; try { file = new File([text], name, { type: 'application/json' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.share) {
      let ok = false; try { ok = navigator.canShare({ files: [file] }); } catch (e) { ok = false; }
      if (ok) { try { await navigator.share({ files: [file], title: 'Climbing tracker backup' }); mark(); toast('Backup saved'); return; }
        catch (e) { if (e && e.name === 'AbortError') { toast('Backup cancelled'); return; } } }
    }
    if (await saveFile(name, text)) mark();
  },
  decide: d => { const ex = (D.decisions || []).find(x => x.flagId === d.id);
    D.decisions = ex ? D.decisions.filter(x => x !== ex) : [...(D.decisions || []), { id: L.uid('d_'), flagId: d.id, req: d.req || '', title: d.title || '', date: L.today(), at: L.nowISO() }];
    Store.saveList('decisions'); toast(ex ? 'Removed' : 'Noted: counts toward tracker health'); render(); },
  'export-json': async () => { const ok = await saveFile(`climbing-tracker-${L.today()}.json`, JSON.stringify(L.exportData(D), null, 1)); if (ok) { const p = clone(P()); p.lastExport = L.nowISO(); Store.saveProfile(p); render(); } },
  'export-csv': d => saveFile(d.file.replace('.csv', `-${L.today()}.csv`), L.exportCSVs(D)[d.file]),
  'copy-text': async () => { try { await navigator.clipboard.writeText(ui.sheet.text); toast('Copied'); } catch (e) { const t = document.querySelector('#sheet textarea'); t.select(); toast('Select all and copy'); } },
  'reset-thresholds': () => { const p = clone(P()); p.thresholds = {}; Store.saveProfile(p); toast('Thresholds reset to sourced defaults'); render(); },
  flush: () => { Store.flush(); toast('Retrying'); },
  'conflict-keep': d => { const s = findS(d.id); const { conflict, ...rest } = s; saveS(s, rest); render(); },
  'conflict-theirs': d => { const s = findS(d.id); saveS(s, { ...s.conflict.theirs, history: undefined, conflict: undefined }); render(); },
  history: d => openSheet({ kind: 'history', title: 'History', id: d.id }),
  restore: d => { const s = findS(d.id); const v = s.history[+d.i].snap; saveS(s, { ...v }); closeSheet(); ui.draft = null; toast('Restored'); location.hash = 'today'; },
  'close-sheet': () => closeSheet(),
  'finish-setup': () => {
    const s = ui.setup; const T0 = L.today(); const ws = L.weekStart(T0);
    const toKg = v => v == null || v === '' ? null : Math.round((s.units === 'lb' ? +v / 2.20462 : +v) * 100) / 100;
    if (!s.bw) { s.err = 'Add your bodyweight; benchmark % bodyweight needs it.'; return render(); }
    if (!Object.values(s.av).some(m => +m > 0)) { s.err = 'Mark at least one day as available.'; return render(); }
    if (s.goal.target === '' || s.goal.target == null) { s.err = 'Set a target for your first goal.'; return render(); }
    const profile = { setupDone: true, schema: L.SCHEMA, createdAt: L.nowISO(), disciplines: ['bouldering', 'board'], boulderScale: s.boulderScale, units: s.units, limitV: s.limitV === '' ? '' : +s.limitV,
      equipment: { ...s.eq, boardAngle: +s.eq.boardAngle || 40 }, availability: Object.fromEntries(Object.entries(s.av).map(([k, v]) => [k, +v])), thresholds: {} };
    const goal = { id: L.uid('g_'), type: s.goal.type, status: 'active', createdAt: L.nowISO(), deadline: s.goal.deadline,
      ...(s.goal.type === 'outcome' ? { title: `Send ${L.vToDisplay(+s.goal.target, s.boulderScale)}`, metric: 'grade', target: +s.goal.target, baseline: s.limitV === '' ? '' : +s.limitV }
        : s.goal.type === 'performance' ? { title: `Max hang +${s.goal.target} ${s.units}`, metric: 'bench:maxhang', target: toKg(s.goal.target), baseline: '' }
        : { title: `${s.goal.target} sessions a week`, metric: 'sessions', target: +s.goal.target, baseline: '' }) };
    const season = { id: L.uid('se_'), name: `Season from ${fmtShort(ws)}`, goalIds: [goal.id] };
    const block = { id: L.uid('b_'), seasonId: season.id, focus: s.focus, start: ws, end: L.addDays(ws, s.weeks * 7 - 1), goalIds: [goal.id] };
    D.bodyweight = [{ id: L.uid('bw_'), date: T0, kg: toKg(s.bw) }]; D.goals = [goal]; D.seasons = [season]; D.blocks = [block];
    Store.saveProfile(profile); ['bodyweight', 'goals', 'seasons', 'blocks'].forEach(k => Store.saveList(k));
    Store.saveSession(L.scheduleBattery(D, block));
    if (s.fill) for (const x of L.generateWeek(D, ws, block, T0)) Store.saveSession(x);
    ui.setup = null; location.hash = 'today'; render(); toast('Ready. Your first block is planned.');
  }
});

async function saveFile(filename, text) {
  if (window.__PLATFORM === 'pages') {
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: filename.endsWith('.json') ? 'application/json' : 'text/csv' }));
      a.download = filename; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); toast('Downloaded ' + filename); return true; }
    catch (e) { openSheet({ kind: 'copy', title: 'Copy export', filename, text }); return false; }
  }
  try { const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; if (!dl) throw { code: 'unavailable' };
    await dl.save({ filename, data: text }); toast('Saved ' + filename); return true; }
  catch (e) { if (e && e.code === 'declined') return false; if (e && e.code === 'rate_limited') { toast('A save prompt is already open'); return false; }
    openSheet({ kind: 'copy', title: 'Copy export', filename, text }); return false; }
}
async function onFile(e) {
  const el = e.target; if (!el.dataset || !el.dataset.file || !ui.sheet) return;
  const files = [...el.files]; if (!files.length) return;
  if (el.dataset.file === 'json') {
    try { const obj = JSON.parse(await files[0].text()); ui.sheet.data = L.importData(obj); ui.sheet.exportedAt = obj.exportedAt; ui.sheet.err = ''; } catch (err) { ui.sheet.err = 'Could not read that file: ' + err.message; }
    return renderSheet();
  }
  const runs = [], errs = [];
  for (const f of files) {
    try { const txt = await f.text(); const ext = f.name.split('.').pop().toLowerCase();
      if (ext === 'gpx' || /<gpx/i.test(txt.slice(0, 500))) runs.push(L.parseGPX(txt)); else if (ext === 'tcx' || /TrainingCenterDatabase/.test(txt.slice(0, 800))) runs.push(L.parseTCX(txt)); else runs.push(...L.parseRunCSV(txt)); }
    catch (err) { errs.push(`${f.name}: ${err.message}`); }
  }
  if (!runs.length) { ui.sheet.err = errs.join(' ') || 'No runs found.'; return renderSheet(); }
  runs.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  ui.sheet.runs = runs.map(r => { const dup = !!L.findDuplicateRun(D, r); return { ...r, rpe: r.rpe ?? null, dup, include: !dup }; }); ui.sheet.errs = errs; renderSheet();
}
