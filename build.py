"""Build the tracker.

  dist/index.html  - single-file page published as a Claude artifact (private database)
  docs/            - GitHub Pages site: page, service worker, manifest and icons (data stays on the device)
"""
import hashlib, json, pathlib
from PIL import Image, ImageDraw

root = pathlib.Path(__file__).parent
src = root / "src"
tpl = (src / "index.template.html").read_text()
css = (src / "style.css").read_text()
logic = (src / "logic.js").read_text()
app = "\n".join((src / f).read_text() for f in ["store.js", "ui.js", "views1.js", "views2.js", "actions.js", "main.js"])
for name, body in [("logic", logic), ("app", app)]:
    assert "</script" not in body.lower(), f"{name} contains a closing script tag"

PAGES_HEAD = """<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<meta name="theme-color" content="#e7cfa2">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Climb Tracker">
<meta name="description" content="Plan, log and review bouldering and board training. Your data stays on your device.">"""


def page(platform, head):
    return (tpl.replace("<!--@@HEAD@@-->", head).replace("@@PLATFORM@@", platform)
            .replace("/*@@CSS@@*/", css).replace("/*@@LOGIC@@*/", logic).replace("/*@@APP@@*/", app))


def icon(size, maskable=False):
    """Plywood board with four LED holds: green, blue, orange, magenta."""
    s = 4  # supersample for smooth edges
    im = Image.new("RGBA", (size * s, size * s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    S = size * s
    if maskable:
        d.rectangle([0, 0, S, S], fill="#e7cfa2")
    else:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill="#e7cfa2")
    inset = 0.2 if maskable else 0.0  # keep the holds inside the maskable safe zone
    span = S * (1 - 2 * inset)
    hole = (110, 80, 35, 90)
    for gx in range(6):
        for gy in range(6):
            cx, cy = S * inset + span * (gx + 0.5) / 6, S * inset + span * (gy + 0.5) / 6
            r = span * 0.022
            d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=hole)
    for (fx, fy), col in zip([(0.32, 0.32), (0.68, 0.32), (0.32, 0.68), (0.68, 0.68)], ["#12a14b", "#1677e0", "#ee8600", "#d4177a"]):
        cx, cy = S * inset + span * fx, S * inset + span * fy
        r = span * 0.12
        d.ellipse([cx - r * 1.35, cy - r * 1.35, cx + r * 1.35, cy + r * 1.35], fill=col + "40")
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
    return im.resize((size, size), Image.LANCZOS)


# Claude artifact build
dist = root / "dist"; dist.mkdir(exist_ok=True)
(dist / "index.html").write_text(page("artifact", ""))

# GitHub Pages build
docs = root / "docs"; (docs / "icons").mkdir(parents=True, exist_ok=True)
html = page("pages", PAGES_HEAD)
(docs / "index.html").write_text(html)
version = hashlib.sha1(html.encode()).hexdigest()[:10]
(docs / "sw.js").write_text((src / "sw.js").read_text().replace("@@VERSION@@", version))
(docs / "manifest.webmanifest").write_text(json.dumps({
    "name": "Climbing Training Tracker", "short_name": "Climb Tracker", "id": "./", "start_url": "./", "scope": "./",
    "display": "standalone", "background_color": "#f5f3ee", "theme_color": "#e7cfa2",
    "description": "Plan, log and review bouldering and board training. Your data stays on your device.",
    "icons": [{"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png"},
              {"src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png"},
              {"src": "icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]}, indent=2))
icon(192).save(docs / "icons/icon-192.png")
icon(512).save(docs / "icons/icon-512.png")
icon(512, maskable=True).save(docs / "icons/maskable-512.png")
icon(180, maskable=True).convert("RGB").save(docs / "icons/apple-touch-icon.png")
(docs / ".nojekyll").write_text("")

print(f"dist/index.html {len(page('artifact', '')):,} bytes | docs/ version {version}")
