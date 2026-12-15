// Point d'entrée : relie la source de données, le cœur de règles, l'état du
// village, le monde 3D et l'interface.
//
// Deux modes :
//   - réel (par défaut) : garde de Home, mes données lues dans Supabase, état
//     du village dans user_data (app = 'village') ;
//   - démo (`?demo`) : données fictives, curseur du temps, état dans ce navigateur.

import { niveauxDuVillage } from "./core/niveaux.js";
import { soldes as calculerSoldes } from "./core/economie.js";
import { materiauActuel, prochainMateriau, acheterMateriau } from "./core/achats.js";
import { nouvelEtat, validerEtat } from "./core/village.js";
import { declarerVoiture, modeleVoiture, patrimoine, voitureDe } from "./core/possessions.js";
import { BATIMENTS, DOTATION_PAR_DEFAUT, MATERIAUX } from "./core/reglages.js";
import { creerMonde } from "./rendu/monde.js";
import { titreDe, panneauBatiment, panneauParcelle } from "./ui/panneaux.js";
import { afficherCarte, fermerCarte } from "./ui/carte.js";
import { euros, nombre, mois as libelleMois } from "./ui/format.js";

const DEMO = new URLSearchParams(location.search).has("demo");
const CLE_DEMO = "money-g:demo:v1";
const $ = (s) => document.querySelector(s);
document.body.dataset.mode = DEMO ? "demo" : "reel";

let instantane = null;
let etat = null;
let ouvert = null; // emplacement dont le panneau est ouvert
let precedents = null; // niveaux affichés, pour détecter une montée
let sauverEtat = async () => {};
let dateAchat = () => new Date().toISOString().slice(0, 10);

const monde = creerMonde($("#scene"), { surChoix: ouvrir });

// ---------------------------------------------------------------- calculs --
function calculer() {
  const niveaux = niveauxDuVillage(instantane, etat ?? {});
  const soldes = etat ? calculerSoldes(instantane, etat) : { ...DOTATION_PAR_DEFAUT };
  return { niveaux, soldes };
}

// Ce que le monde 3D doit montrer de chaque bâtiment.
function etatDesBatiments(niveaux) {
  const journal = etat?.journal ?? [];
  const base = (id) => ({ niveau: niveaux[id].niveau, materiau: materiauActuel(journal, id) });
  const voiture = voitureDe(etat);
  const top = instantane.series.liste
    .filter((s) => s.note !== null)
    .sort((a, b) => b.note - a.note || Number(b.favori) - Number(a.favori))[0];
  return {
    maison: { ...base("maison"), details: { voiture: voiture ? modeleVoiture(voiture.valeur).id : null } },
    mairie: base("mairie"),
    bourse: {
      ...base("bourse"),
      details: {
        lignes: instantane.bourse.positions
          .filter((p) => !p.manquant)
          .map((p) => ({ ticker: p.ticker, jour: Math.round(p.jour * 10) / 10 })),
      },
    },
    cinema: { ...base("cinema"), details: { titre: top?.titre ?? null } },
    bar: {
      ...base("bar"),
      details: { trophees: { ski: instantane.lieux.parCategorie.ski || 0, stade: instantane.lieux.parCategorie.stade || 0 } },
    },
  };
}

function rafraichir() {
  if (!instantane) return;
  const { niveaux, soldes } = calculer();

  $("#solde-pieces").textContent = nombre(soldes.pieces);
  $("#solde-tickets").textContent = nombre(soldes.tickets);
  monde.mettreAJour(etatDesBatiments(niveaux));

  if (precedents) {
    // Une seule notification, même si plusieurs niveaux montent d'un coup.
    const montees = Object.keys(BATIMENTS).filter((id) => niveaux[id].niveau > precedents[id].niveau);
    if (montees.length === 1) {
      const b = BATIMENTS[montees[0]];
      notifier(`${b.icone} ${b.nom} passe au niveau ${niveaux[montees[0]].niveau} !`);
    } else if (montees.length > 1) {
      notifier(`⬆️ ${montees.map((id) => `${BATIMENTS[id].icone} niv. ${niveaux[id].niveau}`).join(" · ")}`);
    }
  }
  precedents = niveaux;
  if (ouvert) remplirPanneau(ouvert, niveaux, soldes);
}

// -------------------------------------------------------------- panneau --
const panneau = $("#panneau");
let minuterieCarte = null;
let dernierHtml = "";

function ouvrir(id) {
  if (!instantane) return;
  ouvert = id;
  monde.surligner(id);
  dernierHtml = "";
  if (!id) {
    panneau.hidden = true;
    fermerCarte();
    return;
  }
  const { niveaux, soldes } = calculer();
  remplirPanneau(id, niveaux, soldes);
  panneau.hidden = false;
  // Sur téléphone, le panneau occupe le bas de l'écran : on remonte le bâtiment.
  if (window.matchMedia("(max-width: 640px)").matches) monde.viser(id, 0.26);
}

function remplirPanneau(id, niveaux, soldes) {
  $("#panneau-titre").textContent = titreDe(id);
  let html;
  if (id in BATIMENTS) {
    const journal = etat?.journal ?? [];
    html = panneauBatiment(id, {
      progression: niveaux[id],
      materiau: materiauActuel(journal, id),
      offre: prochainMateriau(id, niveaux[id].niveau, journal, soldes),
      instantane,
      liens: !DEMO,
      voiture: voitureDe(etat),
      patrimoine: patrimoine(instantane, etat),
    });
  } else {
    html = panneauParcelle();
  }
  if (html === dernierHtml) return; // rien n'a changé : on garde la carte en place
  dernierHtml = html;
  fermerCarte();
  $("#panneau-corps").innerHTML = html;
  if (id === "bar") {
    // La carte ne se recrée qu'une fois le curseur du temps immobile.
    clearTimeout(minuterieCarte);
    minuterieCarte = setTimeout(() => afficherCarte($("#carte-bar"), instantane.lieux.liste), 350);
  }
}

$("#panneau-corps").addEventListener("click", async (e) => {
  const bouton = e.target.closest("[data-action='acheter']");
  if (!bouton || !etat) return;
  const id = bouton.dataset.batiment;
  const { niveaux, soldes } = calculer();
  let r;
  try {
    r = acheterMateriau(etat, id, niveaux[id].niveau, soldes, dateAchat());
  } catch (err) {
    notifier(err.message);
    return;
  }
  bouton.disabled = true;
  try {
    await sauverEtat(r.etat);
  } catch (err) {
    notifier(`Achat non enregistré : ${err.message}`);
    bouton.disabled = false;
    return;
  }
  etat = r.etat;
  const m = MATERIAUX.find((x) => x.id === r.achat.valeur);
  notifier(`${m.icone} ${BATIMENTS[id].nom} : passage en ${m.nom.toLowerCase()} !`);
  rafraichir();
});
// Garage : la case « J'ai une voiture » montre ou cache le champ de valeur.
$("#panneau-corps").addEventListener("change", (e) => {
  if (e.target.id !== "voiture-oui") return;
  $("#voiture-valeur-champ").hidden = !e.target.checked;
  if (e.target.checked) $("#voiture-valeur").focus();
});

$("#panneau-corps").addEventListener("submit", async (e) => {
  if (e.target.id !== "form-garage") return;
  e.preventDefault();
  if (!etat) return;
  const possede = $("#voiture-oui").checked;
  let nouveau;
  try {
    nouveau = declarerVoiture(etat, { possede, valeur: $("#voiture-valeur").value, date: dateAchat() });
  } catch (err) {
    notifier(err.message);
    return;
  }
  const bouton = e.target.querySelector("button");
  bouton.disabled = true;
  try {
    await sauverEtat(nouveau);
  } catch (err) {
    notifier(`Garage non enregistré : ${err.message}`);
    bouton.disabled = false;
    return;
  }
  const avant = voitureDe(etat);
  etat = nouveau;
  const v = voitureDe(etat);
  if (!v) notifier(avant ? "🚗 Le garage est vide." : "🚗 Rien à changer.");
  else notifier(`🚗 ${modeleVoiture(v.valeur).nom} garée devant la maison · ${euros(v.valeur)}`);
  dernierHtml = "";
  rafraichir();
});

$("#panneau-fermer").addEventListener("click", () => ouvrir(null));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !panneau.hidden) ouvrir(null);
});

$("#rot-g").addEventListener("click", () => monde.tourner(-1));
$("#rot-d").addEventListener("click", () => monde.tourner(1));

// ------------------------------------------------------------- accueil --
// Premier lancement : la dotation de départ, fixée une fois pour toutes.
// (Au jalon M4, c'est le maire qui posera la question.)
function accueillir() {
  $("#dotation-pieces").value = DOTATION_PAR_DEFAUT.pieces;
  $("#dotation-tickets").value = DOTATION_PAR_DEFAUT.tickets;
  $("#bienvenue").showModal();
}

$("#bienvenue form").addEventListener("submit", async () => {
  const nouveau = nouvelEtat(instantane, {
    dotation: { pieces: Number($("#dotation-pieces").value), tickets: Number($("#dotation-tickets").value) },
    date: dateAchat(),
  });
  try {
    await sauverEtat(nouveau);
  } catch (err) {
    notifier(`Village non enregistré : ${err.message}`);
  }
  etat = nouveau;
  precedents = null;
  rafraichir();
});
$("#bienvenue").addEventListener("cancel", (e) => e.preventDefault());

// --------------------------------------------------------- notifications --
function notifier(message) {
  const n = document.createElement("div");
  n.className = "toast";
  n.textContent = message;
  $("#toasts").append(n);
  setTimeout(() => n.classList.add("sort"), 2600);
  setTimeout(() => n.remove(), 3100);
}

function voile(message, { reessayer = false } = {}) {
  $("#chargement").hidden = !message;
  $("#chargement-texte").textContent = message || "";
  $("#chargement-reessayer").hidden = !reessayer;
}

// ------------------------------------------------------------- mode démo --
async function demarrerDemo() {
  const [{ instantaneDemo, MOIS_MAX }, local] = await Promise.all([
    import("./sources/demo.js"),
    import("./etat/local.js"),
  ]);
  const sauvegarde = local.lire(CLE_DEMO);
  let moisDemo = Number.isInteger(sauvegarde?.mois) ? Math.min(MOIS_MAX, Math.max(0, sauvegarde.mois)) : 0;
  etat = validerEtat(sauvegarde?.etat);
  instantane = instantaneDemo(moisDemo);
  sauverEtat = async (e) => {
    local.ecrire(CLE_DEMO, { mois: moisDemo, etat: e });
  };
  dateAchat = () => instantane.date;

  const curseur = $("#demo-mois");
  const majCurseur = () => {
    curseur.value = String(moisDemo);
    $("#demo-date").textContent = libelleMois(instantane.date);
  };
  curseur.max = String(MOIS_MAX);
  curseur.addEventListener("input", () => {
    moisDemo = Number(curseur.value);
    instantane = instantaneDemo(moisDemo);
    local.ecrire(CLE_DEMO, { mois: moisDemo, etat });
    majCurseur();
    rafraichir();
  });
  $("#demo-reset").addEventListener("click", () => {
    if (!confirm("Repartir de zéro ? Les achats de la démo seront effacés.")) return;
    local.effacer(CLE_DEMO);
    moisDemo = 0;
    etat = null;
    instantane = instantaneDemo(0);
    precedents = null;
    ouvrir(null);
    majCurseur();
    rafraichir();
    accueillir();
  });

  majCurseur();
  rafraichir();
  if (!etat) accueillir();
}

// ------------------------------------------------------------- mode réel --
async function demarrerReel() {
  const { autorise } = await import("./acces/guard.js");
  if (!autorise) return; // la garde renvoie vers Home

  const [{ chargerTout }, { enregistrerEtat }] = await Promise.all([
    import("./sources/supabase.js"),
    import("./etat/supabase.js"),
  ]);
  sauverEtat = enregistrerEtat;
  let charge = 0;

  async function charger({ silencieux = false } = {}) {
    if (!silencieux) voile("Chargement de ton île…");
    try {
      const r = await chargerTout();
      const lu = validerEtat(r.etatBrut);
      if (r.etatBrut && !lu) {
        // Un état existe mais n'est pas lisible : ne surtout pas l'écraser
        // avec un village neuf.
        throw new Error("l'état du village enregistré n'est pas reconnu");
      }
      instantane = r.instantane;
      etat = lu;
      charge = Date.now();
      voile(null);
      rafraichir();
      if (!etat && !$("#bienvenue").open) accueillir();
    } catch (err) {
      if (silencieux) return;
      voile(`Impossible de charger tes données : ${err.message}`, { reessayer: true });
    }
  }

  $("#chargement-reessayer").addEventListener("click", () => charger());
  // Revenir sur l'onglet après avoir saisi quelque chose dans Finance ou
  // Series met l'île à jour.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && instantane && Date.now() - charge > 60_000) {
      charger({ silencieux: true });
    }
  });
  await charger();
}

if (DEMO) demarrerDemo();
else demarrerReel();
