// La pagina «Guías paso a paso» (guias.html): le sette situazioni, con i passi, i documenti, i link ufficiali
// e le schede collegate. Legge data/guias.json (generato al build da scripts/guias.py). Niente dati della persona:
// la pagina non ha moduli e non scrive nulla nel browser.
import { el, fechaLarga } from "./ui/dom.js";
import { iniciarIdioma } from "./i18n.js";
import { guiasValidas, situaciones, ancla, enlaceFicha, pasosNumerados, urlSegura, idDeAncla } from "./guias-logica.js";

const estado = document.getElementById("estado");
const indice = document.getElementById("indice");
const contenido = document.getElementById("guias");
let guiasActuales = [];

function paso(p) {
  const bloque = (titulo, nodos) => el("div", { class: "bloque-paso" }, el("h4", { text: titulo }), nodos);
  return el("li", { class: "paso" },
    el("h3", { text: p.titulo }),
    p.texto ? el("p", { text: p.texto }) : null,
    p.documentos.length
      ? bloque("Documentos", el("ul", null, p.documentos.map((d) => el("li", { text: d }))))
      : null,
    p.enlaces.length
      ? bloque("Enlaces oficiales", el("ul", null, p.enlaces.map((e) =>
        el("li", null, el("a", { href: urlSegura(e.url) }, e.texto)))))
      : null,
    p.fichas.length
      ? bloque("Fichas relacionadas", el("ul", null, p.fichas.map((f) =>
        el("li", null, el("a", { href: enlaceFicha(f.id) }, f.nombre)))))
      : null);
}

function guia(g) {
  const tituloId = `${g.id}-titulo`;
  const fuentes = (Array.isArray(g.fuentes) ? g.fuentes : []).map(urlSegura).filter(Boolean);
  return el("section", { class: "guia", id: g.id, "aria-labelledby": tituloId },
    el("h2", { id: tituloId, tabindex: "-1", text: g.titulo }),
    g.para_quien ? el("p", { class: "para-quien" }, el("strong", { text: "Para quién: " }), g.para_quien) : null,
    el("ol", { class: "pasos" }, pasosNumerados(g).map(paso)),
    fuentes.length
      ? el("div", { class: "fuentes" },
        el("h3", { text: "Fuentes oficiales" }),
        el("ul", null, fuentes.map((u) => el("li", null, el("a", { href: u }, u)))),
        g.revisado_el ? el("p", { class: "pequeno", text: `Revisado el ${fechaLarga(g.revisado_el)}.` }) : null)
      : null);
}

// Se il frammento (#<id>) indica una guida, la porta in vista e sposta il fuoco sul suo titolo.
// Il browser cerca l'ancora quando la pagina arriva, prima che le sezioni esistano: va rifatto qui.
function irAGuia() {
  const id = idDeAncla(location.hash, guiasActuales);
  if (!id) return;
  const titulo = document.getElementById(`${id}-titulo`);
  if (!titulo) return;
  titulo.scrollIntoView({ block: "start" });
  titulo.focus({ preventScroll: true });
}

function mostrar(guias) {
  guiasActuales = guias;
  const lista = situaciones(guias);
  indice.replaceChildren(...lista.map((s) =>
    el("li", null, el("a", { class: "indice-enlace", href: ancla(s.id) }, s.titulo))));
  contenido.replaceChildren(...guias.map(guia));
  irAGuia();
}

async function arrancar() {
  try {
    const res = await fetch(new URL("../data/guias.json", import.meta.url));
    if (!res.ok) throw new Error(String(res.status));
    const guias = guiasValidas(await res.json());
    if (!guias.length) throw new Error("vacío");
    mostrar(guias);
    estado.hidden = true;
    window.addEventListener("hashchange", irAGuia);
  } catch (e) {
    estado.textContent = "No se han podido cargar las guías. Inténtalo de nuevo más tarde.";
  }
}

iniciarIdioma(); // in inglese traduce la pagina (no fa niente in spagnolo)
arrancar();
