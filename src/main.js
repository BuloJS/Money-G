// Point d'entrée : relie la source de données, le cœur de règles, l'état du
// village, le monde 3D et l'interface.
//
// Jalon M1 : seule la démo existe. Au jalon M2, la source et le stockage
// réels (Supabase) remplaceront `instantaneDemo` et `local.js` hors `?demo`.

import { instantaneDemo, MOIS_MAX } from "./sources/demo.js";
import { lire, ecrire, effacer } from "./etat/local.js";
import { niveauxDuVillage } from "./core/niveaux.js";
import { soldes as calculerSoldes } from "./core/economie.js";
import { materiauActuel, prochainMateriau, acheterMateriau } from "./core/achats.js";
import { nouvelEtat, validerEtat } from "./core/village.js";
import { BATIMENTS, DOTATION_PAR_DEFAUT, MATERIAUX } from "./core/reglages.js";
import { creerMonde } from "./rendu/monde.js";
import { titreDe, panneauMaison, panneauReserve, panneauParcelle } from "./ui/panneaux.js";
import { nombre, mois as libelleMois } from "./ui/format.js";

const CLE = "money-g:demo:v1";
const $ = (s) => document.querySelector(s);

// ------------------------------------------------------------------ état --
const sauvegarde = lire(CLE);
let moisDemo = Number.isInteger(sauvegarde?.mois) ? Math.min(MOIS_MAX, Math.max(0, sauvegarde.mois)) : 0;
let etat = validerEtat(sauvegarde?.etat);
let instantane = instantaneDemo(moisDemo);
let ouvert = null; // emplacement dont le panneau est ouvert
let precedents = null; // niveaux affichés, pour détecter une montée

function sauver() {
  ecrire(CLE, { mois: moisDemo, etat });
}

function calculer() {
  const niveaux = niveauxDuVillage(instantane, etat ?? {});
  const soldes = etat ? calculerSoldes(instantane, etat) : { ...DOTATION_PAR_DEFAUT };
  return { niveaux, soldes };
}

// ---------------------------------------------------------------- monde --
const monde = creerMonde($("#scene"), { surChoix: ouvrir });

function rafraichir() {
  const { niveaux, soldes } = calculer();
  const journal = etat?.journal ?? [];

  $("#solde-pieces").textContent = nombre(soldes.pieces);
  $("#solde-tickets").textContent = nombre(soldes.tickets);
  $("#demo-date").textContent = libelleMois(instantane.date);
  $("#demo-mois").value = String(moisDemo);

  monde.mettreAJour({
    maison: { niveau: niveaux.maison.niveau, materiau: materiauActuel(journal, "maison") },
  });

  if (precedents) {
    // Une seule notification, même si le temps a sauté plusieurs niveaux.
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

function ouvrir(id) {
  ouvert = id;
  monde.surligner(id);
  if (!id) {
    panneau.hidden = true;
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
  const corps = $("#panneau-corps");
  const journal = etat?.journal ?? [];
  if (id === "maison") {
    corps.innerHTML = panneauMaison({
      progression: niveaux.maison,
      finance: instantane.finance,
      materiau: materiauActuel(journal, "maison"),
      offre: prochainMateriau("maison", niveaux.maison.niveau, journal, soldes),
    });
  } else if (id in BATIMENTS) {
    corps.innerHTML = panneauReserve(id, niveaux[id]);
  } else {
    corps.innerHTML = panneauParcelle();
  }
}

$("#panneau-corps").addEventListener("click", (e) => {
  if (e.target.closest("[data-action='acheter']") && ouvert === "maison" && etat) {
    const { niveaux, soldes } = calculer();
    try {
      const r = acheterMateriau(etat, "maison", niveaux.maison.niveau, soldes, instantane.date);
      etat = r.etat;
      sauver();
      const m = MATERIAUX.find((x) => x.id === r.achat.valeur);
      notifier(`${m.icone} La Maison passe en ${m.nom.toLowerCase()} !`);
      rafraichir();
    } catch (err) {
      notifier(err.message);
    }
  }
});
$("#panneau-fermer").addEventListener("click", () => ouvrir(null));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !panneau.hidden) ouvrir(null);
});

// ------------------------------------------------------------- commandes --
$("#rot-g").addEventListener("click", () => monde.tourner(-1));
$("#rot-d").addEventListener("click", () => monde.tourner(1));

const curseur = $("#demo-mois");
curseur.max = String(MOIS_MAX);
curseur.addEventListener("input", () => {
  moisDemo = Number(curseur.value);
  instantane = instantaneDemo(moisDemo);
  sauver();
  rafraichir();
});

$("#demo-reset").addEventListener("click", () => {
  if (!confirm("Repartir de zéro ? Les achats de la démo seront effacés.")) return;
  effacer(CLE);
  moisDemo = 0;
  etat = null;
  instantane = instantaneDemo(0);
  precedents = null;
  ouvrir(null);
  rafraichir();
  accueillir();
});

// ------------------------------------------------------------- accueil --
// Premier lancement : on fixe la dotation de départ, une fois pour toutes.
// (Au jalon M4, c'est le maire qui posera la question.)
function accueillir() {
  const d = $("#bienvenue");
  $("#dotation-pieces").value = DOTATION_PAR_DEFAUT.pieces;
  $("#dotation-tickets").value = DOTATION_PAR_DEFAUT.tickets;
  d.showModal();
}

$("#bienvenue form").addEventListener("submit", () => {
  etat = nouvelEtat(instantane, {
    dotation: {
      pieces: Number($("#dotation-pieces").value),
      tickets: Number($("#dotation-tickets").value),
    },
    date: instantane.date,
  });
  sauver();
  precedents = null;
  rafraichir();
});
// Fermer la fenêtre sans valider garde la dotation par défaut.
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

rafraichir();
if (!etat) accueillir();
