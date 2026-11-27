// Buscador di Tamiz: funzioni pure, senza DOM e senza rete. Il modulo web/js/ui/buscador.js le usa
// e le prove stanno in tests/buscar.test.mjs (node --test).
// Le fonti arrivano già lette: catalogo (fichas, glosario), indice (convocatorias), guias, cifras.
// Una fonte mancante o rotta non fa fallire niente: quella fonte semplicemente non entra nell'indice.

// Ordine dei gruppi nei risultati e loro nome in spagnolo.
export const GRUPOS = [
  ["ficha", "Fichas"],
  ["guia", "Guías"],
  ["palabra", "Palabras del glosario"],
  ["cifra", "Cifras"],
  ["convocatoria", "Convocatorias del índice"],
];
const ORDEN_GRUPO = new Map(GRUPOS.map(([k], i) => [k, i]));

// Nomi delle aree del catalogo (copia di AREAS in ui/dom.js, qui per restare senza DOM).
const NOMBRE_AREA = {
  familia: "Familia", vivienda: "Vivienda", empleo: "Empleo", estudios: "Estudios",
  investigacion: "Investigación", impuestos: "Impuestos", salud_cuidados: "Salud y cuidados",
  extranjeria: "Extranjería", emprender: "Emprender", jovenes_ocio: "Jóvenes y ocio",
  servicios_sociales: "Servicios sociales", empleo_publico: "Empleo público",
};

// Minuscole, senza accenti né segni diacritici, spazi compattati.
export function normalizar(testo) {
  return String(testo ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Le parole di un testo normalizzato: sequenze di lettere e cifre.
export function palabrasDe(testo) {
  return normalizar(testo).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

const texto = (x) => (typeof x === "string" ? x : "");
const lista = (x) => (Array.isArray(x) ? x.filter((y) => y && typeof y === "object") : []);

// Un link esterno passa solo se è https.
function urlOficial(...candidatas) {
  for (const u of candidatas) {
    if (typeof u === "string" && /^https:\/\/[^\s]+$/.test(u)) return u;
  }
  return null;
}

// Una voce dell'indice. `titulo` pesa di più; `textoNorm` contiene tutto, titolo incluso.
function voce(tipo, id, titulo, { partes = [], detalle = "", href = null, url = null, externo = false }) {
  const tituloNorm = normalizar(titulo);
  return {
    tipo,
    id,
    titulo,
    detalle,
    href,
    url,
    externo,
    tituloPalabras: palabrasDe(titulo),
    tituloNorm,
    textoNorm: normalizar([titulo, ...partes].filter(Boolean).join(" ")),
    textoPalabras: palabrasDe([titulo, ...partes].filter(Boolean).join(" ")),
  };
}

// Costruisce l'indice da tutte le fonti. Ogni fonte può mancare (null o undefined) o essere rotta.
export function construirIndice({ catalogo, indice, guias, cifras } = {}) {
  const voci = [];

  for (const f of lista(catalogo?.fichas)) {
    if (typeof f.id !== "string" || !f.nombre) continue;
    const area = NOMBRE_AREA[f.area] || "";
    const cuantia = typeof f.cuantia?.texto === "string" ? f.cuantia.texto : "";
    voci.push(voce("ficha", f.id, texto(f.nombre), {
      partes: [texto(f.resumen), texto(f.organismo), area, cuantia],
      detalle: texto(f.resumen),
      href: `#ficha-${f.id}`,
    }));
  }

  for (const g of lista(guias?.guias)) {
    if (typeof g.id !== "string" || !g.titulo) continue;
    const pasos = lista(g.pasos).flatMap((p) => [texto(p.titulo), texto(p.texto)]);
    voci.push(voce("guia", g.id, texto(g.titulo), {
      partes: [texto(g.para_quien), ...pasos],
      detalle: texto(g.para_quien),
      href: `guias.html#${encodeURIComponent(g.id)}`,
    }));
  }

  for (const p of lista(catalogo?.glosario)) {
    if (!p.termino) continue;
    voci.push(voce("palabra", p.termino, texto(p.termino), {
      partes: [texto(p.explicacion)],
      detalle: texto(p.explicacion),
    }));
  }

  for (const c of lista(cifras?.cifras)) {
    if (typeof c.id !== "string" || !c.nombre) continue;
    voci.push(voce("cifra", c.id, texto(c.nombre), {
      partes: [texto(c.explicacion)],
      detalle: texto(c.explicacion),
      href: "cifras.html",
    }));
  }

  for (const c of lista(indice?.convocatorias)) {
    if (!c.titulo) continue;
    const url = urlOficial(c.url_bdns, c.url_bases);
    voci.push(voce("convocatoria", `${c.titulo}|${c.organo || ""}`, texto(c.titulo), {
      partes: [texto(c.organo)],
      detalle: texto(c.organo),
      url,
      externo: url !== null,
      href: url,
    }));
  }

  return voci;
}

// Punteggio di una voce per le parole cercate, o null se una parola non compare affatto.
// Per ogni parola: intera nel titolo 3, inizio di parola nel titolo 2, inizio di parola nel resto del testo 1.
// Solo l'inizio di parola nel resto: così «ano» non pesca «mano» o «ciudadano» dentro un testo lungo.
function puntuar(v, palabras) {
  let total = 0;
  for (const w of palabras) {
    if (v.tituloPalabras.includes(w)) total += 3;
    else if (v.tituloPalabras.some((x) => x.startsWith(w))) total += 2;
    else if (v.textoPalabras.some((x) => x.startsWith(w))) total += 1;
    else return null;
  }
  return total;
}

// Cerca nell'indice. Tutte le parole devono comparire. Almeno 2 lettere, altrimenti nessun risultato.
export function buscar(indice, consulta) {
  const letras = normalizar(consulta).replace(/\s/g, "").length;
  if (letras < 2 || !Array.isArray(indice)) return [];
  const palabras = [...new Set(palabrasDe(consulta))];
  if (!palabras.length) return [];
  const res = [];
  for (const v of indice) {
    const punteggio = puntuar(v, palabras);
    if (punteggio !== null) res.push({ ...v, puntuacion: punteggio });
  }
  res.sort((a, b) =>
    b.puntuacion - a.puntuacion
    || ORDEN_GRUPO.get(a.tipo) - ORDEN_GRUPO.get(b.tipo)
    || (a.tituloNorm < b.tituloNorm ? -1 : a.tituloNorm > b.tituloNorm ? 1 : 0)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return res;
}

// Raggruppa i risultati (già ordinati) per tipo, nell'ordine di GRUPOS. Solo i gruppi non vuoti.
export function agrupar(resultados) {
  return GRUPOS
    .map(([tipo, nombre]) => ({ tipo, nombre, items: resultados.filter((r) => r.tipo === tipo) }))
    .filter((g) => g.items.length > 0);
}
