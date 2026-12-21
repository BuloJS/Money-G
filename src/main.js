// Point d'entrée : relie la source de données, le cœur de règles, l'état du
// village, le monde 3D et l'interface.
//
// Deux modes :
//   - réel (par défaut) : garde de Home, mes données lues dans Supabase, état
//     du village dans user_data (app = 'village') ;
//   - démo (`?demo`) : données fictives, curseur du temps, état dans ce navigateur.

import { niveauxDuVillage, reglerSeuils, retablirSeuils, seuilsDe } from "./core/niveaux.js";
import { soldes as calculerSoldes } from "./core/economie.js";
import { materiauActuel, prochainMateriau, acheterMateriau, acheterDeco, decosPosees, offreDeco } from "./core/achats.js";
import { nouvelEtat, validerEtat } from "./core/village.js";
import { declarerVoiture, modeleVoiture, patrimoine, voitureDe } from "./core/possessions.js";
import { BATIMENTS, DECOS, DOMAINES, DOTATION_PAR_DEFAUT, MATERIAUX, MONNAIES, PARCELLES } from "./core/reglages.js";
import { phraseDuMaire, phrasesHabitants } from "./core/phrases.js";
import { depuis, recapVisite, resumeVisite } from "./core/recap.js";
import { completerEtat, detecterReussites, historique, nouvelleQuete, quetesEnCours, supprimerQuete } from "./core/quetes.js";
import { declarerProjet, marquerAcquise, projetDe, statutDe, suiviProjet, supprimerProjet } from "./core/sci.js";
import { creerMonde } from "./rendu/monde.js";
import { COULEURS_JOUEURS } from "./rendu/souterrain.js";
import { classement, tempsRestant } from "./core/souterrain.js";
import { ARMES, REGLES } from "./core/armes.js";
import { ENGINS_COURSE, MODELES_COURSE, MAX_JOUEURS, codeValide, lireCode, lireMessage, nettoyerPseudo, nouveauCode, nouvelId, salle } from "./core/salle.js";
import { ouvrirCanal } from "./reseau/course.js";
import { heureActuelle } from "./rendu/ciel.js";
import { saisonDe } from "./core/saisons.js";
import { ajouterCarte, cartesDe, cartesTriees, modifierCarte, supprimerCarte, valeurCollection } from "./core/cartes.js";
import { CREATURES_MAX } from "./rendu/creatures.js";
import { accesInterieur, contenuBar, contenuBourse, contenuCinema, contenuMairie, contenuMaison, phraseBarman, phraseCourtier, phraseOccupant, phraseProjectionniste } from "./core/interieurs.js";
import { messageSaut, noterBalade, validerJeux } from "./core/jetski.js";
import { bullePoints } from "./core/figures.js";
import { titreDe, panneauAvion, panneauBatiment, panneauCartes, panneauCircuit, panneauDeco, panneauJetski, panneauParcelle } from "./ui/panneaux.js";
import { ENGINS, chrono, noterCircuit, noterSecret } from "./core/voiture.js";
import { sortieCratere } from "./core/dessous.js";
import { solSous } from "./core/parachute.js";
import { noterVol } from "./core/avion.js";
import { creerMusique } from "./ui/musique.js";
import { activerSon, ambianceVehicule, clic, envol, jingle, moteurAvion, moteurJetski, notesCombo, plouf, preparerSon, reception, regimeAvion, regimeJetski, regimeVoiture, sonActif } from "./ui/son.js";
import { afficherCarte, fermerCarte } from "./ui/carte.js";
import { euros, eurosPrecis, mesure, nombre, mois as libelleMois } from "./ui/format.js";
import { avecPieces, poserTexte } from "./ui/icones.js";

const DEMO = new URLSearchParams(location.search).has("demo");
const SAISON_FORCEE = new URLSearchParams(location.search).get("saison");
const CLE_DEMO = "money-g:demo:v1";
const $ = (s) => document.querySelector(s);
document.body.dataset.mode = DEMO ? "demo" : "reel";

let instantane = null;
let etat = null;
let ouvert = null; // emplacement dont le panneau est ouvert
let precedents = null; // niveaux affichés, pour détecter une montée
let sauverEtat = async () => {};

// Les enregistrements partent l'un après l'autre : un ancien état ne peut pas
// arriver après un plus récent et l'écraser.
let fileSauvegarde = Promise.resolve();
function sauver(e) {
  const envoi = fileSauvegarde.then(() => sauverEtat(e));
  fileSauvegarde = envoi.catch(() => {});
  return envoi;
}
let dateAchat = () => new Date().toISOString().slice(0, 10);

const monde = creerMonde($("#scene"), { surChoix: choisir, bulle: $("#bulle"), fondu: $("#fondu") });
// En démo seulement : lecture de l'engin piloté, pour les essais automatiques.
// En démo, pour les essais : l'état de l'engin, et en lancer un directement.
if (DEMO) {
  window.moneyG = {
    pilote: () => monde.etatPilote(),
    ouvrir: (id) => ouvrir(id),
    sousTerre: (engin = "voiture") => allerSousTerre({ engin, modele: "sportive" }),
    bagarre: () => ({ robots: monde.course.robots(), armes: monde.course.armes(), tirs: monde.course.tirs() }),
    // (Les états des robots eux-mêmes, pour les placer pendant un essai.)
    robotsEtats: () => monde.course.etatsRobots(),
    // Le vol libre après la course (et de faux avions d'amis, pour essayer).
    volLibre: () => volLibre && { mode: volLibre.mode, temps: volLibre.temps, compte: volLibre.compte, lignes: lignesVolLibre().map((l) => [l.nom, l.droite]), engin: monde.pilote(), combat: monde.vol.combat() && { proj: monde.vol.combat().proj.length, pret: monde.vol.combat().pret, tire: monde.vol.combat().tire } },
    autresVol: (liste) => monde.vol.majAutres(liste),
    tirVol: (tir) => monde.vol.recevoirTir(tir),
    adversaires: (liste) => monde.course.adversaires(liste),
    // L'arène : son classement, et la partie elle-même (pour forcer une fin).
    arene: () => monde.arene.classement(),
    partieArene: () => monde.arene.partie(),
    vus: () => monde.course.vus(),
    amis: () => amis && { partie: amis.partie, enCourse: amis.enCourse, joueurs: amis.joueurs, positions: [...amis.positions.keys()], presents: [...amis.presents.keys()], moi: amis.moi.id, vus: monde.course.vus() },
    essai: async (type, options = {}) => {
      const surEvenement = { voiture: surEvenementVoiture, avion: surEvenementAvion, jetski: surEvenementBalade }[type];
      if (!(await monde.piloter(type, { modele: "sportive", secret: { decouverte: true, tunnel: true }, ...options, commandes: lireCommandes, surEvenement }))) return;
      montrerPilotage(type);
    },
  };
}

// Un tap : un habitant parle, un bâtiment ouvre son panneau, le vide ferme.
// Deux taps rapides sur un bâtiment : on entre. Dans une pièce : un objet
// montre sa fiche, un occupant parle.
let dernierTap = { id: null, t: 0, x: 0, y: 0 };
let parleEncore = null; // la créature dont la bulle est ouverte
let dernierAppui = { x: 0, y: 0 };
$("#scene").addEventListener("pointerdown", (e) => {
  dernierAppui = { x: e.clientX, y: e.clientY };
});
// Le premier tap ouvre le panneau, qui peut recouvrir le bâtiment (à droite sur
// ordinateur) : un second tap au même endroit compte quand même comme double tap.
let avalerClic = false;
document.addEventListener("pointerdown", (e) => {
  if (e.target === $("#scene") || !(dernierTap.id in BATIMENTS) || monde.dedans()) return;
  const proche = Math.hypot(e.clientX - dernierTap.x, e.clientY - dernierTap.y) < 40;
  if (!proche || performance.now() - dernierTap.t > 450) return;
  e.preventDefault();
  e.stopPropagation();
  avalerClic = true;
  const id = dernierTap.id;
  dernierTap = { id: null, t: 0, x: 0, y: 0 };
  entrer(id);
}, true);
document.addEventListener("click", (e) => {
  if (!avalerClic) return;
  avalerClic = false;
  e.preventDefault();
  e.stopPropagation();
}, true);

function choisir(id) {
  if (id && typeof id === "object") {
    montrerFiche(id.fiche);
    clic();
    return;
  }
  if (id?.startsWith("occupant:")) {
    fermerFiche();
    const texte = phraseInterieur(id);
    monde.parler(id, texte, Math.min(8, 3 + texte.length / 22));
    clic();
    return;
  }
  if (monde.dedans()) {
    fermerFiche();
    return;
  }
  const maintenant = performance.now();
  const double = id && id === dernierTap.id && maintenant - dernierTap.t < 450;
  dernierTap = { id, t: maintenant, ...dernierAppui };
  if (double && id in BATIMENTS) {
    entrer(id);
    return;
  }
  if (id === "jetski" || id === "circuit" || id === "avion") {
    ouvrir(ouvert === id ? null : id);
    clic();
    return;
  }
  if (id === "maire" || id?.startsWith("habitant:")) {
    faireParler(id);
    clic();
    return;
  }
  if (id?.startsWith("carte:")) {
    // Une créature : elle s'arrête et montre sa carte. La toucher encore
    // pendant qu'elle parle, c'est monter sur son dos.
    const c = cartesDe(etat).find((x) => `carte:${x.id}` === id);
    if (c && parleEncore?.id === id && maintenant < parleEncore.fin) {
      parleEncore = null;
      chevaucher(c.id);
      return;
    }
    if (c) {
      const n = c.quantite > 1 ? ` ×${c.quantite}` : "";
      monde.parler(id, `🃏 ${c.nom}${c.numero ? ` · n° ${c.numero}` : ""}${n} · ${eurosPrecis(c.valeur * c.quantite)}\n🏇 touche-la encore pour monter`, 4);
      parleEncore = { id, fin: maintenant + 4000 };
      clic();
    }
    return;
  }
  ouvrir(id);
}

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
    .sort((a, b) => b.note - a.note || Number(b.favori) - Number(a.favori) || a.titre.localeCompare(b.titre, "fr"))
    .slice(0, 3)
    .map((s) => ({ titre: s.titre, note: s.note }));
  // Menu ajoute les lieux à la fin de sa liste : le dernier est le plus récent.
  const dernier = instantane.lieux.liste.at(-1);
  return {
    maison: { ...base("maison"), details: { voiture: voiture ? modeleVoiture(voiture.valeur).id : null } },
    mairie: base("mairie"),
    bourse: {
      ...base("bourse"),
      details: {
        lignes: instantane.bourse.positions
          .filter((p) => !p.manquant)
          .sort((a, b) => b.valo - a.valo)
          .map((p) => ({ ticker: p.ticker, jour: Math.round(p.jour * 10) / 10 })),
      },
    },
    cinema: { ...base("cinema"), details: { top } },
    bar: {
      ...base("bar"),
      details: {
        trophees: { ski: instantane.lieux.parCategorie.ski || 0, stade: instantane.lieux.parCategorie.stade || 0 },
        dernier: dernier ? { nom: dernier.nom, ville: dernier.ville, cat: dernier.cat } : null,
      },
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
  sauver(etat).catch((err) => notifier(`Quête non enregistrée : ${err.message}`));
  const total = { pieces: 0, tickets: 0 };
  for (const q of r.nouvelles) total[q.monnaie] += q.prime || 0;
  const gains = Object.entries(total).filter(([, v]) => v > 0).map(([m, v]) => `+${nombre(v)} ${MONNAIES[m].icone}`).join(" ");
  jingle();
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
    await sauver(nouveau);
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
  monde.afficherDecos(decosPosees(etat?.journal ?? []));
  monde.saison(saisonDe(dateAchat(), SAISON_FORCEE));
  monde.secret(validerJeux(etat?.jeux).secret);
  monde.afficherCartes(cartesTriees(etat), {
    nombre: cartesDe(etat).reduce((t, c) => t + c.quantite, 0),
    valeur: eurosPrecis(valeurCollection(etat)),
  });

  if (precedents) {
    // Une seule notification, même si plusieurs niveaux montent d'un coup.
    const montees = Object.keys(BATIMENTS).filter((id) => niveaux[id].niveau > precedents[id].niveau);
    if (montees.length) jingle();
    if (montees.length === 1) {
      const b = BATIMENTS[montees[0]];
      notifier(`${b.icone} ${b.nom} passe au niveau ${niveaux[montees[0]].niveau} !`);
    } else if (montees.length > 1) {
      notifier(`⬆️ ${montees.map((id) => `${BATIMENTS[id].icone} niv. ${niveaux[id].niveau}`).join(" · ")}`);
    }
  }
  precedents = niveaux;
  if (ouvert) remplirPanneau(ouvert, niveaux, soldes);
  if (monde.dedans()) monde.majInterieur(ctxInterieur(monde.dedans(), niveaux));
}

// -------------------------------------------------------------- panneau --
const panneau = $("#panneau");
let minuterieCarte = null;
let dernierHtml = "";

function ouvrir(id) {
  if (!instantane) return;
  ouvert = id;
  if (!monde.dedans()) monde.surligner(id);
  if (id) monde.taire();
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
  if (window.matchMedia("(max-width: 640px)").matches && !monde.dedans()) monde.viser(id, 0.26);
}

function remplirPanneau(id, niveaux, soldes) {
  $("#panneau-titre").textContent = titreDe(id, projetDe(etat, id));
  let html;
  if (id === "jetski") {
    html = panneauJetski(validerJeux(etat?.jeux).jetski);
  } else if (id === "circuit") {
    html = panneauCircuit({ demo: DEMO, voiture: voitureDe(etat), ...validerJeux(etat?.jeux).circuit, secret: validerJeux(etat?.jeux).secret, chrono });
  } else if (id === "avion") {
    html = panneauAvion({ posee: avionAchete(), ...validerJeux(etat?.jeux).avion, chrono });
  } else if (id === "deco") {
    const journal = etat?.journal ?? [];
    html = panneauDeco({ offres: DECOS.map((d) => offreDeco(d.id, journal, soldes, debloque())) });
  } else if (id === "cartes") {
    html = panneauCartes({ cartes: cartesTriees(etat), total: valeurCollection(etat), max: CREATURES_MAX });
  } else if (id in BATIMENTS) {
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
        enCours: quetesEnCours(instantane, etat, dateAchat()),
        historique: historique(etat),
        libresOuvertes: (etat?.quetes ?? []).filter((q) => q.type === "libre" && !q.reussie).length,
      },
      seuils: Object.fromEntries(Object.keys(BATIMENTS).map((b) => [b, seuilsDe(b, etat)])),
      seuilsModifies: Object.keys(etat?.seuils ?? {}).length > 0,
      date: dateAchat(),
      // Dans la pièce, pas de bouton « Entrer » : on y est déjà.
      acces: monde.dedans() ? null : accesInterieur(id, niveaux[id].niveau),
      astuce: !astuceVue(),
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
  $("#panneau-corps").innerHTML = avecPieces(html);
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
    await sauver(r.etat);
  } catch (err) {
    notifier(`Achat non enregistré : ${err.message}`);
    bouton.disabled = false;
    return;
  }
  etat = r.etat;
  const m = MATERIAUX.find((x) => x.id === r.achat.valeur);
  notifier(`${m.icone} ${BATIMENTS[id].nom} : passage en ${m.nom.toLowerCase()} !`);
  clic();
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
  if (!["form-quete", "form-seuils", "form-sci", "form-carte"].includes(form.id)) return;
  e.preventDefault();
  if (!etat) return;
  const bouton = form.querySelector("button[type=submit]");
  if (form.id === "form-quete") {
    const c = champs(form);
    const [domaine, cible] = String(c.cible).split(":");
    const r = essayer(() => nouvelleQuete(etat, instantane, { nom: c.nom, domaine, cible, objectif: c.objectif, echeance: c.echeance, date: dateAchat() }));
    if (!r) return;
    const gain = r.quete.prime ? ` · prime ${nombre(r.quete.prime)} ${MONNAIES[r.quete.monnaie].icone}` : "";
    if (await enregistrer(r.etat, `📜 Nouvelle quête : ${r.quete.nom}${gain}`, bouton)) document.getElementById("det-quete")?.removeAttribute("open");
  } else if (form.id === "form-carte") {
    const c = champs(form);
    // (le champ caché s'appelle « carte » : « id » masquerait form.id)
    if (c.carte) {
      const r = essayer(() => modifierCarte(etat, c.carte, c));
      if (r) await enregistrer(r.etat, `🃏 ${r.carte.nom} : carte mise à jour.`, bouton);
    } else {
      const r = essayer(() => ajouterCarte(etat, c, { date: dateAchat() }));
      if (!r) return;
      const rang = cartesTriees(r.etat).findIndex((x) => x.id === r.carte.id);
      const suite = rang < CREATURES_MAX ? " Une créature arrive dans l'enclos !" : "";
      if (await enregistrer(r.etat, `🃏 ${r.carte.nom} rejoint ta collection.${suite}`, bouton)) jingle();
    }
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
  } else if (action === "acheter-deco") {
    const r = essayer(() => acheterDeco(etat, bouton.dataset.id, calculer().soldes, dateAchat(), debloque()));
    const deco = r && DECOS.find((d) => d.id === r.achat.valeur);
    if (r && (await enregistrer(r.etat, `${deco.icone} ${deco.nom} : c'est installé !`, bouton))) {
      clic();
      jingle();
    }
  } else if (action === "modifier-carte") {
    const c = cartesDe(etat).find((x) => x.id === bouton.dataset.id);
    const form = $("#form-carte");
    if (!c || !form) return;
    for (const [k, v] of Object.entries({ carte: c.id, nom: c.nom, numero: c.numero, quantite: c.quantite, type: c.type })) form.elements[k].value = v;
    form.elements.valeur.value = String(c.valeur).replace(".", ",");
    form.querySelector("button[type=submit]").textContent = "Enregistrer la modification";
    form.querySelector("[data-action=annuler-carte]").hidden = false;
    $("#det-carte").open = true;
    form.scrollIntoView({ block: "center", behavior: "smooth" });
    form.elements.valeur.focus({ preventScroll: true });
  } else if (action === "annuler-carte") {
    const form = $("#form-carte");
    form.reset();
    form.elements.carte.value = "";
    form.querySelector("button[type=submit]").textContent = "Ajouter la carte";
    bouton.hidden = true;
  } else if (action === "supprimer-carte") {
    const c = cartesDe(etat).find((x) => x.id === bouton.dataset.id);
    if (!c || !confirm(`Retirer « ${c.nom} » de ta collection ?`)) return;
    const nouveau = essayer(() => supprimerCarte(etat, c.id));
    if (nouveau) await enregistrer(nouveau, `🃏 ${c.nom} a quitté la collection.`, bouton);
  } else if (action === "piloter") {
    piloter();
  } else if (action === "conduire") {
    conduire(bouton.dataset.engin);
  } else if (action === "course-amis") {
    courseAmis();
  } else if (action === "voler") {
    voler();
  } else if (action === "monter") {
    chevaucher(bouton.dataset.id);
  } else if (action === "revoir-maire") {
    visiteMaire(false);
  } else if (action === "acquerir-sci") {
    if (!confirm("Marquer ce bien comme acheté ? Il ne sera plus modifiable.")) return;
    const nouveau = essayer(() => marquerAcquise(etat, ouvert, dateAchat()));
    if (nouveau) await enregistrer(nouveau, "🔑 Bien acquis ! Les fenêtres s'allument.", bouton);
  }
});

$("#panneau-fermer").addEventListener("click", () => ouvrir(null));
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
  if (monde.pilote()) quitterBalade();
  else if (!panneau.hidden) ouvrir(null);
  else if (!$("#fiche").hidden) fermerFiche();
  else if (monde.dedans()) quitter();
});

// ------------------------------------------------------------ intérieurs --
// On entre par le bouton « Entrer » du panneau ou d'un double tap. Le bouton
// retour du téléphone (et Échap) fait sortir.
const CLE_ASTUCE = "money-g:astuce-entrer";
const astuceVue = () => {
  try {
    return localStorage.getItem(CLE_ASTUCE) === "1";
  } catch {
    return true;
  }
};

// Ce que la pièce montre ; la pièce n'est reconstruite que si cela change.
function ctxInterieur(id, niveaux = calculer().niveaux) {
  const niveau = niveaux[id].niveau;
  const contenu = id === "bourse" ? contenuBourse(instantane, { niveau })
    : id === "mairie" ? contenuMairie(instantane, etat, { niveau, date: dateAchat() })
    : id === "cinema" ? contenuCinema(instantane, { niveau })
    : id === "bar" ? contenuBar(instantane, { niveau })
    : contenuMaison(instantane, etat, { niveau });
  return {
    contenu,
    materiau: materiauActuel(etat?.journal ?? [], id),
    noel: saisonDe(dateAchat(), SAISON_FORCEE).noel,
  };
}

// Les occupants : le maire garde ses phrases de l'île ; le courtier, le projectionniste
// et le barman parlent de leurs données.
function phraseInterieur(id) {
  const heure = heureActuelle();
  if (id === "occupant:maire") return phraseDuMaire(ctxPhrases());
  if (id === "occupant:courtier") return phraseCourtier(instantane, { heure, graine: tour++ });
  if (id === "occupant:projectionniste") return phraseProjectionniste(instantane, { heure, graine: tour++ });
  if (id === "occupant:barman") return phraseBarman(instantane, { heure, graine: tour++ });
  return phraseOccupant(id, { instantane, etat, heure, graine: tour++ });
}

async function entrer(id) {
  if (!instantane || monde.dedans()) return;
  const acces = accesInterieur(id, calculer().niveaux[id].niveau);
  if (!acces.ouvert) {
    notifier(acces.raison === "niveau" ? `🔒 ${BATIMENTS[id].nom} : intérieur au niveau 1` : `🚧 ${BATIMENTS[id].nom} : intérieur en construction`);
    return;
  }
  ouvrir(null);
  fermerFiche();
  try {
    localStorage.setItem(CLE_ASTUCE, "1");
  } catch {
    // stockage indisponible : l'astuce restera affichée
  }
  if (!(await monde.entrer(id, ctxInterieur(id)))) return;
  document.body.classList.add("dedans");
  $("#barre-interieur").hidden = false;
  history.pushState({ interieur: id }, "");
  clic();
}

async function sortir() {
  ouvrir(null);
  fermerFiche();
  const fait = await monde.sortir();
  sortieDemandee = false;
  if (!fait) return;
  document.body.classList.remove("dedans");
  $("#barre-interieur").hidden = true;
}

// Sortir passe par l'historique, pour que le bouton retour reste cohérent.
// Une seule demande à la fois : deux Échap rapides ne doivent pas quitter la page.
let sortieDemandee = false;
function quitter() {
  if (sortieDemandee || !monde.dedans()) return;
  sortieDemandee = true;
  if (history.state?.interieur) history.back();
  else sortir();
}
window.addEventListener("popstate", () => {
  if (monde.dedans()) sortir();
  else if (monde.pilote()) debarquer();
});
$("#sortir").addEventListener("click", quitter);
$("#interieur-panneau").addEventListener("click", () => ouvrir(ouvert ? null : monde.dedans()));
$("#panneau-corps").addEventListener("click", (e) => {
  const bouton = e.target.closest("[data-action='entrer']");
  if (bouton) entrer(bouton.dataset.batiment);
});

function montrerFiche(fiche) {
  ouvrir(null);
  monde.taire();
  $("#fiche-titre").textContent = "";
  poserTexte($("#fiche-titre"), fiche.titre);
  $("#fiche-lignes").replaceChildren(...fiche.lignes.map((l) => poserTexte(document.createElement("li"), l)));
  $("#fiche").hidden = false;
}
function fermerFiche() {
  $("#fiche").hidden = true;
}
$("#fiche-fermer").addEventListener("click", fermerFiche);

$("#rot-g").addEventListener("click", () => monde.tourner(-1));
$("#rot-d").addEventListener("click", () => monde.tourner(1));

$("#bouton-deco").addEventListener("click", () => ouvrir(ouvert === "deco" ? null : "deco"));

// --------------------------------------------------------------- jet ski --
// Balade libre : on tient un côté de l'écran pour tourner (les deux pour
// freiner), le bouton ⤴ fait sauter, et une vrille en l'air. Au clavier :
// flèches, Espace. Le retour au ponton passe par l'historique, comme la sortie
// d'un bâtiment.
const touches = { gauche: false, droite: false, frein: false, gaz: false, boost: false, monte: false };
let doigtBoost = false; // le bouton 🚀 tenu
let doigtSaut = false; // le bouton ⤴ tenu (l'avion monte tant qu'on le tient)
const doigts = new Map(); // doigt → "gauche" | "droite"
let appuiSaut = false;
let appuiEjecter = false; // 🪂 ou E : un appui
let appuiArme = false; // l'arme (circuit souterrain) : bouton, E, F ou clic gauche
let appuiEsquive = 0; // l'esquive (arène) : +1 à gauche (A, ⟲), -1 à droite (E, ⟳)
let mireSouris = 0; // la souris qui bouge dans la lunette du sniper (rad)
// En voiture et en jet ski, on accélère avec ↑ ou Z. Sur un écran tactile
// (dernier geste au doigt), ils avancent seuls : les deux moitiés servent déjà à tourner.
let tactile = window.matchMedia?.("(pointer: coarse)").matches ?? false;
let recordBalade = 0; // le record de toujours, pour annoncer un nouveau
let minuterieHud = null;
let minuterieMsg = null;

function lireCommandes() {
  const cotes = [...doigts.values()];
  const g = touches.gauche || cotes.includes("gauche");
  const d = touches.droite || cotes.includes("droite");
  const deuxCotes = cotes.includes("gauche") && cotes.includes("droite");
  const c = {
    gauche: g && !deuxCotes, droite: d && !deuxCotes, frein: touches.frein || deuxCotes, saut: appuiSaut,
    gaz: touches.gaz || tactile, boost: touches.boost || doigtBoost, monte: touches.monte || doigtSaut,
    ejecter: appuiEjecter, arme: appuiArme, mire: mireSouris, esquive: appuiEsquive,
  };
  mireSouris = 0;
  appuiEsquive = 0;
  appuiSaut = false;
  appuiEjecter = false;
  appuiArme = false;
  if (c.gauche || c.droite) $("#pilotage-aide").classList.add("vue");
  return c;
}

// Les points d'un saut réussi, en grand.
let minuteriePoints = null;
function montrerPoints(e) {
  const b = bullePoints(e);
  if (!b) return;
  const m = $("#pilotage-points");
  m.querySelector("b").textContent = b.points;
  m.querySelector("span").textContent = b.detail;
  m.hidden = false;
  m.classList.remove("pop");
  void m.offsetWidth; // rejoue l'animation
  m.classList.add("pop");
  clearTimeout(minuteriePoints);
  minuteriePoints = setTimeout(() => {
    m.hidden = true;
  }, 1700);
}

function annoncer(texte) {
  const m = $("#pilotage-msg");
  poserTexte(m, texte);
  m.hidden = false;
  m.classList.remove("pop");
  void m.offsetWidth; // rejoue l'animation
  m.classList.add("pop");
  clearTimeout(minuterieMsg);
  minuterieMsg = setTimeout(() => {
    m.hidden = true;
  }, 1800);
}

let montee = null; // la carte dont on monte la créature

function majHud() {
  const s = monde.etatPilote();
  if (!s) return;
  // 🪂 : seulement aux commandes (pas déjà sous la voile, ni l'avion au sol).
  document.body.classList.toggle("parachute", !!s.parachute || (monde.pilote() === "avion" && s.phase !== "vol"));
  if (monde.pilote() === "monture") {
    $("#pilotage-hud").textContent = `🐾 ${montee?.nom ?? ""} · ${Math.round(s.v * 6)} km/h`;
    return;
  }
  if (monde.pilote() === "avion") {
    majJauge(s);
    if (s.parachute) {
      const p = s.parachute;
      regimeAvion(0, false, true);
      ambianceVehicule({ vent: 0.45 });
      $("#pilotage-hud").textContent = `🪂 ${Math.max(0, Math.round(p.y - solSous(p.x, p.z)))} m · ${Math.round(p.v * 6)} km/h`;
      return;
    }
    regimeAvion(s.v, s.phase === "vol" && s.tangage > 0.1);
    ambianceVehicule({ vent: s.phase === "vol" ? Math.min(0.6, s.v / 60) + (s.booste ? 0.2 : 0) : 0 });
    const kmh = `${Math.round(s.v * 6)} km/h`;
    const poses = s.poses > 0 ? ` · 🛬 ${s.poses}` : "";
    const c = volLibre ? monde.vol.combat() : null;
    const armes = c ? ` · 🚀 ${c.pret ? "prêt" : `${Math.ceil(c.recharge)} s`}${c.surchauffe ? " · 🔫 🔥" : c.tire ? " · 🔫 ●" : ""}` : "";
    majArmeVol(c, s);
    $("#pilotage-hud").textContent = s.phase === "vol"
      ? `✈️ ${kmh} · ↥ ${Math.max(0, Math.round(s.y - solSous(s.x, s.z)))} m${c ? armes : ` · ⏱ ${chrono(s.tVol)}${poses}`}`
      : `✈️ ${kmh} · au sol${poses}`;
    return;
  }
  if (monde.pilote() === "arene") {
    const vie = Math.max(0, Math.round(s.vie));
    const enVie = `🚗 ${s.vivants}/${s.total} en vie`;
    $("#pilotage-hud").textContent = s.ko ? `💥 KO · ${enVie}` : `❤️ ${vie} · ${Math.round(Math.max(0, s.v) * 6)} km/h · ${enVie} · ⏱ ${chrono(s.temps)}`;
    majJauge({ reserve: s.reserve, booste: s.booste });
    regimeVoiture(s.ko ? 0 : s.v, s.enLair, s.booste, s.engin);
    ambianceVehicule({ vent: s.enLair ? 0.5 : Math.max(0, (s.v - 20) / 10) * 0.4 });
    return;
  }
  if (monde.pilote() === "course") {
    const compte = monde.course.compte();
    const record = course?.record ? ` · 🏆 ${chrono(course.record.temps)}` : "";
    const temps = s.fini !== null ? s.fini : s.temps;
    const place = amis?.enCourse || course?.mode === "bagarre" ? ` · 🏁 ${placeDansCourse()}` : "";
    // En avion, avec les armes : le missile qui se recharge, les mitrailleuses.
    const vol = s.avion && s.fini === null && monde.course.armes()
      ? ` · 🚀 ${s.arme === "missile" ? "prêt" : `${Math.ceil(s.recharge ?? 0)} s`}${s.surchauffe ? " · 🔫 🔥" : s.tire ? " · 🔫 ●" : ""}`
      : "";
    $("#pilotage-hud").textContent = `${Math.round(Math.max(0, s.v) * 3.6)} km/h · ⏱ ${compte > 0 ? "0:00,0" : chrono(temps)}${amis || course?.mode === "bagarre" ? place : record}${vol}`;
    majArme(s);
    majViseur(s);
    majJauge({ reserve: s.boost, booste: s.booste || s.pad > 0 });
    regimeVoiture(s.v, s.enLair || !!s.boucle, s.booste || s.pad > 0, s.engin);
    ambianceVehicule({ vent: s.enLair ? Math.min(1, 0.35 + s.tAir * 0.5) : Math.max(0, (s.v - 24) / 10) * 0.4 });
    return;
  }
  if (monde.pilote() === "voiture" && s.parachute) {
    const p = s.parachute;
    ambianceVehicule({ vent: 0.45 });
    $("#pilotage-hud").textContent = `🪂 ${Math.max(0, Math.round(p.y - solSous(p.x, p.z)))} m · ${Math.round(p.v * 6)} km/h`;
    return;
  }
  if (monde.pilote() === "voiture") {
    const t = s.tour;
    const enCours = t.depart !== null ? ` · ⏱ ${chrono(monde.temps() - t.depart)}` : "";
    const meilleur = recordCircuit > 0 ? ` · 🏆 ${chrono(recordCircuit)}` : "";
    const turbo = s.turbo > 0 ? " · 🚀" : "";
    $("#pilotage-hud").textContent = `${Math.round(Math.abs(s.v) * 6)} km/h${enCours}${meilleur}${turbo}`;
    majJauge(s);
    regimeVoiture(s.v, s.enLair, s.booste || s.turbo > 0, s.engin);
    const derape = !s.enLair && (s.sol === "piste" || s.sol === "route") && Math.abs(s.glisse ?? 0) > 0.14 && s.v > 6;
    ambianceVehicule({
      vent: s.enLair ? Math.min(1, 0.35 + s.tAir * 0.6) : Math.max(0, (Math.abs(s.v) - 20) / 10) * 0.4,
      crisse: derape ? Math.min(1, Math.abs(s.glisse) * 2.5) : 0,
    });
    return;
  }
  majJauge(s);
  regimeJetski(s.v, s.enLair);
  ambianceVehicule({ vent: s.enLair ? Math.min(1, 0.35 + s.tAir * 0.6) : 0 });
  const record = recordBalade > 0 ? ` · 🏆 ${String(recordBalade).replace(".", ",")} s` : "";
  $("#pilotage-hud").textContent = `${Math.round(s.v * 6)} km/h · 🦘 ${s.sauts}${record}`;
}

// Le bouton de l'arme : l'icône de celle qu'on tient (et les coups de nitro).
let armeMontree = null;
// En vol libre : le missile, prêt ou en recharge.
function majArmeVol(c, s) {
  const b = $("#pilotage-arme");
  b.hidden = !c || s.phase !== "vol";
  if (b.hidden) return;
  const cle = `vol:${c.pret}`;
  if (cle === armeMontree) return;
  armeMontree = cle;
  b.querySelector("span").textContent = "🚀";
  b.querySelector("small").textContent = "";
  b.classList.toggle("vide", !c.pret);
  b.setAttribute("aria-label", c.pret ? "Tirer un missile" : "Missile en recharge");
  if (c.pret) {
    b.classList.remove("pret");
    void b.offsetWidth;
    b.classList.add("pret");
  }
}
function majArme(s) {
  const b = $("#pilotage-arme");
  b.hidden = !monde.course.armes();
  if (b.hidden) return;
  const a = s.arme ? ARMES[s.arme] : null;
  const cle = `${s.arme}:${s.nitro}`;
  if (cle === armeMontree) return;
  armeMontree = cle;
  b.querySelector("span").textContent = a ? a.icone : "·";
  b.querySelector("small").textContent = s.arme === "nitro" ? String(s.nitro) : "";
  b.classList.toggle("vide", !a);
  b.setAttribute("aria-label", a ? `Utiliser : ${a.nom}` : "Arme (aucune)");
  if (a) {
    b.classList.remove("pret");
    void b.offsetWidth;
    b.classList.add("pret");
  }
}

// La lunette du sniper : visible tant qu'on vise ; rouge quand une voiture
// est dans la mire ; la barre dit le temps qui reste.
function majViseur(s) {
  const v = $("#viseur");
  const vise = !!s.viseur && !s.boucle && !s.tube;
  if (v.hidden === vise) v.hidden = !vise;
  $("#pilotage-arme").classList.toggle("visee", !!s.viseur);
  if (!vise) return;
  v.classList.toggle("accroche", !!s.viseur.cible);
  v.querySelector(".viseur-temps i").style.transform = `scaleX(${s.viseur.reste / REGLES.sniper.visee})`;
  const nom = s.viseur.cible ? nomCible(s.viseur.cible) : null;
  const aide = nom ? `🎯 ${nom} dans la mire : tire !` : tactile ? "◀ ▶ pour viser · 🎯 pour tirer" : "Souris ou ← → pour viser · clic gauche pour tirer";
  const p = v.querySelector(".viseur-aide");
  if (p.textContent !== aide) p.textContent = aide;
}
function nomCible(id) {
  const rb = monde.course.robots().find((r) => r.id === id);
  if (rb) return rb.nom;
  return amis?.presents.get(id)?.nom ?? "Quelqu'un";
}

// La jauge du boost : pleine, elle tient 2,5 s ; vide, elle se recharge en 6 s.
function majJauge(s) {
  const jauge = $("#pilotage-boost");
  const r = Math.round((s.reserve ?? 1) * 100);
  jauge.style.setProperty("--reserve", `${r}%`);
  jauge.classList.toggle("actif", !!s.booste);
  jauge.classList.toggle("vide", r < 15 && !s.booste);
}

function surEvenementBalade(e) {
  if (e.type === "boost") {
    clic();
    return;
  }
  if (e.type === "atterrissage" || e.type === "plouf") {
    const record = e.type === "atterrissage" && e.duree > recordBalade;
    if (record) recordBalade = e.duree;
    const texte = messageSaut({ ...e, record });
    if (texte) annoncer(texte);
    plouf(e.type === "plouf" ? 1.4 : 0.5 + Math.min(1, e.duree));
    montrerPoints(e);
    if (e.combo >= 2) notesCombo(e.combo);
  } else if (e.type === "bosse" || e.type === "mega") {
    envol(e.type === "mega" ? 1 : 0.5);
  } else if (e.type === "choc") {
    plouf(0.4);
  }
}

// Les tours du circuit : le record de toujours, pour annoncer un nouveau.
let recordCircuit = 0;
function surEvenementVoiture(e) {
  if (e.type === "atterrissage" || e.type === "rate") {
    const texte = messageSaut(e, "😅 Figure pas finie, pas de turbo");
    const turbo = e.total > 0 ? " · 🚀 Turbo !" : "";
    if (texte || turbo) annoncer(`${texte ?? "Bien retombé"}${turbo}`);
    reception(Math.min(1, (e.duree ?? 0) / 1.5));
    montrerPoints(e);
    if (e.combo >= 2) notesCombo(e.combo);
  } else if (["bosse", "mega", "envol", "secret", "sortie"].includes(e.type) && e.vy > 5) {
    envol(e.type === "mega" || e.type === "secret" || e.type === "sortie" ? 1 : 0.5);
    if (e.type === "secret") annoncer("🤫 Le tremplin secret ! Tiens bon…");
  } else if (e.type === "ejection") {
    annoncer(e.volontaire ? "🪂 Siège éjectable ! Tourne pour viser où te poser" : "🪂 Éjecté ! Tourne à gauche ou à droite, vise une île");
    plouf(0.5);
  } else if (e.type === "voile") clic();
  else if (e.type === "atterri" && e.ile === "trou") {
    annoncer("🕳️ Dans le trou !");
    plouf(0.4);
    tomberDansLeTrou();
  } else if (e.type === "atterri") {
    const s = `${String(e.duree).replace(".", ",")} s de vol`;
    const ile = { circuit: "l'île du circuit", secrete: "l'île secrète", village: "ton village" }[e.ile];
    if (e.ile) annoncer(`🪂 Posé sur ${ile} · ${s} · la voiture est là`);
    else annoncer("💦 Plouf ! Retour à la maison");
    plouf(e.ile ? 0.3 : 1.4);
  } else if (e.type === "depart") annoncer("🚦 C'est parti ! Le chrono tourne");
  else if (e.type === "tour") {
    const record = recordCircuit === 0 || e.duree < recordCircuit;
    if (record) recordCircuit = e.duree;
    annoncer(`🏁 Tour ${e.tours} : ${chrono(e.duree)}${record ? " · 🏆 record !" : ""}`);
    jingle();
  } else if (e.type === "secret") annoncer("🤫 Le tremplin secret ! Tiens bon…");
  else if (e.type === "plouf") {
    annoncer("💦 Plouf ! Trop court : prends-le à fond avec le boost 🚀 · retour au garage");
    plouf(1.4);
  } else if (e.type === "decouverte") {
    annoncer("🗺️ Île secrète découverte !");
    jingle();
  } else if (e.type === "tunnel") {
    // Le tunnel est instantané : un fondu au noir le fait sentir.
    const f = $("#fondu");
    f.classList.add("actif");
    setTimeout(() => f.classList.remove("actif"), 220);
    monde.secret({ tunnel: true });
    annoncer(e.vers === "circuit"
      ? (e.premier ? "🕳️ Un tunnel sous la mer ! La porte près de la brèche est ouverte" : "🕳️ Retour près de la brèche")
      : "🕳️ Le tunnel : direction l'île secrète");
  } else if (e.type === "hangar") {
    if (avionAchete()) basculerAvion();
    else annoncer("🛩️ Un hangar vide… L'avion s'achète à la boutique 🌸 (3 000 🪙)");
  } else if (e.type === "turbo" || e.type === "boost") clic();
  else if (e.type === "choc") plouf(0.3);
}

// ----------------------------------------------------------------- avion --
const avionAchete = () => !!etat && decosPosees(etat.journal).has("avion");
// Ce qui débloque des objets de la boutique.
const debloque = () => ({ secret: validerJeux(etat?.jeux).secret.decouverte });

let recordVol = 0; // le plus long vol de toujours, pour annoncer un nouveau
function surEvenementAvion(e) {
  if (e.type === "decollage") {
    annoncer(e.auto ? "✈️ Bout de piste : il décolle tout seul !" : "✈️ Décollage !");
    clic();
  } else if (e.type === "aide") annoncer("🛬 Dans l'axe : l'aide te pose, laisse-toi guider");
  else if (e.type === "pose") {
    const record = e.duree > recordVol;
    if (record) recordVol = e.duree;
    const ou = e.surPiste ? "sur la piste" : "dans l'herbe";
    annoncer(`🛬 Posé ${ou} · ${chrono(e.duree)} de vol${record ? " · 🏆 record !" : ""} · ⤴ pour repartir`);
    jingle();
  } else if (e.type === "relance") clic();
  else if (e.type === "limite") annoncer("↩️ Trop loin des îles : demi-tour");
  else if (e.type === "crash" && e.raison === "abattu") plouf(0.8);
  else if (e.type === "crash") {
    const pourquoi = { eau: "dans l'eau", relief: "contre le relief", batiment: "contre un bâtiment", dur: "atterrissage trop dur" }[e.raison] ?? "";
    if (e.raison === "ejection") annoncer("🪂 Siège éjectable ! L'avion pique, toi tu planes · vise une île");
    else annoncer(`💥 Crash ${pourquoi} ! Éjection 🪂 · tourne pour viser une île`);
    plouf(1.2);
  } else if (e.type === "voile") clic();
  else if (e.type === "fin" && volLibre) {
    // En vol libre, on ne rentre pas au village : on repart de la piste.
    annoncer(e.ile ? "🪂 Posé · retour sur la piste ✈️" : "💦 Plouf ! Retour sur la piste ✈️");
    plouf(e.ile ? 0.3 : 1.4);
    setTimeout(() => {
      if (volLibre && monde.pilote() === "avion") monde.relancerVol();
    }, 1500);
  } else if (e.type === "fin") {
    annoncer(e.ile ? "🪂 Posé · fin du vol, l'avion retourne au hangar" : "💦 Plouf ! Fin du vol, retour au village");
    plouf(e.ile ? 0.3 : 1.4);
    setTimeout(quitterBalade, 1800);
  } else if (e.type === "boost") clic();
  else if (e.type === "choc") plouf(0.3);
  else if (e.type === "vol-arme") {
    if (!volLibre?.missileVu) annoncer(`🚀 Missile prêt ! ${tactile ? "Bouton rouge" : "F ou clic gauche"} pour tirer`);
    if (volLibre) volLibre.missileVu = true;
    clic();
  } else if (e.type === "vol-tir") {
    envol(0.4);
    if (amis && volLibre?.mode === "amis") amis.canal.envoyer("tirvol", { id: amis.moi.id, partie: amis.partie, ...e.tir });
  } else if (e.type === "vol-surchauffe") annoncer("🔥 Mitrailleuses en surchauffe : 5 s pour refroidir");
  else if (e.type === "vol-abattu") {
    const nom = e.par && amis?.presents.get(e.par)?.nom;
    annoncer(`💥 Abattu${nom ? ` par ${nom}` : ""} ! Éjection 🪂 · posé, tu repars de la piste`);
    reception(1);
    if (amis && volLibre?.mode === "amis") amis.canal.envoyer("boumvol", { id: amis.moi.id, partie: amis.partie, pid: e.pid ?? null, par: e.par ?? null });
  }
}

async function voler({ remplacer = false } = {}) {
  if (!avionAchete() || monde.dedans() || monde.pilote()) return;
  ouvrir(null);
  fermerFiche();
  recordVol = validerJeux(etat.jeux).avion.plusLong;
  if (!(await monde.piloter("avion", { commandes: lireCommandes, surEvenement: surEvenementAvion }))) return;
  moteurAvion(true);
  montrerPilotage("avion", { remplacer });
}

// En voiture, entrer dans le hangar : on range la voiture et on prend l'avion.
let bascule = false;
async function basculerAvion() {
  if (bascule) return;
  bascule = true;
  await debarquer({ suite: "avion" });
  await voler({ remplacer: true });
  bascule = false;
}

// Les commandes sont les mêmes pour tous les engins ; seuls les mots changent.
const MOTS_PILOTAGE = {
  jetski: { quitter: "⚓ Ponton", bouton: "⤴", boost: true, aide: "↑ ou Z accélère (au doigt, il avance seul) · un côté pour tourner · lâche le guidon face à un tremplin, tu y vas tout droit · ⤴ saut, puis figures · 🚀 boost", clavier: " · ← → · Espace saut · Maj" },
  monture: { quitter: "🏠 Enclos", bouton: "⤴", aide: "Maintiens à gauche ou à droite pour tourner · les deux pour t'arrêter · ⤴ pour sauter" },
  avion: { quitter: "🏠 Village", bouton: "⤴", boost: true, ejecter: true, aide: "Il roule tout seul · ⤴ tenu : décoller, puis monter · un côté pour virer · les deux pour descendre · lâche, il se remet à plat · pose-toi bas, dans l'axe de la piste", clavier: " · ← → · ↑ ou Espace monte · ↓ descend · Maj · E éjection" },
  course: { quitter: "⬆️ Surface", bouton: "⤴", boost: true, aide: "↑ ou Z accélère (au doigt, il avance seul) · un côté pour tourner, les deux pour freiner et déraper · 🚀 boost, même en l'air · ⤴ au sol = un saut ; en l'air = un salto : réussi, il recharge le boost · dans un tube, tiens un côté pour en faire le tour · au portail 🌊, tu passes en jet ski : vagues à prendre à fond, geysers, slalom, méga-saut, et un passage secret dans la cascade · l'anneau de feu 🔥 te change en avion : un côté pour virer, ⤴ monte, ↓ descend, les anneaux dorés rechargent le boost · l'arrivée : en haut de la cheminée du volcan (← → pour tourner autour des rochers) ; tu en jaillis en vol libre au-dessus des îles · en bagarre, les caisses donnent une arme (bouton rouge) ; en avion, missile toutes les 5 s et mitrailleuses automatiques", clavier: " · ← → · Espace salto / monte · ↓ descend · Maj boost · clic gauche ou E : arme" },
  arene: { quitter: "⬆️ Surface", bouton: "⤴", boost: true, aide: "↑ ou Z accélère (au doigt, il avance seul) · un côté pour tourner, les deux pour freiner · ⤴ saute (par-dessus une toupie !) · ⟲ ⟳ esquive en tonneau : les chocs ne font presque rien · 🚀 boost · tamponne de l'avant ; pris sur le flanc, ça fait mal · les grilles qui clignotent en rouge vont jaillir · les tremplins des ponts lancent dans les tunnels : on ressort en face · le dernier en vie gagne", clavier: " · ← → · Espace saut · A / E esquive · Maj boost" },
  voiture: { quitter: "🏠 Garage", bouton: "⤴", boost: true, ejecter: true, aide: "↑ ou Z accélère (au doigt, elle avance seule) · 🚀 boost · un côté pour tourner, les deux pour freiner · glisse sur les talus · ⤴ saut et figures · 🪂 siège éjectable", clavier: " · ← → Espace · Maj · E éjection" },
};
// Après la course, au-dessus des îles : le vol libre, avec les armes.
const MOTS_VOL_LIBRE = {
  quitter: "🏠 Village", bouton: "⤴", boost: true, ejecter: true,
  aide: "Vol libre · ⤴ tenu monte · un côté pour virer · les deux pour descendre · 🚀 missile (bouton rouge) ; les mitrailleuses tirent seules sur l'avion dans ton nez · abattu, tu t'éjectes : posé, tu repars de la piste",
  clavier: " · ← → · Espace monte · ↓ descend · Maj · F ou clic : missile · E éjection",
};
function montrerPilotage(type, { remplacer = false, mots: autresMots = null } = {}) {
  const mots = autresMots ?? MOTS_PILOTAGE[type];
  document.body.classList.add("pilote");
  $("#pilotage").hidden = false;
  $("#pilotage").dataset.engin = type;
  $("#pilotage-quitter").textContent = mots.quitter;
  $("#pilotage-saut").textContent = mots.bouton;
  $("#pilotage-saut").setAttribute("aria-label", type === "avion" ? "Monter" : "Sauter");
  $("#pilotage-saut").classList.remove("vide");
  $("#pilotage-boost").hidden = !mots.boost;
  $("#pilotage-ejecter").hidden = !mots.ejecter;
  $("#pilotage-arme").hidden = true;
  for (const b of ["#pilotage-esquive-g", "#pilotage-esquive-d"]) $(b).hidden = type !== "arene";
  $("#pilotage-aide").firstChild.textContent = mots.aide;
  $("#pilotage-aide .clavier").textContent = mots.clavier ?? " · ← → Espace · Maj";
  $("#pilotage-aide").classList.remove("vue");
  if (remplacer) history.replaceState({ pilote: type }, "");
  else history.pushState({ pilote: type }, "");
  majHud();
  minuterieHud = setInterval(majHud, 150);
  clic();
}

async function piloter() {
  if (!etat || !decosPosees(etat.journal).has("jetski") || monde.dedans() || monde.pilote()) return;
  ouvrir(null);
  fermerFiche();
  recordBalade = validerJeux(etat.jeux).jetski.record;
  if (!(await monde.piloter("jetski", { commandes: lireCommandes, surEvenement: surEvenementBalade }))) return;
  moteurJetski(true);
  montrerPilotage("jetski");
}

// Conduire sa voiture, du garage jusqu'au circuit.
// `type` : voiture (déclarée au garage), moto, scooter ou kart (gratuits).
async function conduire(type = "voiture") {
  const v = voitureDe(etat);
  if (!ENGINS[type] || (type === "voiture" && !v) || monde.dedans() || monde.pilote()) return;
  ouvrir(null);
  fermerFiche();
  recordCircuit = validerJeux(etat.jeux).circuit.tour;
  const modele = v ? modeleVoiture(v.valeur).id : "citadine";
  modeleConduit = modele;
  const secret = validerJeux(etat.jeux).secret;
  if (!(await monde.piloter("voiture", { modele, engin: type, secret, commandes: lireCommandes, surEvenement: surEvenementVoiture }))) return;
  moteurJetski(true); // le même petit moteur, réglé pour la voiture
  montrerPilotage("voiture");
  if (ENGINS[type].deuxRoues) {
    const aide = $("#pilotage-aide").firstChild;
    aide.textContent = aide.textContent.replace("🚀 boost", "🚀 boost sur la roue arrière");
  }
}

// ------------------------------------------------- circuit souterrain --
// Sous l'île du circuit : on y tombe en parachute par le trou du milieu, avec
// l'engin qu'on conduisait. Seul, on court contre le fantôme de son meilleur
// temps (gardé dans ce navigateur) ; jamais de 🪙 ni de 🎟️.
let modeleConduit = "citadine";
// (« -2 » : la piste a gagné le canal du jet ski ; les anciens temps ne se comparent plus.)
const CLE_FANTOME = "money-g:souterrain-4";
function recordSouterrain() {
  try {
    const r = JSON.parse(localStorage.getItem(CLE_FANTOME));
    return Number.isFinite(r?.temps) && Array.isArray(r.poses) ? r : null;
  } catch {
    return null;
  }
}
let course = null; // { engin, modele, record }

async function allerSousTerre({ engin = "voiture", modele = "citadine", remplacer = false } = {}) {
  const record = recordSouterrain();
  course = { engin, modele, record, mode: null };
  const ok = await monde.piloter("course", {
    engin, modele, rang: 0, fantome: null, compte: Infinity,
    commandes: lireCommandes, surEvenement: surEvenementCourse,
  });
  if (!ok) return;
  moteurJetski(true);
  montrerPilotage("course", { remplacer });
  carteModes();
}

// Seul en bas : contre-la-montre (contre son fantôme) ou bagarre (trois
// robots, des caisses d'armes). L'engin se choisit ici aussi.
function carteModes() {
  const record = course.record;
  montrerCarteCourse("🕳️ Le circuit souterrain", [
    ...champ("Engin", choixEnginSolo()),
    record ? `🏆 Ton record : ${chrono(record.temps)}` : "Premier passage : ton temps fera un fantôme à battre.",
  ], [
    { texte: "⏱ Contre-la-montre", action: () => lancerSolo("chrono") },
    { texte: "💥 Bagarre", action: () => lancerSolo("bagarre") },
    { texte: "🌋 Arène", action: () => allerArene({ engin: course.engin, modele: course.modele }) },
  ]);
}

function choixEnginSolo(apres = null) {
  return boutonsEngins(course.engin, course.modele, (e, m) => {
    course.engin = e;
    course.modele = m;
    if (apres) apres(e);
    else monde.course.relancer({ engin: e, modele: m, rang: 0, compte: Infinity, fantome: null, armes: false, robots: 0 });
  });
}

function lancerSolo(mode) {
  cacherCarteCourse();
  clearInterval(minuterieBagarre);
  course.mode = mode;
  course.fini = null;
  armeMontree = null;
  const r = course.record;
  if (mode === "bagarre") {
    monde.course.relancer({ engin: course.engin, modele: course.modele, rang: 2, compte: 3, fantome: null, armes: true, robots: 3, moiId: "moi" });
    annoncer("💥 Bagarre : passe dans les caisses pour ramasser des armes");
  } else {
    monde.course.relancer({ engin: course.engin, modele: course.modele, rang: 0, compte: 3, fantome: r ? { poses: r.poses } : null, armes: false, robots: 0 });
    annoncer(r ? `⏱ Bats ton fantôme : ${chrono(r.temps)}` : "⏱ Contre-la-montre !");
  }
}

// Tombé dans le trou en parachute : l'engin qu'on conduisait nous suit en bas.
async function tomberDansLeTrou() {
  const s = monde.etatPilote();
  const engin = s?.engin ?? "voiture";
  clearInterval(minuterieHud);
  const bilan = await monde.debarquer();
  // Les tours faits avant de sauter comptent.
  const fait = bilan && noterCircuit(etat, bilan, validerJeux);
  if (fait) enregistrer(fait);
  await allerSousTerre({ engin, modele: modeleConduit, remplacer: true });
}

// Au sommet de la cheminée, la ligne d'arrivée : on jaillit du cratère de
// l'île secrète, sans coupure (un éclair de soleil), en vol libre au-dessus
// des îles. Le temps compte ; le classement se complète en vol.
function arriverAuSommet(temps) {
  if (monde.pilote() !== "course" || volLibre) return;
  jingle();
  let mode = "seul";
  let lignes = null;
  let note = "";
  if (amis) {
    mode = "amis";
    amis.fini = temps;
  } else if (course?.mode === "bagarre") {
    mode = "bagarre";
    lignes = classementBagarre(temps);
  } else if (course) {
    mode = "chrono";
    note = noterChrono(temps);
  }
  volLibre = { mode, temps, lignes, note, replie: false, signature: null, compte: 0, minuterieRevanche: null, missileVu: false };
  sortirDuVolcan(temps);
}

// Contre-la-montre : le meilleur temps devient le fantôme.
function noterChrono(temps) {
  const record = course.record;
  const meilleur = !record || temps < record.temps;
  if (meilleur) {
    const nouveau = { temps, poses: monde.course.poses(), engin: course.engin, date: new Date().toISOString().slice(0, 10) };
    try {
      localStorage.setItem(CLE_FANTOME, JSON.stringify(nouveau));
    } catch {
      // Pas de place : tant pis pour le fantôme.
    }
    course.record = nouveau;
  }
  if (meilleur) return record ? `🏆 Nouveau record ! (avant : ${chrono(record.temps)})` : "🏆 Premier temps : ton fantôme t'attendra";
  return `🏆 Record : ${chrono(record.temps)} (+${chrono(temps - record.temps).replace(/^0:/, "")})`;
}

// En bagarre, les robots pas encore arrivés : leur temps estimé (ils
// disparaissent avec la caverne).
function classementBagarre(temps) {
  const etats = monde.course.etatsRobots();
  const tous = [
    { id: "moi", nom: "Toi", fini: temps, rang: 2, engin: course.engin },
    ...monde.course.robots().map((r, k) => {
      const estime = r.fini === null;
      return { ...r, nom: `🤖 ${r.nom}`, fini: estime ? temps + tempsRestant(etats[k]) : r.fini, estime };
    }),
  ];
  return classement(tous).map((j, k) => ({ ...j, place: k + 1, droite: `${j.estime ? "≈ " : ""}${chrono(j.fini)}` }));
}

async function sortirDuVolcan(temps) {
  envol(1);
  clearInterval(minuterieHud);
  clearInterval(minuterieBagarre);
  cacherCarteCourse();
  moteurJetski(false);
  recordVol = validerJeux(etat?.jeux).avion.plusLong;
  await monde.relayer("avion", { depart: sortieCratere(), eclair: true, commandes: lireCommandes, surEvenement: surEvenementAvion });
  if (monde.pilote() !== "avion") {
    volLibre = null;
    return;
  }
  monde.vol.armer(true, amis?.moi.id ?? "moi");
  if (amis) monde.vol.teinter(COULEURS_JOUEURS[Math.max(0, amis.joueurs.indexOf(amis.moi.id))]);
  moteurAvion(true);
  montrerPilotage("avion", { remplacer: true, mots: MOTS_VOL_LIBRE });
  montrerVolLibre();
  annoncer(`🌋 Sorti du volcan ! ⏱ ${chrono(temps)} · vol libre`);
}

// ---------------------------------------------------- vol libre --
// Un petit classement repliable, qui se complète à mesure que les autres
// sortent du volcan ; l'engin de la revanche ; l'hôte (seul, on l'est) peut
// relancer, sans obliger personne : sinon on vole tant qu'on veut.
let volLibre = null;
let minuterieVolLibre = null;

function montrerVolLibre() {
  $("#vol-libre").hidden = false;
  clearInterval(minuterieVolLibre);
  minuterieVolLibre = setInterval(majVolLibre, 500);
  majVolLibre();
}
function fermerVolLibre() {
  clearInterval(minuterieVolLibre);
  if (volLibre) clearInterval(volLibre.minuterieRevanche);
  $("#vol-libre").hidden = true;
  volLibre = null;
}
const estHote = () => !amis || salle(amis.presents).hote === amis.moi.id;

function lignesVolLibre() {
  if (volLibre.mode === "amis" && amis) {
    const { joueurs } = salle(amis.presents);
    const noms = new Map(joueurs.map((j) => [j.id, j]));
    const tous = amis.joueurs.map((id) => {
      const p = id === amis.moi.id ? { s: 0, fini: amis.fini } : amis.positions.get(id) ?? { s: 0, fini: null };
      const j = noms.get(id);
      return { id, s: p.s, fini: p.fini, nom: j?.nom ?? "Parti", engin: j?.engin, modele: j?.modele, rang: amis.joueurs.indexOf(id) };
    });
    return classement(tous).map((j, k) => ({ ...j, place: k + 1, droite: j.fini !== null ? chrono(j.fini) : noms.has(j.id) ? "en course…" : "parti" }));
  }
  return volLibre.lignes ?? [{ id: "moi", nom: "Toi", fini: volLibre.temps, rang: 0, engin: course?.engin, modele: course?.modele, place: 1, droite: chrono(volLibre.temps) }];
}

function majVolLibre() {
  if (!volLibre || monde.pilote() !== "avion") return;
  const hote = estHote();
  const lignes = lignesVolLibre();
  const engin = amis ? enginAmis : course?.engin;
  const signature = JSON.stringify([lignes.map((l) => [l.id, l.droite]), hote, volLibre.replie, volLibre.compte, engin, amis ? modeleAmis : course?.modele]);
  if (signature === volLibre.signature) return;
  volLibre.signature = signature;
  const moiId = amis ? amis.moi.id : "moi";
  const place = lignes.findIndex((l) => l.id === moiId) + 1;
  const titre = volLibre.mode === "chrono" || volLibre.mode === "seul"
    ? `🏁 ${chrono(volLibre.temps)}`
    : place === 1 ? `🏆 1er · ${chrono(volLibre.temps)}` : `🏁 ${place}e · ${chrono(volLibre.temps)}`;
  const panneau = $("#vol-libre");
  const entete = document.createElement("button");
  entete.type = "button";
  entete.className = "entete";
  entete.setAttribute("aria-expanded", String(!volLibre.replie));
  entete.textContent = `${titre} ${volLibre.replie ? "▸" : "▾"}`;
  entete.addEventListener("click", () => {
    volLibre.replie = !volLibre.replie;
    majVolLibre();
  });
  const enfants = [entete];
  if (!volLibre.replie) {
    if (volLibre.note) enfants.push(poserTexte(document.createElement("p"), volLibre.note));
    if (volLibre.mode === "amis" || volLibre.mode === "bagarre") enfants.push(listeJoueurs(lignes, moiId));
    const modeleChoisi = amis ? modeleAmis : course?.modele;
    const choix = boutonsEngins(engin, modeleChoisi, (e, m) => {
      if (amis) {
        enginAmis = e;
        choisirModeleAmis(m);
        amis.moi.engin = e;
        amis.moi.modele = m;
        const moi = amis.presents.get(amis.moi.id);
        if (moi) Object.assign(moi, { engin: e, modele: m });
        direSalut();
      } else if (course) Object.assign(course, { engin: e, modele: m });
      majVolLibre();
    });
    enfants.push(...champ(volLibre.mode === "amis" ? "Engin pour la revanche" : "Engin pour rejouer", choix));
    const boutons = document.createElement("div");
    boutons.className = "course-boutons";
    const bouton = (texte, action) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "bouton";
      b.textContent = texte;
      b.addEventListener("click", action);
      boutons.append(b);
      return b;
    };
    if (volLibre.compte > 0) {
      enfants.push(poserTexte(document.createElement("p"), `🔁 Revanche dans ${volLibre.compte}…`));
    } else if (volLibre.mode === "amis") {
      if (hote) bouton("🔁 Revanche", annoncerRevanche);
      else enfants.push(poserTexte(document.createElement("p"), "L'hôte peut relancer une revanche."));
    } else {
      const mode = volLibre.mode === "bagarre" ? "bagarre" : "chrono";
      bouton("🔁 Rejouer", () => rejouerSolo(mode));
      bouton(mode === "bagarre" ? "⏱ Chrono" : "💥 Bagarre", () => rejouerSolo(mode === "bagarre" ? "chrono" : "bagarre"));
    }
    if (boutons.children.length) enfants.push(boutons);
  }
  panneau.classList.toggle("replie", volLibre.replie);
  panneau.replaceChildren(...enfants);
}

// L'hôte annonce la revanche : 5 s, puis tout le monde redescend au départ.
function annoncerRevanche() {
  if (!amis || !volLibre || volLibre.compte > 0 || !estHote()) return;
  amis.canal.envoyer("revanche", { id: amis.moi.id, partie: amis.partie, dans: 5 });
  compterRevanche(5, true);
}
function compterRevanche(n, hote) {
  if (!volLibre) return;
  clearInterval(volLibre.minuterieRevanche);
  volLibre.compte = n;
  annoncer(`🔁 Revanche dans ${n}…`);
  clic();
  volLibre.minuterieRevanche = setInterval(() => {
    if (!volLibre) return;
    volLibre.compte -= 1;
    if (volLibre.compte > 0) {
      annoncer(`🔁 Revanche dans ${volLibre.compte}…`);
      clic();
      majVolLibre();
      return;
    }
    clearInterval(volLibre.minuterieRevanche);
    majVolLibre();
    if (hote && amis) {
      amis.enCourse = false;
      amis.fini = null;
      lancerPartie();
    }
  }, 1000);
  majVolLibre();
}

// Retour au départ de la course (le seul fondu de l'enchaînement).
async function revenirSousTerre() {
  if (monde.pilote() === "course") return true;
  if (monde.pilote() !== "avion" && monde.pilote() !== "arene") return false;
  clearInterval(minuterieHud);
  clearTimeout(arene?.minuterieFin);
  cacherCarteCourse();
  moteurAvion(false);
  ambianceVehicule();
  const rang = amis ? Math.max(0, amis.joueurs.indexOf(amis.moi.id)) : 0;
  const engin = amis ? enginAmis : course?.engin ?? "voiture";
  const modele = amis ? modeleAmis : course?.modele ?? "citadine";
  fermerVolLibre();
  await monde.relayer("course", {
    engin, modele, rang, couleur: COULEURS_JOUEURS[rang], fantome: null, compte: Infinity,
    commandes: lireCommandes, surEvenement: surEvenementCourse,
  });
  if (monde.pilote() !== "course") return false;
  moteurJetski(true);
  montrerPilotage("course", { remplacer: true });
  return true;
}

async function rejouerSolo(mode) {
  if (!course || !(await revenirSousTerre())) return;
  lancerSolo(mode);
}

// ------------------------------------------------------------ l'arène --
// Dans le volcan : des voitures, des toupies, des grilles qui jaillissent ;
// on se tamponne, le dernier en vie gagne. Seul (contre deux robots) ou entre
// amis (chacun simule sa voiture ; l'hôte, les toupies et les grilles).
let arene = null; // { solo, minuterieFin, nomsKo }

async function allerArene({ engin = "voiture", modele = "sportive", joueurs = null, moiId = "moi", hote = true } = {}) {
  cacherCarteCourse();
  clearInterval(minuterieBagarre);
  clearTimeout(arene?.minuterieFin);
  if (!course) course = { engin, modele, record: null, mode: null };
  course.engin = engin;
  course.modele = modele;
  course.mode = "arene";
  arene = { solo: !joueurs, minuterieFin: null };
  const opts = { engin, modele, joueurs, moiId, hote, commandes: lireCommandes, surEvenement: surEvenementArene };
  const avant = monde.pilote();
  if (avant === "arene") {
    monde.arene.demarrer(opts);
  } else {
    const ok = avant ? await monde.relayer("arene", opts) : await monde.piloter("arene", opts);
    if (!ok || monde.pilote() !== "arene") return;
    clearInterval(minuterieHud);
    moteurAvion(false);
    fermerVolLibre();
    moteurJetski(true);
    montrerPilotage("arene", { remplacer: !!avant });
  }
  annoncer("🌋 L'arène : le dernier en vie gagne");
}

function nomArene(id) {
  if (amis) return id === amis.moi.id ? "Toi" : amis.presents.get(id)?.nom ?? "Quelqu'un";
  if (id === "moi") return "Toi";
  return monde.arene.classement().find((j) => j.id === id)?.nom ?? "Un robot";
}

function surEvenementArene(e) {
  const moi = amis ? amis.moi.id : "moi";
  if (e.type === "compte") {
    if (e.n > 0) annoncer(`🚦 ${e.n}`);
    else {
      annoncer("💥 Tamponne-les tous !");
      jingle();
    }
    clic();
  } else if (e.type === "degats") {
    if (e.id === moi) reception(Math.min(1, 0.3 + e.n / 40));
  } else if (e.type === "ko") {
    if (e.id === moi) {
      annoncer(e.par && e.par !== moi ? `💥 KO ! ${nomArene(e.par)} t'a eu` : "💥 KO !");
      reception(1);
    } else if (e.par === moi) {
      annoncer(`🎯 ${nomArene(e.id)} est KO !`);
      jingle();
    } else annoncer(`💥 ${nomArene(e.id)} est KO`);
  } else if (e.type === "fin") {
    clearTimeout(arene?.minuterieFin);
    if (arene) arene.minuterieFin = setTimeout(carteFinArene, 2200);
    annoncer(e.gagnant === moi ? "🏆 Dernier debout !" : e.gagnant ? `🏁 ${nomArene(e.gagnant)} gagne` : "🏁 Fin de la partie");
    if (e.gagnant === moi) jingle();
  } else if (e.type === "ejecte") {
    annoncer("🟧 Éjecté par une grille !");
    envol(0.7);
  } else if (e.type === "tremplin") envol(0.8);
  else if (e.type === "tunnel") {
    annoncer("🌀 Tunnel ! Tu ressors en face");
    clic();
  } else if (e.type === "saut") envol(0.4);
  else if (e.type === "esquive") envol(0.25);
  else if (e.type === "atterrissage") reception(e.force ?? 0.5);
  else if (e.type === "toupie") {
    annoncer("🌀 La toupie ! Saute par-dessus");
    reception(0.8);
  } else if (e.type === "mur") reception((e.force ?? 0.5) * 0.6);
  else if (e.type === "choc") reception(Math.max(0.2, e.force ?? 0.5));
}

function carteFinArene() {
  if (monde.pilote() !== "arene") return;
  const moi = amis ? amis.moi.id : "moi";
  const c = monde.arene.classement();
  const liste = listeJoueurs(c.map((j, i) => ({
    ...j, place: i + 1, nom: j.id === moi && !amis ? "Toi" : amis ? amis.presents.get(j.id)?.nom ?? j.nom ?? "?" : j.nom ?? "?",
    droite: j.ko ? "KO" : "🏆",
  })), moi);
  const s = monde.etatPilote();
  const lignes = [liste, s ? `⏱ ${chrono(s.temps)}` : ""];
  if (amis) {
    const { hote } = salle(amis.presents);
    const boutons = [{ texte: "⬆️ Surface", action: quitterBalade }];
    if (hote === amis.moi.id) {
      boutons.unshift({ texte: "🔁 Revanche", action: lancerPartie });
      boutons.splice(1, 0, { texte: "🏁 Salle", action: () => revenirSalle() });
    } else lignes.push("L'hôte peut lancer la revanche.");
    montrerCarteCourse("🌋 Fin de l'arène", lignes, boutons);
    return;
  }
  montrerCarteCourse("🌋 Fin de l'arène", [
    ...lignes,
    ...champ("Engin", boutonsEngins(course.engin, course.modele, (e, m) => {
      course.engin = e;
      course.modele = m;
    })),
  ], [
    { texte: "🔁 Rejouer", action: () => allerArene({ engin: course.engin, modele: course.modele }) },
    { texte: "🕳️ Circuit", action: async () => {
      if (await revenirSousTerre()) carteModes();
    } },
    { texte: "⬆️ Surface", action: quitterBalade },
  ]);
}

// L'hôte ramène tout le monde en salle d'attente (le circuit, sans départ).
async function revenirSalle() {
  if (!amis) return;
  amis.enCourse = false;
  amis.signature = null;
  if (!(await revenirSousTerre())) return;
  majSalle();
}

function surEvenementCourse(e) {
  if (e.type === "compte") {
    if (e.n > 3) return; // en salle d'attente
    if (e.n > 0) annoncer(`🚦 ${e.n}`);
    else annoncer("🚦 Partez !");
    clic();
  } else if (e.type === "cerceau") {
    annoncer("💗 Cerceau ! Boost plein");
    jingle();
  } else if (e.type === "pad") clic();
  else if (e.type === "envol" && e.quoi === "saut") envol(0.8);
  else if (e.type === "envol" && e.quoi === "bond") envol(0.25);
  else if (e.type === "envol" && e.quoi === "vague") plouf(0.35);
  else if (e.type === "envol" && e.quoi === "geyser") {
    annoncer("⛲ Geyser ! Le temps d'un double salto");
    plouf(0.9);
    envol(0.6);
  } else if (e.type === "mega") annoncer("🚀 MÉGA-SAUT !");
  else if (e.type === "passage") clic();
  else if (e.type === "secret") {
    annoncer("✨ Passage secret ! Lancé plus haut, plus vite");
    jingle();
    envol(1);
  } else if (e.type === "pilier") {
    annoncer("💥 Le pilier ! Passe pile entre les deux");
    reception(1);
  }
  else if (e.type === "atterrissage") {
    reception(Math.min(1, (e.duree ?? 0) / 2));
    if (e.saltos > 0) annoncer(`🤸 Salto${e.saltos > 1 ? ` ×${e.saltos}` : ""} · 🚀 boost`);
  } else if (e.type === "rate") {
    reception(1);
    annoncer("😅 Salto pas fini : tu perds de l'élan");
  } else if (e.type === "vide") {
    annoncer("🕳️ Dans le vide ! Retour au dernier passage");
    plouf(0.6);
  } else if (e.type === "boucle") annoncer("🎢 Looping !");
  else if (e.type === "arme") {
    const a = ARMES[e.arme];
    if (e.arme === "missile") annoncer(`🚀 Missile prêt ! ${tactile ? "Bouton rouge" : "Clic gauche ou E"} pour tirer`);
    else annoncer(`${a.icone} ${a.nom} ! ${tactile ? "Bouton rouge" : "Clic gauche ou E"} pour ${e.arme === "sniper" ? "viser (pilote auto)" : "t'en servir"}`);
    clic();
  } else if (e.type === "visee") {
    clic();
  } else if (e.type === "manque") {
    annoncer("🎯 Raté…");
  } else if (e.type === "tir") {
    if (e.arme === "nitro") clic();
    else envol(0.4);
  } else if (e.type === "touche") {
    annoncer(e.arme === "canon" ? "💥 Mitraillé ! Sors de sa ligne de tir" : `💥 Touché${e.arme ? ` (${ARMES[e.arme].nom.toLowerCase()})` : ""} !`);
    reception(1);
  } else if (e.type === "bloque") {
    annoncer("🛡️ Le blindage a encaissé le coup");
    clic();
  } else if (e.type === "touche-autre") {
    annoncer(e.effet === "bloque" ? "🛡️ Il était blindé…" : `🎯 Touché${e.nom ? ` : ${e.nom}` : ""} !`);
  } else if (e.type === "boum") {
    if (e.loin < 60) reception(Math.max(0.2, 1 - e.loin / 60) * 0.8);
  } else if (e.type === "tir-reseau") {
    if (amis?.enCourse) amis.canal.envoyer("tir", { id: amis.moi.id, partie: amis.partie, ...e.tir });
  } else if (e.type === "boum-reseau") {
    if (amis?.enCourse) amis.canal.envoyer("boum", { id: amis.moi.id, partie: amis.partie, pid: e.pid });
  } else if (e.type === "tube") {
    annoncer("🌀 Tube ! Tiens un côté pour faire le tour");
    envol(0.5);
  } else if (e.type === "tube-fin" && e.tours > 0) {
    annoncer(`🌀 Tour de tube${e.tours > 1 ? ` ×${e.tours}` : ""} · 🚀 boost`);
    jingle();
  }
  else if (e.type === "choc") clic();
  else if (e.type === "avion") {
    annoncer(`🔥 Anneau de feu ${chrono(e.temps)} · ✈️ Avion ! ⤴ monte, ↓ descend`);
    envol(1);
    jingle();
  } else if (e.type === "anneau") {
    annoncer("💛 Anneau ! Boost plein");
    clic();
  } else if (e.type === "porte") clic();
  else if (e.type === "bouee") {
    annoncer("🔴 Bouée !");
    plouf(0.4);
  } else if (e.type === "surchauffe") annoncer("🔥 Mitrailleuses en surchauffe : 5 s pour refroidir");
  else if (e.type === "relais") {
    annoncer(`🌊 Relais ${chrono(e.temps)} · Jet ski ! Boost plein`);
    plouf(1);
    jingle();
  }
  else if (e.type === "arrivee") arriverAuSommet(e.temps);
}

let minuterieBagarre = null;

function montrerCarteCourse(titre, lignes, boutons) {
  const carte = $("#course");
  $("#course-titre").textContent = titre;
  $("#course-corps").replaceChildren(...lignes.map((l) => (l instanceof Node ? l : poserTexte(document.createElement("p"), l))));
  $("#course-boutons").replaceChildren(...boutons.map((b) => {
    const el = document.createElement("button");
    el.className = "bouton";
    el.textContent = b.texte;
    el.addEventListener("click", b.action);
    return el;
  }));
  carte.hidden = false;
}
function cacherCarteCourse() {
  $("#course").hidden = true;
}

// ------------------------------------------------ course entre amis --
// En démo seulement : on descend directement au circuit souterrain, on crée
// une course (un code de 4 lettres) ou on en rejoint une. Le premier arrivé
// est l'hôte et donne le départ ; jusqu'à 6 joueurs ; on se cogne, on peut
// pousser les autres dans le vide. Rien n'est enregistré nulle part.
const CLE_PSEUDO = "money-g:pseudo";
const PARAMS_COURSE = new URLSearchParams(location.search);
let amis = null;
let enginAmis = "voiture";
const CLE_MODELE = "money-g:modele-course";
let modeleAmis = (() => {
  try {
    const m = localStorage.getItem(CLE_MODELE);
    return MODELES_COURSE.includes(m) ? m : "sportive";
  } catch {
    return "sportive";
  }
})();
function choisirModeleAmis(m) {
  modeleAmis = m;
  try {
    localStorage.setItem(CLE_MODELE, m);
  } catch {}
}

// Lien à partager : ?demo&salle=CODE ouvre directement la course, code rempli.
function lienSalle(code) {
  const p = new URLSearchParams({ salle: code });
  if (PARAMS_COURSE.get("course") === "local") p.set("course", "local");
  return `${location.origin}${location.pathname}?demo&${p}`;
}

async function partagerSalle() {
  if (!amis) return;
  const url = lienSalle(amis.code);
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title: "Money-G · course", text: `Course ${amis.code} sous le circuit 🏁`, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    annoncer("🔗 Lien copié : envoie-le à tes amis");
  } catch (e) {
    if (e?.name !== "AbortError") prompt("Le lien de la course :", url);
  }
}

async function courseAmis(codeInvite = "") {
  if (!DEMO || monde.dedans() || monde.pilote()) return;
  ouvrir(null);
  fermerFiche();
  course = { engin: enginAmis, modele: modeleAmis, record: null };
  const ok = await monde.piloter("course", {
    engin: enginAmis, modele: modeleAmis, rang: 0, couleur: COULEURS_JOUEURS[0], compte: Infinity,
    commandes: lireCommandes, surEvenement: surEvenementCourse,
  });
  if (!ok) return;
  moteurJetski(true);
  montrerPilotage("course");
  carteAccueilAmis(codeInvite);
}

const ICONES_ENGINS = { voiture: "🏎️", moto: "🏍️", scooter: "🛵", kart: "🏁" };
// Les choix de la grille : les trois voitures, puis les autres engins.
const CHOIX_ENGINS = [
  { engin: "voiture", modele: "citadine", icone: "🚙", nom: "Citadine" },
  { engin: "voiture", modele: "berline", icone: "🚗", nom: "Fastback" },
  { engin: "voiture", modele: "sportive", icone: "🏎️", nom: "GT" },
  ...ENGINS_COURSE.filter((e) => e !== "voiture").map((engin) => ({ engin, icone: ICONES_ENGINS[engin], nom: { moto: "Moto", scooter: "Scooter", kart: "Kart" }[engin] })),
];
const iconeJoueur = (j) => (j.engin === "voiture" ? CHOIX_ENGINS.find((c) => c.modele === j.modele)?.icone : ICONES_ENGINS[j.engin]) ?? "";

// `surChoix(engin, modele)` ; le modèle ne change que si l'engin est une voiture.
function boutonsEngins(choisi, modele, surChoix) {
  const d = document.createElement("div");
  d.className = "engins";
  for (const c of CHOIX_ENGINS) {
    const b = document.createElement("button");
    b.type = "button";
    const icone = document.createElement("span");
    icone.textContent = c.icone;
    const nom = document.createElement("small");
    nom.textContent = c.nom;
    b.append(icone, nom);
    b.title = c.nom;
    b.setAttribute("aria-label", c.nom);
    b.setAttribute("aria-pressed", String(c.engin === choisi && (c.engin !== "voiture" || c.modele === modele)));
    b.addEventListener("click", () => {
      for (const x of d.children) x.setAttribute("aria-pressed", String(x === b));
      surChoix(c.engin, c.modele ?? modele);
    });
    d.append(b);
  }
  return d;
}

function champ(etiquette, input) {
  const l = document.createElement("label");
  l.textContent = etiquette;
  return [l, input];
}

function carteAccueilAmis(codeInvite = "") {
  // Invité : « Rejoindre » passe devant.
  const ordonner = (b) => (codeInvite ? [b[1], b[0]] : b);
  const pseudo = document.createElement("input");
  pseudo.maxLength = 12;
  pseudo.value = localStorage.getItem(CLE_PSEUDO) ?? "";
  pseudo.placeholder = "Ton pseudo";
  pseudo.autocomplete = "off";
  const code = document.createElement("input");
  code.className = "code";
  code.maxLength = 4;
  code.placeholder = "CODE";
  code.autocomplete = "off";
  code.value = lireCode(codeInvite);
  code.addEventListener("input", () => {
    code.value = lireCode(code.value);
  });
  const note = document.createElement("p");
  note.className = "petit";
  note.textContent = "Même performances pour tous. Seuls ton pseudo et ta position sont partagés.";
  const nom = () => {
    const n = nettoyerPseudo(pseudo.value);
    localStorage.setItem(CLE_PSEUDO, n);
    return n;
  };
  montrerCarteCourse("🏁 Course entre amis", [
    ...champ("Pseudo", pseudo),
    ...champ("Engin", boutonsEngins(enginAmis, modeleAmis, (e, m) => {
      enginAmis = e;
      choisirModeleAmis(m);
      monde.course.relancer({ engin: e, modele: m, rang: 0, compte: Infinity });
    })),
    ...champ("Code d'une course (pour la rejoindre)", code),
    note,
  ], ordonner([
    { texte: "➕ Créer", action: () => entrerSalle(nouveauCode(), nom()) },
    {
      texte: "🔗 Rejoindre",
      action: () => {
        const c = lireCode(code.value);
        if (!codeValide(c)) {
          code.focus();
          annoncer("🔤 Un code de 4 lettres");
          return;
        }
        entrerSalle(c, nom());
      },
    },
    { texte: "🌋 Arène solo", action: () => allerArene({ engin: enginAmis, modele: modeleAmis }) },
  ]));
}

function entrerSalle(code, nom) {
  quitterSalle();
  const moi = { id: nouvelId(), nom, engin: enginAmis, modele: modeleAmis, depuis: Date.now(), partie: 0 };
  amis = { code, moi, presents: new Map([[moi.id, { ...moi, vu: Date.now() }]]), positions: new Map(), partie: 0, enCourse: false, joueurs: [], rang: -1, fini: null, etat: "connexion", minuterie: null, dernierEnvoi: 0, armes: true, mode: "course" };
  const local = PARAMS_COURSE.get("course") === "local";
  amis.canal = ouvrirCanal(code, {
    local,
    surMessage: recevoirAmis,
    surEtat: (e, detail) => {
      if (!amis) return;
      amis.etat = e;
      if (e === "erreur") amis.raison = detail ?? "réseau";
      if (e === "ouvert") direSalut();
      if (e === "erreur") annoncer(`📡 Connexion impossible (${detail ?? "réseau"})`);
      if (!amis.enCourse) majSalle();
    },
  });
  amis.minuterie = setInterval(tictacAmis, 125);
  majSalle();
}

function direSalut() {
  const m = amis.moi;
  amis.canal.envoyer("salut", { id: m.id, nom: m.nom, engin: m.engin, modele: m.modele, depuis: m.depuis, partie: amis.partie });
  amis.dernierSalut = Date.now();
}

function quitterSalle() {
  if (!amis) return;
  amis.canal?.envoyer("bye", { id: amis.moi.id });
  clearInterval(amis.minuterie);
  setTimeout((c) => c?.fermer(), 300, amis.canal);
  amis = null;
}

function recevoirAmis(evenement, payload) {
  if (!amis) return;
  const m = lireMessage(evenement, payload);
  if (!m || m.id === amis.moi.id) return;
  const maintenant = Date.now();
  if (evenement === "salut") {
    const nouveau = !amis.presents.has(m.id);
    amis.presents.set(m.id, { ...m, vu: maintenant });
    // Un nouveau venu : on se présente tout de suite (il ne nous connaît pas).
    if (nouveau) direSalut();
    if (!amis.enCourse) majSalle();
  } else if (evenement === "pos") {
    const p = amis.presents.get(m.id);
    if (p) p.vu = maintenant;
    if (m.partie === amis.partie) amis.positions.set(m.id, m);
  } else if (evenement === "go") {
    const { hote } = salle(amis.presents, maintenant);
    if (m.id === hote && m.partie > amis.partie) demarrerPartie(m.partie, m.joueurs, m.armes, m.mode);
  } else if (evenement === "tir") {
    if (amis.enCourse && m.partie === amis.partie && monde.pilote() === "course") monde.course.recevoirTir({ ...m, auteur: m.id });
  } else if (evenement === "boum") {
    if (amis.enCourse && m.partie === amis.partie && monde.pilote() === "course") monde.course.retirerTir(m.pid);
  } else if (evenement === "tirvol") {
    if (volLibre && monde.pilote() === "avion" && m.partie === amis.partie) monde.vol.recevoirTir({ ...m, auteur: m.id });
  } else if (evenement === "boumvol") {
    if (volLibre && monde.pilote() === "avion" && m.partie === amis.partie) {
      monde.vol.abattuAutre(m.id, m.pid);
      if (m.par === amis.moi.id) annoncer(`🎯 ${amis.presents.get(m.id)?.nom ?? "Touché"} abattu ! Éjection 🪂`);
    }
  } else if (evenement === "arene") {
    const { hote } = salle(amis.presents, maintenant);
    if (m.id === hote && m.partie === amis.partie && monde.pilote() === "arene") monde.arene.recevoirMonde(m);
  } else if (evenement === "revanche") {
    const { hote } = salle(amis.presents, maintenant);
    if (m.id !== hote || m.partie !== amis.partie) return;
    if (volLibre) compterRevanche(m.dans, false);
    else if (monde.pilote() === "course") annoncer(`🔁 L'hôte lance la revanche dans ${m.dans} s`);
  } else if (evenement === "bye") {
    amis.presents.delete(m.id);
    amis.positions.delete(m.id);
    if (!amis.enCourse) majSalle();
  }
}

// Huit fois par seconde : notre position (deux fois en salle d'attente),
// une présentation toutes les 2 s, les adversaires à l'écran.
function tictacAmis() {
  if (!amis) return;
  const enVol = monde.pilote() === "avion" && volLibre?.mode === "amis";
  const enArene = monde.pilote() === "arene" && amis.enCourse;
  if (monde.pilote() !== "course" && !enVol && !enArene) return;
  const maintenant = Date.now();
  if (maintenant - (amis.dernierSalut ?? 0) > 2000) direSalut();
  amis.presents.get(amis.moi.id).vu = maintenant;
  if (enVol) {
    tictacVolLibre(maintenant);
    return;
  }
  if (enArene) {
    tictacArene(maintenant);
    return;
  }
  const pose = monde.course.pose();
  if (pose && (amis.enCourse || maintenant - amis.dernierEnvoi > 500)) {
    amis.canal.envoyer("pos", { id: amis.moi.id, partie: amis.partie, ...pose });
    amis.dernierEnvoi = maintenant;
  }
  const { joueurs, refuses } = salle(amis.presents, maintenant);
  if (refuses.includes(amis.moi.id)) {
    annoncer(`🚫 Course complète (${MAX_JOUEURS} joueurs)`);
    quitterSalle();
    carteAccueilAmis();
    return;
  }
  const ids = amis.enCourse ? amis.joueurs : joueurs.map((j) => j.id);
  const autres = [];
  for (const j of joueurs) {
    if (j.id === amis.moi.id || !ids.includes(j.id)) continue;
    const p = amis.positions.get(j.id);
    if (!p || p.ile) continue; // (sorti du volcan : il vole au-dessus des îles)
    const rang = amis.enCourse ? amis.joueurs.indexOf(j.id) : j.rang;
    autres.push({ ...p, nom: j.nom, engin: j.engin, modele: j.modele ?? "sportive", couleur: COULEURS_JOUEURS[rang] ?? COULEURS_JOUEURS[0] });
  }
  monde.course.adversaires(autres);
  if (!amis.enCourse && !$("#course").hidden && amis.vueSalle) majSalle();
}

// Dans l'arène : notre voiture aux autres, les leurs ici ; l'hôte envoie en
// plus les toupies et les grilles.
function tictacArene(maintenant) {
  const pose = monde.arene.pose();
  if (pose) amis.canal.envoyer("pos", { id: amis.moi.id, partie: amis.partie, ...pose });
  amis.dernierEnvoi = maintenant;
  const { hote } = salle(amis.presents, maintenant);
  if (hote === amis.moi.id) {
    const m = monde.arene.monde();
    if (m) amis.canal.envoyer("arene", { id: amis.moi.id, partie: amis.partie, ...m });
  }
  for (const id of amis.joueurs) {
    if (id === amis.moi.id) continue;
    const p = amis.positions.get(id);
    // Parti sans prévenir (plus vu depuis 6 s) : il compte comme KO.
    const parti = !amis.presents.has(id) || maintenant - (amis.presents.get(id).vu ?? 0) > 6000;
    if (p?.arene) monde.arene.majDistant(id, parti ? { ...p, ko: true, vie: 0 } : p);
    else if (parti) monde.arene.majDistant(id, { ko: true, vie: 0 });
  }
}

// En vol libre : notre avion (et notre parachute) aux autres, les leurs ici.
function tictacVolLibre(maintenant) {
  const s = monde.vol.etat();
  if (s) {
    const p = s.parachute;
    amis.canal.envoyer("pos", {
      id: amis.moi.id, partie: amis.partie, ile: 1, x: s.x, y: s.y, z: s.z, cap: s.cap, tangage: s.tangage, roulis: s.roulis,
      v: s.v, phase: s.phase, tire: !!monde.vol.combat()?.tire, s: 0, fini: amis.fini,
      para: p ? { x: p.x, y: p.y, z: p.z, cap: p.cap, ouvert: p.ouvert } : null,
    });
    amis.dernierEnvoi = maintenant;
  }
  const { joueurs } = salle(amis.presents, maintenant);
  const liste = [];
  for (const j of joueurs) {
    if (j.id === amis.moi.id || !amis.joueurs.includes(j.id)) continue;
    const p = amis.positions.get(j.id);
    if (!p?.ile) continue;
    const rang = amis.joueurs.indexOf(j.id);
    liste.push({ ...p, id: j.id, nom: j.nom, couleur: COULEURS_JOUEURS[rang] ?? COULEURS_JOUEURS[0] });
  }
  monde.vol.majAutres(liste);
}

// La salle d'attente : le code, les joueurs, le départ (pour l'hôte).
function majSalle() {
  if (!amis || amis.enCourse || (monde.pilote() && monde.pilote() !== "course")) return;
  const { joueurs, hote } = salle(amis.presents);
  const moi = joueurs.find((j) => j.id === amis.moi.id);
  if (moi && moi.rang !== amis.rang) {
    amis.rang = moi.rang;
    monde.course.relancer({ engin: enginAmis, modele: modeleAmis, rang: moi.rang, couleur: COULEURS_JOUEURS[moi.rang], compte: Infinity, fantome: null });
  }
  const signature = JSON.stringify([amis.etat, amis.raison, hote, amis.armes, amis.mode, joueurs.map((j) => [j.id, j.nom, j.engin, j.modele])]);
  if (signature === amis.signature && !$("#course").hidden) return;
  amis.signature = signature;
  amis.vueSalle = true;
  const code = document.createElement("p");
  code.className = "code";
  code.textContent = amis.code;
  const connecte = amis.etat === "ouvert";
  // Pas encore relié : on ne sait pas qui est là, personne n'est « hôte ».
  const liste = listeJoueurs(joueurs.map((j) => ({ ...j, droite: connecte && j.id === hote ? "hôte" : "" })));
  const etat = document.createElement("p");
  etat.className = "petit";
  etat.textContent = amis.etat === "ouvert"
    ? `Donne ce code à tes amis (${joueurs.length}/${MAX_JOUEURS}).${hote === amis.moi.id ? "" : " L'hôte donnera le départ."}`
    : amis.etat === "erreur" ? `📡 Pas de connexion à la salle (${amis.raison ?? "réseau"}). Vérifie ta connexion, puis ressors et reviens.`
    : amis.etat === "coupe" ? "📡 Connexion perdue, nouvel essai…" : "📡 Connexion…";
  const boutons = [{ texte: "🔗 Partager", action: partagerSalle }, { texte: "⬆️ Surface", action: quitterBalade }];
  const lignes = [code, liste, etat];
  if (connecte && hote === amis.moi.id) {
    boutons.unshift({ texte: amis.mode === "arene" ? "🌋 Lancer l'arène" : "🚦 Lancer la course", action: lancerPartie });
    const m = document.createElement("button");
    m.type = "button";
    m.className = "bouton";
    m.textContent = amis.mode === "arene" ? "🌋 Mode : Arène" : "🏁 Mode : Course";
    m.addEventListener("click", () => {
      amis.mode = amis.mode === "arene" ? "course" : "arene";
      majSalle();
    });
    lignes.push(m);
    if (amis.mode === "arene") {
      montrerCarteCourse("🏁 Salle d'attente", lignes, boutons);
      return;
    }
    const b = document.createElement("button");
    b.type = "button";
    b.className = "bouton";
    b.textContent = amis.armes ? "💥 Armes : oui" : "🕊️ Armes : non";
    b.setAttribute("aria-pressed", String(amis.armes));
    b.addEventListener("click", () => {
      amis.armes = !amis.armes;
      majSalle();
    });
    lignes.push(b);
  }
  montrerCarteCourse("🏁 Salle d'attente", lignes, boutons);
}

function listeJoueurs(lignes, moiId = amis?.moi.id) {
  const ol = document.createElement("ol");
  for (const j of lignes) {
    const li = document.createElement("li");
    const p = document.createElement("span");
    p.className = "pastille";
    p.style.background = COULEURS_JOUEURS[j.rang] ?? "#888";
    const nom = document.createElement("span");
    nom.textContent = `${j.place ? `${j.place}. ` : ""}${iconeJoueur(j)} ${j.nom}${j.id === moiId && moiId !== "moi" ? " (toi)" : ""}`;
    const d = document.createElement("b");
    d.textContent = j.droite ?? "";
    li.append(p, nom, d);
    ol.append(li);
  }
  return ol;
}

function lancerPartie() {
  if (!amis) return;
  const { joueurs, hote } = salle(amis.presents);
  if (hote !== amis.moi.id) return;
  const partie = amis.partie + 1;
  const ids = joueurs.map((j) => j.id);
  amis.canal.envoyer("go", { id: amis.moi.id, partie, joueurs: ids, armes: amis.armes, mode: amis.mode });
  demarrerPartie(partie, ids, amis.armes, amis.mode);
}

async function demarrerPartie(partie, joueurs, avecArmes = true, mode = "course") {
  if (!joueurs.includes(amis.moi.id)) {
    annoncer(mode === "arene" ? "👀 Arène lancée sans toi : attends la suivante" : "👀 Course lancée sans toi : attends la suivante");
    return;
  }
  amis.partie = partie;
  amis.joueurs = joueurs;
  amis.enCourse = true;
  amis.fini = null;
  amis.vueSalle = false;
  amis.positions.clear();
  amis.modePartie = mode;
  if (mode === "arene") {
    const { hote } = salle(amis.presents);
    const liste = joueurs.map((id, rang) => {
      const j = amis.presents.get(id) ?? {};
      return { id, nom: j.nom ?? "?", engin: id === amis.moi.id ? enginAmis : j.engin ?? "voiture", modele: id === amis.moi.id ? modeleAmis : j.modele ?? "sportive", rang, local: id === amis.moi.id };
    });
    await allerArene({ engin: enginAmis, modele: modeleAmis, joueurs: liste, moiId: amis.moi.id, hote: hote === amis.moi.id });
    return;
  }
  // En vol libre ou dans l'arène : on redescend au départ (un fondu), puis le compte à rebours.
  if ((monde.pilote() === "avion" || monde.pilote() === "arene") && !(await revenirSousTerre())) return;
  if (!amis || amis.partie !== partie) return;
  const rang = joueurs.indexOf(amis.moi.id);
  cacherCarteCourse();
  armeMontree = null;
  monde.course.relancer({ engin: enginAmis, modele: modeleAmis, rang, couleur: COULEURS_JOUEURS[rang], compte: 3, fantome: null, armes: avecArmes, robots: 0, moiId: amis.moi.id });
}

function placeDansCourse() {
  const s = monde.etatPilote();
  if (!s) return "";
  if (!amis) {
    const tous = [{ id: "moi", s: s.s, fini: s.fini }, ...monde.course.robots()];
    return `${classement(tous).findIndex((j) => j.id === "moi") + 1}/${tous.length}`;
  }
  const tous = [{ id: amis.moi.id, s: s.s, fini: s.fini }];
  for (const id of amis.joueurs) if (id !== amis.moi.id) tous.push({ id, s: amis.positions.get(id)?.s ?? 0, fini: amis.positions.get(id)?.fini ?? null });
  return `${classement(tous).findIndex((j) => j.id === amis.moi.id) + 1}/${tous.length}`;
}

// Monter une créature de l'enclos (une des cartes qui ont la leur).
async function chevaucher(id) {
  const carte = cartesTriees(etat).slice(0, CREATURES_MAX).find((c) => c.id === id);
  if (!carte || monde.dedans() || monde.pilote()) return;
  ouvrir(null);
  fermerFiche();
  monde.taire();
  montee = carte;
  const surEvenement = (e) => {
    if (e.type === "atterrissage") clic();
  };
  if (!(await monde.piloter("monture", { carte, commandes: lireCommandes, surEvenement }))) return;
  montrerPilotage("monture");
}

async function debarquer({ suite = null } = {}) {
  sortieBalade = false;
  clearInterval(minuterieHud);
  moteurJetski(false);
  moteurAvion(false);
  ambianceVehicule();
  doigts.clear();
  doigtBoost = false;
  doigtSaut = false;
  Object.assign(touches, { gauche: false, droite: false, frein: false, gaz: false, boost: false, monte: false });
  const type = monde.pilote();
  const bilan = await monde.debarquer();
  if (!bilan) return;
  document.body.classList.remove("pilote", "parachute");
  $("#pilotage").hidden = true;
  $("#pilotage-msg").hidden = true;
  if (type === "arene") {
    cacherCarteCourse();
    quitterSalle();
    clearTimeout(arene?.minuterieFin);
    notifier(bilan.gagne ? "🌋 Retour à la surface · 🏆 dernier debout" : "🌋 Retour à la surface");
    course = null;
    arene = null;
    if (DEMO && !etat) accueillir();
    return;
  }
  if (type === "course") {
    cacherCarteCourse();
    quitterSalle();
    notifier(bilan.temps !== null ? `🕳️ Retour à la surface · ⏱ ${chrono(bilan.temps)}` : "🕳️ Retour à la surface");
    course = null;
    // Venu par un lien de course : le maire accueille au retour.
    if (DEMO && !etat) accueillir();
    return;
  }
  if (type === "monture") {
    const metres = Math.round(bilan.distance);
    notifier(`🐾 ${montee?.nom ?? "Ta créature"} est rentrée à l'enclos · ${nombre(metres)} m au galop`);
    montee = null;
    return;
  }
  if (type === "avion") {
    if (volLibre) {
      fermerVolLibre();
      quitterSalle();
      course = null;
    }
    // Venu par un lien de course (sans village) : le maire accueille au retour.
    if (!etat) {
      notifier("✈️ Retour à la surface");
      if (DEMO) accueillir();
      return;
    }
    const nouveau = noterVol(etat, bilan, validerJeux);
    const posesTxt = bilan.poses ? `${bilan.poses} atterrissage${bilan.poses > 1 ? "s" : ""}, plus long vol ${chrono(bilan.plusLong)}` : "pas d'atterrissage";
    const resume = `✈️ Retour au village : ${posesTxt}`;
    if (nouveau) await enregistrer(nouveau, resume);
    else notifier(resume);
    return;
  }
  if (type === "voiture") {
    const circuit = noterCircuit(etat, bilan, validerJeux);
    const avant = validerJeux(etat.jeux).secret;
    const secret = noterSecret(circuit ?? etat, bilan.secret, validerJeux);
    const fait = secret ?? circuit;
    let resume = bilan.tours
      ? `🏎️ Retour au garage : ${bilan.tours} tour${bilan.tours > 1 ? "s" : ""}, meilleur ${chrono(bilan.meilleur)}`
      : "🏎️ Retour au garage";
    if (suite === "avion") resume = "🛩️ Voiture rangée au hangar : en piste !";
    if (!avant.decouverte && bilan.secret?.decouverte) resume += " · 🗺️ Île secrète découverte !";
    if (fait) await enregistrer(fait, resume);
    else notifier(resume);
    return;
  }
  const nouveau = noterBalade(etat, bilan);
  if (!nouveau) return;
  const record = bilan.record > 0 ? `, plus long saut ${String(bilan.record).replace(".", ",")} s` : "";
  await enregistrer(nouveau, `🚤 Retour au ponton : ${bilan.sauts} saut${bilan.sauts > 1 ? "s" : ""}${record}`);
}

let sortieBalade = false;
function quitterBalade() {
  if (sortieBalade || !monde.pilote()) return;
  sortieBalade = true;
  if (history.state?.pilote) history.back();
  else debarquer();
}

$("#pilotage-quitter").addEventListener("click", quitterBalade);
const boutonSaut = $("#pilotage-saut");
boutonSaut.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  appuiSaut = true;
  doigtSaut = true;
  boutonSaut.setPointerCapture(e.pointerId);
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  boutonSaut.addEventListener(type, () => {
    doigtSaut = false;
  });
}
$("#pilotage-ejecter").addEventListener("pointerdown", (e) => {
  e.preventDefault();
  appuiEjecter = true;
});
$("#pilotage-arme").addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (e.pointerType === "touch") tactile = true;
  appuiArme = true;
});
for (const [id, sens] of [["#pilotage-esquive-g", 1], ["#pilotage-esquive-d", -1]]) {
  $(id).addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (e.pointerType === "touch") tactile = true;
    appuiEsquive = sens;
  });
}
const boutonBoost = $("#pilotage-boost");
boutonBoost.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (e.pointerType === "touch") tactile = true;
  boutonBoost.setPointerCapture(e.pointerId);
  doigtBoost = true;
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  boutonBoost.addEventListener(type, () => {
    doigtBoost = false;
  });
}
const zone = $("#pilotage-zone");
const coteDe = (x) => (x < window.innerWidth / 2 ? "gauche" : "droite");
zone.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  // À la souris, cliquer ne fait pas tourner (le clavier s'en charge) : au
  // circuit souterrain, le clic gauche sert l'arme (et tire au sniper).
  if (e.pointerType === "mouse") {
    if (e.button === 0 && (monde.pilote() === "course" || (monde.pilote() === "avion" && volLibre))) appuiArme = true;
    return;
  }
  if (e.pointerType === "touch") tactile = true;
  zone.setPointerCapture(e.pointerId);
  doigts.set(e.pointerId, coteDe(e.clientX));
});
zone.addEventListener("contextmenu", (e) => e.preventDefault());
// Dans la lunette du sniper, la souris déplace la mire.
document.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse" || monde.pilote() !== "course" || !monde.etatPilote()?.viseur) return;
  mireSouris += e.movementX * 0.0025;
});
zone.addEventListener("pointermove", (e) => {
  if (doigts.has(e.pointerId)) doigts.set(e.pointerId, coteDe(e.clientX));
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  zone.addEventListener(type, (e) => doigts.delete(e.pointerId));
}
const CLAVIER = {
  ArrowLeft: "gauche", q: "gauche", a: "gauche",
  ArrowRight: "droite", d: "droite",
  ArrowDown: "frein", s: "frein",
};
// En voiture et en jet ski, ↑ et Z accélèrent ; seul Espace fait sauter.
const GAZ = ["ArrowUp", "z", "w"];
document.addEventListener("keydown", (e) => {
  if (!monde.pilote() || e.target.closest?.("input, textarea")) return;
  const cle = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  tactile = false;
  if (cle === "Shift") touches.boost = monde.pilote() !== "monture";
  else if (cle === "e" && ["voiture", "avion"].includes(monde.pilote())) {
    if (!e.repeat) appuiEjecter = true;
  } else if ((cle === "e" || cle === "f") && (monde.pilote() === "course" || (cle === "f" && monde.pilote() === "avion" && volLibre))) {
    if (!e.repeat) appuiArme = true;
  } else if ((cle === "a" || cle === "e") && monde.pilote() === "arene") {
    if (!e.repeat) appuiEsquive = cle === "a" ? 1 : -1;
  }
  else if (CLAVIER[cle]) touches[CLAVIER[cle]] = true;
  else if (["voiture", "jetski", "course", "arene"].includes(monde.pilote()) && GAZ.includes(cle)) touches.gaz = true;
  else if (monde.pilote() === "avion" && [" ", ...GAZ].includes(cle)) touches.monte = true;
  else if ([" ", ...GAZ].includes(cle)) {
    if (!e.repeat) appuiSaut = true;
    touches.monte = true; // (l'avion de la course monte tant qu'on tient Espace)
  } else return;
  e.preventDefault();
});
document.addEventListener("keyup", (e) => {
  const cle = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (CLAVIER[cle]) touches[CLAVIER[cle]] = false;
  if (GAZ.includes(cle)) touches.gaz = false;
  if ([" ", ...GAZ].includes(cle)) touches.monte = false;
  if (cle === "Shift") touches.boost = false;
});
window.addEventListener("blur", () => {
  Object.assign(touches, { gauche: false, droite: false, frein: false, gaz: false, boost: false, monte: false });
  doigtSaut = false;
  doigtBoost = false;
  doigts.clear();
});

// ------------------------------------------------------------------- son --
const boutonSon = $("#bouton-son");
function majBoutonSon(actif) {
  boutonSon.textContent = actif ? "🔊" : "🔇";
  boutonSon.setAttribute("aria-pressed", String(actif));
  boutonSon.setAttribute("aria-label", actif ? "Couper le son" : "Activer le son");
}
boutonSon.addEventListener("click", () => {
  const actif = !sonActif();
  activerSon(actif);
  majBoutonSon(actif);
  if (actif) clic();
});
preparerSon(majBoutonSon);

// ------------------------------------------------------- mes musiques --
// Des liens YouTube ou des fichiers de l'appareil, lus pendant qu'on joue.
// La liste reste sur l'appareil ; aucune musique n'est livrée avec le jeu.
const fenetreMusique = $("#musique");
const lecteurYt = $("#lecteur-yt");
const COINS = ["hd", "bd", "bg", "hg"];
const CLE_COIN = "money-g:musique-coin";
try {
  lecteurYt.dataset.coin = COINS.includes(localStorage.getItem(CLE_COIN)) ? localStorage.getItem(CLE_COIN) : "hd";
} catch {
  lecteurYt.dataset.coin = "hd";
}
let videoFermee = false;
const musique = creerMusique({ surChangement: majMusique, hoteVideo: $("#lecteur-yt-hote") });
musique.charger(); // la liste gardée sur l'appareil (rien ne se lance seul)

function majMusique(m) {
  $("#musique-titre").textContent = m.titre ?? (m.morceaux.length ? "En pause" : "Aucune musique");
  $("#musique-lire").textContent = m.joue ? "⏸" : "▶️";
  $("#musique-lire").setAttribute("aria-label", m.joue ? "Pause" : "Lecture");
  $("#musique-melange").setAttribute("aria-pressed", String(m.melange));
  $("#musique-volume").value = m.volume;
  $("#bouton-musique").classList.toggle("joue", m.joue);
  $("#pilotage-musique").hidden = !m.morceaux.length || !(m.joue || m.video);
  const note = m.souci ?? (m.enMemoireSeulement ? "Plus de place sur l'appareil : la liste sera oubliée en fermant le jeu." : "");
  $("#musique-note").textContent = note;
  $("#musique-note").hidden = !note;
  // La vidéo YouTube reste visible tant qu'elle est le morceau en cours.
  if (!m.video) videoFermee = false;
  lecteurYt.hidden = !m.video || videoFermee;
  $("#lecteur-yt-titre").textContent = m.titre ?? "YouTube";
  const liste = $("#musique-liste");
  liste.replaceChildren(
    ...m.morceaux.map(({ id, titre }) => {
      const li = document.createElement("li");
      li.classList.toggle("courant", id === m.courant && (m.joue || m.video));
      const lire = document.createElement("button");
      lire.type = "button";
      lire.className = "titre";
      lire.textContent = `${id.startsWith("yt-") ? "▶ " : "♪ "}${titre}`;
      lire.addEventListener("click", () => {
        videoFermee = false;
        musique.jouer(id);
      });
      const oter = document.createElement("button");
      oter.type = "button";
      oter.className = "oter";
      oter.textContent = "✕";
      oter.setAttribute("aria-label", `Enlever ${titre}`);
      oter.addEventListener("click", () => musique.enlever(id));
      li.append(lire, oter);
      return li;
    }),
  );
}

$("#bouton-musique").addEventListener("click", async () => {
  await musique.charger();
  fenetreMusique.showModal();
});
async function collerLien() {
  const champ = $("#musique-url");
  if (!champ.value.trim()) return champ.focus();
  videoFermee = false;
  if (await musique.ajouterLien(champ.value)) champ.value = "";
  else annoncer("🎵 Ce n'est pas un lien YouTube.");
}
$("#musique-coller").addEventListener("click", collerLien);
$("#musique-url").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  collerLien();
});
$("#musique-ajouter").addEventListener("click", () => $("#musique-fichiers").click());
$("#musique-fichiers").addEventListener("change", async (e) => {
  const n = await musique.ajouterFichiers([...e.target.files]);
  e.target.value = "";
  if (!n) annoncer("🎵 Aucun fichier audio dans la sélection.");
});
$("#musique-lire").addEventListener("click", () => {
  videoFermee = false;
  musique.basculer();
});
$("#musique-suiv").addEventListener("click", () => musique.passer(1));
$("#musique-prec").addEventListener("click", () => musique.passer(-1));
$("#musique-melange").addEventListener("click", () => musique.melanger());
$("#musique-volume").addEventListener("input", (e) => musique.regler(Number(e.target.value)));
$("#pilotage-musique").addEventListener("click", () => musique.passer(1));
$("#lecteur-yt-fermer").addEventListener("click", () => {
  videoFermee = true;
  musique.arreter();
});
$("#lecteur-yt-coin").addEventListener("click", () => {
  const coin = COINS[(COINS.indexOf(lecteurYt.dataset.coin) + 1) % COINS.length];
  lecteurYt.dataset.coin = coin;
  try {
    localStorage.setItem(CLE_COIN, coin);
  } catch {
    // non retenu
  }
});
// Au clavier : N suivante, M pause (hors des champs de texte).
document.addEventListener("keydown", (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, textarea")) return;
  const cle = e.key.toLowerCase();
  if (cle !== "n" && cle !== "m") return;
  if (!musique.etat().morceaux.length) return;
  if (cle === "n") musique.passer(1);
  else musique.basculer();
});

// ------------------------------------------------------------- le maire --
// Au premier lancement, le maire fait visiter l'île puis demande la dotation
// de départ (fixée une fois pour toutes). La visite peut être revue depuis la mairie.
let etapeMaire = 1;
let avecDotation = true;

function montrerEtape(n) {
  etapeMaire = n;
  const fin = avecDotation ? 5 : 4;
  for (const e of document.querySelectorAll("#bienvenue .etape")) e.hidden = Number(e.dataset.etape) !== n;
  $("#maire-suivant").hidden = n >= fin;
  $("#maire-passer").hidden = n >= fin;
  $("#maire-commencer").hidden = !(avecDotation && n === fin);
  $("#maire-fermer").hidden = avecDotation || n !== fin;
  $("#bienvenue .points").textContent = "●".repeat(n) + "○".repeat(fin - n);
}

function visiteMaire(dotation) {
  avecDotation = dotation;
  montrerEtape(1);
  if (!$("#bienvenue").open) $("#bienvenue").showModal();
}

function accueillir() {
  $("#dotation-pieces").value = DOTATION_PAR_DEFAUT.pieces;
  $("#dotation-tickets").value = DOTATION_PAR_DEFAUT.tickets;
  visiteMaire(true);
}

$("#maire-suivant").addEventListener("click", () => montrerEtape(etapeMaire + 1));
$("#maire-passer").addEventListener("click", () => {
  if (avecDotation) montrerEtape(5);
  else $("#bienvenue").close();
});
$("#maire-fermer").addEventListener("click", () => $("#bienvenue").close());

$("#bienvenue form").addEventListener("submit", async (e) => {
  if (!avecDotation) {
    e.preventDefault();
    return;
  }
  const nouveau = nouvelEtat(instantane, {
    dotation: { pieces: Number($("#dotation-pieces").value), tickets: Number($("#dotation-tickets").value) },
    date: dateAchat(),
  });
  try {
    await sauver(nouveau);
  } catch (err) {
    notifier(`Village non enregistré : ${err.message}`);
  }
  etat = nouveau;
  precedents = null;
  rafraichir();
  marquerVisite({ montrer: false });
  setTimeout(() => faireParler("maire"), 900);
});
$("#bienvenue").addEventListener("cancel", (e) => {
  if (avecDotation) e.preventDefault();
});

// --------------------------------------------------------------- récap --
// À chaque ouverture : ce qui a changé depuis la visite précédente, puis on
// retient cette visite pour la prochaine fois.
function marquerVisite({ montrer = "dialogue" } = {}) {
  if (!etat || !instantane) return;
  const { niveaux } = calculer();
  const ancien = etat.derniereVisite;
  const lignes = recapVisite(ancien, instantane, etat, niveaux);
  if (lignes.length && montrer === "dialogue" && !$("#bienvenue").open) {
    $("#recap-quand").textContent = `Dernière visite : ${depuis(ancien.date, dateAchat())}.`;
    $("#recap-lignes").replaceChildren(...lignes.map((l) => poserTexte(document.createElement("li"), l)));
    $("#recap").showModal();
  } else if (lignes.length && montrer === "toast") {
    notifier(lignes.slice(0, 3).join(" · "));
  }
  const resume = resumeVisite(instantane, etat, niveaux, dateAchat());
  if (JSON.stringify(resume) === JSON.stringify(ancien)) return;
  etat = { ...etat, derniereVisite: resume };
  sauver(etat).catch(() => {}); // sans gravité : le récap sera seulement plus long la prochaine fois
}

// ------------------------------------------------------------ habitants --
let tour = 0;
function ctxPhrases() {
  const { niveaux, soldes } = calculer();
  return {
    instantane, etat, niveaux, soldes,
    quetes: etat ? quetesEnCours(instantane, etat, dateAchat()) : [],
    heure: heureActuelle(),
    graine: tour,
    saison: saisonDe(dateAchat(), SAISON_FORCEE),
  };
}

function faireParler(id) {
  if (!instantane) return;
  const ctx = ctxPhrases();
  const liste = phrasesHabitants(ctx);
  // Parcourt les phrases dans un ordre qui change, sans répéter la précédente.
  const texte = id === "maire" ? phraseDuMaire(ctx) : liste[(tour * 7 + 3) % liste.length];
  tour++;
  monde.parler(id, texte, Math.min(8, 3 + texte.length / 22));
}

// De temps en temps, un habitant donne des nouvelles tout seul.
setInterval(() => {
  if (document.hidden || !instantane || !panneau.hidden || monde.dedans() || document.querySelector("dialog[open]")) return;
  const id = monde.habitantAuHasard(Math.random() * 1000);
  if (id) faireParler(id);
}, 22_000);

// --------------------------------------------------------- notifications --
function notifier(message) {
  const n = document.createElement("div");
  n.className = "toast";
  poserTexte(n, message);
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
  // Le drapeau en haut : la course entre amis en un geste.
  const drapeau = $("#bouton-amis");
  drapeau.hidden = false;
  drapeau.addEventListener("click", () => courseAmis());
  // Invité par un lien de course : droit sous terre, le village attendra.
  const invite = lireCode(PARAMS_COURSE.get("salle") ?? "");
  if (codeValide(invite)) {
    if (etat) marquerVisite({ montrer: "rien" });
    courseAmis(invite);
  } else if (!etat) accueillir();
  else marquerVisite();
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
          await sauver(etat);
        }
      }
      charge = Date.now();
      voile(null);
      rafraichir();
      if (!etat && !$("#bienvenue").open) accueillir();
      else marquerVisite({ montrer: silencieux ? "toast" : "dialogue" });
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
