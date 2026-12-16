// Intérieurs des bâtiments : qui peut entrer, ce qu'on y voit, ce que disent
// les occupants. Pur : le rendu 3D reçoit le résultat et le dessine.

import { patrimoine, voitureDe, modeleVoiture } from "./possessions.js";
import { seuilsDe } from "./niveaux.js";
import { DOMAINES, MONNAIES, PARCELLES } from "./reglages.js";
import { historique, quetesEnCours } from "./quetes.js";
import { projetDe, statutDe, suiviProjet } from "./sci.js";

// Bâtiments dont l'intérieur est déjà construit (les autres arrivent par étapes).
export const INTERIEURS = ["maison", "bourse", "mairie", "cinema", "bar"];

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

// --------------------------------------------------------------- Cinéma --
// Rangs de fauteuils : ils s'ajoutent avec le niveau.
export const RANGS_CINEMA = [null, { rangs: 2, places: 4 }, { rangs: 3, places: 5 }, { rangs: 4, places: 6 }];
const noteTexte = (n) => String(n).replace(".", ",");

function topSeries(instantane) {
  return (instantane.series?.liste ?? [])
    .filter((s) => s.note !== null)
    .sort((a, b) => b.note - a.note || Number(b.favori) - Number(a.favori) || a.titre.localeCompare(b.titre, "fr"));
}

export function contenuCinema(instantane, { niveau = 1 } = {}) {
  const s = instantane.series ?? { vues: 0, liste: [] };
  const top = topSeries(instantane).slice(0, 3);
  const ficheSerie = (x, rang) => ({
    titre: `🎬 ${rang ? `${rang}. ` : ""}${x.titre}`,
    lignes: [
      `Note : ${"★".repeat(Math.floor(x.note))}${x.note % 1 ? "½" : ""} (${noteTexte(x.note)})`,
      ...(x.annee ? [`Année : ${x.annee}`] : []),
      ...(x.favori ? ["❤️ Dans tes favoris"] : []),
    ],
  });
  const enCours = (s.liste ?? []).filter((x) => x.statut === "en-cours");
  const aVoir = (s.liste ?? []).filter((x) => x.statut === "a-voir").sort((a, b) => a.priorite - b.priorite);
  return {
    niveau,
    ...RANGS_CINEMA[Math.max(1, Math.min(3, niveau))],
    ecran: top[0] ? { titre: top[0].titre, note: top[0].note, fiche: { ...ficheSerie(top[0], 0), titre: `🎞️ À l'écran : ${top[0].titre}` } } : null,
    affiches: top.map((x, i) => ({ titre: x.titre, note: x.note, rang: i + 1, fiche: ficheSerie(x, i + 1) })),
    salle: {
      fiche: {
        titre: "🍿 La salle",
        lignes: [
          `${nombreFr.format(s.vues || 0)} série${(s.vues || 0) > 1 ? "s" : ""} vue${(s.vues || 0) > 1 ? "s" : ""}`,
          ...(enCours.length ? [`En cours : ${enCours.slice(0, 2).map((x) => x.titre).join(", ")}`] : []),
          ...(aVoir.length ? [`À voir : ${aVoir.length}`] : []),
        ],
      },
    },
  };
}

export function phraseProjectionniste(instantane, { heure = 12, graine = 0 } = {}) {
  const s = instantane.series ?? { vues: 0, liste: [] };
  const top = topSeries(instantane);
  const liste = [];
  if (top[0]) liste.push(`Ce soir à l'écran : « ${top[0].titre} », ${noteTexte(top[0].note)} étoiles. Ta meilleure note !`);
  else liste.push("Note une série dans Series et je la passe à l'écran !");
  liste.push(`${nombreFr.format(s.vues || 0)} séries vues… j'ai usé des kilomètres de pellicule.`);
  const enCours = (s.liste ?? []).filter((x) => x.statut === "en-cours");
  if (enCours.length) liste.push(`Tu as « ${enCours[0].titre} » en cours. On reprend où on s'était arrêté ?`);
  const aVoir = (s.liste ?? []).filter((x) => x.statut === "a-voir").sort((a, b) => a.priorite - b.priorite);
  if (aVoir.length) liste.push(`Prochaine bobine conseillée : « ${aVoir[0].titre} ».`);
  const favoris = (s.liste ?? []).filter((x) => x.favori).length;
  if (favoris) liste.push(`${favoris} série${favoris > 1 ? "s" : ""} en favori. Je les garde au chaud.`);
  if (heure >= 20 || heure < 6) liste.push("La dernière séance va commencer, installe-toi !");
  return piocher(liste, graine);
}

// ------------------------------------------------------------------ Bar --
export const PUNAISES_PAR_NIVEAU = [0, 8, 12, 16];
export const TABLES_PAR_NIVEAU = [0, 2, 3, 4];
const CATEGORIES_LIEUX = [
  ["restaurant", "Restaurants", "🍽️"],
  ["bar", "Bars", "🍺"],
  ["boite", "Boîtes", "🪩"],
  ["ski", "Stations de ski", "⛷️"],
  ["stade", "Stades", "⚽"],
];

// Les villes de mes lieux, la plus fréquentée d'abord, avec leur position.
export function villesDe(liste) {
  const parVille = new Map();
  for (const l of liste ?? []) {
    const nom = l.ville?.trim() || "Sans ville";
    const v = parVille.get(nom) ?? { nom, lat: 0, lon: 0, n: 0, cats: {} };
    v.lat += l.lat;
    v.lon += l.lon;
    v.n += 1;
    v.cats[l.cat] = (v.cats[l.cat] || 0) + 1;
    parVille.set(nom, v);
  }
  return [...parVille.values()]
    .map((v) => ({ ...v, lat: v.lat / v.n, lon: v.lon / v.n }))
    .sort((a, b) => b.n - a.n || a.nom.localeCompare(b.nom, "fr"));
}

export function contenuBar(instantane, { niveau = 1 } = {}) {
  const n = Math.max(1, Math.min(3, niveau));
  const lieux = instantane.lieux ?? { total: 0, parCategorie: {}, liste: [] };
  const villes = villesDe(lieux.liste).slice(0, PUNAISES_PAR_NIVEAU[n]);
  // Position de chaque punaise sur la carte : 0 à 1 dans le cadre de toutes les villes.
  const lats = villes.map((v) => v.lat);
  const lons = villes.map((v) => v.lon);
  const [latMin, latMax, lonMin, lonMax] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  const etendue = Math.max(latMax - latMin, (lonMax - lonMin) * 0.7, 0.5);
  const punaises = villes.map((v) => ({
    ville: v.nom,
    n: v.n,
    x: 0.5 + ((v.lon - (lonMin + lonMax) / 2) * 0.7) / etendue * 0.8,
    y: 0.5 - ((v.lat - (latMin + latMax) / 2) / etendue) * 0.8,
    fiche: {
      titre: `📍 ${v.nom}`,
      lignes: [
        `${v.n} lieu${v.n > 1 ? "x" : ""}`,
        ...CATEGORIES_LIEUX.filter(([c]) => v.cats[c]).map(([c, nom, ic]) => `${ic} ${nom} : ${v.cats[c]}`),
      ],
    },
  })).map((p) => ({ ...p, x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000 }));
  const trophees = CATEGORIES_LIEUX
    .map(([c, nom, ic]) => ({ cat: c, n: lieux.parCategorie?.[c] || 0, fiche: { titre: `🏆 ${nom}`, lignes: [`${ic} ${nombreFr.format(lieux.parCategorie?.[c] || 0)} au compteur`] } }))
    .filter((t) => t.n > 0);
  const dernier = lieux.liste?.at(-1) ?? null;
  return {
    niveau: n,
    tables: TABLES_PAR_NIVEAU[n],
    punaises,
    villesEnTout: villesDe(lieux.liste).length,
    trophees,
    dernier: dernier ? { nom: dernier.nom, ville: dernier.ville, cat: dernier.cat } : null,
    carte: {
      fiche: {
        titre: "🗺️ Mes sorties",
        lignes: [`${nombreFr.format(lieux.total || 0)} lieux`, `${villesDe(lieux.liste).length} villes sur la carte`],
      },
    },
  };
}

export function phraseBarman(instantane, { heure = 12, graine = 0 } = {}) {
  const lieux = instantane.lieux ?? { total: 0, parCategorie: {}, liste: [] };
  if (!lieux.total) return "Pas encore de lieu enregistré ? Ajoute ta première adresse dans Menu !";
  const liste = [`${nombreFr.format(lieux.total)} lieux au compteur ! On trinque ?`];
  const villes = villesDe(lieux.liste);
  if (villes[0]) liste.push(`Tu sors surtout à ${villes[0].nom} : ${villes[0].n} adresse${villes[0].n > 1 ? "s" : ""}.`);
  const dernier = lieux.liste.at(-1);
  if (dernier) liste.push(`La dernière adresse : ${dernier.nom}${dernier.ville ? ` à ${dernier.ville}` : ""}. C'était bien ?`);
  const meilleur = [...lieux.liste].sort((a, b) => b.note - a.note)[0];
  if (meilleur?.note) liste.push(`Ton coup de cœur : ${meilleur.nom}, noté ${noteTexte(meilleur.note)}.`);
  const ski = lieux.parCategorie?.ski || 0;
  if (ski) liste.push(`${ski} station${ski > 1 ? "s" : ""} de ski ! Un vin chaud pour te réchauffer ?`);
  const stade = lieux.parCategorie?.stade || 0;
  if (stade) liste.push(`${stade} stade${stade > 1 ? "s" : ""} visité${stade > 1 ? "s" : ""}, de quoi remplir l'étagère à trophées.`);
  if (heure >= 23 || heure < 5) liste.push("Dernière tournée, on ferme bientôt !");
  return piocher(liste, graine);
}
