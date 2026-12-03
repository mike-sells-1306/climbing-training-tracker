import asyncio, sys, json
from playwright.async_api import async_playwright
URL = "http://localhost:8765/index.html"
errors = []
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, timezone_id="Europe/London")
        page = await ctx.new_page()
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        await page.goto(URL); await page.wait_for_selector(".setup", timeout=15000)
        await page.screenshot(path="shots/01-setup.png", full_page=True)
        # setup
        await page.fill('[data-ubind="setup.bw"]', "71")
        await page.click('[data-act="uset"][data-path="setup.goal.type"][data-val="outcome"]')
        await page.select_option('[data-ubind="setup.goal.target"]', "6")
        await page.click('[data-act="uset"][data-path="setup.focus"][data-val="strength"]')
        await page.click('[data-act="finish-setup"]')
        await page.wait_for_selector(".hero", timeout=5000)
        await page.screenshot(path="shots/02-today.png", full_page=True)
        n_planned = await page.evaluate("__ct.Store.data.sessions.length")
        print("sessions after setup:", n_planned)
        # log a quick bouldering session (timed: count actions)
        await page.click('[data-act="tab"][data-tab="log"]')
        await page.wait_for_selector('.types')
        await page.click('[data-act="dset"][data-path="type"][data-val="bouldering"]')
        await page.click('[data-act="dset"][data-path="durationMin"][data-val="90"]')
        await page.click('.rpe [data-val="7"]')
        for g in ["V3", "V4", "V5", "V5"]:
            await page.click(f'[data-act="climb-add"][data-grade="{g}"]')
        await page.click('[data-act="dset"][data-path="_cfg.style"][data-val="attempt"]')
        await page.click('[data-act="cfg-att"][data-delta="1"]'); await page.click('[data-act="cfg-att"][data-delta="1"]')
        await page.click('[data-act="climb-add"][data-grade="V6"]')
        await page.screenshot(path="shots/03-log.png", full_page=True)
        await page.click('[data-act="draft-save"]')
        await page.wait_for_selector(".hero")
        print("toast:", await page.text_content("#toast"))
        # log pain
        await page.click('[data-act="pain"]'); await page.wait_for_selector('.sheet-card')
        await page.click('[data-act="sset"][data-path="p.finger"][data-val="ring"]')
        await page.click('[data-act="sset"][data-path="p.area"][data-val="A2"]')
        await page.click('.sheet-card .rpe [data-val="6"]')
        await page.screenshot(path="shots/04-pain.png")
        await page.click('[data-act="pain-save"]')
        print("toast:", await page.text_content("#toast"))
        await page.wait_for_timeout(300)
        await page.screenshot(path="shots/05-today-after.png", full_page=True)
        # open why on first flag
        if await page.query_selector('[data-act="why"]'):
            await page.click('[data-act="why"]'); await page.screenshot(path="shots/06-why.png", full_page=True)
        for tab in ["plan", "progress", "review"]:
            await page.click(f'[data-act="tab"][data-tab="{tab}"]'); await page.wait_for_timeout(250)
            await page.screenshot(path=f"shots/07-{tab}.png", full_page=True)
        await page.click('[data-act="settings"]'); await page.wait_for_timeout(250)
        await page.screenshot(path="shots/08-settings.png", full_page=True)
        # log planned session via Today: pick the next planned one with Log it
        await page.goto(URL + "#plan"); await page.wait_for_timeout(400)
        btns = await page.query_selector_all('[data-act="session"]')
        print("plan sessions listed:", len(btns))
        # move a planned session to tomorrow of the bouldering session to trigger spacing checks
        planned = await page.evaluate("__ct.Store.data.sessions.filter(s=>s.status==='planned').map(s=>[s.id,s.date,s.templateName])")
        print("planned:", planned)
        if planned:
            await page.evaluate(f"__ct.ACT.move({{id:'{planned[0][0]}'}})"); await page.wait_for_timeout(200)
            await page.fill('.sheet-card input[type=date]', await page.evaluate("__ct.L.today()"))
            await page.dispatch_event('.sheet-card input[type=date]', 'change')
            await page.wait_for_timeout(200)
            await page.screenshot(path="shots/09-move.png")
            print("move sheet text:", (await page.text_content('.sheet-body'))[:300])
            await page.click('[data-act="close-sheet"] >> nth=1')
        # export JSON falls back to copy sheet in plain browser
        await page.goto(URL + "#settings"); await page.wait_for_timeout(300)
        await page.click('[data-act="export-json"]'); await page.wait_for_timeout(300)
        ta = await page.input_value('.sheet-card textarea')
        data = json.loads(ta); print("export sessions:", len(data["sessions"]), "pain:", len(data["pain"]))
        # desktop + dark
        await page.set_viewport_size({"width": 1280, "height": 900}); await page.emulate_media(color_scheme="dark")
        await page.goto(URL + "#today"); await page.wait_for_timeout(400)
        await page.screenshot(path="shots/10-desktop-dark.png", full_page=True)
        await b.close()
asyncio.run(main())
print("\nERRORS:" if errors else "\nno console errors"); [print(" ", e) for e in errors]
