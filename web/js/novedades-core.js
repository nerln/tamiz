// Ahora: la logica della pagina «Ahora», senza DOM. Da catalogo, data di oggi, cambi e plazas previstas
// ricava quattro elenchi: abierto ahora, se cierra pronto, se abre pronto, qué ha cambiado.
// Niente fetch, niente storage, niente import da ui/: il modulo gira anche in node (tests/novedades.test.mjs).
// Regole come in ui/inicio.js e in ui/dom.js (copiate qui perché dom.js carica la lingua della pagina).

export const AREAS = [
  ["familia", "Familia"], ["vivienda", "Vivienda"], ["empleo", "Empleo"], ["estudios", "Estudios"],
  ["investigacion", "Investigación"], ["impuestos", "Impuestos"], ["salud_cuidados", "Salud y cuidados"],
  ["extranjeria", "Extranjería"], ["emprender", "Emprender"], ["jovenes_ocio", "Jóvenes y ocio"],
  ["servicios_sociales", "Servicios sociales"], ["empleo_publico", "Empleo público"],
];
const NOMBRE_AREA = new Map(AREAS);
export const nombreArea = (a) => NOMBRE_AREA.get(a) || "Otras";

export const TIPOS_CAMBIO = {
  nueva: "Ficha nueva",
  actualizada: "Ficha actualizada",
  cerrada: "Plazo cerrado",
  abierta: "Plazo abierto",
};

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];
export const nombreMes = (n) => MESES[n - 1] || "";

// Testi per la pagina in inglese (web/en/novedades.html). Le schede e i testi dei cambi restano in spagnolo:
// sono dati del catalogo. Qui solo nomi di aree, tipi di cambio, mesi e date.
const AREAS_EN = {
  familia: "Family", vivienda: "Housing", empleo: "Employment", estudios: "Studies",
  investigacion: "Research", impuestos: "Taxes", salud_cuidados: "Health and care",
  extranjeria: "Immigration", emprender: "Starting a business", jovenes_ocio: "Young people and leisure",
  servicios_sociales: "Social services", empleo_publico: "Public employment",
};
const TIPOS_EN = {
  nueva: "New entry", actualizada: "Updated entry", cerrada: "Deadline closed", abierta: "Deadline open",
};
const MESES_EN = ["January", "February", "March", "April", "May", "June", "July", "August",
  "September", "October", "November", "December"];

// Il nome dell'area nella lingua della pagina. Un'area sconosciuta diventa «Otras» / «Other».
export const nombreAreaIdioma = (a, lang = "es") =>
  lang === "en" ? (AREAS_EN[a] || "Other") : nombreArea(a);

export const tipoTexto = (tipo, lang = "es") =>
  lang === "en" ? (TIPOS_EN[tipo] || "Change") : (TIPOS_CAMBIO[tipo] || "Cambio");

export const nombreMesIdioma = (n, lang = "es") =>
  lang === "en" ? (MESES_EN[n - 1] || "") : nombreMes(n);

const ES_ISO = /^\d{4}-\d{2}-\d{2}$/;

// Dal 2099 in poi una data di fine è un tetto tecnico del calcolo: non è una scadenza (come esFinTecnico in dom.js).
export function esFinTecnico(iso) {
  return typeof iso === "string" && /^\d{4}/.test(iso) && Number(iso.slice(0, 4)) >= 2099;
}

// «12 de noviembre de 2026», da AAAA-MM-DD. Se la data non è valida, restituisce il testo com'è.
export function fechaEnPalabras(iso) {
  if (typeof iso !== "string" || !ES_ISO.test(iso)) return iso || "";
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} de ${nombreMes(m)} de ${y}`;
}

// La stessa data nella lingua della pagina: «12 de noviembre de 2026» o «November 12, 2026».
export function fechaIdioma(iso, lang = "es") {
  if (lang !== "en") return fechaEnPalabras(iso);
  if (typeof iso !== "string" || !ES_ISO.test(iso)) return iso || "";
  const [y, m, d] = iso.split("-").map(Number);
  return `${nombreMesIdioma(m, "en")} ${d}, ${y}`;
}

export function giorniTra(da, a) {
  const [y1, m1, d1] = da.split("-").map(Number);
  const [y2, m2, d2] = a.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export function sumaGiorni(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// I tre mesi da guardare: quello di oggi e i due successivi, come numeri 1-12 (dicembre -> gennaio).
export function mesesVentana(hoy) {
  const m = Number(hoy.slice(5, 7));
  return [0, 1, 2].map((k) => ((m - 1 + k) % 12) + 1);
}

const valida = (iso) => typeof iso === "string" && ES_ISO.test(iso);
const esVerificado = (plazo) => plazo && plazo.verificado === true;

function fichaDi(catalogo, id) {
  return (catalogo.fichas || []).find((f) => f.id === id) || null;
}

function pieza(f, extra) {
  return {
    id: f.id,
    nombre: f.nombre,
    area: f.area || null,
    nombre_area: nombreArea(f.area),
    ...extra,
  };
}

// «Abierto ahora»: plazo por fechas, verificado, con inicio <= hoy <= fin (senza inicio basta hoy <= fin).
// Ordinate per fin. Le schede «abierto_todo_el_ano» restano fuori: se ne dà solo il conteggio.
export function abiertoAhora(catalogo, hoy) {
  const lista = [];
  let todoElAno = 0;
  for (const f of catalogo.fichas || []) {
    const p = f.plazo || {};
    if (p.tipo === "abierto_todo_el_ano") { todoElAno += 1; continue; }
    if (p.tipo !== "fechas" || !esVerificado(p) || !valida(p.fin) || esFinTecnico(p.fin)) continue;
    const abierta = (!valida(p.inicio) || p.inicio <= hoy) && hoy <= p.fin;
    if (abierta) lista.push(pieza(f, { inicio: valida(p.inicio) ? p.inicio : null, fin: p.fin }));
  }
  lista.sort((a, b) => (a.fin < b.fin ? -1 : a.fin > b.fin ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { lista, todo_el_ano: todoElAno };
}

// «Se cierra pronto»: tra le aperte ora, la fine cade entro 30 giorni (oggi compreso).
export function cierraPronto(abiertas, hoy, dias = 30) {
  return abiertas.filter((x) => giorniTra(hoy, x.fin) <= dias);
}

// «Se abre pronto»: apertura futura verificata entro 90 giorni, più le convocatorie annuali o cerrado
// con mes_habitual nei tre mesi da oggi (solo se non verificate). Le date vere vengono prima, poi le indicazioni di mese (orientative).
// previstas: elenco facoltativo {id, nombre, area, inicio} (data di apertura vera, verificata).
export function abrePronto(catalogo, hoy, previstas = []) {
  const datate = [];
  const orientativas = [];
  const meses = mesesVentana(hoy);
  for (const f of catalogo.fichas || []) {
    const p = f.plazo || {};
    if (p.tipo === "fechas" && esVerificado(p) && valida(p.inicio) && p.inicio > hoy
        && giorniTra(hoy, p.inicio) <= 90 && !esFinTecnico(p.inicio)) {
      datate.push(pieza(f, { cuando: p.inicio, fin: valida(p.fin) ? p.fin : null }));
    } else if ((p.tipo === "convocatoria_anual" || p.tipo === "cerrado") && Number.isInteger(p.mes_habitual)
        && !esVerificado(p)) {
      // Il mese è un'indicazione solo per le schede NON verificate: una scheda verificata (per esempio CCSE,
      // con la sua apertura già scritta nella nota) ha date vere e non va mostrata come «suele abrirse».
      const pos = meses.indexOf(p.mes_habitual);
      if (pos >= 0) orientativas.push(pieza(f, { mes: p.mes_habitual, mes_nombre: nombreMes(p.mes_habitual), orden: pos }));
    }
  }
  for (const pr of previstas || []) {
    if (!pr || typeof pr.nombre !== "string" || !valida(pr.inicio)) continue;
    if (pr.inicio > hoy && giorniTra(hoy, pr.inicio) <= 90) {
      datate.push({ id: pr.id || null, nombre: pr.nombre, area: pr.area || null, nombre_area: nombreArea(pr.area),
        cuando: pr.inicio, fin: null });
    }
  }
  datate.sort((a, b) => (a.cuando < b.cuando ? -1 : a.cuando > b.cuando ? 1 : a.nombre.localeCompare(b.nombre)));
  orientativas.sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre));
  return [...datate, ...orientativas];
}

// «Qué ha cambiado»: i cambi degli ultimi 60 giorni (oggi compreso), raggruppati per data, dal più recente.
// Un cambio il cui id non è nel catalogo esce. Il nome e l'area vengono dal catalogo.
export function queHaCambiado(catalogo, hoy, cambios, dias = 60) {
  const desde = sumaGiorni(hoy, -dias);
  const porFecha = new Map();
  for (const c of cambios || []) {
    if (!c || !valida(c.fecha) || c.fecha < desde || c.fecha > hoy) continue;
    const f = fichaDi(catalogo, c.id);
    if (!f) continue;
    const voce = { id: c.id, tipo: c.tipo, tipo_texto: TIPOS_CAMBIO[c.tipo] || "Cambio",
      texto: typeof c.texto === "string" ? c.texto : "", nombre: f.nombre, area: f.area || null,
      nombre_area: nombreArea(f.area), fecha: c.fecha };
    if (!porFecha.has(c.fecha)) porFecha.set(c.fecha, []);
    porFecha.get(c.fecha).push(voce);
  }
  return [...porFecha.keys()].sort().reverse().map((fecha) => ({
    fecha,
    cambios: porFecha.get(fecha).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
  }));
}

// Spezza i gruppi per data in due parti: le prime `visibili` voci (un gruppo può essere spezzato a metà,
// con la stessa data nelle due parti) e il resto, che la pagina mette in un dettaglio apribile.
export function dividirCambios(grupos, visibili = 15) {
  const primeros = [];
  const resto = [];
  let contadas = 0;
  for (const g of grupos || []) {
    const libres = Math.max(0, visibili - contadas);
    const parte = g.cambios.slice(0, libres);
    const otra = g.cambios.slice(libres);
    contadas += parte.length;
    if (parte.length) primeros.push({ fecha: g.fecha, cambios: parte });
    if (otra.length) resto.push({ fecha: g.fecha, cambios: otra });
  }
  const total = (grupos || []).reduce((n, g) => n + g.cambios.length, 0);
  return { primeros, resto, total };
}

// I quattro elenchi della pagina, in un solo oggetto.
export function cuatroListas(catalogo, hoy, cambios = [], previstas = []) {
  const { lista, todo_el_ano } = abiertoAhora(catalogo, hoy);
  return {
    hoy,
    abierto_ahora: lista,
    abiertas_todo_el_ano: todo_el_ano,
    cierra_pronto: cierraPronto(lista, hoy),
    abre_pronto: abrePronto(catalogo, hoy, previstas),
    que_ha_cambiado: queHaCambiado(catalogo, hoy, cambios),
  };
}
