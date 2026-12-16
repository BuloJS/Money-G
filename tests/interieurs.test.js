import { test } from "node:test";
import assert from "node:assert/strict";
import { accesInterieur, contenuBar, contenuBourse, contenuCinema, contenuMairie, contenuMaison, phraseBarman, phraseCourtier, phraseOccupant, phraseProjectionniste, villesDe } from "../src/core/interieurs.js";
import { detecterReussites, nouvelleQuete } from "../src/core/quetes.js";
import { declarerProjet } from "../src/core/sci.js";
import { nouvelEtat } from "../src/core/village.js";
import { declarerVoiture } from "../src/core/possessions.js";

const instantane = {
  date: "2026-01-01",
  finance: { total: 12000, entreesCumulees: 0, parEnveloppe: { livret: 9000, pea: 3000, pel: 0, cto: 0 } },
  bourse: { positions: [] },
  series: { notees: 0, liste: [] },
  lieux: { total: 0 },
};
const etat = () => nouvelEtat(instantane, { date: "2026-01-01" });

test("la cabane se visite dès le niveau 0 ; Bourse et Mairie à partir du niveau 1", () => {
  assert.deepEqual(accesInterieur("maison", 0), { ouvert: true, raison: null });
  assert.equal(accesInterieur("bourse", 0).raison, "niveau");
  assert.equal(accesInterieur("bourse", 1).ouvert, true);
  assert.equal(accesInterieur("mairie", 2).ouvert, true);
  assert.equal(accesInterieur("cinema", 0).raison, "niveau");
  assert.equal(accesInterieur("bar", 1).ouvert, true);
  assert.equal(accesInterieur("sci1", 1).raison, "bientot");
});

test("une tirelire par enveloppe, la plus remplie à pleine taille", () => {
  const c = contenuMaison(instantane, etat(), { niveau: 1 });
  assert.deepEqual(c.tirelires.map((t) => t.id), ["livret", "pea", "pel", "cto"]);
  assert.equal(c.tirelires[0].taille, 1);
  assert.equal(c.tirelires[1].taille, Math.sqrt(3000 / 9000));
  assert.equal(c.tirelires[2].solde, 0);
  assert.match(c.tirelires[1].fiche.lignes[1], /^25 % de ton épargne$/);
  assert.equal(c.tirelires[2].fiche.lignes[0], "Vide pour l'instant");
  assert.equal(c.epargne, 12000);
});

test("le cadre montre le patrimoine, la voiture n'entre qu'avec le garage", () => {
  const e = declarerVoiture(etat(), { possede: true, valeur: 8000, date: "2026-01-01" });
  assert.equal(contenuMaison(instantane, e, { niveau: 0 }).voiture, null);
  const c = contenuMaison(instantane, e, { niveau: 2 });
  assert.equal(c.cadre.total, 20000);
  assert.ok(c.voiture.modele);
  assert.ok(c.etage && c.garage);
  assert.ok(c.cadre.fiche.lignes.some((l) => l.startsWith("Voiture")));
});

test("les occupants parlent de l'épargne, le chat ronronne", () => {
  const ctx = { instantane, etat: etat(), heure: 14 };
  const phrases = new Set(Array.from({ length: 10 }, (_, graine) => phraseOccupant("occupant:toi", { ...ctx, graine })));
  assert.ok([...phrases].some((p) => /12\s000 €/.test(p)));
  assert.ok([...phrases].some((p) => p.includes("Livret")));
  assert.ok([...phrases].some((p) => p.includes("s'agrandit"))); // prochain seuil : 20 000 €
  assert.equal(phraseOccupant("occupant:chat", { ...ctx, graine: 0 }), "Miaou !");
  assert.match(phraseOccupant("occupant:chat", { ...ctx, heure: 23, graine: 0 }), /dort/);
});

const pos = (ticker, valo, investi, jour, extra = {}) => ({ ticker, nom: ticker, qte: 1, valo, investi, pv: valo - investi, pvPct: ((valo - investi) / investi) * 100, jour, manquant: false, ...extra });
const avecBourse = {
  ...instantane,
  bourse: {
    valeur: 1500, plusValue: 100, investi: 1400,
    positions: [pos("BETA", 400, 500, -1.24), pos("ALPHA", 1100, 900, 0.5), { ticker: "GAMMA", nom: "Gamma", qte: 2, investi: 300, valo: 0, pv: 0, pvPct: 0, jour: 0, manquant: true }],
  },
};

test("Bourse : un écran par ligne, les plus grosses d'abord, dans la limite de la salle", () => {
  const c = contenuBourse(avecBourse, { niveau: 1 });
  assert.deepEqual(c.ecrans.map((e) => e.ticker), ["ALPHA", "BETA", "GAMMA"]);
  assert.equal(c.ecrans[0].taille, 1);
  assert.equal(c.ecrans[0].hausse, true);
  assert.equal(c.ecrans[1].hausse, false);
  assert.equal(c.ecrans[1].perf, -20);
  assert.equal(c.ecrans[2].manquant, true);
  assert.match(c.ecrans[2].fiche.lignes[1], /prix d'achat/);
  assert.deepEqual(c.bandeau, [{ ticker: "ALPHA", jour: 0.5 }, { ticker: "BETA", jour: -1.2 }]);
  assert.equal(c.reste, 0);
  const plein = { ...avecBourse, bourse: { ...avecBourse.bourse, positions: Array.from({ length: 8 }, (_, i) => pos(`T${i}`, 100 + i, 100, 0)) } };
  const petit = contenuBourse(plein, { niveau: 1 });
  assert.equal(petit.ecrans.length, 6);
  assert.equal(petit.reste, 2);
  assert.equal(petit.ecrans[0].ticker, "T7");
});

test("le courtier parle du portefeuille", () => {
  const phrases = new Set(Array.from({ length: 12 }, (_, graine) => phraseCourtier(avecBourse, { heure: 11, graine })));
  assert.ok([...phrases].some((p) => p.includes("ALPHA") && p.includes("73 %")));
  assert.ok([...phrases].some((p) => p.includes("sans cours")));
  assert.match(phraseCourtier(instantane, {}), /Pas encore de ligne/);
});

test("Mairie : fiches des quêtes, médailles des réussites, maquettes des parcelles", () => {
  let e = etat();
  e = nouvelleQuete(e, instantane, { nom: "Gros Livret", domaine: "epargne", cible: "livret", objectif: 15000, date: "2026-01-01" }).etat;
  e = declarerProjet(e, instantane, "sci2", { nom: "Studio", enveloppe: "livret", apport: 18000, prix: 90000, loyer: 450 }, "2026-01-01");
  const plus = { ...instantane, finance: { ...instantane.finance, total: 21000, parEnveloppe: { livret: 16000, pea: 5000 } } };
  e = detecterReussites(plus, e, "2026-03-01").etat;
  const c = contenuMairie(plus, e, { niveau: 1, date: "2026-03-01" });
  assert.ok(c.notes.length <= 4);
  assert.ok(c.medailles.some((m) => m.type === "libre" && m.fiche.titre.includes("Gros Livret")));
  assert.ok(c.medailles.every((m) => /^Réussie en /.test(m.fiche.lignes[0])));
  assert.equal(c.totalMedailles, c.medailles.length + c.autresMedailles);
  assert.deepEqual(c.parcelles.map((p) => p.statut), ["libre", "chantier", "libre"]);
  assert.equal(c.parcelles[1].ratio, 0.8);
  assert.equal(c.parcelles[1].nom, "Studio");
  assert.match(c.plan.fiche.lignes[1], /chantier 89 %/);
});

const series = {
  vues: 3, notees: 3,
  liste: [
    { titre: "Bravo", note: 4, statut: "vue", favori: false, priorite: 2, annee: 2020 },
    { titre: "Alpha", note: 5, statut: "vue", favori: true, priorite: 2, annee: 2019 },
    { titre: "Charlie", note: 5, statut: "en-cours", favori: false, priorite: 2 },
    { titre: "Delta", note: null, statut: "a-voir", favori: false, priorite: 1 },
  ],
};

test("Cinéma : la meilleure note à l'écran, le podium en affiches, plus de rangs avec le niveau", () => {
  const c = contenuCinema({ ...instantane, series }, { niveau: 1 });
  assert.equal(c.ecran.titre, "Alpha"); // à note égale, le favori d'abord
  assert.deepEqual(c.affiches.map((a) => a.titre), ["Alpha", "Charlie", "Bravo"]);
  assert.ok(c.affiches[0].fiche.lignes.includes("❤️ Dans tes favoris"));
  assert.deepEqual([c.rangs, c.places], [2, 4]);
  assert.deepEqual([contenuCinema({ ...instantane, series }, { niveau: 3 }).rangs], [4]);
  assert.equal(contenuCinema(instantane, { niveau: 1 }).ecran, null);
  const phrases = new Set(Array.from({ length: 8 }, (_, graine) => phraseProjectionniste({ ...instantane, series }, { graine })));
  assert.ok([...phrases].some((p) => p.includes("« Alpha »")));
  assert.ok([...phrases].some((p) => p.includes("« Delta »")));
});

const lieu = (nom, ville, cat, lat, lon, note = 4) => ({ nom, ville, cat, lat, lon, note });
const lieux = {
  total: 5,
  parCategorie: { restaurant: 2, bar: 2, ski: 1 },
  liste: [lieu("A", "Lyon", "bar", 45.7, 4.8), lieu("B", "Paris", "restaurant", 48.8, 2.3), lieu("C", "Lyon", "restaurant", 45.8, 4.9, 5), lieu("D", "", "ski", 45.9, 6.9), lieu("E", "Lyon", "bar", 45.75, 4.85)],
};

test("Bar : une punaise par ville, une coupe par catégorie, l'ardoise du dernier lieu", () => {
  assert.deepEqual(villesDe(lieux.liste).map((v) => [v.nom, v.n]), [["Lyon", 3], ["Paris", 1], ["Sans ville", 1]]);
  const c = contenuBar({ ...instantane, lieux }, { niveau: 1 });
  assert.equal(c.punaises.length, 3);
  for (const p of c.punaises) assert.ok(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1);
  const paris = c.punaises.find((p) => p.ville === "Paris");
  assert.ok(paris.y < c.punaises[0].y); // Paris est plus au nord que Lyon
  assert.deepEqual(c.trophees.map((t) => t.cat), ["restaurant", "bar", "ski"]);
  assert.deepEqual(c.dernier, { nom: "E", ville: "Lyon", cat: "bar" });
  assert.equal(c.tables, 2);
  const phrases = new Set(Array.from({ length: 8 }, (_, graine) => phraseBarman({ ...instantane, lieux }, { graine })));
  assert.ok([...phrases].some((p) => p.includes("surtout à Lyon : 3 adresses")));
  assert.ok([...phrases].some((p) => p.includes("coup de cœur : C")));
  assert.match(phraseBarman({ ...instantane, lieux: { total: 0, parCategorie: {}, liste: [] } }), /premi/);
});
