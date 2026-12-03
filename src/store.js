/* Storage: the artifact database (private per-user subtree) with a local mirror and an offline outbox. */
const Store = (() => {
  const PAGES = window.__PLATFORM === 'pages';
  // Device storage for the GitHub Pages build: IndexedDB holds far more than localStorage (~5 MB, shared by every Pages site on the account).
  const Disk = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('climbing-training-tracker', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
    const tx = (mode, fn) => open().then(db => new Promise((res, rej) => { const t = db.transaction('kv', mode); const q = fn(t.objectStore('kv')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }));
    return { get: k => tx('readonly', s => s.get(k)), set: (k, v) => tx('readwrite', s => s.put(v, k)) };
  })();
  let diskBroken = false, persisted = null;
  const LS_CACHE = 'cbt-cache-v1', LS_OUT = 'cbt-outbox-v1';
  const lsGet = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const LISTS = ['bodyweight', 'goals', 'seasons', 'blocks', 'templates', 'decisions'];
  const COLS = ['sessions', 'pain'];
  const clone = x => JSON.parse(JSON.stringify(x));
  const data = { profile: {}, bodyweight: [], goals: [], seasons: [], blocks: [], templates: [], sessions: [], pain: [], decisions: [] };
  let db = null, base = null, mode = 'starting', onChange = () => {}, onStatus = () => {}, onRemoteEdit = () => {};
  const fresh = {}; let outbox = lsGet(LS_OUT) || {}; let pending = 0; let lastError = null; let staleTimer = null; let stale = false;

  const persist = () => {
    if (PAGES && !diskBroken) return Disk.set(LS_CACHE, data).then(() => { if (lastError && lastError.startsWith('Could not save')) { lastError = null; emitStatus(); } })
      .catch(e => { lastError = `Could not save on this device (${(e && e.message) || 'storage error'}). Export your data now.`; emitStatus(); });
    if (!lsSet(LS_CACHE, data) && mode !== 'db') { lastError = 'Could not save on this device (storage full or blocked). Export your data now.'; emitStatus(); }
    return Promise.resolve();
  };
  const status = () => ({ mode, pending, waiting: Object.keys(outbox).length, stale, error: lastError, platform: PAGES ? 'pages' : 'artifact', persisted, profileLoaded: !!fresh.profile, synced: mode === 'db' && [...LISTS, 'profile', ...COLS].every(k => fresh[k]) });
  const emitStatus = () => onStatus(status());
  const ref = name => db.doc(`${base}/${name}`);
  const col = name => db.doc(`${base}/main`).collection(name);

  // Re-apply writes that have not reached the database yet over whatever a snapshot delivered.
  const overlay = () => {
    for (const e of Object.values(outbox)) {
      if (e.kind === 'doc') { if (e.path === 'profile') data.profile = clone(e.data); else data[e.path] = clone(e.data.items || []); }
      else { const arr = data[e.col].slice(); const i = arr.findIndex(x => x.id === e.id); if (e.del) { if (i >= 0) arr.splice(i, 1); } else if (i >= 0) arr[i] = clone(e.data); else arr.push(clone(e.data)); data[e.col] = arr; }
    }
  };
  // A snapshot the store has not confirmed may be partial; when this device already holds that data, wait for the confirmed one.
  let hadCache = false;
  const skipCached = (k, meta) => hadCache && meta && meta.fromCache && !fresh[k];
  const mark = (k, meta) => { if (meta && !meta.fromCache) fresh[k] = true; if (status().synced && staleTimer) { clearTimeout(staleTimer); staleTimer = null; stale = false; } };

  function subscribe() {
    const fail = k => e => { lastError = `Lost the live connection to your ${k} (${e && e.code || 'error'}). Reload the page to reconnect.`; emitStatus(); };
    ref('profile').onSnapshot(s => { if (skipCached('profile', s.metadata)) return; data.profile = s.exists ? clone(s.data()) : {}; mark('profile', s.metadata); overlay(); persist(); onChange('profile'); emitStatus(); }, fail('profile'));
    for (const k of LISTS) ref(k).onSnapshot(s => { if (skipCached(k, s.metadata)) return; data[k] = s.exists ? clone(s.data().items || []) : []; mark(k, s.metadata); overlay(); persist(); onChange(k); emitStatus(); }, fail(k));
    for (const k of COLS) col(k).onSnapshot(q => {
      if (skipCached(k, q.metadata)) return;
      const prev = new Map(data[k].map(x => [x.id, x]));
      data[k] = q.docs.map(d => clone(d.data()));
      if (k === 'sessions') for (const ch of q.docChanges()) if (ch.type === 'modified' && !ch.doc.metadata.hasPendingWrites) { const old = prev.get(ch.doc.id); if (old) onRemoteEdit(ch.doc.id); }
      mark(k, q.metadata); overlay(); persist(); onChange(k); emitStatus();
    }, fail(k));
    staleTimer = setTimeout(() => { if (!status().synced) { stale = true; emitStatus(); } }, 10000);
  }

  const chains = {};
  const enqueue = (key, fn) => { const p = (chains[key] || Promise.resolve()).then(fn); chains[key] = p.catch(() => {}); return p; };
  const keyOf = e => e.kind === 'doc' ? e.path : `${e.col}/${e.id}`;
  async function doWrite(e) {
    if (e.kind === 'doc') return ref(e.path).set(e.data);
    const r = col(e.col).doc(e.id); return e.del ? r.delete() : r.set(e.data);
  }
  function write(e) {
    persist();
    if (mode !== 'db') { emitStatus(); return Promise.resolve(); }
    const key = keyOf(e); outbox[key] = e; lsSet(LS_OUT, outbox); pending++; emitStatus();
    return enqueue(key, async () => {
      try {
        let tries = 0;
        for (;;) {
          try { await doWrite(e); break; }
          catch (err) { if ((!err || err.code === 'unavailable') && tries++ < 1) { await new Promise(r => setTimeout(r, 400 + Math.random() * 800)); continue; } throw err; }
        }
        if (outbox[key] === e) { delete outbox[key]; lsSet(LS_OUT, outbox); }
        lastError = null;
      } catch (err) {
        const code = err && err.code;
        if (code === 'quota_exceeded') lastError = 'The database is full. Export your data, then delete old sessions to make room.';
        else if (code === 'invalid_argument') { lastError = 'A save was refused (the entry may be too large). Your copy on this device is kept.'; delete outbox[key]; lsSet(LS_OUT, outbox); }
        else if (code === 'revoked') lastError = 'Access to the database ended. Changes are kept on this device.';
        // anything else (offline, unavailable): stays in the outbox for the next flush
      } finally { pending--; emitStatus(); }
    });
  }
  let flushing = false;
  async function flush() {
    if (mode !== 'db' || flushing) return; flushing = true;
    try { for (const e of Object.values(outbox)) await write(e); } finally { flushing = false; }
  }

  async function init(changeCb, statusCb, remoteEditCb) {
    onChange = changeCb; onStatus = statusCb; onRemoteEdit = remoteEditCb || onRemoteEdit;
    let cache = null;
    if (PAGES) { try { cache = await Disk.get(LS_CACHE); } catch (e) { diskBroken = true; } if (!cache) cache = lsGet(LS_CACHE); }
    else cache = lsGet(LS_CACHE);
    hadCache = !!(cache && cache.profile && cache.profile.setupDone); if (cache) for (const k of Object.keys(data)) if (cache[k] != null) data[k] = cache[k];
    overlay();
    let migrated = false;
    try { const m = window.Logic.migrate(data); if (m.changed) { Object.assign(data, m.data); migrated = true; } } catch (e) { lastError = e.message; }
    onChange('cache');
    if (PAGES) {
      mode = 'local'; if (migrated) persist();
      try { persisted = navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : null; } catch (e) { persisted = null; }
      emitStatus(); onChange('mode'); return;
    }
    let user = null;
    try { const c = window.claude; if (c && c.use) { db = await c.use('db'); user = await c.use('user'); } } catch (e) { db = null; }
    let id = null; try { id = user ? await user.id() : null; } catch (e) { id = null; }
    if (!db || !id) { mode = 'local'; emitStatus(); onChange('mode'); return; }
    base = 'data/users/' + id; mode = 'db'; emitStatus();
    subscribe(); flush(); setInterval(flush, 30000); window.addEventListener('online', flush);
  }

  const upsert = (k, x) => { const arr = data[k].slice(); const i = arr.findIndex(y => y.id === x.id); if (i >= 0) arr[i] = x; else arr.push(x); data[k] = arr; };
  return {
    data, init, status, flush,
    saveProfile(p) { data.profile = p; return write({ kind: 'doc', path: 'profile', data: clone(p) }); },
    saveList(k) { return write({ kind: 'doc', path: k, data: { items: clone(data[k]), updatedAt: new Date().toISOString() } }); },
    saveSession(s) { upsert('sessions', s); return write({ kind: 'col', col: 'sessions', id: s.id, data: clone(s) }); },
    deleteSession(id) { data.sessions = data.sessions.filter(s => s.id !== id); return write({ kind: 'col', col: 'sessions', id, del: true }); },
    savePain(p) { upsert('pain', p); return write({ kind: 'col', col: 'pain', id: p.id, data: clone(p) }); },
    deletePain(id) { data.pain = data.pain.filter(p => p.id !== id); return write({ kind: 'col', col: 'pain', id, del: true }); },
    async replaceAll(next, progress) {
      if (mode !== 'db') { data.profile = next.profile; for (const k of [...LISTS, ...COLS]) data[k] = next[k].slice(); await persist(); progress && progress(1, 1); emitStatus(); return; }
      const oldS = data.sessions.map(s => s.id).filter(id => !next.sessions.some(s => s.id === id));
      const oldP = data.pain.map(p => p.id).filter(id => !next.pain.some(p => p.id === id));
      data.profile = next.profile; for (const k of LISTS) data[k] = next[k];
      data.sessions = next.sessions.slice(); data.pain = next.pain.slice();
      const jobs = [() => this.saveProfile(next.profile), ...LISTS.map(k => () => this.saveList(k)),
        ...next.sessions.map(s => () => write({ kind: 'col', col: 'sessions', id: s.id, data: clone(s) })), ...next.pain.map(p => () => write({ kind: 'col', col: 'pain', id: p.id, data: clone(p) })),
        ...oldS.map(id => () => write({ kind: 'col', col: 'sessions', id, del: true })), ...oldP.map(id => () => write({ kind: 'col', col: 'pain', id, del: true }))];
      for (let i = 0; i < jobs.length; i += 4) { await Promise.all(jobs.slice(i, i + 4).map(j => j())); progress && progress(Math.min(jobs.length, i + 4), jobs.length); }
    }
  };
})();
