import { test } from "node:test";
import assert from "node:assert/strict";
import { ARMES_VOL, ajouterTirVol, armerVol, dansLeViseur, nouveauCombatVol, pasTirsVol } from "../src/core/combatVol.js";
import { nouvelAvion, pasAvion } from "../src/core/avion.js";

// Un avion en vol au-dessus de la mer, au point (x, z), à `y`, cap 0 (vers +z).
const avion = (x, z, y = 40, cap = 0) => ({ ...nouvelAvion(), x, z, y, cap, v: 22, phase: "vol", tangage: 0 });
const DT = 1 / 60;

test("vol libre : le missile se recharge (2 s au début, puis 5 s) et part droit devant", () => {
  const c = nouveauCombatVol();
  const moi = avion(0, 0);
  let ev = [];
  for (let k = 0; k < 60 * 1.9; k++) ev.push(...armerVol(c, moi, "a", [], DT, true).ev);
  assert.ok(!ev.some((e) => e.type === "tir"), "pas avant 2 s");
  let tir = null;
  for (let k = 0; k < 20 && !tir; k++) tir = armerVol(c, moi, "a", [], DT, true).tir;
  assert.ok(tir && tir.vz > 70 && Math.abs(tir.vx) < 1e-9, "droit devant, plus vite que l'avion");
  assert.equal(c.proj.length, 1);
  // Le suivant : 5 s plus tard.
  ev = [];
  for (let k = 0; k < 60 * 4.9; k++) ev.push(...armerVol(c, moi, "a", [], DT, true).ev);
  assert.ok(!ev.some((e) => e.type === "tir"));
  for (let k = 0; k < 20; k++) ev.push(...armerVol(c, moi, "a", [], DT, true).ev);
  assert.ok(ev.some((e) => e.type === "tir"));
});

test("vol libre : un missile d'un autre qui passe sur notre avion l'abat ; le nôtre ne nous touche pas ; au bout de 3 s, il explose", () => {
  const c = nouveauCombatVol();
  const moi = avion(0, 60);
  ajouterTirVol(c, { pid: "b-1", auteur: "b", x: 0, y: 41, z: 0, vx: 0, vy: 0, vz: 77 });
  ajouterTirVol(c, { pid: "a-1", auteur: "a", x: 0, y: 41, z: 0, vx: 0, vy: 0, vz: 77 });
  const ev = [];
  for (let k = 0; k < 60 * 3.5; k++) ev.push(...pasTirsVol(c, moi, "a", DT));
  const abattu = ev.find((e) => e.type === "abattu");
  assert.ok(abattu && abattu.par === "b" && abattu.arme === "missile");
  assert.equal(ev.filter((e) => e.type === "abattu").length, 1);
  assert.ok(ev.some((e) => e.type === "boum" && e.pid === "a-1"));
  assert.equal(c.proj.length, 0);
  // Même très vite (une image lente), il ne passe pas à travers.
  const c2 = nouveauCombatVol();
  ajouterTirVol(c2, { pid: "b-2", auteur: "b", x: 0, y: 41, z: 0, vx: 0, vy: 0, vz: 77 });
  assert.ok(pasTirsVol(c2, moi, "a", 1).some((e) => e.type === "abattu"));
});

test("vol libre : les mitrailleuses tirent seules sur l'avion dans le nez ; 0,7 s dans la ligne de tir abat ; 3 s de rafale, 5 s pour refroidir", () => {
  const a = avion(0, 0);
  const b = avion(0, 50);
  assert.ok(dansLeViseur(a, b) && !dansLeViseur(b, a) && !dansLeViseur(a, avion(20, 50)) && !dansLeViseur(a, avion(0, 200)));
  const ca = nouveauCombatVol();
  const cb = nouveauCombatVol();
  let evB = [];
  for (let k = 0; k < 60 * 0.8; k++) {
    armerVol(ca, a, "a", [{ id: "b", ...b }], DT, false);
    evB.push(...armerVol(cb, b, "b", [{ id: "a", ...a, tire: ca.tire }], DT, false).ev);
  }
  assert.ok(ca.tire && !cb.tire);
  assert.ok(evB.some((e) => e.type === "abattu" && e.par === "a" && e.arme === "canon"));
  // La surchauffe.
  const evA = [];
  for (let k = 0; k < 60 * 2.5; k++) evA.push(...armerVol(ca, a, "a", [{ id: "b", ...b }], DT, false).ev);
  assert.ok(evA.some((e) => e.type === "surchauffe") && !ca.tire);
  for (let k = 0; k < 60 * ARMES_VOL.canon.refroidit + 30; k++) armerVol(ca, a, "a", [{ id: "b", ...b }], DT, false);
  assert.ok(!ca.surchauffe);
  // Au sol, ou en parachute : ni tir, ni coup.
  const sol = { ...a, phase: "sol" };
  armerVol(ca, sol, "a", [{ id: "b", ...b }], DT, false);
  assert.ok(!ca.tire);
});

test("abattu en vol : on s'éjecte, l'avion vide continue de planer en piquant", () => {
  const r = pasAvion(avion(0, 0, 40), { gauche: false, droite: false, frein: false, monte: false, boost: false, abattu: true }, DT);
  assert.equal(r.etat.phase, "parachute");
  assert.equal(r.evenements.find((e) => e.type === "crash")?.raison, "abattu");
  assert.ok(r.etat.epave.v > 10 && !r.etat.epave.pose);
});
