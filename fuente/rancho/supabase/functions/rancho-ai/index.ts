// Rancho · función de IA (v1.22.0: menús en dos pasos y en paralelo, sin esperar a modelos saturados; lee listas escritas a mano)
// Supabase → Edge Functions → rancho-ai. Secretos necesarios: GEMINI_API_KEY (y opcional GEMINI_MODEL).
// Acciones: "menu" (menú de varios días), "swap" (otro plato para un hueco), "ticket" (leer la foto de un ticket), "lista" (leer una lista de la compra escrita a mano).
// Solo la usan cuentas con acceso a Rancho, con un límite diario por persona para no gastar la clave.

import { createClient } from "npm:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!;
function secretKey() {
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}"); const v = Object.values(k)[0]; if (v) return String(v); } catch { /* sin claves nuevas */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}
const SERVICE = secretKey();
const KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
// «bueno» = mejor cocinero, «rapido» = el que contesta antes. Si uno falla o tarda en arrancar, entra el siguiente.
const GOOD = Deno.env.get("GEMINI_MODEL")?.split(",")[0].trim() || "gemini-flash-latest", FAST = Deno.env.get("GEMINI_FAST_MODEL") || "gemini-flash-lite-latest";
let extra: string[] | null = null;
const restUntil = new Map<string, number>();   // modelos saturados o sin cuota: se dejan descansar unos minutos
// Google retira modelos con el tiempo: si los elegidos fallan, se buscan los Flash más nuevos disponibles.
async function discoverModels() {
  if (extra) return extra;
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": KEY }, signal: AbortSignal.timeout(6000) });
    const j = await r.json();
    const ok = (j.models || []).filter((m: any) => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map((m: any) => String(m.name).replace(/^models\//, ""))
      .filter((n: string) => /^gemini-[\d.]+-flash/.test(n) && !/image|tts|audio|live|thinking|exp|embedding/.test(n));
    const ver = (n: string) => Number((n.match(/(\d+(?:\.\d+)?)/) || [0, 0])[1]);
    ok.sort((a: string, b: string) => ver(b) - ver(a));
    extra = [...ok.filter((n: string) => /lite/.test(n)).slice(0, 2), ...ok.filter((n: string) => !/lite/.test(n)).slice(0, 3)];
    console.log("modelos disponibles", extra.join(", "));
    return extra;
  } catch (e) { console.error("listar modelos", (e as Error).message); return []; }
}
const DAILY = Number(Deno.env.get("RANCHO_DAILY_LIMIT") ?? "40");

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SECTIONS = ["Fruta y verdura", "Carne", "Pescado", "Lácteos y huevos", "Panadería", "Despensa", "Congelados", "Especias y salsas", "Bebidas", "Otros"];

const RECIPE_SHAPE = `{
  "name": "nombre del plato",
  "cuisine": "tipo de cocina",
  "time_min": 30,
  "difficulty": "fácil | media | elaborada",
  "appliances": ["aparatos que usa, de la lista de los que tienen; vacío si solo placa"],
  "servings": 2,
  "kcal": 520, "protein": 32, "carbs": 45, "fat": 18,
  "ingredients": [{"name": "pechuga de pollo", "qty": 300, "unit": "g", "section": "Carne"}],
  "steps": [{"text": "Paso claro y concreto.", "timer_min": 0}],
  "tips": "consejo breve o vacío",
  "leftovers": "si aprovecha sobras de otro plato, cuál; si no, vacío"
}`;

function rules(p: any) {
  const lines = [
    `Escribe todo en español de España, con medidas métricas (g, ml, cucharada, unidad).`,
    `"kcal", "protein", "carbs" y "fat" son aproximados POR RACIÓN.`,
    `"qty" es para el número total de raciones de la receta ("servings"); usa null si es "al gusto".`,
    `"section" de cada ingrediente es una de: ${SECTIONS.join(", ")}.`,
    `En "steps", "timer_min" son los minutos de espera de ese paso (horno, cocción, reposo) o 0.`,
    `Recetas realistas, que se puedan hacer en casa, con ingredientes que se encuentren en un supermercado español (también en su sección internacional). Si usas producto fresco, mejor de temporada (${p.month || "esta época"}).`,
  ];
  if (p.allergies) lines.push(`ALERGIAS E INTOLERANCIAS (prohibido usar, ni trazas evidentes): ${p.allergies}.`);
  if (p.dislikes) lines.push(`No incluir (no les gusta): ${p.dislikes}.`);
  if (p.diet) lines.push(`Tipo de alimentación: ${p.diet}.`);
  if (Array.isArray(p.appliances)) {
    const ap = p.appliances.map((a: unknown) => clean(a, 40)).filter(Boolean).slice(0, 15);
    lines.push(ap.length
      ? `Aparatos de cocina que tienen (además de placa o fuegos): ${ap.join(", ")}. Usa SOLO estos y la placa; no propongas otros (si no tienen horno, nada de horno). Aprovéchalos cuando venga bien y di en "appliances" cuáles usa cada receta.`
      : `Solo tienen placa o fuegos: nada de horno, microondas ni otros aparatos.`);
  }
  return lines.join("\n");
}

// Lo que nunca se puede saltar al elegir platos
function diners(p: any) {
  const ap = Array.isArray(p.appliances) ? p.appliances.map((a: unknown) => clean(a, 40)).filter(Boolean).slice(0, 15) : null;
  return [
    p.allergies ? `ALERGIAS E INTOLERANCIAS (prohibido usar, ni trazas evidentes): ${p.allergies}.` : "",
    p.dislikes ? `No incluir (no les gusta): ${p.dislikes}.` : "",
    p.diet ? `Tipo de alimentación: ${p.diet}.` : "",
    ap ? (ap.length ? `Aparatos de cocina (además de placa o fuegos): ${ap.join(", ")}. No propongas platos que necesiten otros.` : "Solo tienen placa o fuegos: nada de horno, microondas ni otros aparatos.") : "",
    `Platos en español de España, realistas, con ingredientes de un supermercado español; lo fresco, mejor de temporada (${p.month || "esta época"}).`,
  ].filter(Boolean).join("\n");
}

function extractJson(text: string) {
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("La IA no devolvió un menú válido. Prueba otra vez.");
  return JSON.parse(text.slice(a, b + 1));
}

class Fail extends Error { constructor(m: string, public status = 0) { super(m); } }

/** Una petición a un modelo, en streaming: onStart avisa en cuanto empieza a escribir. */
async function callModel(model: string, parts: unknown[], temperature: number, signal: AbortSignal, onStart: () => void, think = true): Promise<any> {
  const generationConfig: any = { temperature, maxOutputTokens: 32000, responseMimeType: "application/json" };
  if (think) generationConfig.thinkingConfig = { thinkingLevel: "minimal" };   // cocinar no necesita que razone un minuto
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": KEY }, signal, body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig }),
  });
  if (!r.ok) {
    const j = await r.json().catch(() => ({})); const m = (Array.isArray(j) ? j[0] : j)?.error?.message || `Error ${r.status} de Gemini`;
    if (r.status === 400 && think && /thinking/i.test(m)) return callModel(model, parts, temperature, signal, onStart, false);
    throw new Fail(m, r.status);
  }
  let buf = "", text = "", started = false;
  const take = (line: string) => {
    if (!line.startsWith("data:")) return;
    const j = JSON.parse(line.slice(5));
    if (j.error) throw new Fail(j.error.message || "Error de Gemini", j.error.code || 500);
    for (const x of j.candidates?.[0]?.content?.parts || []) if (x.text && !x.thought) text += x.text;
    if (!started) { started = true; onStart(); }
  };
  const dec = new TextDecoder();
  for await (const chunk of r.body!) {
    buf += dec.decode(chunk, { stream: true });
    let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l) take(l); }
  }
  if (buf.trim()) take(buf.trim());
  return extractJson(text);
}

/** Pide lo mismo por turnos: si un modelo no arranca en «patience» ms o falla, sale el siguiente sin esperar. Gana el primero que termina bien. */
async function gemini(parts: unknown[], { good = false, temperature = 0.8, patience = 7000, check = (_: any) => true } = {}): Promise<any> {
  if (!KEY) throw new Error("Falta la clave de Gemini en Supabase (GEMINI_API_KEY).");
  const queue = good ? [GOOD, FAST] : [FAST, GOOD], t0 = Date.now();
  queue.sort((a, b) => Number((restUntil.get(a) || 0) > t0) - Number((restUntil.get(b) || 0) > t0));
  const stops: AbortController[] = []; let last = "", asked = false;
  return await new Promise((resolve, reject) => {
    let live = 0, done = false;
    const end = (fn: () => void) => { if (done) return; done = true; clearTimeout(limit); stops.forEach((s) => s.abort()); fn(); };
    const limit = setTimeout(() => end(() => reject(new Error("La IA está tardando demasiado. Prueba otra vez en un momento."))), 100000);
    const next = async () => {
      if (done) return;
      let model = queue.shift();
      if (!model && !asked) { asked = true; const more = (await discoverModels()).filter((m) => (restUntil.get(m) || 0) < Date.now()); queue.push(...more); if (done) return; model = queue.shift(); }
      if (!model) { if (!live) end(() => reject(new Error((/quota|429|exhausted|demand|overload/i.test(last) ? "La IA está saturada o se ha agotado la cuota gratuita de hoy. Prueba más tarde. " : "") + "(" + last.slice(0, 200) + ")"))); return; }
      const stop = new AbortController(), t = Date.now(); stops.push(stop); live++;
      const hurry = setTimeout(() => { console.log("lento", model); next(); }, patience);
      try {
        const out = await callModel(model, parts, temperature, stop.signal, () => clearTimeout(hurry));
        if (!check(out)) throw new Fail("La IA no devolvió lo que se le pidió. Prueba otra vez.");
        console.log("ok", model, Date.now() - t, "ms"); end(() => resolve(out));
      } catch (e) {
        clearTimeout(hurry); live--;
        if (done) return;
        const f = e as Fail; last = f.message; console.error("gemini", model, f.status || "", Date.now() - t, "ms", last.slice(0, 160));
        if (f.status === 429 || f.status === 404) restUntil.set(model, Date.now() + 10 * 60000); else if (f.status >= 500) restUntil.set(model, Date.now() + 3 * 60000);
        next();
      }
    };
    next();
  });
}

function athletesText(p: any) {
  const a = Array.isArray(p.athletes) ? p.athletes.slice(0, 6) : [];
  if (!a.length) return "";
  const list = a.map((x: any) => `- ${clean(x.name, 40)}: objetivo ${clean(x.goal, 40)}, unas ${Number(x.kcal) || 2000} kcal y ${Number(x.protein) || 120} g de proteína al día`).join("\n");
  const rest = Math.max(0, (Number(p.people) || 2) - a.length);
  return `
ENTRENAMIENTO (app Instrucción): estas personas de la casa entrenan y necesitan su propio plato en CADA comida:
${list}
Para cada comida pon en "athletes" un plato para cada una (1 ración), ajustado a su objetivo (reparte sus kcal y proteína del día entre las comidas pedidas; más proteína y verdura, menos fritos y azúcar; si es perder grasa, ración contenida y saciante).
Puede parecerse al plato de los demás (mismos ingredientes base para cocinar a la vez) pero adaptado. El plato principal es para las otras ${rest} ${rest === 1 ? "persona" : "personas"}.`;
}

// Lo que se elige como "cocina" mezcla países y estilos: los estilos se cumplen siempre, los países admiten variedad
const STYLES = ["De cuchara", "Rápida", "Ligera", "Proteica", "Vegetariana", "Para niños", "Low cost"];
// Ideas al azar en cada petición: sin ellas la IA tiende a devolver siempre los mismos platos
const IDEAS = ["salteado al wok", "curry suave", "plato de legumbre no guisada (ensalada tibia, hamburguesa, hummus)", "pescado en papillote", "carne guisada con especias", "arroz que no sea paella", "fideos asiáticos",
  "verdura asada como protagonista", "tortitas o wraps rellenos", "huevos en salsa (shakshuka, turcos)", "masa salada casera o de hojaldre", "marinado cítrico", "bol con grano (quinoa, bulgur, cuscús)", "sopa de otro país",
  "albóndigas en salsa poco habitual", "pasta con salsa sin tomate", "guiso con leche de coco", "pescado azul especiado", "relleno al horno", "ensalada templada con proteína", "brocheta", "plato con frutos secos y fruta",
  "gratinado de verduras", "cerdo agridulce", "pollo con yogur y especias", "gnocchi, ñoquis o dumplings", "tacos o tostadas con pescado", "setas como base", "patata rellena o en puré especiado", "tofu, tempeh o soja texturizada",
  "marisco o cefalópodo salteado", "estofado de pavo o conejo", "salsa de cacahuete o sésamo", "receta regional española poco conocida", "risotto de cebada o de verdura", "empanadillas al horno"];
const some = (n: number) => { const a = [...IDEAS]; for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a.slice(0, n).join("; "); };
const names = (v: unknown, n: number) => (Array.isArray(v) ? v : []).map((x) => clean(x, 80)).filter(Boolean).slice(0, n);

function varietyText(p: any, dishes: number) {
  const all = names(p.cuisines, 20), styles = all.filter((c) => STYLES.includes(c)), world = all.filter((c) => !STYLES.includes(c));
  const v = p.variety || "variado", out = [];
  if (styles.length) out.push(`Estilo que hay que cumplir: ${styles.join(", ")}.`);
  if (v === "siempre") out.push(`Cocinas: ${world.join(", ") || "casera, mediterránea"}. Quieren platos conocidos, de los de siempre.`);
  else if (v === "sorpresa") out.push(`Cocinas que les gustan: ${world.join(", ") || "cualquiera"}, pero quieren que los SORPRENDAS: platos reales que no suelen hacerse en una casa española, de países y técnicas distintos, y al menos la mitad de fuera de esas cocinas. Nada de lo típico (tortilla, lentejas con chorizo, pollo asado, macarrones con tomate, crema de calabacín, salmón a la plancha).`);
  else out.push(`Cocinas: ${world.join(", ") || "libre, de varios países"}. Quieren VARIEDAD: reparte entre ellas y no te quedes en los platos más típicos de cada una; como mucho un tercio pueden ser platos muy conocidos.`);
  if (v !== "siempre") out.push(`Que cambien de verdad entre sí el ingrediente principal, la técnica, la salsa y el origen. Ideas para inspirarte (usa solo las que encajen con todo lo demás): ${some(Math.min(14, Math.max(6, dishes)))}.`);
  return out.join("\n");
}
function avoidText(p: any) {
  const rec = names(p.avoid, 100), no = names(p.rejected, 60);
  return [
    no.length ? `Han RECHAZADO estos platos; no los propongas ni con otro nombre ni en versión parecida: ${no.join("; ")}.` : "",
    rec.length ? `Han comido o tienen ya estos platos; no los repitas ni propongas uno casi igual (mismo ingrediente principal con la misma preparación): ${rec.join("; ")}.` : "",
  ].filter(Boolean).join("\n");
}

function menuPrompt(p: any) {
  const days = (p.days || []).map((d: any) => `- ${d.label} (${d.date}): tiempo para cocinar ${d.time || "normal"}`).join("\n");
  const meals = (p.meals || ["comida", "cena"]).join(", ");
  const dishes = (p.days || []).length * (p.meals?.length || 2);
  return `Eres un cocinero con mucho repertorio que prepara el menú de una casa en España, para estos días:
${days}

Comidas de cada día: ${meals}. Para ${p.people || 2} personas.${athletesText(p)}
${p.notes ? `LO QUE PIDEN (manda sobre cocina, variedad, objetivo, presupuesto y despensa; nunca sobre alergias ni tipo de alimentación): ${p.notes}` : ""}
${varietyText(p, dishes)}
Presupuesto: ${p.budget || "normal"}. Objetivo: ${p.goal || "equilibrado"}.
Tiempo: "rápido" = 20 min máximo, "normal" = unos 40 min, "sin prisa" = puede ser elaborado o de horno.
${p.pantry?.length ? (p.onlyPantry || p.variety === "siempre"
    ? `Tienen en casa y hay que gastar primero (sobre todo lo perecedero): ${p.pantry.join(", ")}.`
    : `Tienen en casa: ${p.pantry.join(", ")}. Da salida a lo perecedero en algunos platos, pero no hagas girar todo el menú en torno a esta lista: se puede comprar lo que falte.`) : ""}
${p.leftovers ? "Aprovecha sobras: algún plato debe reutilizar lo que sobra de otro (dilo en \"idea\")." : ""}
${p.batch ? `Batch cooking: en "prep" explica qué dejar preparado el ${p.batchDay || "domingo"} para ahorrar tiempo entre semana.` : ""}
${avoidText(p)}
Varía proteínas (legumbre, pescado, carne, huevo) y no repitas plato. Los desayunos, si se piden, sencillos.

${diners(p)}

De momento decide SOLO qué platos son; las recetas se escriben después. Responde SOLO con este JSON, sin texto antes ni después:
{
  "title": "título corto del menú",
  "note": "una frase con la idea del menú",
  "prep": [${p.batch ? '"paso de preparación previa", "..."' : ""}],
  "days": [{"date": "AAAA-MM-DD", "meals": [{"meal": "comida", "dish": "nombre del plato", "idea": "ingrediente principal, técnica, salsa o acompañamiento y, si aprovecha sobras, de cuál"${Array.isArray(p.athletes) && p.athletes.length ? `, "athletes": [{"name": "nombre de la persona que entrena", "dish": "su plato", "idea": "..."}]` : ""}}]}]
}`;
}

type Slot = { k: number; day: number; meal: number; ath: number; dish: string; idea: string; servings: number; when: string; time: string; who: string };
function recipesPrompt(p: any, slots: Slot[], all: string[]) {
  return `Eres un cocinero que escribe recetas para una casa en España. Escribe la receta completa de cada uno de estos platos, sin cambiarlos por otros:
${slots.map((s) => `- k=${s.k}: "${s.dish}" (${s.idea}). ${s.when}, ${s.servings} ${s.servings === 1 ? "ración" : "raciones"}, tiempo ${s.time}${s.who}`).join("\n")}
"rápido" = 20 min máximo, "normal" = unos 40 min, "sin prisa" = lo que haga falta. Objetivo: ${p.goal || "equilibrado"}. Presupuesto: ${p.budget || "normal"}.
${p.notes ? `Lo que pidieron para el menú: ${p.notes}` : ""}
${p.pantry?.length ? `Tienen en casa: ${p.pantry.join(", ")}.${p.onlyPantry ? " Usa solo esto y básicos (sal, aceite, agua, especias)." : " Si un ingrediente está en esta lista, llámalo igual."}` : ""}
${p.leftovers ? `Otros platos del menú, por si se aprovechan sobras: ${all.join("; ")}.` : ""}

${rules(p)}

Responde SOLO con este JSON, con ${slots.length} ${slots.length === 1 ? "receta" : "recetas"}: {"recipes": [{"k": ${slots[0].k}, "recipe": ${RECIPE_SHAPE}}]}`;
}

/** Menú en dos pasos: 1) decidir los platos (respuesta corta), 2) escribir las recetas en grupos y a la vez. */
async function makeMenu(p: any, tell: (e: unknown) => void) {
  const nd = p.days.length, nm = (p.meals || []).length || 2;
  const plan = await gemini([{ text: menuPrompt(p) }], { good: true, temperature: p.variety === "siempre" ? 0.8 : 1, patience: 6000,
    check: (o) => Array.isArray(o?.days) && o.days.length >= nd && o.days.slice(0, nd).every((d: any) => Array.isArray(d.meals) && d.meals.length >= nm && d.meals.every((m: any) => m?.dish)) });
  const ath = Array.isArray(p.athletes) ? p.athletes.slice(0, 6) : [], main = Math.max(1, (Number(p.people) || 2) - ath.length), slots: Slot[] = [];
  const days = p.days.map((d: any, di: number) => {
    const src = plan.days.find((x: any) => x.date === d.date) || plan.days[di];
    return { date: d.date, label: d.label, meals: (p.meals || ["comida", "cena"]).map((name: string, mi: number) => {
      const m = src.meals.find((x: any) => String(x.meal).toLowerCase() === name) || src.meals[mi];
      const add = (x: any, a: number, servings: number, who = "") => { slots.push({ k: slots.length, day: di, meal: mi, ath: a, dish: clean(x.dish, 120), idea: clean(x.idea, 240), servings, when: `${d.label}, ${name}`, time: d.time || "normal", who }); return { name: clean(x.dish, 120), servings, ingredients: [], steps: [] }; };
      const out: any = { meal: name, recipe: add(m, -1, main) };
      if (ath.length) out.athletes = ath.map((a: any, i: number) => {
        const x = (m.athletes || []).find((y: any) => clean(y.name, 40) === clean(a.name, 40)) || m.athletes?.[i];
        return x?.dish ? { name: a.name, recipe: add(x, i, 1, `. Es para ${clean(a.name, 40)}, que entrena (${clean(a.goal, 40)}): unas ${Math.round((Number(a.kcal) || 2000) / 3)} kcal y ${Math.round((Number(a.protein) || 120) / 3)} g de proteína en esta comida`) } : null;
      }).filter(Boolean);
      return out;
    }) };
  });
  tell({ plan: slots.map((s) => ({ k: s.k, when: s.when, dish: s.dish })) });
  const all = slots.map((s) => s.dish), groups: Slot[][] = []; const size = slots.length > 18 ? 4 : slots.length > 6 ? 3 : 2;
  for (let i = 0; i < slots.length; i += size) groups.push(slots.slice(i, i + size));
  const put = (s: Slot, rec: any) => { const m = days[s.day].meals[s.meal]; rec.servings = Number(rec.servings) || s.servings; if (s.ath < 0) m.recipe = rec; else { const a = m.athletes.find((x: any) => x.name === ath[s.ath].name); if (a) a.recipe = rec; } };
  const missing: Slot[] = []; let lastErr = "";
  const write = async (g: Slot[], keep: boolean) => {
    try {
      const o = await gemini([{ text: recipesPrompt(p, g, all) }], { temperature: 0.7, patience: 9000, check: (x) => Array.isArray(x?.recipes) && x.recipes.length > 0 });
      const ready: number[] = [];
      for (const s of g) {
        const hit = o.recipes.find((x: any) => Number(x.k) === s.k) || (o.recipes.length === g.length ? o.recipes[g.indexOf(s)] : null), rec = hit?.recipe || hit;
        if (rec?.name && rec.ingredients?.length && rec.steps?.length) { put(s, rec); ready.push(s.k); } else if (keep) missing.push(s);
      }
      tell({ ready });
    } catch (e) { lastErr = (e as Error).message; if (keep) missing.push(...g); }
  };
  let i = 0; const worker = async () => { while (i < groups.length) await write(groups[i++], true); };
  await Promise.all(Array.from({ length: Math.min(6, groups.length) }, worker));
  if (missing.length === slots.length) throw new Error(lastErr || "La IA no pudo escribir las recetas. Prueba otra vez.");
  if (missing.length) { const again = missing.splice(0); const gs: Slot[][] = []; for (let k = 0; k < again.length; k += 3) gs.push(again.slice(k, k + 3)); await Promise.all(gs.slice(0, 4).map((g) => write(g, false))); }
  return { title: clean(plan.title, 80), note: clean(plan.note, 300), prep: Array.isArray(plan.prep) ? plan.prep.map((x: unknown) => clean(x, 300)).filter(Boolean) : [], days };
}

function swapPrompt(p: any) {
  const n = Math.min(3, Math.max(1, Number(p.options) || 1));
  const ask = p.exact ? p.reason : p.reason ? `LO QUE PIDEN (manda sobre cocina, variedad y despensa; nunca sobre alergias ni tipo de alimentación): ${p.reason}.` : "Que sea claramente distinto: otro ingrediente principal y otra técnica.";
  return `Eres un cocinero con mucho repertorio que cocina para una casa en España. Necesitan ${n > 1 ? `${n} OPCIONES de plato, para elegir una,` : "un plato"} para ${p.meal || "comer"} del ${p.label || "día"}${p.current && !p.exact ? `, en lugar de "${p.current}"` : ""}.
Para ${p.people || 2} personas. Tiempo disponible: ${p.time || "normal"} ("rápido" = 20 min máximo, "normal" = unos 40 min, "sin prisa" = lo que haga falta).
${ask}
${p.exact ? "" : p.free ? "Cumple lo que piden sin caer en el plato más típico, salvo que lo nombren." : varietyText(p, 8)}
${n > 1 ? `Las ${n} opciones deben ser muy distintas entre sí${p.free ? ", cumpliendo todas lo que piden" : " (ingrediente principal, técnica y país)"}.` : ""}
${p.exact ? "" : avoidText(p)}
${p.pantry?.length ? `Tienen en casa: ${p.pantry.join(", ")}. Úsalo solo si encaja; se puede comprar lo que falte.` : ""}

${rules(p)}

Responde SOLO con este JSON${n > 1 ? `, con ${n} recetas en "options"` : ""}: ${n > 1 ? `{"options": [${RECIPE_SHAPE}]}` : `{"recipe": ${RECIPE_SHAPE}}`}`;
}

function ticketPrompt() {
  return `Esta es la foto de un ticket de supermercado o tienda de España. Saca los productos de ALIMENTACIÓN y BEBIDA comprados
(ignora bolsas, productos de limpieza, higiene y droguería, pero sí cuéntalos en "total_ticket").
Traduce las abreviaturas del ticket a nombres normales (p. ej. "PECH.POLLO" → "pechuga de pollo", "LECHE S/L" → "leche sin lactosa").
Agrupa unidades repetidas. "price" es lo que se pagó por esa línea en euros (número con decimales, con descuentos aplicados).
"section" es una de: ${SECTIONS.join(", ")}.
Responde SOLO con este JSON:
{"store": "nombre de la tienda o vacío", "date": "AAAA-MM-DD o vacío", "total_ticket": 0.0,
 "items": [{"name": "pechuga de pollo", "qty": "500 g", "price": 3.95, "section": "Carne"}]}
Si no es un ticket o no se lee, devuelve {"store": "", "date": "", "total_ticket": 0, "items": [], "error": "explica qué pasa en una frase"}.`;
}

function listPrompt() {
  return `Esta es la foto de una LISTA DE LA COMPRA escrita a mano en un papel, en español de España. Pásala a limpio.
- Una entrada por producto, en el orden del papel. Si en una línea hay varios ("pan, leche y huevos"), sepáralos.
- "name": el producto con nombre normal, bien escrito y sin la cantidad. Completa abreviaturas claras ("choc." → "chocolate"). Respeta marcas y detalles ("leche sin lactosa Kaiku").
- "qty": la cantidad si está escrita ("2 kg", "6", "1 docena"); si no, vacío. No la inventes.
- NO incluyas lo que esté tachado ni lo que no sea un producto (títulos, fechas, teléfonos, dibujos).
- Si una palabra no se lee bien, pon lo más probable y "sure": false. No añadas nada que no esté en el papel.
- "section" es una de: ${SECTIONS.join(", ")}.
Responde SOLO con este JSON: {"items": [{"name": "leche", "qty": "2 l", "section": "Lácteos y huevos", "sure": true}]}
Si no hay ninguna lista o no se lee, devuelve {"items": [], "error": "explica qué pasa en una frase"}.`;
}

const clean = (s: unknown, n = 400) => String(s ?? "").slice(0, n);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  try {
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
    const { data: u, error: ue } = await admin.auth.getUser(jwt);
    if (ue || !u?.user) return json({ error: "Sesión caducada. Vuelve a entrar." }, 401);
    const uid = u.user.id;

    const [{ data: prof }, { data: acc }] = await Promise.all([
      admin.from("profiles").select("role, approved").eq("id", uid).maybeSingle(),
      admin.from("rancho_access").select("approved").eq("user_id", uid).maybeSingle(),
    ]);
    const isAdmin = prof?.role === "admin" && prof?.approved;
    if (!isAdmin && !acc?.approved) return json({ error: "Tu cuenta no tiene acceso a Rancho." }, 403);

    // límite diario por persona (los administradores no tienen límite)
    const day = new Date().toISOString().slice(0, 10);
    const { data: use } = await admin.from("rancho_ai_usage").select("n").eq("user_id", uid).eq("day", day).maybeSingle();
    const n = use?.n ?? 0;
    if (!isAdmin && n >= DAILY) return json({ error: `Has llegado al límite de ${DAILY} peticiones de hoy. Mañana más.` }, 429);

    const p = await req.json();
    let out;
    if (p.action === "menu") {
      if (!Array.isArray(p.days) || !p.days.length || p.days.length > 14) return json({ error: "Elige entre 1 y 14 días" }, 400);
      for (const k of ["allergies", "dislikes", "diet", "notes", "budget", "goal"]) p[k] = clean(p[k]);
      const count = () => admin.from("rancho_ai_usage").upsert({ user_id: uid, day, n: n + 1 });
      if (p.stream) {   // va contando cómo va: una línea JSON por aviso y la última con el menú
        const enc = new TextEncoder();
        const body = new ReadableStream({ async start(c) {
          const tell = (e: unknown) => { try { c.enqueue(enc.encode(JSON.stringify(e) + "\n")); } catch { /* se fue */ } };
          try { const result = await makeMenu(p, tell); await count(); tell({ ok: true, result, used: n + 1, limit: isAdmin ? null : DAILY }); }
          catch (e) { console.error("rancho-ai", (e as Error).message); tell({ error: (e as Error).message || "Error inesperado" }); }
          try { c.close(); } catch { /* ya cerrado */ }
        } });
        return new Response(body, { headers: { ...cors, "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
      }
      out = await makeMenu(p, () => {});
    } else if (p.action === "swap") {
      for (const k of ["allergies", "dislikes", "diet", "reason", "current"]) p[k] = clean(p[k]);
      out = await gemini([{ text: swapPrompt(p) }], { temperature: 1, check: (o) => !!(o?.recipe?.name || o?.options?.length) });
      if (Array.isArray(out.options)) { out.options = out.options.map((o: any) => o?.recipe || o).filter((o: any) => o?.name).slice(0, 3); out.recipe = out.options[0]; }
      if (!out.recipe?.name) throw new Error("La IA no devolvió un plato válido. Prueba otra vez.");
    } else if (p.action === "ticket") {
      if (!p.image || String(p.image).length > 8_000_000) return json({ error: "Foto no válida o demasiado grande" }, 400);
      out = await gemini([{ text: ticketPrompt() }, { inline_data: { mime_type: p.mime || "image/jpeg", data: p.image } }], { temperature: 0.1 });
    } else if (p.action === "lista") {
      if (!p.image || String(p.image).length > 8_000_000) return json({ error: "Foto no válida o demasiado grande" }, 400);
      out = await gemini([{ text: listPrompt() }, { inline_data: { mime_type: p.mime || "image/jpeg", data: p.image } }], { good: true, temperature: 0.1, patience: 8000, check: (o) => Array.isArray(o?.items) });
      out = { error: clean(out.error, 200), items: out.items.map((i: any) => ({ name: clean(i?.name, 80).trim(), qty: clean(i?.qty, 30).trim(), section: SECTIONS.includes(i?.section) ? i.section : "", sure: i?.sure !== false })).filter((i: any) => i.name).slice(0, 80) };
    } else {
      return json({ error: "Acción desconocida" }, 400);
    }

    await admin.from("rancho_ai_usage").upsert({ user_id: uid, day, n: n + 1 });
    return json({ ok: true, result: out, used: n + 1, limit: isAdmin ? null : DAILY });
  } catch (e) {
    console.error("rancho-ai", (e as Error).message);
    return json({ error: (e as Error).message || "Error inesperado" }, 500);
  }
});
