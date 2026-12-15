import { test } from "node:test";
import assert from "node:assert/strict";
import { nouvelEtat, validerEtat } from "../src/core/village.js";
import { soldes } from "../src/core/economie.js";
import { niveauxDuVillage, reglerSeuils, retablirSeuils, seuilsDe } from "../src/core/niveaux.js";
import {
  completerEtat, detecterReussites, historique, nombreReussies, nouvelleQuete,
  primeLibre, primePalier, primesDe, quetesEnCours, supprimerQuete,
} from "../src/core/quetes.js";

function instant({ total = 3000, livret = 2000, vues = 30, lieux = 60, bars = 5, entrees = 0 } = {}) {
  return {
    date: "2026-01-01",
    finance: { total, entreesCumulees: entrees, parEnveloppe: { livret, pea: total - livret, pel: 0, cto: 0 } },
    bourse: { valeur: 0, positions: [] },
    series: { vues, notees: 0, liste: [] },
    lieux: { total: lieux, parCategorie: { restaurant: 0, bar: bars, boite: 0, ski: 0, stade: 0 }, liste: [] },
  };
}
const depart = () => nouvelEtat(instant(), { date: "2026-01-01", dotation: { pieces: 0, tickets: 0 } });

test("les paliers déjà atteints à l'ouverture ne sont pas proposés", () => {
  const encours = quetesEnCours(instant(), depart());
  const ep = encours.find((q) => q.domaine === "epargne");
  assert.equal(ep.objectif, 5000); // 1 000 et 2 500 étaient déjà atteints
  assert.equal(encours.find((q) => q.domaine === "series").objectif, 50);
  assert.equal(encours.find((q) => q.domaine === "lieux").objectif, 100);
  assert.equal(ep.manque, 2000);
});

test("franchir des paliers les inscrit, avec leurs primes, une seule fois", () => {
  const e0 = depart();
  const { etat: e1, nouvelles } = detecterReussites(instant({ total: 10500, vues: 52 }), e0, "2026-05-01");
  assert.deepEqual(nouvelles.map((q) => q.id), [
    "auto:epargne:total:5000", "auto:epargne:total:7500", "auto:epargne:total:10000", "auto:series:vues:50",
  ]);
  assert.equal(nombreReussies(e1), 4);
  assert.deepEqual(primesDe(e1), { pieces: 250 + 350 + 500, tickets: 50 });
  // Rien de nouveau au second passage, même si la valeur redescend.
  const r = detecterReussites(instant({ total: 4000 }), e1, "2026-06-01");
  assert.equal(r.nouvelles.length, 0);
  assert.equal(r.etat, e1);
  assert.equal(nombreReussies(r.etat), 4);
});

test("les primes s'ajoutent aux soldes et font monter la mairie", () => {
  const { etat } = detecterReussites(instant({ total: 10500 }), depart(), "2026-05-01");
  assert.equal(soldes(instant({ total: 10500 }), etat).pieces, 1100);
  assert.equal(niveauxDuVillage(instant(), etat).mairie.niveau, 2); // 3 réussites, seuils 1 / 3 / 10
});

test("quête libre : création, prime selon le chemin restant, réussite", () => {
  const { etat, quete } = nouvelleQuete(depart(), instant(), {
    nom: "Matelas de sécurité", domaine: "epargne", cible: "livret", objectif: 10000, date: "2026-01-02", id: "libre:a",
  });
  assert.equal(quete.depart, 2000);
  assert.equal(quete.prime, 800);
  assert.equal(quetesEnCours(instant(), etat).find((q) => q.id === "libre:a").ratio, 0.2);
  const r = detecterReussites(instant({ total: 11000, livret: 10000 }), etat, "2026-09-01");
  assert.ok(r.nouvelles.some((q) => q.id === "libre:a"));
  assert.equal(historique(r.etat)[0].reussie, "2026-09-01");
  assert.throws(() => supprimerQuete(r.etat, "libre:a"), /ne peut pas/);
});

test("quête libre : objectif déjà atteint refusé, abandon possible", () => {
  assert.throws(() => nouvelleQuete(depart(), instant(), { domaine: "lieux", cible: "bar", objectif: 5, date: "x" }), /déjà atteint/);
  assert.throws(() => nouvelleQuete(depart(), instant(), { domaine: "lieux", cible: "inconnu", objectif: 5, date: "x" }));
  const { etat } = nouvelleQuete(depart(), instant(), { domaine: "lieux", cible: "bar", objectif: 20, date: "x", id: "libre:b" });
  assert.equal(etat.quetes[0].nom, "Bars");
  assert.equal(etat.quetes[0].prime, 75 - 75 % 10); // 15 bars × 5
  assert.equal(supprimerQuete(etat, "libre:b").quetes.length, 0);
});

test("barème des primes", () => {
  assert.equal(primePalier("pieces", 1000), 250);
  assert.equal(primePalier("pieces", 200000), 2500);
  assert.equal(primePalier("tickets", 10), 50);
  assert.equal(primePalier("tickets", 500), 300);
  assert.equal(primeLibre("pieces", 120), 0);
  assert.equal(primeLibre("pieces", 90000), 2500);
});

test("un état ouvert avant les quêtes est complété sans paliers rétroactifs", () => {
  const ancien = depart();
  delete ancien.depart.paliers;
  assert.equal(quetesEnCours(instant(), ancien).length, 0);
  const { etat, change } = completerEtat(ancien, instant({ total: 12000 }));
  assert.ok(change);
  assert.equal(quetesEnCours(instant({ total: 12000 }), etat)[0].objectif, 15000);
  assert.equal(completerEtat(etat, instant()).change, false);
});

test("quêtes et réussites survivent au stockage", () => {
  let { etat } = nouvelleQuete(depart(), instant(), { domaine: "series", cible: "vues", objectif: 40, date: "x", id: "libre:c" });
  etat = detecterReussites(instant({ total: 6000 }), etat, "2026-02-01").etat;
  const relu = validerEtat(JSON.parse(JSON.stringify(etat)));
  assert.deepEqual(relu, etat);
  assert.equal(validerEtat({ ...etat, quetes: [{ id: 3 }, ...etat.quetes] }).quetes.length, etat.quetes.length);
});

test("réglage des seuils : validé, enregistré, rétabli", () => {
  const e = reglerSeuils(depart(), "maison", ["2000", 8000, 15000]);
  assert.deepEqual(seuilsDe("maison", e), [2000, 8000, 15000]);
  assert.throws(() => reglerSeuils(depart(), "maison", [2000, 1000, 15000]), /croissant/);
  assert.throws(() => reglerSeuils(depart(), "maison", [2000, 8000]), /3 seuils/);
  assert.deepEqual(reglerSeuils(e, "maison", [5000, 10000, 20000]).seuils, {}, "revenir aux valeurs d'origine efface la surcharge");
  assert.deepEqual(retablirSeuils(e).seuils, {});
});

test("objectif daté : rythme mensuel, avance ou retard", async () => {
  const { rythme, aTemps } = await import("../src/core/quetes.js");
  const { etat } = nouvelleQuete(depart(), instant(), {
    domaine: "epargne", cible: "livret", objectif: 8000, echeance: "2026-12", date: "2026-01-01", id: "libre:d",
  });
  assert.equal(etat.quetes[0].echeance, "2026-12");

  // Mi-parcours (1er juillet) : il faudrait être à ~4 975 € (181 jours sur 365). 6 000 € → en avance.
  const enJuillet = { ...instant(), date: "2026-07-01", finance: { ...instant().finance, parEnveloppe: { livret: 6000 } } };
  const q = quetesEnCours(enJuillet, etat, "2026-07-01").find((x) => x.id === "libre:d");
  assert.equal(q.rythme.moisRestants, 5);
  assert.equal(q.rythme.parMois, 2000 / 6, "juillet à décembre compris");
  assert.ok(Math.abs(q.rythme.attendu - 4975) < 5, `attendu ≈ 4 975 € (${q.rythme.attendu})`);
  assert.ok(q.rythme.ecart > 0);
  assert.equal(q.rythme.depassee, false);

  // Échéance dépassée.
  const tard = rythme({ ...q, valeur: 7000 }, "2027-01-01");
  assert.equal(tard.depassee, true);
  assert.equal(tard.parMois, 1000);

  // Sans échéance : pas de rythme. Réussite à temps ou non.
  assert.equal(rythme({ ...q, echeance: undefined }, "2026-07-01"), null);
  assert.equal(aTemps({ echeance: "2026-12", reussie: "2026-12-31" }), true);
  assert.equal(aTemps({ echeance: "2026-12", reussie: "2027-01-01" }), false);
});

test("objectif daté : une échéance passée ou mal écrite est refusée", () => {
  const base = { domaine: "epargne", cible: "livret", objectif: 8000, date: "2026-03-10" };
  assert.throws(() => nouvelleQuete(depart(), instant(), { ...base, echeance: "2026-02" }), /échéance/);
  assert.throws(() => nouvelleQuete(depart(), instant(), { ...base, echeance: "2026-13" }), /échéance/);
  assert.equal(nouvelleQuete(depart(), instant(), { ...base, echeance: "2026-03" }).quete.echeance, "2026-03");
  assert.equal(nouvelleQuete(depart(), instant(), { ...base, echeance: "" }).quete.echeance, undefined);
  // Elle survit au stockage.
  const { etat } = nouvelleQuete(depart(), instant(), { ...base, echeance: "2027-06" });
  assert.equal(validerEtat(JSON.parse(JSON.stringify(etat))).quetes[0].echeance, "2027-06");
});
