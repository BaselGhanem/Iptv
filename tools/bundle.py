"""Build a single HTML entry point; older webOS releases mishandle local file CSS."""
from pathlib import Path
import base64
import hashlib
import shutil
import sys

source = Path(__file__).resolve().parents[1] / "app"
out = Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=True)
html = (source / "index.html").read_text()
old = '<link rel="stylesheet" href="style.css">\n<script defer src="provider.js"></script><script defer src="app.js"></script>'
assert old in html
html = html.replace(old, "<style>\n" + (source / "style.css").read_text() + "\n</style>")
hashes = []
chunks = []
for name in ("provider.js", "app.js"):
    code = "\n" + (source / name).read_text() + "\n"
    assert "</script" not in code.lower()
    hashes.append("'sha256-" + base64.b64encode(hashlib.sha256(code.encode()).digest()).decode() + "'")
    chunks.append("<script>" + code + "</script>")
html = html.replace("script-src 'self'; style-src 'self';", "script-src " + " ".join(hashes) + "; style-src 'unsafe-inline';")
html = html.replace("img-src 'self' data:;", "img-src file: data:;")
html = html.replace('src="icon.png"', 'src="data:image/png;base64,' + base64.b64encode((source / "icon.png").read_bytes()).decode() + '"')
html = html.replace("</body>", "\n".join(chunks) + "\n</body>")
(out / "index.html").write_text(html)
for name in ("appinfo.json", "icon.png", "largeIcon.png", "preview.mp4"):
    shutil.copy2(source / name, out / name)
