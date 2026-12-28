#!/usr/bin/env python3
"""Monta la web de demos en sitio/ a partir de fuente/ (código igual al oficial más los cambios en prueba)."""
import json, re, shutil, sys
from pathlib import Path

R = Path(__file__).parent; F = R / 'fuente'; P = R / 'portada'; S = R / 'sitio'
cfg = json.loads((R / 'demo.json').read_text('utf-8'))
WEB = 'https://dumascougar.github.io/'
URLS = [(WEB + 'rancho/', WEB + 'demo/rancho/'), (WEB + 'instruccion/', WEB + 'demo/instruccion/'), (WEB + 'senda-web/', WEB + 'demo/avanzada/')]
isla = (P / 'isla.js').read_text('utf-8')

def cambia(t, a, b, donde):
    if a not in t: sys.exit(f'No encuentro {a!r} en {donde}')
    return t.replace(a, b)

if S.exists(): shutil.rmtree(S)
S.mkdir()
for app in cfg['apps']:
    i = app['id']; d = S / i; shutil.copytree(F / i, d)
    for x in ('README.md', 'supabase.sql', 'supabase'):
        q = d / x
        if q.is_dir(): shutil.rmtree(q)
        elif q.exists(): q.unlink()
    datos = json.dumps({'app': i, 'version': f"{app['partida']}-demo.{app['demo']}", 'construccion': cfg['construccion']})
    cabeza = f'<script>self.__DEMO__={datos};</script><script>{isla}</script><meta name="robots" content="noindex">'
    for f in d.rglob('*'):
        if 'vendor' in f.parts or f.suffix not in ('.js', '.html', '.json', '.webmanifest'): continue
        t = f.read_text('utf-8')
        for a, b in URLS: t = t.replace(a, b)
        t = t.replace('/functions/v1/rancho-ai', '/functions/v1/rancho-ai-demo')   # la demo usa su propia función de IA
        t = t.replace("'/auth/v1/logout'", "'/auth/v1/logout?scope=local'")   # salir de la demo no cierra la oficial
        if f.suffix == '.html':
            t = re.sub(r'(<meta charset=[^>]+>)', lambda m: m[1] + cabeza, t, count=1, flags=re.I)
            if cabeza not in t: sys.exit(f'Sin <meta charset> en {f}')
            t = re.sub(r'<title>', '<title>DEMO · ', t, count=1)
            t = re.sub(r'(apple-mobile-web-app-title" content=")([^"]+)', r'\1\2 DEMO', t)
        if f.name == 'sw.js':
            t = t.replace("'/rancho/familia/", "'/demo/rancho/familia/")
            t = isla + '\n' + t
        f.write_text(t, 'utf-8')
    m = d / 'manifest.webmanifest'; j = json.loads(m.read_text('utf-8'))
    j.update(id=f'/demo/{i}/', name='DEMO · ' + j['name'], short_name=j['short_name'] + ' DEMO')
    m.write_text(json.dumps(j, ensure_ascii=False, indent=2), 'utf-8')
    for ic in (P / 'iconos' / i).glob('*.png'): shutil.copy(ic, d / 'icons' / ic.name)
    # nada debe seguir apuntando a las oficiales
    for f in d.rglob('*'):
        if f.suffix in ('.js', '.html', '.json') and 'vendor' not in f.parts:
            for a, _ in URLS:
                if a in f.read_text('utf-8'): sys.exit(f'{f} aún apunta a {a}')
for x in ('index.html', 'manifest.webmanifest'): shutil.copy(P / x, S / x)
shutil.copytree(P / 'iconos', S / 'iconos')
shutil.copy(R / 'demo.json', S / 'demo.json')
print('Listo:', ', '.join(f"{a['nombre']} {a['partida']}-demo.{a['demo']}" for a in cfg['apps']))
