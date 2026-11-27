// Il riquadro «¿Cuál es tu situación?» nella pagina d'inizio: le sette guide come link a guias.html#<id>.
// Legge data/guias.json. Se il file manca o non si legge, extras.js nasconde il riquadro e il sito resta com'è.
import { el } from "./dom.js";
import { guiasValidas, situaciones, ancla } from "../guias-logica.js";

const CSS = new URL("../../css/guias.css", import.meta.url).href;

// Lo stile del riquadro sta in css/guias.css: il link si aggiunge al <head> una volta sola.
function asegurarCss() {
  if (document.querySelector('link[data-modulo="guias"]')) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = CSS;
  link.setAttribute("data-modulo", "guias");
  document.head.appendChild(link);
}

export async function montar(contenedor) {
  const res = await fetch(new URL("../../data/guias.json", import.meta.url));
  if (!res.ok) throw new Error(String(res.status));
  const lista = situaciones(guiasValidas(await res.json()));
  if (!lista.length) return;
  asegurarCss();
  contenedor.replaceChildren(el("section", { class: "caja guias-inicio", "aria-labelledby": "guias-inicio-titulo" },
    el("h2", { id: "guias-inicio-titulo", text: "¿Cuál es tu situación?" }),
    el("p", { class: "pequeno", text: "Elige la que más se parece a la tuya. Verás los pasos, los documentos y los enlaces oficiales." }),
    el("ul", { class: "guias-lista" },
      lista.map((s) => el("li", null, el("a", { class: "guias-enlace", href: `guias.html${ancla(s.id)}` }, s.titulo))))));
}
