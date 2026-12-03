import asyncio, json
from playwright.async_api import async_playwright
URL = "http://localhost:8766/climbing-training-tracker/"
errors = []
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, timezone_id="Europe/London", accept_downloads=True)
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "ERR_TUNNEL" not in m.text and "fonts" not in m.text else None)
        await page.goto(URL); await page.wait_for_selector(".setup", timeout=10000)
        print("platform:", await page.evaluate("window.__PLATFORM"), "| status:", await page.evaluate("JSON.stringify(__ct.ui.status)"))
        await page.fill('[data-ubind="setup.bw"]', "70"); await page.select_option('[data-ubind="setup.goal.target"]', "6")
        await page.click('[data-act="finish-setup"]'); await page.wait_for_selector(".hero")
        print("pill:", await page.text_content("#sync"))
        await page.goto(URL + "#log"); await page.wait_for_timeout(200)
        await page.click('[data-act="dset"][data-path="durationMin"][data-val="60"]'); await page.click('.rpe [data-val="6"]')
        await page.click('[data-act="climb-add"][data-grade="V4"]'); await page.click('[data-act="draft-save"]'); await page.wait_for_timeout(500)
        n = await page.evaluate("__ct.Store.data.sessions.length")
        # reload: data must come back from IndexedDB
        await page.reload(); await page.wait_for_selector(".hero", timeout=8000)
        print("sessions before/after reload:", n, await page.evaluate("__ct.Store.data.sessions.length"))
        print("in IndexedDB not localStorage:", await page.evaluate("localStorage.getItem('cbt-cache-v1') === null"))
        sw = await page.evaluate("navigator.serviceWorker.ready.then(r => !!r.active)")
        await page.wait_for_timeout(800)
        print("service worker active:", sw, "| controlling:", await page.evaluate("!!navigator.serviceWorker.controller"))
        manifest = await page.evaluate("fetch('manifest.webmanifest').then(r=>r.json()).then(m=>m.name+' / '+m.start_url+' / '+m.icons.length+' icons')")
        print("manifest:", manifest)
        # offline open
        await ctx.set_offline(True)
        await page.reload(); await page.wait_for_selector(".hero", timeout=10000)
        print("OFFLINE reload ok, sessions:", await page.evaluate("__ct.Store.data.sessions.length"), "| h1:", await page.text_content("#view h1"))
        await page.goto(URL + "#log"); await page.wait_for_timeout(200)
        await page.click('[data-act="dset"][data-path="durationMin"][data-val="45"]'); await page.click('.rpe [data-val="4"]'); await page.click('[data-act="dset"][data-path="type"][data-val="mobility"]')
        await page.click('[data-act="draft-save"]'); await page.wait_for_timeout(400)
        await page.reload(); await page.wait_for_selector(".hero", timeout=10000)
        print("logged offline and kept after reload:", await page.evaluate("__ct.Store.data.sessions.filter(s=>s.status==='done').length"))
        await ctx.set_offline(False)
        # export: a real download
        await page.goto(URL + "#settings"); await page.wait_for_timeout(300)
        async with page.expect_download() as dl:
            await page.click('[data-act="export-json"]')
        d = await dl.value; path = await d.path(); data = json.load(open(path))
        print("download:", d.suggested_filename, "| sessions in file:", len(data["sessions"]))
        print("settings mentions install:", "Add to Home Screen" in await page.text_content("#view"))
        await page.screenshot(path="shots/30-pages-settings.png", full_page=True)
        # import the file back (local single-save path)
        data["sessions"] = data["sessions"][:1]
        await page.evaluate("__ct.ACT['import-json']()"); await page.wait_for_timeout(100)
        await page.set_input_files('input[data-file="json"]', files=[{"name": "x.json", "mimeType": "application/json", "buffer": json.dumps(data).encode()}])
        await page.wait_for_timeout(200); await page.click('[data-act="import-do"]'); await page.wait_for_timeout(500)
        await page.reload(); await page.wait_for_selector("#view", timeout=8000); await page.wait_for_timeout(500)
        print("after import + reload, sessions:", await page.evaluate("__ct.Store.data.sessions.length"))
        await page.goto(URL + "#today"); await page.wait_for_timeout(300)
        await page.screenshot(path="shots/31-pages-today.png")
        await b.close()
asyncio.run(main())
print("\nERRORS:", errors or "none")
