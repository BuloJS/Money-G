const nombreFr = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const eurosFr = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const moisFr = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

export const nombre = (n) => nombreFr.format(n);
export const euros = (n) => eurosFr.format(n);
export const mois = (dateIso) => moisFr.format(new Date(`${dateIso}T00:00:00Z`));

// Valeur d'une mesure dans son unité (€, séries, lieux…).
export function mesure(valeur, unite) {
  return unite === "€" ? euros(valeur) : `${nombre(valeur)} ${unite}`;
}

// Échappe le texte inséré dans du HTML.
export function texte(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
