// Les chantiers SCI. Simu-SCI ne stocke pas de biens : un projet se déclare
// sur une parcelle du village et suit l'épargne réelle d'une enveloppe.
//
//   chantier   → l'apport n'est pas encore réuni
//   construite → l'apport est réuni (une fois pour toutes, prime versée)
//   acquise    → je l'ai vraiment achetée (je la marque à la main)

import { PARCELLES } from "./reglages.js";
import { cibleValide, mesure, primeLibre } from "./quetes.js";

export function projetDe(etat, parcelle) {
  return (etat?.sci ?? []).find((p) => p.parcelle === parcelle) ?? null;
}

export function statutDe(projet) {
  if (!projet) return "libre";
  if (projet.acquise) return "acquise";
  if (projet.construite) return "construite";
  return "chantier";
}

export function suiviProjet(instantane, projet) {
  const valeur = mesure(instantane, "epargne", projet.enveloppe);
  return {
    statut: statutDe(projet),
    valeur,
    ratio: projet.construite ? 1 : Math.min(1, Math.max(0, valeur / projet.apport)),
    manque: projet.construite ? 0 : Math.max(0, projet.apport - valeur),
    rendement: projet.prix > 0 ? (projet.loyer * 12) / projet.prix : 0,
  };
}

const nombre = (v) => Math.round(Number(v));

// Déclare un projet sur une parcelle, ou modifie celui qui s'y trouve.
export function declarerProjet(etat, instantane, parcelle, champs, date) {
  if (!PARCELLES.includes(parcelle)) throw new Error("Parcelle inconnue.");
  const ancien = projetDe(etat, parcelle);
  if (ancien?.acquise) throw new Error("Un bien acquis ne se modifie plus.");
  const nom = String(champs.nom ?? "").trim().slice(0, 40);
  const prix = nombre(champs.prix);
  const apport = nombre(champs.apport);
  const loyer = nombre(champs.loyer || 0);
  const enveloppe = champs.enveloppe || "livret";
  if (!nom) throw new Error("Donne un nom au projet.");
  if (!(prix > 0)) throw new Error("Indique le prix du bien.");
  if (!(apport > 0)) throw new Error("Indique l'apport nécessaire.");
  if (apport > prix) throw new Error("L'apport ne peut pas dépasser le prix.");
  if (!(loyer >= 0)) throw new Error("Le loyer doit être un nombre positif.");
  if (!cibleValide("epargne", enveloppe)) throw new Error("Enveloppe inconnue.");

  const valeur = mesure(instantane, "epargne", enveloppe);
  // Le point de départ reste celui de la création, sauf changement d'enveloppe.
  const depart = ancien && ancien.enveloppe === enveloppe ? ancien.depart : valeur;
  const projet = {
    parcelle, nom, prix, apport, loyer, enveloppe, depart,
    prime: primeLibre("pieces", apport - depart),
    creee: ancien?.creee ?? date,
    // Une fois l'apport réuni, le chantier reste construit, sauf si l'objectif est relevé au-dessus.
    construite: ancien?.construite && valeur >= apport ? ancien.construite : null,
    acquise: null,
  };
  const sci = [...(etat.sci ?? []).filter((p) => p.parcelle !== parcelle), projet];
  return { ...etat, sci };
}

export function supprimerProjet(etat, parcelle) {
  const p = projetDe(etat, parcelle);
  if (!p) throw new Error("Aucun projet sur cette parcelle.");
  if (p.acquise) throw new Error("Un bien acquis ne se supprime pas.");
  return { ...etat, sci: etat.sci.filter((x) => x.parcelle !== parcelle) };
}

export function marquerAcquise(etat, parcelle, date) {
  const p = projetDe(etat, parcelle);
  if (!p?.construite) throw new Error("Le projet doit d'abord être construit (apport réuni).");
  return { ...etat, sci: etat.sci.map((x) => (x.parcelle === parcelle ? { ...x, acquise: date } : x)) };
}
