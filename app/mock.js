/* SOLO PARA PROBAR EN LA COMPU (localhost). NO se publica: está en .vercelignore.
   Corre el MISMO apps-script/Code.gs dentro del navegador, con Google Sheets/Drive simulados
   y guardados en localStorage. Así la prueba local usa exactamente la lógica real.
   PINs de prueba: empleados 4276 · Santino 0000 (solo acá; el real vive en el Apps Script).
   Para empezar de cero: localStorage.removeItem('mp_mock_v6') y recargar. */
(() => {
  const KEY = 'mp_mock_v6';
  const TZ = 'America/Argentina/Buenos_Aires';
  let st;
  try { st = JSON.parse(localStorage.getItem(KEY)); } catch { st = null; }
  if (!st) st = { sheets: {}, props: { PIN_ADMIN: '0000' }, inited: false };
  const guardar = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* lleno */ } };

  const disp = (v) => (v instanceof Date ? v.toISOString() : String(v));
  function sheet(name) {
    const rows = st.sheets[name];
    return {
      getLastRow: () => rows.length,
      getLastColumn: () => rows.reduce((m, r) => Math.max(m, r.length), 0),
      appendRow: (r) => rows.push(r.map(disp)),
      setFrozenRows() {}, deleteRow: (i) => rows.splice(i - 1, 1),
      getRange(a, c, nr, nc) {
        if (typeof a === 'string') return { setNumberFormat() {} };
        return {
          setFontWeight() {}, setNumberFormat() {},
          setValues(vals) { vals.forEach((v, i) => { const row = rows[a - 1 + i] = rows[a - 1 + i] || []; v.forEach((x, j) => { row[c - 1 + j] = disp(x); }); }); return this; },
          setValue(v) { rows[a - 1][c - 1] = disp(v); },
          getDisplayValues() {
            const out = [];
            for (let i = 0; i < nr; i++) { const r = rows[a - 1 + i] || []; out.push(Array.from({ length: nc }, (_, j) => String(r[c - 1 + j] ?? '').replace(/^'/, ''))); }
            return out;
          },
        };
      },
    };
  }
  const ss = {
    getSheetByName: (n) => (st.sheets[n] ? sheet(n) : null),
    insertSheet: (n) => { st.sheets[n] = []; return sheet(n); },
    getSheets: () => Object.keys(st.sheets).map(sheet), deleteSheet() {},
  };
  const cache = {};
  const stubs = {
    SpreadsheetApp: { getActive: () => ss, getUi: () => ({}) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => st.props[k] ?? null, setProperty: (k, v) => { st.props[k] = String(v); }, deleteProperty: (k) => { delete st.props[k]; } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, remove: (k) => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    DriveApp: {
      Access: {}, Permission: {},
      createFolder: () => ({ getId: () => 'local', createFile: (b) => ({ getUrl: () => b.data, setSharing() {} }) }),
      getFolderById: () => stubs.DriveApp.createFolder(),
    },
    ContentService: { MimeType: {}, createTextOutput: (t) => ({ setMimeType: () => t }) },
    Logger: { log() {} },
    Utilities: {
      formatDate(d, tz, f) {
        const p = {};
        new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
          .formatToParts(d).forEach((x) => { p[x.type] = x.value; });
        return f === 'yyyy-MM-dd' ? `${p.year}-${p.month}-${p.day}` : `${p.hour}:${p.minute}`;
      },
      getUuid: () => crypto.randomUUID(),
      DigestAlgorithm: {},
      computeDigest: (alg, s) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return [h]; },
      base64Encode: (b) => String(b[0]),
      base64Decode: (s) => s,
      newBlob: (data, type) => ({ data: `data:${type};base64,${data}` }),
    },
  };

  function ahora() {
    const f = stubs.Utilities.formatDate;
    return { fecha: f(new Date(), TZ, 'yyyy-MM-dd'), hora: f(new Date(), TZ, 'HH:mm') };
  }
  const sumar = (iso, n) => { const p = iso.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10); };

  /** Datos de ejemplo para ver el panel lleno. */
  function semilla() {
    const hoy = ahora().fecha;
    const emps = ['Thiago', 'Jeremias', 'Lautaro', 'Agustin', 'Uriel'];
    const flojo = { Lautaro: 0.3, Agustin: 0.12 };
    const T = ['Posnets', 'Sector hidrogel', 'Mostrador principal', 'Local', 'Luces y carteles'];
    const id = () => crypto.randomUUID().slice(0, 8);
    for (let k = 20; k >= 1; k--) {
      const f = sumar(hoy, -k);
      const p = f.split('-').map(Number);
      if (new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay() === 0) continue;
      ['Mañana', 'Tarde'].forEach((turno, ti) => {
        const i0 = (k * 2 + ti * 2) % 5;
        const par = [emps[i0], emps[(i0 + 1) % 5]];
        T.forEach((t, i) => {
          const q = par[i % 2];
          if (Math.random() < (flojo[q] || 0.02)) return;
          st.sheets.Checklist.push(['', f, (turno === 'Mañana' ? '12:4' : '20:1') + i, turno, q, t]);
        });
        if (Math.random() < 0.6) st.sheets.Modulos.push(['', f, '11:2' + ti, par[0], 'Samsung A' + (10 + k), 'Pantalla rota', Math.random() < 0.2 ? 'SÍ' : 'NO', '', id()]);
      });
      if (k === 6 || k === 2) {
        ['Cables', 'Cargadores', 'Glass', 'Fundas', 'Bolsas chicas', 'Bolsas de regalo'].forEach((pr, i) => {
          st.sheets.Stock.push(['', f, '10:0' + i, k === 6 ? 'Uriel' : 'Thiago', pr, i === 2 || i === 5 ? 'Escaso' : i % 2 ? '+10' : 'OK', i === 2 ? '3' : '']);
        });
      }
    }
    const ayer = sumar(hoy, -1);
    st.sheets.Garantias.push(['', id(), ayer, '17:10', 'Jeremias', 'Auricular BT Soul', 'No carga el lado izquierdo', 'María López', '2804 556677', 'Enviado al proveedor', `${ayer} 17:10 Jeremias: Recibido — Trajo la caja\n${hoy} 09:30 Thiago: Enviado al proveedor`, '', `${hoy} 09:30`]);
    st.sheets.Novedades.push(['', id(), ayer, '20:00', 'Links para diciembre', 'Miren estos reels antes de grabar.', 'Reel fundas | https://www.instagram.com/\nPromo navidad | https://www.tiktok.com/', 'Santino']);
    const ped = id();
    st.sheets.Grabaciones.push(['', ped, ayer, 'Reel fundas navideñas', 'Mostrar las fundas nuevas en la vidriera, con buena luz.', sumar(hoy, 2), 'Referencia | https://www.instagram.com/', '', 'Abierto']);
    st.sheets.GrabTareas.push([id(), ped, 'Video 1: vidriera', 'Thiago', '', ''], [id(), ped, 'Video 2: probando fundas', '', '', ''], [id(), ped, 'Fotos de apoyo', 'Uriel', `${hoy} 10:15`, 'Uriel']);
  }

  let api;
  const ready = fetch('../apps-script/Code.gs')
    .then((r) => { if (!r.ok) throw new Error('No encontré apps-script/Code.gs'); return r.text(); })
    .then((code) => {
      const names = Object.keys(stubs);
      // eslint-disable-next-line no-new-func
      api = new Function(...names, code + '\n;return { doPost, setup };')(...names.map((n) => stubs[n]));
      if (!st.inited) { api.setup(); semilla(); st.inited = true; guardar(); }
    });

  window.MockAPI = async (req) => {
    await ready;
    await new Promise((r) => setTimeout(r, 150));
    const out = JSON.parse(api.doPost({ postData: { contents: JSON.stringify(req) } }));
    guardar();
    return out;
  };
})();
