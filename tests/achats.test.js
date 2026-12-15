import { test } from "node:test";
import assert from "node:assert/strict";
import { materiauActuel, prochainMateriau, acheterMateriau } from "../src/core/achats.js";

const etatVide = { journal: [] };

test("tout commence en bois", () => {
  assert.equal(materiauActuel([], "maison"), "bois");
});

test("la pierre est plafonnée au niveau 2", () => {
  const offre = prochainMateriau("maison", 1, [], { pieces: 99999, tickets: 0 });
  assert.equal(offre.materiau.id, "pierre");
  assert.equal(offre.possible, false);
  assert.equal(offre.raison, "Disponible au niveau 2");
});

test("il faut assez de pièces", () => {
  const offre = prochainMateriau("maison", 2, [], { pieces: 700, tickets: 0 });
  assert.equal(offre.possible, false);
  assert.match(offre.raison, /Il te manque 300/);
});

test("le cinéma se paie en tickets", () => {
  const offre = prochainMateriau("cinema", 2, [], { pieces: 0, tickets: 200 });
  assert.equal(offre.monnaie, "tickets");
  assert.equal(offre.prix, 200);
  assert.equal(offre.possible, true);
});

test("acheter ajoute au journal sans modifier l'état d'origine", () => {
  const { etat, achat } = acheterMateriau(etatVide, "maison", 2, { pieces: 1000, tickets: 0 }, "2026-03-01");
  assert.equal(etatVide.journal.length, 0);
  assert.equal(etat.journal.length, 1);
  assert.deepEqual(achat, {
    quoi: "materiau", batiment: "maison", valeur: "pierre", prix: 1000, monnaie: "pieces", date: "2026-03-01",
  });
  assert.equal(materiauActuel(etat.journal, "maison"), "pierre");
  assert.equal(materiauActuel(etat.journal, "bourse"), "bois");
});

test("après la pierre vient la brique, puis plus rien", () => {
  let etat = etatVide;
  ({ etat } = acheterMateriau(etat, "maison", 3, { pieces: 5000 }, "d"));
  const offre = prochainMateriau("maison", 3, etat.journal, { pieces: 2500 });
  assert.equal(offre.materiau.id, "brique");
  assert.equal(offre.prix, 2500);
  ({ etat } = acheterMateriau(etat, "maison", 3, { pieces: 2500 }, "d"));
  assert.equal(prochainMateriau("maison", 3, etat.journal, { pieces: 1e6 }), null);
});

test("un achat interdit lève une erreur lisible", () => {
  assert.throws(
    () => acheterMateriau(etatVide, "maison", 0, { pieces: 1e6 }, "d"),
    /Disponible au niveau 2/,
  );
});

test("une baisse de niveau ne retire pas un matériau acheté", () => {
  const journal = [{ quoi: "materiau", batiment: "maison", valeur: "brique", prix: 2500, monnaie: "pieces" }];
  assert.equal(materiauActuel(journal, "maison"), "brique");
});
