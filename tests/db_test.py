import asyncio
from playwright.async_api import async_playwright
URL = "http://localhost:8765/index.html"
MOCK = r"""
(() => {
  const store = new Map(JSON.parse(localStorage.getItem('__mockdb') || '[]')); const save = () => localStorage.setItem('__mockdb', JSON.stringify([...store])); const subs = []; let offline = false; let writes = 0;
  const meta = { fromCache: false, hasPendingWrites: false };
  const snapDoc = (path) => { const v = store.get(path); return { id: path.split('/').pop(), exists: v !== undefined, data: () => v && JSON.parse(JSON.stringify(v)), metadata: meta }; };
  const notify = () => setTimeout(() => subs.forEach(s => s()), 5);
  const docRef = (path) => ({ id: path.split('/').pop(), path,
    get: async () => snapDoc(path),
    set: async (d) => { if (offline) throw { code: 'unavailable', message: 'offline' }; if (path.split('/').length % 2) throw new TypeError('odd'); writes++; store.set(path, JSON.parse(JSON.stringify(d))); save(); notify(); },
    update: async (d) => { store.set(path, { ...store.get(path), ...d }); notify(); },
    delete: async () => { if (offline) throw { code: 'unavailable' }; store.delete(path); save(); notify(); },
    onSnapshot: (next) => { const f = () => next(snapDoc(path)); subs.push(f); setTimeout(f, 10); return () => {}; },
    collection: (c) => colRef(path + '/' + c) });
  const colRef = (path) => ({ path, doc: (id) => docRef(path + '/' + (id || Math.random().toString(36).slice(2))),
    onSnapshot: (next) => { let prev = new Map(); const f = () => { const docs = [...store.keys()].filter(k => k.startsWith(path + '/') && k.split('/').length === path.split('/').length + 1).sort().map(snapDoc);
        const changes = docs.filter(d => prev.has(d.id) && JSON.stringify(prev.get(d.id)) !== JSON.stringify(d.data())).map(d => ({ type: 'modified', doc: d }));
        prev = new Map(docs.map(d => [d.id, d.data()])); next({ docs, size: docs.length, empty: !docs.length, docChanges: () => changes, metadata: meta }); };
      subs.push(f); setTimeout(f, 10); return () => {}; } });
  const db = { doc: docRef, collection: colRef };
  const user = { id: async () => 'u123', isOwner: async () => true };
  window.__mock = { store, setOffline: v => { offline = v; }, writes: () => writes };
  window.claude = { use: async (n) => n === 'db' ? db : n === 'user' ? user : null };
})();
"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, timezone_id="Europe/London")
        await ctx.add_init_script(MOCK)
        page = await ctx.new_page(); errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        await page.goto(URL); await page.wait_for_selector(".setup", timeout=8000)
        print("status:", await page.evaluate("JSON.stringify(__ct.ui.status)"))
        await page.fill('[data-ubind="setup.bw"]', "70"); await page.select_option('[data-ubind="setup.goal.target"]', "6")
        await page.click('[data-act="finish-setup"]'); await page.wait_for_selector(".hero"); await page.wait_for_timeout(400)
        keys = await page.evaluate("[...__mock.store.keys()]")
        print("db paths written:", sorted(keys))
        print("all under private subtree:", all(k.startswith("data/users/u123/") for k in keys))
        print("sync pill:", await page.text_content("#sync"))
        # offline logging → outbox → flush
        await page.evaluate("__mock.setOffline(true)")
        await page.goto(URL + "#log"); await page.wait_for_timeout(200)
        await page.click('[data-act="dset"][data-path="durationMin"][data-val="60"]'); await page.click('.rpe [data-val="5"]'); await page.click('[data-act="draft-save"]')
        await page.wait_for_timeout(1800)
        print("offline pill:", await page.text_content("#sync"), "| outbox:", await page.evaluate("Object.keys(JSON.parse(localStorage.getItem('cbt-outbox-v1')||'{}'))"))
        print("session visible while offline:", await page.evaluate("__ct.Store.data.sessions.filter(s=>s.status==='done').length"))
        # reload while still offline: the cache + outbox must keep the session
        await page.reload(); await page.wait_for_timeout(1200)
        print("after offline reload, done sessions:", await page.evaluate("__ct.Store.data.sessions.filter(s=>s.status==='done').length"))
        await page.evaluate("__mock.setOffline(false)"); await page.evaluate("__ct.Store.flush()"); await page.wait_for_timeout(800)
        print("after reconnect pill:", await page.text_content("#sync"), "| sessions in db:", await page.evaluate("[...__mock.store.keys()].filter(k=>k.includes('/sessions/')).length"))
        # conflict: edit open here, other device saves meanwhile
        sid = await page.evaluate("__ct.Store.data.sessions.find(s=>s.status==='done').id")
        await page.evaluate(f"__ct.ACT.edit({{id:'{sid}'}})"); await page.wait_for_timeout(300)
        await page.evaluate(f"""(() => {{ const k='data/users/u123/main/sessions/{sid}'; const v=JSON.parse(JSON.stringify(__mock.store.get(k))); v.rev=(v.rev||1)+1; v.durationMin=75; v.updatedAt=new Date().toISOString(); __ct.L; window.__mock.store.set(k,v); localStorage.setItem('__mockdb', JSON.stringify([...window.__mock.store])); }})()""")
        await page.evaluate("__ct.Store.saveProfile({...__ct.Store.data.profile})")  # triggers a notify cycle
        await page.wait_for_timeout(300)
        print("draft conflict banner:", "changed on another device" in (await page.text_content("#view")))
        await page.click('.rpe [data-val="6"]'); await page.click('[data-act="draft-save"]'); await page.wait_for_timeout(400)
        s = await page.evaluate(f"__ct.Store.data.sessions.find(s=>s.id==='{sid}')")
        print("conflict kept both:", bool(s.get("conflict")), "mine rpe", s["rpe"], "theirs duration", s["conflict"]["theirs"]["durationMin"] if s.get("conflict") else None)
        print("conflict card on Today:", "edited in two places" in (await page.text_content("#view")))
        await page.click('[data-act="conflict-theirs"]'); await page.wait_for_timeout(300)
        s = await page.evaluate(f"__ct.Store.data.sessions.find(s=>s.id==='{sid}')")
        print("resolved -> duration", s["durationMin"], "conflict gone", not s.get("conflict"), "history kept", len(s["history"]))
        print("errors:", errs or "none")
        await b.close()
asyncio.run(main())
