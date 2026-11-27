// Riquadro «Lo último» nella pagina d'inizio: i 5 cambi più recenti (da data/cambios.json, prodotto dal build).
// Se il file manca o non si legge, il riquadro resta vuoto e lo nasconde extras.js. Nessun dato della persona.
import { el, fechaLarga, nombreArea, areaValida } from "./dom.js";

const RUTA = new URL("../../data/cambios.json", import.meta.url);
const TIPO = { nueva: "Ficha nueva", actualizada: "Ficha actualizada", cerrada: "Plazo cerrado", abierta: "Plazo abierto" };
const MAX = 5;

// Restituisce i cambi fino a oggi, dal più recente, al massimo MAX. Funzione pura, esportata per le prove.
export function ultimos(cambios, hoy, max = MAX) {
  return (Array.isArray(cambios) ? cambios : [])
    .filter((c) => c && typeof c.fecha === "string" && c.fecha <= hoy && typeof c.nombre === "string")
    .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, max);
}

function voce(c) {
  return el("li", { class: "ahora-voce" },
    el("p", { class: "ahora-cabecera" },
      el("span", { class: "etiqueta-area", text: nombreArea(areaValida(c.area)) }),
      el("span", { class: "ahora-fecha", text: `${TIPO[c.tipo] || "Cambio"} · ${fechaLarga(c.fecha)}` })),
    el("p", { class: "ahora-nombre", text: c.nombre }),
    el("p", { class: "ahora-enlace" },
      el("a", { href: `index.html#ficha-${c.id}`, text: "Ver la ficha" })));
}

// Lo stile del riquadro: un solo <link> nel <head>, aggiunto la prima volta (non due volte).
const CSS = new URL("../../css/ahora.css", import.meta.url).href;
function estiliAggiunti() {
  if (document.querySelector(`link[href="${CSS}"]`)) return;
  document.head.append(el("link", { rel: "stylesheet", href: CSS }));
}

export async function montar(contenedor, ctx) {
  estiliAggiunti();
  let doc;
  try {
    const res = await fetch(RUTA);
    if (!res.ok) return;
    doc = await res.json();
  } catch (e) {
    return; // senza cambios.json il riquadro resta vuoto
  }
  const lista = ultimos(doc && doc.cambios, ctx.hoy);
  if (!lista.length) return;
  contenedor.replaceChildren(
    el("section", { class: "caja ahora", "aria-labelledby": "lo-ultimo" },
      el("h2", { id: "lo-ultimo", text: "Lo último" }),
      el("p", { class: "pequeno", text: "Los cambios más recientes en las fichas. Compruébalos siempre en la fuente." }),
      el("ol", { class: "lista-ahora" }, lista.map(voce)),
      el("p", { class: "ahora-mas" },
        el("a", { href: "novedades.html", text: "Ver qué está abierto y qué ha cambiado" }))));
}
