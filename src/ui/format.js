const nombreFr = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const eurosFr = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const moisFr = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

export const nombre = (n) => nombreFr.format(n);
export const euros = (n) => eurosFr.format(n);
const centimesFr = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Montant avec centimes s'il en a (valeur d'une carte : 12,50 €).
export const eurosPrecis = (n) => (Number.isInteger(n) ? euros(n) : centimesFr.format(n));
export const mois = (dateIso) => moisFr.format(new Date(`${dateIso}T00:00:00Z`));
const jourFr = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const jour = (dateIso) => (dateIso ? jourFr.format(new Date(`${String(dateIso).slice(0, 10)}T00:00:00Z`)) : "");

const SINGULIERS = { séries: "série", lieux: "lieu", quêtes: "quête" };

// Valeur d'une mesure dans son unité (€, séries, lieux…), accordée en
// français : 0 et 1 restent au singulier.
export function mesure(valeur, unite) {
  if (unite === "€") return euros(valeur);
  const mot = Math.abs(valeur) < 2 ? (SINGULIERS[unite] ?? unite) : unite;
  return `${nombre(valeur)} ${mot}`;
}

// Échappe le texte inséré dans du HTML.
export function texte(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
