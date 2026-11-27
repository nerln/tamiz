// Buscador nella pagina d'inizio. Modulo facoltativo di extras.js: esporta montar(contenedor, ctx).
// Il testo che la persona scrive resta in questa pagina: niente URL, niente storage, niente rete
// verso altri host. indice.json, guias.json e cifras.json si leggono solo alla prima ricerca.
import { el, nuovoId } from "./dom.js";
import { buscar, agrupar, construirIndice, normalizar } from "../buscar-core.js";

const LIMITE_POR_GRUPO = 6;
const PAUSA_MS = 250;
const MINIMO_LETRAS = 2;

const FUENTES = {
  indice: "../../data/indice.json",
  guias: "../../data/guias.json",
  cifras: "../../data/cifras.json",
};
const ESTILO = "../../css/buscador.css";

// Una sola lettura delle fonti per tutta la pagina: la promessa resta in memoria del modulo.
let indicePromesa = null;

async function leerJson(ruta) {
  try {
    const res = await fetch(new URL(ruta, import.meta.url), { cache: "no-cache" });
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  }
}

function cargarIndice(catalogo) {
  if (!indicePromesa) {
    indicePromesa = Promise.all([leerJson(FUENTES.indice), leerJson(FUENTES.guias), leerJson(FUENTES.cifras)])
      .then(([indice, guias, cifras]) => construirIndice({ catalogo, indice, guias, cifras }))
      .catch(() => construirIndice({ catalogo }));
  }
  return indicePromesa;
}

// Aggiunge una sola volta il foglio di stile del buscador.
function asegurarEstilo() {
  if (document.head.querySelector('link[data-modulo="buscador"]')) return;
  document.head.appendChild(el("link", {
    rel: "stylesheet",
    href: new URL(ESTILO, import.meta.url).href,
    "data-modulo": "buscador",
  }));
}

function itemNodo(r) {
  let titulo;
  if (r.href) {
    titulo = el("a", {
      href: r.href,
      rel: r.externo ? "noopener" : null,
      target: r.externo ? "_blank" : null,
    }, r.titulo, r.externo ? el("span", { class: "buscador-nueva" }, " (se abre en otra pestaña)") : null);
  } else {
    titulo = el("span", { class: "buscador-termino", text: r.titulo });
  }
  return el("li", { class: "buscador-item" },
    el("p", { class: "buscador-titulo" }, titulo),
    r.detalle ? el("p", { class: "buscador-detalle", text: r.detalle }) : null);
}

function grupoNodo(g) {
  const ul = el("ul", { class: "buscador-lista" });
  let expandido = false;
  const boton = g.items.length > LIMITE_POR_GRUPO
    ? el("button", { type: "button", class: "buscador-mas", "aria-expanded": "false" }, "Ver más")
    : null;

  const dibujar = () => {
    const visibles = expandido ? g.items : g.items.slice(0, LIMITE_POR_GRUPO);
    ul.replaceChildren(...visibles.map(itemNodo));
    if (boton) {
      boton.setAttribute("aria-expanded", String(expandido));
      boton.textContent = expandido ? "Ver menos" : "Ver más";
    }
  };
  if (boton) boton.addEventListener("click", () => { expandido = !expandido; dibujar(); });
  dibujar();

  return el("section", { class: "buscador-grupo" },
    el("h3", { text: `${g.nombre} (${g.items.length})` }),
    ul,
    boton);
}

export function montar(contenedor, ctx) {
  asegurarEstilo();
  const catalogo = ctx?.catalogo || null;
  const idTitulo = nuovoId("buscador-titulo");
  const idCampo = nuovoId("buscador-campo");
  const idAyuda = nuovoId("buscador-ayuda");

  const campo = el("input", {
    id: idCampo,
    type: "search",
    class: "buscador-campo",
    autocomplete: "off",
    spellcheck: "false",
    "aria-describedby": idAyuda,
  });
  const ayuda = el("p", { id: idAyuda, class: "buscador-ayuda",
    text: "Escribe al menos 2 letras. Se busca mientras escribes; lo que escribes no sale de esta página." });
  const estado = el("p", { class: "buscador-estado", "aria-live": "polite" });
  const resultados = el("div", { class: "buscador-resultados" });

  let temporizador = null;
  let secuencia = 0;

  function vaciar() {
    resultados.replaceChildren();
    estado.textContent = "";
  }

  async function lanzar(consulta) {
    const mia = ++secuencia;
    if (normalizar(consulta).replace(/\s/g, "").length < MINIMO_LETRAS) {
      vaciar();
      return;
    }
    estado.textContent = "Buscando…";
    const indice = await cargarIndice(catalogo);
    if (mia !== secuencia) return; // è arrivata una ricerca più recente
    const res = buscar(indice, consulta);
    resultados.replaceChildren();
    if (!res.length) {
      estado.textContent = "No hemos encontrado nada con esas palabras.";
      return;
    }
    estado.textContent = `Hemos encontrado ${res.length} ${res.length === 1 ? "resultado" : "resultados"}.`;
    resultados.replaceChildren(...agrupar(res).map(grupoNodo));
  }

  campo.addEventListener("input", () => {
    clearTimeout(temporizador);
    const consulta = campo.value;
    temporizador = setTimeout(() => lanzar(consulta), PAUSA_MS);
  });
  campo.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    clearTimeout(temporizador);
    secuencia++;
    campo.value = "";
    vaciar();
  });

  const raiz = el("section", { class: "buscador", "aria-labelledby": idTitulo },
    el("h2", { id: idTitulo, text: "Buscar en Tamiz" }),
    el("label", { class: "buscador-etiqueta", for: idCampo, text: "Busca una ayuda, un trámite o una palabra" }),
    campo,
    ayuda,
    estado,
    resultados);

  contenedor.replaceChildren(raiz);
}
