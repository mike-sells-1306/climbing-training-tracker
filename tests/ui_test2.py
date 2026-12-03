import asyncio, json
from playwright.async_api import async_playwright
URL = "http://localhost:8765/index.html"
errors = []
SEED = r"""
(() => {
 const {L, Store} = __ct; const D = Store.data; const today = L.today(); const ws = L.weekStart(today);
 const p = {setupDone:true, boulderScale:'V', units:'kg', limitV:5, equipment:{hangboard:true, edges:'20, 15', board:'Kilter', boardAngle:40, pullupBar:true, weights:true}, availability:{0:90,1:0,2:90,3:0,4:60,5:120,6:60}, thresholds:{}};
 const out = {profile:p, bodyweight:[{id:'bw1',date:L.addDays(ws,-56),kg:72},{id:'bw2',date:L.addDays(ws,-21),kg:71}], goals:[{id:'g1',type:'outcome',title:'Send V7',metric:'grade',target:7,baseline:5,deadline:L.addDays(today,90),status:'active'},{id:'g2',type:'performance',title:'Max hang +20 kg',metric:'bench:maxhang',target:20,baseline:12,deadline:L.addDays(today,60),status:'active'}],
   seasons:[{id:'se1',name:'Winter strength',goalIds:['g1','g2']}], blocks:[{id:'b0',seasonId:'se1',focus:'base',start:L.addDays(ws,-56),end:L.addDays(ws,-29),goalIds:['g1']},{id:'b1',seasonId:'se1',focus:'strength',start:L.addDays(ws,-28),end:L.addDays(ws,13),goalIds:['g1','g2']}], templates:[], sessions:[], pain:[]};
 let n=0; const mk=(date,o)=>({id:'s'+(n++),date,time:'18:30',status:'done',venue:{io:'indoor',name:'The Arch'},climbs:[],sets:[],bench:[],createdAt:date+'T19:00:00Z',updatedAt:date+'T19:00:00Z',rev:1,history:[],...o});
 for (let w=8; w>=0; w--) { const m = L.addDays(ws,-7*w); const scale = w===0?1.5:1;
   if (L.addDays(m,0)<=today) out.sessions.push(mk(L.addDays(m,0),{type:'bouldering',durationMin:Math.round(90*scale),rpe:7,climbs:[['V3',1,1],['V4',1,1],['V5',2,1],['V5',3,w<4?1:0],['V6',4,w<2?1:0]].map(([g,a,s])=>({grade:g,scale:'V',attempts:a,sent:!!s,style:s?(a>1?'redpoint':'flash'):'attempt'}))}));
   if (L.addDays(m,2)<=today) out.sessions.push(mk(L.addDays(m,2),{type:'hangboard',durationMin:45,rpe:8,sets:[{kind:'hang',name:'Max hang',sets:5,reps:1,hangS:10,edgeMm:20,grip:'half crimp',addedKg:10+(8-w)}]}));
   if (L.addDays(m,5)<=today) out.sessions.push(mk(L.addDays(m,5),{type:'running',durationMin:35,rpe:4,run:{distanceKm:6.2,avgHr:148,source:'gpx'}}));
 }
 out.sessions.push(mk(L.addDays(ws,-29),{type:'benchmark',durationMin:80,rpe:8,bench:[{testId:'maxhang',value:12,bwKg:71.5,edgeMm:20,grip:'half crimp',conditions:{temp:14}},{testId:'pullup',value:20},{testId:'highstep',value:95}]}));
 out.sessions.push(mk(L.addDays(ws,-57),{type:'benchmark',durationMin:80,rpe:8,bench:[{testId:'maxhang',value:10,bwKg:72},{testId:'pullup',value:18},{testId:'highstep',value:96}]}));
 out.sessions.push({...L.planFromTemplate(L.templateById(out,'bt_limit'),L.addDays(ws,-3)),status:'skipped',skipReason:'pain'});
 out.pain.push({id:'p1',date:L.addDays(today,-12),onset:L.addDays(today,-12),site:'finger',side:'L',finger:'ring',area:'A2',severity:2},{id:'p2',date:L.addDays(today,-6),site:'finger',side:'L',finger:'ring',area:'A2',severity:3},{id:'p3',date:L.addDays(today,-1),site:'finger',side:'L',finger:'ring',area:'A2',severity:4});
 return Store.replaceAll(out);
})()
"""
GPX = """<?xml version="1.0"?><gpx><trk><trkseg>
<trkpt lat="51.50" lon="-0.10"><time>2026-12-02T07:00:00Z</time><extensions><gpxtpx:hr>140</gpxtpx:hr></extensions></trkpt>
<trkpt lat="51.53" lon="-0.10"><time>2026-12-02T07:21:00Z</time><extensions><gpxtpx:hr>152</gpxtpx:hr></extensions></trkpt></trkseg></trk></gpx>"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, timezone_id="Europe/London")
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "ERR_TUNNEL" not in m.text else None)
        await page.goto(URL); await page.wait_for_timeout(500)
        await page.evaluate(SEED); await page.goto(URL + "#today"); await page.reload(); await page.wait_for_timeout(600)
        flags = await page.evaluate("__ct.L.flags(__ct.Store.data).map(f=>f.req+' | '+f.title)")
        print("FLAGS:", *flags, sep="\n  ")
        await page.screenshot(path="shots/20-today-seeded.png", full_page=True)
        await page.goto(URL + "#progress"); await page.wait_for_timeout(500)
        await page.screenshot(path="shots/21-progress.png", full_page=True)
        await page.click('[data-act="uset"][data-path="prog.pct"][data-val="true"]'); await page.wait_for_timeout(200)
        print("pct row:", (await page.text_content('.stack tbody tr'))[:80])
        await page.goto(URL + "#review"); await page.wait_for_timeout(400)
        await page.screenshot(path="shots/22-review-week.png", full_page=True)
        print("REVIEW headline:", await page.text_content('.headline'))
        print("skips:", await page.evaluate("[...document.querySelectorAll('.plain li')].map(x=>x.textContent).filter(t=>/pain|fatigue|time/.test(t))"))
        await page.click('[data-act="uset"][data-path="rev.view"][data-val="block"]'); await page.wait_for_timeout(300)
        await page.screenshot(path="shots/23-review-block.png", full_page=True)
        print("BLOCK verdicts:", await page.evaluate("[...document.querySelectorAll('.stack tbody tr')].map(r=>r.textContent)"))
        # benchmark log with %BW
        await page.goto(URL + "#log"); await page.wait_for_timeout(300)
        await page.click('[data-act="dset"][data-path="type"][data-val="benchmark"]')
        await page.click('[data-act="dset"][data-path="durationMin"][data-val="90"]'); await page.click('.rpe [data-val="8"]')
        await page.fill('[data-bind="_bench.maxhang.value"]', "14")
        print("pctBW live:", await page.text_content('[data-pctbw="maxhang"]'))
        await page.click('[data-act="draft-save"]'); await page.wait_for_timeout(300)
        print("toast:", await page.text_content('#toast'))
        # GPX import with duplicate check
        await page.evaluate("__ct.ACT.runs()"); await page.wait_for_timeout(200)
        await page.set_input_files('input[data-file="runs"]', files=[{"name": "run.gpx", "mimeType": "application/gpx+xml", "buffer": GPX.encode()}])
        await page.wait_for_timeout(400)
        await page.screenshot(path="shots/24-runs.png")
        await page.click('[data-act="runs-all"][data-val="4"]'); await page.click('[data-act="runs-do"]'); await page.wait_for_timeout(300)
        print("toast:", await page.text_content('#toast'))
        run = await page.evaluate("__ct.Store.data.sessions.filter(s=>s.run&&s.run.source==='gpx'&&s.date==='2026-12-02')")
        print("imported run:", run[0]["durationMin"], run[0]["run"], "load", run[0]["rpe"]*run[0]["durationMin"])
        # re-import same file → marked duplicate
        await page.evaluate("__ct.ACT.runs()"); await page.wait_for_timeout(200)
        await page.set_input_files('input[data-file="runs"]', files=[{"name": "run.gpx", "mimeType": "application/gpx+xml", "buffer": GPX.encode()}])
        await page.wait_for_timeout(300); print("dup shown:", "already logged" in await page.text_content('.sheet-body'))
        await page.evaluate("__ct.ACT['close-sheet']()")
        # JSON round trip
        exp = await page.evaluate("JSON.stringify(__ct.L.exportData(__ct.Store.data))")
        await page.evaluate("__ct.ACT['import-json']()"); await page.wait_for_timeout(100)
        await page.set_input_files('input[data-file="json"]', files=[{"name": "x.json", "mimeType": "application/json", "buffer": exp.encode()}])
        await page.wait_for_timeout(300); await page.click('[data-act="import-do"]'); await page.wait_for_timeout(800)
        again = await page.evaluate("JSON.stringify(__ct.L.exportData(__ct.Store.data))")
        strip = lambda s: {k: v for k, v in json.loads(s).items() if k != 'exportedAt'}
        print("round trip identical:", strip(exp) == strip(again))
        # viewport shots of the log form on phone
        await page.goto(URL + "#log"); await page.wait_for_timeout(300)
        await page.click('[data-act="dset"][data-path="type"][data-val="board"]')
        for g in ["V4", "V5", "V6"]: await page.click(f'[data-act="climb-add"][data-grade="{g}"]')
        await page.wait_for_timeout(2800)
        await page.evaluate("document.querySelector('.climbs').scrollIntoView({block:'center'})"); await page.wait_for_timeout(200)
        await page.screenshot(path="shots/25-log-viewport.png")
        await page.goto(URL + "#settings"); await page.wait_for_timeout(300)
        await page.screenshot(path="shots/26-settings.png", full_page=True)
        # threshold change re-evaluates flags
        before = await page.evaluate("__ct.L.flags(__ct.Store.data).length")
        await page.fill('[data-tbind="painHigh"]', "3"); await page.dispatch_event('[data-tbind="painHigh"]', 'change'); await page.wait_for_timeout(200)
        after = await page.evaluate("__ct.L.flags(__ct.Store.data).length")
        print("flags before/after lowering pain threshold:", before, after)
        await b.close()
asyncio.run(main())
print("\nERRORS:", errors if errors else "none")
