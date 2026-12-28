"""Bundle the standalone viewer into file://-safe data chunks under 2MiB each."""
from pathlib import Path
import base64, json, shutil, hashlib, re
ROOT=Path(__file__).resolve().parent.parent
DEST=ROOT/'publish'
DEST.mkdir(exist_ok=True)
assets=ROOT/'assets'
manifest=json.loads((assets/'manifest.json').read_text())
files=sorted(set(sum(manifest['rows'].values(),[])+list(manifest['flow_report'])))
chunks=[];current={};size=0; limit=2_000_000
for name in files:
    data=(assets/name).read_bytes()
    uri='data:image/png;base64,'+base64.b64encode(data).decode()
    item=len(uri)+len(name)+12
    if size+item>limit and current:
        chunks.append(current);current={};size=0
    current[name]=uri;size+=item
if current:chunks.append(current)
for old in DEST.glob('assets-data-*.js'):old.unlink()
for i,chunk in enumerate(chunks):
    path=DEST/f'assets-data-{i:02}.js'
    path.write_text('window.ASMODAY_IMAGE_DATA=Object.assign(window.ASMODAY_IMAGE_DATA||{},'+json.dumps(chunk,separators=(',',':'))+');\n')
    assert path.stat().st_size <=2_000_100
for name in ['motion.js','assets.js','README.md']:
    shutil.copyfile(ROOT/name,DEST/name)
html=(ROOT/'index.html').read_text()
tags=''.join(f'<script src="assets-data-{i:02}.js"></script>' for i in range(len(chunks)))
html=html.replace('<script src="assets.js"></script>','<script src="assets.js"></script>'+tags)
(DEST/'index.html').write_text(html)
# A machine-readable manifest and original texture hashes, without machine paths.
report={'chunk_count':len(chunks),'png_count':len(files),'source_sha256':manifest['source_sha256'],'sha256':{n:hashlib.sha256((assets/n).read_bytes()).hexdigest() for n in files},'max_chunk_bytes':max((DEST/f'assets-data-{i:02}.js').stat().st_size for i in range(len(chunks)))}
(DEST/'integrity.json').write_text(json.dumps(report,indent=2))
(DEST/'manifest.json').write_text(json.dumps(manifest,indent=2))
verify=(ROOT/'tools/verify_pack.cjs').read_text().replace("path.join(__dirname,'..','publish')","__dirname")
(DEST/'verify_pack.cjs').write_text(verify)
# README describes the actual double-click distribution, not development raw assets directory.
p=DEST/'README.md';s=p.read_text().replace('conserva la carpeta `assets/`','conserva todos los archivos `assets-data-XX.js` junto al HTML').replace('assets.js y assets/manifest.json','assets.js y manifest.json')
s=s.replace('- `assets/*.png`: poses transparentes registradas y mapas de movimiento RGB.','- `assets-data-XX.js`: poses PNG y campos de movimiento originales, empaquetados como datos para abrir sin servidor; cada fragmento es menor de 2 MB.\n- `integrity.json`: huellas SHA-256 de las texturas PNG empaquetadas.')
s=s.replace('assets/manifest.json','manifest.json')
s=s.replace('Los scripts de reconstrucción son opcionales; para usar el visor no se necesita instalar nada.','Los scripts de reconstrucción son opcionales y se incluyen en el kit de desarrollo por separado; para usar esta carpeta no hace falta instalarlos ni ejecutar un servidor.')
p.write_text(s)
print(json.dumps({k:v for k,v in report.items() if k!='sha256'}))
