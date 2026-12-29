/* Familia Trinchera · el muñeco de cada usuario, común a Rancho, Avanzada e Instrucción.
 * Es UN solo archivo que cargan las tres webs. La cara es la misma en todas; la ropa cambia con la app:
 *   código c, 8 cifras: piel, peinado, color de pelo, gorro*, extra, gesto, uniforme*, fondo   (* = solo se ven en Instrucción)
 *   kit de Rancho y de Avanzada, 3 cifras: gorro, ropa, utensilio
 * Se guarda en la cuenta (user_metadata.avatar = { c, k: { rancho, avanzada }, t }). Quien no elige recibe siempre el mismo, sacado de su cuenta.
 * No cambiar el orden de las listas: los códigos guardados dependen de él. Lo nuevo, al final. */
(() => {
  'use strict';
  const SKIN = [['#F7D7BD', '#E9BD9C'], ['#EFC09A', '#DBA378'], ['#D9A077', '#C1865C'], ['#B67B50', '#9C6540'], ['#8D5A38', '#754828'], ['#5F3B26', '#4B2D1C']];
  const HAIR = ['#2A211C', '#5A3A24', '#8E5B2E', '#D9AE5F', '#B4502B', '#A9A7A3', '#F6D565', '#F6EBC6', '#3F77C2', '#D8659B'];
  const HAIR_N = ['Negro', 'Castaño', 'Castaño claro', 'Rubio oscuro', 'Pelirrojo', 'Canoso', 'Rubio', 'Rubio platino', 'Azul', 'Rosa'];
  const SUIT = [['#4F5D3A', '#3D492C'], ['#13213F', '#0A142B'], ['#8A6430', '#6E4E23'], ['#7B3B2E', '#602C21'], ['#2F6B66', '#23524E'], ['#6B6F7A', '#53565F']];
  const BG = ['#F4E1C3', '#DCE6D2', '#D5E1EE', '#F3D3C6', '#E4DAEE', '#E9E4D6'];
  const PARTS = [['Piel', 6], ['Peinado', 7], ['Color de pelo', 10], ['Gorro', 5], ['Barba y más', 6], ['Gesto', 4], ['Uniforme', 6], ['Fondo', 6]];
  const valid = c => typeof c === 'string' && /^\d{8}$/.test(c);
  function auto(id) {
    let h = 2166136261; for (const ch of String(id || 'x')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const next = n => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = (h ^ (h >>> 13)) >>> 0; return h % n; };
    // de entrada, sin barba ni bigote: eso lo elige cada uno
    const c = PARTS.map(([, n], i) => i === 4 ? [0, 0, 3, 5][next(4)] : i === 1 || i === 2 ? next(6) : next(n));   // el color sale de los 6 primeros: así no le cambia a nadie
    if (c[0] >= 3) c[2] = next(2);
    return c.join('');
  }
  const random = () => PARTS.map(([, n]) => Math.floor(Math.random() * n)).join('');
  // ---- kits: [apartado, número de opciones]
  const KITS = {
    rancho: { title: 'Tu kit de cocina', parts: [['Gorro', 6], ['Ropa', 6], ['Utensilio', 6]], base: '100' },
    avanzada: { title: 'Tu equipo de explorador', parts: [['Gorro', 7], ['Ropa', 6], ['Equipo', 6]], base: '100' },
  };
  const okKit = (app, k) => typeof k === 'string' && /^\d{3}$/.test(k) && KITS[app].parts.every(([, n], i) => +k[i] < n);
  const wood = '#B9824A', steel = '#AEB6C2', gold = '#C8975A', L = (d, c, w = 2) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const body = c => `<path d="M10,102 C10,82 30,76 50,76 S90,82 90,102 Z" fill="${c}"/>`;
  // lo que va al cuello y encima del pecho: [ropa, por delante del cuello]
  const jacket = (c, d, b, neck) => [c === '#FFFFFF' ? body(c).replace('/>', ' stroke="#D3CDBE" stroke-width="1.4"/>') : body(c), `<path d="M40,76 L50,89 L36,102 H31 L35,79 Z M60,76 L50,89 L56,96 69,102 65,79 Z" fill="${d}"/>${neck ? `<path d="M39,75 Q50,84 61,75 L62,80 Q50,90 38,80 Z" fill="${neck}"/><path d="M47,84 L43,93 50,90 57,93 53,84 Z" fill="${neck}"/>` : ''}<circle cx="42" cy="95" r="1.7" fill="${b}"/><circle cx="60" cy="95" r="1.7" fill="${b}"/>`];
  const apron = (c, d) => [body('#F4F1EA') + L('M20,84 V102 M27,80 V102 M34,78 V102 M66,78 V102 M73,80 V102 M80,84 V102', '#C9D3E2', 2.4), `<path d="M36,88 Q50,93 64,88 L68,102 H32 Z" fill="${c}"/>${L('M37,89 L39,76 M63,89 L61,76', c, 3.4)}<path d="M43,96 H57 V102 H43 Z" fill="${d}"/>`];
  const vest = (c, d, shirt) => [body(shirt) + `<path d="M22,80 Q32,77 40,76 L46,102 H18 Z M78,80 Q68,77 60,76 L54,102 H82 Z" fill="${c}"/>`, `<path d="M40,76 L50,87 60,76 63,79 53,93 H47 L37,79 Z" fill="${shirt}"/><path d="M25,88 H38 V97 H25 Z M62,88 H75 V97 H62 Z" fill="${d}"/>${L('M25,91 H38 M62,91 H75', '#fff', .8)}`];
  const shell = (c, d) => [body(c) + `<path d="M10,102 C10,82 30,76 50,76 L50,83 C34,83 24,88 22,102 Z M90,102 C90,82 70,76 50,76 L50,83 C66,83 76,88 78,102 Z" fill="${d}"/>`, `<path d="M38,73 Q50,82 62,73 L64,83 Q50,92 36,83 Z" fill="${d}"/>${L('M50,86 V102', '#fff', 1.6)}`];
  const CLOTHES = {
    rancho: [() => jacket('#FFFFFF', '#E4E1D8', '#13213F', ''), () => jacket('#FFFFFF', '#E4E1D8', '#13213F', '#C8553D'), () => jacket('#23262E', '#3A3E49', gold, ''), () => apron('#C8553D', '#A84431'), () => apron('#4E6B3A', '#3E562E'), () => apron('#2F4F7F', '#253F66')],
    avanzada: [() => vest('#B79B6A', '#9C8152', '#EFE8D8'), () => vest('#5B6B45', '#48563A', '#E9E4D6'), () => shell('#E07A2F', '#B95F1F'), () => shell('#B93A32', '#8F2A25'), () => shell('#2E6DA4', '#235580'), () => shell('#2F7D5B', '#225E44')],
  };
  const HATS = {
    rancho: ['',
      `<path d="M30,29 C15,25 17,6 33,9 C36,-1 64,-1 67,9 C83,6 85,25 70,29 Z" fill="#fff" stroke="#D3CDBE" stroke-width="1.4"/>${L('M40,14 V24 M50,12 V23 M60,14 V24', '#E1DCCF', 1.6)}<path d="M29,39 Q50,31 71,39 V27 Q50,20 29,27 Z" fill="#fff" stroke="#D3CDBE" stroke-width="1.4"/>`,
      `<path d="M29,39 Q50,31 71,39 V20 Q50,12 29,20 Z" fill="#fff" stroke="#D3CDBE" stroke-width="1.4"/><path d="M29,39 Q50,31 71,39 V34 Q50,26 29,34 Z" fill="#13213F"/>`,
      `<path d="M71,34 l12,2 -5,5 5,6 -12,-5 Z" fill="#9E3A29"/><path d="M28,41 C26,12 74,12 72,41 Q50,29 28,41 Z" fill="#C8553D"/><g fill="#fff"><circle cx="38" cy="26" r="1.8"/><circle cx="50" cy="20" r="1.8"/><circle cx="62" cy="26" r="1.8"/><circle cx="44" cy="30" r="1.5"/><circle cx="57" cy="30" r="1.5"/><circle cx="34" cy="34" r="1.5"/><circle cx="66" cy="34" r="1.5"/></g>`,
      `<path d="M26,32 C14,24 28,9 50,9 S86,24 74,32 Z" fill="#23262E"/><path d="M29,39 Q50,31 71,39 V30 Q50,23 29,30 Z" fill="#3A3E49"/>`,
      `<path d="M28,39 C26,12 74,12 72,39 Q50,30 28,39 Z" fill="#4E6B3A"/><path d="M26,39 Q50,30 74,39 Q84,42 82,46 Q50,34 18,46 Q16,42 26,39 Z" fill="#3E562E"/>${L('M50,17 q-5,5 0,10 q5,-5 0,-10', '#DDE5CC', 1.6)}`],
    avanzada: ['',
      `<path d="M28,36 C27,8 73,8 72,36 Z" fill="#E5D3A6"/><circle cx="50" cy="12.500" r="2.6" fill="#C9B27C"/>${L('M50,15 V30 M39,18 Q36,24 36,31 M61,18 Q64,24 64,31', '#CDB987', 1.3)}<path d="M27.500,37 Q50,28 72.500,37 V31 Q50,22 27.500,31 Z" fill="#8A6430"/><path d="M13,43 Q18,33 50,31 T87,43 Q50,33 13,43 Z" fill="#D3BD88"/>`,
      `<path d="M29,36 C29,14 38,10 44,13 Q50,17 56,13 C62,10 71,14 71,36 Z" fill="#8A5E36"/><path d="M28.500,37 Q50,29 71.500,37 V31 Q50,23 28.500,31 Z" fill="#3E2A1A"/><path d="M10,38 Q16,42 28,36 Q50,28 72,36 Q84,42 90,38 Q84,50 70,42 Q50,34 30,42 Q16,50 10,38 Z" fill="#75502E"/>`,
      `<circle cx="50" cy="9" r="6" fill="#F4EFE2"/><path d="M28,37 C26,9 74,9 72,37 Z" fill="#B93A32"/>${L('M30,26 l5,-4 5,4 5,-4 5,4 5,-4 5,4 5,-4 5,4', '#F4EFE2', 2.2)}<path d="M26.500,41 Q50,32 73.500,41 V33 Q50,24 26.500,33 Z" fill="#8F2A25"/>`,
      `<path d="M26,39 C22,8 78,8 74,39 Q50,30 26,39 Z" fill="#F08A24"/>${L('M39,15 Q36,21 36,28 M50,13 V26 M61,15 Q64,21 64,28', '#C26B14', 2.4)}<path d="M26,39 Q50,30 74,39 V35 Q50,26 26,35 Z" fill="#2B3556"/><rect x="43" y="25" width="14" height="9" rx="3" fill="#2B3556"/><circle cx="50" cy="29.500" r="3.2" fill="#FFF3B8"/>${L('M28,40 Q30,62 41,71 M72,40 Q70,62 59,71', '#2B3556', 1.8)}`,
      `<path d="M24,34 C20,50 20,62 25,68 L33,62 30,38 Z M76,34 C80,50 80,62 75,68 L67,62 70,38 Z" fill="#C9B27C"/><path d="M28,37 C27,12 73,12 72,37 Z" fill="#E5D3A6"/><path d="M26,37 Q50,29 74,37 Q83,41 81,45 Q50,34 19,45 Q17,41 26,37 Z" fill="#C9B27C"/>`,
      `<path d="M28.500,41 Q50,32 71.500,41 V31 Q50,22 28.500,31 Z" fill="#2E8C86"/>${L('M30,37 l6,-5 6,4 6,-5 6,5 6,-4 6,5', '#CFEDE8', 1.7)}`],
  };
  const ITEMS = {   // [por detrás del muñeco, por delante]
    rancho: ['',
      ['', `${L('M80,94 V62', wood, 3.6)}<path d="M73,52 a7.500,8 0 0 1 15,0 q0,10 -7.500,11 q-7.500,-1 -7.500,-11 Z" fill="#C99257"/><ellipse cx="80.500" cy="52" rx="4.300" ry="5" fill="#A87443"/>`],
      ['', `${L('M80,96 V72', '#2B3048', 4)}${L('M80,72 V66', steel, 3)}<path d="M74,45 H87 V63 Q80.500,69 74,63 Z" fill="${steel}"/>${L('M78,50 V60 M83,50 V60', '#7F8896', 1.6)}`],
      ['', `${L('M80,96 V76', '#2B3048', 4)}<g fill="none" stroke="#8E97A5" stroke-width="1.700"><path d="M80,76 C68,64 73,46 80,46 S92,64 80,76 Z"/><path d="M80,76 C75,64 77,46 80,46 S85,64 80,76 Z"/></g>`],
      ['', `<g transform="rotate(24 80 72)"><rect x="75.500" y="56" width="9.500" height="30" rx="3" fill="#D9A869"/>${L('M80.200,55 V48 M80.200,87 V94', wood, 4)}</g>`],
      ['', `<path d="M68,80 H92 V88 Q92,95 84,95 H76 Q68,95 68,88 Z" fill="#C8553D"/><path d="M66,80 H94" stroke="#8F3A29" stroke-width="3.400" stroke-linecap="round"/>${L('M74,74 q-3,-4 0,-7 q3,-4 0,-7 M81,74 q-3,-4 0,-7 q3,-4 0,-7 M88,74 q-3,-4 0,-7 q3,-4 0,-7', '#A79F90', 1.7)}`]],
    avanzada: ['',
      ['', `${L('M36,79 L43,91 M64,79 L57,91', '#2B2A28', 1.8)}<rect x="37" y="87" width="11" height="13" rx="3" fill="#2F3437"/><rect x="52" y="87" width="11" height="13" rx="3" fill="#2F3437"/><rect x="47" y="90" width="6" height="5" fill="#4A5054"/><circle cx="42.500" cy="96" r="3.300" fill="#8FC1D9"/><circle cx="57.500" cy="96" r="3.300" fill="#8FC1D9"/>`],
      ['<path d="M18,60 Q20,50 30,52 H70 Q80,50 82,60 V92 H18 Z" fill="#3E6B8A"/><rect x="24" y="44" width="52" height="11" rx="5.500" fill="#C8553D"/>', L('M29,79 Q27,90 30,102 M71,79 Q73,90 70,102', '#2C5068', 5.4)],
      ['', `<g fill="none" stroke-linecap="round"><path d="M27,79 Q48,88 76,102" stroke="#D8472F" stroke-width="7"/><path d="M30,79 L27,83 M37,82 L34,87 M45,85 L42,90 M53,89 L50,94 M61,93 L58,98 M69,97 L66,102" stroke="#F6D565" stroke-width="1.800"/></g>`],
      ['', `${L('M39,79 L50,91 61,79', '#6E4E23', 1.8)}<circle cx="50" cy="94" r="6.500" fill="#F8F3E6" stroke="${gold}" stroke-width="2.200"/><path d="M50,89 L52,94 H48 Z" fill="#C8553D"/><path d="M50,99 L52,94 H48 Z" fill="#2B3556"/>`],
      ['', `${L('M82,100 V54', wood, 3.4)}${L('M70,56 Q80,46 93,55', '#7F8896', 4)}`]],
  };
  const LIGHT = { 6: '#C2933A', 7: '#B99F63' };   // cejas de los rubios: un tono más para que se vean
  /** app sin poner o «instruccion»: gorro y uniforme del código. En Rancho y Avanzada, lo del kit. */
  function svg(code, app, kit) {
    const [sk, hs, hc, hat, ex, mo, su, bg] = [...code].map((v, i) => +v % PARTS[i][1]);
    const [s, s2] = SKIN[sk], h = HAIR[hc], [u, u2] = SUIT[su], ink = '#1B1A22';
    const K = KITS[app] && [...(okKit(app, kit) ? kit : KITS[app].base)].map(Number), covered = K ? K[0] : hat;
    const back = hs === 3 ? `<path d="M25,46 C25,20 75,20 75,46 L77,76 Q68,82 62,76 H38 Q32,82 23,76 Z" fill="${h}"/>`
      : hs === 5 ? `<path d="M66,34 C88,32 90,58 80,76 C78,64 76,54 66,48 Z" fill="${h}"/>` : hs === 4 && !covered ? `<circle cx="50" cy="15" r="10" fill="${h}"/>` : '';
    const cap = `<path d="M29,46 C27,18 73,18 71,46 C69,36 62,33 50,33 S31,36 29,46 Z" fill="${h}"/>`;
    const front = [`<path d="M30,43 C29,20 71,20 70,43 C66,33 60,31 50,31 S34,33 30,43 Z" fill="${h}" opacity=".55"/>`,
      `<path d="M28,47 C24,16 60,10 72,26 C74,32 73,40 72,47 C70,40 68,36 62,34 C52,40 40,38 34,34 C31,38 30,42 28,47 Z" fill="${h}"/>`,
      `<g fill="${h}"><circle cx="33" cy="33" r="8"/><circle cx="41" cy="25" r="9"/><circle cx="53" cy="23" r="9.5"/><circle cx="64" cy="28" r="8.5"/><circle cx="69" cy="37" r="6"/><circle cx="30" cy="41" r="5"/></g>`,
      `<path d="M28,52 C24,16 76,16 72,52 C70,40 64,33 54,30 C48,38 36,40 31,42 Z" fill="${h}"/>`, cap, cap, ''][hs];
    const eyes = ex === 4 ? `<path d="M31,45 H69 V49 C69,58 54,58 52,49 H48 C46,58 31,58 31,49 Z" fill="${ink}"/><path d="M36,48 L41,53 M56,48 L61,53" stroke="#fff" stroke-width="1.6" opacity=".55" stroke-linecap="round"/>`
      : (sk >= 4 ? '<ellipse cx="41" cy="49" rx="4.4" ry="3.4" fill="#fff"/><ellipse cx="59" cy="49" rx="4.4" ry="3.4" fill="#fff"/>' : '') + `<circle cx="41" cy="49" r="2.7" fill="${ink}"/><circle cx="59" cy="49" r="2.7" fill="${ink}"/>`;
    const brow = `<path d="${['M36,43 L45,44.5 M64,43 L55,44.5', 'M36,43 Q41,40.5 45,43 M55,43 Q59,40.5 64,43', 'M36,41 L45,45 M64,41 L55,45', 'M36,44 L45,44 M55,41.5 Q60,38 64,41'][mo]}" stroke="${hs === 6 || hc === 5 ? '#6b5f57' : LIGHT[hc] || h}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;
    const mouth = [`<path d="M44,63 H56" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>`,
      `<path d="M42,61 Q50,69 58,61" stroke="${ink}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`,
      `<path d="M42,60 H58 Q58,70 50,70 T42,60 Z" fill="#5b1f1f"/><path d="M43.5,60 H56.5 V62.6 H43.5 Z" fill="#fff"/>`,
      `<path d="M43,64 Q51,66 57,60" stroke="${ink}" stroke-width="2.3" stroke-linecap="round" fill="none"/>`][mo];
    const extra = ex === 1 ? `<path d="M30,50 C30,80 70,80 70,50 C68,57 63,57 58,57 Q50,54 42,57 C37,57 32,57 30,50 Z" fill="${h}"/>`
      : ex === 2 ? `<path d="M50,57 C44,54 39,57 37,61 C43,62 47,61 50,59.5 C53,61 57,62 63,61 C61,57 56,54 50,57 Z" fill="${h}"/>`
      : ex === 5 ? `<path d="M34,55 L42,57 M34,59 L41,60.5 M66,55 L58,57 M66,59 L59,60.5" stroke="#3D492C" stroke-width="2.6" stroke-linecap="round"/>` : '';
    const glasses = ex === 3 ? `<g fill="#fff" fill-opacity=".35" stroke="${ink}" stroke-width="2"><circle cx="41" cy="49" r="7"/><circle cx="59" cy="49" r="7"/></g><path d="M48,48 Q50,46.5 52,48" stroke="${ink}" stroke-width="2" fill="none"/>` : '';
    const mouthLip = ex === 1 && mo !== 2 ? `<path d="M42,60 Q50,57.5 58,60 Q58,67 50,67 T42,60 Z" fill="${s}"/>` : '';
    const hats = ['',
      `<path d="M27,38 C22,16 52,8 70,16 C86,20 86,32 73,36 Q50,30 27,38 Z" fill="${u}"/><path d="M27,40 Q50,30 73,38 V34 Q50,26 27,35 Z" fill="${u2}"/><path d="M33,22 l5,-4 5,4 M33,27 l5,-4 5,4" stroke="#C8975A" stroke-width="2.4" fill="none"/>`,
      `<path d="M28,37 C27,12 73,12 72,37 Z" fill="${u}"/><path d="M26,37 Q50,29 74,37 Q82,40 80,43 Q50,34 20,43 Q18,40 26,37 Z" fill="${u2}"/><path d="M45,25 l5,-4.5 5,4.5 M45,30 l5,-4.5 5,4.5" stroke="#C8975A" stroke-width="2.4" fill="none"/>`,
      `<path d="M22,42 C20,8 80,8 78,42 Q50,33 22,42 Z" fill="${u}"/><path d="M20,43 Q50,31 80,43 V39 Q50,27 20,39 Z" fill="${u2}"/><path d="M27,43 Q29,62 40,71 M73,43 Q71,62 60,71" stroke="${u2}" stroke-width="2.2" fill="none"/>`,
      `<path d="M29,40 Q50,31 71,40 V33.5 Q50,24.5 29,33.5 Z" fill="#C8975A"/><path d="M71,35 l9,-3 -2,6 4,4 -11,-1 Z" fill="#A87A42"/>`][hat];
    const neck = `<path d="M42,62 H58 V78 Q50,86 42,78 Z" fill="${s2}"/>`;
    const [cl, over] = K ? CLOTHES[app][K[1]]() : [body(u), `<path d="M40,76 L50,88 60,76 65,79 53,97 H47 L35,79 Z" fill="${u2}"/>\n<path d="M69,87 l5,-4 5,4 M69,92 l5,-4 5,4" stroke="#C8975A" stroke-width="2.2" fill="none"/>`];
    const [behind, inFront] = K && ITEMS[app][K[2]] || ['', ''];
    return `<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="${BG[bg]}"/>${behind}${back}
${cl}${neck}${over}
<circle cx="29.5" cy="50" r="5" fill="${s2}"/><circle cx="70.5" cy="50" r="5" fill="${s2}"/><path d="M30,42 C30,16 70,16 70,42 V52 C70,66 60,74 50,74 S30,66 30,52 Z" fill="${s}"/>
${front}${extra}${mouthLip}<path d="M50,50 L48.5,56 H51.5" stroke="${s2}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>${eyes}${brow}${mouth}${glasses}${K ? HATS[app][K[0]] : hats}${inFront}</svg>`;
  }

  // ---------------------------------------------------------------- el mío
  /** Lo que hay guardado en la cuenta (respuesta de /auth/v1/user). Si aún no hay nada común, vale el que tuviera en Instrucción. */
  function from(user) {
    const m = user?.user_metadata || {}, a = m.avatar && typeof m.avatar === 'object' ? m.avatar : {}, k = {};
    for (const app in KITS) if (okKit(app, a.k?.[app])) k[app] = a.k[app];
    return { c: valid(a.c) ? a.c : valid(m.instruccion?.avatar) ? m.instruccion.avatar : null, k, t: valid(a.c) ? Number(a.t) || 0 : 0 };
  }
  const mine = (st, id, app) => svg(valid(st?.c) ? st.c : auto(id), app, st?.k?.[app]);
  /** Guarda sin pisar el kit de las otras apps. get() → usuario de Supabase; put(data) → lo guarda. */
  async function store(st, app, get, put) {
    const now = from(await get()), next = { c: st.c, k: { ...now.k }, t: st.t || Date.now() };
    if (KITS[app] && st.k?.[app]) next.k[app] = st.k[app];
    await put({ avatar: next }); return next;
  }

  const CSS = `
.ta-big{width:150px;height:150px;margin:4px auto 12px;border-radius:50%;overflow:hidden}.ta-big svg,.ta-o svg{display:block;width:100%;height:100%}
.ta-h{margin:12px 0 6px;font-size:14px;font-weight:700;color:#1F2433}.ta-h span{font-weight:500;color:#625D54}
.ta-p{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.ta button{font:inherit;cursor:pointer;box-shadow:none;margin:0}
.ta-p button{min-height:42px;padding:4px;border:1.5px solid #E7DDCB;border-radius:12px;background:#fff;color:#1F2433;font-size:14px;font-weight:600;line-height:1.1}
.ta-p button[aria-pressed=true]{background:#13213F;border-color:#13213F;color:#fff}
.ta-g{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin:14px 0 4px}
.ta button.ta-o{width:100%;height:auto;min-height:0;aspect-ratio:1;padding:0;border:3px solid transparent;border-radius:50%;overflow:hidden;background:none}
.ta button.ta-o[aria-pressed=true]{border-color:#C8553D}
.ta-n{min-height:1.4em;text-align:center;font-size:14px;color:#625D54}
.ta-a{display:grid;grid-template-columns:2fr 1fr;gap:8px;margin-top:10px}
.ta-a button{min-height:48px;border-radius:14px;border:1.5px solid #13213F;background:#fff;color:#13213F;font-weight:700}.ta-a button:first-child{background:#13213F;color:#fff}.ta-a button:disabled{opacity:.6}
.ta button:focus-visible{outline:3px solid #C9A262;outline-offset:2px}`;
  /** Editor común. o: { app, id, state, sheet(titulo, html) → elemento, close(), save(state) → promesa, toast(texto) } */
  function edit(o) {
    if (!document.getElementById('taCss')) { const s = document.createElement('style'); s.id = 'taCss'; s.textContent = CSS; document.head.appendChild(s); }
    const app = o.app, K = KITS[app], st = { c: valid(o.state?.c) ? o.state.c : auto(o.id), k: { ...(o.state?.k || {}) } };
    if (K && !st.k[app]) st.k[app] = K.base;
    // cada apartado: [nombre, opciones, dónde está su cifra]
    const face = [0, 1, 2, 4, 5, 7].map(i => [PARTS[i][0], PARTS[i][1], 'c', i]);
    const kit = K ? K.parts.map(([n, c], i) => [n, c, 'k', i]) : [3, 6].map(i => [PARTS[i][0], PARTS[i][1], 'c', i]);
    const all = [...face, ...kit]; let cur = face.length;
    const get = ([, , w, i]) => +(w === 'c' ? st.c : st.k[app])[i];
    const put = ([, , w, i], v) => { const s = w === 'c' ? st.c : st.k[app], n = s.slice(0, i) + v + s.slice(i + 1); return w === 'c' ? [n, st.k[app]] : [st.c, n]; };
    const chips = (l, from) => `<div class="ta-p">${l.map((p, i) => `<button type="button" data-p="${from + i}">${p[0]}</button>`).join('')}</div>`;
    const b = o.sheet('Mi avatar', `<div class="ta"><div class="ta-big"></div>
      <div class="ta-h">${K ? K.title : 'Tu uniforme'}</div>${chips(kit, face.length)}
      <div class="ta-h">Tu cara <span>(la misma en las tres apps)</span></div>${chips(face, 0)}
      <div class="ta-g"></div><div class="ta-n"></div>
      <div class="ta-a"><button type="button" data-ok>Guardar</button><button type="button" data-r>Al azar</button></div></div>`);
    const q = s => b.querySelector(s);
    const draw = () => {
      const p = all[cur], v = get(p);
      q('.ta-big').innerHTML = svg(st.c, app, st.k[app]);
      b.querySelectorAll('[data-p]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.p === cur));
      q('.ta-g').innerHTML = Array.from({ length: p[1] }, (_, n) => `<button type="button" class="ta-o" data-v="${n}" aria-pressed="${n === v}" aria-label="${p[0]}: ${p[3] === 2 && p[2] === 'c' ? HAIR_N[n] : 'opción ' + (n + 1)}">${svg(...(([c, k]) => [c, app, k])(put(p, n)))}</button>`).join('');
      q('.ta-n').textContent = p[2] === 'c' && p[3] === 2 ? HAIR_N[v] : '';
      b.querySelectorAll('[data-v]').forEach(x => x.onclick = () => { const [c, k] = put(p, x.dataset.v); st.c = c; if (K) st.k[app] = k; draw(); q(`[data-v="${x.dataset.v}"]`).focus({ preventScroll: true }); });
    };
    b.querySelectorAll('[data-p]').forEach(x => x.onclick = () => { cur = +x.dataset.p; draw(); });
    q('[data-r]').onclick = () => { all.forEach(p => { const [c, k] = put(p, Math.floor(Math.random() * p[1])); st.c = c; if (K) st.k[app] = k; }); draw(); };
    q('[data-ok]').onclick = async e => {
      e.target.disabled = true; st.t = Date.now();
      try { await o.save(st); o.close(); o.toast('Avatar guardado ✓'); }
      catch (err) { e.target.disabled = false; o.toast(!navigator.onLine || err instanceof TypeError ? 'Sin conexión. Guárdalo cuando tengas internet.' : 'No se pudo guardar: ' + err.message); }
    };
    draw();
  }
  /** Dibuja el elegido o, si no hay, el que le toca a esa cuenta. */
  window.Avatar = { PARTS, valid, auto, random, svg, from, mine, store, edit, of: (code, id) => svg(valid(code) ? code : auto(id)) };
})();
