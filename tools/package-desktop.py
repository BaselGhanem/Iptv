"""Build the downloadable Basel Flix portable desktop ZIP from pinned Hls.js.
Usage: python tools/package-desktop.py /path/hls.light.min.js /path/LICENSE
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED
import json
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
library, license_file = (Path(x).resolve() for x in sys.argv[1:3])
version = json.loads((root / "app" / "appinfo.json").read_text())["version"]
output = root / "app" / "download" / "Basel-Flix-Desktop.zip"
with TemporaryDirectory(prefix="basel-flix-desktop-") as folder:
    built = Path(folder)
    subprocess.run([sys.executable, str(root / "tools" / "bundle.py"), folder, "--desktop", str(library)], check=True)
    files = {
        "Basel-Flix.html": (built / "index.html").read_bytes(),
        "Start Basel Flix.cmd": b'@echo off\r\nsetlocal\r\nstart "" "%~dp0Basel-Flix.html"\r\n',
        "basel-flix-icon.png": (built / "basel-flix-icon.png").read_bytes(),
        "Almarai-OFL.txt": (built / "Almarai-OFL.txt").read_bytes(),
        "Cairo-OFL.txt": (built / "Cairo-OFL.txt").read_bytes(),
        "hls.js-LICENSE.txt": license_file.read_bytes(),
        "Readme.txt": f"""Basel Flix {version} | Portable desktop edition
Extract the whole ZIP, then double-click "Start Basel Flix.cmd" on Windows.
It opens the bundled player in your default browser. No software installation.
You can also open Basel-Flix.html in Chrome or Edge. Use Settings > Subscription.
Use HTTPS when your provider supports it. For HTTP-only providers, the local
player has an explicit unencrypted-HTTP option. No browser security changes.
The player connects to the provider directly. Browser playback requires
compatible streams and provider browser access (CORS) for playlists and data.
Fullscreen is available in the player; press Esc to leave it.
Picture-in-picture appears in supporting browsers when video is playing.
The bundle includes Hls.js (Apache 2.0); see the included license.
""".encode(),
    }
    with ZipFile(output, "w", ZIP_DEFLATED, compresslevel=7) as archive:
        for name, data in files.items():
            archive.writestr(name, data)
