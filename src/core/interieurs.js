// Intérieurs des bâtiments : qui peut entrer, ce qu'on y voit, ce que disent
// les occupants. Pur : le rendu 3D reçoit le résultat et le dessine.

import { patrimoine, voitureDe, modeleVoiture } from "./possessions.js";
import { seuilsDe } from "./niveaux.js";
import { DOMAINES, MONNAIES, PARCELLES } from "./reglages.js";
import { historique, quetesEnCours } from "./quetes.js";
import { projetDe, statutDe, suiviProjet } from "./sci.js";

// Bâtiments dont l'intérieur est déjà construit (les autres arrivent par étapes).
export const INTERIEURS = ["maison", "bourse", "mairie"];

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
const signe = (v) => (v >= 0 ? "+" : "−");
const pctSigne = (v) => `${signe(v)}${Math.abs(v).toFixed(1).replace(".", ",")} %`;
const eurSigne = (v) => `${signe(v)}${eur(Math.abs(v))}`;
const moisFr = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const libelleMois = (iso) => (iso ? moisFr.format(new Date(`${String(iso).slice(0, 10)}T00:00:00Z`)) : "");
const piocher = (liste, graine) => liste[Math.abs(Math.floor(graine)) % liste.length];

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

// Ce que disent les occupants de la Maison quand on les touche (le courtier
// et le maire ont leurs propres phrases).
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

// ------------------------------------------------------------------ Bourse --
// Un écran par ligne (les plus grosses d'abord), autant que la salle en tient.
export const ECRANS_PAR_NIVEAU = [0, 6, 9, 12];

export function contenuBourse(instantane, { niveau = 1 } = {}) {
  const b = instantane.bourse ?? { positions: [], valeur: 0, plusValue: 0 };
  const positions = [...(b.positions ?? [])].sort((x, y) => (y.manquant ? y.investi : y.valo) - (x.manquant ? x.investi : x.valo));
  const valeurDe = (p) => (p.manquant ? Number(p.investi) || 0 : Number(p.valo) || 0);
  const total = positions.reduce((t, p) => t + valeurDe(p), 0);
  const max = Math.max(1, ...positions.map(valeurDe));
  const place = ECRANS_PAR_NIVEAU[Math.max(0, Math.min(3, niveau))];
  const ecrans = positions.slice(0, place).map((p) => {
    const valeur = valeurDe(p);
    const lignes = p.manquant
      ? ["Cours indisponible", `Compté au prix d'achat : ${eur(valeur)}`]
      : [
          `Valeur : ${eur(valeur)}`,
          `Plus-value : ${eurSigne(p.pv)} (${pctSigne(p.pvPct)})`,
          `Séance : ${p.jour >= 0 ? "▲" : "▼"} ${pctSigne(p.jour)}`,
          `${pourcent(total ? valeur / total : 0)} du portefeuille`,
        ];
    return {
      ticker: p.ticker,
      manquant: !!p.manquant,
      hausse: (p.pv ?? 0) >= 0,
      perf: p.manquant ? null : Math.round(p.pvPct * 10) / 10,
      taille: Math.sqrt(valeur / max),
      fiche: { titre: `📈 ${p.ticker}${p.nom && p.nom !== p.ticker ? ` · ${p.nom}` : ""}`, lignes },
    };
  });
  const reste = positions.length - ecrans.length;
  return {
    niveau,
    ecrans,
    reste,
    bandeau: positions.filter((p) => !p.manquant).map((p) => ({ ticker: p.ticker, jour: Math.round(p.jour * 10) / 10 })),
    tableau: {
      valeur: Math.round(Number(b.valeur) || 0),
      plusValue: Math.round(Number(b.plusValue) || 0),
      fiche: {
        titre: "💼 Portefeuille",
        lignes: [
          `Valeur : ${eur(b.valeur || 0)}`,
          `Plus-value : ${eurSigne(b.plusValue || 0)}`,
          `${positions.length} ligne${positions.length > 1 ? "s" : ""}${reste > 0 ? ` (${reste} sans écran)` : ""}`,
        ],
      },
    },
  };
}

// --------------------------------------------------------------- Mairie --
export const NOTES_PAR_NIVEAU = [0, 4, 6, 8];
export const MEDAILLES_PAR_NIVEAU = [0, 6, 9, 12];

const uniteQ = (q, v) => (DOMAINES[q.domaine]?.unite === "€" ? eur(v) : `${nombreFr.format(v)} ${DOMAINES[q.domaine]?.unite ?? ""}`.trim());
const primeQ = (q) => (q.prime ? `+${nombreFr.format(q.prime)} ${MONNAIES[q.monnaie]?.icone ?? ""}`.trim() : "");
export function titreQuete(q) {
  if (q.type === "auto") return `${DOMAINES[q.domaine].cibles[q.cible]} : ${uniteQ(q, q.objectif)}`;
  if (q.type === "sci") return `Chantier « ${q.nom} »`;
  return q.nom;
}

export function contenuMairie(instantane, etat, { niveau = 1, date = null } = {}) {
  const n = Math.max(0, Math.min(3, niveau));
  const enCours = quetesEnCours(instantane, etat, date);
  const notes = enCours.slice(0, NOTES_PAR_NIVEAU[n]).map((q) => ({
    titre: titreQuete(q),
    ratio: q.ratio,
    libre: q.type === "libre",
    fiche: {
      titre: `📜 ${titreQuete(q)}`,
      lignes: [
        `${uniteQ(q, q.valeur)} / ${uniteQ(q, q.objectif)} (${pourcent(q.ratio)})`,
        `Encore ${uniteQ(q, q.manque)}`,
        ...(q.rythme ? [`📅 D'ici ${libelleMois(`${q.rythme.echeance}-01`)}`] : []),
        ...(q.prime ? [`Prime : ${primeQ(q)}`] : []),
      ],
    },
  }));
  const reussites = historique(etat);
  const medailles = reussites.slice(0, MEDAILLES_PAR_NIVEAU[n]).map((q) => ({
    type: q.type,
    fiche: {
      titre: `🏅 ${titreQuete(q)}`,
      lignes: [`Réussie en ${libelleMois(q.reussie)}`, ...(q.prime ? [`Prime : ${primeQ(q)}`] : [])],
    },
  }));
  const parcelles = PARCELLES.map((id, i) => {
    const projet = projetDe(etat, id);
    const statut = statutDe(projet);
    const suivi = projet ? suiviProjet(instantane, projet) : null;
    const lignes = !projet
      ? ["Parcelle libre", "Un projet se déclare sur la parcelle"]
      : [
          { chantier: `En chantier : ${pourcent(suivi.ratio)} de l'apport`, construite: "Apport réuni", acquise: "Bien acquis 🔑" }[statut],
          `Prix : ${eur(projet.prix)} · apport ${eur(projet.apport)}`,
          ...(projet.loyer ? [`Loyer : ${eur(projet.loyer)}/mois`] : []),
        ];
    return { id, statut, avancement: suivi?.ratio ?? 0, ratio: Math.floor((suivi?.ratio ?? 0) * 10) / 10, nom: projet?.nom ?? null, loyer: projet?.loyer ?? 0, fiche: { titre: `🏗️ Parcelle ${i + 1}${projet ? ` · ${projet.nom}` : ""}`, lignes } };
  });
  return {
    niveau: n,
    notes,
    autresQuetes: enCours.length - notes.length,
    medailles,
    autresMedailles: reussites.length - medailles.length,
    totalMedailles: reussites.length,
    parcelles,
    plan: {
      fiche: {
        titre: "🗺️ Plan des parcelles SCI",
        lignes: parcelles.map((p, i) => `Parcelle ${i + 1} : ${{ libre: "libre", chantier: `chantier ${pourcent(p.avancement)}`, construite: "construite", acquise: "acquise" }[p.statut]}`),
      },
    },
    tableauMedailles: {
      fiche: {
        titre: "🏅 Mur des médailles",
        lignes: [`${reussites.length} réussite${reussites.length > 1 ? "s" : ""}`, ...(reussites.length > medailles.length ? [`${reussites.length - medailles.length} de plus aux archives`] : [])],
      },
    },
  };
}

// Le courtier commente le portefeuille.
export function phraseCourtier(instantane, { heure = 12, graine = 0 } = {}) {
  const b = instantane.bourse ?? { positions: [] };
  const cotees = (b.positions ?? []).filter((p) => !p.manquant);
  if (!b.positions?.length) return "Pas encore de ligne… ouvre Bourse et on commence !";
  const liste = [`Ton portefeuille vaut ${eur(b.valeur)}, plus-value ${eurSigne(b.plusValue)}.`];
  if (cotees.length) {
    const grosse = [...cotees].sort((x, y) => y.valo - x.valo)[0];
    liste.push(`La plus grosse ligne, c'est ${grosse.ticker} : ${pourcent(b.valeur ? grosse.valo / b.valeur : 0)} du portefeuille.`);
    const meilleure = [...cotees].sort((x, y) => y.pvPct - x.pvPct)[0];
    liste.push(`Depuis l'achat, ${meilleure.ticker} fait ${pctSigne(meilleure.pvPct)}. ${meilleure.pvPct >= 0 ? "Joli !" : "Patience…"}`);
    const seance = [...cotees].sort((x, y) => Math.abs(y.jour) - Math.abs(x.jour))[0];
    if (Math.abs(seance.jour) >= 0.05) liste.push(`Séance agitée pour ${seance.ticker} : ${seance.jour >= 0 ? "▲" : "▼"} ${pctSigne(seance.jour)}.`);
  }
  const sansCours = b.positions.length - cotees.length;
  if (sansCours) liste.push(`${sansCours} ligne${sansCours > 1 ? "s" : ""} sans cours : je les compte au prix d'achat.`);
  if (heure >= 18 || heure < 9) liste.push("La séance est finie, je surveille les écrans par habitude.");
  return piocher(liste, graine);
}
