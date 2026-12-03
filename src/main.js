/* Boot: routing, global listeners, storage hookup */
const TAB_IDS = ['today', 'log', 'plan', 'progress', 'review', 'settings'];
function route() {
  const h = (location.hash || '#today').slice(1);
  ui.tab = TAB_IDS.includes(h) ? h : 'today';
  if (ui.tab !== 'log' && ui.draft && ui.draft._isNew && !ui.draftChanged && !(ui.draft.climbs || []).length) ui.draft = null;
  if (ui.tab === 'log' && ui.draft && !ui.draftChanged) ui.draft._t0 = Date.now();
  ui.sheet = null; ui.lastTab = null; render(); window.scrollTo(0, 0);
}
let rq = null; const schedule = () => { if (rq) return; rq = requestAnimationFrame(() => { rq = null; render(); }); };
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled || el.classList.contains('disabled')) return;
  const fn = ACT[el.dataset.act]; if (!fn) return; e.preventDefault();
  try { const r = fn({ ...el.dataset }, el, e); if (r && r.catch) r.catch(err => { console.error(err); toast('Something went wrong: ' + err.message); }); }
  catch (err) { console.error(err); toast('Something went wrong: ' + err.message); }
});
document.addEventListener('input', onField);
document.addEventListener('change', e => { onField(e); onFile(e); });
document.addEventListener('focusout', () => setTimeout(() => { if (ui.dirty && !isTyping()) render(); }, 0));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && ui.sheet) closeSheet(); });
document.addEventListener('submit', e => e.preventDefault());
window.addEventListener('hashchange', route);
let prevSt = {};
Store.init(() => schedule(), st => {
  ui.status = st; const big = st.mode !== prevSt.mode || st.profileLoaded !== prevSt.profileLoaded || st.stale !== prevSt.stale || !!st.error !== !!prevSt.error; prevSt = st;
  if (big) schedule(); else { const s = $('#sync'); if (s) s.innerHTML = syncHTML(); }
}, id => { if (ui.draft && ui.draft.id === id) { ui.draftConflict = true; schedule(); } });
route();
if (window.__PLATFORM === 'pages' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
window.__ct = { Store, ACT, ui, L };
window.__ct.render = render;
