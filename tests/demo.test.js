import { test } from "node:test";
import assert from "node:assert/strict";
import { instantaneDemo, dateDuMois, MOIS_MAX } from "../src/sources/demo.js";
import { niveauxDuVillage } from "../src/core/niveaux.js";
import { validerEtat, nouvelEtat } from "../src/core/village.js";

test("l'instantané de démo a la forme commune", () => {
  const s = instantaneDemo(0);
  assert.equal(typeof s.date, "string");
  for (const e of ["livret", "pea", "pel", "cto"]) assert.ok(Number.isFinite(s.finance.parEnveloppe[e]));
  assert.ok(Number.isFinite(s.finance.total));
  assert.ok(Number.isFinite(s.finance.entreesCumulees));
  assert.ok(Number.isFinite(s.bourse.valeur));
  assert.ok(Array.isArray(s.bourse.positions));
  assert.ok(Number.isFinite(s.series.vues));
  assert.ok(Number.isFinite(s.series.notees));
  assert.ok(Number.isFinite(s.lieux.total));
});

test("déterministe : le même mois donne le même instantané", () => {
  assert.deepEqual(instantaneDemo(17), instantaneDemo(17));
});

test("la maison passe par tous ses niveaux pendant la démo", () => {
  const vus = new Set();
  for (let m = 0; m <= MOIS_MAX; m++) vus.add(niveauxDuVillage(instantaneDemo(m), {}).maison.niveau);
  assert.deepEqual([...vus].sort(), [0, 1, 2, 3]);
});

test("le retrait du mois 20 fait baisser les entrées", () => {
  assert.ok(instantaneDemo(21).finance.entreesCumulees < instantaneDemo(20).finance.entreesCumulees);
});

test("dates des mois", () => {
  assert.equal(dateDuMois(0), "2026-01-01");
  assert.equal(dateDuMois(13), "2027-02-01");
});

test("un état valide survit à JSON, un état abîmé est refusé", () => {
  const e = nouvelEtat(instantaneDemo(0), { date: "2026-01-01" });
  assert.deepEqual(validerEtat(JSON.parse(JSON.stringify(e))), e);
  assert.equal(validerEtat(null), null);
  assert.equal(validerEtat({ version: 1 }), null);
  assert.equal(validerEtat({ ...e, version: 99 }), null);
});
