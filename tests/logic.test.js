const assert = require('assert');
const L = require('../src/logic.js');
let pass = 0; const t = (name, fn) => { try { fn(); pass++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '\n    ', e.message); process.exitCode = 1; } };

const mk = (o) => ({ id: L.uid('s_'), status: 'done', type: 'bouldering', durationMin: 60, rpe: 5, climbs: [], sets: [], bench: [], venue: { io: 'indoor' }, ...o });
const base = () => ({ profile: { equipment: { hangboard: true, board: 'Kilter', pullupBar: true, weights: true }, availability: { 0: 90, 1: 0, 2: 90, 3: 0, 4: 90, 5: 120, 6: 0 } }, bodyweight: [], goals: [], seasons: [], blocks: [], templates: [], sessions: [], pain: [], decisions: [] });

t('PRF-04 grades convert V<->Font and never change stored grade', () => {
  assert.strictEqual(L.gradeV('V5', 'V'), 5); assert.strictEqual(L.gradeV('7a+', 'Font'), 7); assert.strictEqual(L.gradeV('VB', 'V'), -1);
  assert.strictEqual(L.displayGrade('V5', 'V', 'Font'), '6C/6C+'); assert.strictEqual(L.displayGrade('6c+', 'Font', 'V'), 'V5');
  const c = { grade: 'V5', scale: 'V' }; L.displayGrade(c.grade, c.scale, 'Font'); assert.deepStrictEqual(c, { grade: 'V5', scale: 'V' });
  assert.strictEqual(L.convertRoute('7a', 'French', 'YDS'), '5.11d'); assert.strictEqual(L.convertRoute('5.12a', 'YDS', 'UIAA'), '8+');
});
t('LOAD-01 session load = RPE × minutes; planned and skipped are 0', () => {
  assert.strictEqual(L.sessionLoad(mk({ rpe: 7, durationMin: 80 })), 560);
  assert.strictEqual(L.sessionLoad(mk({ status: 'planned' })), 0); assert.strictEqual(L.sessionLoad(mk({ status: 'skipped' })), 0);
});
t('LOAD-02 a week at 1.3× the 4-week average raises a flag; 1.29× does not', () => {
  const st = base(); const ws = '2026-11-30';
  for (let i = 1; i <= 4; i++) st.sessions.push(mk({ date: L.addDays(ws, -7 * i), rpe: 5, durationMin: 200, type: 'running' }));
  st.sessions.push(mk({ date: ws, rpe: 5, durationMin: 260, type: 'running' }));
  let c = L.weekCheck(st, ws); assert.strictEqual(c.chronic, 1000); assert.strictEqual(c.load, 1300); assert.ok(c.spike);
  st.sessions[4].durationMin = 258; c = L.weekCheck(st, ws); assert.ok(!c.spike);
  assert.ok(L.flags({ ...st, sessions: st.sessions.map((s, i) => i === 4 ? { ...s, durationMin: 260 } : s) }, '2026-12-03').some(f => f.req === 'LOAD-02'));
});
t('LOAD-02 needs 2 baseline weeks before flagging', () => {
  const st = base(); st.sessions.push(mk({ date: '2026-11-23', durationMin: 10 }), mk({ date: '2026-11-30', durationMin: 300 }));
  assert.ok(!L.weekCheck(st, '2026-11-30').spike);
});
t('LOAD-03 finger load can be flagged while total load is flat', () => {
  const st = base(); const ws = '2026-11-30';
  for (let i = 1; i <= 4; i++) st.sessions.push(mk({ date: L.addDays(ws, -7 * i), type: 'hangboard', rpe: 5, durationMin: 100, sets: [{ kind: 'hang', name: 'Max hang', sets: 5, reps: 1, hangS: 10, edgeMm: 20, grip: 'half crimp' }] }), mk({ date: L.addDays(ws, -7 * i + 2), type: 'running', rpe: 5, durationMin: 100 }));
  // same total load, but both sessions now finger-heavy
  st.sessions.push(mk({ date: ws, type: 'hangboard', rpe: 5, durationMin: 100, sets: [{ kind: 'hang', name: 'Max hang', sets: 5, reps: 1, hangS: 10 }] }), mk({ date: L.addDays(ws, 2), type: 'hangboard', rpe: 5, durationMin: 100, sets: [{ kind: 'hang', name: 'Max hang', sets: 5, reps: 1, hangS: 10 }] }));
  const c = L.weekCheck(st, ws); assert.strictEqual(c.ratio, 1); assert.ok(!c.spike); assert.strictEqual(c.fRatio, 2); assert.ok(c.fSpike);
});
t('LOAD-03 near-limit attempts count with the limit taken as of the session date', () => {
  const st = base(); st.sessions.push(mk({ date: '2026-11-01', climbs: [{ grade: 'V6', scale: 'V', sent: true, attempts: 3 }] }));
  const s = mk({ date: '2026-11-10', climbs: [{ grade: 'V5', scale: 'V', sent: false, attempts: 4 }, { grade: 'V3', scale: 'V', sent: true, attempts: 1 }] }); st.sessions.push(s);
  const f = L.sessionFinger(st, s); assert.strictEqual(f.limit.v, 6); assert.strictEqual(f.near, 4); assert.strictEqual(f.total, 40);
});
t('LOAD-04 more than 2 consecutive climbing days warns', () => {
  const st = base(); ['2026-12-01', '2026-12-02', '2026-12-03'].forEach(d => st.sessions.push(mk({ date: d })));
  assert.ok(L.flags(st, '2026-12-03').some(f => f.req === 'LOAD-04'));
  st.sessions.pop(); assert.ok(!L.flags(st, '2026-12-02').some(f => f.req === 'LOAD-04'));
});
t('LOAD-05 / PLAN-03 moving a hard finger session within 48 h warns with the gap in hours', () => {
  const st = base(); st.sessions.push(mk({ date: '2026-12-01', time: '18:00', type: 'board', rpe: 8, climbs: [{ grade: 'V6', scale: 'V', sent: false, attempts: 3 }] }));
  const plan = L.planFromTemplate(L.templateById(st, 'bt_maxhang'), '2026-12-05'); st.sessions.push(plan);
  assert.deepStrictEqual(L.checkPlacement(st, plan, '2026-12-05').filter(w => !w.info), []);
  const w = L.checkPlacement(st, plan, '2026-12-02'); const g = w.find(x => x.req === 'LOAD-05'); assert.ok(g); assert.match(g.msg, /18 h/);
});
t('INJ-02 rising, high and persistent pain flag and always advise a clinician', () => {
  const st = base(); const p = (date, severity, extra = {}) => ({ id: L.uid('p_'), date, site: 'finger', side: 'L', finger: 'ring', area: 'A2', severity, ...extra });
  st.pain.push(p('2026-11-10', 2, { onset: '2026-11-10' }), p('2026-11-20', 3), p('2026-11-28', 4), p('2026-12-02', 6));
  const f = L.painFlags(st, '2026-12-03'); const reqs = f.map(x => x.id.split('|')[0]);
  assert.ok(reqs.includes('painHigh')); assert.ok(reqs.includes('painRise')); assert.ok(reqs.includes('painLong'));
  assert.ok(f.every(x => /physio or doctor/.test(x.msg) && /does not diagnose/.test(x.msg)));
  st.pain.push(p('2026-12-03', 0)); assert.strictEqual(L.painFlags(st, '2026-12-03').length, 0);
});
t('INJ-02 pain higher the day after a session than before it flags', () => {
  const st = base(); const s = mk({ date: '2026-12-01', createdAt: '2026-12-01T19:00:00Z' }); st.sessions.push(s);
  st.pain.push({ id: 'a', date: '2026-11-30', site: 'elbow', side: 'R', severity: 1 }, { id: 'b', date: '2026-12-02', site: 'elbow', side: 'R', severity: 3 });
  assert.ok(L.painFlags(st, '2026-12-03').some(f => f.id.startsWith('painMorning')));
});
t('INS-03 every flag has a why, a requirement and a source', () => {
  const st = base(); ['2026-12-01', '2026-12-02', '2026-12-03'].forEach(d => st.sessions.push(mk({ date: d, type: 'board', rpe: 8, climbs: [{ grade: 'V6', scale: 'V', attempts: 2 }] })));
  const f = L.flags(st, '2026-12-03'); assert.ok(f.length >= 2); assert.ok(f.every(x => x.why && x.req && L.SOURCES[x.src]));
});
t('PLAN-01/PLAN-03 generated week obeys equipment, availability, 48 h and consecutive rules', () => {
  const st = base(); st.profile.equipment.board = 'none';
  const block = { id: 'b1', seasonId: 'se1', focus: 'strength', start: '2026-11-30', end: '2026-12-27' };
  const added = L.generateWeek(st, '2026-11-30', block, '2026-11-30');
  assert.ok(added.length >= 3); assert.ok(added.every(s => !s.templateId.includes('board')));
  assert.ok(added.every(s => +st.profile.availability[L.dow(s.date)] > 0));
  const all = { ...st, sessions: added }; for (const s of added) assert.deepStrictEqual(L.checkPlacement(all, s, s.date).filter(w => !w.info), [], s.templateName);
});
t('PRF-01 planner never proposes exercises the equipment cannot support', () => {
  const st = base(); st.profile.equipment = { hangboard: false, board: 'none', pullupBar: false };
  const ids = L.templatesFor(st).map(x => x.id); assert.ok(!ids.includes('bt_maxhang') && !ids.includes('bt_board') && !ids.includes('bt_strength'));
});
t('PROG-02 a retest is scheduled on the last available day of a block', () => {
  const st = base(); const b = { id: 'b1', start: '2026-11-30', end: '2026-12-27' }; // 27th is a Sunday: unavailable → Sat 26th
  const s = L.scheduleBattery(st, b); assert.strictEqual(s.date, '2026-12-26'); assert.strictEqual(s.templateId, 'bt_battery');
});
t('PLAN-04 planned vs actual: as-planned → done, changed → modified, compliance %', () => {
  const st = base(); const s = L.planFromTemplate(L.templateById(st, 'bt_maxhang'), '2026-12-01');
  s.durationMin = 45; s.rpe = 8; s.sets = s.planned.items.filter(i => i.kind !== 'climb').map(i => ({ ...i }));
  assert.strictEqual(L.statusFromPlan(s), 'done');
  s.sets[0] = { ...s.sets[0], addedKg: 5 }; assert.strictEqual(L.statusFromPlan(s), 'modified'); s.status = 'modified';
  const k = L.planFromTemplate(L.templateById(st, 'bt_run'), '2026-12-02'); k.status = 'skipped'; k.skipReason = 'pain';
  const m = L.planFromTemplate(L.templateById(st, 'bt_mobility'), '2026-12-03');
  st.sessions.push(s, k, m); const c = L.weekCompliance(st, '2026-11-30', '2026-12-04');
  assert.strictEqual(c.planned, 3); assert.strictEqual(c.modified, 1); assert.strictEqual(c.missed, 1); assert.strictEqual(c.pct, 33);
  assert.ok(c.rows.some(r => r.name === 'Max hang' && !r.match));
  assert.deepStrictEqual(L.weeklyReview(st, '2026-11-30', '2026-12-04').skips[0].reason, 'pain');
});
t('PRF-02 / PROG-01 %BW uses the bodyweight on the test date', () => {
  const st = base(); st.bodyweight.push({ date: '2026-10-01', kg: 70 }, { date: '2026-12-01', kg: 72 });
  st.sessions.push(mk({ date: '2026-11-01', type: 'benchmark', bench: [{ testId: 'maxhang', value: 14 }] }), mk({ date: '2026-12-02', type: 'benchmark', bench: [{ testId: 'maxhang', value: 18 }] }));
  const ser = L.benchSeries(st, 'maxhang'); assert.strictEqual(ser[0].pct, 120); assert.strictEqual(ser[1].pct, 125);
});
t('INS-02 block review marks improved / flat / declined', () => {
  const st = base(); st.bodyweight.push({ date: '2026-01-01', kg: 70 });
  st.sessions.push(mk({ date: '2026-11-01', bench: [{ testId: 'maxhang', value: 14 }, { testId: 'highstep', value: 100 }, { testId: 'repeaters', value: 20 }] }),
    mk({ date: '2026-11-28', bench: [{ testId: 'maxhang', value: 18 }, { testId: 'highstep', value: 101 }, { testId: 'repeaters', value: 17 }] }));
  const r = L.blockReview(st, { start: '2026-11-02', end: '2026-11-29', goalIds: [] });
  const v = Object.fromEntries(r.rows.map(x => [x.test.id, x.verdict])); assert.deepStrictEqual(v, { maxhang: 'improved', repeaters: 'declined', highstep: 'flat' });
});
t('PROG-04 pyramid filters and consistent grade', () => {
  const st = base();
  st.sessions.push(mk({ date: '2026-11-02', climbs: [{ grade: 'V5', scale: 'V', sent: true }, { grade: '6C', scale: 'Font', sent: true }, { grade: 'V5', scale: 'V', sent: true }, { grade: 'V6', scale: 'V', sent: true }, { grade: 'V7', scale: 'V', sent: false }] }),
    mk({ date: '2026-11-03', venue: { io: 'outdoor' }, climbs: [{ grade: 'V8', scale: 'V', sent: true, style: 'redpoint' }] }), mk({ date: '2026-11-04', type: 'board', climbs: [{ grade: 'V4', scale: 'V', sent: true }] }));
  let p = L.pyramid(st, {}); assert.strictEqual(p.consistent, 5); assert.strictEqual(p.hardest, 8);
  p = L.pyramid(st, { io: 'indoor' }); assert.strictEqual(p.hardest, 6);
  p = L.pyramid(st, { discipline: 'board' }); assert.strictEqual(p.rows.length, 1);
  p = L.pyramid(st, { from: '2026-11-03', to: '2026-11-03' }); assert.strictEqual(p.hardest, 8);
});
t('PRF-03 goals show current, target and days left', () => {
  const st = base(); st.sessions.push(mk({ date: '2026-11-02', climbs: [{ grade: 'V6', scale: 'V', sent: true }] }));
  const g = L.goalProgress(st, { metric: 'grade', target: 8, baseline: 5, deadline: '2027-03-01' }, '2026-12-03');
  assert.strictEqual(g.current, 6); assert.strictEqual(g.target, 8); assert.strictEqual(g.daysLeft, 88); assert.strictEqual(g.pct, 33);
});
t('NFR-02 edits keep history and bump revision', () => {
  const a = L.withHistory(null, { id: 'x', rpe: 5 }); const b = L.withHistory(a, { ...a, rpe: 6 });
  assert.strictEqual(b.rev, 2); assert.strictEqual(b.history[0].snap.rpe, 5); assert.strictEqual(b.createdAt, a.createdAt);
});
t('NFR-03 full JSON export re-imports to an identical dataset', () => {
  const st = base(); st.sessions.push(mk({ date: '2026-11-02', notes: 'quote " and, comma\nnewline', climbs: [{ grade: 'V5', scale: 'V', sent: true, holds: ['crimps'] }] }));
  st.pain.push({ id: 'p', date: '2026-11-02', site: 'wrist', severity: 2 }); st.bodyweight.push({ id: 'b', date: '2026-11-01', kg: 70.5 });
  const json = JSON.stringify(L.exportData(st)); const back = L.importData(JSON.parse(json));
  for (const k of ['profile', ...L.COLLECTIONS]) assert.deepStrictEqual(back[k], st[k], k);
  const csv = L.exportCSVs(st); assert.deepStrictEqual(L.parseCSV(csv['sessions.csv'])[1][15], 'quote " and, comma\nnewline');
  assert.throws(() => L.importData({ app: 'other' }));
});
t('LOG-09 GPX import: distance, duration, heart rate, local date', () => {
  const gpx = `<gpx><trk><trkseg>
  <trkpt lat="51.5000" lon="-0.1000"><time>2026-12-01T07:00:00Z</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>140</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>
  <trkpt lon="-0.1000" lat="51.5090"><time>2026-12-01T07:05:00Z</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>150</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>
  </trkseg></trk></gpx>`;
  const r = L.parseGPX(gpx); assert.strictEqual(r.durationMin, 5); assert.ok(Math.abs(r.distanceKm - 1.0) < 0.01, r.distanceKm); assert.strictEqual(r.avgHr, 145); assert.strictEqual(r.date, '2026-12-01');
});
t('LOG-09 TCX import uses lap totals', () => {
  const tcx = `<TrainingCenterDatabase><Activities><Activity Sport="Running"><Lap StartTime="2026-12-02T18:30:00Z"><TotalTimeSeconds>1800.0</TotalTimeSeconds><DistanceMeters>5200.0</DistanceMeters><AverageHeartRateBpm><Value>150</Value></AverageHeartRateBpm><Track>
  <Trackpoint><Time>2026-12-02T18:30:00Z</Time><DistanceMeters>0</DistanceMeters><HeartRateBpm><Value>130</Value></HeartRateBpm></Trackpoint>
  <Trackpoint><Time>2026-12-02T19:00:00Z</Time><DistanceMeters>5200</DistanceMeters><HeartRateBpm><Value>160</Value></HeartRateBpm></Trackpoint></Track></Lap></Activity></Activities></TrainingCenterDatabase>`;
  const r = L.parseTCX(tcx); assert.strictEqual(r.durationMin, 30); assert.strictEqual(r.distanceKm, 5.2); assert.strictEqual(r.avgHr, 145);
});
t('LOG-09 CSV import (Strava-style) filters runs and converts seconds', () => {
  const csv = 'Activity ID,Activity Date,Activity Type,Elapsed Time,Distance,Average Heart Rate\n1,"Dec 1, 2026, 7:02:11 AM",Run,1830,5.1,148\n2,"Dec 1, 2026, 6:00:00 PM",Ride,3600,20,130\n';
  const r = L.parseRunCSV(csv); assert.strictEqual(r.length, 1); assert.strictEqual(r[0].durationMin, 31); assert.strictEqual(r[0].avgHr, 148); assert.strictEqual(r[0].date, '2026-12-01');
});
t('LOG-09 imports de-duplicate against manually logged runs', () => {
  const st = base(); st.sessions.push(mk({ date: '2026-12-01', type: 'running', durationMin: 30 }));
  assert.ok(L.findDuplicateRun(st, { date: '2026-12-01', durationMin: 31, time: '' }));
  assert.ok(!L.findDuplicateRun(st, { date: '2026-12-01', durationMin: 60, time: '' }));
});
t('NFR-06 every threshold names a documented source', () => {
  for (const x of L.THRESHOLDS) assert.ok(L.SOURCES[x.src], x.key);
  assert.strictEqual(L.defaultThresholds().maxConsecutive, 2);
});
t('Data format: v1 exports migrate to the current format; newer files are refused', () => {
  const v1 = { app: 'climbing-training-tracker', schema: 1, profile: { setupDone: true }, bodyweight: [], goals: [], seasons: [], blocks: [], templates: [], sessions: [], pain: [] };
  const back = L.importData(v1); assert.deepStrictEqual(back.decisions, []); assert.strictEqual(back.profile.schema, L.SCHEMA); assert.strictEqual(back.schema, undefined);
  const again = L.migrate(back); assert.strictEqual(again.changed, false);
  assert.throws(() => L.importData({ ...v1, schema: L.SCHEMA + 1 }), /newer version/);
  assert.strictEqual(L.migrate({ profile: {} }).data.profile.schema, undefined); // not set up yet: leave the profile alone
});
t('Tracker health: success measures from the log', () => {
  const st = base(); const today = '2026-12-03';
  st.blocks.push({ id: 'b1', start: '2026-11-02', end: '2026-11-29' });
  const plan = (date, extra) => ({ ...L.planFromTemplate(L.templateById(st, 'bt_run'), date), ...extra });
  st.sessions.push(plan('2026-11-23', { status: 'done', durationMin: 30, rpe: 4, logSec: 40 }), plan('2026-11-24', { status: 'modified', durationMin: 20, rpe: 4, logSec: 80 }),
    plan('2026-11-25', { status: 'skipped', skipReason: 'time' }), plan('2026-11-26', {}), plan('2026-12-05', {}),
    mk({ date: '2026-11-28', type: 'benchmark', bench: [{ testId: 'maxhang', value: 12 }] }));
  st.decisions.push({ id: 'd1', flagId: 'x', date: '2026-11-25' });
  const h = Object.fromEntries(L.trackerHealth(st, '2026-11-02', '2026-12-31', today).map(r => [r.key, r]));
  assert.strictEqual(h.logged.value, 75); assert.strictEqual(h.logged.ok, false); assert.strictEqual(h.compliance.value, 50);
  assert.strictEqual(h.time.value, 60); assert.strictEqual(h.time.ok, true); assert.strictEqual(h.retest.value, 100); assert.strictEqual(h.decisions.value, 1);
  assert.strictEqual(h.why.value, 100);
});
t('NFR-08 limit-grade index refreshes when the session list changes', () => {
  const st = base(); st.sessions = [mk({ date: '2026-11-01', climbs: [{ grade: 'V4', scale: 'V', sent: true }] })];
  assert.strictEqual(L.limitV(st, '2026-11-10').v, 4);
  st.sessions = [...st.sessions, mk({ date: '2026-11-05', climbs: [{ grade: 'V6', scale: 'V', sent: true }] })];
  assert.strictEqual(L.limitV(st, '2026-11-10').v, 6);
});
console.log(`\n${pass} passed`);
