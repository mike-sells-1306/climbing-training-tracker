/* Views: plan, progress, review, settings */

/* ---------- Plan (PLAN-01..04, PROG-02) ---------- */
VIEWS.plan = () => {
  const today = L.today(); const ws = ui.weekWs || L.weekStart(today); const we = L.addDays(ws, 6);
  const block = L.blockFor(D, ws) || L.blockFor(D, we); const season = L.seasonFor(D, block);
  const avail = P().availability || {}; const comp = L.weekCompliance(D, ws, today);
  const blocks = (D.blocks || []).slice().sort((a, b) => a.start.localeCompare(b.start));
  const offPlan = D.sessions.filter(s => L.isDone(s) && !L.blockFor(D, s.date)).length;
  const days = [...Array(7)].map((_, i) => L.addDays(ws, i));
  return `<section class="band">
    <div class="sec-h"><h1>Plan</h1>${btn('New block', 'block-new', {}, 'ghost')}</div>
    ${block ? `<div class="card blockcard"><p class="eyebrow">${season ? esc(season.name) : 'Season'}</p><h2>${esc(L.focusLabel(block.focus))} block · ${esc(fmtShort(block.start))} to ${esc(fmtShort(block.end))}</h2>
      <p class="small muted">Goals: ${(block.goalIds || []).map(id => (D.goals.find(g => g.id === id) || {}).title).filter(Boolean).map(esc).join(', ') || 'none linked'} · Retest: ${(() => { const b = L.batteryFor(D, block); return b ? esc(fmtShort(b.date)) + ' (' + esc(sessionStatus(b)) + ')' : 'not scheduled'; })()}</p>
      <div class="row">${btn('Edit block', 'block-edit', { id: block.id })}${btn('Plan this week for me', 'fill', { ws }, 'primary')}</div></div>`
      : `<div class="card"><p>This week is not inside a training block, so new sessions have no week, block or season yet.</p>${btn('Create a block', 'block-new', {}, 'primary')}</div>`}
    <div class="weeknav">${btn('‹', 'week-nav', { delta: -7 }, 'icon')}<div><strong>Week of ${esc(fmtShort(ws))}</strong><span class="muted small">${block ? `week ${L.weekOfBlock(block, ws < block.start ? block.start : ws)} of ${L.blockWeeks(block)}` : 'outside any block'}</span></div>${btn('›', 'week-nav', { delta: 7 }, 'icon')}</div>
    <p class="small compl">${comp.planned ? `<b>${comp.pct != null ? comp.pct + '%' : '–'}</b> done of what was due · ${comp.done} done, ${comp.modified} modified, ${comp.skipped} skipped, ${comp.missed} missed, ${comp.upcoming} to come` : 'Nothing planned this week yet.'}</p>
    <ol class="days">${days.map(d => { const ss = sessionsOn(d); const m = +avail[L.dow(d)] || 0;
      return `<li class="${d === today ? 'today' : ''}"><div class="day-h"><strong>${esc(fmtDay(d))}</strong><span class="muted small">${m ? m + ' min free' : 'unavailable'}</span>${btn('+ Add', 'add', { date: d }, 'link')}</div>
        ${ss.map(s => `<button type="button" class="plan-s" data-act="session" data-id="${esc(s.id)}"><span class="led led-${ledCls(s)}"></span><span class="grow">${esc(sessionTitle(s))}<small class="muted">${sessionSummary(s)}</small></span>${pill(sessionStatus(s))}</button>`).join('')}</li>`; }).join('')}</ol>
    ${comp.rows.length ? `<h2>Target vs actual</h2><table class="stack"><thead><tr><th>Day</th><th>Exercise</th><th>Target</th><th>Actual</th></tr></thead><tbody>${comp.rows.map(r => `<tr class="${r.match ? '' : 'miss'}"><td>${esc(fmtShort(r.date))}</td><td>${esc(r.name)}</td><td>${esc(r.target)}</td><td>${esc(r.actual)}${r.match ? '' : ' <span class="pill p-modified">changed</span>'}</td></tr>`).join('')}</tbody></table>` : ''}
  </section>
  <section class="band">
    <div class="sec-h"><h2>Blocks</h2></div>
    ${blocks.length ? `<ol class="blocks">${blocks.map(b => `<li class="${b === block ? 'on' : ''}"><button type="button" class="plan-s" data-act="block-edit" data-id="${esc(b.id)}"><span class="grow"><b>${esc(L.focusLabel(b.focus))}</b> <span class="muted small">${esc(fmtShort(b.start))} to ${esc(fmtShort(b.end))} · ${L.blockWeeks(b)} weeks · ${esc((L.seasonFor(D, b) || {}).name || '')}</span></span></button></li>`).join('')}</ol>` : '<p class="muted">No blocks yet.</p>'}
    ${offPlan ? `<p class="small muted">${offPlan} logged session${offPlan > 1 ? 's fall' : ' falls'} outside every block. Extend or add a block to cover ${offPlan > 1 ? 'them' : 'it'}.</p>` : ''}
  </section>
  <section class="band">
    <div class="sec-h"><h2>Session templates</h2>${btn('New template', 'tpl-new', {}, 'ghost')}</div>
    <ul class="tpls">${L.templates(D).map(t => { const ok = L.hasEquipment(P(), t.requires);
      return `<li class="${ok ? '' : 'off'}"><div class="grow"><b>${esc(t.name)}</b><small class="muted">${esc(L.typeLabel(t.type))} · ${t.durationMin} min · RPE ${t.rpe}${t.finger ? ' · finger load' : ''}${ok ? '' : ' · needs ' + esc(t.requires.join(', '))}</small></div>
        ${t.id.startsWith('bt_') ? btn('Copy to edit', 'tpl-dup', { id: t.id }, 'link') : btn('Edit', 'tpl-edit', { id: t.id }, 'link')}</li>`; }).join('')}</ul>
  </section>`;
};

/* ---------- Progress (PROG-03, PROG-04, INJ-02 chart, LOAD trend) ---------- */
VIEWS.progress = () => {
  const today = L.today(), T = L.T(D), ws = L.weekStart(today); const pr = ui.prog; const sc = scale();
  const series = L.weeklySeries(D, ws, 12, T);
  const labels = series.map(w => fmtShort(w.ws).replace(' ', ' '));
  charts.loadc = (W, H) => barLine(W, H, { labels, bars: series.map(w => w.load), line: series.map(w => w.chronic), hi: series.map(w => w.spike) });
  charts.fingc = (W, H) => barLine(W, H, { labels, bars: series.map(w => w.finger), line: series.map(w => w.fChronic), hi: series.map(w => w.fSpike) });
  const from = pr.period === 'all' ? null : L.addDays(today, -(+pr.period));
  const pyr = L.pyramid(D, { from, to: today, io: pr.io, discipline: pr.disc });
  const maxN = Math.max(1, ...pyr.rows.map(r => r.sends + r.fails));
  const tests = L.BENCH.filter(t => L.benchSeries(D, t.id).length || L.hasEquipment(P(), t.requires));
  const test = L.bench(pr.test) || tests[0]; const ser = test ? L.benchSeries(D, test.id) : [];
  const usePct = pr.pct && test && test.bw; const vals = ser.map(x => ({ date: x.date, y: usePct ? x.pct : test.bw ? U.w(x.value) : x.value })).filter(p => p.y != null);
  const bFrom = vals.length ? L.addDays(vals[0].date, -14) : L.addDays(today, -84); const bTo = vals.length ? L.addDays(vals[vals.length - 1].date, 14) : today;
  const vlines = (D.blocks || []).map(b => ({ date: b.start, label: L.focusLabel(b.focus) }));
  if (vals.length) charts.benchc = (W, H) => lineChart(W, H, { series: [{ name: test.name, pts: vals }], from: bFrom, to: bTo, yMin: null, vlines, fmt: v => usePct ? v + '%' : v });
  const sites = [...L.painBySite(D).values()].filter(l => L.diffDays(l[l.length - 1].date, today) <= 84);
  const pFrom = L.addDays(today, -84);
  if (sites.length) charts.painc = (W, H) => lineChart(W, H, { series: sites.slice(0, 4).map(l => ({ name: L.siteLabel(l[0]), pts: l.map(p => ({ date: p.date, y: +p.severity })) })), from: pFrom, to: today, yMin: 0, yMax: 10 });
  const bws = (D.bodyweight || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  if (bws.length > 1) charts.bwc = (W, H) => lineChart(W, H, { series: [{ name: 'Bodyweight', pts: bws.map(b => ({ date: b.date, y: U.w(b.kg) })) }], from: bws[0].date, to: bws[bws.length - 1].date, yMin: null });
  return `<section class="band">
    <h1>Progress</h1>
    <div class="card"><h2>Weekly load <span class="muted small">RPE × minutes</span></h2>${chart('loadc', 200, charts.loadc, 'Weekly load, last 12 weeks')}
      <p class="small muted">Bars: each week. Line: average of the previous 4 weeks. Magenta bars crossed your ${T.spikeRatio}× flag line.</p>
      <h2>Finger load <span class="muted small">hang seconds + ${T.nearLimitWeight} per near-limit attempt</span></h2>${chart('fingc', 170, charts.fingc, 'Weekly finger load, last 12 weeks')}</div>
  </section>
  <section class="band">
    <div class="card"><h2>Grade pyramid</h2>
      <div class="row wrap">${[['28', '4 wk'], ['84', '12 wk'], ['365', '1 yr'], ['all', 'All']].map(([v, l]) => uchip(l, 'prog.period', v, pr.period)).join('')}</div>
      <div class="row wrap">${[['all', 'Indoor + outdoor'], ['indoor', 'Indoor'], ['outdoor', 'Outdoor']].map(([v, l]) => uchip(l, 'prog.io', v, pr.io)).join('')}<span class="sep"></span>${[['all', 'Boulder + board'], ['bouldering', 'Boulder'], ['board', 'Board']].map(([v, l]) => uchip(l, 'prog.disc', v, pr.disc)).join('')}</div>
      ${pyr.rows.length ? `<div class="kv"><span>Consistent grade <small class="muted">(${T.consistentN}+ sends)</small></span><b>${esc(L.vToDisplay(pyr.consistent, sc))}</b><span class="muted">hardest ${esc(L.vToDisplay(pyr.hardest, sc))}</span></div>
        <div class="pyr">${pyr.rows.map(r => `<div class="pr"><span class="g">${esc(L.vToDisplay(r.v, sc))}</span><div class="bars"><i class="s" style="width:${100 * r.sends / maxN}%"></i><i class="f" style="width:${100 * r.fails / maxN}%"></i></div><span class="n">${r.sends}<small class="muted">/${r.sends + r.fails}</small></span></div>`).join('')}</div>
        <p class="small muted">Solid: sends. Light: climbs not sent. Number: sends / climbs logged.</p>
        <p class="small">Sends by style: ${Object.entries(pyr.styles).map(([k, v]) => `${esc(k)} ${v}`).join(' · ') || '–'}</p>` : empty('No climbs in this range yet.')}
    </div>
  </section>
  <section class="band">
    <div class="card"><h2>Benchmarks</h2>
      <div class="row wrap">${tests.map(t => uchip(t.name, 'prog.test', t.id, test && test.id)).join('')}</div>
      ${test && test.bw ? `<div class="row">${uchip(`Raw (${U.u()} added)`, 'prog.pct', 'false', String(!!pr.pct))}${uchip('% bodyweight', 'prog.pct', 'true', String(!!pr.pct))}</div>` : ''}
      ${vals.length ? chart('benchc', 220, charts.benchc, test.name + ' over time') + `<p class="small muted">Dashed lines mark block starts.</p>
        <table class="stack"><thead><tr><th>Date</th><th>Result</th><th>% BW</th><th>BW</th><th>Conditions</th></tr></thead><tbody>${ser.slice().reverse().map(x => `<tr><td>${esc(fmtShort(x.date))}</td><td>${esc(test.bw ? U.w(x.value) + ' ' + U.u() : x.value + ' ' + test.unit)}</td><td>${x.pct != null ? x.pct + '%' : '–'}</td><td>${x.bw ? esc(U.w(x.bw)) : '–'}</td><td>${esc([x.b.edgeMm ? x.b.edgeMm + ' mm' : '', x.b.grip, x.b.conditions && x.b.conditions.temp != null ? x.b.conditions.temp + '°C' : '', x.b.conditions && x.b.conditions.notes].filter(Boolean).join(', ') || '–')}</td></tr>`).join('')}</tbody></table>`
        : empty(`No ${test ? esc(test.name.toLowerCase()) : ''} results yet. The battery is scheduled at the end of each block.`)}
      <p class="small muted">${test ? 'Protocol: ' + esc(test.protocol) : ''}</p>
    </div>
  </section>
  <section class="band two">
    <div class="card"><div class="sec-h"><h2>Pain</h2>${btn('Log pain', 'pain', {}, 'link')}</div>
      ${sites.length ? chart('painc', 180, charts.painc, 'Pain by site, last 12 weeks') + `<ul class="legend-l">${sites.slice(0, 4).map((l, i) => `<li><i class="sw s${i}"></i>${esc(L.siteLabel(l[0]))}: ${l[l.length - 1].severity}/10 on ${esc(fmtShort(l[l.length - 1].date))}</li>`).join('')}</ul>` : empty('No pain logged in the last 12 weeks.')}</div>
    <div class="card"><div class="sec-h"><h2>Bodyweight</h2>${btn('Add', 'bw', {}, 'link')}</div>
      ${bws.length > 1 ? chart('bwc', 150, charts.bwc, 'Bodyweight') : ''}${bws.length ? `<p class="small">Latest ${esc(U.w(bws[bws.length - 1].kg))} ${U.u()} on ${esc(fmtShort(bws[bws.length - 1].date))}</p>` : empty('No bodyweight yet.')}</div>
  </section>`;
};

/* ---------- Review (INS-01, INS-02, INS-03) ---------- */
VIEWS.review = () => {
  const today = L.today(); const rv = ui.rev;
  const tabs = `<div class="row">${uchip('Week', 'rev.view', 'week', rv.view)}${uchip('Block', 'rev.view', 'block', rv.view)}${uchip('All flags', 'rev.view', 'flags', rv.view)}${uchip('Tracker health', 'rev.view', 'health', rv.view)}</div>`;
  if (rv.view === 'health') {
    const cur = L.blockFor(D, today); const prev = (D.blocks || []).filter(b => b.end < today).sort((a, b) => b.end.localeCompare(a.end))[0];
    const periods = [['block', 'This block', cur && cur.start], ['last', 'Last block', prev && prev.start], ['6w', 'Last 6 weeks', L.addDays(today, -41)]].filter(p => p[2]);
    const sel = periods.find(p => p[0] === rv.hp) || periods[0]; const from = sel[2]; const to = sel[0] === 'last' ? prev.end : today;
    const rows = L.trackerHealth(D, from, to, today);
    const fmtV = r => r.value == null ? '–' : r.key === 'time' ? `${r.value} s` : r.key === 'decisions' ? String(r.value) : `${r.value}%`;
    const fmtT = r => r.key === 'time' ? `${r.target} s or less` : r.key === 'decisions' ? `${r.target}+ per block` : `${r.target}%${r.target < 100 ? ' or more' : ''}`;
    return `<section class="band"><h1>Review</h1>${tabs}
      <p class="small muted">The success measures from your requirements doc, worked out from your own log: is the tracker itself working?</p>
      <div class="row">${periods.map(p => uchip(p[1], 'rev.hp', p[0], sel[0])).join('')}</div><p class="small muted">${esc(fmtShort(from))} to ${esc(fmtShort(to))}</p>
      <ul class="health">${rows.map(r => `<li><span class="led ${r.ok == null ? 'led-off' : r.ok ? 'led-start' : 'led-foot'}"></span><div class="grow"><strong>${esc(r.label)}</strong><p class="small muted">${esc(r.detail)}${r.note ? ' · ' + esc(r.note) : ''}</p></div>
        <div class="hv"><b>${esc(fmtV(r))}</b><small class="muted">target ${esc(fmtT(r))}</small></div></li>`).join('')}</ul>
      <p class="small muted">Green: on target. Orange: not yet. Grey: not enough data.</p></section>`;
  }
  if (rv.view === 'flags') { const f = L.flags(D, today); return `<section class="band"><h1>Review</h1>${tabs}${f.length ? f.map(flagCard).join('') : '<p class="muted">No flags right now.</p>'}</section>`; }
  if (rv.view === 'block') {
    const blocks = (D.blocks || []).slice().sort((a, b) => b.start.localeCompare(a.start));
    const b = blocks.find(x => x.id === rv.blockId) || blocks.find(x => x.start <= today) || blocks[0];
    if (!b) return `<section class="band"><h1>Review</h1>${tabs}${empty('No blocks yet.')}</section>`;
    const r = L.blockReview(D, b); const bat = L.batteryFor(D, b);
    return `<section class="band"><h1>Review</h1>${tabs}
      <div class="row wrap">${blocks.slice(0, 6).map(x => uchip(`${L.focusLabel(x.focus)} ${fmtShort(x.start)}`, 'rev.blockId', x.id, b.id)).join('')}</div>
      <div class="card"><h2>${esc(L.focusLabel(b.focus))} block · ${esc(fmtShort(b.start))} to ${esc(fmtShort(b.end))}</h2>
      <p class="small muted">Before = last result before week 2 of the block; after = last result up to a week after it ends. Flat = within ±${L.T(D).flatBand}%.</p>
      ${r.rows.length ? `<table class="stack"><thead><tr><th>Benchmark</th><th>Before</th><th>After</th><th>Change</th><th>Verdict</th></tr></thead><tbody>${r.rows.map(x => { const f = p => p ? (x.test.bw ? `${U.w(p.value)} ${U.u()}${p.pct ? ' (' + p.pct + '%)' : ''}` : `${p.value} ${x.test.unit}`) : '–';
        return `<tr><td>${esc(x.test.name)}</td><td>${esc(f(x.before))}</td><td>${esc(f(x.after))}</td><td>${x.change != null ? (x.change > 0 ? '+' : '') + x.change + '%' : '–'}</td><td><span class="pill v-${esc(x.verdict.replace(' ', '-'))}">${esc(x.verdict)}</span></td></tr>`; }).join('')}</tbody></table>` : empty('No benchmark results yet.')}
      ${bat ? `<p class="small">Retest ${L.isDone(bat) ? 'done' : 'scheduled'} on ${esc(fmtDay(bat.date))}. ${bat.status === 'planned' ? btn('Log it now', 'log-plan', { id: bat.id }, 'link') : ''}</p>` : ''}
      <h2>Goals</h2>${r.goals.length ? r.goals.map(x => goalRow(x.goal)).join('') : '<p class="muted small">No goals linked to this block. Link one in Edit block.</p>'}</div></section>`;
  }
  const curWs = L.weekStart(today); const ws = rv.ws || L.addDays(curWs, -7);
  const w = L.weeklyReview(D, ws, today); const isCur = ws === curWs;
  const due = w.comp.planned - w.comp.upcoming; const head = `${w.done} session${w.done === 1 ? '' : 's'} logged${due > 0 ? `, ${w.comp.done + w.comp.modified} of ${due} planned done (${w.comp.pct}%)` : ''}, load ${Math.round(w.wc.load)}${w.wc.ratio ? ' (' + r1(w.wc.ratio) + '× average)' : ''}, ${w.flags.length} flag${w.flags.length === 1 ? '' : 's'}.`;
  const lastExp = P().lastExport; const expDays = window.__PLATFORM === 'pages' ? 7 : 30; const expOld = !lastExp || L.diffDays(lastExp.slice(0, 10), today) > expDays;
  return `<section class="band"><h1>Review</h1>${tabs}
    <div class="weeknav">${btn('‹', 'rev-week', { delta: -7 }, 'icon')}<div><strong>${isCur ? 'This week so far' : 'Week of ' + esc(fmtShort(ws))}</strong><span class="muted small">${esc(fmtShort(ws))} to ${esc(fmtShort(w.we))}</span></div>${btn('›', 'rev-week', { delta: 7 }, 'icon')}</div>
    <p class="headline">${esc(head)}</p>
    <div class="figs">
      <div><span>Sessions</span><b>${w.done}</b><small>${w.comp.planned} planned</small></div>
      <div><span>Load</span><b>${Math.round(w.wc.load)}</b><small>prev week ${Math.round(w.prevWc.load)}</small></div>
      <div><span>Finger load</span><b>${Math.round(w.wc.finger)}</b><small>prev ${Math.round(w.prevWc.finger)}</small></div>
      <div><span>Rest days</span><b>${w.restDays}</b><small>no climbing or training</small></div>
      <div><span>Warm-ups</span><b>${w.warmup.warm}/${w.warmup.hard}</b><small>before hard sessions</small></div>
    </div>
    <h2>Flags</h2>${w.flags.length ? w.flags.map(flagCard).join('') : '<p class="muted small">None.</p>'}
    <h2>New bests</h2>${w.bests.length ? `<ul class="plain">${w.bests.map(b => `<li><b>${esc(b.label)}:</b> ${esc(b.value)}</li>`).join('')}</ul>` : '<p class="muted small">None this week.</p>'}
    <h2>Pain</h2>${w.pain.length ? `<ul class="plain">${w.pain.map(p => `<li>${esc(p.site)}: ${p.now != null ? p.now + '/10' : 'none logged'} <span class="muted">(week before ${p.prev != null ? p.prev + '/10' : '–'})</span></li>`).join('')}</ul>` : '<p class="muted small">No pain logged.</p>'}
    <h2>Skipped</h2>${w.skips.length ? `<ul class="plain">${w.skips.map(s => `<li>${esc(fmtShort(s.date))} ${esc(s.name)}: <b>${esc(s.reason)}</b></li>`).join('')}</ul>` : '<p class="muted small">Nothing skipped.</p>'}
    ${w.comp.rows.length ? `<h2>Target vs actual</h2><table class="stack"><thead><tr><th>Day</th><th>Exercise</th><th>Target</th><th>Actual</th></tr></thead><tbody>${w.comp.rows.map(r => `<tr><td>${esc(fmtShort(r.date))}</td><td>${esc(r.name)}</td><td>${esc(r.target)}</td><td>${esc(r.actual)}</td></tr>`).join('')}</tbody></table>` : ''}
    ${expOld ? `<p class="small note">No backup in the last ${expDays} days. ${btn('Back up now', 'backup', {}, 'link')}</p>` : ''}
  </section>`;
};

/* ---------- Settings (PRF-01, PRF-02, PRF-03, NFR-03..07) ---------- */
VIEWS.settings = () => {
  const p = P(); const eq = p.equipment || {}; const av = p.availability || {}; const T = L.T(D); const st = ui.status;
  const bws = (D.bodyweight || []).slice().sort((a, b) => b.date.localeCompare(a.date));
  return `<section class="band"><div class="sec-h"><h1>Settings</h1>${btn('Done', 'tab', { tab: 'today' }, 'link')}</div>
    <div class="card"><h2>Profile</h2>
      ${field('Grade scale', `<div class="row">${pchip('V scale', 'boulderScale', 'V', p.boulderScale || 'V')}${pchip('Font', 'boulderScale', 'Font', p.boulderScale)}</div>`, 'Changing it only changes how grades are shown; stored grades keep the scale you entered.')}
      ${field('Units', `<div class="row">${pchip('kg', 'units', 'kg', p.units || 'kg')}${pchip('lb', 'units', 'lb', p.units)}</div>`)}
      ${field('Limit grade if no recent sends', `<select data-pbind="limitV"><option value="">Not set</option>${L.V_GRADES.map(v => `<option value="${v}" ${String(p.limitV) === String(v) ? 'selected' : ''}>${esc(L.vToDisplay(v, scale()))}</option>`).join('')}</select>`)}
      <p class="small muted">Disciplines: bouldering and board. Sport climbing arrives in v2.</p></div>
    <div class="card"><h2>Equipment</h2><p class="small muted">The planner only proposes templates and tests this equipment supports.</p>
      <div class="row wrap">${[['hangboard', 'Hangboard'], ['pullupBar', 'Pull-up bar'], ['weights', 'Weights'], ['gauge', 'Force gauge']].map(([k, l]) => chip(l, 'ptoggle', { path: 'equipment.' + k }, !!eq[k])).join('')}</div>
      ${eq.hangboard ? field('Hangboard edges (mm)', `<input data-pbind="equipment.edges" value="${esc(eq.edges || '')}">`) : ''}
      ${field('Training board', `<div class="row wrap">${['none', 'Kilter', 'Moon', 'Tension', 'Other'].map(b => pchip(b === 'none' ? 'None' : b, 'equipment.board', b, eq.board || 'none')).join('')}</div>`)}
      ${eq.board && eq.board !== 'none' ? field('Usual angle (°)', `<input type="number" inputmode="numeric" data-pbind="equipment.boardAngle" data-num value="${esc(eq.boardAngle ?? '')}">`) : ''}</div>
    <div class="card"><h2>Weekly availability <span class="muted small">minutes</span></h2>
      ${L.DOW.map((dn, i) => `<div class="avail"><span>${dn}</span><div class="row">${[0, 45, 60, 90, 120].map(m => pchip(m ? String(m) : 'Off', `availability.${i}`, m, av[i] ?? 0, true)).join('')}</div></div>`).join('')}</div>
    <div class="card"><div class="sec-h"><h2>Bodyweight</h2>${btn('Add', 'bw', {}, 'link')}</div>
      ${bws.length ? `<ul class="plain">${bws.slice(0, 8).map(b => `<li class="kv"><span>${esc(fmtDay(b.date))}</span><b>${esc(U.w(b.kg))} ${U.u()}</b><button type="button" class="link small" data-act="bw-del" data-id="${esc(b.id)}">Delete</button></li>`).join('')}</ul>` : '<p class="muted">None yet.</p>'}</div>
    <div class="card"><div class="sec-h"><h2>Goals</h2>${btn('Add', 'goal-new', {}, 'link')}</div>${(D.goals || []).length ? D.goals.map(goalRow).join('') : '<p class="muted">None yet.</p>'}</div>
    <div class="card"><div class="sec-h"><h2>Thresholds</h2>${btn('Reset all', 'reset-thresholds', {}, 'link')}</div>
      <p class="small muted">Every default has a published source or is marked as a design choice. Changing a value re-checks all flags straight away.</p>
      <table class="stack thr"><thead><tr><th>Rule</th><th>Value</th><th>Source</th></tr></thead><tbody>${L.THRESHOLDS.map(t => `<tr><td>${esc(t.label)} <span class="muted small">${esc(t.req)}</span></td>
        <td><span class="nowrap"><input class="num-mid" type="number" step="${t.step}" data-tbind="${t.key}" data-num value="${esc(T[t.key])}" aria-label="${esc(t.label)}"> ${esc(t.unit)}</span>${T[t.key] !== t.def ? `<small class="muted"> default ${t.def}</small>` : ''}</td><td class="small">${srcLink(t.src)}</td></tr>`).join('')}</tbody></table></div>
    <div class="card"><h2>Your data</h2>
      ${st.platform === 'pages' ? `<p class="small">Saved in this browser on this device only. Nothing is sent anywhere, and each device keeps its own log. ${st.persisted ? 'This browser has agreed to keep the data until you clear it yourself.' : 'This browser may clear site data when space runs low, so export a backup now and then.'}</p>
      <p class="small"><b>Install it:</b> on iPhone, open this page in Safari, tap Share, then Add to Home Screen. On Android, open it in Chrome, tap the menu, then Install app. Installed, it opens without signal.</p>
      <p class="small"><b>Coming from the claude.ai version?</b> Export JSON there, then Import JSON here.</p>` : ''}
      <p class="small" ${st.platform === 'pages' ? 'hidden' : ''}>${st.mode === 'db' ? 'Stored in your private area of this page’s database. People you share the page with, editors included, cannot read it. A copy stays on this device so the log still opens without signal; changes made offline sync when you reconnect.' : 'The database is not available here, so data is saved on this device only. Export regularly.'}</p>
      ${st.error ? `<p class="err">${esc(st.error)}</p>` : ''}${st.waiting ? `<p class="small">${st.waiting} change${st.waiting > 1 ? 's' : ''} waiting to sync. ${btn('Retry now', 'flush', {}, 'link')}</p>` : ''}
      <div class="row wrap">${btn('Back up now', 'backup', {}, 'primary')}${btn('Download JSON', 'export-json')}${btn('Import JSON', 'import-json')}${btn('Import runs (GPX, TCX, CSV)', 'runs')}</div>
      <p class="small muted">CSV tables:</p><div class="row wrap">${Object.keys(L.exportCSVs({ ...D, sessions: [] })).map(f => btn(f, 'export-csv', { file: f }, 'ghost small')).join('')}</div>
      <p class="small muted">${P().lastExport ? 'Last backup ' + esc(fmtDay(P().lastExport.slice(0, 10))) + '.' : 'No backup yet.'} Back up now opens your phone’s share sheet: choose Save to Files (iCloud Drive) or Google Drive. ${D.sessions.length} sessions, ${D.pain.length} pain entries.</p></div>
    <div class="card"><h2>Safety</h2><p class="small">This tracker is a training log, not medical advice. Flags are conservative rules of thumb, each linked to its source; they prompt a check, never a verdict. It does not diagnose injuries. If pain is sharp, sudden, comes with a pop, swelling or bruising, or does not settle, see a physiotherapist or doctor.</p></div>
  </section>`;
};
