"""Iconos con la esquina amarilla de demo, a partir de los oficiales."""
from PIL import Image, ImageDraw
from pathlib import Path
R = Path(__file__).parent
def marca(im):
    im = im.convert('RGBA'); s = im.width; k = 4
    o = Image.new('RGBA', (s*k, s*k)); d = ImageDraw.Draw(o)
    d.polygon([(s*k*.56, s*k), (s*k, s*k*.56), (s*k, s*k)], fill='#FFC93C')
    return Image.alpha_composite(im, o.resize((s, s), Image.LANCZOS))
for a in ('rancho', 'instruccion', 'avanzada'):
    (R/'iconos'/a).mkdir(parents=True, exist_ok=True)
    for n in ('icon-192', 'icon-512', 'maskable-512', 'apple-touch-icon', 'favicon-32'):
        f = R.parent/'fuente'/a/'icons'/f'{n}.png'
        if f.exists():
            im = Image.open(f)
            marca(im).save(R/'iconos'/a/f'{n}.png')
# portada: tres carriles que avanzan hasta la meta amarilla
for s in (192, 512, 180):
    k = 4; o = Image.new('RGB', (s*k, s*k), '#071230'); d = ImageDraw.Draw(o); u = s*k/100
    for y, x in ((32, 44), (50, 62), (68, 52)):
        d.rounded_rectangle([20*u, (y-3)*u, 80*u, (y+3)*u], 3*u, fill='#2B3A60')
        d.rounded_rectangle([20*u, (y-3)*u, x*u, (y+3)*u], 3*u, fill='#C8975A')
        d.ellipse([(x-6.5)*u, (y-6.5)*u, (x+6.5)*u, (y+6.5)*u], fill='#FFC93C')
    o.resize((s, s), Image.LANCZOS).save(R/'iconos'/f'portada-{s}.png')
