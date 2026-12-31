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
  function guardaSesion(j) { ses = { a: j.access_token, r: j.refresh_token, fin: Date.now() + (j.expires_in || 3600) * 1000, correo: j.user?.email || ses?.correo, nombre: ses?.nombre, id: j.user?.id || ses?.id }; pon('sesion', ses); }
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
    if (yo?.name) { ses.nombre = yo.name; pon('sesion', ses); }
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
    return { compra: r.compra, datos: r.datos, pendiente: (t) => Object.keys(cola).some((x) => x.startsWith(t + ':')) };
  }
  async function sal() { admin = false; if (ses?.llave) rpc('deja', { p_token: ses.llave }, true).catch(() => {}); const a = ses?.a; ses = null; hogar = null; cola = {}; ['sesion', 'hogar', 'cola'].forEach((k) => pon(k, null)); if (a) fetch(URL_ + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: CLAVE, Authorization: 'Bearer ' + a } }).catch(() => {}); }

  const TABLA = { c: 'rancho_items', d: 'centinela_datos' };
  const NUEVO = { kind: 'shop', name: '', qty: '', section: 'Otros', done: false, deleted: false, source: 'Centinela', updated_by: 'Centinela', list: '', note: '' };
  /** t: 'c' (compra) o 'd' (dato). fila: con id y, en los datos, kind. */
  function manda(t, fila) {
    if (!hogar) return;
    const r = t === 'c' ? Object.fromEntries(['id', ...Object.keys(NUEVO)].map((k) => [k, fila[k] ?? NUEVO[k]])) : { id: fila.id, kind: fila.kind, data: fila.data || {}, deleted: !!fila.deleted };
    cola[`${t}:${r.kind}:${r.id}`] = { ...r, household_id: hogar.id }; pon('cola', cola);
  }
  // Administrador: solo lo es quien lo es en la base de datos. Aquí se pregunta y se apunta la llave de este móvil
  let admin = false;
  async function miraAdmin(pub) {
    admin = false; if (!ses || ses.llave || !hogar) return false; const yo = await rpcA('rancho_me', {}); if (!yo?.admin) return false;
    await rpcA('centinela_apunta', { p_household: hogar.id, p_pub: await pub() }); admin = true; return true;
  }
  const rpcA = (f, cuerpo) => pide('/rest/v1/rpc/' + f, { metodo: 'POST', cuerpo });
  const admins = async () => { try { return (ses?.llave ? await rpc('admins', { p_token: ses.llave }, true) : await rpc('admins', { p_household: hogar.id })) || []; } catch { return []; } };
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
    const compra = (await pide(`/rest/v1/rancho_items?select=*&household_id=eq.${hogar.id}&kind=eq.shop&deleted=is.false&order=updated_at.desc`)).filter((x) => !x.list);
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
  // Icono de cada asunto según lo que dice, y color de cada persona. Los usan Centinela y el Puesto de mando
  const DIBUJOS = {
    tarta: 'M4 20h16M5 20v-8h14v8M5 15.500c2 1.500 3 1.500 4.700 0 1.600 1.500 3 1.500 4.600 0 1.700 1.500 2.700 1.500 4.700 0M8.500 12V8.500M12 12V8.500M15.500 12V8.500M8.500 5.500v.01M12 5.500v.01M15.500 5.500v.01', cruz: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z', diente: 'M12 6.500C10 4.500 5 4 5 9c0 3 1.500 4 2 7 .3 2.500 1 4.500 2.300 4.500 1.700 0 1.200-5 2.700-5s1 5 2.700 5c1.300 0 2-2 2.300-4.500.5-3 2-4 2-7 0-5-5-4.500-7-2.500',
    cole: 'M2.500 9.500 12 5l9.500 4.500L12 14zM6.500 11.500V16c3 2.500 8 2.500 11 0v-4.500M21.500 9.500v5', balon: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17M12 8.500l3.500 2.500-1.300 4H9.800l-1.300-4zM12 3.500v5M15.500 11l4.700-1.500M14.200 15l2.800 4M9.800 15 7 19M8.500 11 3.800 9.500', avion: 'M10.500 13.500 3 11l1.500-1.500 7 .5L16 5c1.200-1.300 3-1.700 3.600-1.100S20 6.500 18.700 7.700L14 12.200l.5 7L13 20.700z', coche: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M6 16v2.500M18 16v2.500M7.500 14h.01M16.500 14h.01',
    cubiertos: 'M7 3.500v6M4.500 3.500v4a2.500 2.500 0 0 0 5 0v-4M7 10v10.500M17 20.500v-7h-2.500c0-5 .5-8.500 2.500-10z', maletin: 'M3.500 8h17v11.500h-17zM9 8V5h6v3M3.500 13h17M12 12v2', telefono: 'M5 4h4l1.500 4.500L8 10.500c1 2.500 3 4.500 5.500 5.500l2-2.500L20 15v4c0 1-1 1.500-2 1.300C10.500 19 5 13.500 3.700 6 3.500 5 4 4 5 4', pata: 'M12 12c-2.500 0-5 2.500-5 5 0 3 3 2 5 2s5 1 5-2c0-2.500-2.500-5-5-5M6 10.500v.01M9.500 6.500v.01M14.500 6.500v.01M18 10.500v.01',
    pastilla: 'M5.500 12.500l7-7a4.200 4.200 0 0 1 6 6l-7 7a4.200 4.200 0 0 1-6-6M9 9l6 6', tijeras: 'M6 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M6 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M8 8.500 20 17M8 15.500 20 7', basura: 'M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13M10 11v5M14 11v5', fiesta: 'M4 20.500 9 8l7 7zM14 7c0-2 1-3.500 3-3.500M17 11c1.500-1.500 3-1.500 4-1M12.500 4v.01M19.500 6.500v.01M20 15v.01', campana: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4', cine: 'M3.500 6h17v12h-17zM10 9.500v5l4.500-2.500z', cama: 'M3 19V6M3 16h18v3M21 16v-2.500a3.500 3.500 0 0 0-3.500-3.500H11v6M7 13.500a1.800 1.800 0 1 0 0-3.600 1.800 1.800 0 0 0 0 3.600',
    regalo: 'M4 11h16v9H4zM3 7.500h18V11H3zM12 7.500V20M12 7.500C9 7.500 7 6.500 7 5s3.500-2 5 2.500C13.500 3 17 3.500 17 5s-2 2.500-5 2.500', cesta: 'M3 9h18l-2 11H5zM8 9l3-5.500M16 9l-3-5.500M9.500 13v3.500M14.500 13v3.500', papeles: 'M6 3.500h8l4 4v13H6zM14 3.500v4h4M9 12h6M9 16h6', calendario: 'M4 6h16v14H4zM4 10.500h16M8.500 3.500V8M15.500 3.500V8',
  };
  const TIPOS = [['tarta', /cumple|aniversario/], ['diente', /dentista|ortodon|muela|diente|empaste/], ['pata', /veterinari|perr|gat[oa]\b|mascota/], ['pastilla', /pastilla|medicin|antibiotic|jarabe|farmacia|vitamina/], ['coche', /coche|taller|\bitv\b|gasolina|moto\b|parking/], ['cruz', /medic|doctor|hospital|clinica|pediatr|analisis|vacuna|consulta|revision|fisio|oculista|psicolog|ambulatorio|centro de salud|ginecolog|radiografia/], ['tijeras', /peluquer|barber|corte de pelo|depila|unas\b/],
    ['avion', /viaje|vuelo|avion|aeropuerto|vacacion|tren\b|hotel|excursion/], ['balon', /partido|futbol|entren|gimnasio|gym|padel|tenis|baloncesto|natacion|piscina|carrera|deporte|judo|karate/], ['cole', /cole\b|colegio|examen|instituto|clase|tutoria|deberes|escuela|universidad|graduacion|extraescolar/], ['fiesta', /fiesta|boda|bautizo|comunion|nochevieja|navidad|despedida|concierto/], ['regalo', /regalo|reyes/],
    ['cubiertos', /cena|comida|comer|almuerzo|desayuno|restaurante|barbacoa|paella/], ['cine', /cine|pelicula|teatro|serie/], ['telefono', /llamar|llamada|telefono/], ['cesta', /compra|super\b|mercado/], ['basura', /basura|reciclaj/], ['papeles', /pagar|banco|recibo|factura|seguro|notario|hacienda|dni|pasaporte|ayuntamiento|papeles|gestor/], ['maletin', /reunion|trabajo|entrevista|oficina|junta|curso/], ['cama', /dormir|siesta/], ['campana', /alarma|despertador|despertar/]];
  const icono = (t) => { const x = llano(t); return DIBUJOS[(TIPOS.find(([, r]) => r.test(x)) || ['calendario'])[0]]; };
  const TINTA = [['#2F62B5', '#fff'], ['#FFC93C', '#071230'], ['#1F7A5C', '#fff'], ['#B5442C', '#fff'], ['#6A4A9C', '#fff'], ['#C2487F', '#fff'], ['#2A8FA8', '#fff'], ['#8A5A1E', '#fff']];
  /** Color de una persona: el que tiene elegido o, si no, el que le toca por orden. Sin persona, gris azulado */
  function tinta(nombre, personas) {
    const l = personas.slice().sort((a, b) => String(a.n).localeCompare(String(b.n))), i = l.findIndex((x) => llano(x.n) === llano(nombre || ''));
    return i < 0 ? ['#BFD4F2', '#071230'] : TINTA[(Number.isInteger(l[i].c) ? l[i].c : i) % TINTA.length];
  }
  /* Lo que se repite. rep: 'd' cada día, 's135' esos días de la semana (0 domingo), 'm5' el día 5 de cada mes, 'a0312' cada 12 de marzo */
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'], MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  /** La siguiente vez que toca después de «desde», a la misma hora */
  function prox(cuando, rep, desde = Date.now()) {
    const c = new Date(cuando), h = [c.getHours(), c.getMinutes()], b = new Date(Math.max(desde, +c - 1)), k = rep[0], z = (a, m, d) => new Date(a, m, Math.min(d, new Date(a, m + 1, 0).getDate()), ...h);
    for (let i = 0; i < 400; i++) {
      const d = k === 'm' ? z(b.getFullYear(), b.getMonth() + i, +rep.slice(1)) : k === 'a' ? z(b.getFullYear() + i, +rep.slice(1, 3) - 1, +rep.slice(3)) : new Date(b.getFullYear(), b.getMonth(), b.getDate() + i, ...h);
      if (+d > desde && +d >= +c && (k !== 's' || rep.includes(String(d.getDay())))) return +d;
    }
    return cuando;
  }
  /** ¿Cae en ese día? (dia: medianoche) */
  const cae = (a, dia) => { const e = a.desde || a.cuando, c = new Date(e).setHours(0, 0, 0, 0); return dia === c || (!!a.hasta && dia > c && dia <= a.hasta) || (!!a.rep && dia > c && new Date(prox(e, a.rep, dia - 1)).setHours(0, 0, 0, 0) === dia); };
  /** Líneas del calendario: solo lo que dura varios días. dias: medianoches seguidas empezando en lunes. Devuelve, por día, hasta «max» líneas {a, fila, ini, fin}.
      Cada asunto va siempre a la misma altura, para que la línea salga continua */
  function lineas(avisos, dias, max = 2) {
    const r = dias.map(() => []), l = avisos.filter((a) => a.hasta).sort((a, b) => dia0(a.cuando) - dia0(b.cuando) || b.hasta - a.hasta);
    for (const a of l) for (let s = 0; s < dias.length; s += 7) { const v = dias.map((d, i) => i).filter((i) => i >= s && i < s + 7 && cae(a, dias[i])); if (!v.length) continue; const f = libre(r, v, max); if (f >= 0) for (const i of v) r[i].push({ a, fila: f, ini: dias[i] === dia0(a.cuando), fin: dias[i] === a.hasta }); }
    return r;
  }
  /** Lo que es solo de ese día, por hora: se marca con un cuadro */
  const deUnDia = (avisos, dia) => avisos.filter((a) => !a.hasta && !diario(a) && cae(a, dia)).sort((a, b) => new Date(a.cuando).toTimeString() < new Date(b.cuando).toTimeString() ? -1 : 1);
  /** El cuadro: de un color o, si hay varias cosas, partido en dos o tres. cols: [[fondo, tinta], …] */
  function cuadro(cols) {
    const c = cols.slice(0, 3), n = c.length, bg = n === 1 ? `linear-gradient(${c[0][0]},${c[0][0]})` : `linear-gradient(90deg,${c.map(([f], i) => `${f} calc(${i * 100 / n}% + ${i ? 1 : 0}px) calc(${(i + 1) * 100 / n}% - ${i < n - 1 ? 1 : 0}px)${i < n - 1 ? `,transparent 0 calc(${(i + 1) * 100 / n}% + 1px)` : ''}`).join(',')})`;
    return { bg, tinta: c[0][1], mezcla: c.some((x) => x[1] !== c[0][1]) };
  }
  const dia0 = (t) => new Date(t).setHours(0, 0, 0, 0), libre = (r, v, max) => { for (let f = 0; f < max; f++) if (v.every((i) => !r[i].some((x) => x.fila === f))) return f; return -1; };
  /** Cuándo deja de estar pendiente. Lo que dura varios días (hasta: medianoche del último), al acabar ese día */
  const fin = (a) => a.hasta ? new Date(a.hasta).setHours(23, 59, 59, 999) : a.cuando;
  /** «Del lunes 4 al miércoles 6 de enero» */
  function tramo(a) { const x = new Date(a.cuando), y = new Date(a.hasta), f = (d, m) => d.toLocaleDateString('es-ES', { weekday: 'long' }) + ' ' + d.getDate() + (m ? ' de ' + MES[d.getMonth()] : ''); return `del ${f(x, x.getMonth() !== y.getMonth())} al ${f(y, true)}`; }
  /** Lo de casi todos los días no se marca en el calendario: lo taparía entero */
  const diario = (a) => a.rep === 'd' || (a.rep?.[0] === 's' && a.rep.length > 5);
  function cada(rep) {
    if (!rep) return ''; const k = rep[0], x = rep.slice(1);
    if (k === 'd') return 'cada día'; if (k === 'm') return `el día ${+x} de cada mes`; if (k === 'a') return `cada ${+x.slice(2)} de ${MES[+x.slice(0, 2) - 1]}`;
    if (x === '12345') return 'de lunes a viernes'; if (x === '06') return 'los fines de semana';
    const l = [...x].map(Number).sort((a, b) => (a || 7) - (b || 7)).map((d) => DIAS[d]); return `cada ${l.length < 2 ? l[0] : l.slice(0, -1).join(', ') + ' y ' + l.at(-1)}`;
  }

  /* Avisos al móvil (Web Push). Van cifrados de Centinela al móvil: Google o Apple solo los reparten.
     Las claves son del hogar y se guardan con sus datos, en el apartado 'casa'. */
  const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), de64 = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const une = (...l) => { const r = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { r.set(x, i); i += x.length; } return r; }, txt = (t) => new TextEncoder().encode(t), P256 = { name: 'ECDSA', namedCurve: 'P-256' }, DH = { name: 'ECDH', namedCurve: 'P-256' };
  const nuevaClave = () => b64(crypto.getRandomValues(new Uint8Array(32)));
  async function casaNueva() {
    const p = await crypto.subtle.generateKey(P256, true, ['sign', 'verify']);
    return { tipo: 'casa', k: nuevaClave(), pub: b64(await crypto.subtle.exportKey('raw', p.publicKey)), priv: await crypto.subtle.exportKey('jwk', p.privateKey) };
  }
  /** Prepara un aviso para un móvil: a dónde va, el permiso firmado y el cuerpo cifrado (RFC 8291 y 8292) */
  async function sobre(s, mensaje, casa) {
    const S = crypto.subtle, suya = de64(s.keys.p256dh), secreto = de64(s.keys.auth), par = await S.generateKey(DH, true, ['deriveBits']), mia = new Uint8Array(await S.exportKey('raw', par.publicKey)), sal = crypto.getRandomValues(new Uint8Array(16));
    const saca = async (ikm, salt, info, n) => new Uint8Array(await S.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await S.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
    const comun = new Uint8Array(await S.deriveBits({ name: 'ECDH', public: await S.importKey('raw', suya, DH, false, []) }, par.privateKey, 256));
    const ikm = await saca(comun, secreto, une(txt('WebPush: info\0'), suya, mia), 32), llave = await saca(ikm, sal, txt('Content-Encoding: aes128gcm\0'), 16), iv = await saca(ikm, sal, txt('Content-Encoding: nonce\0'), 12);
    const dentro = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, await S.importKey('raw', llave, 'AES-GCM', false, ['encrypt']), une(txt(JSON.stringify(mensaje)), new Uint8Array([2]))));
    const cuerpo = une(sal, new Uint8Array([0, 0, 16, 0, mia.length]), mia, dentro);
    const j = `${b64(txt('{"typ":"JWT","alg":"ES256"}'))}.${b64(txt(JSON.stringify({ aud: new URL(s.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: 'https://dumascougar.github.io/demo/centinela/' })))}`;
    const firma = b64(await S.sign({ name: 'ECDSA', hash: 'SHA-256' }, await S.importKey('jwk', casa.priv, P256, false, ['sign']), txt(j)));
    return { a: s.endpoint, permiso: `vapid t=${j}.${firma}, k=${casa.pub}`, cuerpo: btoa(String.fromCharCode(...cuerpo)) };
  }
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  /** Cómo le habla Centinela: 'ella', 'el' o ''. Lo elegido en Familia; si no se ha elegido, por el nombre cuando está claro */
  function trato(nombre, personas) {
    const ll = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(), k = ll(nombre), p = (personas || []).find((x) => ll(x.n) === k); if (p && typeof p.g === 'string') return p.g;
    const x = k.replace(/[^a-z ]/g, '').trim().split(' ')[0];
    if (/^(luca|borja|bautista|nicola|andrea|yeray|noa|alex|sasha|ariel|cruz|trinidad|reyes)$/.test(x)) return /^(luca|borja|bautista|yeray)$/.test(x) ? 'el' : '';
    if (/^(montse|montserrat|carmen|isabel|raquel|pilar|mar|ines|beatriz|ruth|irene|rocio|consuelo|rosario|mercedes|dolores|belen|nieves|luz|esther|ester|miriam|iris|lourdes|leire|maite|soledad|remedios|angeles|amparo|charo|loli|mari|marisol|maribel|sara|judith|noemi|araceli|encarni|conchi|merche|bea|yoli|lore|cris|abril|nerea|mami)$/.test(x) || /^(mama|yaya|abuela|tia|hija)$/.test(x) || /[^m]a$/.test(x) && !/^(papa|dumas)$/.test(x) || /ma$/.test(x) && x.length > 3) return 'ella';
    return /^(raul|marcos|carlos|luis|jesus|andres|tomas|lucas|nicolas|matias|elias|angel|miguel|manuel|daniel|gabriel|rafael|samuel|david|juan|adrian|ivan|martin|joaquin|agustin|fermin|ruben|hector|victor|oscar|javier|javi|xavier|jose|jorge|felipe|enrique|quique|vicente|jaime|unai|iker|izan|hugo|joan|pau|marc|pol|dani|manu|santi|nico|papa|papi|yayo|abuelo|tio|hijo)$/.test(x) || /[^i]o$/.test(x) || /io$/.test(x) ? 'el' : '';
  }
  g.Nube = { trato, DIRECTO: `${URL_.replace('https', 'wss')}/realtime/v1/websocket?apikey=${CLAVE}&vsn=1.0.0`, miraAdmin, admins, esAdmin: () => admin, prox, cae, fin, tramo, lineas, deUnDia, cuadro, diario, cada, casaNueva, nuevaClave, sobre, de64, b64, icono, tinta, TINTA, pideEnlace, miraEnlace, acepta, quita, marca, porMandar: () => Object.keys(cola).length > 0, conQR: () => !!ses?.llave, entra, elige, sal, manda, sincroniza, producto, id, conectada: () => !!(ses && hogar), aMedias: () => !!ses && !hogar, caducada: () => !ses && !!hogar, hogar: () => hogar, correo: () => ses?.correo || '', nombre: () => ses?.nombre || '', sinTabla: () => sinTabla, tablas: TABLA };
})(typeof window !== 'undefined' ? window : globalThis);
