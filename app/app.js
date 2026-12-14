/* Mark Point — app del equipo (vanilla JS) */
(() => {
  'use strict';

  const CFG = window.MP_CONFIG || {};
  const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
  // Modo de prueba (mock.js): solo en la compu, sin URL o con ?prueba. En producción no existe.
  const DEMO = LOCAL && (!CFG.API_URL || /[?&]prueba\b/.test(location.search));
  const TZ = 'America/Argentina/Buenos_Aires';
  const AVISO = '<div class="aviso"><span aria-hidden="true">📒</span><p>Si la app no anda o no tenés señal, <b>anotalo en el cuaderno físico</b> y cargalo después.</p></div>';

  // Las tareas del checklist vienen del servidor (hoja TareasFijas)
  const FALLAS = ['Pantalla rota', 'Pantalla negra', 'No anda el táctil', 'Líneas o manchas'];
  const ESTADOS_GAR = ['Recibido', 'En revisión', 'Enviado al proveedor', 'Listo para retirar', 'Entregado', 'Rechazado'];
  const GAR_CERRADA = ['Entregado', 'Rechazado'];
  const COLOR_GAR = { 'Recibido': 'mas', 'En revisión': 'warn', 'Enviado al proveedor': 'warn', 'Listo para retirar': 'ok', 'Entregado': 'gris', 'Rechazado': 'bad' };

  const app = document.getElementById('app');
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin storage */ } };
  const esAdmin = () => S && S.rol === 'admin';

  let S = load('mp_sesion');          // { token, nombre, rol }
  let vista = 0;                       // invalida respuestas viejas al cambiar de pantalla
  let navego = false;
  let turno = turnoActual();
  // Entrada o salida del turno: hasta la mitad del turno, entrada
  let momento = momentoActual();
  function momentoActual() {
    const hr = ahoraAR().hora;
    return hr < '11:00' || (hr >= '15:00' && hr < '18:30') ? 'Entrada' : 'Salida';
  }

  /* ---------------- Responsable (el PIN a veces es compartido: uno carga por otro) ---------------- */

  let resp = null;
  const respActual = () => resp || (S && S.nombre);
  const equipo = () => load('mp_equipo') || [];
  function selResp() {
    const nombres = equipo().slice();
    if (S && !nombres.includes(S.nombre)) nombres.unshift(S.nombre);
    return `<label class="resp"><span>👤 Responsable</span>
      <select data-resp>${nombres.map((n) => `<option ${n === respActual() ? 'selected' : ''}>${h(n)}</option>`).join('')}</select></label>`;
  }
  document.addEventListener('change', (e) => {
    if (!e.target.matches('[data-resp]')) return;
    resp = e.target.value;
    $$('[data-resp]').forEach((s) => { s.value = resp; });
    toast(resp === S.nombre ? 'Cargás a tu nombre' : `Ahora cargás como ${resp}`);
  });
  const conResp = (data) => Object.assign({ responsable: respActual() }, data);
  function opcionesNombres(sel, vacio = '— Sin asignar —') {
    return `<option value="">${vacio}</option>` + equipo().map((n) => `<option ${n === sel ? 'selected' : ''}>${h(n)}</option>`).join('');
  }

  /* ---------------- Utilidades ---------------- */

  function ahoraAR() {
    const p = {};
    new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).forEach((x) => { p[x.type] = x.value; });
    return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
  }
  function turnoActual() { return ahoraAR().hora < '15:00' ? 'Mañana' : 'Tarde'; }
  const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  function fFecha(iso, conDia = true) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-').map(Number);
    const dm = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
    return conDia ? `${DIAS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${dm}` : dm;
  }
  function fCuando(fecha, hora) {
    if (!fecha) return '';
    return (fecha === ahoraAR().fecha ? 'hoy' : fFecha(fecha)) + (hora ? ' ' + hora : '');
  }
  const fStamp = (s) => fCuando(String(s).slice(0, 10), String(s).slice(11, 16));
  const sumarDias = (iso, n) => { const p = iso.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10); };
  const plural = (n, s, p) => `${n} ${n === 1 ? s : (p || s + 's')}`;

  // Fotos de Drive: miniatura por ID (la foto está compartida "con el link")
  function thumb(url, w = 800) {
    const u = String(url || '');
    if (u.startsWith('data:')) return u;
    const m = /\/d\/([\w-]+)/.exec(u) || /[?&]id=([\w-]+)/.exec(u);
    return m ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w${w}` : '';
  }
  const fotosHTML = (urls) => urls.length
    ? `<div class="fotos">${urls.map((u) => `<a href="${h(u)}" target="_blank" rel="noopener"><img src="${h(thumb(u, 600))}" alt="Foto" loading="lazy" onerror="this.parentNode.classList.add('rota')"></a>`).join('')}</div>`
    : '';
  /** Texto con los links convertidos en vínculos tocables (el texto se escapa antes). */
  function textoConLinks(texto) {
    return h(texto).replace(/(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi, (u) => {
      const limpio = u.replace(/[).,;:!?]+$/, '');
      const resto = u.slice(limpio.length);
      const href = /^www\./i.test(limpio) ? 'https://' + limpio : limpio;
      return `<a class="link-txt" href="${href}" target="_blank" rel="noopener">${limpio}</a>${resto}`;
    });
  }
  const linksHTML = (links) => links.length
    ? `<div class="links">${links.map((l) => `<a class="btn small" href="${h(l.u)}" target="_blank" rel="noopener">🔗 ${h(l.t)}</a>`).join('')}</div>`
    : '';

  let tt;
  function toast(msg, tipo = '') {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'show ' + tipo;
    clearTimeout(tt);
    tt = setTimeout(() => { t.className = ''; }, 2800);
  }

  async function api(action, data = {}) {
    const body = { action, token: S && S.token, ...data };
    let j;
    if (DEMO) {
      j = await window.MockAPI(body);
    } else if (!CFG.API_URL) {
      throw new Error('La app no está configurada todavía. Avisale a Santino.');
    } else {
      let res;
      try { res = await fetch(CFG.API_URL, { method: 'POST', body: JSON.stringify(body) }); }
      catch { throw new Error('Sin conexión. Probá de nuevo.'); }
      try { j = await res.json(); } catch { throw new Error('El servidor no respondió bien.'); }
    }
    if (!j.ok) {
      if (j.error === 'AUTH') { salir(); throw new Error('Tu sesión venció. Entrá de nuevo.'); }
      throw new Error(j.error || 'Algo salió mal');
    }
    return j;
  }

  async function compartir(texto) {
    if (navigator.share) {
      try { await navigator.share({ text: texto }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(texto); toast('Copiado. Pegalo en el grupo.', 'ok'); }
    catch { window.prompt('Copiá el texto:', texto); }
  }

  function achicarFoto(file, max = 1280, q = 0.72) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        res(c.toDataURL('image/jpeg', q));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('No pude abrir la foto')); };
      img.src = url;
    });
  }

  /** Bloque de "foto opcional" reutilizable. estado = { foto } */
  function fotoUnica(slotSel, estado, texto = '📷 Foto (opcional)') {
    const slot = $(slotSel);
    if (!slot) return;
    if (estado.foto) {
      slot.innerHTML = `<div class="foto-prev"><img src="${estado.foto}" alt="Foto"><button type="button" class="quitar" aria-label="Quitar foto">✕</button></div>`;
      $('.quitar', slot).onclick = () => { estado.foto = null; fotoUnica(slotSel, estado, texto); };
    } else {
      slot.innerHTML = `<label class="foto-btn">${texto}<input type="file" accept="image/*" hidden></label>`;
      $('input', slot).onchange = async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        try { estado.foto = await achicarFoto(f); fotoUnica(slotSel, estado, texto); }
        catch (err) { toast(err.message, 'err'); }
      };
    }
  }

  /* ---------------- Modales ---------------- */

  function modal(html, onClick) {
    return new Promise((resolve) => {
      const m = $('#modal');
      m.innerHTML = `<div class="sheet" role="dialog">${html}</div>`;
      m.hidden = false;
      const cerrar = (val) => { m.hidden = true; m.innerHTML = ''; m.onclick = null; resolve(val); };
      m.onclick = (e) => {
        if (e.target === m) return cerrar(null);
        onClick(e, cerrar);
      };
    });
  }

  function opciones(titulo, sub, ops, extra = '') {
    return modal(`
      <h3>${h(titulo)}</h3>${sub ? `<p>${h(sub)}</p>` : ''}${extra}
      <div class="ops">${ops.map((o) => `<button class="btn ${o.cls || ''}" data-o="${h(o.v)}">${o.t}</button>`).join('')}</div>
      <button class="link" data-o="">Cancelar</button>`,
    (e, cerrar) => {
      const o = e.target.closest('[data-o]');
      if (o) cerrar(o.dataset.o || null);
    });
  }

  /* ---------------- Navegación ---------------- */

  const RUTAS = {
    inicio: () => (esAdmin() ? vInicioAdmin() : vInicio()),
    checklist: vChecklist, modulos: vModulos, stock: vStock,
    garantias: vGarantias, grabacion: vGrabacion, novedades: vNovedades, pin: vPin,
    organizacion: vOrg, manual: vManual, guion: vGuion,
    'grab-nuevo': vGrabNuevo, 'a-guiones': vAGuiones, 'a-guion-cargar': vAGuionCargar,
    'a-modulos': vAModulos, 'a-metricas': vAMetricas, 'a-stock': vAStock, 'a-equipo': vAEquipo, reportes: vReportes, reporte: vReporte,
  };
  const SOLO_ADMIN = ['grab-nuevo', 'a-guiones', 'a-guion-cargar', 'a-modulos', 'a-metricas', 'a-stock', 'a-equipo', 'reportes', 'reporte'];

  function ir(r) {
    if (location.hash === '#' + r) render();
    else { navego = true; location.hash = r; }
  }
  window.addEventListener('hashchange', render);

  function render() {
    vista++;
    $('#modal').hidden = true;
    const r = location.hash.slice(1) || 'inicio';
    if (!S) return vLogin();
    if (SOLO_ADMIN.includes(r) && !esAdmin()) return ir('inicio');
    (RUTAS[r] || RUTAS.inicio)();
    window.scrollTo(0, 0);
  }

  function pantalla(titulo, cuerpo, { atras = true, extra = '' } = {}) {
    app.innerHTML = `
      <header class="top">
        ${atras ? '<button class="back" data-act="volver" aria-label="Volver">‹</button>' : '<img class="top-logo" src="logo-oscuro.png" alt="">'}
        <h1>${titulo}</h1>
        ${DEMO ? '<span class="demo">PRUEBA</span>' : ''}
        ${extra}
      </header>
      <main class="wrap">${cuerpo}</main>`;
  }

  function salir() {
    S = null;
    try { localStorage.removeItem('mp_sesion'); } catch { /* nada */ }
    login = { nombre: null, pin: '' };
    if (location.hash && location.hash !== '#inicio') { location.hash = 'inicio'; } else render();
  }

  const ACC = {};
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'ir') return ir(b.dataset.to);
    if (act === 'volver') return navego ? history.back() : ir('inicio');
    if (act === 'salir') return salir();
    if (ACC[act]) ACC[act](b, e);
  });
  ACC.reintentar = () => render();

  const cargando = '<div class="cargando">Cargando…</div>';
  const errorHTML = (e) => `<p class="err">${h(e.message)}</p><button class="btn" data-act="reintentar">Reintentar</button>`;

  /** Carga datos con protección contra respuestas viejas. */
  async function cargar(action, data, destino, pintar) {
    const v = vista;
    try {
      const j = await api(action, data);
      if (v !== vista) return null;
      pintar(j);
      return j;
    } catch (e) {
      if (v === vista && $(destino)) $(destino).innerHTML = errorHTML(e);
      return null;
    }
  }

  /* ---------------- Instalación ---------------- */

  let installEvt = null;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvt = e;
    const slot = $('#install-slot');
    if (slot) slot.innerHTML = bannerInstalar();
  });
  function bannerInstalar() {
    if (standalone) return '';
    if (installEvt) return '<button class="install" data-act="instalar">⬇️ Instalar la app en el celu</button>';
    if (isIOS) return '<div class="install">Para instalarla: tocá <b>Compartir</b> <span aria-hidden="true">⬆️</span> y después <b>Agregar a inicio</b></div>';
    return '';
  }
  ACC.instalar = async () => {
    if (!installEvt) return;
    installEvt.prompt();
    await installEvt.userChoice.catch(() => {});
    installEvt = null;
    const slot = $('#install-slot');
    if (slot) slot.innerHTML = '';
  };

  /* ================= LOGIN ================= */

  let login = { nombre: null, pin: '' };

  function vLogin() {
    app.innerHTML = `
      <div class="login">
        <picture class="logo-img"><source srcset="logo-oscuro.png" media="(prefers-color-scheme: dark)"><img src="logo.png" alt="Mark Point Trelew"></picture>
        <div id="login-body"></div>
        <div id="install-slot">${bannerInstalar()}</div>
      </div>`;
    if (login.nombre) return pintarPin();
    const cache = load('mp_nombres') || [];
    pintarNombres(cache);
    const v = vista;
    api('usuarios')
      .then((j) => { save('mp_nombres', j.nombres); save('mp_equipo', j.equipo || []); if (v === vista && !login.nombre) pintarNombres(j.nombres); })
      .catch((e) => { if (v === vista && !cache.length) $('#login-body').innerHTML = errorHTML(e); });
  }
  function pintarNombres(nombres) {
    $('#login-body').innerHTML = nombres.length
      ? `<p class="lead">¿Quién sos?</p>
         <div class="nombres">${nombres.map((n) => `<button class="nombre" data-act="elegir" data-n="${h(n)}">${h(n)}</button>`).join('')}</div>`
      : cargando;
  }
  ACC.elegir = (b) => { login = { nombre: b.dataset.n, pin: '' }; pintarPin(); };
  ACC.otro = () => { login = { nombre: null, pin: '' }; vLogin(); };

  function pintarPin() {
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'otro', '0', 'borrar'];
    $('#login-body').innerHTML = `
      <p class="lead">Hola <b>${h(login.nombre)}</b>, poné tu PIN</p>
      <div class="dots" id="dots"></div>
      <div class="pad">${keys.map((k) => {
        if (k === 'otro') return '<button class="k ghost" data-act="otro">No soy yo</button>';
        if (k === 'borrar') return '<button class="k ghost" data-act="tecla" data-k="borrar" aria-label="Borrar">⌫</button>';
        return `<button class="k" data-act="tecla" data-k="${k}">${k}</button>`;
      }).join('')}</div>
      <p class="hint" style="margin-top:18px">¿Te olvidaste el PIN? Pedile a Santino que te lo resetee.</p>`;
    pintarDots();
  }
  function pintarDots() {
    $('#dots').innerHTML = [0, 1, 2, 3].map((i) => `<i class="${i < login.pin.length ? 'on' : ''}"></i>`).join('');
  }
  let entrando = false;
  ACC.tecla = (b) => {
    if (entrando) return;
    const k = b.dataset.k;
    if (k === 'borrar') login.pin = login.pin.slice(0, -1);
    else if (login.pin.length < 4) login.pin += k;
    pintarDots();
    if (login.pin.length === 4) entrar();
  };
  async function entrar() {
    entrando = true;
    try {
      const j = await api('login', { nombre: login.nombre, pin: login.pin });
      S = { token: j.token, nombre: j.nombre, rol: j.rol };
      resp = null;
      save('mp_sesion', S);
      login = { nombre: null, pin: '' };
      location.hash = 'inicio';
      render();
    } catch (e) {
      login.pin = '';
      const d = $('#dots');
      if (d) { pintarDots(); d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake'); }
      toast(e.message, 'err');
    } finally {
      entrando = false;
    }
  }

  /* ================= CAMBIAR MI PIN ================= */

  function vPin() {
    pantalla('Cambiar mi PIN', `
      <form class="card form" id="pin-form" novalidate>
        <label>PIN actual <input type="password" name="actual" inputmode="numeric" maxlength="4" autocomplete="current-password"></label>
        <label>PIN nuevo <input type="password" name="nuevo" inputmode="numeric" maxlength="4" autocomplete="new-password"></label>
        <label>Repetí el PIN nuevo <input type="password" name="repetir" inputmode="numeric" maxlength="4" autocomplete="new-password"></label>
        <p class="hint">4 números, que no sea el general. ${esAdmin() ? '' : 'Si te lo olvidás, Santino te lo vuelve al general.'}</p>
        <button class="btn primary" type="submit" id="pin-ok">Guardar PIN</button>
      </form>`);
    $('#pin-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const nuevo = f.nuevo.value.trim();
      if (!/^\d{4}$/.test(nuevo)) return toast('El PIN nuevo tiene que ser de 4 números', 'err');
      if (nuevo !== f.repetir.value.trim()) return toast('Los PIN nuevos no coinciden', 'err');
      const btn = $('#pin-ok');
      btn.disabled = true;
      try {
        const j = await api('cambiarPin', { actual: f.actual.value.trim(), nuevo });
        S.token = j.token;
        save('mp_sesion', S);
        toast('¡PIN cambiado! 🔒', 'ok');
        ir('inicio');
      } catch (err) {
        toast(err.message, 'err');
        btn.disabled = false;
      }
    });
  }

  /* ================= INICIO (empleados) ================= */

  function vistasNovedades() { return load('mp_nov_' + S.nombre) || ''; }

  function tile(to, em, titulo, idEstado, cls = '') {
    return `<button class="tile ${cls}" data-act="ir" data-to="${to}">
      <span class="em">${em}</span><span><b>${titulo}</b><small id="${idEstado}">…</small></span></button>`;
  }

  function vInicio() {
    pantalla(`Hola, ${h(S.nombre)}`, `
      <div class="chip">${turno === 'Mañana' ? '☀️' : '🌙'} Turno ${turno.toLowerCase()} · ${fFecha(ahoraAR().fecha)}</div>
      <div id="nov-aviso"></div>
      <div id="hoy-toca"></div>
      <div class="tiles">
        ${tile('checklist', '✅', 'Checklist', 'e-ck')}
        ${tile('modulos', '📱', 'Módulos', 'e-mod')}
        ${tile('stock', '📦', 'Stock', 'e-st')}
        ${tile('garantias', '🛡️', 'Garantías', 'e-gar')}
        ${tile('organizacion', '🗓️', 'Organización', 'e-org')}
        ${tile('grabacion', '🎬', 'Grabación', 'e-grab')}
        ${tile('novedades', '📣', 'Novedades', 'e-nov')}
        <button class="tile" data-act="ir" data-to="manual"><span class="em">📖</span><span><b>Manual de uso</b><small>Cómo trabajamos</small></span></button>
      </div>
      <div id="install-slot">${bannerInstalar()}</div>
      <div class="pie"><button class="link" data-act="ir" data-to="pin">🔒 Cambiar mi PIN</button><button class="link" data-act="salir">Salir</button></div>`,
    { atras: false });
    cargar('inicio', { turno }, '#nov-aviso', (j) => {
      const ck = j.checklist[turno];
      const set = (id, t, cls) => { const el = $('#' + id); if (el) { el.textContent = t; if (cls) el.parentNode.parentNode.classList.add(cls); } };
      set('e-ck', ck.hechas === ck.total ? '¡Turno completo!' : `${ck.hechas} de ${ck.total} hechas`, ck.hechas === ck.total ? 't-ok' : '');
      set('e-mod', j.modulos.hoy ? `${plural(j.modulos.hoy, 'cargado')} hoy` : 'Nada cargado hoy');
      set('e-st', j.stock.ultimaRevision ? `Última: ${fCuando(j.stock.ultimaRevision)}` : 'Sin revisiones');
      set('e-gar', j.garantias.abiertas ? plural(j.garantias.abiertas, 'abierta') : 'Ninguna abierta');
      set('e-org', j.organizacion.cargada ? 'Semana organizada' : 'Falta organizar', j.organizacion.cargada ? 't-ok' : 't-bad');
      const g = j.grabacion;
      set('e-grab', g.pendientes ? `${g.mias} tuya${g.mias === 1 ? '' : 's'} · ${g.libres} sin asignar` : 'Nada pendiente', g.libres || g.mias ? 't-warn' : '');
      const nuevas = j.novedades.filter((x) => x > vistasNovedades()).length;
      const gNuevos = (j.guiones && j.guiones.nuevos) || 0;
      set('e-nov', gNuevos ? plural(gNuevos, 'guion nuevo', 'guiones nuevos') : nuevas ? plural(nuevas, 'nueva') : 'Al día', gNuevos || nuevas ? 't-bad' : '');
      const tNov = $('#e-nov') && $('#e-nov').closest('.tile');
      if (tNov && gNuevos + nuevas) tNov.insertAdjacentHTML('beforeend', `<span class="badge" aria-label="${gNuevos + nuevas} sin ver">${gNuevos + nuevas}</span>`);
      const avisos = [];
      if (gNuevos) avisos.push(`<button class="banner-nov" data-act="ir" data-to="novedades">🎬 Tenés ${plural(gNuevos, 'guion nuevo', 'guiones nuevos')} para grabar</button>`);
      if (nuevas) avisos.push(`<button class="banner-nov" data-act="ir" data-to="novedades">📣 Tenés ${plural(nuevas, 'novedad nueva', 'novedades nuevas')}</button>`);
      $('#nov-aviso').innerHTML = avisos.join('');
      const o = j.organizacion;
      $('#hoy-toca').innerHTML = !o.cargada
        ? '<button class="banner-org falta" data-act="ir" data-to="organizacion">🗓️ Falta organizar la semana: <b>dividan las tareas fijas</b> (2 minutos)</button>'
        : o.mias.length
          ? `<button class="banner-org" data-act="ir" data-to="organizacion"><span>📌 Hoy te toca</span><b>${o.mias.map(h).join(' · ')}</b></button>`
          : '';
    });
  }

  /* ================= INICIO (Santino) ================= */

  function kpi(to, label, valor, sub, color = '', wide = false) {
    return `<button class="kpi ${color ? 'k-' + color : ''} ${wide ? 'wide' : ''}" data-act="ir" data-to="${to}">
      <span class="kpi-l">${label}</span><b class="kpi-n">${valor}</b><span class="kpi-s">${sub}</span></button>`;
  }

  function vInicioAdmin() {
    pantalla(`Hola, ${h(S.nombre)}`, `
      <div class="chip">📊 Panel general · ${fFecha(ahoraAR().fecha)}</div>
      <div id="ia">${cargando}</div>
      <div id="install-slot">${bannerInstalar()}</div>
      <div class="pie"><button class="link" data-act="ir" data-to="pin">🔒 Cambiar mi PIN</button><button class="link" data-act="salir">Salir</button></div>`,
    { atras: false, extra: '<button class="ico" data-act="reintentar" aria-label="Actualizar">↻</button>' });
    cargar('inicio', { turno }, '#ia', (j) => {
      const m = j.checklist['Mañana'], t = j.checklist['Tarde'];
      const ckColor = (x) => (x.hechas === x.total ? 'verde' : x.cerrado ? 'rojo' : 'amarillo');
      const peor = [m, t].some((x) => ckColor(x) === 'rojo') ? 'rojo' : [m, t].every((x) => ckColor(x) === 'verde') ? 'verde' : 'amarillo';
      const g = j.grabacion;
      const tp = g.pendientes === 1 ? 'tarea pendiente' : 'tareas pendientes';
      const o = j.organizacion;
      const vistos = load('mp_rep_vistos') || [];
      const nuevos = (j.reportes || []).filter((k) => !vistos.includes(k));
      $('#ia').innerHTML = (nuevos.length ? `<button class="banner-org" data-act="ir" data-to="reportes"><span>📈 Reporte nuevo</span><b>${nuevos.map((k) => (k.startsWith('semanal') ? 'Semanal' : 'Mensual')).join(' y ')} listo para ver</b></button>` : '') + `
        <div class="kpis">
          ${kpi('a-metricas', '✅ Checklist hoy', `${m.hechas}/${m.total} · ${t.hechas}/${t.total}`, 'Mañana · Tarde', peor, true)}
          ${kpi('organizacion', '🗓️ Organización', o.cargada ? '✓' : '✗', o.cargada ? `${plural(o.hoy.length, 'tarea')} asignadas hoy` : 'Falta organizar la semana', o.cargada ? 'verde' : 'rojo')}
          ${kpi('a-modulos', '📱 Módulos hoy', j.modulos.hoy, j.modulos.conDuda ? `${j.modulos.conDuda} con duda` : 'Sin dudas', j.modulos.conDuda ? 'amarillo' : '')}
          ${kpi('a-stock', '📦 Escasos', j.stock.escasos, j.stock.ultimaRevision ? `Última revisión ${fCuando(j.stock.ultimaRevision)}` : 'Sin revisiones', j.stock.escasos ? 'rojo' : 'verde')}
          ${kpi('garantias', '🛡️ Garantías', j.garantias.abiertas, j.garantias.listas ? `${j.garantias.listas} para retirar` : 'abiertas', j.garantias.listas ? 'verde' : '')}
          ${kpi('grabacion', '🎬 Grabación', g.pendientes, g.vencidas ? `${tp} · ${g.vencidas} vencida${g.vencidas === 1 ? '' : 's'}` : `${tp}${g.proxima ? ' · para el ' + fFecha(g.proxima) : ''}`, g.vencidas ? 'rojo' : g.pendientes ? 'amarillo' : '', true)}
        </div>
        <div class="sec"><h2>Bloques</h2></div>
        <div class="bloques">
          <button class="bloque" data-act="ir" data-to="organizacion"><span>🗓️</span><b>Organización</b><small>Quién hace qué esta semana · asignado vs. hecho</small></button>
          <button class="bloque" data-act="ir" data-to="a-modulos"><span>📱</span><b>Módulos</b><small>Lo que cargan los chicos y las dudas</small></button>
          <button class="bloque" data-act="ir" data-to="a-metricas"><span>📊</span><b>Métricas</b><small>Cumplimiento de cada uno por área</small></button>
          <button class="bloque" data-act="ir" data-to="a-stock"><span>📦</span><b>Stock</b><small>Chequeos de la semana y faltantes</small></button>
          <button class="bloque" data-act="ir" data-to="garantias"><span>🛡️</span><b>Garantías</b><small>Productos en garantía y su estado</small></button>
          <button class="bloque" data-act="ir" data-to="grabacion"><span>🎬</span><b>Grabación</b><small>Pedidos de contenido y resultados</small></button>
          <button class="bloque" data-act="ir" data-to="a-guiones"><span>🎞️</span><b>Guiones</b><small>${j.guiones ? `${plural(j.guiones.borradores || 0, 'borrador', 'borradores')} · ${plural(j.guiones.publicados, 'publicado')} · ${plural(j.guiones.grabados || 0, 'grabado')}` : 'Cargar documento y publicar'}</small></button>
          <button class="bloque" data-act="ir" data-to="novedades"><span>📣</span><b>Novedades</b><small>${plural(j.novedades.length, 'publicada')} · cargar links e info</small></button>
          <button class="bloque" data-act="ir" data-to="reportes"><span>📈</span><b>Reportes</b><small>Semanal (sábado 20:30) y mensual (último día)</small></button>
          <button class="bloque" data-act="ir" data-to="a-equipo"><span>👥</span><b>Equipo y PINs</b><small>Resetear el PIN de alguien</small></button>
          <button class="bloque" data-act="ir" data-to="manual"><span>📖</span><b>Manual de uso</b><small>Lo que ven los chicos</small></button>
        </div>`;
    });
  }

  /* ================= CHECKLIST ================= */

  let ck = { tareas: [], items: {}, pend: {}, cargado: false };

  function vChecklist() {
    ck = { tareas: [], items: {}, pend: {}, cargado: false };
    pantalla('Checklist', `
      ${AVISO}
      ${selResp()}
      <div class="seg">${['Mañana', 'Tarde'].map((t) => `<button data-act="turno" data-t="${t}" class="${t === turno ? 'on' : ''}">${t === 'Mañana' ? '☀️' : '🌙'} ${t}</button>`).join('')}</div>
      <div class="seg seg-mom">${['Entrada', 'Salida'].map((m) => `<button data-act="momento" data-m="${m}" class="${m === momento ? 'on' : ''}">${m === 'Entrada' ? '🔓 Entrada' : '🔒 Salida'}<small data-res="${m}"></small></button>`).join('')}</div>
      <div id="ck">${cargando}</div>`);
    cargarChecklist();
  }
  ACC.momento = (b) => {
    momento = b.dataset.m;
    $$('[data-act="momento"]').forEach((x) => x.classList.toggle('on', x.dataset.m === momento));
    ck = { tareas: [], items: {}, pend: {}, cargado: false };
    $('#ck').innerHTML = cargando;
    cargarChecklist();
  };
  function pintarResumenTurno(res) {
    if (!res) return;
    ['Entrada', 'Salida'].forEach((m) => { const el = $(`[data-res="${m}"]`); if (el) el.textContent = ` ${res[m].hechas}/${res[m].total}`; });
  }
  ACC.turno = (b) => {
    turno = b.dataset.t;
    $$('[data-act="turno"]').forEach((x) => x.classList.toggle('on', x.dataset.t === turno));
    ck = { tareas: [], items: {}, pend: {}, cargado: false };
    $('#ck').innerHTML = cargando;
    cargarChecklist();
  };
  function cargarChecklist() {
    const t = turno, m = momento;
    cargar('checklistEstado', { turno: t, momento: m }, '#ck', (j) => {
      if (t !== turno || m !== momento) return;
      ck.tareas = j.tareas; ck.items = j.items; ck.cargado = true;
      pintarResumenTurno(j.resumen);
      pintarChecklist();
    });
  }
  function pintarChecklist() {
    const hechas = ck.tareas.filter((t) => ck.items[t.tarea]).length;
    const total = ck.tareas.length;
    $('#ck').innerHTML = `
      <div class="prog">
        <div class="prog-t">${hechas} de ${total} <span>${hechas === total ? '' : 'Tocá lo que hiciste'}</span></div>
        <div class="bar"><i style="width:${total ? (hechas / total) * 100 : 0}%"></i></div>
      </div>
      <div class="tasks">${ck.tareas.map((t) => {
        const it = ck.items[t.tarea];
        const toca = t.leToca ? `<span class="toca">Le toca: ${t.leToca === S.nombre ? 'a vos' : h(t.leToca)}</span>` : '';
        const sub = it
          ? `✓ ${it.nombre === S.nombre ? 'Vos' : h(it.nombre)} · ${h(it.hora)}${t.leToca && t.leToca !== it.nombre ? ` <span class="toca">le tocaba a ${h(t.leToca)}</span>` : ''}`
          : `${toca || h(t.detalle)}`;
        return `<button class="task ${it ? 'done' : ''} ${ck.pend[t.tarea] ? 'pending' : ''} ${!it && t.leToca === S.nombre ? 'mia' : ''}" data-act="tarea" data-t="${h(t.tarea)}">
          <span class="check">${it ? '✓' : ''}</span>
          <span><b>${h(t.tarea)}</b><small>${sub}</small></span>
        </button>`;
      }).join('')}</div>
      ${total && hechas === total ? `<div class="banner">¡${momento} completa! 🎉</div>` : ''}`;
  }
  ACC.tarea = async (b) => {
    const tarea = b.dataset.t;
    if (!ck.cargado || ck.pend[tarea]) return;
    const it = ck.items[tarea];
    if (it && ![S.nombre, respActual()].includes(it.nombre) && !esAdmin()) return toast(`Ya lo marcó ${it.nombre}`);
    const hecho = !it;
    const antes = { ...ck.items };
    const v = vista, t = turno, m = momento;
    if (hecho) ck.items[tarea] = { nombre: respActual(), hora: ahoraAR().hora };
    else delete ck.items[tarea];
    ck.pend[tarea] = true;
    pintarChecklist();
    try {
      const j = await api('checklistMarcar', conResp({ turno: t, momento: m, tarea, hecho }));
      if (v !== vista || t !== turno || m !== momento) return;
      ck.items = j.items; ck.tareas = j.tareas;
      pintarResumenTurno(j.resumen);
    } catch (e) {
      if (v !== vista || t !== turno || m !== momento) return;
      ck.items = antes;
      toast(e.message, 'err');
    }
    delete ck.pend[tarea];
    pintarChecklist();
  };

  /* ================= MÓDULOS (carga) ================= */

  let mod = { duda: 'NO', pago: 'Sin pagar', foto: null, items: [], pendientes: [], fecha: '' };
  const PAGOS = [['Sin pagar', 'Sin pagar'], ['Seña', 'Dejó seña'], ['Pagado', 'Pagó todo']];
  const pesos = (n) => '$ ' + Number(n || 0).toLocaleString('es-AR');
  function tagPago(m) {
    if (!m.cliente) return '';
    if (m.pago === 'Pagado') return `<span class="tag ok">Pagado${m.total ? ' ' + pesos(m.total) : ''}</span>`;
    if (m.pago === 'Seña') return `<span class="tag warn">Seña ${pesos(m.sena)}${m.total ? ' · debe ' + pesos(m.saldo) : ''}</span>`;
    return `<span class="tag bad">Sin pagar${m.total ? ' · ' + pesos(m.total) : ''}</span>`;
  }

  function vModulos() {
    mod = { duda: 'NO', pago: 'Sin pagar', foto: null, items: [], pendientes: [], fecha: ahoraAR().fecha };
    pantalla('Módulos', `
      ${AVISO}
      <form class="card form" id="mod-form" autocomplete="off" novalidate>
        ${selResp()}
        <div class="sub-h">🧑 Cliente <small>${fFecha(ahoraAR().fecha)}</small></div>
        <label>Nombre y apellido <input type="text" name="cliente" placeholder="Ej: María López" maxlength="80" autocomplete="off"></label>
        <div class="dos">
          <label>Contacto <input type="tel" name="contacto" placeholder="2804 123456" maxlength="40" inputmode="tel"></label>
          <label>DNI <input type="tel" name="dni" placeholder="Opcional" maxlength="12" inputmode="numeric"></label>
        </div>
        <div class="sub-h">📱 Equipo</div>
        <label>Modelo <input type="text" name="modelo" placeholder="Ej: Moto G22" maxlength="60" enterkeyhint="next"></label>
        <label>Falla <input type="text" name="falla" placeholder="Ej: Pantalla negra" maxlength="100" enterkeyhint="done"></label>
        <div class="chips">${FALLAS.map((f) => `<button type="button" data-act="falla" data-f="${h(f)}">${h(f)}</button>`).join('')}</div>
        <div class="lbl">¿Tenés duda del modelo?</div>
        <div class="seg seg-duda">
          <button type="button" class="on" data-act="duda" data-d="NO">No</button>
          <button type="button" data-act="duda" data-d="SÍ">Sí, tengo duda</button>
        </div>
        <p class="hint">Si no estás 100% seguro, marcá Sí.</p>
        <div class="sub-h">💵 Pago</div>
        <div class="seg seg3" id="mod-pago">${PAGOS.map(([v, t]) => `<button type="button" data-act="mpago" data-p="${v}" class="${v === 'Sin pagar' ? 'on' : ''}">${t}</button>`).join('')}</div>
        <div class="dos">
          <label>Total a pagar <input type="tel" name="total" placeholder="$ 0" inputmode="numeric" maxlength="14"></label>
          <label id="lbl-sena" hidden>Seña <input type="tel" name="sena" placeholder="$ 0" inputmode="numeric" maxlength="14"></label>
        </div>
        <div id="foto-slot"></div>
        <button class="btn primary" type="submit" id="mod-ok">Cargar módulo</button>
      </form>
      <div class="sec"><h2>Hoy <span id="mod-n"></span></h2><button class="btn small" data-act="borrador">Compartir</button></div>
      <div id="mod-res"></div>
      <div class="list" id="mod-list">${cargando}</div>
      <div id="mod-pend"></div>`);
    fotoUnica('#foto-slot', mod, '📷 Foto del modelo (opcional)');
    $('#mod-form').addEventListener('submit', enviarModulo);
    cargar('modulosHoy', {}, '#mod-list', (j) => { mod.items = j.items; mod.pendientes = j.pendientes || []; mod.fecha = j.fecha; pintarModulos(); });
  }
  ACC.falla = (b) => { $('#mod-form [name=falla]').value = b.dataset.f; };
  ACC.duda = (b) => {
    mod.duda = b.dataset.d;
    $$('[data-act="duda"]').forEach((x) => x.classList.toggle('on', x.dataset.d === mod.duda));
  };
  ACC.mpago = (b) => {
    mod.pago = b.dataset.p;
    $$('[data-act="mpago"]').forEach((x) => x.classList.toggle('on', x.dataset.p === mod.pago));
    $('#lbl-sena').hidden = mod.pago !== 'Seña';
    if (mod.pago === 'Seña') $('#mod-form [name=sena]').focus();
  };

  function itemModulo(m, i, conFecha = false) {
    const t = thumb(m.foto, 200);
    return `<button class="item tap" data-act="modulo" data-id="${h(m.id)}">
      ${i != null ? `<span class="n">${i + 1}</span>` : ''}
      <span>
        <b>${h(m.modelo)}</b>${m.duda === 'SÍ' ? '<span class="tag bad">DUDA</span>' : '<span class="tag ok">OK</span>'}${!conFecha && m.hora > '12:45' ? '<span class="tag mas">→ mañana</span>' : ''}
        <small>${h(m.falla)}</small>
        ${m.cliente ? `<small>🧑 ${h(m.cliente)}${m.contacto ? ' · ' + h(m.contacto) : ''}</small>` : ''}
        ${tagPago(m) ? `<small>${tagPago(m)}</small>` : ''}
        <small>👤 ${h(m.nombre)} · ${conFecha ? h(fCuando(m.fecha, m.hora)) : h(m.hora)}</small>
      </span>
      ${t ? `<img class="mini" src="${h(t)}" alt="" loading="lazy" onerror="this.remove()">` : m.foto ? '<span class="mini-ico">📷</span>' : ''}
    </button>`;
  }

  function resumenPagos(lista) {
    const conCliente = lista.filter((m) => m.cliente);
    if (!conCliente.length) return '';
    const total = conCliente.reduce((s, m) => s + (m.total || 0), 0);
    const cobrado = conCliente.reduce((s, m) => s + (m.pago === 'Pagado' ? (m.total || 0) : m.sena || 0), 0);
    const debe = conCliente.reduce((s, m) => s + (m.saldo || 0), 0);
    return `<div class="plata"><div><small>Total</small><b>${pesos(total)}</b></div><div><small>Cobrado</small><b class="c-verde">${pesos(cobrado)}</b></div><div><small>A cobrar</small><b class="${debe ? 'c-rojo' : ''}">${pesos(debe)}</b></div></div>`;
  }

  function pintarModulos() {
    $('#mod-n').textContent = mod.items.length ? `(${mod.items.length})` : '';
    $('#mod-res').innerHTML = resumenPagos(mod.items);
    $('#mod-list').innerHTML = mod.items.length
      ? '<p class="hint" style="margin:0 0 2px">Tocá un módulo para registrar el pago, resolver la duda o borrarlo.</p>' + mod.items.map((m, i) => itemModulo(m, i)).join('')
      : '<div class="vacio">Todavía no se cargó nada hoy.</div>';
    $('#mod-pend').innerHTML = mod.pendientes.length
      ? `<div class="sec"><h2>Deben plata <span>(${mod.pendientes.length})</span></h2></div>
         <p class="hint" style="margin:-4px 0 8px">Módulos de días anteriores sin pagar del todo.</p>
         <div class="list">${mod.pendientes.map((m) => itemModulo(m, null, true)).join('')}</div>`
      : '';
  }

  /** Cuadro para registrar o corregir el pago. Devuelve { pago, total, sena } o null. */
  function pedirPago(m) {
    let pago = m.pago || 'Sin pagar';
    return modal(`
      <h3>💵 Pago · ${h(m.modelo)}</h3>
      <p>${h(m.cliente || '')}${m.total ? ` · Total ${pesos(m.total)}` : ''}${m.pago === 'Seña' ? ` · Seña ${pesos(m.sena)}` : ''}</p>
      <div class="seg seg3" id="pp-seg">${PAGOS.map(([v, t]) => `<button data-pp="${v}" class="${v === pago ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="dos form" style="margin-top:12px">
        <label>Total a pagar <input type="tel" id="pp-total" inputmode="numeric" value="${m.total || ''}" placeholder="$ 0"></label>
        <label id="pp-lsena" ${pago === 'Seña' ? '' : 'hidden'}>Seña <input type="tel" id="pp-sena" inputmode="numeric" value="${m.sena || ''}" placeholder="$ 0"></label>
      </div>
      <div class="ops" style="margin-top:14px"><button class="btn primary" data-pp-ok>Guardar pago</button></div>
      <button class="link" data-pp-cancel>Cancelar</button>`,
    (e, cerrar) => {
      const s = e.target.closest('[data-pp]');
      if (s) {
        pago = s.dataset.pp;
        $$('[data-pp]').forEach((x) => x.classList.toggle('on', x.dataset.pp === pago));
        $('#pp-lsena').hidden = pago !== 'Seña';
        return;
      }
      if (e.target.closest('[data-pp-ok]')) cerrar({ pago, total: $('#pp-total').value, sena: $('#pp-sena').value });
      if (e.target.closest('[data-pp-cancel]')) cerrar(null);
    });
  }

  /** Opciones sobre un módulo (pago / resolver duda / ver foto / borrar). Devuelve la respuesta del servidor o null. */
  async function accionesModulo(m) {
    const ops = [];
    if (m.cliente) ops.push({ v: 'pago', t: '💵 Registrar pago', cls: m.pago !== 'Pagado' ? 'primary' : '' });
    if (m.duda === 'SÍ') ops.push({ v: 'resolver', t: '✅ Duda resuelta', cls: 'primary' });
    if (String(m.foto).startsWith('http') || String(m.foto).startsWith('data:')) ops.push({ v: 'foto', t: '📷 Ver foto' });
    if (m.nombre === S.nombre || m.cargo === S.nombre || esAdmin()) ops.push({ v: 'borrar', t: '🗑️ Borrar', cls: 'peligro' });
    if (!ops.length) { toast('Solo quien lo cargó lo puede borrar'); return null; }
    const cli = m.cliente ? `<div class="hist"><b>Cliente</b><pre>${h(m.cliente)}${m.contacto ? '\n📞 ' + h(m.contacto) : ''}${m.dni ? '\nDNI ' + h(m.dni) : ''}</pre></div>${tagPago(m)}` : '';
    const tel = String(m.contacto || '').replace(/[^\d+]/g, '');
    const extra = `${cli}${tel ? `<a class="btn small" href="tel:${h(tel)}" style="margin:10px 0">📞 Llamar</a>` : ''}`;
    const op = await opciones(m.modelo, `${m.falla} · ${m.nombre} · ${fCuando(m.fecha, m.hora)}`, ops, extra);
    if (!op) return null;
    if (op === 'foto') { window.open(m.foto, '_blank', 'noopener'); return null; }
    let accion, datos = { id: m.id };
    if (op === 'pago') {
      const p = await pedirPago(m);
      if (!p) return null;
      accion = 'moduloPago';
      Object.assign(datos, p);
    } else if (op === 'resolver') {
      const nuevo = window.prompt('¿Cuál es el modelo correcto? (si estaba bien, dejalo como está)', m.modelo);
      if (nuevo === null) return null;
      accion = 'moduloResolver';
      datos.modelo = nuevo.trim();
    } else {
      if (!window.confirm(`¿Borrar ${m.modelo}?`)) return null;
      accion = 'moduloBorrar';
    }
    try {
      const j = await api(accion, datos);
      toast(op === 'pago' ? 'Pago guardado 💵' : op === 'resolver' ? 'Duda resuelta 👌' : 'Borrado', 'ok');
      return j;
    } catch (e) { toast(e.message, 'err'); return null; }
  }

  ACC.modulo = async (b) => {
    if (location.hash === '#a-modulos') return ACC.amodulo(b);
    const m = mod.items.concat(mod.pendientes).find((x) => String(x.id) === b.dataset.id);
    if (!m) return;
    const v = vista;
    const j = await accionesModulo(m);
    if (j && v === vista) {
      mod.items = j.items;
      if (j.pendientes) mod.pendientes = j.pendientes;
      else cargar('modulosHoy', {}, '#mod-list', (r) => { mod.items = r.items; mod.pendientes = r.pendientes || []; pintarModulos(); });
      pintarModulos();
    }
  };

  async function enviarModulo(e) {
    e.preventDefault();
    const f = e.target;
    const d = {
      cliente: f.cliente.value.trim(), contacto: f.contacto.value.trim(), dni: f.dni.value.trim(),
      modelo: f.modelo.value.trim(), falla: f.falla.value.trim(), duda: mod.duda,
      pago: mod.pago, total: f.total.value.trim(), sena: f.sena.value.trim(), foto: mod.foto || '',
    };
    if (!d.cliente) { f.cliente.focus(); return toast('Falta el nombre del cliente', 'err'); }
    if (!d.contacto) { f.contacto.focus(); return toast('Falta el contacto del cliente', 'err'); }
    if (!d.modelo) { f.modelo.focus(); return toast('Falta el modelo', 'err'); }
    if (!d.falla) { f.falla.focus(); return toast('Falta la falla', 'err'); }
    if (d.pago === 'Seña' && !d.sena) { f.sena.focus(); return toast('Falta cuánto dejó de seña', 'err'); }
    const btn = $('#mod-ok');
    btn.disabled = true;
    btn.textContent = mod.foto ? 'Subiendo foto…' : 'Guardando…';
    const v = vista;
    try {
      const j = await api('moduloNuevo', conResp(d));
      if (v !== vista) return;
      mod.items = j.items; mod.fecha = j.fecha;
      f.reset(); mod.foto = null; ACC.duda({ dataset: { d: 'NO' } }); ACC.mpago({ dataset: { p: 'Sin pagar' } });
      fotoUnica('#foto-slot', mod, '📷 Foto del modelo (opcional)');
      pintarModulos();
      if (document.activeElement) document.activeElement.blur();
      toast('¡Cargado! 👌', 'ok');
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      if (v === vista) { btn.disabled = false; btn.textContent = 'Cargar módulo'; }
    }
  }

  ACC.borrador = () => {
    if (!mod.items.length) return toast('No hay módulos cargados hoy');
    const txt = `MÓDULOS - BORRADOR [${fFecha(mod.fecha, false)}]\n` +
      mod.items.map((m, i) => `${i + 1}. Modelo: ${m.modelo} | Quién recibe: ${m.nombre} | Falla: ${m.falla} | Duda: ${m.duda}`).join('\n');
    compartir(txt);
  };

  /* ================= STOCK (organizar la semana + chequeo del día) ================= */

  const CHEQ = {
    stock1: { label: 'Chequeo 1', que: 'Grupo A + bolsas' },
    stock2: { label: 'Chequeo 2', que: 'Grupo A + bolsas + categorías' },
  };
  let st = { d: null, cheq: 'stock1', pend: {} };

  function vStock() {
    st = { d: null, cheq: null, pend: {} };
    pantalla('Stock', `${AVISO}<div id="st">${cargando}</div>`);
    cargar('stockEstado', {}, '#st', (j) => {
      st.d = j;
      const hoy = j.fecha;
      st.cheq = j.plan.stock2.dia === hoy ? 'stock2' : 'stock1';
      pintarStock();
    });
  }

  function itemsDelChequeo() {
    const d = st.d;
    const prods = st.cheq === 'stock1' ? d.productos.filter((p) => p.grupo === 'Grupo A' || p.grupo === 'Bolsas') : d.productos;
    return { prods, cats: st.cheq === 'stock2' ? d.categorias : [] };
  }

  function pintarStock() {
    const d = st.d, hoy = d.fecha;
    const label = CHEQ[st.cheq].label;
    const selDia = (id) => `<select data-plan="${id}" data-campo="dia"><option value="">Día…</option>${d.dias.map((f) => `<option value="${f}" ${d.plan[id].dia === f ? 'selected' : ''}>${fFecha(f)}</option>`).join('')}</select>`;
    const selRespPlan = (id) => `<select data-plan="${id}" data-campo="resp">${opcionesNombres(d.plan[id].responsable, 'Responsable…')}</select>`;
    const org = `
      <details class="acc org-stock" ${d.plan.stock1.dia && d.plan.stock2.dia ? '' : 'open'}>
        <summary>🗓️ Organizar la semana <small>${d.plan.stock1.dia && d.plan.stock2.dia ? 'listo' : 'falta completar'}</small></summary>
        ${Object.keys(CHEQ).map((id) => `
          <div class="plan-row">
            <div><b>${CHEQ[id].label}</b><small>${CHEQ[id].que}</small></div>
            <div class="dos">${selDia(id)}${selRespPlan(id)}</div>
          </div>`).join('')}
      </details>`;
    const segCheq = `<div class="seg">${Object.keys(CHEQ).map((id) => `
      <button data-act="cheq" data-c="${id}" class="${st.cheq === id ? 'on' : ''}">${CHEQ[id].label}${d.plan[id].dia === hoy ? ' · hoy' : ''}</button>`).join('')}</div>`;
    const p = d.plan[st.cheq];
    const info = p.dia
      ? `<div class="nota">${p.dia === hoy ? '📌 <b>Hoy toca</b>' : `Está para el <b>${fFecha(p.dia)}</b>`} · ${CHEQ[st.cheq].que}${p.responsable ? ` · le toca a <b>${p.responsable === S.nombre ? 'vos' : h(p.responsable)}</b>` : ''}. Uno recorre y el otro cubre el mostrador.</div>`
      : `<div class="nota">${CHEQ[st.cheq].que}. Todavía no tiene día: organizalo arriba.</div>`;
    const { prods, cats } = itemsDelChequeo();
    const todos = prods.concat(cats);
    const hechos = todos.filter((x) => x.fecha === hoy && x.chequeo === label).length;
    const grupos = {};
    prods.forEach((x) => { (grupos[x.grupo] = grupos[x.grupo] || []).push(x); });
    const filaProd = (x) => {
      const esHoy = x.fecha === hoy && x.chequeo === label;
      const ult = x.estado ? `${h(x.estado)}${x.cantidad ? ` (${h(x.cantidad)})` : ''} · ${h(x.nombre)}<br>${h(fCuando(x.fecha, x.hora))}` : 'Sin revisar';
      const on = (e) => (esHoy && x.estado === e ? 'on' : '');
      const dis = st.pend[x.producto] ? 'disabled' : '';
      return `<div class="prod ${esHoy ? 'hoy' : ''}">
        <div class="prod-h"><b>${h(x.producto)}</b><small>${ult}</small></div>
        <div class="tri">
          <button class="ok ${on('OK')}" data-act="stock" data-p="${h(x.producto)}" data-e="OK" ${dis}>OK</button>
          <button class="mas ${on('+10')}" data-act="stock" data-p="${h(x.producto)}" data-e="+10" ${dis}>+10</button>
          <button class="bad ${on('Escaso')}" data-act="stock" data-p="${h(x.producto)}" data-e="Escaso" ${dis}>Escaso</button>
        </div></div>`;
    };
    const filaCat = (x) => {
      const esHoy = x.fecha === hoy && x.chequeo === label;
      const ult = x.estado ? `${h(x.estado)} · ${h(x.nombre)}<br>${h(fCuando(x.fecha, x.hora))}` : 'Sin revisar';
      const on = (e) => (esHoy && x.estado === e ? 'on' : '');
      const dis = st.pend[x.producto] ? 'disabled' : '';
      return `<div class="prod ${esHoy ? 'hoy' : ''}">
        <div class="prod-h"><b>${h(x.producto)}</b><small>${ult}</small></div>
        ${x.estado === 'Algo escaso' && x.nota ? `<p class="nota-cat">📝 ${h(x.nota)}</p>` : ''}
        <div class="duo">
          <button class="ok ${on('OK')}" data-act="stock" data-p="${h(x.producto)}" data-e="OK" ${dis}>OK</button>
          <button class="bad ${on('Algo escaso')}" data-act="stock" data-p="${h(x.producto)}" data-e="Algo escaso" ${dis}>Algo escaso</button>
        </div></div>`;
    };
    $('#st').innerHTML = `
      ${org}
      ${segCheq}
      ${info}
      ${selResp()}
      <div class="prog"><div class="prog-t">Revisados hoy: ${hechos} de ${todos.length}</div>
        <div class="bar"><i style="width:${todos.length ? (hechos / todos.length) * 100 : 0}%"></i></div></div>
      <p class="hint" style="margin:0 0 10px">Bulto lleno = <b>+10</b>. Solo se cuenta exacto si está escaso.</p>
      ${Object.keys(grupos).map((g) => `<div class="sec grupo"><h2>${h(g)}</h2></div><div class="list">${grupos[g].map(filaProd).join('')}</div>`).join('')}
      ${cats.length ? `<div class="sec grupo"><h2>Categorías generales</h2></div><p class="hint" style="margin:-4px 0 8px">Una mirada general a cada sector.</p><div class="list">${cats.map(filaCat).join('')}</div>` : ''}
      ${hechos === todos.length && todos.length ? `<div class="banner">¡${label} completo! 🎉</div>` : ''}`;
  }

  ACC.cheq = (b) => { st.cheq = b.dataset.c; pintarStock(); };

  // Organizar la semana (día + responsable de cada chequeo): se guarda solo cuando están los dos
  document.addEventListener('change', async (e) => {
    const s = e.target;
    if (!s.matches('[data-plan]') || !st.d) return;
    const id = s.dataset.plan;
    const dia = $(`[data-plan="${id}"][data-campo="dia"]`).value;
    const r = $(`[data-plan="${id}"][data-campo="resp"]`).value;
    if (!!dia !== !!r) return toast(dia ? 'Elegí también el responsable' : 'Elegí también el día');
    try {
      const j = await api('orgSet', { semana: st.d.semana, tareaId: id, valores: dia ? { [dia]: r } : {} });
      const a = j.asignaciones.find((x) => x.tareaId === id && x.dia);
      st.d.plan[id] = { dia: a ? a.dia : '', responsable: a ? a.responsable : '' };
      toast(dia ? `${CHEQ[id].label}: ${fFecha(dia)} · ${r}` : 'Borrado', 'ok');
      if (location.hash === '#stock') pintarStock();
    } catch (err) { toast(err.message, 'err'); }
  });

  ACC.stock = async (b) => {
    const producto = b.dataset.p, estado = b.dataset.e;
    let cantidad = '', nota = '';
    if (estado === 'Escaso') {
      cantidad = await modal(`
        <h3>${h(producto)}: ¿cuántos quedan?</h3>
        <p>Contá solo lo que hay en el estante o cajón.</p>
        <div class="qty">
          ${['0', '1', '2', '3', '4', '5', '6', '7', '8'].map((n) => `<button data-q="${n}">${n}</button>`).join('')}
          <button class="wide" data-q="">No lo conté</button>
        </div>
        <button class="link" data-q="cancelar">Cancelar</button>`,
      (e, cerrar) => {
        const q = e.target.closest('[data-q]');
        if (q) cerrar(q.dataset.q === 'cancelar' ? null : q.dataset.q);
      });
      if (cantidad === null) return;
    }
    if (estado === 'Algo escaso') {
      nota = await modal(`
        <h3>${h(producto)}: ¿qué falta?</h3>
        <p>Una nota corta, por ejemplo "velas y difusores".</p>
        <input type="text" id="nota-cat" class="input-modal" maxlength="120" placeholder="Qué falta" autocomplete="off">
        <div class="ops" style="margin-top:12px"><button class="btn primary" data-n="ok">Guardar</button></div>
        <button class="link" data-n="cancelar">Cancelar</button>`,
      (e, cerrar) => {
        const n = e.target.closest('[data-n]');
        if (n) cerrar(n.dataset.n === 'ok' ? $('#nota-cat').value.trim() : null);
      });
      if (nota === null) return;
    }
    const v = vista;
    st.pend[producto] = true;
    pintarStock();
    try {
      const j = await api('stockMarcar', conResp({ producto, estado, cantidad, nota, chequeo: CHEQ[st.cheq].label }));
      if (v !== vista) return;
      Object.assign(st.d, { productos: j.productos, categorias: j.categorias, plan: j.plan });
      if (estado !== 'OK' && estado !== '+10') toast(`Anotado: ${producto} ${estado.toLowerCase()}`, 'ok');
    } catch (e) { toast(e.message, 'err'); }
    if (v !== vista) return;
    delete st.pend[producto];
    pintarStock();
  };

  /* ================= GARANTÍAS ================= */

  let gar = { items: [], filtro: 'abiertas', foto: null };

  function vGarantias() {
    gar = { items: [], filtro: 'abiertas', foto: null };
    pantalla('Garantías', `
      ${AVISO}
      <button class="btn primary" data-act="gar-form" id="gar-abrir">＋ Cargar garantía</button>
      <form class="card form" id="gar-form" autocomplete="off" novalidate hidden>
        ${selResp()}
        <label>Producto <input type="text" name="producto" placeholder="Ej: Auricular BT Soul" maxlength="100"></label>
        <label>¿Qué tiene? <textarea name="problema" rows="2" placeholder="Ej: No carga el lado izquierdo" maxlength="300"></textarea></label>
        <label>Cliente <input type="text" name="cliente" placeholder="Nombre y apellido" maxlength="80" autocomplete="off"></label>
        <label>Teléfono <input type="tel" name="contacto" placeholder="Ej: 2804 123456" maxlength="40" inputmode="tel"></label>
        <label>Notas (opcional) <textarea name="notas" rows="2" placeholder="Ej: Trajo caja y ticket, compra del 10/11" maxlength="300"></textarea></label>
        <div id="gar-foto"></div>
        <button class="btn primary" type="submit" id="gar-ok">Guardar garantía</button>
        <button class="link" type="button" data-act="gar-form" style="margin-top:0">Cancelar</button>
      </form>
      <div class="seg" style="margin-top:16px">
        <button data-act="gar-filtro" data-f="abiertas" class="on">Abiertas</button>
        <button data-act="gar-filtro" data-f="cerradas">Cerradas</button>
      </div>
      <div class="list" id="gar-list">${cargando}</div>`);
    fotoUnica('#gar-foto', gar, '📷 Foto del producto (opcional)');
    $('#gar-form').addEventListener('submit', enviarGarantia);
    cargar('garantias', {}, '#gar-list', (j) => { gar.items = j.items; pintarGarantias(); });
  }
  ACC['gar-form'] = () => {
    const f = $('#gar-form');
    f.hidden = !f.hidden;
    $('#gar-abrir').hidden = !f.hidden;
    if (!f.hidden) f.producto.focus();
  };
  ACC['gar-filtro'] = (b) => {
    gar.filtro = b.dataset.f;
    $$('[data-act="gar-filtro"]').forEach((x) => x.classList.toggle('on', x.dataset.f === gar.filtro));
    pintarGarantias();
  };
  function pintarGarantias() {
    const lista = gar.items.filter((g) => (gar.filtro === 'abiertas') === !GAR_CERRADA.includes(g.estado));
    $('#gar-list').innerHTML = lista.map((g) => `
      <button class="item tap" data-act="garantia" data-id="${h(g.id)}">
        <span>
          <b>${h(g.producto)}</b><span class="tag ${COLOR_GAR[g.estado] || ''}">${h(g.estado)}</span>
          <small>${h(g.problema)}</small>
          <small>👤 ${h(g.cliente)}${g.contacto ? ' · ' + h(g.contacto) : ''}</small>
          <small>Recibió ${h(g.cargo)} · ${h(fCuando(g.fecha, g.hora))} · act. ${h(fStamp(g.actualizado))}</small>
        </span>
        ${thumb(g.foto, 200) ? `<img class="mini" src="${h(thumb(g.foto, 200))}" alt="" loading="lazy" onerror="this.remove()">` : ''}
      </button>`).join('') || `<div class="vacio">${gar.filtro === 'abiertas' ? 'No hay garantías abiertas 👌' : 'Nada cerrado en los últimos 30 días.'}</div>`;
  }
  async function enviarGarantia(e) {
    e.preventDefault();
    const f = e.target;
    const d = { producto: f.producto.value.trim(), problema: f.problema.value.trim(), cliente: f.cliente.value.trim(), contacto: f.contacto.value.trim(), notas: f.notas.value.trim(), foto: gar.foto || '' };
    if (!d.producto) return toast('Falta el producto', 'err');
    if (!d.problema) return toast('Falta qué tiene', 'err');
    if (!d.cliente) return toast('Falta el nombre del cliente', 'err');
    const btn = $('#gar-ok');
    btn.disabled = true;
    btn.textContent = 'Guardando…';
    const v = vista;
    try {
      const j = await api('garantiaNueva', conResp(d));
      if (v !== vista) return;
      gar.items = j.items;
      f.reset(); gar.foto = null; fotoUnica('#gar-foto', gar, '📷 Foto del producto (opcional)');
      ACC['gar-form']();
      ACC['gar-filtro']({ dataset: { f: 'abiertas' } });
      toast('Garantía cargada 👌', 'ok');
    } catch (err) { toast(err.message, 'err'); }
    finally { if (v === vista) { btn.disabled = false; btn.textContent = 'Guardar garantía'; } }
  }
  ACC.garantia = async (b) => {
    const g = gar.items.find((x) => x.id === b.dataset.id);
    if (!g) return;
    const tel = String(g.contacto || '').replace(/[^\d+]/g, '');
    const extra = `
      ${tel ? `<a class="btn small" href="tel:${h(tel)}" style="margin-bottom:10px">📞 Llamar a ${h(g.cliente)}</a>` : ''}
      ${thumb(g.foto) ? `<a href="${h(g.foto)}" target="_blank" rel="noopener"><img class="foto-grande" src="${h(thumb(g.foto))}" alt="Foto"></a>` : ''}
      <div class="hist"><b>Historial</b><pre>${h(g.historial)}</pre></div>
      <p class="lbl" style="margin:12px 0 6px">Cambiar estado a:</p>`;
    const ops = ESTADOS_GAR.filter((x) => x !== g.estado).map((x) => ({ v: x, t: x, cls: x === 'Listo para retirar' ? 'primary' : '' }));
    const estado = await opciones(g.producto, `${g.cliente} · ${g.estado} · lo cambia: ${respActual()}`, ops, extra);
    if (!estado) return;
    const nota = window.prompt(`Nota para "${estado}" (opcional):`, '');
    if (nota === null) return;
    const v = vista;
    try {
      const j = await api('garantiaEstado', conResp({ id: g.id, estado, nota }));
      if (v !== vista) return;
      gar.items = j.items;
      pintarGarantias();
      toast(`Ahora: ${estado}`, 'ok');
    } catch (e) { toast(e.message, 'err'); }
  };

  /* ================= GRABACIÓN ================= */

  let grab = { pedidos: [], hoy: '' };

  function vGrabacion() {
    grab = { pedidos: [], hoy: '' };
    pantalla('Grabación', `
      ${esAdmin()
        ? '<button class="btn primary" data-act="ir" data-to="grab-nuevo">＋ Nuevo pedido de contenido</button>'
        : `${AVISO}<div class="nota">🎥 Antes de tildar: mirá el video <b>con volumen</b> y fijate que coincida con la referencia. Mandalo al grupo por WhatsApp en <b>HD</b>.</div>`}
      <div id="grab-list" class="list" style="margin-top:14px">${cargando}</div>`);
    cargar('grabaciones', {}, '#grab-list', (j) => { grab.pedidos = j.pedidos; grab.hoy = j.hoy; pintarGrabacion(); });
  }

  function pintarGrabacion() {
    const abiertos = grab.pedidos.filter((p) => p.estado !== 'Cerrado');
    const cerrados = grab.pedidos.filter((p) => p.estado === 'Cerrado');
    const card = (p) => {
      const hechas = p.tareas.filter((t) => t.hecha).length;
      const vencido = p.estado !== 'Cerrado' && p.para < grab.hoy && hechas < p.tareas.length;
      const pronto = !vencido && p.para <= sumarDias(grab.hoy, 2);
      const tagPara = `<span class="tag ${vencido ? 'bad' : pronto ? 'warn' : 'mas'}">${vencido ? 'Vencido · ' : 'Para el '}${fFecha(p.para)}</span>`;
      const tareas = p.tareas.map((t) => {
        const mia = t.responsable === S.nombre;
        const tarde = t.hecha && String(t.hecha).slice(0, 10) > p.para;
        let sub, accion = '';
        if (t.hecha) sub = `✓ ${t.hechaPor === S.nombre ? 'Vos' : h(t.hechaPor)} · ${h(fStamp(t.hecha))} ${tarde ? '<span class="tag bad">tarde</span>' : '<span class="tag ok">a tiempo</span>'}`;
        else if (t.responsable) sub = mia ? 'Es tuya' : `La tiene ${h(t.responsable)}`;
        else sub = 'Sin asignar';
        if (!t.hecha && p.estado !== 'Cerrado' && !esAdmin()) {
          if (!t.responsable) accion = `<button class="btn small" data-act="g-tomar" data-id="${h(t.id)}">Me la quedo</button>`;
          else if (mia) accion = `<button class="btn small ghost" data-act="g-soltar" data-id="${h(t.id)}">Soltar</button>`;
        }
        const puedeTildar = p.estado !== 'Cerrado' && (esAdmin() || !t.responsable || mia || (t.hecha && t.hechaPor === S.nombre));
        return `<div class="gt ${t.hecha ? 'done' : ''}">
          <button class="chk" data-act="g-hecha" data-id="${h(t.id)}" ${puedeTildar ? '' : 'disabled'} aria-label="Tildar">${t.hecha ? '✓' : ''}</button>
          <span class="gt-tx"><b>${h(t.texto)}</b><small>${sub}</small></span>
          ${accion}
        </div>`;
      }).join('');
      const admin = esAdmin() ? `<div class="ped-admin">
          <button class="btn small" data-act="g-cerrar" data-id="${h(p.id)}" data-c="${p.estado === 'Cerrado' ? '0' : '1'}">${p.estado === 'Cerrado' ? '↩️ Reabrir' : '✔️ Cerrar pedido'}</button>
          <button class="btn small peligro" data-act="g-borrar" data-id="${h(p.id)}">🗑️ Borrar</button>
        </div>` : '';
      return `<div class="card ped ${vencido ? 'vencido' : ''}">
        <div class="ped-h"><b>${h(p.titulo)}</b>${tagPara}</div>
        ${p.descripcion ? `<p class="pre">${textoConLinks(p.descripcion)}</p>` : ''}
        ${linksHTML(p.links)}
        ${fotosHTML(p.fotos)}
        <div class="prog" style="margin:12px 0 6px"><div class="prog-t">${hechas} de ${p.tareas.length} tareas</div>
          <div class="bar"><i style="width:${p.tareas.length ? (hechas / p.tareas.length) * 100 : 0}%"></i></div></div>
        <div class="gts">${tareas}</div>
        ${admin}
      </div>`;
    };
    $('#grab-list').innerHTML =
      (abiertos.map(card).join('') || '<div class="vacio">No hay pedidos de grabación por ahora 🎬</div>') +
      (cerrados.length ? `<details class="acc"><summary>Terminados (${cerrados.length})</summary><div class="list">${cerrados.map(card).join('')}</div></details>` : '');
  }

  async function accionGrab(action, data) {
    const v = vista;
    try {
      const j = await api(action, data);
      if (v !== vista) return;
      grab.pedidos = j.pedidos; grab.hoy = j.hoy;
      pintarGrabacion();
    } catch (e) { toast(e.message, 'err'); }
  }
  const tareaPorId = (id) => { for (const p of grab.pedidos) for (const t of p.tareas) if (t.id === id) return t; return null; };
  ACC['g-tomar'] = (b) => accionGrab('grabTomar', { id: b.dataset.id, tomar: true });
  ACC['g-soltar'] = (b) => accionGrab('grabTomar', { id: b.dataset.id, tomar: false });
  ACC['g-hecha'] = (b) => {
    const t = tareaPorId(b.dataset.id);
    if (!t) return;
    if (t.hecha && !window.confirm('¿Destildar esta tarea?')) return;
    accionGrab('grabHecha', { id: t.id, hecha: !t.hecha });
  };
  ACC['g-cerrar'] = (b) => accionGrab('grabCerrar', { id: b.dataset.id, cerrar: b.dataset.c === '1' });
  ACC['g-borrar'] = (b) => { if (window.confirm('¿Borrar el pedido y sus tareas?')) accionGrab('grabBorrar', { id: b.dataset.id }); };

  let gn = { fotos: [] };
  function vGrabNuevo() {
    gn = { fotos: [] };
    pantalla('Nuevo pedido', `
      <form class="card form" id="gn-form" autocomplete="off" novalidate>
        <label>Título <input type="text" name="titulo" placeholder="Ej: Reel fundas navideñas" maxlength="120"></label>
        <label>Qué hay que hacer <textarea name="descripcion" rows="3" placeholder="Ej: Mostrar las fundas nuevas en la vidriera, con buena luz." maxlength="2000"></textarea></label>
        <label>Para cuándo <input type="date" name="para" value="${sumarDias(ahoraAR().fecha, 3)}" min="${ahoraAR().fecha}"></label>
        <label>Links de referencia <textarea name="links" rows="3" placeholder="Un link por renglón. Podés ponerle nombre:&#10;Reel de ejemplo | https://instagram.com/..."></textarea></label>
        <div class="lbl">Fotos de referencia (hasta 6)</div>
        <div id="gn-fotos"></div>
        <label>Tareas (una por renglón) <textarea name="tareas" rows="4">Video 1\nVideo 2\nFotos de apoyo</textarea></label>
        <p class="hint">Los chicos se las reparten con "Me la quedo" y las tildan cuando están.</p>
        <button class="btn primary" type="submit" id="gn-ok">Publicar pedido</button>
      </form>`);
    $('#gn-form [name=tareas]').value = 'Video 1\nVideo 2\nFotos de apoyo';
    pintarFotosGN();
    $('#gn-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const d = { titulo: f.titulo.value.trim(), descripcion: f.descripcion.value.trim(), para: f.para.value, links: f.links.value, tareas: f.tareas.value.split('\n').map((x) => x.trim()).filter(Boolean), fotos: gn.fotos };
      if (!d.titulo) return toast('Falta el título', 'err');
      if (!d.para) return toast('Falta para cuándo', 'err');
      if (!d.tareas.length) return toast('Agregá al menos una tarea', 'err');
      const btn = $('#gn-ok');
      btn.disabled = true;
      btn.textContent = gn.fotos.length ? 'Subiendo fotos…' : 'Publicando…';
      try {
        await api('grabNuevo', d);
        toast('Pedido publicado 🎬', 'ok');
        location.replace('#grabacion');
      } catch (err) {
        toast(err.message, 'err');
        btn.disabled = false; btn.textContent = 'Publicar pedido';
      }
    });
  }
  function pintarFotosGN() {
    const slot = $('#gn-fotos');
    slot.innerHTML = `<div class="fotos">${gn.fotos.map((f, i) => `<span class="fp"><img src="${f}" alt=""><button type="button" data-i="${i}" aria-label="Quitar">✕</button></span>`).join('')}</div>
      ${gn.fotos.length < 6 ? '<label class="foto-btn">📷 Agregar fotos<input type="file" accept="image/*" multiple hidden></label>' : ''}`;
    $$('.fp button', slot).forEach((b) => { b.onclick = () => { gn.fotos.splice(Number(b.dataset.i), 1); pintarFotosGN(); }; });
    const inp = $('input', slot);
    if (inp) inp.onchange = async (e) => {
      for (const f of Array.from(e.target.files || []).slice(0, 6 - gn.fotos.length)) {
        try { gn.fotos.push(await achicarFoto(f)); } catch (err) { toast(err.message, 'err'); }
      }
      pintarFotosGN();
    };
  }

  /* ================= NOVEDADES ================= */

  function vNovedades() {
    pantalla('Novedades', `
      ${esAdmin() ? `
        <form class="card form" id="nov-form" autocomplete="off" novalidate>
          <label>Título <input type="text" name="titulo" placeholder="Ej: Links para esta semana" maxlength="120"></label>
          <label>Texto <textarea name="texto" rows="3" maxlength="2000" placeholder="Lo que les quieras contar"></textarea></label>
          <label>Links <textarea name="links" rows="3" placeholder="Un link por renglón. Podés ponerle nombre:&#10;Promo navidad | https://..."></textarea></label>
          <button class="btn primary" type="submit" id="nov-ok">Publicar</button>
        </form>
        <button class="btn" data-act="ir" data-to="a-guiones" style="margin-top:12px">🎞️ Guiones: cargar y publicar</button>
        <div class="sec"><h2>Publicadas</h2></div>` : `
        <div class="sec"><h2 id="gui-h">🎬 Guiones para grabar</h2></div>
        <div class="list" id="gui-list">${cargando}</div>
        <div class="sec"><h2>📣 Avisos</h2></div>`}
      <div class="list" id="nov-list">${cargando}</div>`);
    if (!esAdmin()) {
      const v = vista;
      api('guiones').then((j) => {
        if (v !== vista) return;
        gs.items = j.items; gs.hoy = j.hoy; pintarGuionesEquipo();
      }).catch((e) => {
        if (v !== vista) return;
        // Si el servidor todavía no tiene guiones (Apps Script sin actualizar), la sección no se muestra
        if (/desconocida/i.test(e.message)) { $$('#gui-h, #gui-list').forEach((x) => x.closest('.sec') ? x.closest('.sec').remove() : x.remove()); return; }
        if ($('#gui-list')) $('#gui-list').innerHTML = errorHTML(e);
      });
    }
    if (esAdmin()) {
      $('#nov-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const d = { titulo: f.titulo.value.trim(), texto: f.texto.value.trim(), links: f.links.value };
        if (!d.titulo) return toast('Falta el título', 'err');
        const btn = $('#nov-ok');
        btn.disabled = true;
        try {
          const j = await api('novedadNueva', d);
          f.reset();
          pintarNovedades(j.items);
          toast('Publicado 📣', 'ok');
        } catch (err) { toast(err.message, 'err'); }
        btn.disabled = false;
      });
    }
    cargar('novedades', {}, '#nov-list', (j) => pintarNovedades(j.items));
  }
  function pintarNovedades(items) {
    const vistas = vistasNovedades();
    $('#nov-list').innerHTML = items.map((n) => `
      <div class="card nov ${!esAdmin() && (n.fecha + ' ' + n.hora) > vistas ? 'nueva' : ''}">
        <div class="ped-h"><b>${h(n.titulo)}</b><small>${h(fCuando(n.fecha, n.hora))}</small></div>
        ${n.texto ? `<p class="pre">${textoConLinks(n.texto)}</p>` : ''}
        ${linksHTML(n.links)}
        ${esAdmin() ? `<button class="link peligro-txt" data-act="nov-borrar" data-id="${h(n.id)}">Borrar</button>` : ''}
      </div>`).join('') || '<div class="vacio">Todavía no hay novedades.</div>';
    if (!esAdmin() && items.length) save('mp_nov_' + S.nombre, items.map((n) => n.fecha + ' ' + n.hora).sort().pop());
  }
  ACC['nov-borrar'] = async (b) => {
    if (!window.confirm('¿Borrar esta novedad?')) return;
    try { const j = await api('novedadBorrar', { id: b.dataset.id }); pintarNovedades(j.items); toast('Borrada', 'ok'); }
    catch (e) { toast(e.message, 'err'); }
  };

  /* ================= GUIONES ================= */
  /*
   * Santino carga un documento (.md, .txt, .docx o texto pegado). Cada guion empieza en un título "###"
   * y llega hasta el próximo título. Lo que está antes del primer "###" o bajo un "##" se ignora.
   * Se guardan como borrador; publicados los ven los chicos en Novedades.
   */

  let gs = { items: [], hoy: '', sel: new Set() };
  let guionSel = load('mp_guion_sel');
  let carga = null; // { guiones: [{ titulo, contenido }] } mientras Santino revisa lo detectado

  const limpiarTitulo = (t) => String(t).replace(/\s+#+\s*$/, '').replace(/\*\*|__/g, '').trim();

  /** Separa el documento en guiones: [{ titulo, contenido }] */
  function separarGuiones(texto) {
    const out = [];
    let act = null;
    String(texto || '').replace(/\r\n?/g, '\n').split('\n').forEach((l) => {
      const m = /^\s{0,3}(#{1,3})\s+(.*)$/.exec(l);
      if (m) {
        if (act) out.push(act);
        act = m[1].length === 3 ? { titulo: limpiarTitulo(m[2]), lineas: [] } : null;
        return;
      }
      if (act) act.lineas.push(l);
    });
    if (act) out.push(act);
    return out.filter((g) => g.titulo).map((g) => ({ titulo: g.titulo, contenido: g.lineas.join('\n').trim() }));
  }

  /* ---- .docx → markdown (el .docx es un zip; se lee word/document.xml) ---- */

  async function inflar(datos) {
    const s = new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  async function leerDocx(file) {
    if (!('DecompressionStream' in window)) throw new Error('Este celu no puede abrir .docx. Abrí el documento, copiá todo el texto y pegalo abajo.');
    const buf = new Uint8Array(await file.arrayBuffer());
    const dv = new DataView(buf.buffer);
    let fin = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { fin = i; break; }
    if (fin < 0) throw new Error('No pude leer el .docx. Probá pegando el texto.');
    let p = dv.getUint32(fin + 16, true);
    const total = dv.getUint16(fin + 10, true);
    const dec = new TextDecoder();
    for (let k = 0; k < total; k++) {
      const metodo = dv.getUint16(p + 10, true), comp = dv.getUint32(p + 20, true);
      const ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true);
      const off = dv.getUint32(p + 42, true);
      if (dec.decode(buf.subarray(p + 46, p + 46 + ln)) === 'word/document.xml') {
        const ini = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
        const datos = buf.subarray(ini, ini + comp);
        return docxAMarkdown(dec.decode(metodo === 0 ? datos : await inflar(datos)));
      }
      p += 46 + ln + le + lc;
    }
    throw new Error('El .docx no tiene texto. Probá pegando el texto.');
  }
  function docxAMarkdown(xml) {
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const hijos = (el, n) => Array.from(el.childNodes).filter((x) => x.localName === n);
    const val = (el) => (el ? el.getAttributeNS(W, 'val') || el.getAttribute('w:val') || '' : '');
    const negrita = (r) => {
      const rp = hijos(r, 'rPr')[0];
      const b = rp && hijos(rp, 'b')[0];
      return !!b && !['0', 'false'].includes(val(b));
    };
    function textoParrafo(pEl) {
      const partes = [];
      const recorrer = (el) => Array.from(el.childNodes).forEach((n) => {
        if (n.localName === 'r') {
          let t = '';
          Array.from(n.childNodes).forEach((x) => {
            if (x.localName === 't') t += x.textContent;
            else if (x.localName === 'tab') t += ' ';
            else if (x.localName === 'br') t += '\n';
          });
          if (t) partes.push({ t, b: negrita(n) });
        } else if (['hyperlink', 'ins', 'smartTag', 'sdt', 'sdtContent', 'fldSimple'].includes(n.localName)) recorrer(n);
      });
      recorrer(pEl);
      const juntas = [];
      partes.forEach((x) => { const u = juntas[juntas.length - 1]; if (u && u.b === x.b) u.t += x.t; else juntas.push({ ...x }); });
      return juntas.map((x) => (x.b && x.t.trim() ? x.t.replace(/^(\s*)(.*?)(\s*)$/s, '$1**$2**$3') : x.t)).join('');
    }
    function parrafo(pEl) {
      const pPr = hijos(pEl, 'pPr')[0];
      const estilo = val(pPr && hijos(pPr, 'pStyle')[0]);
      const lista = (pPr && hijos(pPr, 'numPr').length) || /list|lista|vi[ñn]eta/i.test(estilo);
      let t = textoParrafo(pEl);
      const nivel = /(?:heading|t[íi]?tulo)\s*(\d)/i.exec(estilo);
      if (nivel && t.trim() && !/^#/.test(t)) return '#'.repeat(Math.min(6, Number(nivel[1]))) + ' ' + t.replace(/\*\*/g, '').trim();
      if (/^title$/i.test(estilo) && t.trim()) return '# ' + t.replace(/\*\*/g, '').trim();
      if (lista && t.trim()) t = '- ' + t.trim();
      return t;
    }
    function tabla(tbl) {
      const filasT = hijos(tbl, 'tr').map((tr) => hijos(tr, 'tc').map((tc) => hijos(tc, 'p').map(textoParrafo).filter((x) => x.trim()).join(' <br> ').replace(/\|/g, '/').replace(/\n/g, ' <br> ')));
      if (!filasT.length) return '';
      const linea = (c) => '| ' + c.join(' | ') + ' |';
      return [linea(filasT[0]), linea(filasT[0].map(() => '---'))].concat(filasT.slice(1).map(linea)).join('\n');
    }
    const body = doc.getElementsByTagNameNS(W, 'body')[0];
    if (!body) throw new Error('No pude leer el .docx. Probá pegando el texto.');
    const bloques = [];
    Array.from(body.childNodes).forEach((n) => {
      if (n.localName === 'p') bloques.push(parrafo(n));
      else if (n.localName === 'tbl') bloques.push(tabla(n));
      else if (n.localName === 'sdt') Array.from(n.getElementsByTagNameNS(W, 'p')).forEach((p) => bloques.push(parrafo(p)));
    });
    return bloques.join('\n\n').replace(/\n{3,}/g, '\n\n');
  }

  /* ---- markdown del guion → HTML para el celu (la tabla se muestra como tarjetas, una por toma) ---- */

  function enLinea(t) {
    return textoConLinks(t)
      .replace(/&lt;br\s*\/?&gt;/gi, '<br>')
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=[\s).,;:!?]|$)/g, '$1<i>$2</i>');
  }
  const celdas = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  function tablaHTML(lineas) {
    const filasT = lineas.filter((l) => !/^\|?\s*:?-{2,}/.test(l.trim())).map(celdas);
    if (!filasT.length) return '';
    const [cab, ...cuerpo] = filasT;
    if (!cuerpo.length) return `<p>${cab.map(enLinea).join(' · ')}</p>`;
    return `<div class="g-filas">${cuerpo.map((f, i) => `
      <div class="g-fila">
        <div class="g-n">${h(cab[0] || 'Toma')} ${i + 1}</div>
        <div class="g-frase">${enLinea(f[0] || '')}</div>
        ${cab.slice(1).map((c, j) => (f[j + 1] ? `<div class="g-campo"><span>${h(c)}</span>${enLinea(f[j + 1])}</div>` : '')).join('')}
      </div>`).join('')}</div>`;
  }
  function guionHTML(md) {
    const lineas = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let par = [], lista = null, tabla = [];
    const cerrarPar = () => { if (par.length) out.push(`<p>${par.map(enLinea).join('<br>')}</p>`); par = []; };
    const cerrarLista = () => { if (lista) out.push(`<${lista.tipo}>${lista.items.map((x) => `<li>${enLinea(x)}</li>`).join('')}</${lista.tipo}>`); lista = null; };
    const cerrarTabla = () => { if (tabla.length) out.push(tablaHTML(tabla)); tabla = []; };
    lineas.forEach((l) => {
      const t = l.trim();
      if (t.startsWith('|')) { cerrarPar(); cerrarLista(); tabla.push(t); return; }
      cerrarTabla();
      if (!t) { cerrarPar(); return; }
      let m;
      if ((m = /^#{1,6}\s+(.*)$/.exec(t))) { cerrarPar(); cerrarLista(); out.push(`<h4>${enLinea(m[1].replace(/\s+#+$/, ''))}</h4>`); return; }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) { cerrarPar(); cerrarLista(); out.push('<hr>'); return; }
      if ((m = /^([-*•]|\d+[.)])\s+(.*)$/.exec(t))) {
        cerrarPar();
        const tipo = /\d/.test(m[1]) ? 'ol' : 'ul';
        if (lista && lista.tipo !== tipo) cerrarLista();
        if (!lista) lista = { tipo, items: [] };
        lista.items.push(m[2]);
        return;
      }
      cerrarLista();
      par.push(t);
    });
    cerrarTabla(); cerrarPar(); cerrarLista();
    return `<div class="g-md">${out.join('') || '<p class="hint">Este guion no tiene texto.</p>'}</div>`;
  }

  /* ---- etiquetas de fechas y estado ---- */

  function tagsGuion(g, hoy) {
    const t = [];
    if (esAdmin() && g.estado === 'borrador') t.push('<span class="tag gris">Borrador</span>');
    if (g.estado === 'grabado') t.push(`<span class="tag ok">✓ Grabado${g.grabadoPor ? ' por ' + (g.grabadoPor === S.nombre ? 'vos' : h(g.grabadoPor)) : ''}</span>`);
    else if (esAdmin() && g.estado === 'publicado') t.push('<span class="tag mas">Publicado</span>');
    if (!esAdmin() && !g.visto) t.push('<span class="tag bad">Nuevo</span>');
    if (g.grabar && g.estado !== 'grabado') t.push(`<span class="tag ${g.grabar < hoy ? 'bad' : g.grabar <= sumarDias(hoy, 2) ? 'warn' : 'mas'}">🎥 Grabar antes del ${fFecha(g.grabar)}</span>`);
    if (g.subir) t.push(`<span class="tag gris">📲 Sale el ${fFecha(g.subir)}</span>`);
    return t.join('');
  }

  function filaGuionHTML(g, hoy, conCheck) {
    const nuevo = !esAdmin() && !g.visto;
    const sub = esAdmin()
      ? (g.estado === 'borrador' ? 'Sin publicar' : `Publicado ${fStamp(g.publicado)}`) + (g.vistoPor && g.vistoPor.length ? ` · lo vieron ${g.vistoPor.length}` : '')
      : (g.publicado ? `Publicado ${fStamp(g.publicado)}` : '');
    return `<div class="card gl ${nuevo ? 'nuevo' : ''} ${g.estado === 'grabado' ? 'grabado' : ''}">
      ${conCheck ? `<label class="gsel" aria-label="Elegir"><input type="checkbox" data-gsel="${h(g.id)}" ${gs.sel.has(g.id) ? 'checked' : ''}></label>` : ''}
      <button class="gl-b" data-act="guion-abrir" data-id="${h(g.id)}">
        ${nuevo ? '<i class="punto" aria-label="Nuevo"></i>' : ''}
        <span class="gl-tx"><b>${h(g.titulo)}</b>${sub ? `<small>${h(sub)}</small>` : ''}<span class="g-tags">${tagsGuion(g, hoy)}</span></span>
        <span class="flecha" aria-hidden="true">›</span>
      </button>
    </div>`;
  }

  ACC['guion-abrir'] = (b) => { guionSel = b.dataset.id; save('mp_guion_sel', guionSel); ir('guion'); };

  /* ---- lista para los chicos (dentro de Novedades) ---- */

  function pintarGuionesEquipo() {
    const el = $('#gui-list');
    if (!el) return;
    const n = gs.items.filter((g) => !g.visto).length;
    const hdr = $('#gui-h');
    if (hdr) hdr.innerHTML = `🎬 Guiones para grabar ${n ? `<span class="tag bad">${plural(n, 'nuevo')}</span>` : ''}`;
    el.innerHTML = gs.items.map((g) => filaGuionHTML(g, gs.hoy, false)).join('')
      || '<div class="vacio">Todavía no hay guiones publicados.</div>';
  }

  /* ---- guion completo (chicos y Santino) ---- */

  function vGuion() {
    pantalla('Guion', `<div id="g1">${cargando}</div>`);
    const abrir = (g) => {
      pintarGuion(g);
      if (!esAdmin() && !g.visto) {
        g.visto = true;
        api('guionVisto', { id: g.id }).catch(() => {});
      }
    };
    const desdeCache = guionActual();
    if (desdeCache) return abrir(desdeCache);
    cargar('guiones', {}, '#g1', (j) => {
      gs.items = j.items; gs.hoy = j.hoy;
      const g = guionActual();
      if (!g) { $('#g1').innerHTML = '<div class="vacio">Este guion ya no está publicado.</div>'; return; }
      abrir(g);
    });
  }

  function pintarGuion(g) {
    const hoy = gs.hoy || ahoraAR().fecha;
    let acciones = '';
    if (!esAdmin()) {
      acciones = g.estado === 'grabado'
        ? `<div class="banner">✓ Grabado por ${g.grabadoPor === S.nombre ? 'vos' : h(g.grabadoPor)} · ${h(fStamp(g.grabadoEn))}</div>
           ${[S.nombre, respActual()].includes(g.grabadoPor) ? `<button class="link" data-act="guion-grab" data-v="0">Me equivoqué, todavía no lo grabé</button>` : ''}`
        : `${selResp()}<button class="btn primary grande" data-act="guion-grab" data-v="1">🎥 Ya lo grabé</button>`;
    } else {
      const vistos = (g.vistoPor || []).map((v) => `${h(v.nombre)} <small>${h(fStamp(v.cuando))}</small>`);
      acciones = `
        <div class="card form g-admin">
          ${g.estado === 'grabado'
            ? `<div class="banner">✓ Grabado por ${h(g.grabadoPor)} · ${h(fStamp(g.grabadoEn))}</div><button class="btn small" data-act="guion-grab" data-v="0">↩️ Marcar como no grabado</button>`
            : ''}
          <div class="dos">
            <label>Grabar antes del <input type="date" id="g-grabar" value="${h(g.grabar)}"></label>
            <label>Para subir el día <input type="date" id="g-subir" value="${h(g.subir)}"></label>
          </div>
          <button class="btn small" data-act="guion-fechas">💾 Guardar fechas</button>
          ${g.estado === 'borrador'
            ? '<button class="btn primary" data-act="guion-pub" data-v="1">📣 Publicar para el equipo</button>'
            : `<p class="hint">Publicado ${h(fStamp(g.publicado))}</p><button class="btn" data-act="guion-pub" data-v="0">🙈 Despublicar</button>`}
          ${g.estado !== 'borrador' ? `<div class="lbl">👀 Lo vieron (${vistos.length})</div><p class="vistos">${vistos.join(' · ') || 'Nadie todavía'}</p>` : ''}
          <button class="link peligro-txt" data-act="guion-borrar">🗑️ Borrar este guion</button>
        </div>`;
    }
    $('#g1').innerHTML = `
      <article class="guion">
        <h2 class="g-tit">${h(g.titulo)}</h2>
        <div class="g-tags">${tagsGuion(Object.assign({}, g, { visto: true }), hoy)}</div>
        ${guionHTML(g.contenido)}
      </article>
      ${acciones}`;
  }

  async function accionGuion(action, data, ok) {
    try {
      const j = await api(action, data);
      gs.items = j.items; gs.hoy = j.hoy;
      if (ok) toast(ok, 'ok');
      return j;
    } catch (e) { toast(e.message, 'err'); return null; }
  }
  const guionActual = () => gs.items.find((x) => x.id === guionSel);

  ACC['guion-grab'] = async (b) => {
    const g = guionActual();
    if (!g) return;
    const grabado = b.dataset.v === '1';
    if (!grabado && !window.confirm('¿Desmarcar "ya lo grabé"?')) return;
    b.disabled = true;
    const v = vista;
    const j = await accionGuion('guionGrabado', conResp({ id: g.id, grabado }), grabado ? '¡Bien! Quedó marcado como grabado 🎬' : 'Desmarcado');
    if (v !== vista) return;
    const n = j && j.items.find((x) => x.id === g.id);
    if (n) pintarGuion(Object.assign(n, { visto: true })); else b.disabled = false;
  };
  ACC['guion-fechas'] = async () => {
    const g = guionActual();
    if (!g) return;
    const v = vista;
    const j = await accionGuion('guionFechas', { id: g.id, grabar: $('#g-grabar').value, subir: $('#g-subir').value }, 'Fechas guardadas');
    if (j && v === vista) pintarGuion(guionActual());
  };
  ACC['guion-pub'] = async (b) => {
    const g = guionActual();
    if (!g) return;
    const publicar = b.dataset.v === '1';
    if (!publicar && !window.confirm('¿Despublicar? El equipo deja de verlo.')) return;
    const v = vista;
    const j = await accionGuion('guionesPublicar', { ids: [g.id], publicar }, publicar ? 'Publicado para el equipo 📣' : 'Despublicado');
    if (j && v === vista) pintarGuion(guionActual());
  };
  ACC['guion-borrar'] = async () => {
    const g = guionActual();
    if (!g || !window.confirm(`¿Borrar "${g.titulo}"? No se puede deshacer.`)) return;
    const j = await accionGuion('guionBorrar', { id: g.id }, 'Guion borrado');
    if (j) ir('a-guiones');
  };

  /* ---- Santino: lista con selección para publicar ---- */

  function vAGuiones() {
    gs.sel = new Set();
    pantalla('Guiones', `
      <button class="btn primary" data-act="ir" data-to="a-guion-cargar">📄 Cargar documento</button>
      <div id="ag">${cargando}</div>`, { extra: '<button class="ico" data-act="reintentar" aria-label="Actualizar">↻</button>' });
    cargar('guiones', {}, '#ag', (j) => { gs.items = j.items; gs.hoy = j.hoy; pintarAGuiones(); })
      .then((j) => { if (!j && $('#ag') && /desconocida/i.test($('#ag').textContent)) $('#ag').insertAdjacentHTML('afterbegin', '<div class="nota" style="margin-top:14px">⚠️ Falta subir el Apps Script nuevo (clasp push + update-deployment). Hasta entonces los guiones no se pueden guardar.</div>'); });
  }

  function pintarAGuiones() {
    const el = $('#ag');
    if (!el) return;
    gs.sel = new Set([...gs.sel].filter((id) => gs.items.some((g) => g.id === id)));
    const borr = gs.items.filter((g) => g.estado === 'borrador');
    const pub = gs.items.filter((g) => g.estado !== 'borrador');
    const selB = borr.filter((g) => gs.sel.has(g.id)).length;
    const selP = pub.filter((g) => gs.sel.has(g.id)).length;
    const grupo = (titulo, lista, vacio) => `
      <div class="sec"><h2>${titulo} <span>(${lista.length})</span></h2>
        ${lista.length ? `<button class="chip-btn" data-act="gsel-todos" data-e="${titulo === 'Borradores' ? 'b' : 'p'}">Tildar todos</button>` : ''}</div>
      <div class="list">${lista.map((g) => filaGuionHTML(g, gs.hoy, true)).join('') || `<div class="vacio">${vacio}</div>`}</div>`;
    el.innerHTML = `
      ${grupo('Borradores', borr, 'No hay borradores. Cargá un documento.')}
      ${grupo('Publicados', pub, 'Todavía no publicaste ninguno.')}
      ${gs.sel.size ? `<div class="acciones-fijas">
        ${selB ? `<button class="btn primary" data-act="gsel-pub" data-v="1">📣 Publicar para el equipo (${selB})</button>` : ''}
        ${selP ? `<button class="btn" data-act="gsel-pub" data-v="0">🙈 Despublicar (${selP})</button>` : ''}
      </div>` : ''}`;
  }
  document.addEventListener('change', (e) => {
    if (!e.target.matches('[data-gsel]')) return;
    const id = e.target.dataset.gsel;
    if (e.target.checked) gs.sel.add(id); else gs.sel.delete(id);
    pintarAGuiones();
  });
  ACC['gsel-todos'] = (b) => {
    const lista = gs.items.filter((g) => (b.dataset.e === 'b') === (g.estado === 'borrador'));
    const todos = lista.every((g) => gs.sel.has(g.id));
    lista.forEach((g) => (todos ? gs.sel.delete(g.id) : gs.sel.add(g.id)));
    pintarAGuiones();
  };
  ACC['gsel-pub'] = async (b) => {
    const publicar = b.dataset.v === '1';
    const ids = gs.items.filter((g) => gs.sel.has(g.id) && (publicar ? g.estado === 'borrador' : g.estado !== 'borrador')).map((g) => g.id);
    if (!ids.length) return;
    if (!publicar && !window.confirm(`¿Despublicar ${plural(ids.length, 'guion', 'guiones')}? El equipo deja de verlos.`)) return;
    $$('[data-act="gsel-pub"]').forEach((x) => { x.disabled = true; });
    const v = vista;
    const j = await accionGuion('guionesPublicar', { ids, publicar }, publicar ? `${plural(ids.length, 'guion publicado', 'guiones publicados')} 📣` : 'Despublicado');
    if (v !== vista) return;
    if (j) gs.sel = new Set();
    pintarAGuiones();
  };

  /* ---- Santino: cargar documento y revisar lo detectado ---- */

  function vAGuionCargar() {
    if (carga && carga.guiones.length) return pintarRevision();
    carga = null;
    pantalla('Cargar documento', `
      <div class="nota">Cada guion empieza en un título con <b>###</b> (por ejemplo <b>### 1. La tarjeta de descuento (20 s)</b>) y llega hasta el próximo título. Lo que está antes del primer ### o bajo títulos ## no se toma.</div>
      <form class="card form" id="gc-form" style="margin-top:14px" novalidate>
        <label class="foto-btn">📄 Elegir archivo (.md, .txt o .docx)<input type="file" id="gc-file" accept=".md,.markdown,.txt,.docx,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden></label>
        <p class="hint" id="gc-nombre"></p>
        <label>O pegá el texto acá <textarea name="texto" rows="8" placeholder="### 1. Título del guion&#10;| Frase | Qué mostrar | Duda que deja |&#10;|---|---|---|&#10;| ... | ... | ... |"></textarea></label>
        <button class="btn primary" type="submit" id="gc-ok">Separar en guiones</button>
      </form>`);
    $('#gc-file').onchange = async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      if (f.size > 5 * 1024 * 1024) return toast('El archivo es muy pesado (máx. 5 MB)', 'err');
      $('#gc-nombre').textContent = 'Leyendo ' + f.name + '…';
      try {
        const texto = /\.docx$/i.test(f.name) ? await leerDocx(f) : await f.text();
        $('#gc-form [name=texto]').value = texto;
        $('#gc-nombre').textContent = '✓ ' + f.name + ' — revisá abajo y tocá "Separar en guiones"';
      } catch (err) {
        $('#gc-nombre').textContent = '';
        toast(err.message, 'err');
      }
    };
    $('#gc-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const texto = e.target.texto.value;
      if (!texto.trim()) return toast('Elegí un archivo o pegá el texto', 'err');
      const guiones = separarGuiones(texto);
      if (!guiones.length) return toast('No encontré guiones. Cada uno tiene que empezar con "### ".', 'err');
      carga = { guiones };
      pintarRevision();
    });
  }

  function pintarRevision() {
    const n = carga.guiones.length;
    pantalla('Revisar guiones', `
      <div class="nota">Encontré <b>${plural(n, 'guion', 'guiones')}</b>. Revisá los títulos, corregí lo que haga falta y quitá los que no van. Se guardan como <b>borrador</b>: el equipo no los ve hasta que los publiques.</div>
      <div class="list" id="gc-lista" style="margin-top:14px">${carga.guiones.map((g, i) => `
        <div class="card form gc" data-i="${i}">
          <div class="sub-h" style="border:0;padding:0">Guion ${i + 1}<button type="button" class="btn small peligro" data-act="gc-quitar" data-i="${i}">🗑️ Quitar</button></div>
          <label>Título <input type="text" data-gc="titulo" data-i="${i}" value="${h(g.titulo)}" maxlength="200"></label>
          <details class="acc gc-det"><summary>Ver y editar el texto</summary>
            <div class="gc-prev">${guionHTML(g.contenido)}</div>
            <label>Texto (markdown) <textarea data-gc="contenido" data-i="${i}" rows="10">${h(g.contenido)}</textarea></label>
          </details>
        </div>`).join('')}</div>
      <div class="acciones-fijas">
        <button class="btn primary" data-act="gc-guardar" ${n ? '' : 'disabled'}>💾 Guardar ${plural(n, 'guion', 'guiones')} como borrador</button>
        <button class="link" data-act="gc-cancelar" style="margin-top:0">Cancelar y volver a empezar</button>
      </div>`);
  }
  document.addEventListener('input', (e) => {
    const c = e.target.dataset && e.target.dataset.gc;
    if (!c || !carga) return;
    const g = carga.guiones[Number(e.target.dataset.i)];
    if (g) g[c] = e.target.value;
  });
  document.addEventListener('change', (e) => {
    if (!(e.target.dataset && e.target.dataset.gc === 'contenido') || !carga) return;
    const g = carga.guiones[Number(e.target.dataset.i)];
    const prev = e.target.closest('.gc-det') && $('.gc-prev', e.target.closest('.gc-det'));
    if (g && prev) prev.innerHTML = guionHTML(g.contenido);
  });
  ACC['gc-quitar'] = (b) => {
    const i = Number(b.dataset.i);
    if (!window.confirm(`¿Quitar "${carga.guiones[i].titulo}"?`)) return;
    carga.guiones.splice(i, 1);
    pintarRevision();
  };
  ACC['gc-cancelar'] = () => {
    if (!window.confirm('¿Descartar lo que cargaste?')) return;
    carga = null;
    vAGuionCargar();
  };
  ACC['gc-guardar'] = async (b) => {
    const items = carga.guiones.map((g) => ({ titulo: g.titulo.trim(), contenido: g.contenido }));
    if (items.some((g) => !g.titulo)) return toast('Hay un guion sin título', 'err');
    b.disabled = true; b.textContent = 'Guardando…';
    try {
      const j = await api('guionesGuardar', { items });
      carga = null;
      gs.items = j.items;
      toast(`${plural(j.guardados, 'guion guardado', 'guiones guardados')} como borrador`, 'ok');
      location.replace('#a-guiones');
    } catch (e) {
      toast(e.message, 'err');
      b.disabled = false; b.textContent = `💾 Guardar ${plural(items.length, 'guion', 'guiones')} como borrador`;
    }
  };

  /* ================= ORGANIZACIÓN DE LA SEMANA ================= */

  let og = { semana: null, d: null, modo: {} };
  const ESPECIALES = ['stock1', 'stock2', 'grabacion'];

  function vOrg() {
    og.modo = {};
    pantalla('Organización', `<div id="og">${cargando}</div>`, { extra: '<button class="ico" data-act="reintentar" aria-label="Actualizar">↻</button>' });
    cargar('org', og.semana ? { semana: og.semana } : {}, '#og', (j) => { og.d = j; og.semana = j.semana; pintarOrg(); });
  }
  ACC['og-sem'] = (b) => { og.semana = sumarDias(og.d.semana, Number(b.dataset.d)); vOrg(); };
  ACC['og-modo'] = (b) => { og.modo[b.dataset.id] = b.dataset.m === 'dia'; pintarOrg(); };

  function pintarOrg() {
    const d = og.d, hoy = d.hoy;
    const tarjeta = (t) => {
      const asig = d.asignaciones.filter((a) => a.tareaId === t.id);
      let cuerpo;
      if (t.tipo === 'diaria') {
        const porDia = og.modo[t.id] ?? asig.some((a) => a.dia);
        const val = (dia) => (asig.find((a) => a.dia === dia) || {}).responsable || '';
        cuerpo = `
          <div class="seg mini">
            <button data-act="og-modo" data-id="${h(t.id)}" data-m="semana" class="${porDia ? '' : 'on'}">Toda la semana</button>
            <button data-act="og-modo" data-id="${h(t.id)}" data-m="dia" class="${porDia ? 'on' : ''}">Por día</button>
          </div>
          ${porDia
            ? `<div class="dias">${d.dias.map((f) => `<label class="dia ${f === hoy ? 'hoy' : ''}"><span>${fFecha(f)}</span><select data-org="${h(t.id)}" data-dia="${f}">${opcionesNombres(val(f), '—')}</select></label>`).join('')}</div>`
            : `<select class="sel-grande" data-org="${h(t.id)}" data-dia="">${opcionesNombres(val(''))}</select>`}`;
      } else {
        const a = asig.find((x) => x.dia) || {};
        cuerpo = `<div class="dos">
          <select data-orgdia="${h(t.id)}"><option value="">Día…</option>${d.dias.map((f) => `<option value="${f}" ${a.dia === f ? 'selected' : ''}>${fFecha(f)}</option>`).join('')}</select>
          <select data-orgresp="${h(t.id)}">${opcionesNombres(a.responsable || '', 'Responsable…')}</select></div>`;
      }
      const quitar = esAdmin() && !ESPECIALES.includes(t.tipo) ? `<button class="link peligro-txt" style="margin:0" data-act="og-quitar" data-id="${h(t.id)}">Quitar</button>` : '';
      const mom = t.tipo === 'diaria' ? `<span class="tag mas">${t.momento === 'Ambos' ? 'Entrada y salida' : h(t.momento)}</span>` : '';
      return `<div class="card fija"><div class="ped-h"><b>${h(t.tarea)}</b>${quitar}</div>${mom}${t.detalle ? `<small class="det">${h(t.detalle)}</small>` : ''}${cuerpo}</div>`;
    };
    const diarias = d.tareas.filter((t) => t.tipo === 'diaria');
    const otras = d.tareas.filter((t) => t.tipo !== 'diaria');
    $('#og').innerHTML = `
      <div class="mes">
        <button data-act="og-sem" data-d="-7" aria-label="Semana anterior">‹</button>
        <b>Semana del ${fFecha(d.semana)}</b>
        <button data-act="og-sem" data-d="7" aria-label="Semana siguiente">›</button>
      </div>
      <div class="nota">Se completa los <b>lunes</b> (2 minutos). Cada cambio se guarda solo. Podés asignar <b>toda la semana</b> o <b>por día</b>.</div>
      <div class="sec"><h2>Tareas diarias</h2></div>
      <div class="list">${diarias.map(tarjeta).join('')}</div>
      <div class="sec"><h2>Una vez por semana</h2></div>
      <p class="hint" style="margin:-4px 0 8px">Elegí el día y el responsable.</p>
      <div class="list">${otras.map(tarjeta).join('')}</div>
      ${esAdmin() ? pintarOrgAdmin() : ''}`;
    if (esAdmin()) {
      $('#fija-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const tarea = f.tarea.value.trim();
        if (!tarea) return toast('Falta el nombre de la tarea', 'err');
        try {
          og.d = await api('fijaNueva', { tarea, detalle: f.detalle.value.trim(), tipo: f.tipo.value, momento: f.momento.value, semana: og.d.semana });
          toast('Tarea agregada ✓', 'ok');
          pintarOrg();
        } catch (err) { toast(err.message, 'err'); }
      });
    }
  }

  function pintarOrgAdmin() {
    return `<div id="og-cumpl">${cumplimientoHTML()}</div>
      <div class="sec"><h2>Agregar tarea fija</h2></div>
      <form class="card form" id="fija-form" autocomplete="off" novalidate>
        <label>Tarea <input type="text" name="tarea" maxlength="80" placeholder="Ej: Ordenar la vitrina de auriculares"></label>
        <label>Detalle (opcional) <input type="text" name="detalle" maxlength="150" placeholder="Qué tiene que quedar"></label>
        <label>¿Cada cuánto?
          <select name="tipo" class="sel-grande"><option value="diaria">Todos los días (aparece en el checklist)</option><option value="semanal">Una vez por semana (día + responsable)</option></select></label>
        <label>¿Cuándo se hace? (si es diaria)
          <select name="momento" class="sel-grande"><option value="Ambos">Al entrar y al salir</option><option value="Entrada">Al entrar</option><option value="Salida">Al salir</option></select></label>
        <p class="hint">Solo vos podés agregar o quitar tareas fijas.</p>
        <button class="btn primary" type="submit">Agregar</button>
      </form>`;
  }

  function cumplimientoHTML() {
    const d = og.d, c = d.cumplimiento || { celdas: [], personas: {} };
    const personas = d.equipo.map((n) => {
      const p = c.personas[n] || { asignadas: 0, cumplidas: 0, porOtro: 0, sinHacer: 0 };
      const pct = p.asignadas ? Math.round((p.cumplidas * 100) / p.asignadas) : null;
      const col = pct == null ? 'gris' : pct >= 90 ? 'verde' : pct >= 70 ? 'amarillo' : 'rojo';
      return `<div class="area"><span>${h(n)}</span><b class="c-${col}">${p.cumplidas}/${p.asignadas}</b>
        <small>cumplidas · ${p.porOtro} las hizo otro · ${p.sinHacer} sin hacer</small></div>`;
    }).join('');
    const filas = d.tareas.map((t) => {
      const cs = c.celdas.map((x, i) => Object.assign({ i }, x)).filter((x) => x.tareaId === t.id);
      if (!cs.length) return '';
      return `<div class="mx-row"><b>${h(t.tarea)}</b><div class="mx">${cs.map((x) => `
        <button class="cel e-${x.estado}" data-act="og-cel" data-i="${x.i}">
          <span>${DIAS[new Date(x.fecha + 'T12:00:00Z').getUTCDay()]}</span><small>${h((x.asignado || '—').slice(0, 7))}</small></button>`).join('')}</div></div>`;
    }).join('');
    return `
      <div class="sec"><h2>Asignado vs. hecho</h2></div>
      <p class="hint" style="margin:-4px 0 8px">🟢 lo hizo quien le tocaba · 🟡 lo hizo otro · 🔴 no se hizo · ⚪ hoy pendiente. Tocá un día para ver el detalle.</p>
      <div class="areas">${personas}</div>
      <div class="list" style="margin-top:12px">${filas || '<div class="vacio">Todavía no hay nada para comparar esta semana.</div>'}</div>`;
  }

  ACC['og-cel'] = (b) => {
    const x = og.d.cumplimiento.celdas[Number(b.dataset.i)];
    const t = (og.d.tareas.find((y) => y.id === x.tareaId) || {}).tarea || '';
    const hizo = x.hechoPor.length ? `lo hizo ${x.hechoPor.join(', ')}` : x.estado === 'pendiente' ? 'todavía pendiente' : 'no se hizo';
    toast(`${t} · ${fFecha(x.fecha)}: ${x.asignado ? 'le tocaba a ' + x.asignado : 'sin asignar'} · ${hizo}`);
  };
  ACC['og-quitar'] = async (b) => {
    const t = og.d.tareas.find((x) => x.id === b.dataset.id);
    if (!t || !window.confirm(`¿Quitar "${t.tarea}" de las tareas fijas? Lo ya registrado queda guardado.`)) return;
    try { og.d = await api('fijaQuitar', { id: t.id, semana: og.d.semana }); pintarOrg(); toast('Quitada', 'ok'); }
    catch (e) { toast(e.message, 'err'); }
  };

  // Los guardados van en fila (de a uno) y no redibujan la pantalla: así no se pisa lo que se está eligiendo
  let colaOrg = Promise.resolve();
  function guardarOrg(tareaId, valores) {
    const semana = og.d.semana;
    colaOrg = colaOrg.then(async () => {
      try {
        const j = await api('orgSet', { semana, tareaId, valores });
        if (og.d && og.d.semana === semana) og.d = j;
        toast('Guardado ✓', 'ok');
        const c = $('#og-cumpl');
        if (c && location.hash === '#organizacion') c.innerHTML = cumplimientoHTML();
      } catch (e) {
        toast(e.message, 'err');
        if (location.hash === '#organizacion') pintarOrg();
      }
    });
  }
  document.addEventListener('change', (e) => {
    const s = e.target;
    if (s.matches('[data-org]')) {
      const id = s.dataset.org;
      const valores = {};
      $$(`[data-org="${id}"]`).forEach((x) => { if (x.value) valores[x.dataset.dia] = x.value; });
      guardarOrg(id, valores);
    } else if (s.matches('[data-orgdia], [data-orgresp]')) {
      const id = s.dataset.orgdia || s.dataset.orgresp;
      const dia = $(`[data-orgdia="${id}"]`).value, r = $(`[data-orgresp="${id}"]`).value;
      if (!!dia !== !!r) return toast(dia ? 'Elegí también el responsable' : 'Elegí también el día');
      guardarOrg(id, dia ? { [dia]: r } : {});
    }
  });

  /* ================= MANUAL DE USO ================= */

  const MANUAL = [
    ['🎯', 'Para qué usamos la app', [
      'No es para monitorearlos. Es para <b>organizar las tareas del local</b>, olvidarnos menos de las cosas y no perder tiempo.',
      'Si cumplís, tu trabajo queda registrado: <b>es tu respaldo</b> y nadie te puede reclamar algo que hiciste. La idea no es cubrirse, es que todos subamos el nivel.',
    ]],
    ['🧱', 'El piso de diciembre', [
      'No hace falta ser superestrellas, hay que cumplir lo básico:',
      ['No quedarnos sin bolsas ni stock importante', 'No pedir mal un módulo', 'Posnets con batería', 'Local ordenado', 'Estar atentos y comunicarnos'],
    ]],
    ['🗓️', 'Cada semana (lunes)', [
      'Se sientan <b>2 minutos</b>, se dividen las tareas fijas y los días de stock, y lo cargan en <b>"Organización"</b>.',
      'Santino les recuerda el día que le toca a cada uno.',
    ]],
    ['✅', 'Tareas diarias', [
      ['Posnets con batería y en su base', 'Posnets e impresora con papel', 'Bolsas', 'Sector hidrogel ordenado', 'Mostrador despejado', 'Local limpio', 'Luces y carteles'],
      '<b>Cada uno tilda lo suyo.</b>',
    ]],
    ['📱', 'Módulos (todos los días)', [
      'Cada equipo que entra se carga en la app.',
      'Ante la mínima duda del modelo, aunque le hayan probado una funda: <b>Duda SÍ</b>. Santino lo revisa con Damián antes del pedido de las 13:00. <b>Nadie se come un reto por marcar duda.</b>',
      'Lo que entra después de las <b>12:45</b> va al pedido del día siguiente.',
    ]],
    ['🎬', 'Guiones (en Novedades)', [
      'Cuando Santino publica un guion nuevo te aparece un <b>número rojo</b> en Novedades.',
      'Abrilo, leé cada frase y qué hay que mostrar. Cuando lo grabes, tocá <b>"Ya lo grabé"</b>.',
    ]],
    ['🛡️', 'Garantías', [
      'Fecha de ingreso, qué tiene el equipo y todo el detalle.',
      'Si hay una duda para Damián, se anota ahí y Santino hace de puente.',
    ]],
    ['📦', 'Stock (2 veces por semana)', [
      ['<b>Chequeo 1:</b> Grupo A + bolsas.', '<b>Chequeo 2:</b> Grupo A + bolsas + mirada general al resto de las categorías.'],
      'Si hay un bulto lleno, se anota <b>+10</b>; solo se cuenta exacto cuando está escaso.',
      'Uno recorre y el otro cubre el mostrador.',
    ]],
    ['🔧', 'Servicio técnico', [
      'Cero promesas en el aire: plazo de <b>72 hs hábiles</b>.',
      'Antes de avisar al cliente, el equipo se prueba (táctil, sonido, cámaras, carga).',
      '<b>Si no está en Listos, no se entrega.</b>',
    ]],
    ['💬', 'WhatsApp', [
      'Lo que llega en tu turno se contesta en tu turno.',
      'A Santino y Damián, en <b>10 a 20 minutos</b>.',
      'Los mensajes de la noche se contestan al abrir.',
    ]],
    ['🧠', 'Sentido común', [
      ['Si lo ves, lo hacés.', 'El cliente primero.', 'Revisá antes de entregar.', 'Contá la plata antes de llevarla.', 'Si no sabés, preguntá.', 'Avisá antes de que algo se termine.', 'Lo que empezás lo terminás, o lo pasás avisando.', 'Cuidá al compañero: ayudarse suma, hacer quedar mal al otro resta.'],
    ]],
    ['📒', 'Si la app no anda', [
      'Se anota en el <b>cuaderno</b> y se carga después. <b>Las tareas se hacen igual.</b>',
    ]],
  ];

  function vManual() {
    pantalla('Manual de uso', `<div class="manual">${MANUAL.map(([em, titulo, partes]) => `
      <section class="card man">
        <h2><span aria-hidden="true">${em}</span>${titulo}</h2>
        ${partes.map((p) => (Array.isArray(p) ? `<ul>${p.map((li) => `<li>${li}</li>`).join('')}</ul>` : `<p>${p}</p>`)).join('')}
      </section>`).join('')}</div>`);
  }

  /* ================= REPORTES (Santino) ================= */

  let repSel = null;
  function vReportes() {
    pantalla('Reportes', `<div class="nota">Se generan solos: el <b>semanal</b> el sábado a las 20:30 y el <b>mensual</b> el último día del mes a las 20:30.</div><div class="list" id="reps" style="margin-top:12px">${cargando}</div>`);
    cargar('reportes', {}, '#reps', (j) => {
      const vistos = load('mp_rep_vistos') || [];
      $('#reps').innerHTML = j.items.map((r) => `
        <button class="item tap" data-act="ver-rep" data-t="${r.tipo}" data-d="${r.desde}">
          <span class="n">${r.tipo === 'semanal' ? '📅' : '🗓️'}</span>
          <span><b>${h(r.titulo)}</b>${vistos.includes(r.tipo + '|' + r.desde) ? '' : '<span class="tag bad">NUEVO</span>'}
            <small>${r.tipo === 'semanal' ? 'Reporte semanal' : 'Reporte mensual'} · ${fFecha(r.desde)} al ${fFecha(r.hasta)}</small></span>
        </button>`).join('') || '<div class="vacio">Todavía no cerró ninguna semana. El primero aparece el sábado a las 20:30.</div>';
    });
  }
  ACC['ver-rep'] = (b) => { repSel = { tipo: b.dataset.t, desde: b.dataset.d }; ir('reporte'); };

  function vReporte(regenerar = false) {
    if (!repSel) return ir('reportes');
    pantalla('Reporte', `<div id="rep">${cargando}</div>`, { extra: '<button class="ico" data-act="rep-regen" aria-label="Recalcular">↻</button>' });
    cargar('reporte', Object.assign({ regenerar }, repSel), '#rep', (j) => {
      const r = j.reporte;
      const vistos = load('mp_rep_vistos') || [];
      if (!vistos.includes(r.tipo + '|' + r.desde)) save('mp_rep_vistos', vistos.concat(r.tipo + '|' + r.desde).slice(-60));
      const col = (p) => (p == null ? 'gris' : p >= 90 ? 'verde' : p >= 70 ? 'amarillo' : 'rojo');
      const k = (lab, val, sub, c, w) => `<div class="kpi ${c ? 'k-' + c : ''} ${w ? 'wide' : ''}"><span class="kpi-l">${lab}</span><b class="kpi-n">${val}</b><span class="kpi-s">${sub}</span></div>`;
      const pl = r.modulos.plata;
      const personas = r.personas.map((p) => `
        <div class="emp e-${p.color}" style="padding:12px 14px">
          <div class="emp-h" style="margin-bottom:6px"><span class="sem"></span><b>${h(p.nombre)}</b><span class="pct">${p.pct == null ? '—' : p.pct + '%'}</span></div>
          <div class="emp-d" style="margin-top:0">
            <span>✅ ${p.checklist.completos}/${p.checklist.turnos} turnos</span>
            <span>🗓️ ${p.organizacion.cumplidas}/${p.organizacion.asignadas} asignadas</span>
            <span>📱 ${p.modulos} módulos</span>
            <span>📦 ${p.stock} chequeos</span>
            <span>🛡️ ${p.garantias} garantías</span>
            <span>🎬 ${p.grabacion.hechas} hechas${p.grabacion.tarde ? ` (${p.grabacion.tarde} tarde)` : ''}</span>
          </div>
        </div>`).join('');
      $('#rep').innerHTML = `
        <div class="rep-h"><span>${r.tipo === 'semanal' ? 'Reporte semanal' : 'Reporte mensual'}</span><b>${h(r.titulo)}</b><small>Generado ${h(r.generado)}</small></div>
        <div class="card man"><h2><span>⭐</span>Lo importante</h2><ul>${r.destacados.map((x) => `<li>${h(x)}</li>`).join('')}</ul></div>
        <div class="kpis" style="margin-top:12px">
          ${k('✅ Checklist', r.checklist.pct == null ? '—' : r.checklist.pct + '%', `${r.checklist.completos} de ${r.checklist.evaluados} turnos completos`, col(r.checklist.pct))}
          ${k('🗓️ Organización', r.organizacion.pct == null ? '—' : r.organizacion.pct + '%', `${r.organizacion.cumplidas} de ${r.organizacion.asignadas} asignadas`, col(r.organizacion.pct))}
          ${k('📱 Módulos', r.modulos.cargados, `${r.modulos.conDuda} con duda`, '')}
          ${k('💵 A cobrar', pesos(pl.aCobrar), `Cobrado ${pesos(pl.cobrado)} de ${pesos(pl.total)}`, pl.aCobrar ? 'amarillo' : 'verde')}
          ${k('📦 Chequeos', `${r.stock.chequeos}/${r.stock.esperados}`, `${r.stock.escasos.length} cosas marcadas escasas`, r.stock.chequeos >= r.stock.esperados ? 'verde' : 'rojo')}
          ${k('🛡️ Garantías', r.garantias.abiertas, `abiertas · ${r.garantias.ingresadas} entraron, ${r.garantias.cerradas} cerradas`, '')}
          ${k('🎬 Grabación', r.grabacion.hechas, `hechas · ${r.grabacion.tarde} tarde · ${r.grabacion.vencidas} vencidas`, r.grabacion.vencidas ? 'rojo' : r.grabacion.tarde ? 'amarillo' : 'verde', true)}
        </div>
        ${r.stock.escasos.length ? `<div class="sec"><h2>Se marcó escaso</h2></div><div class="card"><ul class="lista-simple">${r.stock.escasos.map((e) => `<li><b>${h(e.producto)}</b>${e.veces > 1 ? ` <span class="tag bad">${e.veces} veces</span>` : ''}${e.nota ? ` <small>${h(e.nota)}</small>` : ''}</li>`).join('')}</ul></div>` : ''}
        <div class="sec"><h2>Por persona</h2></div>
        <p class="hint" style="margin:-4px 0 8px">% = turnos con checklist completo. 🟢 90% o más · 🟡 70–89% · 🔴 menos de 70%</p>
        <div class="list">${personas}</div>`;
    });
  }
  ACC['rep-regen'] = () => { if (window.confirm('¿Recalcular este reporte con los datos de ahora? (sirve si se cargó algo tarde)')) vReporte(true); };

  /* ================= BLOQUES DE SANTINO ================= */

  let periodo = 'semana';
  const PERIODOS = [['hoy', 'Hoy'], ['semana', 'Semana'], ['mes', 'Mes']];
  const segPeriodo = () => `<div class="seg seg3">${PERIODOS.map(([v, t]) => `<button data-act="periodo" data-p="${v}" class="${v === periodo ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  ACC.periodo = (b) => { periodo = b.dataset.p; render(); };
  const rango = (d) => (d.periodo === 'hoy' ? fFecha(d.hasta) : `${fFecha(d.desde)} al ${fFecha(d.hasta)}`);
  const refrescar = { extra: '<button class="ico" data-act="reintentar" aria-label="Actualizar">↻</button>' };

  /* ----- Bloque Módulos ----- */
  let am = { items: [], soloDuda: false };
  function vAModulos() {
    pantalla('Módulos', `${segPeriodo()}
      <button class="chip-btn ${am.soloDuda ? 'on' : ''}" data-act="am-duda">⚠️ Solo con duda</button>
      <div id="am">${cargando}</div>`, refrescar);
    cargar('panel', { periodo }, '#am', (j) => { am.items = j.modulos; am.rango = rango(j); pintarAModulos(); });
  }
  function pintarAModulos() {
    const lista = am.soloDuda ? am.items.filter((m) => m.duda === 'SÍ') : am.items;
    const dudas = am.items.filter((m) => m.duda === 'SÍ').length;
    $('#am').innerHTML = `
      <p class="rango">${am.rango} · ${plural(am.items.length, 'módulo')} · ${plural(dudas, 'con duda', 'con duda')}</p>
      <div class="list">${lista.map((m) => itemModulo(m, null, true)).join('') || '<div class="vacio">Nada para mostrar.</div>'}</div>`;
  }
  ACC['am-duda'] = (b) => { am.soloDuda = !am.soloDuda; b.classList.toggle('on', am.soloDuda); pintarAModulos(); };
  ACC.amodulo = async (b) => {
    const m = am.items.find((x) => String(x.id) === b.dataset.id);
    if (m && await accionesModulo(m)) vAModulos();
  };

  /* ----- Bloque Métricas ----- */
  function vAMetricas() {
    pantalla('Métricas', `${segPeriodo()}<div id="amt">${cargando}</div>`, refrescar);
    cargar('panel', { periodo }, '#amt', (d) => {
      const r = d.resumen;
      const cls = (p) => (p == null ? 'gris' : p >= 90 ? 'verde' : p >= 70 ? 'amarillo' : 'rojo');
      const hoyCards = d.periodo === 'hoy'
        ? ['Mañana', 'Tarde'].map((t) => {
          const x = d.hoy[t];
          const c = x.estado === 'completo' ? 'verde' : x.estado === 'incompleto' ? 'rojo' : 'amarillo';
          return `<div class="kpi k-${c}"><span class="kpi-l">${t === 'Mañana' ? '☀️' : '🌙'} ${t}</span><b class="kpi-n">${x.hechas}/${x.total}</b><span class="kpi-s">${x.estado === 'completo' ? 'Completo' : x.estado === 'incompleto' ? 'Incompleto' : 'Pendiente'}${x.nombres.length ? ' · ' + x.nombres.map(h).join(', ') : ''}</span></div>`;
        }).join('')
        : `<div class="kpi k-${cls(r.pct)} wide"><span class="kpi-l">✅ Checklists completos</span><b class="kpi-n">${r.turnosCompletos}/${r.turnosEvaluados}</b><span class="kpi-s">${r.pct == null ? 'Sin turnos todavía' : r.pct + '% de los turnos'}</span></div>`;
      const area = (em, nombre, valor, detalle, color = '') => `<div class="area"><span>${em} ${nombre}</span><b class="${color}">${valor}</b><small>${detalle}</small></div>`;
      const personas = d.personas.map((p) => {
        const g = p.grabacion;
        return `<details class="acc emp e-${p.color}">
          <summary><span class="sem"></span><b>${h(p.nombre)}</b><span class="pct">${p.pct == null ? '—' : p.pct + '%'}</span></summary>
          <div class="areas">
            ${area('✅', 'Checklist', p.checklist.pct == null ? '—' : p.checklist.pct + '%', `${p.checklist.completos}/${p.checklist.turnos} turnos completos · ${plural(p.checklist.tareas, 'tarea')} tildadas`, 'c-' + p.color)}
            ${area('🗓️', 'Organización', p.organizacion.asignadas ? p.organizacion.cumplidas + '/' + p.organizacion.asignadas : '—', `tareas asignadas cumplidas · ${p.organizacion.porOtro} las hizo otro · ${p.organizacion.sinHacer} sin hacer`, p.organizacion.sinHacer ? 'c-rojo' : '')}
            ${area('📱', 'Módulos', p.modulos.cargados, `cargados · ${p.modulos.conDuda} con duda`)}
            ${area('📦', 'Stock', p.stock.revisiones, `${plural(p.stock.revisiones, 'revisión', 'revisiones')} · ${plural(p.stock.marcas, 'producto')} marcados`)}
            ${area('🛡️', 'Garantías', p.garantias.cargadas, `cargadas · ${plural(p.garantias.actualizaciones, 'actualización', 'actualizaciones')}`)}
            ${area('🎬', 'Grabación', g.hechas, `hechas (${g.aTiempo} a tiempo, ${g.tarde} tarde) · ${g.pendientes} pendiente${g.pendientes === 1 ? "" : "s"}${g.vencidas ? `, <span class="c-rojo">${g.vencidas} vencidas</span>` : ''}`, g.tarde || g.vencidas ? 'c-amarillo' : '')}
          </div>
          ${p.ultimas.length ? `<ul class="ult"><li class="lbl">Últimas tareas tildadas</li>${p.ultimas.map((u) => `<li>✓ ${h(u.tarea)} <small>${h(fCuando(u.fecha, u.hora))}</small></li>`).join('')}</ul>` : ''}
        </details>`;
      }).join('') || '<div class="vacio">No hay empleados en la hoja Usuarios.</div>';
      const inc = d.incompletos.map((x) => `
        <div class="item"><div><b>${fFecha(x.fecha)} · ${h(x.turno)}</b>${x.nombres.length ? '' : '<span class="tag bad">SIN CHECKLIST</span>'}
          <small>Faltó: ${x.faltan.map(h).join(', ')}</small>${x.nombres.length ? `<small>Estaban: ${x.nombres.map(h).join(', ')}</small>` : ''}</div></div>`).join('');
      $('#amt').innerHTML = `
        <p class="rango">${rango(d)}</p>
        <div class="kpis">${hoyCards}</div>
        <div class="sec"><h2>Por empleado</h2></div>
        <p class="hint" style="margin:-4px 0 10px">Tocá un nombre para ver el detalle. Color según checklist: 🟢 90% o más · 🟡 70–89% · 🔴 menos de 70%</p>
        <div class="list">${personas}</div>
        <details class="acc" style="margin-top:16px"><summary>Turnos incompletos (${d.incompletos.length})</summary><div class="list">${inc || '<div class="vacio">Todos completos 🙌</div>'}</div></details>`;
    });
  }

  /* ----- Bloque Stock ----- */
  let ast = null;
  function vAStock() {
    if (periodo === 'hoy') periodo = 'semana';
    pantalla('Stock', `${segPeriodo()}<div id="ast">${cargando}</div>`, refrescar);
    cargar('panel', { periodo }, '#ast', (d) => {
      ast = d;
      const esc = d.escasos.map((p) => `<li><b>${h(p.producto)}</b>${p.cantidad ? ` <span class="tag bad">quedan ${h(p.cantidad)}</span>` : ''}${p.nota ? ` <span class="tag warn">${h(p.nota)}</span>` : ''} <small>${h(p.nombre)} · ${h(fCuando(p.fecha, p.hora))}</small></li>`).join('');
      const color = { 'OK': 'ok', '+10': 'mas', 'Escaso': 'bad', 'Algo escaso': 'bad' };
      const revs = d.revisiones.map((r, i) => {
        const vistos = r.items.map((x) => x.producto);
        const sin = (r.chequeo === 'Chequeo 2' ? d.productos.concat(d.categorias) : r.chequeo === 'Chequeo 1' ? d.productos : []).filter((p) => !vistos.includes(p));
        return `<details class="acc rev" ${i === 0 ? 'open' : ''}>
          <summary><b>${fFecha(r.fecha)}${r.chequeo ? ' · ' + h(r.chequeo) : ''}</b><small>${r.nombres.map(h).join(', ')}</small>
            <span class="rev-tags"><span class="tag ok">${r.ok} OK</span><span class="tag mas">${r.mas} +10</span><span class="tag bad">${r.escasos} escasos</span></span></summary>
          <ul class="rev-items">${r.items.map((x) => `<li><span>${h(x.producto)}</span><span class="tag ${color[x.estado]}">${h(x.estado)}${x.cantidad ? ' · ' + h(x.cantidad) : ''}${x.nota ? ' · ' + h(x.nota) : ''}</span><small>${h(x.nombre)} ${h(x.hora)}</small></li>`).join('')}</ul>
          ${sin.length ? `<p class="hint" style="margin:8px 0 0">Sin revisar ese día: ${sin.map(h).join(', ')}</p>` : ''}
        </details>`;
      }).join('');
      $('#ast').innerHTML = `
        <p class="rango">${rango(d)} · ${plural(d.revisiones.length, 'revisión', 'revisiones')} (se esperan 2 por semana: Chequeo 1 y 2)</p>
        <div class="card faltan">
          <div class="ped-h"><b>📦 Escasos ahora (${d.escasos.length})</b>${d.escasos.length ? '<button class="btn small" data-act="avisar">Avisar</button>' : ''}</div>
          ${esc ? `<ul class="lista-simple">${esc}</ul>` : '<p class="hint" style="margin:6px 0 0">Nada escaso 👌</p>'}
        </div>
        <div class="sec"><h2>Revisiones</h2></div>
        <div class="list">${revs || '<div class="vacio">No hubo revisiones en este período.</div>'}</div>`;
    });
  }
  ACC.avisar = () => {
    if (!ast) return;
    const txt = `FALTANTES - ${fFecha(ahoraAR().fecha, false)}\n` +
      ast.escasos.map((p) => `• ${p.producto}${p.cantidad ? ` (quedan ${p.cantidad})` : ''}${p.nota ? `: ${p.nota}` : ''}`).join('\n');
    compartir(txt);
  };

  /* ----- Equipo y PINs ----- */
  function vAEquipo() {
    pantalla('Equipo y PINs', `
      <div class="nota">Cada uno cambia su PIN desde <b>Inicio → Cambiar mi PIN</b>. Si alguien se lo olvida, acá se lo volvés al general.</div>
      <div class="list" id="aeq" style="margin-top:14px">${cargando}</div>`);
    cargar('equipo', {}, '#aeq', pintarEquipo);
  }
  function pintarEquipo(j) {
    $('#aeq').innerHTML = j.personas.map((p) => `
      <div class="item"><div style="flex:1">
        <b>${h(p.nombre)}</b>${p.rol === 'admin' ? '<span class="tag mas">admin</span>' : ''}
        <small>${p.rol === 'admin' ? 'PIN de admin' : p.pinPropio ? '🔒 Tiene su PIN propio' : `Usa el PIN general (${h(j.pinGeneral)})`}</small>
      </div>${p.rol !== 'admin' && p.pinPropio ? `<button class="btn small" data-act="reset-pin" data-n="${h(p.nombre)}">Volver a ${h(j.pinGeneral)}</button>` : ''}</div>`).join('');
  }
  ACC['reset-pin'] = async (b) => {
    if (!window.confirm(`¿Volver el PIN de ${b.dataset.n} al general?`)) return;
    try { pintarEquipo(await api('resetPin', { nombre: b.dataset.n })); toast('PIN reseteado', 'ok'); }
    catch (e) { toast(e.message, 'err'); }
  };

  /* ================= ARRANQUE ================= */

  function vSinConfig() {
    app.innerHTML = `
      <div class="login">
        <picture class="logo-img"><source srcset="logo-oscuro.png" media="(prefers-color-scheme: dark)"><img src="logo.png" alt="Mark Point Trelew"></picture>
        <p class="lead">La app todavía no está configurada.<br>Avisale a Santino.</p>
      </div>`;
  }
  function cargarScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar ' + src));
      document.head.appendChild(s);
    });
  }
  async function iniciar() {
    if ('serviceWorker' in navigator && location.protocol !== 'file:' && !DEMO) {
      window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
      // Actualización sola: la app instalada en el celu no se recarga al volver a abrirla (queda en memoria).
      // Cada vez que vuelve a primer plano se fija si hay versión nueva; si la hay, recarga
      // (salvo que estés escribiendo algo: en ese caso espera a la próxima vez).
      const hayControl = !!navigator.serviceWorker.controller;
      let recargar = false;
      const escribiendo = () => {
        const a = document.activeElement;
        return (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) || !!carga;
      };
      const recargarSiSePuede = () => { if (recargar && !escribiendo()) location.reload(); };
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hayControl) return; // primera instalación: no hace falta recargar
        recargar = true;
        recargarSiSePuede();
      });
      // Además, si la app estuvo cerrada (en segundo plano) más de 10 minutos, vuelve a abrir fresca
      let oculta = 0;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') { oculta = Date.now(); return; }
        if (oculta && Date.now() - oculta > 10 * 60 * 1000) recargar = true;
        recargarSiSePuede();
        navigator.serviceWorker.getRegistration().then((reg) => reg && reg.update()).catch(() => {});
      });
    }
    if (!CFG.API_URL && !LOCAL) return vSinConfig();
    if (DEMO) {
      try { await cargarScript('mock.js'); } catch { return vSinConfig(); }
    }
    // Lista de nombres para el desplegable de Responsable
    if (S && !load('mp_equipo')) api('usuarios').then((j) => { save('mp_nombres', j.nombres); save('mp_equipo', j.equipo || []); }).catch(() => {});
    render();
  }
  iniciar();
})();
