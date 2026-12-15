// Possessions déclarées dans le village (pour l'instant : la voiture du garage).
// Elles vivent dans l'état du village, puisque aucune autre appli ne les connaît.

import { VOITURES, VOITURE_VALEUR_MAX } from "./reglages.js";
import { valeurCollection } from "./cartes.js";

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

// Bilan du patrimoine, sans compter deux fois le même argent.
//
// Finance suit l'argent VERSÉ sur le PEA et le CTO ; Bourse suit ce que ces
// placements VALENT aujourd'hui. Additionner les deux compterait le même argent
// deux fois : on garde la valeur de marché de Bourse (une ligne sans cours y
// compte pour son prix d'achat) et, si Bourse est vide, les versements de
// Finance. Les biens SCI acquis comptent pour leur prix, sans déduire le crédit
// (le village ne le connaît pas). Les cartes Pokémon comptent pour leur valeur
// moyenne saisie.
export function patrimoine(instantane, etat) {
  const env = instantane.finance?.parEnveloppe ?? {};
  const positions = instantane.bourse?.positions ?? [];
  const sansCours = positions.filter((p) => p.manquant).reduce((t, p) => t + (Number(p.investi) || 0), 0);
  const parBourse = positions.length > 0;
  const placements = parBourse
    ? { valeur: (Number(instantane.bourse.valeur) || 0) + sansCours, source: "bourse", plusValue: Number(instantane.bourse.plusValue) || 0, sansCours }
    : { valeur: (Number(env.pea) || 0) + (Number(env.cto) || 0), source: "finance", plusValue: 0, sansCours: 0 };
  const voiture = voitureDe(etat)?.valeur ?? 0;
  const biens = (etat?.sci ?? []).filter((p) => p.acquise);
  const lignes = [
    { id: "livret", nom: "Livret", valeur: Number(env.livret) || 0 },
    { id: "pel", nom: "PEL", valeur: Number(env.pel) || 0 },
    { id: "placements", nom: "PEA + CTO", valeur: placements.valeur },
    { id: "voiture", nom: "Voiture", valeur: voiture },
    { id: "cartes", nom: "Cartes Pokémon", valeur: valeurCollection(etat) },
    { id: "sci", nom: biens.length > 1 ? "Biens SCI" : "Bien SCI", valeur: biens.reduce((t, p) => t + (Number(p.prix) || 0), 0) },
  ].map((l) => ({ ...l, valeur: Math.round(l.valeur) }));
  const total = lignes.reduce((t, l) => t + l.valeur, 0);
  return { lignes, total, placements, biens: biens.length, voiture };
}

// Lecture tolérante depuis le stockage : une entrée abîmée est ignorée.
export function validerPossessions(brut) {
  const v = brut?.voiture;
  const voiture = v && Number.isFinite(v.valeur) && v.valeur >= 0
    ? { valeur: Math.min(Math.round(v.valeur), VOITURE_VALEUR_MAX), depuis: typeof v.depuis === "string" ? v.depuis : null }
    : null;
  return { voiture };
}
