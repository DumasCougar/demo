/* Voz e imagen en directo. Lo usan Centinela y el Puesto de mando.
   - Para encontrarse usan el canal en directo de Supabase. Lo que va por él viaja cifrado con la clave del hogar, y el nombre del canal sale de esa clave.
   - La voz y la imagen van directas de un aparato a otro (WebRTC), cifradas. No se graban ni pasan por Supabase.
   - Ver la cámara, la sirena y lo demás del administrador exige una orden firmada por un móvil suyo. Cada Centinela lo comprueba. */
(function (g) {
  const txt = (t) => new TextEncoder().encode(t), P256 = { name: 'ECDSA', namedCurve: 'P-256' }, DH = { name: 'ECDH', namedCurve: 'P-256' }, FIRMA = { name: 'ECDSA', hash: 'SHA-256' };
  const huella = async (t) => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof t === 'string' ? txt(t) : t));
  const aB64 = (b) => { let s = ''; b = new Uint8Array(b); for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }, deB64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  const azar = () => Nube.b64(crypto.getRandomValues(new Uint8Array(12))), espera = (ms) => new Promise((r) => setTimeout(r, ms));
  async function cierra(llave, d) { const iv = crypto.getRandomValues(new Uint8Array(12)), x = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, llave, d)), r = new Uint8Array(12 + x.length); r.set(iv); r.set(x, 12); return aB64(r); }
  async function abre(llave, t) { const b = deB64(t); return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, llave, b.subarray(12))); }

  // ---- El canal ----
  let ws = null, clave = '', tema = '', llave = null, unido = false, latido = 0, vivoAun = true, reintento = 0, tanda = 0, sale = Promise.resolve(), entra = Promise.resolve(), yo = '', nRef = 1;
  async function prepara(k, id) {
    yo = id; if (k === clave) { if (!ws && k) conecta(); return; }
    clave = k; unido = false; if (!k) { suelta(); return; }
    tema = 'realtime:c-' + Nube.b64(await huella('centinela-canal-1:' + k)); llave = await crypto.subtle.importKey('raw', await huella('centinela-canal-2:' + k), 'AES-GCM', false, ['encrypt', 'decrypt']); if (k === clave) conecta();
  }
  function suelta() { clearInterval(latido); clearTimeout(reintento); const w = ws; ws = null; unido = false; if (w) { w.onclose = w.onmessage = w.onerror = null; w.close(); } }
  function otraVez() { suelta(); if (clave) { tanda = Math.min(tanda + 1, 6); reintento = setTimeout(conecta, Math.min(6e4, 1000 * 2 ** tanda)); } }
  const pon = (topic, event, payload) => ws.send(JSON.stringify({ topic, event, payload, ref: String(++nRef), join_ref: '1' }));
  function conecta() {
    suelta(); if (!clave) return; const w = ws = new WebSocket(Nube.DIRECTO), mio = tema;
    w.onopen = () => { vivoAun = true; pon(mio, 'phx_join', { config: { broadcast: { ack: false, self: false }, presence: { key: '' }, postgres_changes: [], private: false } }); latido = setInterval(() => { if (!vivoAun) { otraVez(); return; } vivoAun = false; pon('phoenix', 'heartbeat', {}); }, 25000); };
    w.onmessage = (e) => {
      vivoAun = true; let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.topic !== mio) return;
      if (m.event === 'phx_reply' && !unido) { if (m.payload?.status === 'ok') { unido = true; tanda = 0; Vivo.al('canal', true); } else otraVez(); }
      else if (m.event === 'phx_close' || m.event === 'phx_error') otraVez();
      else if (m.event === 'broadcast' && m.payload?.event === 'm') { const d = String(m.payload.payload?.d || ''), l = llave; entra = entra.then(async () => { let x; try { x = JSON.parse(new TextDecoder().decode(await abre(l, d))); } catch { return; } if (x.a === yo && Math.abs(Date.now() - x.h) < 9e4) await llega(x); }).catch((x) => console.log('vivo:', x.message)); }
    };
    w.onclose = w.onerror = () => { if (ws === w) otraVez(); };
  }
  /** Manda a otro aparato. Van en el orden en que se piden */
  const manda = (a, q, m = {}) => { sale = sale.then(async () => { if (!unido) return; const d = await cierra(llave, txt(JSON.stringify({ ...m, q, a, de: yo, h: Date.now() }))); if (unido) pon(tema, 'broadcast', { type: 'broadcast', event: 'm', payload: { d } }); }).catch((x) => console.log('vivo:', x.message)); return sale; };
  async function hayCanal(ms = 6000) { if (!unido && clave) { tanda = 0; if (!ws) conecta(); } for (const t = Date.now(); !unido && Date.now() - t < ms;) await espera(100); return unido; }

  // ---- Conexión directa entre dos aparatos ----
  const HIELO = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] };
  const VIDEO = { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 20, max: 24 } }, AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  function par(x, alUnir, alCaer) {
    const pc = new RTCPeerConnection(HIELO); let caida = 0; x.pc = pc; x.hielos = x.hielos || []; x.suyo = new MediaStream();
    pc.onicecandidate = (e) => { if (!e.candidate) return; const f = () => manda(x.para, 'hielo', { ll: x.ll, c: e.candidate.toJSON() }); if (x.retiene) x.retiene.push(f); else f(); };
    pc.ontrack = (e) => { x.suyo.addTrack(e.track); };
    pc.onconnectionstatechange = () => { clearTimeout(caida); if (pc.connectionState === 'connected') { x.unida = true; alUnir(); } else if (pc.connectionState === 'failed') alCaer(); else if (pc.connectionState === 'disconnected') caida = setTimeout(alCaer, 8000); };
    return pc;
  }
  const hielo = async (x, c) => { if (!x.pc?.remoteDescription) { (x.hielos = x.hielos || []).push(c); return; } try { await x.pc.addIceCandidate(c); } catch {} };
  const remota = async (x, d) => { await x.pc.setRemoteDescription(d); for (const c of x.hielos.splice(0)) await hielo(x, c); };
  const apaga = (st) => st?.getTracks().forEach((t) => t.stop());

  // ---- Llamadas ----
  let c = null;
  const mia = (m) => c && c.ll === m.ll && c.para === m.de;
  function plazo(ms, como) { clearTimeout(c.reloj); const x = c; c.reloj = setTimeout(() => { if (c === x) { manda(x.para, 'fin', { ll: x.ll }); acaba(como); } }, ms); }
  function acaba(como) { if (!c) return; const x = c; c = null; clearTimeout(x.reloj); x.pc?.close(); apaga(x.mio); Vivo.al('acaba', como, x); }
  /** Pide micrófono y, si toca, cámara. Sin cámara, la llamada sigue solo con voz */
  async function toma(x) {
    let st; try { st = await Vivo.medios({ audio: AUDIO, video: x.v ? VIDEO : false }); }
    catch (e) { if (!x.v) throw e; st = await Vivo.medios({ audio: AUDIO, video: false }); x.sinCamara = true; }
    if (c !== x) { apaga(st); throw new Error('ya no'); } x.mio = st; x.cam = st.getVideoTracks().length > 0; Vivo.al('mia', st);
  }
  async function llama(para, n, v) {
    if (c) return; const x = c = { ll: azar(), para, n, v, llamo: true, estado: 'llama' };
    try { await toma(x); } catch (e) { if (c === x) acaba('medios'); return; }
    if (!await hayCanal()) { if (c === x) acaba('internet'); return; } if (c !== x) return;
    manda(para, 'llama', { ll: x.ll, n: Vivo.nombre(), v }); plazo(8000, 'fallo');
  }
  async function contesta(v) {
    const x = c; if (!x || x.llamo || x.estado !== 'suena') return; x.estado = 'une'; x.v = v; clearTimeout(x.reloj);
    try { await toma(x); } catch (e) { if (c === x) { manda(x.para, 'no', { ll: x.ll }); acaba('medios'); } return; }
    monta(x); plazo(25000, 'corte'); manda(x.para, 'si', { ll: x.ll, cam: x.cam });
  }
  function monta(x) { par(x, () => { if (c !== x) return; clearTimeout(x.reloj); x.estado = 'habla'; x.desde = x.desde || Date.now(); Vivo.al('une', x); }, () => { if (c === x) { manda(x.para, 'fin', { ll: x.ll }); acaba(x.unida ? 'corte' : 'red'); } }); }
  // Los dos lados reservan sitio para voz e imagen: así la cámara se enciende o se apaga a mitad de llamada
  const pistas = (x) => [x.mio.getAudioTracks()[0], x.mio.getVideoTracks()[0]];
  async function llega(m) {
    if (m.q === 'llama') {
      if (!Vivo.atiende) return; if (c || Vivo.ocupado()) { manda(m.de, 'ocupado', { ll: m.ll }); return; }
      c = { ll: String(m.ll), para: m.de, n: String(m.n || 'Alguien de casa').slice(0, 30), v: !!m.v, estado: 'suena' }; manda(m.de, 'suena', { ll: m.ll }); plazo(50000, 'nadie'); Vivo.al('entra', c);
    } else if (m.q === 'orden') await llegaOrden(m);
    else if (mia(m)) {
      const x = c;
      if (m.q === 'suena' && x.llamo && x.estado === 'llama') { x.estado = 'suena'; plazo(48000, 'nadie'); Vivo.al('suena'); }
      else if (m.q === 'si' && x.llamo && !x.pc) {
        x.estado = 'une'; x.suCam = !!m.cam; monta(x); plazo(25000, 'red'); const [a, v] = pistas(x);
        x.pc.addTransceiver(a || 'audio', { direction: 'sendrecv' }); x.pc.addTransceiver(v || 'video', { direction: 'sendrecv' });
        await x.pc.setLocalDescription(await x.pc.createOffer()); manda(x.para, 'oferta', { ll: x.ll, s: x.pc.localDescription.toJSON(), cam: x.cam }); Vivo.al('cam', x);
      } else if (m.q === 'oferta' && !x.llamo && x.pc && !x.pc.remoteDescription) {
        x.suCam = !!m.cam; await remota(x, m.s); const t = x.pc.getTransceivers(), p = pistas(x); for (let i = 0; i < 2 && i < t.length; i++) { t[i].direction = 'sendrecv'; if (p[i]) await t[i].sender.replaceTrack(p[i]); }
        await x.pc.setLocalDescription(await x.pc.createAnswer()); manda(x.para, 'respuesta', { ll: x.ll, s: x.pc.localDescription.toJSON() }); Vivo.al('cam', x);
      } else if (m.q === 'respuesta' && x.llamo && x.pc && !x.pc.remoteDescription) await remota(x, m.s);
      else if (m.q === 'hielo') await hielo(x, m.c);
      else if (m.q === 'cam') { x.suCam = !!m.si; Vivo.al('cam', x); }
      else if (/^(no|ocupado|fin)$/.test(m.q)) acaba(m.q);
    }
    else if (ojo && ojo.ll === m.ll && ojo.para === m.de) await sigueOjo(m);
    else if (vista && vista.ll === m.ll && vista.para === m.de) await sigueVista(m);
    else if (m.q === 'hecho' && pedidas[m.ll]) pedidas[m.ll](m);
  }
  function cuelga() { if (!c) return; manda(c.para, c.llamo || c.estado !== 'suena' ? 'fin' : 'no', { ll: c.ll }); acaba('yo'); }
  function micro(si) { c?.mio?.getAudioTracks().forEach((t) => { t.enabled = si; }); }
  async function camara(si, cara) {
    const x = c; if (!x?.pc) return false; const s = x.pc.getTransceivers()[1]?.sender; x.mio.getVideoTracks().forEach((t) => { t.stop(); x.mio.removeTrack(t); }); x.cam = false;
    if (si) try { const st = await Vivo.medios({ video: { ...VIDEO, facingMode: cara || 'user' }, audio: false }), t = st.getVideoTracks()[0]; if (c !== x) { apaga(st); return false; } x.mio.addTrack(t); await s?.replaceTrack(t); x.cam = true; } catch (e) { console.log('vivo:', e.message); }
    if (!x.cam) await s?.replaceTrack(null); manda(x.para, 'cam', { ll: x.ll, si: x.cam }); Vivo.al('mia', x.mio); return x.cam;
  }

  // ---- Órdenes firmadas: las manda el móvil del administrador ----
  let firma = null; const pedidas = {};
  /** La llave de este móvil: se crea una vez, se guarda en el navegador y no se puede copiar de él */
  const cajon = (f) => new Promise((ok, no) => { const r = indexedDB.open('centinela', 1); r.onupgradeneeded = () => r.result.createObjectStore('llaves'); r.onerror = () => no(r.error); r.onsuccess = () => { const q = f(r.result.transaction('llaves', 'readwrite').objectStore('llaves')); q.onsuccess = () => { ok(q.result); r.result.close(); }; q.onerror = () => no(q.error); }; });
  async function miLlave() {
    if (firma) return firma.pub; let p = await cajon((s) => s.get('admin'));
    if (!p) { p = await crypto.subtle.generateKey(P256, false, ['sign', 'verify']); await cajon((s) => s.put(p, 'admin')); }
    firma = { ...{ privateKey: p.privateKey }, pub: Nube.b64(await crypto.subtle.exportKey('raw', p.publicKey)) }; return firma.pub;
  }
  async function firmada(para, que, x) { await miLlave(); const o = JSON.stringify({ ...x, que, a: para, t: Date.now(), n: Vivo.nombre() }); return { ll: x.ll, o, p: firma.pub, f: Nube.b64(await crypto.subtle.sign(FIRMA, firma.privateKey, txt(o))) }; }
  /** Manda una orden y espera a que el Centinela diga si la ha hecho */
  async function orden(para, que, x = {}) {
    if (!await hayCanal()) return { ok: false, t: 'No hay conexión. Prueba otra vez.' }; const ll = azar(), m = await firmada(para, que, { ...x, ll });
    return new Promise((ok) => { const fin = (r) => { clearTimeout(t); delete pedidas[ll]; ok(r); }, t = setTimeout(() => fin({ ok: false, t: 'Ese Centinela no contesta. Puede estar apagado o sin internet.' }), 12000); pedidas[ll] = fin; manda(para, 'orden', m); });
  }

  // ---- Órdenes firmadas: las comprueba el Centinela ----
  const vistas = new Map(); let admins = [], miradas = 0;
  async function vale(m) {
    if (Date.now() - miradas > (admins.includes(m.p) ? 6e4 : 5000)) { miradas = Date.now(); admins = await Vivo.admins(); }
    if (!admins.includes(m.p)) return null;
    if (!await crypto.subtle.verify(FIRMA, await crypto.subtle.importKey('raw', Nube.de64(m.p), P256, false, ['verify']), Nube.de64(m.f), txt(m.o))) return null;
    const o = JSON.parse(m.o); if (o.a !== yo || o.ll !== m.ll || Math.abs(Date.now() - o.t) > 9e4 || vistas.has(o.ll)) return null;
    for (const [k, t] of vistas) if (Date.now() - t > 2e5) vistas.delete(k); vistas.set(o.ll, Date.now()); return o;
  }
  async function llegaOrden(m) {
    if (!Vivo.atiende) return; let o = null; try { o = await vale(m); } catch (e) { console.log('vivo:', e.message); }
    const di = (r) => manda(m.de, 'hecho', { ll: m.ll, ...r });
    if (!o) { di({ ok: false, t: 'Este Centinela no te reconoce como administrador.' }); return; }
    if (o.que !== 'mira') { try { di(await Vivo.hace(o)); } catch (e) { di({ ok: false, t: 'No ha podido hacerlo.' }); } return; }
    abreOjo(m.de, o).catch((e) => { console.log('vivo:', e.message); if (ojo?.ll === o.ll) cierraOjo(); di({ ok: false, t: 'No ha podido encender la cámara.' }); });
  }

  // ---- La cámara vista por el administrador ----
  let ojo = null;
  async function abreOjo(para, o) {
    if (ojo) cierraOjo(true); const x = ojo = { ll: o.ll, para, n: String(o.n || 'El administrador').slice(0, 30), sigo: Date.now() }, no = await Vivo.dejaVer(o); if (ojo !== x) return; if (no) { ojo = null; manda(para, 'hecho', { ll: o.ll, ok: false, t: no }); return; } Vivo.al('ojo', x);
    x.mio = await Vivo.medios({ video: { ...VIDEO, frameRate: { ideal: 15, max: 20 } }, audio: false }); if (ojo !== x) { apaga(x.mio); return; }
    // Si el móvil del administrador se cierra o pierde la red, la cámara se apaga sola
    x.reloj = setInterval(() => { if (Date.now() - x.sigo > 25000) cierraOjo(true); }, 3000);
    const d = await crypto.subtle.generateKey(DH, false, ['deriveBits']); x.llave = await crypto.subtle.importKey('raw', await huella(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', Nube.de64(o.dh), DH, false, []) }, d.privateKey, 256)), 'AES-GCM', false, ['encrypt']);
    const pc = par(x, () => {}, () => {}); await remota(x, o.s); const t = pc.getTransceivers()[0]; t.direction = 'sendonly'; await t.sender.replaceTrack(x.mio.getVideoTracks()[0]); await pc.setLocalDescription(await pc.createAnswer());
    manda(para, 'respuesta', { ll: x.ll, s: pc.localDescription.toJSON(), dh: Nube.b64(await crypto.subtle.exportKey('raw', d.publicKey)) });
  }
  function cierraOjo(dilo) { if (!ojo) return; const x = ojo; ojo = null; clearInterval(x.reloj); x.fotos = false; x.pc?.close(); apaga(x.mio); if (dilo) manda(x.para, 'fin', { ll: x.ll }); Vivo.al('ojo', null); }
  async function sigueOjo(m) { if (m.q === 'hielo') await hielo(ojo, m.c); else if (m.q === 'sigo') ojo.sigo = Date.now(); else if (m.q === 'fin') cierraOjo(); else if (m.q === 'fotos' && !ojo.fotos) fotos(ojo); }
  // Si la red del móvil no deja la conexión directa, manda una foto por segundo por el canal, cifrada solo para ese móvil
  async function fotos(x) {
    x.fotos = true; const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = x.mio; await v.play(); const l = document.createElement('canvas');
    while (x.fotos && ojo === x) {
      const z = Math.min(1, 480 / v.videoWidth); l.width = v.videoWidth * z; l.height = v.videoHeight * z; l.getContext('2d').drawImage(v, 0, 0, l.width, l.height);
      const b = await new Promise((r) => l.toBlob(r, 'image/jpeg', .55)); if (b && ws && ws.bufferedAmount < 2e5) await manda(x.para, 'foto', { ll: x.ll, d: await cierra(x.llave, await b.arrayBuffer()) }); await espera(900);
    }
  }
  let vista = null;
  /** al(q, dato): 've' con el vídeo, 'foto' con una dirección de imagen, 'fin' con el motivo */
  async function mira(para, al) {
    if (vista) dejaDeMirar(); const x = vista = { ll: azar(), para, al, retiene: [] }; if (!await hayCanal()) { if (vista === x) { vista = null; al('fin', 'No hay conexión. Prueba otra vez.'); } return; } if (vista !== x) return;
    x.dh = await crypto.subtle.generateKey(DH, false, ['deriveBits']); const pc = par(x, () => { x.directo = true; al('ve', x.suyo); }, () => { if (vista !== x) return; if (x.llave) { x.directo = false; manda(para, 'fotos', { ll: x.ll }); } });
    pc.addTransceiver('video', { direction: 'recvonly' }); await pc.setLocalDescription(await pc.createOffer()); if (vista !== x) return;
    manda(para, 'orden', await firmada(para, 'mira', { ll: x.ll, s: pc.localDescription.toJSON(), dh: Nube.b64(await crypto.subtle.exportKey('raw', x.dh.publicKey)) }));
    x.retiene.forEach((f) => f()); x.retiene = null;
    x.reloj = setInterval(() => manda(para, 'sigo', { ll: x.ll }), 8000); x.nada = setTimeout(() => { if (vista === x && !x.llave) finVista('Ese Centinela no contesta. Puede estar apagado o sin internet.', true); }, 15000);
  }
  async function sigueVista(m) {
    const x = vista;
    if (m.q === 'respuesta' && !x.llave) {
      clearTimeout(x.nada); x.llave = await crypto.subtle.importKey('raw', await huella(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', Nube.de64(m.dh), DH, false, []) }, x.dh.privateKey, 256)), 'AES-GCM', false, ['decrypt']);
      setTimeout(() => { if (vista === x && !x.directo) manda(x.para, 'fotos', { ll: x.ll }); }, 7000); await remota(x, m.s);
    } else if (m.q === 'hielo') await hielo(x, m.c);
    else if (m.q === 'foto' && x.llave && !x.directo) { const u = URL.createObjectURL(new Blob([await abre(x.llave, m.d)], { type: 'image/jpeg' })); x.al('foto', u); if (x.foto) setTimeout(URL.revokeObjectURL, 2000, x.foto); x.foto = u; }
    else if (m.q === 'hecho' && !m.ok) finVista(m.t); else if (m.q === 'fin') finVista('Han apagado la cámara en ese Centinela.');
  }
  function finVista(t, dilo) { if (!vista) return; const x = vista; vista = null; clearInterval(x.reloj); clearTimeout(x.nada); if (dilo) manda(x.para, 'fin', { ll: x.ll }); x.pc?.close(); x.al('fin', t); }
  const dejaDeMirar = () => finVista('', true);

  const Vivo = g.Vivo = {
    prepara, llama, contesta, cuelga, micro, camara, orden, mira, dejaDeMirar, miLlave, cierraOjo: () => cierraOjo(true), hayCanal, llamada: () => c, mirando: () => ojo, unido: () => unido,
    olvida: () => { admins = []; miradas = 0; },
    // Lo que pone cada uno
    atiende: false, al() {}, nombre: () => '', ocupado: () => false, admins: async () => [], hace: async () => ({ ok: false }), dejaVer: async () => 'No disponible.', medios: (q) => navigator.mediaDevices.getUserMedia(q),
  };
  addEventListener('online', () => { if (clave && !unido) { tanda = 0; conecta(); } });
})(typeof window !== 'undefined' ? window : globalThis);
