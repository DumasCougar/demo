#!/usr/bin/env python3
"""Escribe .github/workflows/publicar-demo.yml en un repositorio oficial. Uso: flujo-oficial.py <app> <carpeta>"""
import sys
from pathlib import Path
app, repo = sys.argv[1:3]
T = '''name: Publicar la demo
on:
  workflow_dispatch:
    inputs:
      ensayo:
        description: Solo ensayar (no publica nada)
        type: boolean
        default: false
permissions:
  contents: write
  actions: write
concurrency:
  group: publicar-demo
jobs:
  publicar:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          path: oficial
          ref: main
      - uses: actions/checkout@v4
        with:
          repository: DumasCougar/demo
          ref: main
          path: demo
          persist-credentials: false
      - name: Pasar la demo a la oficial
        run: python3 demo/publicar.py @APP@ oficial
      - name: Revisar el codigo
        run: find oficial -name '*.js' -not -path '*/vendor/*' -not -path '*/.git/*' -print0 | xargs -0 -n1 node --check
      - name: Guardar y publicar
        env:
          ENSAYO: ${{ inputs.ensayo }}
          GH_TOKEN: ${{ github.token }}
        run: |
          cd oficial
          git add -A
          git diff --cached --stat | tail -15
          if [ "$ENSAYO" = "true" ]; then echo "Ensayo correcto: no se ha publicado nada"; exit 0; fi
          git -c user.name="DumasCougar" -c user.email="DumasCougar@users.noreply.github.com" commit -q -F ../demo/mensaje.txt
          git push -q origin HEAD:main
          gh workflow run pages.yml --ref main
'''
p = Path(repo) / '.github/workflows/publicar-demo.yml'; p.parent.mkdir(parents=True, exist_ok=True)
p.write_text(T.replace('@APP@', app), 'utf-8')
