#!/bin/sh
# Antes de cada commit: deja en version.txt la huella de los archivos de la app. Así los teléfonos saben que deben actualizarse.
cd "$(dirname "$0")" && cat index.html styles.css app.js reglas.js datos.js nube.js config.js informes.js manifest.webmanifest assets/* | sha256sum | cut -c1-12 > version.txt
