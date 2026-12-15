import { test } from "node:test";
import assert from "node:assert/strict";
import { declarerVoiture, modeleVoiture, patrimoine, voitureDe } from "../src/core/possessions.js";
import { nouvelEtat, validerEtat } from "../src/core/village.js";

const instantane = {
  date: "2026-01-01",
  finance: { total: 12000, entreesCumulees: 0, parEnveloppe: {} },
  series: { notees: 0 },
  lieux: { total: 0 },
};
const etat = () => nouvelEtat(instantane, { date: "2026-01-01" });

test("un nouveau village n'a pas de voiture", () => {
  assert.equal(voitureDe(etat()), null);
  assert.deepEqual(patrimoine(instantane, etat()), { epargne: 12000, voiture: 0, total: 12000 });
});

test("déclarer puis retirer la voiture", () => {
  const avec = declarerVoiture(etat(), { possede: true, valeur: "8500", date: "2026-02-01" });
  assert.deepEqual(voitureDe(avec), { valeur: 8500, depuis: "2026-02-01" });
  assert.equal(patrimoine(instantane, avec).total, 20500);
  const sans = declarerVoiture(avec, { possede: false, valeur: 8500, date: "2026-03-01" });
  assert.equal(voitureDe(sans), null);
  assert.equal(voitureDe(avec).valeur, 8500, "l'état d'origine n'est pas modifié");
});

test("une valeur invalide est refusée", () => {
  assert.throws(() => declarerVoiture(etat(), { possede: true, valeur: "abc", date: "x" }));
  assert.throws(() => declarerVoiture(etat(), { possede: true, valeur: -1, date: "x" }));
});

test("le modèle dépend de la valeur", () => {
  assert.equal(modeleVoiture(4000).id, "citadine");
  assert.equal(modeleVoiture(10000).id, "berline");
  assert.equal(modeleVoiture(30000).id, "sportive");
});

test("la voiture survit au stockage, un état ancien reste lisible", () => {
  const avec = declarerVoiture(etat(), { possede: true, valeur: 15000, date: "2026-02-01" });
  assert.equal(validerEtat(JSON.parse(JSON.stringify(avec))).possessions.voiture.valeur, 15000);
  const ancien = etat();
  delete ancien.possessions;
  assert.deepEqual(validerEtat(ancien).possessions, { voiture: null });
  assert.equal(validerEtat({ ...etat(), possessions: { voiture: { valeur: "x" } } }).possessions.voiture, null);
});
