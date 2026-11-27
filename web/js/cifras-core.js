// Cifre dell'anno e calcolatrice delle soglie (IPREM e SMI): funzioni pure, senza DOM, senza richieste.
// Usate dalla pagina cifras.html (cifras.js) e dal riquadro dell'inizio (ui/cifras.js).
// I conti sono in euro al lordo, come scrive ogni cifra del catalogo: ogni ayuda misura la renta a modo suo.

export const MULTIPLOS_IPREM = [1, 1.5, 2, 2.5, 3, 4, 5];
const MAX_INGRESOS = 1000000000;

// Cerca una cifra per id nell'elenco di data/cifras.json.
export function buscarCifra(cifras, id) {
  if (!Array.isArray(cifras)) return null;
  return cifras.find((c) => c && c.id === id) || null;
}

export function valorCifra(cifras, id) {
  const c = buscarCifra(cifras, id);
  return c && Number.isFinite(c.valor) ? c.valor : null;
}

// Legge un importe come lo scrive una persona in Spagna: «14.400», «14400», «14.400,50», «14 400», «14400 €».
// Restituisce un numero non negativo, oppure null se il testo non è un importe.
export function leerImporte(texto) {
  if (typeof texto === "number") {
    return Number.isFinite(texto) && texto >= 0 && texto <= MAX_INGRESOS ? texto : null;
  }
  if (typeof texto !== "string") return null;
  let s = texto.replace(/[\s  ]/g, "").replace(/€/g, "");
  if (s === "") return null;
  if (s.includes(",")) {
    if (!/^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(s) && !/^\d+,\d{1,2}$/.test(s)) return null;
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, "");
  } else if (!/^\d+(\.\d+)?$/.test(s)) {
    return null;
  }
  const n = Number(s);
  return Number.isFinite(n) && n <= MAX_INGRESOS ? n : null;
}

// Numero con separatori spagnoli: 14400 → «14.400», 40.7 con 2 decimali → «40,70».
export function formatoNumero(n, decimales = 0) {
  if (!Number.isFinite(n)) return "";
  const fijo = Math.abs(n).toFixed(decimales);
  const [entera, decimal] = fijo.split(".");
  const conPuntos = entera.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return (n < 0 ? "-" : "") + conPuntos + (decimal ? `,${decimal}` : "");
}

// Euro: «14.400 €» per un importe intero, «40,70 €» con i centesimi.
export function formatoEuros(n) {
  if (!Number.isFinite(n)) return "";
  return `${formatoNumero(n, Number.isInteger(n) ? 0 : 2)} €`;
}

// Rapporto senza unità, con al massimo due decimali e senza zeri inutili: 2 → «2», 1.5 → «1,5», 1.7142 → «1,71».
export function formatoRapporto(n) {
  if (!Number.isFinite(n)) return "";
  const redondo = Math.round(n * 100) / 100;
  let s = formatoNumero(redondo, 2);
  if (s.includes(",")) s = s.replace(/0+$/, "").replace(/,$/, "");
  return s;
}

// «2 veces», «1 vez», «0,84 veces».
export function formatoVeces(n) {
  if (!Number.isFinite(n)) return "";
  const redondo = Math.round(n * 100) / 100;
  return `${formatoRapporto(n)} ${redondo === 1 ? "vez" : "veces"}`;
}

// Valore di una cifra del catalogo: «600 €», «3,25 %», «40,70 €».
export function formatoValor(cifra) {
  if (!cifra || !Number.isFinite(cifra.valor)) return "";
  const decimales = Number.isInteger(cifra.valor) ? 0 : 2;
  const simbolo = /por ciento/i.test(cifra.unidad || "") ? "%" : "€";
  return `${formatoNumero(cifra.valor, decimales)} ${simbolo}`;
}

// Confronto fra i ingresos e un umbral in euro.
export function posicion(ingresos, umbral) {
  if (ingresos < umbral) return "por debajo";
  if (ingresos > umbral) return "por encima";
  return "igual";
}

// I conti della calcolatrice. ingresos: euro annui del hogar (numero). cifras: data/cifras.json.
// Restituisce valido: false se gli ingresos non sono un importe; altrimenti i rapporti (o null se manca la cifra)
// e la tabella delle soglie in 12 e in 14 pagas.
export function analizarIngresos(ingresos, cifras) {
  const n = leerImporte(ingresos);
  if (n === null) return { valido: false };
  const iprem12 = valorCifra(cifras, "iprem_anual_12_2026");
  const iprem14 = valorCifra(cifras, "iprem_anual_14_2026");
  const smi14 = valorCifra(cifras, "smi_anual_2026");
  const dividir = (base) => (base ? n / base : null);
  return {
    valido: true,
    ingresos: n,
    vecesIprem12: dividir(iprem12),
    vecesIprem14: dividir(iprem14),
    vecesSmi: dividir(smi14),
    umbrales: MULTIPLOS_IPREM.map((veces) => {
      const euros12 = iprem12 ? Math.round(veces * iprem12) : null;
      const euros14 = iprem14 ? Math.round(veces * iprem14) : null;
      return {
        veces,
        euros12,
        posicion12: euros12 === null ? null : posicion(n, euros12),
        euros14,
        posicion14: euros14 === null ? null : posicion(n, euros14),
      };
    }),
  };
}

// Campi del ficha che non contengono testo utile alla regola (identificativi, date, codici).
const CAMPOS_SIN_REGLA = new Set(["id", "nombre", "url", "fuente", "verificado_el", "leido_por_agente",
  "confianza", "area", "tipo", "subtipo", "ambito", "concesion", "solicita", "organismo", "campo", "op",
  "periodicidad"]);

// Tutte le stringhe di un oggetto, esclusi i campi sopra.
function testi(o, acc = []) {
  if (typeof o === "string") acc.push(o);
  else if (Array.isArray(o)) o.forEach((x) => testi(x, acc));
  else if (o && typeof o === "object") {
    for (const [k, v] of Object.entries(o)) if (!CAMPOS_SIN_REGLA.has(k)) testi(v, acc);
  }
  return acc;
}

// Le frasi che citano l'IPREM o l'SMI, senza ripetizioni (al massimo tre per scheda).
export function frasesConIndicador(ficha) {
  const frasi = [];
  for (const texto of testi(ficha)) {
    for (const frase of texto.split(/(?<=\.)\s+/)) {
      const pulita = frase.trim();
      if (/\bIPREM\b|\bSMI\b/.test(pulita) && !frasi.includes(pulita)) frasi.push(pulita);
    }
  }
  return frasi.slice(0, 3);
}

// Le schede del catalogo che usano l'IPREM o l'SMI, in ordine di nome, con le frasi che lo dicono.
export function fichasConIndicador(fichas) {
  if (!Array.isArray(fichas)) return [];
  const elenco = [];
  for (const f of fichas) {
    if (!f || typeof f.id !== "string") continue;
    const frasi = frasesConIndicador(f);
    if (!frasi.length) continue;
    const indicadores = ["IPREM", "SMI"].filter((x) => new RegExp(`\\b${x}\\b`).test(frasi.join(" ")));
    elenco.push({ id: f.id, nombre: f.nombre || f.id, indicadores, frases: frasi });
  }
  return elenco.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

// Il riepilogo per il riquadro dell'inizio: l'ultimo IPREM mensile e tutti gli SMI mensili, in ordine d'anno.
export function resumenAnio(cifras) {
  const lista = Array.isArray(cifras) ? cifras.filter((c) => c && typeof c.id === "string") : [];
  const iprem = lista.filter((c) => /^iprem_mes_/.test(c.id)).sort((a, b) => b.anio - a.anio)[0] || null;
  const smi = lista.filter((c) => /^smi_mes_/.test(c.id)).sort((a, b) => a.anio - b.anio);
  return { ipremMes: iprem, smiMes: smi };
}

// «a», «a y b», «a, b y c».
export function unir(partes) {
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
}
