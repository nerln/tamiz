// Riquadro «Cifras del año» della pagina d'inizio: IPREM e SMI con una riga di spiegazione e il link alla calcolatrice.
// Legge data/cifras.json (generato al build). Se il file manca o non ha le cifre, il riquadro resta vuoto e nascosto.
import { el } from "./dom.js";
import { resumenAnio, formatoEuros, unir } from "../cifras-core.js";

const RAIZ_MODULO = new URL("../../", import.meta.url);
const ESTILO = new URL("css/cifras.css", RAIZ_MODULO).href;

// Lo stile del riquadro si aggiunge una volta sola, anche se la pagina lo ha già.
function asegurarEstilo() {
  if (document.head.querySelector('link[data-modulo="cifras"]')) return;
  document.head.appendChild(el("link", { rel: "stylesheet", href: ESTILO, "data-modulo": "cifras" }));
}

async function cargarCifras() {
  const res = await fetch(new URL("data/cifras.json", RAIZ_MODULO));
  if (!res.ok) throw new Error(String(res.status));
  const doc = await res.json();
  return Array.isArray(doc.cifras) ? doc.cifras : [];
}

export async function montar(contenedor) {
  const cifras = await cargarCifras();
  const { ipremMes, smiMes } = resumenAnio(cifras);
  if (!ipremMes || !smiMes.length) return;

  asegurarEstilo();
  const smiTexto = unir(smiMes.map((c) => `${formatoEuros(c.valor)} al mes en ${c.anio}`));

  contenedor.replaceChildren(el("section", { class: "cifras-inicio", "aria-labelledby": "titulo-cifras-inicio" },
    el("h2", { id: "titulo-cifras-inicio", text: "Cifras del año" }),
    el("p", { text: `IPREM de ${ipremMes.anio} (prorrogado): ${formatoEuros(ipremMes.valor)} al mes. Es la referencia de renta que usan muchas ayudas.` }),
    el("p", { text: `SMI: ${smiTexto}. Es el salario mínimo que fija el Gobierno cada año.` }),
    el("p", null, el("a", { href: "cifras.html", text: "Calcula cuántas veces el IPREM son tus ingresos" }))));
}
