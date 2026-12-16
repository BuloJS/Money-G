// Intérieurs des bâtiments : qui peut entrer, ce qu'on y voit, ce que disent
// les occupants. Pur : le rendu 3D reçoit le résultat et le dessine.

import { patrimoine, voitureDe, modeleVoiture } from "./possessions.js";
import { seuilsDe } from "./niveaux.js";

// Bâtiments dont l'intérieur est déjà construit (les autres arrivent par étapes).
export const INTERIEURS = ["maison"];

// Peut-on entrer ? La cabane de la Maison a déjà son intérieur ; les autres
// bâtiments sont en plein air au niveau 0.
export function accesInterieur(id, niveau) {
  if (!INTERIEURS.includes(id)) return { ouvert: false, raison: "bientot" };
  if (id !== "maison" && niveau < 1) return { ouvert: false, raison: "niveau" };
  return { ouvert: true, raison: null };
}

const nombreFr = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const eur = (v) => `${nombreFr.format(Math.round(v))} €`;
const pourcent = (v) => `${Math.round(v * 100)} %`;

// Une tirelire par enveloppe, dans l'ordre de l'étagère.
export const TIRELIRES = [
  { id: "livret", nom: "Livret", couleur: "#4c9be8" },
  { id: "pea", nom: "PEA", couleur: "#e0a526" },
  { id: "pel", nom: "PEL", couleur: "#6cc3a6" },
  { id: "cto", nom: "CTO", couleur: "#d98b2b" },
];

// Ce que contient la Maison : tirelires, cadre « Patrimoine », voiture.
// `taille` va de 0 (vide) à 1 (la plus remplie) ; le rendu en tire l'échelle.
export function contenuMaison(instantane, etat, { niveau = 0 } = {}) {
  const env = instantane.finance?.parEnveloppe ?? {};
  const total = TIRELIRES.reduce((t, e) => t + Math.max(0, Number(env[e.id]) || 0), 0);
  const max = Math.max(1, ...TIRELIRES.map((e) => Number(env[e.id]) || 0));
  const tirelires = TIRELIRES.map((e) => {
    const solde = Math.max(0, Math.round(Number(env[e.id]) || 0));
    return {
      ...e,
      solde,
      taille: Math.sqrt(solde / max),
      fiche: {
        titre: `🐷 ${e.nom}`,
        lignes: solde > 0
          ? [`Solde : ${eur(solde)}`, `${pourcent(total ? solde / total : 0)} de ton épargne`]
          : ["Vide pour l'instant", "Un versement le remplira"],
      },
    };
  });

  const bilan = patrimoine(instantane, etat);
  const cadre = {
    total: bilan.total,
    lignes: bilan.lignes.filter((l) => l.valeur > 0).map((l) => ({ id: l.id, valeur: l.valeur })),
    fiche: {
      titre: "🖼️ Patrimoine",
      lignes: [
        `Total : ${eur(bilan.total)}`,
        ...bilan.lignes.filter((l) => l.valeur > 0).map((l) => `${l.nom} : ${eur(l.valeur)}`),
      ],
    },
  };

  const v = voitureDe(etat);
  const modele = v ? modeleVoiture(v.valeur) : null;
  const voiture = niveau >= 1 && v
    ? { modele: modele.id, fiche: { titre: `🚗 ${modele.nom}`, lignes: [`Valeur estimée : ${eur(v.valeur)}`, "Compte dans ton patrimoine"] } }
    : null;

  return {
    niveau,
    etage: niveau >= 2,
    garage: niveau >= 1,
    tirelires,
    epargne: total,
    cadre,
    voiture,
  };
}

// Ce que disent les occupants de la Maison quand on les touche.
// ctx : { instantane, etat, heure, graine }
export function phraseOccupant(id, ctx) {
  const { instantane, etat, heure = 12, graine = 0 } = ctx;
  const nuit = heure >= 21 || heure < 7;
  if (id === "occupant:chat") {
    const liste = nuit
      ? ["Zzz… Le chat dort en boule.", "Ronron… pas ce soir.", "Le chat ouvre un œil, puis le referme."]
      : ["Miaou !", "Ronron…", "Le chat s'étire et se rendort.", "Le chat fixe la tirelire. Il la garde."];
    return liste[Math.abs(graine) % liste.length];
  }
  const c = contenuMaison(instantane, etat);
  const pleines = c.tirelires.filter((t) => t.solde > 0).sort((a, b) => b.solde - a.solde);
  const liste = [];
  if (c.epargne > 0) liste.push(`J'ai ${eur(c.epargne)} de côté, réparti dans mes tirelires.`);
  else liste.push("Mes tirelires sont vides… le premier versement, c'est pour bientôt !");
  if (pleines.length) liste.push(`Ma plus grosse tirelire, c'est le ${pleines[0].nom} : ${eur(pleines[0].solde)}.`);
  if (c.cadre.lignes.some((l) => ["voiture", "cartes", "sci"].includes(l.id))) liste.push(`Avec tout le reste, mon patrimoine fait ${eur(c.cadre.total)}.`);
  if (c.voiture) liste.push("La voiture est au garage, elle brille !");
  if (nuit) liste.push("Il se fait tard… encore un coup d'œil aux comptes et au lit.");
  const total = Number(instantane.finance?.total) || 0;
  const suivant = seuilsDe("maison", etat).find((s) => s > total);
  if (suivant) liste.push(`Encore ${eur(suivant - total)} et la maison s'agrandit.`);
  return liste[Math.abs(graine) % liste.length];
}
