// Possessions déclarées dans le village (pour l'instant : la voiture du garage).
// Elles vivent dans l'état du village, puisque aucune autre appli ne les connaît.

import { VOITURES, VOITURE_VALEUR_MAX } from "./reglages.js";

// La voiture déclarée, ou null.
export function voitureDe(etat) {
  return etat?.possessions?.voiture ?? null;
}

// Renvoie un nouvel état où la voiture est déclarée (possede = true) ou retirée.
export function declarerVoiture(etat, { possede, valeur, date }) {
  let voiture = null;
  if (possede) {
    const v = Math.round(Number(valeur));
    if (!Number.isFinite(v) || v < 0) throw new Error("Indique une valeur en euros (0 ou plus).");
    if (v > VOITURE_VALEUR_MAX) throw new Error("Cette valeur paraît bien grande pour une voiture.");
    voiture = { valeur: v, depuis: date };
  }
  return { ...etat, possessions: { ...(etat.possessions ?? {}), voiture } };
}

// Modèle garé devant la maison selon la valeur estimée.
export function modeleVoiture(valeur) {
  return VOITURES.find((m) => valeur < m.jusqua) ?? VOITURES[VOITURES.length - 1];
}

// Patrimoine affiché dans la Maison : épargne Finance + possessions.
export function patrimoine(instantane, etat) {
  const epargne = instantane.finance.total;
  const voiture = voitureDe(etat)?.valeur ?? 0;
  return { epargne, voiture, total: epargne + voiture };
}

// Lecture tolérante depuis le stockage : une entrée abîmée est ignorée.
export function validerPossessions(brut) {
  const v = brut?.voiture;
  const voiture = v && Number.isFinite(v.valeur) && v.valeur >= 0
    ? { valeur: Math.min(Math.round(v.valeur), VOITURE_VALEUR_MAX), depuis: typeof v.depuis === "string" ? v.depuis : null }
    : null;
  return { voiture };
}
