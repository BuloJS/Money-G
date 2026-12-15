import { test } from "node:test";
import assert from "node:assert/strict";
import { nouvelEtat, validerEtat } from "../src/core/village.js";
import { detecterReussites, nombreReussies, primesDe } from "../src/core/quetes.js";
import { declarerProjet, marquerAcquise, projetDe, statutDe, suiviProjet, supprimerProjet } from "../src/core/sci.js";

const instant = (livret) => ({
  date: "2026-01-01",
  finance: { total: livret, entreesCumulees: 0, parEnveloppe: { livret, pea: 0, pel: 0, cto: 0 } },
  bourse: { valeur: 0, positions: [] },
  series: { vues: 0, notees: 0, liste: [] },
  lieux: { total: 0, parCategorie: {}, liste: [] },
});
const vide = () => nouvelEtat(instant(2000), { date: "2026-01-01" });
const studio = { nom: "Studio du port", prix: 90000, apport: 10000, loyer: 450 };

test("déclarer un chantier : mission et progression sur le Livret", () => {
  const e = declarerProjet(vide(), instant(2000), "sci1", studio, "2026-01-02");
  const p = projetDe(e, "sci1");
  assert.equal(statutDe(p), "chantier");
  assert.equal(p.enveloppe, "livret");
  assert.equal(p.prime, 800);
  const s = suiviProjet(instant(2000), p);
  assert.deepEqual([s.valeur, s.manque, s.ratio], [2000, 8000, 0.2]);
  assert.equal(Math.round(s.rendement * 1000), 60);
});

test("l'apport réuni construit la maison (prime, mairie), puis l'achat l'acquiert", () => {
  let e = declarerProjet(vide(), instant(2000), "sci2", studio, "2026-01-02");
  assert.throws(() => marquerAcquise(e, "sci2", "x"), /construit/);
  const r = detecterReussites(instant(10000), e, "2026-08-01");
  assert.equal(r.nouvelles.find((q) => q.type === "sci").nom, "Studio du port");
  e = r.etat;
  assert.equal(statutDe(projetDe(e, "sci2")), "construite");
  assert.equal(primesDe(e).pieces >= 800, true);
  assert.ok(nombreReussies(e) >= 1);
  // L'épargne redescend : la maison reste construite.
  assert.equal(detecterReussites(instant(3000), e, "2026-09-01").nouvelles.length, 0);
  e = marquerAcquise(e, "sci2", "2026-10-01");
  assert.equal(statutDe(projetDe(e, "sci2")), "acquise");
  assert.throws(() => declarerProjet(e, instant(3000), "sci2", studio, "x"), /acquis/);
  assert.throws(() => supprimerProjet(e, "sci2"), /acquis/);
  assert.deepEqual(validerEtat(JSON.parse(JSON.stringify(e))).sci, e.sci);
});

test("modifier garde le départ ; relever l'apport au-dessus repasse en chantier", () => {
  let e = declarerProjet(vide(), instant(2000), "sci1", studio, "2026-01-02");
  e = detecterReussites(instant(10000), e, "2026-03-01").etat;
  e = declarerProjet(e, instant(10000), "sci1", { ...studio, apport: 9000 }, "2026-03-02");
  assert.equal(projetDe(e, "sci1").construite, "2026-03-01");
  assert.equal(projetDe(e, "sci1").depart, 2000);
  e = declarerProjet(e, instant(10000), "sci1", { ...studio, apport: 15000 }, "2026-03-03");
  assert.equal(statutDe(projetDe(e, "sci1")), "chantier");
  assert.equal(supprimerProjet(e, "sci1").sci.length, 0);
});

test("un objectif déjà atteint à la déclaration ne rapporte rien", () => {
  const e = declarerProjet(vide(), instant(20000), "sci3", studio, "2026-01-02");
  assert.equal(projetDe(e, "sci3").prime, 0);
});

test("champs invalides refusés", () => {
  assert.throws(() => declarerProjet(vide(), instant(0), "sci1", { ...studio, nom: " " }, "x"), /nom/);
  assert.throws(() => declarerProjet(vide(), instant(0), "sci1", { ...studio, apport: 100000 }, "x"), /dépasser/);
  assert.throws(() => declarerProjet(vide(), instant(0), "sci9", studio, "x"), /Parcelle/);
  assert.throws(() => declarerProjet(vide(), instant(0), "sci1", { ...studio, enveloppe: "crypto" }, "x"), /Enveloppe/);
});
