"""v1 -> v1.1 on the same device: data survives, format migrates; then backup, health panel and speed checks."""
import asyncio, json, os, subprocess, time
from playwright.async_api import async_playwright
URL = "http://localhost:8766/climbing-training-tracker/"
LINK = "/tmp/site/climbing-training-tracker"
errors = []
def serve(path):
    os.remove(LINK); os.symlink(path, LINK)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, timezone_id="Europe/London", accept_downloads=True)
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        # --- v1: set up and log
        serve("/tmp/v1/docs")
        await page.goto(URL); await page.wait_for_selector(".setup", timeout=10000)
        await page.fill('[data-ubind="setup.bw"]', "70"); await page.select_option('[data-ubind="setup.goal.target"]', "6")
        await page.click('[data-act="finish-setup"]'); await page.wait_for_selector(".hero")
        await page.goto(URL + "#log"); await page.wait_for_timeout(200)
        await page.click('[data-act="dset"][data-path="durationMin"][data-val="60"]'); await page.click('.rpe [data-val="6"]'); await page.click('[data-act="draft-save"]')
        await page.wait_for_timeout(600)
        v1 = await page.evaluate("({n: __ct.Store.data.sessions.length, schema: __ct.Store.data.profile.schema, dec: __ct.Store.data.decisions})")
        print("v1 data:", v1)
        # --- deploy v1.1 and reopen (network-first page fetch picks up the new build)
        serve("/home/claude/climbing-training-tracker/docs")
        await page.reload(); await page.wait_for_timeout(1500); await page.reload(); await page.wait_for_selector(".hero", timeout=10000)
        new = await page.evaluate("({n: __ct.Store.data.sessions.length, schema: __ct.Store.data.profile.schema, dec: __ct.Store.data.decisions, hasHealth: typeof __ct.L.trackerHealth})")
        print("after upgrade:", new)
        print("backup nudge shown:", "Back up your log" in await page.text_content("#view"))
        # --- backup: headless Chromium has no file share sheet, so it falls back to a download
        async with page.expect_download() as dl:
            await page.click('.backup [data-act="backup"]')
        d = await dl.value; data = json.load(open(await d.path()))
        await page.wait_for_timeout(300)
        print("backup file:", d.suggested_filename, "| schema", data["schema"], "| decisions" , data["decisions"], "| nudge gone:", "Back up your log" not in await page.text_content("#view"))
        # --- log timing
        await page.goto(URL + "#log"); await page.wait_for_timeout(1200)
        await page.click('[data-act="dset"][data-path="durationMin"][data-val="45"]'); await page.click('.rpe [data-val="5"]'); await page.click('[data-act="draft-save"]'); await page.wait_for_timeout(400)
        print("logSec on new session:", await page.evaluate("__ct.Store.data.sessions.filter(s=>s.logSec).map(s=>s.logSec)"))
        # --- decision button on a flag: make a flag by logging 3 climbing days in a row
        await page.evaluate("""(() => { const L = __ct.L; const t = L.today(); for (const k of [1,2]) __ct.Store.saveSession(L.withHistory(null, {id: 'x'+k, date: L.addDays(t,-k), type:'bouldering', status:'done', durationMin:60, rpe:6, climbs:[], sets:[], bench:[]})); __ct.render(); })()""")
        await page.goto(URL + "#today"); await page.wait_for_timeout(300)
        await page.click('[data-act="why"]'); await page.click('[data-act="decide"]'); await page.wait_for_timeout(200)
        print("decision recorded:", await page.evaluate("__ct.Store.data.decisions.length"))
        await page.goto(URL + "#review"); await page.wait_for_timeout(200)
        await page.click('[data-act="uset"][data-path="rev.view"][data-val="health"]'); await page.wait_for_timeout(300)
        print("health rows:", await page.evaluate("[...document.querySelectorAll('.health li')].map(li=>li.querySelector('strong').textContent+': '+li.querySelector('.hv b').textContent)"))
        await page.screenshot(path="/home/claude/tracker/shots/40-health.png", full_page=True)
        # --- speed with 2,000 sessions (NFR-08: each screen under 1 s)
        seed = subprocess.run(["node", "-e", "const {seed}=require('./tests/perf.test.js');process.stdout.write(JSON.stringify(seed(2000)))"], capture_output=True, text=True, env={**os.environ, "TZ": "Europe/London"}).stdout
        seed = seed[seed.index('{'):]
        await page.evaluate("d => __ct.Store.replaceAll(d)", json.loads(seed))
        for tab in ["today", "progress", "review", "plan"]:
            await page.goto(URL + "#" + tab); await page.wait_for_timeout(300)
            ms = await page.evaluate("(() => { const t = performance.now(); __ct.ui.lastTab = null; __ct.render(); return Math.round(performance.now() - t); })()")
            print(f"render {tab:9s} {ms} ms")
        await page.goto(URL + "#today"); await page.reload(); t0 = time.time(); await page.wait_for_selector(".hero", timeout=10000)
        print("cold open with 2,000 sessions:", round((time.time() - t0) * 1000), "ms (includes reading IndexedDB)")
        await b.close()
asyncio.run(main())
print("\nERRORS:", errors or "none")
