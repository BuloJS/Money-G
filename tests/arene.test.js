import { test } from "node:test";
import assert from "node:assert/strict";
import {
  A, BUMP, ECHELLE as E, HAUT_PISTE, NIV, PADS, SORTIE, TUNNEL, VIE,
  appliquerPanneaux, chocToupie, chocVoitures, classementArene, nouveauxPanneaux, nouvellePartieArene, nouvelleVoitureArene,
  panneauSous, pasPartieArene, pasVoitureArene, profil, resumerPanneaux, solArene,
} from "../src/core/arene.js";

// Un hasard rejouable.
function graine(n = 7) {
  let s = n;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
const RIEN = { gauche: false, droite: false, frein: false, gaz: false, boost: false, saut: false, esquive: 0 };
const monde = (extra = {}) => ({ panneaux: nouveauxPanneaux(), actif: true, temps: 10, ...extra });
const voiture = (x, z, cap, v = 0) => {
  const e = nouvelleVoitureArene({ id: "moi", x, z, cap });
  e.v = v;
  return e;
};

test("le terrain : un entonnoir lisse jusqu'aux grilles, puis la piste du bord au niveau des ponts", () => {
  let avant = profil(A.vortex);
  for (let r = A.vortex + 0.25; r <= NIV.r1; r += 0.25) {
    const y = profil(r);
    assert.ok(y >= avant - 1e-9, `ça monte à ${r}`);
    assert.ok((y - avant) / 0.25 < 0.45, `jamais plus raide que 24° (${r})`);
    avant = y;
  }
  assert.ok(Math.abs(profil(20 * E) - BUMP.base) < 1e-9);
  assert.equal(solArene(A.rayon + 10, 0), HAUT_PISTE); // sur le pont est
  const r = (A.rayon - 0.5) / Math.SQRT2;
  assert.ok(solArene(r, r) > HAUT_PISTE + E); // le virage relevé, entre deux portes
});

test("au fond du tunnel, on ressort par celui d'en face, tourné vers l'arène, avec son élan", () => {
  const e = voiture(TUNNEL - 0.5, 0, Math.PI / 2, 15);
  const m = monde();
  let tunnel = false;
  for (let k = 0; k < 20 && !tunnel; k++) tunnel = pasVoitureArene(e, { ...RIEN, gaz: true }, 1 / 60, m).some((ev) => ev.type === "tunnel");
  assert.ok(tunnel);
  assert.ok(e.x < -SORTIE + 1 && e.x > -TUNNEL);
  assert.ok(e.v > 10);
  for (let k = 0; k < 60; k++) pasVoitureArene(e, { ...RIEN, gaz: true }, 1 / 60, m);
  assert.ok(e.x > -SORTIE + 5, "elle repart vers l'arène");
});

test("le tremplin du pont lance vers le tunnel (et pas dans l'autre sens)", () => {
  const m = monde();
  const e = voiture(PADS[0].along - 3, 0, Math.PI / 2, 14);
  let lance = false;
  for (let k = 0; k < 30 && !lance; k++) lance = pasVoitureArene(e, { ...RIEN, gaz: true }, 1 / 60, m).some((ev) => ev.type === "tremplin");
  assert.ok(lance && e.enLair && e.vy > 5);
  const r = voiture(PADS[0].along + 3, 0, -Math.PI / 2, 14);
  for (let k = 0; k < 30; k++) assert.ok(!pasVoitureArene(r, { ...RIEN, gaz: true }, 1 / 60, m).some((ev) => ev.type === "tremplin"));
});

test("une grille qui jaillit sous la voiture l'envoie en l'air ; levée, elle fait mur", () => {
  const m = monde();
  const p = m.panneaux[0];
  const r = (BUMP.r0 + BUMP.r1) / 2;
  const e = voiture(Math.cos(p.mid) * r, Math.sin(p.mid) * r, 0, 0);
  p.phase = "alerte";
  p.t = BUMP.alerte;
  let ejecte = false;
  for (let k = 0; k < 30; k++) {
    m.panneaux.forEach((q) => { q.t += 1 / 60; });
    if (p.phase === "alerte") { p.phase = "monte"; p.t = 0; p.lances = []; }
    if (p.phase === "monte") p.h = BUMP.haut * Math.min(1, p.t / BUMP.monte);
    ejecte ||= pasVoitureArene(e, RIEN, 1 / 60, m).some((ev) => ev.type === "ejecte");
  }
  assert.ok(ejecte && e.enLair);
  // Un mur : on fonce dedans depuis l'entonnoir, on rebondit.
  const q = m.panneaux[4];
  q.phase = "haut";
  q.h = BUMP.haut;
  const w = voiture(Math.cos(q.mid) * (BUMP.r0 - 8), Math.sin(q.mid) * (BUMP.r0 - 8), Math.atan2(Math.cos(q.mid), Math.sin(q.mid)), 18);
  for (let k = 0; k < 90; k++) pasVoitureArene(w, { ...RIEN, gaz: true }, 1 / 60, m);
  assert.ok(Math.hypot(w.x, w.z) < BUMP.r0 || w.y > BUMP.base + 0.5, "pas à travers la grille");
  assert.equal(panneauSous(m.panneaux, Math.cos(q.mid) * 20 * E, Math.sin(q.mid) * 20 * E, 0), q);
});

test("saut et esquive : on décolle, l'esquive pousse de côté et protège des chocs", () => {
  const m = monde();
  const e = voiture(0, -8, 0, 8);
  pasVoitureArene(e, { ...RIEN, saut: true }, 1 / 60, m);
  assert.ok(e.enLair && e.vy > 7);
  const d = voiture(0, -8, 0, 8);
  pasVoitureArene(d, { ...RIEN, esquive: 1 }, 1 / 60, m);
  assert.ok(d.px > 5, "à gauche (vers +x quand on regarde +z)");
  assert.ok(d.invincible > 0 && d.roulis > 0);
  // Pendant l'esquive, un coup de flanc ne fait presque rien.
  const a = voiture(-1.5, 0, Math.PI / 2, 20);
  const b = voiture(0, 0, 0, 0);
  b.id = "b";
  a.actif = b.actif = true;
  b.invincible = 0.4;
  const ev = [];
  chocVoitures(a, b, ev);
  const degats = ev.filter((x) => x.type === "degats" && x.id === "b").reduce((s, x) => s + x.n, 0);
  assert.ok(degats > 0 && degats < 4, `${degats}`);
});

test("la toupie : grosse poussée et dégâts ; sautée par-dessus, rien", () => {
  const t = { k: 0, x: 0, z: 0, vx: 0, vz: 0, sens: 1 };
  const e = voiture(2.3, 0, -Math.PI / 2, 8);
  e.actif = true;
  const ev = [];
  chocToupie(t, e, 10, ev);
  assert.ok(e.vie < VIE);
  const haut = voiture(2.3, 0, -Math.PI / 2, 8);
  haut.y += 2;
  haut.actif = true;
  chocToupie(t, haut, 10, []);
  assert.equal(haut.vie, VIE);
});

test("une partie entre robots se termine : un seul survivant, un classement complet", () => {
  const hasard = graine(3);
  const p = nouvellePartieArene({ joueurs: ["a", "b", "c"].map((id) => ({ id, robot: true })), toupies: 3 });
  let fin = null;
  for (let k = 0; k < 60 * 240 && !fin; k++) {
    const ev = pasPartieArene(p, () => RIEN, 1 / 60, hasard);
    fin = ev.find((e) => e.type === "fin") ?? null;
    for (const v of p.voitures) {
      assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), "pas de NaN");
      assert.ok(Math.hypot(v.x, v.z) < TUNNEL + 1);
    }
  }
  assert.ok(fin, "la partie finit en moins de 4 minutes");
  assert.ok(p.temps > 20, `pas trop vite (${p.temps.toFixed(0)} s)`);
  const c = classementArene(p);
  assert.equal(c.length, 3);
  assert.equal(c[0], fin.gagnant);
});

test("les grilles passent par le réseau et se relisent", () => {
  const a = nouveauxPanneaux();
  a[3].phase = "haut";
  a[3].t = 1.2;
  a[3].h = BUMP.haut;
  const b = nouveauxPanneaux();
  appliquerPanneaux(b, JSON.parse(JSON.stringify(resumerPanneaux(a))));
  assert.equal(b[3].phase, "haut");
  assert.equal(b[3].h, BUMP.haut);
  appliquerPanneaux(b, [[99, 1]]); // mal formé : ignoré
  assert.equal(b[3].phase, "haut");
});
