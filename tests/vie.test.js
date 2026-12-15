import { test } from "node:test";
import assert from "node:assert/strict";
import { nouvelEtat } from "../src/core/village.js";
import { niveauxDuVillage } from "../src/core/niveaux.js";
import { soldes } from "../src/core/economie.js";
import { acheterDeco, decosPosees, offreDeco } from "../src/core/achats.js";
import { detecterReussites, nouvelleQuete, quetesEnCours } from "../src/core/quetes.js";
import { phraseDuMaire, phrasesHabitants } from "../src/core/phrases.js";
import { depuis, recapVisite, resumeVisite } from "../src/core/recap.js";
import { instantaneDemo } from "../src/sources/demo.js";

const s0 = instantaneDemo(0);
const etat0 = () => nouvelEtat(s0, { date: s0.date, dotation: { pieces: 600, tickets: 60 } });

test("déco : achat unique, payé dans la monnaie de sa collection", () => {
  const e = etat0();
  const sol = soldes(s0, e);
  assert.equal(offreDeco("fontaine", e.journal, sol).possible, true);
  assert.match(offreDeco("phare", e.journal, { pieces: 100, tickets: 0 }).raison, /manque 400/);
  const { etat } = acheterDeco(e, "fanions", sol, s0.date);
  assert.ok(decosPosees(etat.journal).has("fanions"));
  assert.equal(soldes(s0, etat).tickets, sol.tickets - 20);
  assert.throws(() => acheterDeco(etat, "fanions", soldes(s0, etat), s0.date), /Déjà/);
  assert.throws(() => acheterDeco(etat, "licorne", sol, s0.date), /inconnue/);
});

test("les habitants parlent de mes données", () => {
  const e = etat0();
  const n = niveauxDuVillage(s0, e);
  const ctx = { instantane: s0, etat: e, niveaux: n, soldes: soldes(s0, e), quetes: quetesEnCours(s0, e), heure: 22, graine: 3 };
  const p = phrasesHabitants(ctx);
  assert.ok(p.length >= 5);
  assert.ok(p.some((x) => /étoile/.test(x)), "une série notée");
  assert.ok(p.some((x) => /Plus que/.test(x)), "une quête");
  assert.ok(p.some((x) => /tard/.test(x)), "l'heure");
  assert.match(phraseDuMaire(ctx), /maire/);
  // Une île sans aucune donnée a quand même quelque chose à dire.
  const vide = { ...s0, series: { vues: 0, notees: 0, liste: [] }, lieux: { total: 0, parCategorie: {}, liste: [] }, bourse: { positions: [], valeur: 0, plusValue: 0 } };
  assert.ok(phrasesHabitants({ instantane: vide, etat: null, heure: 14 }).length >= 1);
});

test("récap : rien la première fois, puis ce qui a changé", () => {
  let e = etat0();
  assert.deepEqual(recapVisite(null, s0, e, niveauxDuVillage(s0, e)), []);
  e = nouvelleQuete(e, s0, { nom: "Matelas", domaine: "epargne", cible: "livret", objectif: 50000, date: s0.date, id: "libre:m" }).etat;
  const ancien = resumeVisite(s0, e, niveauxDuVillage(s0, e), s0.date);
  assert.deepEqual(recapVisite(ancien, s0, e, niveauxDuVillage(s0, e)), [], "rien n'a bougé");

  const s1 = instantaneDemo(14);
  e = detecterReussites(s1, e, s1.date).etat;
  const lignes = recapVisite(ancien, s1, e, niveauxDuVillage(s1, e));
  const texte = lignes.join("\n");
  assert.match(texte, /€ épargnés → \+[\d   ]+ 🪙/);
  assert.match(texte, /séries? notées? → \+/);
  assert.match(texte, /quêtes? réussies?/);
  assert.match(texte, /Matelas : \d+ % \(\+\d+\)/);
});

test("depuis : durée lisible", () => {
  assert.equal(depuis("2026-12-15", "2026-12-15"), "aujourd'hui");
  assert.equal(depuis("2026-12-14", "2026-12-15"), "hier");
  assert.equal(depuis("2026-12-01", "2026-12-15"), "il y a 14 jours");
  assert.equal(depuis("2026-09-15", "2026-12-15"), "il y a 3 mois");
});
