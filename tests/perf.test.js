// NFR-08: views stay fast with years of data. Generates ~2,000 sessions and times the heavy calculations.
const L = require('../src/logic.js');
const today = '2026-12-03';
function seed(n) {
  const st = { profile: { setupDone: true, limitV: 5, equipment: { hangboard: true, board: 'Kilter', pullupBar: true }, availability: { 0: 90, 2: 90, 4: 60, 5: 120 } }, bodyweight: [], goals: [], seasons: [], blocks: [], templates: [], sessions: [], pain: [], decisions: [] };
  let d = L.addDays(today, -Math.round(n * 1.25)); let i = 0;
  for (let b = 0; L.addDays(d, 0) < today; b++) {
    const start = L.weekStart(d); const end = L.addDays(start, 27);
    st.blocks.push({ id: 'b' + b, seasonId: 's', focus: ['base', 'strength', 'power', 'powerEndurance'][b % 4], start, end, goalIds: [] });
    st.bodyweight.push({ id: 'w' + b, date: start, kg: 70 + (b % 5) * 0.4 });
    for (let k = 0; k < 28 && i < n; k++) {
      const date = L.addDays(start, k); if (date > today) break;
      if (k % 7 === 6) continue;
      const type = ['bouldering', 'hangboard', 'running', 'board', 'strength', 'bouldering'][k % 7 % 6];
      const s = { id: 's' + i++, date, time: '18:00', type, status: 'done', durationMin: 60 + (k % 3) * 15, rpe: 5 + (k % 4), venue: { io: k % 5 ? 'indoor' : 'outdoor' }, climbs: [], sets: [], bench: [], history: [] };
      if (type === 'bouldering' || type === 'board') for (let c = 0; c < 12; c++) s.climbs.push({ grade: 'V' + (2 + (c % 6)), scale: 'V', attempts: 1 + (c % 3), sent: c % 4 !== 3, style: 'redpoint', holds: ['crimps'], moves: [] });
      if (type === 'hangboard') s.sets.push({ kind: 'hang', name: 'Max hang', sets: 5, reps: 1, hangS: 10, edgeMm: 20, grip: 'half crimp', addedKg: 10 });
      if (k === 27) s.bench = [{ testId: 'maxhang', value: 10 + b * 0.2 }, { testId: 'pullup', value: 20 }];
      st.sessions.push(s);
    }
    d = L.addDays(end, 1);
  }
  for (let p = 0; p < 200; p++) st.pain.push({ id: 'p' + p, date: L.addDays(today, -p * 7), site: 'finger', side: 'L', finger: 'ring', area: 'A2', severity: p % 4 });
  return st;
}
const st = seed(2000);
console.log('sessions', st.sessions.length, 'climbs', st.sessions.reduce((a, s) => a + s.climbs.length, 0), 'blocks', st.blocks.length);
const time = (label, fn) => { const t = process.hrtime.bigint(); const r = fn(); const ms = Number(process.hrtime.bigint() - t) / 1e6; console.log(label.padEnd(28), ms.toFixed(1).padStart(8), 'ms'); return ms; };
let worst = 0;
const ws = L.weekStart(today);
worst = Math.max(worst, time('flags (Today)', () => L.flags(st, today)));
worst = Math.max(worst, time('12-week load series', () => L.weeklySeries(st, ws, 12)));
worst = Math.max(worst, time('pyramid, all time', () => L.pyramid(st, {})));
worst = Math.max(worst, time('benchmark series', () => L.benchSeries(st, 'maxhang')));
worst = Math.max(worst, time('weekly review', () => L.weeklyReview(st, L.addDays(ws, -7), today)));
worst = Math.max(worst, time('block review', () => L.blockReview(st, st.blocks[st.blocks.length - 2])));
worst = Math.max(worst, time('export CSVs', () => L.exportCSVs(st)));
if (L.trackerHealth) worst = Math.max(worst, time('tracker health', () => L.trackerHealth(st, L.addDays(today, -41), today, today)));
console.log('slowest:', worst.toFixed(0), 'ms', worst < 300 ? 'OK' : 'TOO SLOW');
module.exports = { seed };
if (worst >= 300) process.exitCode = 1;
