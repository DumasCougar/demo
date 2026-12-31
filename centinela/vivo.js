/* Voz e imagen en directo. Lo usan Centinela y el Puesto de mando.
   - Para encontrarse usan el canal en directo de Supabase. Lo que va por él viaja cifrado con la clave del hogar, y el nombre del canal sale de esa clave.
   - La voz y la imagen van directas de un aparato a otro (WebRTC), cifradas. Si la red no lo permite, van por ese mismo canal, también cifradas (ver «Puente»). No se graban.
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
      else if (m.event === 'broadcast' && m.payload?.event === 'm') { const d = String(m.payload.payload?.d || ''), l = llave; entra = entra.then(async () => { let x; try { const b = await abre(l, d); if (b[0] === 255) { const n = b[1] * 256 + b[2]; x = JSON.parse(new TextDecoder().decode(b.subarray(3, 3 + n))); x.b = b.slice(3 + n); } else x = JSON.parse(new TextDecoder().decode(b)); } catch { return; } if (x.a === '*' && x.q === 'cambio' && x.de !== yo) { Vivo.al('cambio'); return; } if (x.a === yo && Math.abs(Date.now() - x.h) < 9e4) await llega(x); }).catch((x) => console.log('vivo:', x.message)); }
    };
    w.onclose = w.onerror = () => { if (ws === w) otraVez(); };
  }
  /** Manda a otro aparato. Van en el orden en que se piden */
  const manda = (a, q, m = {}, bin) => { sale = sale.then(async () => { if (!unido) return; let p = txt(JSON.stringify({ ...m, q, a, de: yo, h: Date.now() })); if (bin) { const r = new Uint8Array(3 + p.length + bin.length); r[0] = 255; r[1] = p.length >> 8; r[2] = p.length & 255; r.set(p, 3); r.set(bin, 3 + p.length); p = r; } const d = await cierra(llave, p); if (unido) pon(tema, 'broadcast', { type: 'broadcast', event: 'm', payload: { d } }); }).catch((x) => console.log('vivo:', x.message)); return sale; };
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
  function acaba(como) { if (!c) return; const x = c; c = null; clearTimeout(x.reloj); clearTimeout(x.prueba); x.pc?.close(); quitaPuente(x); apaga(x.mio); if (x.alta) { x.alta.pause(); x.alta.srcObject = null; } Vivo.al('acaba', como, x); }
  /** Pide micrófono y, si toca, cámara. Sin cámara, la llamada sigue solo con voz */
  async function toma(x) {
    let st; try { st = await Vivo.medios({ audio: AUDIO, video: x.v ? VIDEO : false }); }
    catch (e) { if (!x.v) throw e; st = await Vivo.medios({ audio: AUDIO, video: false }); x.sinCamara = true; }
    if (c !== x) { apaga(st); throw new Error('ya no'); } x.mio = st; x.cam = st.getVideoTracks().length > 0; Vivo.al('mia', st);
  }
  async function llama(para, n, v) {
    if (c) return; preparaSonido(); const x = c = { ll: azar(), para, n, v, llamo: true, estado: 'llama' };
    try { await toma(x); } catch (e) { if (c === x) acaba('medios'); return; }
    if (!await hayCanal()) { if (c === x) acaba('internet'); return; } if (c !== x) return;
    manda(para, 'llama', { ll: x.ll, n: Vivo.nombre(), v }); plazo(8000, 'fallo');
  }
  async function contesta(v) {
    const x = c; if (!x || x.llamo || x.estado !== 'suena') return; preparaSonido(); x.estado = 'une'; x.v = v; clearTimeout(x.reloj);
    try { await toma(x); } catch (e) { if (c === x) { manda(x.para, 'no', { ll: x.ll }); acaba('medios'); } return; }
    monta(x); plazo(25000, 'corte'); manda(x.para, 'si', { ll: x.ll, cam: x.cam });
  }
  // Si la última vez hizo falta el puente, la siguiente no se espera tanto
  const recuerda = (si) => { try { if (si) localStorage.setItem('vivo.puente', Date.now()); else localStorage.removeItem('vivo.puente'); } catch {} };
  const paciencia = () => { try { if (Date.now() - localStorage.getItem('vivo.puente') < 6048e5) return Vivo.paciencia / 2.5; } catch {} return Vivo.paciencia; };
  // El sonido va en su propio reproductor: junto a un vídeo que no manda imagen, el navegador no lo arranca
  function altavoz(x) { const e = x.alta = x.alta || new Audio(); e.autoplay = true; e.srcObject = new MediaStream(x.suyo.getAudioTracks()); e.play().catch((f) => console.log('vivo: altavoz', f.message)); }
  function monta(x) {
    par(x, () => { if (c !== x || x.puente) return; recuerda(false); clearTimeout(x.reloj); clearTimeout(x.prueba); x.estado = 'habla'; x.desde = x.desde || Date.now(); altavoz(x); Vivo.al('une', x); }, () => { if (c === x) ponPuente(x); });
    x.prueba = setTimeout(() => { if (c === x && !x.unida) { recuerda(true); ponPuente(x); } }, paciencia());
  }

  // ---- Puente: cuando la red no deja conectar los dos aparatos, la voz y la imagen van por el canal ----
  // Voz a 16 kHz en trozos de 80 ms (8 bits, ley mu) y unas tres imágenes por segundo. En silencio no manda voz
  let ctx = null;
  function preparaSonido() { try { if (!ctx) ctx = new (g.AudioContext || g.webkitAudioContext)({ latencyHint: 'interactive' }); if (ctx.state !== 'running') ctx.resume().catch(() => {}); } catch (e) { console.log('vivo:', e.message); } }
  const aMu = (v) => { const s = v < 0 ? 128 : 0, m = Math.min(1, Math.abs(v)); return s | Math.round(Math.log(1 + 255 * m) / Math.log(256) * 127); }, DE_MU = Float32Array.from({ length: 256 }, (_, i) => (i & 128 ? -1 : 1) * (256 ** ((i & 127) / 127) - 1) / 255);
  const OYE = `registerProcessor('oye', class extends AudioWorkletProcessor { constructor() { super(); this.b = new Float32Array(1280); this.n = 0; this.p = 0; this.s = 0; this.k = 0; }
    process(e) { const x = e[0][0]; if (x) { const paso = sampleRate / 16000; for (let i = 0; i < x.length; i++) { this.s += x[i]; this.k++; this.p++; if (this.p >= paso) { this.p -= paso; this.b[this.n++] = this.s / this.k; this.s = 0; this.k = 0; if (this.n === 1280) { this.port.postMessage(this.b.slice()); this.n = 0; } } } } return true; } });`;
  async function ponPuente(x, avisado) {
    if (x.puente) return; x.puente = { visto: Date.now(), toca: 0 }; const p = x.puente; clearTimeout(x.reloj); clearTimeout(x.prueba);
    if (!avisado) manda(x.para, 'puente', { ll: x.ll }); if (x.pc) { x.pc.onconnectionstatechange = null; x.pc.close(); }
    preparaSonido(); x.suyo = new MediaStream();
    // Se da por conectada en cuanto hay por dónde oír; el micrófono se engancha a continuación
    let ya = false; const en = () => {
      if (ya) return; ya = true;
      p.reloj = setInterval(() => { manda(x.para, 'sigue', { ll: x.ll }); if (Date.now() - p.visto > 15000) { manda(x.para, 'fin', { ll: x.ll }); acaba('corte'); } }, 3000);
      imagenes(x); x.unida = true; x.estado = 'habla'; x.desde = x.desde || Date.now(); altavoz(x); Vivo.al('une', x);
    };
    try {
      p.sale = ctx.createMediaStreamDestination(); x.suyo.addTrack(p.sale.stream.getAudioTracks()[0]);
      p.lienzo = document.createElement('canvas'); p.lienzo.width = 320; p.lienzo.height = 240; p.lienzo.getContext('2d').fillRect(0, 0, 320, 240); x.suyo.addTrack(p.lienzo.captureStream(10).getVideoTracks()[0]);
      en(); p.entra = ctx.createMediaStreamSource(new MediaStream(x.mio.getAudioTracks())); let calla = 0;
      const trozo = (f) => { if (c !== x) return; let e = 0; for (const v of f) e += v * v; calla = Math.sqrt(e / f.length) < .0025 ? calla + 1 : 0; if (calla > 8 || (ws && ws.bufferedAmount > 6e4)) return; manda(x.para, 'voz', { ll: x.ll }, Uint8Array.from(f, aMu)); };
      try { const u = URL.createObjectURL(new Blob([OYE], { type: 'text/javascript' })); await Promise.race([ctx.audioWorklet.addModule(u), espera(3000).then(() => { throw new Error('tarda'); })]); p.oye = new AudioWorkletNode(ctx, 'oye', { numberOfOutputs: 1 }); p.oye.port.onmessage = (e) => trozo(e.data); }
      catch (e) { // sin worklets, a la antigua
        console.log('vivo: sin worklet', e.message); p.oye = ctx.createScriptProcessor(2048, 1, 1); const paso = ctx.sampleRate / 16000; let q = [], r = 0;
        p.oye.onaudioprocess = (a) => { const z = a.inputBuffer.getChannelData(0); for (; r < z.length; r += paso) q.push(z[Math.floor(r)]); r -= z.length; while (q.length >= 1280) trozo(Float32Array.from(q.splice(0, 1280))); };
      }
      if (c !== x) { quitaPuente(x); return; }
      const mudo = ctx.createGain(); mudo.gain.value = 0; p.entra.connect(p.oye); p.oye.connect(mudo); mudo.connect(ctx.destination);
    } catch (e) { console.log('vivo: puente', e.message); en(); }
  }
  function quitaPuente(x) { const p = x.puente; if (!p) return; clearInterval(p.reloj); try { p.entra?.disconnect(); p.oye?.disconnect(); if (p.oye?.port) p.oye.port.onmessage = null; } catch {} apaga(x.suyo); if (ctx && !c) { const k = ctx; ctx = null; k.close().catch(() => {}); } }
  const enJpeg = async (v, l, ancho, q) => { if (!v.videoWidth) return null; const z = Math.min(1, ancho / Math.max(v.videoWidth, v.videoHeight)); l.width = Math.round(v.videoWidth * z); l.height = Math.round(v.videoHeight * z); l.getContext('2d').drawImage(v, 0, 0, l.width, l.height); const b = await new Promise((r) => l.toBlob(r, 'image/jpeg', q)); return b && new Uint8Array(await b.arrayBuffer()); };
  async function imagenes(x) {
    const v = document.createElement('video'), l = document.createElement('canvas'); let de = null; v.muted = true; v.playsInline = true;
    while (c === x) {
      const t = x.cam ? x.mio.getVideoTracks()[0] : null; if (t && t !== de) { v.srcObject = new MediaStream([t]); v.play().catch(() => {}); } de = t;
      if (t && ws && ws.bufferedAmount < 3e4) try { const b = await enJpeg(v, l, 400, .5); if (b) await manda(x.para, 'cuadro', { ll: x.ll }, b); } catch (e) { console.log('vivo:', e.message); } await espera(300);
    }
    v.srcObject = null;
  }
  function suena(x, b) {
    const p = x.puente; if (!p?.sale || ctx?.state !== 'running') { ctx?.resume?.().catch(() => {}); return; }
    const f = ctx.createBuffer(1, b.length, 16000), d = f.getChannelData(0); for (let i = 0; i < b.length; i++) d[i] = DE_MU[b[i]];
    const a = ctx.currentTime; if (p.toca < a) p.toca = a + .16; else if (p.toca > a + .7) return; // muy retrasado: se salta para volver al directo
    const s = ctx.createBufferSource(); s.buffer = f; s.connect(p.sale); s.start(p.toca); p.toca += f.duration; p.voz = (p.voz || 0) + 1;
  }
  async function cuadro(x, b) { const p = x.puente; if (!p?.lienzo || p.pinta) return; p.pinta = true; try { const i = await createImageBitmap(new Blob([b], { type: 'image/jpeg' })); if (p.lienzo.width !== i.width || p.lienzo.height !== i.height) { p.lienzo.width = i.width; p.lienzo.height = i.height; } p.lienzo.getContext('2d').drawImage(i, 0, 0); i.close(); p.cuadros = (p.cuadros || 0) + 1; } finally { p.pinta = false; } }
  // Los dos lados reservan sitio para voz e imagen: así la cámara se enciende o se apaga a mitad de llamada
  const pistas = (x) => [x.mio.getAudioTracks()[0], x.mio.getVideoTracks()[0]];
  async function llega(m) {
    if (m.q === 'llama') {
      if (!Vivo.atiende) return; if (c || Vivo.ocupado()) { manda(m.de, 'ocupado', { ll: m.ll }); return; }
      c = { ll: String(m.ll), para: m.de, n: String(m.n || 'Alguien de casa').slice(0, 30), v: !!m.v, estado: 'suena' }; manda(m.de, 'suena', { ll: m.ll }); plazo(50000, 'nadie'); Vivo.al('entra', c);
    } else if (m.q === 'orden') await llegaOrden(m);
    else if (mia(m)) {
      const x = c; if (x.puente) x.puente.visto = Date.now();
      if (m.q === 'puente') { if (x.mio && x.estado !== 'suena') ponPuente(x, true).catch((e) => console.log('vivo:', e.message)); }
      else if (m.q === 'voz') { if (x.puente && m.b) suena(x, m.b); }
      else if (m.q === 'cuadro') { if (x.puente && m.b) cuadro(x, m.b).catch(() => {}); }
      else if (m.q === 'sigue') { /* solo para saber que sigue ahí */ }
      else if (x.puente && /^(oferta|respuesta|hielo)$/.test(m.q)) { /* llega tarde: ya va por el puente */ }
      else if (m.q === 'suena' && x.llamo && x.estado === 'llama') { x.estado = 'suena'; plazo(48000, 'nadie'); Vivo.al('suena'); }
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
    const x = c; if (!x?.pc) return false; const s = x.puente ? null : x.pc.getTransceivers()[1]?.sender; x.mio.getVideoTracks().forEach((t) => { t.stop(); x.mio.removeTrack(t); }); x.cam = false;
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
      if (ws && ws.bufferedAmount < 6e4) { const b = await enJpeg(v, l, 480, .5); if (b) await manda(x.para, 'foto', { ll: x.ll }, deB64(await cierra(x.llave, b))); } await espera(400);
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
      setTimeout(() => { if (vista === x && !x.directo) manda(x.para, 'fotos', { ll: x.ll }); }, paciencia()); await remota(x, m.s);
    } else if (m.q === 'hielo') await hielo(x, m.c);
    else if (m.q === 'foto' && x.llave && !x.directo) { const u = URL.createObjectURL(new Blob([await abre(x.llave, m.b ? aB64(m.b) : m.d)], { type: 'image/jpeg' })); x.al('foto', u); if (x.foto) setTimeout(URL.revokeObjectURL, 2000, x.foto); x.foto = u; }
    else if (m.q === 'hecho' && !m.ok) finVista(m.t); else if (m.q === 'fin') finVista('Han apagado la cámara en ese Centinela.');
  }
  function finVista(t, dilo) { if (!vista) return; const x = vista; vista = null; clearInterval(x.reloj); clearTimeout(x.nada); if (dilo) manda(x.para, 'fin', { ll: x.ll }); x.pc?.close(); x.al('fin', t); }
  const dejaDeMirar = () => finVista('', true);

  const Vivo = g.Vivo = {
    // Avisa a los demás de que hay algo nuevo, para que lo traigan ya
    cambio: () => { if (unido) manda('*', 'cambio'); },
    prepara, llama, contesta, cuelga, micro, camara, orden, mira, dejaDeMirar, miLlave, cierraOjo: () => cierraOjo(true), hayCanal, llamada: () => c, mirando: () => ojo, unido: () => unido,
    olvida: () => { admins = []; miradas = 0; },
    // Lo que pone cada uno
    paciencia: 6000, // lo que se espera a la conexión directa antes de usar el puente
    atiende: false, al() {}, nombre: () => '', ocupado: () => false, admins: async () => [], hace: async () => ({ ok: false }), dejaVer: async () => 'No disponible.', medios: (q) => navigator.mediaDevices.getUserMedia(q),
  };
  addEventListener('online', () => { if (clave && !unido) { tanda = 0; conecta(); } });
})(typeof window !== 'undefined' ? window : globalThis);
