# App del equipo — Mark Point Trelew

Guía para dejar la app andando. Se hace una sola vez.
Los chicos **nunca abren el Sheet**: todo se carga desde la app. El Sheet es solo la base de datos de fondo.

## Qué hay en esta carpeta

```
apps-script/Code.gs      → el "servidor": se pega en el Google Sheet (acá se validan los PINs)
app/                     → la app que se publica en Vercel
  config.js              → acá va la URL del Apps Script
  mock.js                → solo para probar en la compu; NO se publica (.vercelignore)
```

## Cómo quedó instalado (noviembre 2026)

- **Cuenta de Google:** markpointtrelew@gmail.com (dueña del Sheet, del script y de la carpeta de fotos).
- **Sheet:** https://docs.google.com/spreadsheets/d/1J7u2S3mvU1dtaHeCZBXq53OHv6sm_OdQLKEpl7gFYog/edit — menú **Mark Point** → *Preparar la app* / *Configurar PIN de Santino*.
- **App:** https://markpoint-equipo.vercel.app (proyecto `markpoint1/markpoint-equipo` en Vercel).
- El script se sube con **clasp** desde la carpeta `apps-script` (ya tiene `.clasp.json`):
  - `clasp push` sube los cambios de `Code.gs`.
  - `clasp update-deployment AKfycbyTD2CgM-gTalpzv794s_E92L2sObwmnFVa9edQaZpGwWAUlyRSPTXNfCl4-fkWt_jl` los publica **sin cambiar la URL** de la app.
- La app se republica con `npx vercel --prod` desde la carpeta `app`.

Los pasos de abajo son la instalación manual, por si algún día hay que rehacerla sin clasp.

---

## Paso 1 — Crear el Google Sheet

Entrá a <https://sheets.new> y ponele de nombre **Mark Point — App**.

## Paso 2 — Pegar el script

1. En el Sheet: **Extensiones → Apps Script**.
2. Borrá todo lo que hay en `Código.gs` y pegá **todo** `apps-script/Code.gs`. Guardá (💾).
3. En el desplegable de funciones elegí **`setup`** y tocá **▶ Ejecutar**.
4. Permisos: **Revisar permisos** → tu cuenta → *"Google no verificó esta app"* → **Configuración avanzada → Ir a … (no seguro)** → **Permitir**.
   (Pide el Sheet y Drive, para las fotos de los módulos.)

Se crean las hojas **Usuarios, Checklist, Modulos, Stock, Productos**, ya con el equipo
(Santino, Thiago, Jeremias, Lautaro, Agustin, Uriel), los productos del Grupo A y las bolsas.

## Paso 3 — PINs

- Empleados: entran con **4276** hasta que elijan el suyo desde la app.
- Santino: desde el Sheet, **Mark Point → Configurar PIN de Santino** (o, si ya entrás, desde la app en **Cambiar mi PIN**).

Más detalle en la sección **PINs** de abajo.

## Paso 4 — Desplegar el script

1. **Implementar → Nueva implementación** → ⚙️ **Aplicación web**.
2. **Ejecutar como: Yo** · **Quién tiene acceso: Cualquier usuario** → **Implementar**.
3. Copiá la **URL** (termina en `/exec`). Si la abrís en el navegador tiene que decir
   `{"ok":true,"msg":"API de Mark Point funcionando"}`.

**Si cambiás el código del script:** **Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva versión → Implementar**. Así la URL no cambia.

## Paso 5 — Conectar la app

En `app/config.js`:

```js
window.MP_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfy.../exec'
};
```

Sin esa URL, la app publicada muestra "La app todavía no está configurada" (en producción no hay modo de prueba).

## Paso 6 — Publicar en Vercel

Desde una terminal, parado en la carpeta `app`:

```powershell
npx vercel login
```
```powershell
npx vercel --prod
```

La primera vez pregunta si querés crear el proyecto: respondés que sí y aceptás lo que propone.
Al final te da el link, tipo `https://markpoint-equipo.vercel.app`.
**Para actualizar la app** después de un cambio, se vuelve a correr `npx vercel --prod`.

## Paso 7 — Instalarla en los celulares

Mandá el link al grupo.

- **Android (Chrome):** abrir el link → botón **⬇️ Instalar la app en el celu** (o menú **⋮ → Instalar app / Agregar a pantalla principal**).
- **iPhone (Safari):** abrir el link → **Compartir ⬆️ → Agregar a inicio → Agregar**.

Queda el ícono **MP** y abre a pantalla completa. Cada uno entra una vez con su nombre y PIN.

---

## PINs

- **Cada uno maneja su PIN:** en la pantalla de inicio, **🔒 Cambiar mi PIN** → PIN actual, PIN nuevo (4 números, distinto del general) y repetirlo.
- **Empleados nuevos o que se olvidaron el PIN:** entran con el PIN general **4276**. Santino se lo vuelve al general desde **Inicio → Equipo y PINs → "Volver a 4276"**, y después la persona elige uno nuevo.
- **Santino:** también lo cambia desde **Cambiar mi PIN**. Si alguna vez no puede entrar, desde el Sheet: **Mark Point → Configurar PIN de Santino**.
- Los PINs se guardan cifrados en el Apps Script, no en el Sheet ni en la app. Con 5 errores seguidos, ese usuario queda bloqueado 15 minutos.

## Cómo se usa (empleados)

El **inicio** muestra cada sección con su estado (cuántas tareas faltan, módulos cargados hoy, tareas de grabación tuyas, novedades nuevas). Arriba de cada sección de carga está el aviso: **si la app no anda o no hay señal, se anota en el cuaderno físico y se carga después.**

- **Checklist:** se elige el turno y se toca cada tarea hecha. Lo del compañero se ve en verde con su nombre.
- **Módulos:** modelo, falla, ¿duda? sí/no y foto opcional. Tocando uno de la lista: *Duda resuelta* o *Borrar* (lo propio, el mismo día). **Compartir** arma el borrador para el grupo.
- **Stock:** **OK**, **+10** o **Escaso** por producto. Vale lo último que se marca.
- **Garantías:** **＋ Cargar garantía** con producto, qué tiene, cliente, teléfono, notas y foto opcional. Tocando una garantía se ve el historial, se puede llamar al cliente y se cambia el estado: *Recibido → En revisión → Enviado al proveedor → Listo para retirar → Entregado* (o *Rechazado*). Cada cambio queda con nombre, fecha y hora.
- **Grabación:** los pedidos de contenido de Santino, con fotos y links de referencia y la fecha límite. Cada uno toca **"Me la quedo"** en las tareas que va a hacer (así se las reparten) y la tilda cuando la terminó. Antes de tildar: mirar el video con volumen y mandarlo por WhatsApp en HD.
- **Novedades:** arriba, los **guiones para grabar** que publicó Santino; abajo, los avisos con links. Lo nuevo aparece con un número rojo en el inicio. Tocando un guion se ve completo (cada frase con qué mostrar y la duda que deja) y el botón **"Ya lo grabé"**.

## Perfil de Santino

**Inicio = panel general**, con tarjetas que llevan a cada bloque: checklist de hoy (mañana · tarde), módulos de hoy y dudas, productos escasos y última revisión, garantías abiertas y listas para retirar, tareas de grabación pendientes y vencidas.

- **📱 Módulos:** todo lo que cargan los chicos (Hoy / Semana / Mes), con nombre, modelo, falla, foto y si tiene **DUDA**. Botón *Solo con duda*. Tocando uno: resolver la duda, ver la foto o borrar.
- **📊 Métricas:** un desplegable por empleado con su cumplimiento por área en el período: checklist (%), módulos (cargados y con duda), stock (revisiones y productos), garantías (cargadas y actualizadas), grabación (hechas a tiempo / tarde, pendientes y vencidas) y sus últimas tareas. Color según checklist: 🟢 90% o más · 🟡 70–89% · 🔴 menos de 70%. Abajo, los turnos incompletos.
- **📦 Stock:** las revisiones de la semana (o del mes), una por día, con qué marcó cada uno, más lo que está escaso ahora y el botón **Avisar** para mandárselo a Damián.
- **🛡️ Garantías:** las mismas que ven los chicos; también podés cambiar estados.
- **🎬 Grabación:** **＋ Nuevo pedido** con título, qué hay que hacer, para cuándo, links, hasta 6 fotos de referencia y la lista de tareas. Ves quién tomó cada tarea, cuándo la terminó y si fue a tiempo. Podés cerrar o borrar pedidos.
- **🎞️ Guiones:** **📄 Cargar documento** (.md, .txt, .docx o pegar el texto). La app separa un guion por cada título `###` hasta el próximo título; lo que está antes del primer `###` o bajo un `##` se ignora. Antes de guardar ves la lista para corregir títulos, editar el texto o quitar alguno. Se guardan como **borrador** (los chicos no los ven). Tildás uno o varios y **Publicar para el equipo**; también **Despublicar**. En cada guion: fechas opcionales *Grabar antes del* y *Para subir el día*, quién lo vio y quién lo marcó como grabado. Cargar otro documento no borra los anteriores. Hay un ejemplo en `ejemplos/`.
- **📣 Novedades:** publicar (título, texto y links, uno por renglón: `Nombre | https://...`) y borrar.
- **👥 Equipo y PINs:** quién tiene PIN propio y el botón para volverlo al general.

> Las fotos (módulos, garantías, referencias de grabación) se guardan en el Drive de markpointtrelew@gmail.com, compartidas como "cualquiera con el link", para que se vean en la app. Nadie las encuentra sin el link.

## Lo que sigue en el Sheet (solo Santino)

- **Usuarios:** si entra o se va alguien, se agrega o se borra el renglón (columna Rol vacía para empleados). Entra con 4276 y después elige su PIN.
- **Productos:** agregar, sacar o reordenar productos del control de stock.
- **Guiones** y **GuionesVistos** se crean solas la primera vez que se usan (guiones y quién abrió cada uno).
- No cambies los encabezados ni el orden de las columnas.

## Si algo falla

| Pasa esto | Hacé esto |
|---|---|
| "Sin conexión. Probá de nuevo." | Revisar señal/wifi. Mientras tanto, cuaderno. |
| "La app no está configurada todavía" | Falta la URL en `config.js` (Paso 5) y volver a publicar. |
| "Falta configurar el PIN de este usuario" | Falta `PIN_ADMIN` en las propiedades del script (Paso 3). |
| "El servidor no respondió bien." | El acceso del script no quedó en "Cualquier usuario" (Paso 4). |
| Cambié el script y no se nota | Faltó **Gestionar implementaciones → Nueva versión**. |
| Cambié la app y el celu sigue igual | Cerrar la app del todo y abrirla de nuevo con señal. |
