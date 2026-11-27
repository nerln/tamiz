// Pagina «Ahora» (web/novedades.html e web/en/novedades.html): legge data/catalogo.json e data/cambios.json,
// calcola le quattro sezioni con novedades-core.js e le scrive con el() (niente innerHTML).
// La lingua è quella della pagina (<html lang>). Nessuna richiesta a terzi, nessuno storage: la data di oggi è quella del browser.
import { el, oggi } from "./ui/dom.js";
import { cuatroListas, dividirCambios, fechaIdioma, nombreAreaIdioma, tipoTexto, nombreMesIdioma } from "./novedades-core.js";
import { iniciarIdioma } from "./i18n.js";

// In inglese traduce anche i testi dei dati (nomi e cambi del catalogo) con il dizionario; in spagnolo non fa niente.
iniciarIdioma();
const LANG = document.documentElement.lang === "en" ? "en" : "es";
const TEXTOS = {
  es: {
    ver: "Ver la ficha",
    plazoHasta: (f) => `Plazo hasta el ${f}`,
    cierra: (f) => `Cierra el ${f}`,
    abreEl: (f) => `Se abre el ${f}`,
    suele: (m) => `Suele abrirse en ${m} (orientativo)`,
    vacioAbierto: "Ahora mismo no hay ningún plazo verificado con fecha abierta.",
    todoElAno: (n) => `Además, hay ${n} ${n === 1 ? "ficha" : "fichas"} que se pueden pedir en cualquier momento del año. No tienen fecha de cierre.`,
    vacioCierra: "No hay ningún plazo que se cierre en los próximos 30 días.",
    vacioAbre: "No hay aperturas verificadas en los próximos 90 días.",
    vacioCambios: "No ha habido cambios en los últimos 60 días.",
    mas: (n) => `Ver ${n} ${n === 1 ? "cambio más antiguo" : "cambios más antiguos"} de estos 60 días`,
    error: "No se pudo cargar el catálogo. Recarga la página dentro de un rato.",
    datos: "Datos actualizados el",
  },
  en: {
    ver: "See the record",
    plazoHasta: (f) => `Deadline: ${f}`,
    cierra: (f) => `Closes on ${f}`,
    abreEl: (f) => `Opens on ${f}`,
    suele: (m) => `Usually opens in ${m} (indicative)`,
    vacioAbierto: "Right now there is no verified deadline with an open date.",
    todoElAno: (n) => `There ${n === 1 ? "is also 1 record" : `are also ${n} records`} that can be requested at any time of the year. They have no closing date.`,
    vacioCierra: "No deadline closes in the next 30 days.",
    vacioAbre: "No verified openings in the next 90 days.",
    vacioCambios: "There have been no changes in the last 60 days.",
    mas: (n) => `See ${n} ${n === 1 ? "older change" : "older changes"} from these 60 days`,
    error: "The catalogue could not be loaded. Reload the page in a little while.",
    datos: "Data updated on",
  },
};
const T = TEXTOS[LANG];
const RAIZ = new URL("../", import.meta.url);
const estado = document.getElementById("estado");
const listas = document.getElementById("ahora-listas");

async function cargaJson(nombre) {
  const res = await fetch(new URL(`data/${nombre}`, RAIZ));
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

// Un cambio o una scheda: etichetta dell'area, nome (testo), data in parole, link alla scheda.
function voce({ id, nombre, area }, cabecera, pie) {
  return el("li", { class: "voce", "data-area": area || "otras" },
    el("p", { class: "voce-cabecera" },
      el("span", { class: "etiqueta-area", text: nombreAreaIdioma(area, LANG) }),
      cabecera ? el("span", { class: "voce-fecha", text: cabecera }) : null),
    el("p", { class: "voce-nombre", text: nombre }),
    pie ? el("p", { class: "voce-pie", text: pie }) : null,
    el("p", { class: "voce-enlace" },
      el("a", { href: `index.html#ficha-${id}`, text: T.ver })));
}

function seccion(contenedor, elementos, vacio) {
  contenedor.replaceChildren(
    elementos.length
      ? el("ul", { class: "lista-novedades" }, elementos)
      : el("p", { class: "vacio", text: vacio }));
}

const fecha = (iso) => fechaIdioma(iso, LANG);

// Un giorno dei cambi: la data come titolo, poi le voci di quel giorno.
function giornoCambi(g) {
  return el("div", { class: "dia-cambios" },
    el("h3", { text: fecha(g.fecha) }),
    el("ul", { class: "lista-novedades" },
      g.cambios.map((c) => voce(c, `${tipoTexto(c.tipo, LANG)} · ${fecha(c.fecha)}`, c.texto))));
}

function pintaTodo(catalogo, cambios, hoy) {
  const d = cuatroListas(catalogo, hoy, cambios, []);

  const abierto = document.getElementById("sec-abierto");
  seccion(abierto, d.abierto_ahora.map((x) => voce(x, T.plazoHasta(fecha(x.fin)))), T.vacioAbierto);
  if (d.abiertas_todo_el_ano > 0) {
    abierto.append(el("p", { class: "pequeno todo-el-ano", text: T.todoElAno(d.abiertas_todo_el_ano) }));
  }

  seccion(document.getElementById("sec-cierra"),
    d.cierra_pronto.map((x) => voce(x, T.cierra(fecha(x.fin)))),
    T.vacioCierra);

  seccion(document.getElementById("sec-abre"),
    d.abre_pronto.map((x) => (x.mes
      ? voce(x, T.suele(nombreMesIdioma(x.mes, LANG)))
      : voce(x, T.abreEl(fecha(x.cuando)), x.fin ? T.plazoHasta(fecha(x.fin)) : null))),
    T.vacioAbre);

  // Qué ha cambiado: le prime 15 voci sempre visibili; il resto in un dettaglio apribile (non una lista infinita).
  const contenedor = document.getElementById("sec-cambios");
  const { primeros, resto } = dividirCambios(d.que_ha_cambiado, 15);
  if (!primeros.length) {
    contenedor.replaceChildren(el("p", { class: "vacio", text: T.vacioCambios }));
    return;
  }
  const nodos = primeros.map(giornoCambi);
  const restantes = resto.reduce((n, g) => n + g.cambios.length, 0);
  if (restantes > 0) {
    nodos.push(el("details", { class: "mas-cambios" },
      el("summary", { text: T.mas(restantes) }),
      resto.map(giornoCambi)));
  }
  contenedor.replaceChildren(...nodos);
}

async function arranca() {
  const hoy = oggi();
  let catalogo;
  try {
    catalogo = await cargaJson("catalogo.json");
  } catch (e) {
    estado.textContent = T.error;
    return;
  }
  // I cambi sono facoltativi: senza il file, la pagina mostra le altre sezioni e dice che non ci sono cambi.
  let cambios = [];
  try {
    const doc = await cargaJson("cambios.json");
    cambios = Array.isArray(doc.cambios) ? doc.cambios : [];
  } catch (e) {
    cambios = [];
  }
  pintaTodo(catalogo, cambios, hoy);
  listas.hidden = false;
  estado.hidden = true;
  const datos = document.getElementById("fecha-datos");
  datos.append(el("span", { class: "etiqueta-pequena", text: T.datos }), " ",
    el("strong", { text: fecha(catalogo.actualizado_el) }));
}

arranca();
