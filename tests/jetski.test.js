import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BOSSES, DEPART, ILOTS, LIMITE, VITESSE_MAX, hauteurMer, messageSaut, noterBalade, nouveauJetski, pas, rivage, rivageCircuit, validerJeux,
} from "../src/core/jetski.js";
import { DECOS } from "../src/core/reglages.js";
import { ILE_CIRCUIT, VERSION_PISTE, surIleCircuit } from "../src/core/geographie.js";
import { validerEtat } from "../src/core/village.js";
import { acheterDeco } from "../src/core/achats.js";

// Gaz tenus (↑ ou Z) : le pilotage normal. `lache` : on ne touche à rien.
const rien = { gauche: false, droite: false, frein: false, saut: false, gaz: true };
const lache = { ...rien, gaz: false };
const DT = 1 / 60;

function rouler(s, entrees, secondes, t0 = 0) {
  const evenements = [];
  let t = t0;
  for (let i = 0; i < Math.round(secondes / DT); i++) {
    t += DT;
    const r = pas(s, typeof entrees === "function" ? entrees(i) : entrees, DT, t);
    s = r.etat;
    evenements.push(...r.evenements);
  }
  return { s, evenements };
}

test("jet ski : sans les gaz il reste au ponton ; lâchés en route, il glisse puis s'arrête", () => {
  const arret = rouler(nouveauJetski(), lache, 1).s;
  assert.equal(arret.v, 0);
  assert.ok(Math.abs(arret.z - DEPART.z) < 1e-9, "il n'a pas bougé");
  const lance = { ...nouveauJetski(), v: 10 };
  const un = rouler(lance, lache, 0.5).s;
  assert.ok(un.v > 0.7 * lance.v && un.v < lance.v, `il glisse : ${un.v.toFixed(1)}`);
  assert.equal(rouler(lance, lache, 8).s.v, 0, "puis il s'arrête");
});

test("jet ski : gaz tenus, il part du ponton et accélère vers le large", () => {
  const { s } = rouler(nouveauJetski(), rien, 1);
  assert.equal(s.x, DEPART.x);
  assert.ok(s.z > DEPART.z + 3, "il a avancé vers le sud");
  assert.ok(s.v > 0.5 * VITESSE_MAX && s.v <= VITESSE_MAX);
  assert.equal(s.enLair, false);
});

test("jet ski : tourner à droite, vu de derrière, part vers la droite", () => {
  // Cap 0 : on regarde vers +z ; la droite est alors -x.
  const depart = { ...nouveauJetski(), v: 8 };
  const { s } = rouler(depart, { ...rien, droite: true }, 0.5);
  assert.ok(s.x < -0.3, `x = ${s.x}`);
  const g = rouler(depart, { ...rien, gauche: true }, 0.5).s;
  assert.ok(g.x > 0.3);
});

test("jet ski : la plage et le large le retiennent", () => {
  // Droit sur l'île depuis l'est : on finit le long du rivage, jamais dessus.
  let s = { ...nouveauJetski(), x: 30, z: 0, cap: -Math.PI / 2, v: 12 };
  const { s: fin } = rouler(s, rien, 4);
  const r = Math.hypot(fin.x, fin.z);
  assert.ok(r >= rivage(Math.atan2(fin.z, fin.x)) - 1e-6);
  s = { ...nouveauJetski(), x: 0, z: 40, cap: 0, v: 12 };
  const loin = rouler(s, rien, 5).s;
  assert.ok(Math.hypot(loin.x, loin.z) <= LIMITE + 1e-6);
});

test("jet ski : on ne traverse pas le ponton", () => {
  const s = { ...nouveauJetski(), x: 6, z: 21, cap: -Math.PI / 2, v: 10 };
  const { s: fin, evenements } = rouler(s, rien, 1.5);
  assert.ok(fin.x > 1.29, `x = ${fin.x}`);
  assert.ok(evenements.some((e) => e.type === "choc"));
});

// En pleine eau, à l'ouest, cap au nord : rien sur le chemin.
const auLarge = () => ({ ...nouveauJetski(), x: -30, z: 0, cap: Math.PI, v: 10 });

test("jet ski : la première bosse attend droit devant le ponton", () => {
  const { evenements } = rouler(nouveauJetski(), rien, 3);
  assert.equal(evenements[0]?.type, "bosse");
});

test("jet ski : petit saut au bouton, puis on retombe et on compte", () => {
  const depart = auLarge();
  const { s, evenements } = rouler(depart, (i) => ({ ...rien, saut: i === 0 }), 1.5);
  assert.deepEqual(evenements.filter((e) => e.type !== "choc").map((e) => e.type), ["saut", "atterrissage"]);
  const atterrissage = evenements.find((e) => e.type === "atterrissage");
  assert.ok(atterrissage.duree >= 0.5 && atterrissage.duree <= 0.8, `durée ${atterrissage.duree}`);
  assert.equal(s.sauts, 1);
  assert.equal(s.record, atterrissage.duree);
  assert.equal(s.enLair, false);
});

test("jet ski : une bosse prise dans l'axe fait décoller haut, une vrille passe", () => {
  const b = BOSSES[1];
  const ax = Math.sin(b.rot);
  const az = Math.cos(b.rot);
  const depart = { ...nouveauJetski(), x: b.x - ax * 6, z: b.z - az * 6, cap: b.rot, v: 13 };
  // Second appui en l'air : une vrille, finie avant de toucher l'eau.
  const { s, evenements } = rouler(depart, (i) => ({ ...rien, saut: i === 40 }), 3);
  const types = evenements.map((e) => e.type);
  assert.deepEqual(types.slice(0, 3), ["bosse", "figure", "atterrissage"]);
  const a = evenements.find((e) => e.type === "atterrissage");
  assert.ok(a.duree > 1, `durée ${a.duree}`);
  assert.equal(a.vrille, true);
  assert.equal(s.sauts, 1);
  assert.match(messageSaut(a), /Vrille/);
});

test("jet ski : il monte la pente de la bosse et décolle de la crête", () => {
  const b = BOSSES[1];
  const ax = Math.sin(b.rot);
  const az = Math.cos(b.rot);
  let s = { ...nouveauJetski(), x: b.x - ax * 6, z: b.z - az * 6, cap: b.rot, v: 13 };
  let surPente = 0;
  for (let i = 1; i < 90; i++) {
    const r = pas(s, rien, DT, i * DT);
    s = r.etat;
    if (r.evenements.some((e) => e.type === "bosse")) {
      const u = (s.x - b.x) * ax + (s.z - b.z) * az;
      assert.ok(Math.abs(u) < 0.9, `près de la crête (u = ${u.toFixed(2)})`);
      assert.ok(surPente >= 3, `il a monté la pente (${surPente} images)`);
      return;
    }
    if (s.y - hauteurMer(s.x, s.z, i * DT) > 0.2) surPente += 1;
  }
  assert.fail("pas de décollage");
});

test("jet ski : une vrille pas finie, c'est plouf (pas de record)", () => {
  const depart = auLarge();
  // Petit saut puis vrille tout de suite : pas le temps de finir le tour.
  const { s, evenements } = rouler(depart, (i) => ({ ...rien, saut: i === 0 || i === 20 }), 0.8);
  assert.ok(evenements.some((e) => e.type === "plouf"));
  assert.equal(s.sauts, 0);
  assert.ok(s.v < 6);
});

test("jet ski : il suit la houle quand il est sur l'eau", () => {
  const { s } = rouler(nouveauJetski(), rien, 1);
  assert.ok(Math.abs(s.y - hauteurMer(s.x, s.z, 1)) < 1e-9);
});

test("jet ski : s'achète une fois à la boutique, en pièces", () => {
  const d = DECOS.find((x) => x.id === "jetski");
  assert.equal(d.collection, "port");
  assert.equal(d.prix, 800);
  const etat = validerEtat({ version: 1, depart: { entreesCumulees: 0, seriesNotees: 0, lieux: 0 }, dotation: { pieces: 0, tickets: 0 } });
  assert.throws(() => acheterDeco(etat, "jetski", { pieces: 799, tickets: 0 }, "2026-12-16"));
  const r = acheterDeco(etat, "jetski", { pieces: 800, tickets: 0 }, "2026-12-16");
  assert.equal(r.achat.prix, 800);
});

test("jet ski : les records restent dans l'état du village", () => {
  const vide = { jetski: { record: 0, sauts: 0, figures: 0 }, circuit: { tour: 0, tours: 0, piste: VERSION_PISTE }, secret: { decouverte: false, tunnel: false }, avion: { poses: 0, plusLong: 0 } };
  assert.deepEqual(validerJeux(undefined), vide);
  assert.deepEqual(validerJeux({ jetski: { record: -2, sauts: "x" } }), vide);
  const base = { version: 1, depart: { entreesCumulees: 0, seriesNotees: 0, lieux: 0 }, dotation: { pieces: 0, tickets: 0 } };
  assert.deepEqual(validerEtat(base).jeux, vide);
  const e1 = noterBalade(validerEtat(base), { record: 1.3, sauts: 4, figures: 3 });
  assert.deepEqual(e1.jeux.jetski, { record: 1.3, sauts: 4, figures: 3 });
  const e2 = noterBalade(e1, { record: 0.9, sauts: 2, figures: 1 });
  assert.deepEqual(e2.jeux.jetski, { record: 1.3, sauts: 6, figures: 3 });
  assert.equal(noterBalade(e2, { record: 0, sauts: 0 }), null);
  assert.deepEqual(validerEtat(e2).jeux, e2.jeux);
});

// Devant le premier méga-tremplin, lancé à fond dans son axe.
function devantMega() {
  const b = BOSSES.find((x) => x.mega);
  const ax = Math.sin(b.rot);
  const az = Math.cos(b.rot);
  return { ...nouveauJetski(), x: b.x - ax * 8, z: b.z - az * 8, cap: b.rot, v: 13 };
}

test("jet ski : un méga-tremplin envoie bien plus haut et plus longtemps", () => {
  const { evenements } = rouler(devantMega(), rien, 4);
  assert.equal(evenements[0].type, "mega");
  const a = evenements.find((e) => e.type === "atterrissage");
  assert.ok(a.duree >= 1.6, `durée ${a.duree}`);
});

test("jet ski : figures enchaînées sur un méga-tremplin (vrille + tonneau)", () => {
  // Une vrille au bouton, puis tenir à droite un moment : un tonneau, fini tout seul.
  const entrees = (i) => ({ ...rien, saut: i === 45, droite: i > 50 && i < 60 });
  const { s, evenements } = rouler(devantMega(), entrees, 4);
  const a = evenements.find((e) => e.type === "atterrissage");
  assert.ok(a, JSON.stringify(evenements.map((e) => e.type)));
  assert.deepEqual(a.tours, { vrille: 1, tonneau: 1, salto: 0 });
  assert.equal(a.total, 2);
  assert.equal(s.recordFigures, 2);
  assert.match(messageSaut(a), /Vrille \+ 🔄 Tonneau/);
});

test("jet ski : un salto en tenant les deux côtés", () => {
  const entrees = (i) => ({ ...rien, gauche: i > 45 && i < 55, droite: i > 45 && i < 55 });
  const { evenements } = rouler(devantMega(), entrees, 4);
  const a = evenements.find((e) => e.type === "atterrissage" || e.type === "plouf");
  assert.equal(a.type, "atterrissage");
  assert.equal(a.tours.salto, 1);
  assert.equal(a.tours.tonneau, 0);
});

test("jet ski : l'île du circuit et les piles du pont arrêtent l'engin", () => {
  // Plein nord-ouest, vers l'île du circuit, en passant sous le pont.
  const cap = Math.atan2(-1, -1);
  const { s } = rouler({ ...nouveauJetski(), x: -22, z: -16, cap, v: 13 }, rien, 4);
  const cx = s.x - ILE_CIRCUIT.x;
  const cz = s.z - ILE_CIRCUIT.z;
  assert.ok(Math.hypot(cx, cz) >= rivageCircuit(Math.atan2(cz, cx)) - 1e-6);
});

test("jet ski : le guidon se tourne progressivement (pas de coup de guidon)", () => {
  const depart = { ...nouveauJetski(), v: 10 };
  const un = pas(depart, { ...rien, droite: true }, DT, 0).etat;
  assert.ok(un.guidon > 0 && un.guidon < 0.2, `guidon ${un.guidon}`);
  const tenu = rouler(depart, { ...rien, droite: true }, 0.4).s;
  assert.ok(tenu.guidon > 0.95);
  const lache = rouler(tenu, rien, 0.3).s;
  assert.ok(Math.abs(lache.guidon) < 0.01, "il se redresse tout seul");
});

test("jet ski : guidon lâché, l'aimant cale l'engin sur le tremplin droit devant", () => {
  // 14 m avant un tremplin, décalé de côté et un peu de travers : sans aimant, on le raterait.
  const b = BOSSES[1];
  const ax = Math.sin(b.rot);
  const az = Math.cos(b.rot);
  const x = b.x - ax * 14 + az * 2.4;
  const z = b.z - az * 14 - ax * 2.4;
  const s0 = { ...nouveauJetski(), x, z, cap: b.rot + 0.08, v: 10 };
  const { evenements } = rouler(s0, rien, 2);
  assert.ok(evenements.some((e) => e.type === "bosse"), "il a décollé du tremplin");
});

test("jet ski : tremplins et îlots restent dans l'eau, loin de l'île du circuit", () => {
  for (const b of [...BOSSES, ...ILOTS]) assert.ok(!surIleCircuit(b.x, b.z, -(b.r ?? 5) - 2), `${b.x}, ${b.z}`);
});

test("jet ski : Maj tenue, le boost pousse au-delà de la vitesse max", async () => {
  const { nouveauJetski, pas, VITESSE_MAX } = await import("../src/core/jetski.js");
  let s = { ...nouveauJetski(0), v: VITESSE_MAX };
  const ev = [];
  for (let k = 0; k < 60; k++) {
    const r = pas(s, { gauche: false, droite: false, frein: false, saut: false, boost: true }, 1 / 60, k / 60);
    s = r.etat;
    ev.push(...r.evenements);
  }
  assert.ok(s.v > VITESSE_MAX + 3, `boost : ${s.v.toFixed(1)}`);
  assert.ok(ev.some((e) => e.type === "boost"));
});

test("combos : des figures enchaînées sans traîner au sol ; une figure ratée ou une pause les arrête", async () => {
  const { COMBO, compterCombo, tempsCombo } = await import("../src/core/figures.js");
  const e = { enLair: false };
  assert.equal(compterCombo(e, 1, false), 1);
  tempsCombo(e, 1);
  assert.equal(compterCombo(e, 2, false), 2);
  assert.equal(compterCombo(e, 0, false), 2, "un saut sans figure ne casse pas le combo");
  tempsCombo(e, COMBO.fenetre + 0.1);
  assert.equal(e.combo, 0, "trop longtemps au sol");
  compterCombo(e, 1, false);
  assert.equal(compterCombo(e, 0, true), 0, "raté : remis à zéro");
  const { bullePoints } = await import("../src/core/figures.js");
  assert.equal(bullePoints({ points: 300, combo: 3 }).detail, "🔥 Combo ×3");
  assert.equal(bullePoints({ points: 300, combo: 1 }).detail, "");
});

test("jet ski : retombé proprement, il garde presque toute sa vitesse", () => {
  const depart = auLarge();
  const { s, evenements } = rouler(depart, (i) => ({ ...rien, saut: i === 0 }), 1.2);
  assert.ok(evenements.some((e) => e.type === "atterrissage"));
  assert.ok(s.v > 9, `vitesse ${s.v.toFixed(1)}`);
});

test("jet ski : en sautant, on ne traverse jamais une bosse (on se pose dessus, ou elle fait mur)", async () => {
  const { ENFONCE, tailleBosse } = await import("../src/core/jetski.js");
  const { profilTremplin } = await import("../src/core/figures.js");
  for (const b of [BOSSES[1], BOSSES.find((x) => x.mega)]) {
    const taille = tailleBosse(b);
    const ax = Math.sin(b.rot);
    const az = Math.cos(b.rot);
    // Dans l'axe, par le côté et en biais, un petit saut juste avant la bosse.
    for (const angle of [0, Math.PI / 2, 0.8, -1.2, Math.PI]) {
      const cap = b.rot + angle;
      let s = { ...nouveauJetski(), x: b.x - Math.sin(cap) * 7, z: b.z - Math.cos(cap) * 7, cap, v: 12 };
      for (let i = 1; i < 120; i++) {
        s = pas(s, { ...rien, saut: i === 18 }, DT, i * DT).etat;
        const u = (s.x - b.x) * ax + (s.z - b.z) * az;
        const w = (s.x - b.x) * az - (s.z - b.z) * ax;
        if (Math.abs(u) < taille.longueur / 2 - 0.1 && Math.abs(w) < taille.largeur / 2 - 0.1) {
          const dessus = hauteurMer(b.x, b.z, i * DT) - ENFONCE + profilTremplin({ ...b, ...taille }, u);
          assert.ok(s.y > dessus - 0.3, `dans la bosse (angle ${angle}, image ${i})`);
        }
      }
    }
  }
});

test("points : figures et temps en l'air, multipliés par le combo ; rien sans figure", async () => {
  const { pointsSaut } = await import("../src/core/figures.js");
  assert.equal(pointsSaut({ vrille: 0, tonneau: 0, salto: 0 }, 2), 0);
  const un = pointsSaut({ vrille: 1, tonneau: 1, salto: 0 }, 1.5);
  assert.equal(un, 340);
  assert.equal(pointsSaut({ vrille: 1, tonneau: 1, salto: 0 }, 1.5, 3), 680);
  const { bullePoints } = await import("../src/core/figures.js");
  assert.deepEqual(bullePoints({ points: 340, recordPoints: true, combo: 2 }), { points: "+340", detail: "🔥 Combo ×2 · 🏆 Record" });
  assert.equal(bullePoints({ points: 0 }), null);
});
