import { test } from "node:test";
import assert from "node:assert/strict";
import { niveau, progression, seuilsDe, niveauxDuVillage } from "../src/core/niveaux.js";
import { instantaneDemo } from "../src/sources/demo.js";

test("niveau 0 sous le premier seuil, puis un niveau par seuil franchi", () => {
  const seuils = [5000, 10000, 20000];
  assert.equal(niveau(0, seuils), 0);
  assert.equal(niveau(4999.99, seuils), 0);
  assert.equal(niveau(5000, seuils), 1);
  assert.equal(niveau(12000, seuils), 2);
  assert.equal(niveau(20000, seuils), 3);
  assert.equal(niveau(1e9, seuils), 3);
});

test("ajouter un seuil ajoute un niveau", () => {
  assert.equal(niveau(50000, [5000, 10000, 20000, 40000]), 4);
});

test("progression vers le niveau suivant", () => {
  const p = progression(7500, [5000, 10000, 20000]);
  assert.equal(p.niveau, 1);
  assert.equal(p.prochainSeuil, 10000);
  assert.equal(p.manque, 2500);
  assert.equal(p.ratio, 0.5);
});

test("au niveau maximum, plus de seuil suivant", () => {
  const p = progression(30000, [5000, 10000, 20000]);
  assert.equal(p.niveau, 3);
  assert.equal(p.prochainSeuil, null);
  assert.equal(p.ratio, 1);
});

test("les seuils de l'état remplacent ceux des réglages", () => {
  assert.deepEqual(seuilsDe("maison", {}), [5000, 10000, 20000]);
  assert.deepEqual(seuilsDe("maison", { seuils: { maison: [1, 2] } }), [1, 2]);
  assert.deepEqual(seuilsDe("maison", { seuils: { maison: ["x"] } }), [5000, 10000, 20000]);
});

test("niveaux du village calculés pour chaque bâtiment", () => {
  const n = niveauxDuVillage(instantaneDemo(0), {});
  assert.deepEqual(Object.keys(n).sort(), ["bar", "bourse", "cinema", "mairie", "maison"]);
  assert.equal(n.maison.niveau, 0);
  assert.equal(n.mairie.niveau, 0);
});
