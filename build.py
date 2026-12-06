import base64
import json
import wave
import re
from pathlib import Path
root = Path(__file__).parent
html = (root / 'index.template.html').read_text(encoding='utf-8')
# Stamp the offline copy and its resources from the metadata in the source page.
release = re.search(r'name="cache-version" content="([^"]+)"', html)[1]
version = re.search(r'name="app-version" content="([^"]+)"', html)[1]
if f"const VERSION='{version}'" not in (root/'core.js').read_text(encoding='utf-8'):
    raise ValueError('DSP version and app-version must match')
worker = root/'sw.js'
script = worker.read_text(encoding='utf-8')
for name, value in [('release', release), ('version', version)]:
    script = re.sub(rf"const {name} = '[^']+';", f"const {name} = '{value}';", script, count=1)
worker.write_bytes(script.encode('utf-8'))
manifest = root/'manifest.webmanifest'
data = json.loads(manifest.read_text(encoding='utf-8'))
for icon in data['icons']:
    icon['src'] = icon['src'].split('?')[0] + '?v=' + release
manifest.write_bytes((json.dumps(data, ensure_ascii=False, indent=2) + '\n').encode('utf-8'))
html = re.sub(r'(href="\./(?:manifest\.webmanifest|icon-192\.png))\?v=[^"]+', r'\g<1>?v=' + release, html)
for key, name in [('CORE','core.js'), ('SOUNDS','sounds.js'), ('DRAWING','schematic.js'), ('WIRED_DRAWING','wired-schematic.js'), ('HARDWARE_DRAWING','hardware-schematic.js'), ('EXPORT','drawing-export.js'), ('BUILD_HELP','build-help.js'), ('UI','ui.js'), ('PWA','pwa.js')]:
    html = html.replace('/*__'+key+'__*/', (root/name).read_text(encoding='utf-8'))
# Bundle the trimmed recordings so the same page works offline and from file://.
recordings = json.loads((root/'samples'/'catalog.json').read_text(encoding='utf-8'))
for clip in recordings:
    path = root/'samples'/(clip['id'] + '.wav')
    with wave.open(str(path), 'rb') as wav:
        clip['seconds'] = round(wav.getnframes() / wav.getframerate(), 2)
    clip['audio'] = base64.b64encode(path.read_bytes()).decode('ascii')
payload = json.dumps(recordings, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
html = html.replace('__RECORDED_SAMPLES__', payload)
(root/'index.html').write_bytes(html.encode('utf-8'))
