# Figuras de Instrucción

Persona en 3D (malla, esqueleto y pesos de MakeHuman, CC0) con ropa hecha a partir del propio cuerpo, renderizada con Blender/Cycles (`pip install bpy`).

1. Clonar `makehumancommunity/makehuman` en `/home/claude/mh/makehuman` (solo hacen falta `data/3dobjs/base.obj`, `data/rigs` y `data/targets/macrodetails`).
2. Posturas de cada ejercicio: `poses.py`. Vista previa: `python3 escena2.py hoja "Nombre"`.
3. Render: `python3 escena2.py final 0/1` (≈2 s por fotograma) (para dibujar solo algunas: `final 0/2 "Nombre|Otro"`) y `python3 monta.py`, que escribe `fuente/instruccion/fig/` y la tabla de `anim.js`.
4. Si cambia una figura ya publicada, subir el número de `FIG` en `sw.js`.
