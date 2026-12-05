"""Build the downloadable Basel Flix desktop HTML from pinned Hls.js.
Usage: python tools/package-desktop.py /path/hls.light.min.js /path/LICENSE
"""
from base64 import b64encode
from html import escape
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
library, license_file = (Path(x).resolve() for x in sys.argv[1:3])
output = root / "app" / "download" / "Basel-Flix.html"

with TemporaryDirectory(prefix="basel-flix-desktop-") as folder:
    built = Path(folder)
    subprocess.run([sys.executable, str(root / "tools" / "bundle.py"), folder, "--desktop", str(library)], check=True)
    markup = (built / "index.html").read_text()
    icon = b64encode((built / "basel-flix-icon.png").read_bytes()).decode("ascii")
    old = 'href="basel-flix-icon.png"'
    assert markup.count(old) == 1
    markup = markup.replace(old, f'href="data:image/png;base64,{icon}"', 1)
    licenses = "\n\n".join(
        f"\n=== {title} ===\n" + source.read_text()
        for title, source in [
            ("Hls.js", license_file),
            ("Almarai", built / "Almarai-OFL.txt"),
            ("Cairo", built / "Cairo-OFL.txt"),
        ]
    )
    markup = markup.replace("</head>", '<template id="desktop-licenses"><pre>' + escape(licenses) + '</pre></template></head>', 1)
    output.write_text(markup)
