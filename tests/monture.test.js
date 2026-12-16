import { test } from "node:test";
import assert from "node:assert/strict";
import { GALOP, bordIle, dedansObstacle, departEnclos, nouvelleMonture, obstaclesVillage, pasMonture, reculCamera, sol } from "../src/core/monture.js";

const rien = { gauche: false, droite: false, frein: false, saut: false };
const DT = 1 / 60;
const EMPL = {
  maison: { x: -9, z: -1 }, mairie: { x: 0, z: -7.5 }, cartes: { x: -12.8, z: 4, rot: Math.atan2(12.8, -4) },
};

function galoper(s, entrees, secondes, obstacles = []) {
  const evenements = [];
  for (let i = 0; i < Math.round(secondes / DT); i++) {
    const r = pasMonture(s, typeof entrees === "function" ? entrees(i) : entrees, DT, obstacles);
    s = r.etat;
    evenements.push(...r.evenements);
  }
  return { s, evenements };
}

test("monture : on part de l'enclos, tourné vers le village, et on prend le galop", () => {
  const d = departEnclos(EMPL.cartes);
  assert.ok(Math.hypot(d.x, d.z) < Math.hypot(EMPL.cartes.x, EMPL.cartes.z), "plus près du centre que l'enclos");
  const { s } = galoper(nouvelleMonture(d), rien, 3);
  assert.ok(s.v > 0.9 * GALOP && s.v <= GALOP);
  assert.ok(s.distance > 10);
});

test("monture : freiner arrête, et à l'arrêt on tourne sur place", () => {
  const depart = { ...nouvelleMonture({ x: 0, z: 0, cap: 0 }), v: GALOP };
  const { s } = galoper(depart, { ...rien, frein: true }, 2);
  assert.equal(s.v, 0);
  const t = galoper(s, { ...rien, frein: true, gauche: true }, 0.5).s;
  assert.ok(t.cap > 0.5);
  assert.equal(t.x, s.x);
  assert.equal(t.z, s.z);
});

test("monture : on ne sort pas de l'île et on ne traverse pas les bâtiments", () => {
  const vers = { ...nouvelleMonture({ x: 0, z: 10, cap: 0 }), v: GALOP };
  const { s } = galoper(vers, rien, 5);
  assert.ok(Math.hypot(s.x, s.z) <= bordIle(Math.atan2(s.z, s.x)) + 1e-6);
  // La Mairie : une boîte de 6 × 4 tournée de 30°.
  const mairie = { x: 0, z: -7.5, rot: Math.PI / 6, hx: 3, hz: 2 };
  const obstacles = obstaclesVillage([mairie]);
  const fonce = { ...nouvelleMonture({ x: 0, z: 0, cap: Math.PI }), v: GALOP };
  const r = galoper(fonce, rien, 2, obstacles);
  assert.equal(dedansObstacle(mairie, r.s.x, r.s.z), null, "jamais dans la Mairie");
  assert.ok(r.evenements.some((e) => e.type === "choc"));
});

test("monture : un saut, puis on retombe sur ses pattes", () => {
  const depart = { ...nouvelleMonture({ x: 0, z: 0, cap: 0 }), v: 5 };
  const { s, evenements } = galoper(depart, (i) => ({ ...rien, saut: i === 0 }), 1);
  assert.deepEqual(evenements.map((e) => e.type), ["saut", "atterrissage"]);
  assert.equal(s.h, 0);
  assert.equal(s.sauts, 1);
});

test("monture : on saute par-dessus un obstacle bas, pas par-dessus un arbre", () => {
  const banc = [{ x: 0, z: 3, r: 0.5, h: 0.4 }];
  const depart = { ...nouvelleMonture({ x: 0, z: 0, cap: 0 }), v: GALOP };
  const r = galoper(depart, (i) => ({ ...rien, saut: i === 4 }), 1, banc);
  assert.ok(r.s.z > 5, `z = ${r.s.z}`);
  const arbre = obstaclesVillage([], [{ x: 0, z: 2, taille: 1 }]);
  const r2 = galoper(depart, (i) => ({ ...rien, saut: i === 4 }), 1, arbre);
  assert.ok(Math.hypot(r2.s.x, r2.s.z - 2) >= arbre[0].r - 1e-6);
});

test("monture : boîte tournée, on en sort par le côté le plus proche", () => {
  const b = { x: 10, z: 0, rot: Math.PI / 2, hx: 3, hz: 1 }; // tournée d'un quart : 2 de large en x, 6 en z
  assert.equal(dedansObstacle(b, 11.5, 0), null);
  const t = dedansObstacle(b, 10.8, 2);
  assert.ok(t && Math.abs(t.nx - 1) < 1e-9 && Math.abs(t.nz) < 1e-9, JSON.stringify(t));
  assert.ok(Math.abs(t.sortie - 0.2) < 1e-9);
});

test("monture : la caméra s'approche quand un mur est derrière", () => {
  const mur = [{ x: 0, z: -4, rot: 0, hx: 5, hz: 1 }];
  assert.equal(reculCamera(0, 0, 0, 5, []), 5);
  const d = reculCamera(0, 0, 0, 5, mur);
  assert.ok(d >= 1.2 && d < 3, `d = ${d}`);
});

test("monture : le sol de l'herbe est plat, la plage descend", () => {
  assert.equal(sol(0, 0), 0);
  assert.ok(sol(0, 18.3) < 0);
});
