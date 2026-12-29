# Demos de Estilo de vida

Web: https://dumascougar.github.io/demo/ · Portada y demos de Rancho, Instrucción y Avanzada web.

- `fuente/<app>/`: el código de cada app, idéntico al oficial más los cambios en prueba. **Los cambios se hacen aquí**, nunca en los repos oficiales.
- `construir.py`: genera `sitio/` (prefijo `demo:` en todo lo guardado, enlaces a las otras demos, etiqueta amarilla). No tocar `sitio/`.
- `demo.json`: por cada cambio, sumar 1 a `demo` de la app y a `construccion`, y añadir una frase a `cambios`.

## Reglas
- La base de datos (Supabase) es la misma que la oficial: en demo solo añadir tablas, columnas o funciones nuevas; nunca borrar, renombrar ni cambiar las que usa la oficial.
- Probar siempre con un usuario de prueba.
- IA de Rancho: demo y, desde que se publique la demo.4, también la oficial usan la función `rancho-ai-demo` de Supabase (código en `fuente/rancho/supabase/functions/rancho-ai/index.ts`). Una vez publicada, **no modificarla para probar**: desplegar los cambios con otro nombre y cambiar la dirección en `fuente/rancho/app.js`. La función `rancho-ai` antigua se conserva mientras haya gente con versiones viejas.
- `demo.json`: `resumen` es el aviso que verán los usuarios al publicar; mantenerlo al día. `necesita` = app que hay que publicar antes.

## Pasar a oficial
Lo hace Raúl con el botón «Actualizar» de la portada: abre la tarea «Publicar la demo» del repositorio oficial (`.github/workflows/publicar-demo.yml`, generada por `flujo-oficial.py`), que ejecuta `publicar.py`: copia, sube versión, deja la marca `demo` en `version.json` y publica. Tiene modo ensayo. Primero Rancho, porque las otras usan su carpeta `familia/`.
Si él dice «publica», lanzar esa misma tarea: `gh workflow run publicar-demo.yml -R DumasCougar/<repo>`.

**Antes de cada cambio nuevo**: mirar si la oficial ya lleva la marca de la demo actual (`version.json` → `demo`). Si la lleva, en `demo.json`: `partida` = versión oficial, `demo` = 0, `cambios` = []; poner en `fuente/<app>/` las versiones de la oficial (`app.js`, `sw.js`, `version.json`, `?v=`) y actualizar el dossier PDF de la familia en OneDrive.
