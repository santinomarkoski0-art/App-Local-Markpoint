# Mark Point — App del equipo

PWA mobile-first (HTML/CSS/JS sin frameworks) para el equipo del local Mark Point Trelew.
Publicada en **https://markpoint-equipo.vercel.app**.

## Estructura

```
app/                 La PWA que se publica en Vercel
  index.html         Entrada
  app.js             Toda la app (pantallas, navegación, llamadas al servidor)
  styles.css         Estilos (modo claro y oscuro)
  config.js          URL del Apps Script (web app /exec)
  sw.js              Service worker (subir CACHE en cada versión)
  manifest.webmanifest, icons/, logo*.png
  mock.js            SOLO para probar local: corre apps-script/Code.gs en el navegador (no se publica)
  vercel.json, .vercelignore
apps-script/         Backend: Google Apps Script vinculado al Sheet "Mark Point App"
  Code.gs            Lógica + validación de PINs (los PINs viven en las propiedades del script)
  appsscript.json    Web app: ejecutar como el dueño, acceso anónimo
  .clasp.json        Vínculo con el proyecto de Apps Script (clasp)
GUIA.md              Guía de uso y operación (en castellano)
```

## Secciones

Empleados: Checklist (con "le toca"), Módulos (cliente, DNI, seña/pago), Stock (Chequeo 1 y 2), Garantías,
Organización de la semana, Grabación, Novedades (avisos + guiones publicados, con "Ya lo grabé"), Manual de uso, Cambiar mi PIN.
Santino (admin): panel general + bloques Módulos, Métricas, Stock, Garantías, Grabación, Guiones (cargar documento,
separar por `###`, borrador → publicado), Novedades,
Organización (asignado vs. hecho, tareas fijas), Equipo y PINs.
Cada registro guarda el **Responsable** (elegible) y quién estaba logueado (**Cargó**).

## Probar en la compu

Servir la carpeta raíz del repo (no solo `app/`) y abrir `http://localhost:PUERTO/app/index.html?prueba`.
Con `?prueba` la app usa `mock.js`, que ejecuta el mismo `Code.gs` con Google simulado y datos de ejemplo
(PIN de empleados 4276, Santino 0000 — solo local).

## Publicar

```bash
# Backend (desde apps-script/, logueado con clasp en markpointtrelew@gmail.com)
clasp push --force
clasp update-deployment AKfycbyTD2CgM-gTalpzv794s_E92L2sObwmnFVa9edQaZpGwWAUlyRSPTXNfCl4-fkWt_jl --description "..."

# App: se publica sola. Cada push a main en GitHub dispara un deploy en Vercel
# (vercel.json en la raíz publica solo la carpeta app/; mock.js no se publica).
git push

# Alternativa manual (desde app/)
npx vercel --prod
```

`update-deployment` mantiene la misma URL `/exec`. Las hojas del Sheet se migran solas: si falta una
columna nueva se agrega a la derecha sin tocar datos; las hojas nuevas se crean con sus datos iniciales.
