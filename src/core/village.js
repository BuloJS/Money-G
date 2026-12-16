// L'état du village : tout ce qui appartient au jeu (et non à mes données).
// Version réelle : user_data, app = 'village' (jalon M2). Démo : localStorage.

import { instantaneDeDepart } from "./economie.js";
import { DOTATION_PAR_DEFAUT, PARCELLES } from "./reglages.js";
import { validerPossessions } from "./possessions.js";
import { validerCartes } from "./cartes.js";
import { validerJeux } from "./jetski.js";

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
    cartes: [],
    jeux: validerJeux(null),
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
    sci: Array.isArray(brut.sci) ? brut.sci.filter(projetLisible) : [],
    quetes: Array.isArray(brut.quetes) ? brut.quetes.filter(queteLisible) : [],
    seuils: brut.seuils && typeof brut.seuils === "object" ? brut.seuils : {},
    possessions: validerPossessions(brut.possessions), // absent des états d'avant le garage
    cartes: validerCartes(brut.cartes), // absent des états d'avant l'espace cartes
    jeux: validerJeux(brut.jeux), // records du jet ski, absents avant lui
    derniereVisite: brut.derniereVisite && typeof brut.derniereVisite.date === "string" ? brut.derniereVisite : null,
  };
}

function queteLisible(q) {
  return q && typeof q.id === "string" && (q.type === "auto" || q.type === "libre") &&
    typeof q.domaine === "string" && typeof q.cible === "string" && Number.isFinite(q.objectif) &&
    Number.isFinite(q.prime) && typeof q.monnaie === "string";
}

function projetLisible(p) {
  return p && PARCELLES.includes(p.parcelle) && typeof p.nom === "string" &&
    [p.prix, p.apport, p.loyer, p.depart, p.prime].every(Number.isFinite) && typeof p.enveloppe === "string";
}

function entierPositif(v) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
}
