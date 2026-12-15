import { test } from "node:test";
import assert from "node:assert/strict";
import { saisonDe } from "../src/core/saisons.js";

test("la saison suit le mois, Noël tout le mois de décembre", () => {
  assert.deepEqual(saisonDe("2026-12-15"), { saison: "hiver", noel: true });
  assert.deepEqual(saisonDe("2027-01-01"), { saison: "hiver", noel: false });
  assert.equal(saisonDe("2027-03-01").saison, "printemps");
  assert.equal(saisonDe("2027-06-30").saison, "ete");
  assert.equal(saisonDe("2027-09-01").saison, "automne");
  assert.equal(saisonDe("2027-11-30").saison, "automne");
});

test("une saison peut être forcée", () => {
  assert.deepEqual(saisonDe("2027-06-01", "noel"), { saison: "hiver", noel: true });
  assert.deepEqual(saisonDe("2027-06-01", "automne"), { saison: "automne", noel: false });
  assert.equal(saisonDe("2027-06-01", "n'importe quoi").saison, "ete");
});
