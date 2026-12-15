// L'état du village : tout ce qui appartient au jeu (et non à mes données).
// Version réelle : user_data, app = 'village' (jalon M2). Démo : localStorage.

import { instantaneDeDepart } from "./economie.js";
import { DOTATION_PAR_DEFAUT } from "./reglages.js";
import { validerPossessions } from "./possessions.js";

export const VERSION = 1;

export function nouvelEtat(instantane, { dotation = DOTATION_PAR_DEFAUT, date }) {
  return {
    version: VERSION,
    depart: instantaneDeDepart(instantane, date),
    dotation: {
      pieces: entierPositif(dotation.pieces),
      tickets: entierPositif(dotation.tickets),
    },
    journal: [],
    sci: [],
    quetes: [],
    seuils: {},
    possessions: { voiture: null },
    derniereVisite: null,
  };
}

// Relit un état venu du stockage. Renvoie null s'il est inutilisable, plutôt
// que de laisser un objet bancal casser le jeu plus loin.
export function validerEtat(brut) {
  if (!brut || typeof brut !== "object" || brut.version !== VERSION) return null;
  const d = brut.depart;
  if (!d || ![d.entreesCumulees, d.seriesNotees, d.lieux].every(Number.isFinite)) return null;
  if (!brut.dotation || ![brut.dotation.pieces, brut.dotation.tickets].every(Number.isFinite)) return null;
  const journal = Array.isArray(brut.journal)
    ? brut.journal.filter((a) => a && typeof a.quoi === "string" && Number.isFinite(a.prix) && typeof a.monnaie === "string")
    : [];
  return {
    version: VERSION,
    depart: d,
    dotation: brut.dotation,
    journal,
    sci: Array.isArray(brut.sci) ? brut.sci : [],
    quetes: Array.isArray(brut.quetes) ? brut.quetes : [],
    seuils: brut.seuils && typeof brut.seuils === "object" ? brut.seuils : {},
    possessions: validerPossessions(brut.possessions), // absent des états d'avant le garage
    derniereVisite: brut.derniereVisite ?? null,
  };
}

function entierPositif(v) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
}
