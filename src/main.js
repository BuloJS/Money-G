// Point d'entrée : relie la source de données, le cœur de règles, l'état du
// village, le monde 3D et l'interface.
//
// Deux modes :
//   - réel (par défaut) : garde de Home, mes données lues dans Supabase, état
//     du village dans user_data (app = 'village') ;
//   - démo (`?demo`) : données fictives, curseur du temps, état dans ce navigateur.

import { niveauxDuVillage, reglerSeuils, retablirSeuils, seuilsDe } from "./core/niveaux.js";
import { soldes as calculerSoldes } from "./core/economie.js";
import { materiauActuel, prochainMateriau, acheterMateriau } from "./core/achats.js";
import { nouvelEtat, validerEtat } from "./core/village.js";
import { declarerVoiture, modeleVoiture, patrimoine, voitureDe } from "./core/possessions.js";
import { BATIMENTS, DOMAINES, DOTATION_PAR_DEFAUT, MATERIAUX, MONNAIES, PARCELLES } from "./core/reglages.js";
import { completerEtat, detecterReussites, historique, nouvelleQuete, quetesEnCours, supprimerQuete } from "./core/quetes.js";
import { declarerProjet, marquerAcquise, projetDe, statutDe, suiviProjet, supprimerProjet } from "./core/sci.js";
import { creerMonde } from "./rendu/monde.js";
import { titreDe, panneauBatiment, panneauParcelle } from "./ui/panneaux.js";
import { afficherCarte, fermerCarte } from "./ui/carte.js";
import { euros, mesure, nombre, mois as libelleMois } from "./ui/format.js";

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
    ...Object.fromEntries(PARCELLES.map((id) => [id, etatParcelle(id)])),
  };
}

// Une parcelle SCI : son statut fait l'apparence (pas de matériaux).
const STATUTS_SCI = ["libre", "chantier", "construite", "acquise"];
function etatParcelle(id) {
  const projet = projetDe(etat, id);
  const statut = statutDe(projet);
  const details = { statut, nom: projet?.nom ?? null };
  // Les murs du chantier montent par crans de 10 %, pour ne pas tout reconstruire à chaque euro.
  if (statut === "chantier") details.ratio = Math.floor(suiviProjet(instantane, projet).ratio * 10) / 10;
  if (statut === "acquise") details.loyer = projet.loyer;
  return { niveau: STATUTS_SCI.indexOf(statut), materiau: "bois", details };
}

// ----------------------------------------------------------------- quêtes --
// Inscrit ce que les données viennent de valider (paliers, quêtes, chantiers).
function verifierQuetes() {
  if (!etat) return;
  const r = detecterReussites(instantane, etat, dateAchat());
  if (!r.nouvelles.length) return;
  etat = r.etat;
  sauverEtat(etat).catch((err) => notifier(`Quête non enregistrée : ${err.message}`));
  const total = { pieces: 0, tickets: 0 };
  for (const q of r.nouvelles) total[q.monnaie] += q.prime || 0;
  const gains = Object.entries(total).filter(([, v]) => v > 0).map(([m, v]) => `+${nombre(v)} ${MONNAIES[m].icone}`).join(" ");
  if (r.nouvelles.length === 1) {
    const q = r.nouvelles[0];
    const nom = q.type === "auto"
      ? `${DOMAINES[q.domaine].cibles[q.cible]} : ${mesure(q.objectif, DOMAINES[q.domaine].unite)}`
      : q.type === "sci" ? `chantier « ${q.nom} » construit` : q.nom;
    notifier(`🏅 Quête réussie : ${nom}${gains ? ` · ${gains}` : ""}`);
  } else {
    notifier(`🏅 ${r.nouvelles.length} quêtes réussies${gains ? ` · ${gains}` : ""}`);
  }
}

// Enregistre un nouvel état choisi par le joueur ; rien ne change si l'enregistrement échoue.
async function enregistrer(nouveau, message, bouton) {
  if (bouton) bouton.disabled = true;
  try {
    await sauverEtat(nouveau);
  } catch (err) {
    notifier(`Non enregistré : ${err.message}`);
    if (bouton) bouton.disabled = false;
    return false;
  }
  etat = nouveau;
  dernierHtml = "";
  if (message) notifier(message);
  rafraichir();
  return true;
}

function rafraichir() {
  if (!instantane) return;
  verifierQuetes();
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
  $("#panneau-titre").textContent = titreDe(id, projetDe(etat, id));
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
      quetes: {
        enCours: quetesEnCours(instantane, etat),
        historique: historique(etat),
        libresOuvertes: (etat?.quetes ?? []).filter((q) => q.type === "libre" && !q.reussie).length,
      },
      seuils: Object.fromEntries(Object.keys(BATIMENTS).map((b) => [b, seuilsDe(b, etat)])),
      seuilsModifies: Object.keys(etat?.seuils ?? {}).length > 0,
    });
  } else {
    const projet = projetDe(etat, id);
    html = panneauParcelle({ projet, suivi: projet ? suiviProjet(instantane, projet) : null, liens: !DEMO });
  }
  if (html === dernierHtml) return; // rien n'a changé : on garde la carte en place
  dernierHtml = html;
  fermerCarte();
  // Les sections dépliées le restent quand le panneau se met à jour.
  const deplies = [...$("#panneau-corps").querySelectorAll("details[open]")].map((d) => d.id);
  $("#panneau-corps").innerHTML = html;
  for (const d of deplies) document.getElementById(d)?.setAttribute("open", "");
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
  const avant = voitureDe(etat);
  const v = voitureDe(nouveau);
  const message = !v
    ? (avant ? "🚗 Le garage est vide." : "🚗 Rien à changer.")
    : `🚗 ${modeleVoiture(v.valeur).nom} garée devant la maison · ${euros(v.valeur)}`;
  await enregistrer(nouveau, message, e.target.querySelector("button"));
});

// Mairie et parcelles : formulaires et boutons du panneau.
const champs = (form) => Object.fromEntries(new FormData(form));

function essayer(fabrique) {
  try {
    return fabrique();
  } catch (err) {
    notifier(err.message);
    return null;
  }
}

$("#panneau-corps").addEventListener("submit", async (e) => {
  const form = e.target;
  if (!["form-quete", "form-seuils", "form-sci"].includes(form.id)) return;
  e.preventDefault();
  if (!etat) return;
  const bouton = form.querySelector("button[type=submit]");
  if (form.id === "form-quete") {
    const c = champs(form);
    const [domaine, cible] = String(c.cible).split(":");
    const r = essayer(() => nouvelleQuete(etat, instantane, { nom: c.nom, domaine, cible, objectif: c.objectif, date: dateAchat() }));
    if (!r) return;
    const gain = r.quete.prime ? ` · prime ${nombre(r.quete.prime)} ${MONNAIES[r.quete.monnaie].icone}` : "";
    if (await enregistrer(r.etat, `📜 Nouvelle quête : ${r.quete.nom}${gain}`, bouton)) document.getElementById("det-quete")?.removeAttribute("open");
  } else if (form.id === "form-seuils") {
    const nouveau = essayer(() => Object.keys(BATIMENTS).reduce(
      (acc, id) => reglerSeuils(acc, id, [...form.querySelectorAll(`input[name="${id}"]`)].map((i) => i.value)),
      etat,
    ));
    if (nouveau) await enregistrer(nouveau, "⚙️ Seuils enregistrés.", bouton);
  } else {
    const nouveau = essayer(() => declarerProjet(etat, instantane, ouvert, champs(form), dateAchat()));
    if (!nouveau) return;
    const message = projetDe(etat, ouvert) ? "🏗️ Projet modifié." : `🏗️ Chantier lancé : ${projetDe(nouveau, ouvert).nom}`;
    await enregistrer(nouveau, message, bouton);
  }
});

$("#panneau-corps").addEventListener("click", async (e) => {
  const bouton = e.target.closest("[data-action]");
  if (!bouton || !etat) return;
  const action = bouton.dataset.action;
  if (action === "supprimer-quete") {
    if (!confirm("Abandonner cette quête ?")) return;
    const nouveau = essayer(() => supprimerQuete(etat, bouton.dataset.id));
    if (nouveau) await enregistrer(nouveau, "Quête abandonnée.", bouton);
  } else if (action === "retablir-seuils") {
    await enregistrer(retablirSeuils(etat), "⚙️ Seuils d'origine rétablis.", bouton);
  } else if (action === "supprimer-sci") {
    if (!confirm("Supprimer ce projet ? La parcelle redeviendra libre.")) return;
    const nouveau = essayer(() => supprimerProjet(etat, ouvert));
    if (nouveau) await enregistrer(nouveau, "La parcelle est de nouveau libre.", bouton);
  } else if (action === "acquerir-sci") {
    if (!confirm("Marquer ce bien comme acheté ? Il ne sera plus modifiable.")) return;
    const nouveau = essayer(() => marquerAcquise(etat, ouvert, dateAchat()));
    if (nouveau) await enregistrer(nouveau, "🔑 Bien acquis ! Les fenêtres s'allument.", bouton);
  }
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
  if (etat) etat = completerEtat(etat, instantane).etat;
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
      if (etat) {
        // Village ouvert avant l'arrivée des quêtes : on fixe le départ des paliers aujourd'hui.
        const c = completerEtat(etat, instantane);
        if (c.change) {
          etat = c.etat;
          await sauverEtat(etat);
        }
      }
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
