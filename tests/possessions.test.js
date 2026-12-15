import { test } from "node:test";
import assert from "node:assert/strict";
import { declarerVoiture, modeleVoiture, patrimoine, voitureDe } from "../src/core/possessions.js";
import { nouvelEtat, validerEtat } from "../src/core/village.js";

const instantane = {
  date: "2026-01-01",
  finance: { total: 12000, entreesCumulees: 0, parEnveloppe: { livret: 12000 } },
  series: { notees: 0 },
  lieux: { total: 0 },
};
const etat = () => nouvelEtat(instantane, { date: "2026-01-01" });

test("un nouveau village n'a pas de voiture", () => {
  assert.equal(voitureDe(etat()), null);
  assert.equal(patrimoine(instantane, etat()).total, 12000);
  assert.equal(patrimoine(instantane, etat()).voiture, 0);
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

test("bilan : PEA et CTO à leur valeur de marché, sans double comptage", () => {
  const avecBourse = {
    ...instantane,
    finance: { total: 15000, entreesCumulees: 0, parEnveloppe: { livret: 8000, pel: 1000, pea: 5000, cto: 1000 } },
    bourse: {
      valeur: 7200, plusValue: 1200,
      positions: [
        { ticker: "A", manquant: false, valo: 7200, investi: 6000 },
        { ticker: "B", manquant: true, valo: 0, investi: 300 },
      ],
    },
  };
  const b = patrimoine(avecBourse, etat());
  const ligne = (id) => b.lignes.find((l) => l.id === id).valeur;
  assert.equal(ligne("placements"), 7500, "valeur Bourse + ligne sans cours au prix d'achat");
  assert.equal(b.placements.source, "bourse");
  assert.equal(b.total, 8000 + 1000 + 7500, "les versements PEA/CTO de Finance ne s'ajoutent pas");

  const sansBourse = { ...avecBourse, bourse: { valeur: 0, plusValue: 0, positions: [] } };
  assert.equal(patrimoine(sansBourse, etat()).placements.source, "finance");
  assert.equal(patrimoine(sansBourse, etat()).total, 15000);
});

test("bilan : voiture et biens SCI acquis (seulement acquis)", () => {
  let e = declarerVoiture(etat(), { possede: true, valeur: 9000, date: "2026-02-01" });
  e = { ...e, sci: [
    { parcelle: "sci1", nom: "T2", prix: 150000, apport: 20000, acquise: "2026-05-01" },
    { parcelle: "sci2", nom: "Studio", prix: 90000, apport: 10000, acquise: null },
  ] };
  const b = patrimoine(instantane, e);
  assert.equal(b.lignes.find((l) => l.id === "sci").valeur, 150000);
  assert.equal(b.biens, 1);
  assert.equal(b.total, 12000 + 9000 + 150000);
});
