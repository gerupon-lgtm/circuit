from pathlib import Path
root = Path(__file__).parent
html = (root / 'index.template.html').read_text(encoding='utf-8')
for key, name in [('CORE','core.js'), ('UI','ui.js')]:
    html = html.replace('/*__'+key+'__*/', (root/name).read_text(encoding='utf-8'))
(root/'index.html').write_text(html, encoding='utf-8')
