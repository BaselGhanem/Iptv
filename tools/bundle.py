"""Build an offline webOS shell plus an integrity-checked update payload."""
from pathlib import Path
import base64
import hashlib
import json
import os
import subprocess
import re
import shutil
import sys

root = Path(__file__).resolve().parents[1]
source = root / "app"
out = Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=True)
# Desktop includes a specific local hls.js build and keeps it through UI updates.
desktop_hls = Path(sys.argv[3]).read_text() if len(sys.argv) > 3 and sys.argv[2] == "--desktop" else ""
edition = ' data-edition="desktop"' if desktop_hls else ""

source_html = (source / "index.html").read_text()
markup = re.search(r"<body>(.*)</body>", source_html, re.S).group(1)
styles = (source / "style.css").read_text()
for font in ("cairo", "almarai-regular", "almarai-bold"):
    embedded = base64.b64encode((source / "fonts" / f"{font}.woff2").read_bytes()).decode()
    styles = styles.replace(f"fonts/{font}.woff2", "data:font/woff2;base64," + embedded)
markup = markup.replace('src="icon.png"', 'src="data:image/png;base64,' + base64.b64encode((source / "icon.png").read_bytes()).decode() + '"')
markup = markup.replace('data-sound="intro-sound.wav"', 'data-sound="wav64:' + base64.b64encode((source / "intro-sound.wav").read_bytes()).decode() + '"')
error_art = base64.b64encode((source / "playback-error.jpg").read_bytes()).decode()
markup = markup.replace('data-src="playback-error.jpg"', f'data-src="data:image/jpeg;base64,{error_art}"')
code = "\n".join((source / name).read_text() for name in ("provider.js", "app.js"))
# A new payload must still fit the *installed* LG/desktop bootstrap (500k UTF-16 units).
# Package a minified payload; keep website and repository source readable.
terser = os.environ.get("FLIX_TERSER")
if terser:
    code = subprocess.run(["node", terser, "--ecma", "2020", "--compress", "passes=2", "--mangle"], input=code, text=True, capture_output=True, check=True).stdout
appinfo = json.loads((source / "appinfo.json").read_text())
version = appinfo["version"]
payload = {"schema": 1, "version": version, "markup": markup, "styles": styles, "code": code}
wire = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
boot = "\n" + (desktop_hls + "\n;\n" if desktop_hls else "") + (root / "tools" / "bootstrap.js").read_text().replace("/*__BASE__*/", wire).replace("/*__APP__*/", "\n" + code + "\n") + "\n"
assert "</script" not in boot.lower()
digest = base64.b64encode(hashlib.sha256(boot.encode()).digest()).decode()
html = """<!doctype html><html dir="rtl" lang="ar" """ + edition + """><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Basel Flix | IPTV</title>
<meta name="referrer" content="no-referrer">
<link rel="icon" type="image/png" sizes="80x80" href="basel-flix-icon.png">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-""" + digest + """' blob:; style-src 'unsafe-inline'; font-src data:; img-src file: data:; media-src 'self' file: https: http: blob:; connect-src https: http:; object-src 'none'; base-uri 'none'; form-action 'none'">
<style id="mawja-theme">body{margin:0;background:#102430;color:#ecf8f6;display:grid;place-items:center;min-height:100vh;font:20px system-ui,Arial,sans-serif}</style></head>
<body><p>جارٍ فتح Basel Flix…</p><script>""" + boot + "</script></body></html>"
(out / "index.html").write_text(html)
for name in ("appinfo.json", appinfo["icon"], appinfo["largeIcon"]):
    shutil.copy2(source / name, out / name)
for name in ("Cairo-OFL.txt", "Almarai-OFL.txt"):
    shutil.copy2(source / "fonts" / name, out / name)
release = root / "releases"
release.mkdir(exist_ok=True)
if len(wire.encode("utf-16-le")) // 2 > 500000:
    raise SystemExit("UI update exceeds installed bootstrap limit; set FLIX_TERSER to terser 5.46.0 /bin/terser")
raw = wire.encode()
(release / f"ui-{version}.json").write_bytes(raw)
(release / "latest.json").write_text(json.dumps({"schema": 1, "version": version, "sha256": hashlib.sha256(raw).hexdigest()}, indent=2) + "\n")
