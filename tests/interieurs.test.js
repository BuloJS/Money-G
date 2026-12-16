import { test } from "node:test";
import assert from "node:assert/strict";
import { accesInterieur, contenuMaison, phraseOccupant } from "../src/core/interieurs.js";
import { nouvelEtat } from "../src/core/village.js";
import { declarerVoiture } from "../src/core/possessions.js";

const instantane = {
  date: "2026-01-01",
  finance: { total: 12000, entreesCumulees: 0, parEnveloppe: { livret: 9000, pea: 3000, pel: 0, cto: 0 } },
  bourse: { positions: [] },
  series: { notees: 0, liste: [] },
  lieux: { total: 0 },
};
const etat = () => nouvelEtat(instantane, { date: "2026-01-01" });

test("la cabane de la maison se visite dès le niveau 0, pas encore les autres bâtiments", () => {
  assert.deepEqual(accesInterieur("maison", 0), { ouvert: true, raison: null });
  assert.equal(accesInterieur("bourse", 2).raison, "bientot");
});

test("une tirelire par enveloppe, la plus remplie à pleine taille", () => {
  const c = contenuMaison(instantane, etat(), { niveau: 1 });
  assert.deepEqual(c.tirelires.map((t) => t.id), ["livret", "pea", "pel", "cto"]);
  assert.equal(c.tirelires[0].taille, 1);
  assert.equal(c.tirelires[1].taille, Math.sqrt(3000 / 9000));
  assert.equal(c.tirelires[2].solde, 0);
  assert.match(c.tirelires[1].fiche.lignes[1], /^25 % de ton épargne$/);
  assert.equal(c.tirelires[2].fiche.lignes[0], "Vide pour l'instant");
  assert.equal(c.epargne, 12000);
});

test("le cadre montre le patrimoine, la voiture n'entre qu'avec le garage", () => {
  const e = declarerVoiture(etat(), { possede: true, valeur: 8000, date: "2026-01-01" });
  assert.equal(contenuMaison(instantane, e, { niveau: 0 }).voiture, null);
  const c = contenuMaison(instantane, e, { niveau: 2 });
  assert.equal(c.cadre.total, 20000);
  assert.ok(c.voiture.modele);
  assert.ok(c.etage && c.garage);
  assert.ok(c.cadre.fiche.lignes.some((l) => l.startsWith("Voiture")));
});

test("les occupants parlent de l'épargne, le chat ronronne", () => {
  const ctx = { instantane, etat: etat(), heure: 14 };
  const phrases = new Set(Array.from({ length: 10 }, (_, graine) => phraseOccupant("occupant:toi", { ...ctx, graine })));
  assert.ok([...phrases].some((p) => /12\s000 €/.test(p)));
  assert.ok([...phrases].some((p) => p.includes("Livret")));
  assert.ok([...phrases].some((p) => p.includes("s'agrandit"))); // prochain seuil : 20 000 €
  assert.equal(phraseOccupant("occupant:chat", { ...ctx, graine: 0 }), "Miaou !");
  assert.match(phraseOccupant("occupant:chat", { ...ctx, heure: 23, graine: 0 }), /dort/);
});
