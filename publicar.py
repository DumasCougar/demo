#!/usr/bin/env python3
"""Pasa una demo a su app oficial. Lo ejecuta «Publicar la demo» (.github/workflows/publicar-demo.yml) en cada repositorio oficial.
Uso: publicar.py <app> <carpeta del repositorio oficial> [--ensayo]    --ensayo: no comprueba en internet los archivos comunes"""
import json, re, shutil, sys, urllib.request
from pathlib import Path

R = Path(__file__).parent
CONSERVA = {'.git', '.github', 'README.md'}
SW = {'rancho': r"(const V = 'rancho-)[\d.]+'", 'instruccion': r"(const V = 'instruccion-)[\d.]+'", 'avanzada': r"(const VERSION = 'senda-app-v)\d+'"}

def fin(msg): sys.exit('✗ ' + msg)

def main(app, repo, ensayo):
    cfg = next((a for a in json.loads((R / 'demo.json').read_text('utf-8'))['apps'] if a['id'] == app), None) or fin(f'No existe la app {app}')
    src, repo = R / 'fuente' / app, Path(repo); campo = 'web' if app == 'avanzada' else 'version'
    vj = json.loads((repo / 'version.json').read_text('utf-8')); oficial = vj[campo]; marca = f"{cfg['partida']}-demo.{cfg['demo']}"
    if vj.get('demo') == marca: fin(f'La {marca} ya está publicada (es la {oficial}). No hay nada nuevo.')
    if not cfg['demo'] or not cfg['cambios']: fin('Esta demo no tiene cambios que publicar.')
    if oficial != cfg['partida']: fin(f"La oficial va por la {oficial} y la demo parte de la {cfg['partida']}. Hay que poner la demo al día antes, o se perderían cambios.")
    if app != 'rancho' and not ensayo:   # Avanzada e Instrucción cargan archivos comunes que viven en Rancho
        for f in sorted((R / 'fuente/rancho/familia').glob('*.js')):
            try: pub = urllib.request.urlopen(f'https://dumascougar.github.io/rancho/familia/{f.name}', timeout=20).read()
            except Exception: pub = b''
            if pub != f.read_bytes(): fin(f'Publica antes Rancho: esta app usa familia/{f.name}, que en la oficial todavía no está al día.')

    a, b, c = (int(x) for x in oficial.split('.')); nueva = f'{a}.{b}.{c + 1}' if app == 'avanzada' else f'{a}.{b + 1}.0'
    sw_antes = (repo / 'sw.js').read_text('utf-8')
    quedan = CONSERVA | ({'instruccion'} if app == 'rancho' else set())   # rancho/instruccion redirige la dirección antigua
    for x in repo.iterdir():
        if x.name not in quedan: shutil.rmtree(x) if x.is_dir() else x.unlink()
    for x in src.iterdir():
        if x.name not in quedan: shutil.copytree(x, repo / x.name) if x.is_dir() else shutil.copy2(x, repo / x.name)

    def cambia(f, pat, por, n=1):
        p = repo / f; t, k = re.subn(pat, por, p.read_text('utf-8'))
        if k < n: fin(f'No encuentro la versión en {f}')
        p.write_text(t, 'utf-8')
    cambia('app.js', r"(APP_VERSION = ')[\d.]+'", rf"\g<1>{nueva}'")
    n_sw = str(int(re.search(r"senda-app-v(\d+)", sw_antes)[1]) + 1) if app == 'avanzada' else nueva
    cambia('sw.js', SW[app], rf"\g<1>{n_sw}'")
    if app != 'avanzada':
        for f in ('index.html', 'sw.js'): cambia(f, r'\?v=' + re.escape(oficial) + r'(?![\d.])', f'?v={nueva}')
    nota = cfg.get('resumen') or '. '.join(cfg['cambios'])
    vj[campo] = nueva; vj['novedades' if app == 'avanzada' else 'notes'] = nota; vj['demo'] = marca
    (repo / 'version.json').write_text(json.dumps(vj, ensure_ascii=False, indent=2) + '\n', 'utf-8')
    for f in repo.rglob('*'):   # la oficial no puede apuntar a la demo
        if f.suffix in ('.js', '.html', '.json', '.webmanifest') and '.git' not in f.parts and 'vendor' not in f.parts and re.search(r'github\.io/demo/|__DEMO__', f.read_text('utf-8')): fin(f'{f.name} apunta a la demo')
    (R / 'mensaje.txt').write_text(f"{cfg['nombre']} {nueva}: {nota}\n\nDesde la {marca}\n", 'utf-8')
    print(f"✓ {cfg['nombre']} {oficial} → {nueva} (desde la {marca})")

if __name__ == '__main__':
    if len(sys.argv) < 3: sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], '--ensayo' in sys.argv)
