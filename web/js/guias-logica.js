// Funzioni pure per le guide paso a paso: nessun DOM, nessuna richiesta di rete.
// Le usano la pagina guias.html (web/js/guias.js) e il riquadro dell'inizio (web/js/ui/guias.js).

const RE_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Un id di guida o di scheda: solo minuscole, cifre e trattini, così può finire in un frammento d'URL.
export function esIdValido(id) {
  return typeof id === "string" && id.length <= 120 && RE_ID.test(id);
}

// Solo https, senza spazi: un link che non lo è non si mostra.
export function urlSegura(url) {
  if (typeof url !== "string" || !url.startsWith("https://") || /\s/.test(url)) return null;
  return url;
}

// Dal documento data/guias.json, solo le guide che hanno un id valido, un titolo e dei passi.
export function guiasValidas(doc) {
  const lista = doc && Array.isArray(doc.guias) ? doc.guias : [];
  return lista.filter((g) => g && esIdValido(g.id) && typeof g.titulo === "string" && Array.isArray(g.pasos));
}

// L'elenco delle situazioni (per il menu della pagina e per il riquadro dell'inizio).
export function situaciones(guias) {
  return guiasValidas({ guias }).map((g) => ({ id: g.id, titulo: g.titulo, para_quien: g.para_quien || "" }));
}

// Dal frammento della pagina (location.hash, per esempio «#vivienda-alquiler») l'id della guida da mostrare.
// Dà null se il frammento è vuoto, non è un id valido o non corrisponde a una guida della lista.
export function idDeAncla(hash, guias) {
  if (typeof hash !== "string") return null;
  let id;
  try {
    id = decodeURIComponent(hash.replace(/^#/, ""));
  } catch (e) {
    return null;
  }
  if (!esIdValido(id)) return null;
  return guiasValidas({ guias }).some((g) => g.id === id) ? id : null;
}

// Il frammento della pagina di una guida: #<id>.
export function ancla(id) {
  return esIdValido(id) ? `#${id}` : "";
}

// Il collegamento a una scheda: index.html#ficha-<id>, come negli altri link del sito.
export function enlaceFicha(id) {
  return esIdValido(id) ? `index.html#ficha-${id}` : null;
}

// I passi numerati a partire da 1, con i campi che la pagina usa (senza campi vuoti).
export function pasosNumerados(guia) {
  const pasos = guia && Array.isArray(guia.pasos) ? guia.pasos : [];
  return pasos.map((p, i) => ({
    numero: i + 1,
    titulo: typeof p.titulo === "string" ? p.titulo : "",
    texto: typeof p.texto === "string" ? p.texto : "",
    documentos: Array.isArray(p.documentos) ? p.documentos.filter((d) => typeof d === "string" && d.trim()) : [],
    enlaces: Array.isArray(p.enlaces)
      ? p.enlaces.filter((e) => e && typeof e.texto === "string" && urlSegura(e.url))
      : [],
    fichas: Array.isArray(p.fichas)
      ? p.fichas.filter((f) => f && esIdValido(f.id) && typeof f.nombre === "string")
      : [],
  }));
}
