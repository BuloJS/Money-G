import { test } from "node:test";
import assert from "node:assert/strict";
import { gains, depenses, soldes } from "../src/core/economie.js";
import { nouvelEtat } from "../src/core/village.js";

function instantane({ entrees = 0, notees = 0, lieux = 0 } = {}) {
  return {
    finance: { entreesCumulees: entrees, total: 0, parEnveloppe: {} },
    bourse: { valeur: 99999, positions: [], investi: 0 },
    series: { vues: notees, notees, liste: [] },
    lieux: { total: lieux, parCategorie: {}, liste: [] },
  };
}

const depart = instantane({ entrees: 10000, notees: 40, lieux: 140 });
const etat = nouvelEtat(depart, { dotation: { pieces: 1500, tickets: 200 }, date: "2026-01-01" });

test("seul ce qui arrive après l'ouverture compte", () => {
  assert.deepEqual(gains(depart, etat.depart), { pieces: 0, tickets: 0 });
  const s = soldes(depart, etat);
  assert.equal(s.pieces, 1500);
  assert.equal(s.tickets, 200);
});

test("1 € entré = 1 pièce ; série notée ou lieu = 10 tickets", () => {
  const plus = instantane({ entrees: 10500, notees: 42, lieux: 141 });
  assert.deepEqual(gains(plus, etat.depart), { pieces: 500, tickets: 30 });
});

test("la bourse ne rapporte rien", () => {
  const riche = instantane({ entrees: 10000, notees: 40, lieux: 140 });
  riche.bourse.valeur = 1e6;
  assert.deepEqual(gains(riche, etat.depart), { pieces: 0, tickets: 0 });
});

test("un retrait retire des pièces, sans descendre sous 0", () => {
  const retrait = instantane({ entrees: 9000, notees: 40, lieux: 140 });
  assert.equal(soldes(retrait, etat).pieces, 500);
  const gros = instantane({ entrees: 0, notees: 0, lieux: 0 });
  assert.equal(soldes(gros, etat).pieces, 0);
  assert.equal(soldes(gros, etat).tickets, 0);
});

test("les achats sont déduits, chacun dans sa monnaie", () => {
  const journal = [
    { quoi: "materiau", prix: 1000, monnaie: "pieces" },
    { quoi: "materiau", prix: 200, monnaie: "tickets" },
  ];
  assert.deepEqual(depenses(journal), { pieces: 1000, tickets: 200 });
  const s = soldes(depart, { ...etat, journal });
  assert.equal(s.pieces, 500);
  assert.equal(s.tickets, 0);
});

test("les primes de quêtes s'ajoutent", () => {
  assert.equal(soldes(depart, etat, { pieces: 250, tickets: 50 }).pieces, 1750);
});

test("la dotation est figée à la création et assainie", () => {
  const e = nouvelEtat(depart, { dotation: { pieces: -5, tickets: "300.9" }, date: "2026-01-01" });
  assert.deepEqual(e.dotation, { pieces: 0, tickets: 300 });
});
