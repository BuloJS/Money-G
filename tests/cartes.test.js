import { test } from "node:test";
import assert from "node:assert/strict";
import { ajouterCarte, cartesTriees, modifierCarte, supprimerCarte, valeurCollection } from "../src/core/cartes.js";
import { patrimoine } from "../src/core/possessions.js";
import { nouvelEtat, validerEtat } from "../src/core/village.js";

const instantane = {
  date: "2026-12-15",
  finance: { total: 1000, entreesCumulees: 0, parEnveloppe: { livret: 1000 } },
  series: { notees: 0 },
  lieux: { total: 0 },
};
const etat = () => nouvelEtat(instantane, { date: "2026-12-15" });

test("ajouter des cartes : valeur × quantité, triées par valeur", () => {
  let e = etat();
  assert.equal(valeurCollection(e), 0);
  e = ajouterCarte(e, { nom: "Carte A", numero: "4/102", valeur: "120,50", type: "feu" }, { id: "a" }).etat;
  e = ajouterCarte(e, { nom: "Carte B", numero: "58/102", valeur: "15", quantite: "3", type: "eau" }, { id: "b" }).etat;
  assert.equal(valeurCollection(e), 120.5 + 45);
  assert.deepEqual(cartesTriees(e).map((c) => c.id), ["a", "b"]);
  assert.equal(e.cartes[0].numero, "4/102");
});

test("champs invalides refusés, type inconnu → incolore", () => {
  assert.throws(() => ajouterCarte(etat(), { nom: "", valeur: 3 }), /nom/);
  assert.throws(() => ajouterCarte(etat(), { nom: "X", valeur: "" }), /valeur/);
  assert.throws(() => ajouterCarte(etat(), { nom: "X", valeur: -2 }), /valeur/);
  assert.throws(() => ajouterCarte(etat(), { nom: "X", valeur: 2, quantite: 0 }), /Quantité/);
  assert.equal(ajouterCarte(etat(), { nom: "X", valeur: 2, type: "??" }).carte.type, "incolore");
});

test("modifier et supprimer une carte", () => {
  let e = ajouterCarte(etat(), { nom: "Carte A", valeur: 10 }, { id: "a" }).etat;
  e = modifierCarte(e, "a", { nom: "Carte A", numero: "1/1", valeur: 25, quantite: 2, type: "psy" }).etat;
  assert.equal(valeurCollection(e), 50);
  assert.equal(e.cartes[0].type, "psy");
  e = supprimerCarte(e, "a");
  assert.equal(e.cartes.length, 0);
  assert.throws(() => supprimerCarte(e, "a"), /introuvable/);
});

test("la collection compte dans le bilan du patrimoine et survit au stockage", () => {
  const e = ajouterCarte(etat(), { nom: "Carte A", valeur: 300 }, { id: "a" }).etat;
  const b = patrimoine(instantane, e);
  assert.equal(b.lignes.find((l) => l.id === "cartes").valeur, 300);
  assert.equal(b.total, 1300);
  const relu = validerEtat(JSON.parse(JSON.stringify(e)));
  assert.equal(relu.cartes[0].nom, "Carte A");
  const ancien = etat();
  delete ancien.cartes;
  assert.deepEqual(validerEtat(ancien).cartes, []);
});
