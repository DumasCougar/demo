/* Conexión con la cuenta de Rancho (Supabase). La usan Centinela y el Puesto de mando.
   - La lista de la compra es la de Rancho: tabla rancho_items.
   - Lo demás (listas nuevas, recordatorios, mensajes, familia, aparatos) va en centinela_datos.
   Los cambios se guardan en una cola y se mandan cuando hay internet. */
(function (g) {
  const URL_ = 'https://gnhwgcsafiugqzkexblj.supabase.co', CLAVE = 'sb_publishable_YuSfwgApmlm0xcBwTAvN_Q_8KMisif4';
  const lee = (k, d) => { try { return JSON.parse(localStorage.getItem('nube.' + k)) ?? d; } catch { return d; } };
  const pon = (k, v) => { try { v == null ? localStorage.removeItem('nube.' + k) : localStorage.setItem('nube.' + k, JSON.stringify(v)); } catch {} };
  let ses = lee('sesion', null), hogar = lee('hogar', null), cola = lee('cola', {}), refresco = null;
  class Fallo extends Error { constructor(m, e, c) { super(m); this.estado = e; this.codigo = c; } }
  async function pide(camino, { metodo = 'GET', cuerpo, prefer, libre } = {}) {
    if (!libre) await alDia();
    const h = { apikey: CLAVE, 'Content-Type': 'application/json' };
    if (!libre) h.Authorization = 'Bearer ' + ses.a;
    if (prefer) h.Prefer = prefer;
    const r = await fetch(URL_ + camino, { method: metodo, headers: h, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch {}
    if (!r.ok) throw new Fallo(j?.error_description || j?.msg || j?.message || `Error ${r.status}`, r.status, j?.code || j?.error_code);
    return j;
  }
  function guardaSesion(j) { ses = { a: j.access_token, r: j.refresh_token, fin: Date.now() + (j.expires_in || 3600) * 1000, correo: j.user?.email || ses?.correo, id: j.user?.id || ses?.id }; pon('sesion', ses); }
  async function alDia() {
    if (!ses) throw new Fallo('Sin sesión', 401);
    if (ses.fin - 6e4 > Date.now()) return;
    // El código de renovación vale una sola vez: que no lo pidan dos a la vez
    refresco = refresco || pide('/auth/v1/token?grant_type=refresh_token', { metodo: 'POST', cuerpo: { refresh_token: ses.r }, libre: true })
      .then(guardaSesion, (e) => { if (e.estado === 400 || e.estado === 401) { ses = null; pon('sesion', null); } throw e; }).finally(() => { refresco = null; });
    await refresco;
  }
  async function entra(correo, clave) {
    let j;
    try { j = await pide('/auth/v1/token?grant_type=password', { metodo: 'POST', cuerpo: { email: correo.trim(), password: clave }, libre: true }); }
    catch (e) { throw new Fallo(e.estado === 400 ? 'El correo o la contraseña no son correctos.' : e.estado ? e.message : 'No hay internet.', e.estado); }
    guardaSesion(j);
    const yo = await pide('/rest/v1/rpc/rancho_me', { metodo: 'POST', cuerpo: {} });
    const h = yo?.ok ? await pide('/rest/v1/rancho_households?select=id,name&order=created_at.asc') : [];
    if (!h.length) { await sal(); throw new Fallo(yo?.ok ? 'Esa cuenta no tiene ningún hogar en Rancho.' : 'Esa cuenta no tiene acceso a Rancho.'); }
    if (h.length === 1) elige(h[0]);
    return h;
  }
  function elige(h) { hogar = { id: h.id, n: h.name }; pon('hogar', hogar); cola = {}; pon('cola', cola); }
  /* Enlace por QR: el aparato inventa una llave y enseña un código; quien está en el Puesto de mando lo acepta. No hace falta contraseña. */
  const azar = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
  const rpc = (f, cuerpo, libre) => pide('/rest/v1/rpc/centinela_' + f, { metodo: 'POST', cuerpo, libre });
  let enlace = null;
  async function pideEnlace(aparato) {
    if (enlace && enlace.hasta > Date.now()) return enlace;
    const e = { llave: azar(32), codigo: azar(16), hasta: Date.now() + 12 * 6e4 };
    await rpc('pide', { p_token: e.llave, p_codigo: e.codigo, p_aparato: aparato }, true);
    e.url = 'https://dumascougar.github.io/demo/centinela/#enlaza=' + e.codigo; e.marca = marca(e.codigo); enlace = e; return e;
  }
  const marca = (c) => c.slice(-4).toUpperCase();
  /** true si ya lo han aceptado */
  async function miraEnlace() {
    if (!enlace) return false;
    const r = await rpc('lee', { p_token: enlace.llave }, true); if (r.estado !== 'ok') return false;
    ses = { llave: enlace.llave }; pon('sesion', ses); enlace = null; elige(r.hogar); return true;
  }
  const acepta = (codigo) => rpc('enlaza', { p_codigo: codigo, p_household: hogar.id });
  const quita = (aparato) => rpc('quita', { p_household: hogar.id, p_aparato: aparato }).catch((e) => { if (e.estado !== 404) throw e; });
  async function conLlave() {
    const k = Object.keys(cola), van = k.map((x) => [x, JSON.stringify(cola[x])]), de = (t) => van.filter((x) => x[0].startsWith(t + ':')).map((x) => JSON.parse(x[1]));
    const vale = !k.length || await rpc('sube', { p_token: ses.llave, p_compra: de('c'), p_datos: de('d') }, true);
    const r = vale ? await rpc('lee', { p_token: ses.llave }, true) : { estado: 'fuera' };
    if (r.estado !== 'ok') { ses = null; pon('sesion', null); throw new Fallo('Este Centinela ya no está enlazado.', 401); }
    for (const [x, v] of van) if (JSON.stringify(cola[x]) === v) delete cola[x];
    pon('cola', cola); if (r.hogar.name !== hogar.n) { hogar.n = r.hogar.name; pon('hogar', hogar); }
    return { compra: r.compra, otras: r.listas ? junta(r.listas, r.otras) : null, datos: r.datos, pendiente: (t) => Object.keys(cola).some((x) => x.startsWith(t + ':')) };
  }
  async function sal() { if (ses?.llave) rpc('deja', { p_token: ses.llave }, true).catch(() => {}); const a = ses?.a; ses = null; hogar = null; cola = {}; ['sesion', 'hogar', 'cola'].forEach((k) => pon(k, null)); if (a) fetch(URL_ + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: CLAVE, Authorization: 'Bearer ' + a } }).catch(() => {}); }

  const TABLA = { c: 'rancho_items', d: 'centinela_datos' };
  const NUEVO = { kind: 'shop', name: '', qty: '', section: 'Otros', done: false, deleted: false, source: 'Centinela', updated_by: 'Centinela', list: '', note: '' };
  /** t: 'c' (compra) o 'd' (dato). fila: con id y, en los datos, kind. */
  function manda(t, fila) {
    if (!hogar) return;
    const r = t === 'c' ? Object.fromEntries(['id', ...Object.keys(NUEVO)].map((k) => [k, fila[k] ?? NUEVO[k]])) : { id: fila.id, kind: fila.kind, data: fila.data || {}, deleted: !!fila.deleted };
    cola[`${t}:${r.kind}:${r.id}`] = { ...r, household_id: hogar.id }; pon('cola', cola);
  }
  /** Las otras listas de Rancho: [{n, items}] */
  const junta = (nombres, filas) => (Array.isArray(nombres) ? nombres : []).map((n) => ({ n, items: (filas || []).filter((x) => x.list === n) }));
  /** Crea en Rancho una lista con ese nombre, si no la hay */
  async function creaEnRancho(n) {
    if (ses.llave) { if (await rpc('lista', { p_token: ses.llave, p_nombre: n }, true) !== true) throw new Fallo('No enlazado', 401); return; }
    const h = await pide(`/rest/v1/rancho_households?select=settings&id=eq.${hogar.id}`), s = h[0]?.settings || {}, l = Array.isArray(s.lists) ? s.lists : [];
    if (!l.includes(n)) await pide(`/rest/v1/rancho_households?id=eq.${hogar.id}`, { metodo: 'PATCH', cuerpo: { settings: { ...s, lists: [...l, n] } }, prefer: 'return=minimal' });
  }
  let sinTabla = false;
  async function vacia(t) {
    const k = Object.keys(cola).filter((x) => x.startsWith(t + ':')); if (!k.length) return;
    const van = k.map((x) => [x, JSON.stringify(cola[x])]);
    await pide('/rest/v1/' + TABLA[t], { metodo: 'POST', cuerpo: van.map((x) => JSON.parse(x[1])), prefer: 'resolution=merge-duplicates,return=minimal' });
    for (const [x, v] of van) if (JSON.stringify(cola[x]) === v) delete cola[x];
    pon('cola', cola);
  }
  /** Manda lo pendiente y trae lo que hay. datos es null si aún no existe la tabla de Centinela. */
  async function sincroniza() {
    if (!ses || !hogar) return null;
    if (ses.llave) return conLlave();
    await vacia('c');
    const [todo, h] = await Promise.all([pide(`/rest/v1/rancho_items?select=*&household_id=eq.${hogar.id}&kind=eq.shop&deleted=is.false&order=updated_at.desc`), pide(`/rest/v1/rancho_households?select=settings&id=eq.${hogar.id}`)]);
    const compra = todo.filter((x) => !x.list), otras = junta(h[0]?.settings?.lists, todo);
    let datos = null;
    try { await vacia('d'); datos = await pide(`/rest/v1/centinela_datos?select=id,kind,data,updated_at&household_id=eq.${hogar.id}&deleted=is.false&order=updated_at.desc`); sinTabla = false; }
    catch (e) { if (e.estado === 404) sinTabla = true; else throw e; }
    return { compra, otras, datos, pendiente: (t) => Object.keys(cola).some((x) => x.startsWith(t + ':')) };
  }
  // Como en Rancho, para que cada cosa caiga en su sección
  const REGLAS = [['Comida preparada en bote', /(en|de) bote|en conserva|garbanzos cocidos|lentejas cocidas|fabada|pisto|tomate frito|lata de/], ['Snacks', /patatas fritas|chips|snack|galleta|chocolate|palomitas|frutos secos|almendra|nuez|nueces|cacahuete|pistacho|pipas|aceituna|turron/],
    ['Fruta y verdura', /tomat|lechug|cebol|ajo|patat|zanahor|pimient|calabac|berenj|manzan|platan|naranj|limon|fresa|uva|pera|kiwi|espinac|brocol|coliflor|puerro|pepino|aguacat|champi|seta|judia verde|fruta|verdura|perejil/],
    ['Carne', /pollo|ternera|cerdo|lomo|chuleta|carne|pavo|cordero|hamburg|salchich|bacon|jamon|chorizo|costilla/], ['Pescado', /merluza|salmon|atun|bacalao|gamba|langostin|pescado|sardin|boqueron|calamar|mejillon|dorada|lubina|pulpo/],
    ['Lácteos y huevos', /leche|yogur|queso|huevo|nata|mantequilla|kefir/], ['Panadería', /\bpan\b|baguette|bolleria/], ['Congelados', /congelad|helado/], ['Bebidas', /agua|zumo|cerveza|vino|refresco|cafe/], ['Especias y salsas', /sal$|pimienta|oregano|curry|salsa|mostaza|mayonesa|ketchup|vinagre|especia/]];
  const llano = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  /** «2 kilos de patatas» -> {name:'Patatas', qty:'2 kg'} */
  function producto(t) {
    const m = t.match(/^(\d+(?:[.,]\d+)?) (kilos?|kg|gramos?|litros?|l|paquetes?|latas?|botes?|botellas?|docenas?|barras?|cajas?|bolsas?)(?: de)? (.+)$/i), n = !m && t.match(/^(\d+) (.+)$/);
    const u = m && { kilo: 'kg', kilos: 'kg', gramo: 'g', gramos: 'g', litro: 'l', litros: 'l' }[m[2].toLowerCase()], x = (m ? m[3] : n ? n[2] : t).trim();
    return { name: x.charAt(0).toUpperCase() + x.slice(1), qty: m ? `${m[1]} ${u || m[2]}` : n ? n[1] : '', section: (REGLAS.find(([, r]) => r.test(llano(x))) || ['Despensa'])[0] };
  }
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  g.Nube = { creaEnRancho, pideEnlace, miraEnlace, acepta, quita, marca, conQR: () => !!ses?.llave, entra, elige, sal, manda, sincroniza, producto, id, conectada: () => !!(ses && hogar), aMedias: () => !!ses && !hogar, caducada: () => !ses && !!hogar, hogar: () => hogar, correo: () => ses?.correo || '', sinTabla: () => sinTabla, tablas: TABLA };
})(typeof window !== 'undefined' ? window : globalThis);
