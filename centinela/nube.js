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
  async function sal() { const a = ses?.a; ses = null; hogar = null; cola = {}; ['sesion', 'hogar', 'cola'].forEach((k) => pon(k, null)); if (a) fetch(URL_ + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: CLAVE, Authorization: 'Bearer ' + a } }).catch(() => {}); }

  const TABLA = { c: 'rancho_items', d: 'centinela_datos' };
  const NUEVO = { kind: 'shop', name: '', qty: '', section: 'Otros', done: false, deleted: false, source: 'Centinela', updated_by: 'Centinela', list: '', note: '' };
  /** t: 'c' (compra) o 'd' (dato). fila: con id y, en los datos, kind. */
  function manda(t, fila) {
    if (!hogar) return;
    const r = t === 'c' ? Object.fromEntries(['id', ...Object.keys(NUEVO)].map((k) => [k, fila[k] ?? NUEVO[k]])) : { id: fila.id, kind: fila.kind, data: fila.data || {}, deleted: !!fila.deleted };
    cola[`${t}:${r.kind}:${r.id}`] = { ...r, household_id: hogar.id }; pon('cola', cola);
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
    await vacia('c');
    const compra = await pide(`/rest/v1/rancho_items?select=*&household_id=eq.${hogar.id}&kind=eq.shop&list=eq.&deleted=is.false&order=updated_at.desc`);
    let datos = null;
    try { await vacia('d'); datos = await pide(`/rest/v1/centinela_datos?select=id,kind,data,updated_at&household_id=eq.${hogar.id}&deleted=is.false&order=updated_at.desc`); sinTabla = false; }
    catch (e) { if (e.estado === 404) sinTabla = true; else throw e; }
    return { compra, datos, pendiente: (t) => Object.keys(cola).some((x) => x.startsWith(t + ':')) };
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
  g.Nube = { entra, elige, sal, manda, sincroniza, producto, id, conectada: () => !!(ses && hogar), aMedias: () => !!ses && !hogar, caducada: () => !ses && !!hogar, hogar: () => hogar, correo: () => ses?.correo || '', sinTabla: () => sinTabla, tablas: TABLA };
})(typeof window !== 'undefined' ? window : globalThis);
