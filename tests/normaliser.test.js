import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resumeFinance, valoriserBourse, resumeSeries, resumeLieux } from "../src/sources/normaliser.js";

const finance = JSON.parse(readFileSync(new URL("./fixtures/finance.json", import.meta.url)));

// Valeurs attendues obtenues en faisant tourner `computeYear` / `carryInFor`
// d'origine (Finance, index.html) sur tests/fixtures/finance.json.
test("Finance : mêmes soldes que l'application d'origine", () => {
  assert.deepEqual(resumeFinance(finance, "2025-12-20"), {
    parEnveloppe: { livret: 8001.25, pea: 4590.47, pel: 1123.34, cto: 0 },
    total: 13715.06,
    entreesCumulees: 5300,
  });
  assert.deepEqual(resumeFinance(finance, "2026-06-15"), {
    parEnveloppe: { livret: 10401.25, pea: 6248.79, pel: 1123.34, cto: 203.78 },
    total: 17977.16,
    entreesCumulees: 9400,
  });
  assert.deepEqual(resumeFinance(finance, "2026-12-01"), {
    parEnveloppe: { livret: 13056.28, pea: 7957.49, pel: 1148.62, cto: 208.93 },
    total: 22371.31,
    entreesCumulees: 13300,
  });
});

test("Finance : une année absente reprend la fin de la précédente", () => {
  const r = resumeFinance(finance, "2027-03-01");
  assert.equal(r.total, 22371.31);
  assert.equal(r.entreesCumulees, 13300);
});

test("Finance : copie brute du localStorage acceptée, données illisibles = zéro", () => {
  const emballe = { "compta.epargne.v1": JSON.stringify(finance) };
  assert.equal(resumeFinance(emballe, "2026-12-01").total, 22371.31);
  assert.deepEqual(resumeFinance(null, "2026-12-01"), {
    parEnveloppe: { livret: 0, pea: 0, pel: 0, cto: 0 }, total: 0, entreesCumulees: 0,
  });
});

test("Bourse : conversion USD, cours manuel prioritaire, cours manquant", () => {
  const cours = {
    taux: { EURUSD: 1.25 },
    valeurs: {
      MSFT: { prix: 500, veille: 400, devise: "USD", nom: "Microsoft" },
      ACA: { prix: 15, veille: 15, devise: "EUR" },
    },
  };
  const b = valoriserBourse(
    [
      { ticker: "MSFT", qte: 2, pru: 300 },
      { ticker: "ACA", qte: 10, pru: 12, cours: 20 },
      { ticker: "XYZ", qte: 1, pru: 50 },
    ],
    cours,
  );
  const [msft, aca, xyz] = b.positions;
  assert.equal(msft.valo, 800); // 2 × 500 $ / 1,25
  assert.equal(msft.pv, 200);
  assert.equal(msft.jour, 25);
  assert.equal(msft.nom, "Microsoft");
  assert.equal(aca.valo, 200); // cours manuel 20 €, pas 15 €
  assert.equal(xyz.manquant, true);
  assert.equal(b.valeur, 1000);
  assert.equal(b.investi, 720); // les lignes sans cours ne comptent pas
  assert.equal(b.plusValue, 280);
});

test("Series : vues, notées, statuts traduits", () => {
  const s = resumeSeries([
    { title: "A", rating: 4.5, status: "watched", poster: "https://x/a.jpg" },
    { title: "B", rating: null, status: "watched", poster: "javascript:alert(1)" },
    { title: "C", rating: 3, status: "watching" },
    { title: "D", status: "watchlist", priority: 1 },
  ]);
  assert.equal(s.vues, 2);
  assert.equal(s.notees, 2);
  assert.deepEqual(s.liste.map((x) => x.statut), ["vue", "vue", "en-cours", "a-voir"]);
  assert.equal(s.liste[1].affiche, null);
});

test("Menu : lieux valides comptés par catégorie", () => {
  const l = resumeLieux({
    places: [
      { name: "Chez A", lat: 1, lon: 2, cat: "restaurant" },
      { name: "Pub", lat: 1, lon: 2, cat: "bar" },
      { name: "Station", lat: 1, lon: 2, cat: "ski" },
      { name: "Cassé", lat: "x", lon: 2, cat: "bar" },
      { name: "Inconnu", lat: 1, lon: 2, cat: "zoo" },
    ],
  });
  assert.equal(l.total, 3);
  assert.deepEqual(l.parCategorie, { restaurant: 1, bar: 1, boite: 0, ski: 1, stade: 0 });
  assert.equal(resumeLieux(null).total, 0);
});
