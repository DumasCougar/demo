#!/usr/bin/env python3
"""Empieza ronda nueva en una demo ya publicada: guarda sus cambios en «historial» con el número de versión y pone la demo al día.
Uso: ronda.py <app> <carpeta del repositorio oficial, recién bajado>"""
import json, re, shutil, sys
from pathlib import Path

R = Path(__file__).parent
app, repo = sys.argv[1], Path(sys.argv[2]); J = R / 'demo.json'
cfg = json.loads(J.read_text('utf-8')); a = next(x for x in cfg['apps'] if x['id'] == app); src = R / 'fuente' / app
vj = json.loads((repo / 'version.json').read_text('utf-8')); nueva = vj['web' if app == 'avanzada' else 'version']
if not a['cambios'] or vj.get('demo') != f"{a['partida']}-demo.{a['demo']}": sys.exit(f"✗ {a['nombre']}: la demo actual no está publicada; no hay nada que pasar al historial.")

# de una a otra solo pueden cambiar los números de versión: si hay algo más, se avisa y no se toca nada
norm = lambda b: re.sub(rb"\d+\.\d+\.\d+|senda-app-v\d+", b'V', b)
dif = [f for f in src.rglob('*') if f.is_file() and f.name != 'README.md' and (repo / f.relative_to(src)).read_bytes() != f.read_bytes()]
raros = [f.name for f in dif if f.name != 'version.json' and norm(f.read_bytes()) != norm((repo / f.relative_to(src)).read_bytes())]
if raros: sys.exit(f"✗ {a['nombre']}: la demo y la oficial no coinciden en {', '.join(raros)}. Revisar a mano.")
for f in dif:
    if f.name != 'version.json': shutil.copy2(repo / f.relative_to(src), f)
vj.pop('demo'); (src / 'version.json').write_text(json.dumps(vj, ensure_ascii=False, indent=2) + '\n', 'utf-8')

a['historial'] = [{'version': nueva, 'cambios': a['cambios']}] + a.get('historial', [])
a.update(partida=nueva, demo=0, cambios=[], resumen=''); cfg['construccion'] += 1
J.write_text('{\n  "construccion": %d,\n  "apps": [\n%s\n  ]\n}\n' % (cfg['construccion'], ',\n'.join('    ' + json.dumps(x, ensure_ascii=False) for x in cfg['apps'])), 'utf-8')
print(f"✓ {a['nombre']}: {nueva} al historial y demo a cero")
