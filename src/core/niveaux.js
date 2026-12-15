// Niveau d'un bâtiment : il suit uniquement les données réelles.

import { BATIMENTS } from "./reglages.js";
import { nombreReussies } from "./quetes.js";

// Ce que mesure chaque bâtiment dans l'instantané.
const MESURES = {
  maison: (s) => s.finance.total,
  bourse: (s) => s.bourse.valeur,
  cinema: (s) => s.series.vues,
  bar: (s) => s.lieux.total,
  // Paliers, quêtes libres et chantiers SCI réussis.
  mairie: (_s, etat) => nombreReussies(etat),
};

export function niveau(valeur, seuils) {
  let n = 0;
  for (const seuil of seuils) {
    if (valeur >= seuil) n++;
    else break;
  }
  return n;
}

// Où en est un bâtiment par rapport à son niveau suivant.
export function progression(valeur, seuils) {
  const n = niveau(valeur, seuils);
  const max = seuils.length;
  if (n >= max) {
    return { niveau: n, max, valeur, prochainSeuil: null, ratio: 1, manque: 0 };
  }
  const precedent = n === 0 ? 0 : seuils[n - 1];
  const prochain = seuils[n];
  const ratio = Math.min(1, Math.max(0, (valeur - precedent) / (prochain - precedent)));
  return { niveau: n, max, valeur, prochainSeuil: prochain, ratio, manque: prochain - valeur };
}

// Seuils effectifs : ceux des réglages, sauf surcharge enregistrée dans l'état.
export function seuilsDe(id, etat) {
  const surcharge = etat?.seuils?.[id];
  if (Array.isArray(surcharge) && surcharge.length && surcharge.every(Number.isFinite)) {
    return surcharge;
  }
  return BATIMENTS[id].seuils;
}

// Réglages de la mairie : autant de seuils que dans reglages.js (un par niveau
// dessiné), entiers, positifs et strictement croissants.
export function reglerSeuils(etat, id, valeurs) {
  const attendu = BATIMENTS[id]?.seuils.length;
  if (!attendu) throw new Error("Bâtiment inconnu.");
  const v = valeurs.map((x) => Math.round(Number(x)));
  if (v.length !== attendu || !v.every((x) => Number.isFinite(x) && x > 0)) {
    throw new Error(`${BATIMENTS[id].nom} : indique ${attendu} seuils positifs.`);
  }
  if (!v.every((x, i) => i === 0 || x > v[i - 1])) {
    throw new Error(`${BATIMENTS[id].nom} : les seuils doivent aller en croissant.`);
  }
  const seuils = { ...(etat.seuils ?? {}) };
  if (v.every((x, i) => x === BATIMENTS[id].seuils[i])) delete seuils[id];
  else seuils[id] = v;
  return { ...etat, seuils };
}

export function retablirSeuils(etat) {
  return { ...etat, seuils: {} };
}

export function niveauxDuVillage(instantane, etat) {
  const resultat = {};
  for (const id of Object.keys(BATIMENTS)) {
    const valeur = Number(MESURES[id](instantane, etat)) || 0;
    resultat[id] = progression(valeur, seuilsDe(id, etat));
  }
  return resultat;
}
