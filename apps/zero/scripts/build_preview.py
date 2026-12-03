"""Build the same studio as an offline, single-file recorded-data demo."""
import base64
import json
import mimetypes
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
public = ROOT / 'public'
html = (public / 'index.html').read_text()
css = (public / 'style.css').read_text()
model = (public / 'model.js').read_text().replace('export function', 'function')
app = re.sub(r'^import .*?;\s*', '', (public / 'app.js').read_text(), count=1)
catalog = json.loads((public / 'catalog.json').read_text())
markets = {t['mint']: json.loads((ROOT / 'snapshots' / (t['mint'] + '.json')).read_text()) for t in catalog}
recording = json.dumps({'catalog': catalog, 'markets': markets}, separators=(',', ':')).replace('<', '\\u003c')
html = re.sub(r'<link\s+rel="stylesheet"\s+href="/style.css"\s*/?>', lambda _: '<style>' + css + '</style>', html)
html = re.sub(r'<script\s+type="module"\s+src="/app.js"\s*></script>', '', html)
scripts = '<script type="application/json" id="recorded-markets">' + recording + '</script>\n'
scripts += '<script type="module">\n' + model + '\n' + app + '\n</script>\n'
html = html.replace('</body>', scripts + '</body>').replace('class="brand" href="/"', 'class="brand" href="#studio"')
def embed(match):
    asset = public / match.group(0).lstrip('/')
    mime = mimetypes.guess_type(asset.name)[0]
    return 'data:' + mime + ';base64,' + base64.b64encode(asset.read_bytes()).decode()
html = re.sub(r'/assets/[a-zA-Z0-9.-]+\.(?:svg|webp|woff2)', embed, html)
dest = ROOT / 'demo' / 'payfold.html'
dest.parent.mkdir(exist_ok=True)
dest.write_text(html)
print(f'Built {dest.relative_to(ROOT)} ({dest.stat().st_size:,} bytes)')
