# Climbing Training Tracker

Plan, log and review bouldering and board training from your phone. Every log feeds a plan change, a progress signal or an injury warning, and every warning shows the data and the published rule behind it.

**Open it:** https://mike-sells-1306.github.io/climbing-training-tracker/

## What it does

- **Plan** a season of 3–6 week blocks (base, strength, power, power endurance, performance, rest). The planner fills a week from your block focus, your equipment and the days you are free, and it respects spacing rules.
- **Log** a session in under a minute: type, duration, session RPE (0–10), climbs by tapping grades, hangboard and strength sets, benchmark tests, notes. A planned session needs only "Log it", an RPE and "Save".
- **Watch load:** weekly load (RPE × minutes) against your 4-week average, a separate finger-load budget, consecutive climbing days, and a 48-hour gap between hard finger sessions.
- **Track pain** by site and severity, with flags for high, rising, persistent or not-settling pain. Every pain flag suggests seeing a physio or doctor; the app never diagnoses.
- **Prove progress** with a fixed benchmark battery scheduled at the end of every block (max hang, weighted pull-up, front lever, finger endurance, max-distance move, hip mobility), charted raw and as % bodyweight, plus a grade pyramid with your consistent grade.
- **Review** each week and each block: sessions done against planned, load trends, flags, new bests, pain trend and skip reasons.
- **Import runs** from your watch (GPX, TCX, or a CSV such as Strava's activities export), with duplicates detected.
- **Check the tracker itself:** Review → Tracker health works out the success measures from your own log: planned sessions logged, median time to log a session, compliance, end-of-block retests, and decisions you changed because of a flag.

Bouldering and board climbing come first; sport climbing is planned for v2.

## Your data

Everything you log stays **in this browser on this device**: nothing is sent to any server, including GitHub. The code in this repository contains no personal data.

- Each device keeps its own log. **Back up now** (on Today when a backup is due, or in Settings) opens your phone's share sheet so you can save the file to iCloud Drive or Google Drive; where sharing files isn't supported it downloads instead. **Import JSON** restores a backup or moves your log to another device.
- **Install it** to your home screen so the browser keeps your data and the app opens without signal:
  - iPhone: open the link in Safari → Share → **Add to Home Screen**.
  - Android: open the link in Chrome → menu → **Install app**.
- Today reminds you to back up when your last backup is more than 7 days old.

## Not medical advice

This is a training log. Its flags are conservative rules of thumb, each linked in **Settings → Thresholds** to its source and the strength of its evidence. They prompt a check, never a verdict. If pain is sharp or sudden, comes with a pop, swelling or bruising, or does not settle, see a physiotherapist or doctor.

## Development

No dependencies beyond Python 3 with Pillow (for the icons) and Node 18+ (for the tests).

```
src/                 app sources: logic.js (pure rules), store.js (storage), ui.js, views*.js, actions.js, main.js, style.css, sw.js
build.py             builds docs/ (GitHub Pages) and dist/ (single-file Claude artifact)
docs/                the published site: page, service worker, manifest, icons
tests/logic.test.js  29 tests: one per checkable acceptance test, plus data migration and tracker health
tests/perf.test.js   load test: 2,000 sessions, slowest calculation must stay under 300 ms
tests/*_test.py      browser walkthroughs (Playwright)
```

```sh
python3 build.py                           # rebuild docs/ and dist/
TZ=Europe/London node tests/logic.test.js  # run the logic tests
TZ=Europe/London node tests/perf.test.js   # run the load test
```

Change files in `src/`, run `python3 build.py`, and commit `docs/` with your changes. GitHub Pages serves `docs/` from the `main` branch.

Stored data carries a format number (`L.SCHEMA` in `src/logic.js`). When a change alters what is stored, bump it and add a step to `L.migrate`, so logs already on people's phones upgrade on their next open.

The same sources also build a Claude artifact (`dist/index.html`), which stores data in the artifact's private per-user database instead of the device.
