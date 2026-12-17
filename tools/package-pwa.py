"""Package the static game for an HTTPS host, preserving relative URLs."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import re

root = Path(__file__).resolve().parents[1]
html = (root / 'play.html').read_text(encoding='utf-8')
files = ['play.html', 'sw.js', 'manifest.webmanifest', 'js/lib/three.LICENSE',
         'assets/asm-credits.txt', '.nojekyll']
files.extend(re.findall(r'<script src="([^"]+)"', html))
files.extend(f'assets/icon-{size}.png' for size in (180, 192, 512))
files.extend(path.relative_to(root).as_posix() for path in sorted((root / 'js/lib/pyodide').iterdir()))
with ZipFile(root / 'Barnocraft-iOS.zip', 'w', compression=ZIP_DEFLATED) as archive:
    # The standalone archive launches the game directly and never links to itself.
    archive.writestr('index.html', '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=play.html"><a href="play.html">Играть</a>')
    for name in files:
        archive.write(root / name, name)

# Deployable repository contents, including the ZIP that visitors download.
site = ['index.html', 'site.css', 'assets/valley.webp', 'assets/title.svg',
        'render.yaml', 'package.json', 'server.js', 'Barnocraft-iOS.zip']
with ZipFile(root / 'Barnocraft-Render.zip', 'w', compression=ZIP_DEFLATED) as archive:
    for name in site + files:
        archive.write(root / name, name)
