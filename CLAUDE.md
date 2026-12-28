# Demos de Estilo de vida

Web: https://dumascougar.github.io/demo/ · Portada y demos de Rancho, Instrucción y Avanzada web.

- `fuente/<app>/`: el código de cada app, idéntico al oficial más los cambios en prueba. **Los cambios se hacen aquí**, nunca en los repos oficiales.
- `construir.py`: genera `sitio/` (prefijo `demo:` en todo lo guardado, enlaces a las otras demos, etiqueta amarilla). No tocar `sitio/`.
- `demo.json`: por cada cambio, sumar 1 a `demo` de la app y a `construccion`, y añadir una frase a `cambios`.

## Reglas
- La base de datos (Supabase) es la misma que la oficial: en demo solo añadir tablas, columnas o funciones nuevas; nunca borrar, renombrar ni cambiar las que usa la oficial.
- Probar siempre con un usuario de prueba.
- La IA de Rancho en demo es la función `rancho-ai-demo` de Supabase (mismo código: `fuente/rancho/supabase/functions/rancho-ai/index.ts`). Al publicar hay que pasar ese código también a `rancho-ai`.

## Pasar a oficial (solo cuando Raúl diga «publica»)
1. Comprobar que el repo oficial sigue en la versión `partida`; si ha avanzado, traer antes esos cambios.
2. Copiar `fuente/<app>/` al repo oficial (avanzada → `senda-web`), respetando su `.github/` y, en rancho, la carpeta `instruccion/` (redirección).
3. Subir versión en `app.js`, `sw.js`, `version.json` y los `?v=`; un solo aviso con todos los cambios.
4. En `demo.json`: `partida` = versión nueva, `demo` = 0, `cambios` = [] y `construccion` + 1.
5. Actualizar el dossier PDF de la familia en OneDrive.
