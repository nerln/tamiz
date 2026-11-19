// Moduli facoltativi della pagina d'inizio. Ognuno sta in un file suo (web/js/ui/<nome>.js) ed esporta
// `montar(contenedor, ctx)`, che riempie il suo riquadro. Se un modulo manca o fallisce, il riquadro
// resta nascosto e il sito funziona come prima: nessun modulo è necessario al questionario.
// Un modulo entra in questo elenco solo quando il suo file esiste: una riga che punta a un file che
// manca darebbe un 404 a ogni apertura dell'inizio. I quattro riquadri previsti (buscador, ahora,
// guias, cifras) hanno già il loro posto in ui/inicio.js.
const EXTRAS = [
  // ["buscador", "./ui/buscador.js"],
  // ["ahora", "./ui/ahora.js"],
  // ["guias", "./ui/guias.js"],
  // ["cifras", "./ui/cifras.js"],
];

// Il riquadro vuoto di un modulo: l'inizio lo mette dove vuole che compaia.
export function hueco(el, nombre) {
  return el("div", { id: `extra-${nombre}`, class: "extra", hidden: true });
}

export async function montarExtras(raiz, ctx) {
  for (const [nombre, ruta] of EXTRAS) {
    const contenedor = raiz.querySelector(`#extra-${nombre}`);
    if (!contenedor) continue;
    try {
      const modulo = await import(ruta);
      await modulo.montar(contenedor, ctx);
      contenedor.hidden = !contenedor.hasChildNodes();
    } catch (e) {
      contenedor.hidden = true;
    }
  }
}
