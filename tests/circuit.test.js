import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ILE_CIRCUIT, PISTE, PONT, hauteurPont, hauteurSol, piste, surLaPiste, surLePont, surface, chemins, EMPLACEMENTS,
} from "../src/core/geographie.js";
import { DEPART_GARAGE, VITESSES, chrono, noterCircuit, nouvelleVoiture, nouveauTour, pasVoiture, suivreTour } from "../src/core/voiture.js";
import { validerJeux } from "../src/core/jetski.js";

const rien = { gauche: false, droite: false, frein: false, saut: false };
const DT = 1 / 60;

function conduire(s, entrees, secondes, t0 = 0, obstacles = []) {
  const evenements = [];
  let t = t0;
  for (let i = 0; i < Math.round(secondes / DT); i++) {
    t += DT;
    const r = pasVoiture(s, typeof entrees === "function" ? entrees(i, s) : entrees, DT, t, obstacles);
    s = r.etat;
    evenements.push(...r.evenements);
  }
  return { s, evenements, t };
}

test("géographie : le pont relie l'herbe du village à celle du circuit, en arc", () => {
  assert.equal(surface(PONT.x0, PONT.z0), "route");
  assert.equal(surface(PONT.x1, PONT.z1), "route");
  const milieu = { x: (PONT.x0 + PONT.x1) / 2, z: (PONT.z0 + PONT.z1) / 2 };
  assert.ok(surLePont(milieu.x, milieu.z).dedans);
  assert.ok(hauteurSol(milieu.x, milieu.z) > 2, "assez haut pour un jet ski");
  assert.ok(hauteurPont(0) < 0.2 && hauteurPont(1) < 0.2);
  // À côté du pont, au milieu : de l'eau.
  assert.equal(surface(milieu.x + 4, milieu.z - 4), null);
});

test("géographie : la piste fait une boucle sur l'île du circuit, départ côté pont", () => {
  const pts = piste();
  assert.equal(pts.length, PISTE.points);
  for (const p of pts) {
    const r = Math.hypot(p.x - ILE_CIRCUIT.x, p.z - ILE_CIRCUIT.z);
    assert.ok(r < ILE_CIRCUIT.rayon - 1, `point à ${r.toFixed(1)} m du centre`);
  }
  const d0 = Math.hypot(pts[0].x - PONT.x1, pts[0].z - PONT.z1);
  const loin = Math.max(...pts.map((p) => Math.hypot(p.x - PONT.x1, p.z - PONT.z1)));
  assert.ok(d0 < 8 && loin > 15, `départ à ${d0.toFixed(1)} m du pont`);
  assert.equal(surface(pts[10].x, pts[10].z), "piste");
  assert.equal(surLaPiste(pts[30].x, pts[30].z).indice, 30);
});

test("géographie : chemins du village élargis, et la place", () => {
  assert.ok(chemins().every((c) => c.largeur >= 2));
  const m = EMPLACEMENTS.mairie;
  assert.equal(surface(m.x / 2, m.z / 2), "route");
  assert.equal(surface(0, 0), "route");
  assert.equal(surface(5, -12), "herbe");
});

test("voiture : elle part du garage sur la route et prend sa vitesse de route", () => {
  const s0 = nouvelleVoiture();
  assert.equal(s0.sol, "route");
  const { s } = conduire(s0, rien, 0.9);
  assert.ok(s.z < DEPART_GARAGE.z - 2, "vers le nord");
  assert.equal(s.sol, "route");
  assert.ok(s.v > 5, `v = ${s.v}`);
  // Sur l'herbe, on ne dépasse pas la vitesse de l'herbe.
  const herbe = conduire({ ...nouvelleVoiture({ x: 5, z: -12, cap: Math.PI / 2 }), v: 12 }, rien, 0.6).s;
  assert.equal(herbe.sol, "herbe");
  assert.ok(herbe.v < 10);
});

test("voiture : freiner arrête puis recule ; elle ne tourne pas à l'arrêt", () => {
  const s0 = { ...nouvelleVoiture(), v: 10 };
  const { s } = conduire(s0, { ...rien, frein: true }, 0.8);
  assert.ok(s.v <= 0);
  const recul = conduire(s, { ...rien, frein: true }, 1.5).s;
  assert.ok(recul.v < -2);
  const arret = { ...nouvelleVoiture(), v: 0 };
  const r = pasVoiture(arret, { ...rien, gauche: true }, DT, 0);
  assert.ok(Math.abs(r.etat.cap - arret.cap) < 0.01);
});

test("voiture : le turbo pousse au-delà de la pointe, puis se recharge", () => {
  // Sur le chemin du ponton, vers le sud.
  const s0 = { ...nouvelleVoiture({ x: 0, z: 3.5, cap: 0 }), v: VITESSES.route };
  const { s, evenements } = conduire(s0, (i) => ({ ...rien, saut: i === 0 || i === 10 }), 0.6);
  assert.equal(evenements.filter((e) => e.type === "turbo").length, 1, "un seul turbo avant recharge");
  assert.ok(s.v > VITESSES.route + 3);
});

test("voiture : elle ne roule pas dans l'eau", () => {
  // Au milieu du pont, on braque vers le bord : on reste sur le tablier.
  const p = { x: (PONT.x0 + PONT.x1) / 2, z: (PONT.z0 + PONT.z1) / 2 };
  const s0 = { ...nouvelleVoiture({ x: p.x, z: p.z, cap: PONT.cap + Math.PI / 2 }), v: 8 };
  const { s } = conduire(s0, rien, 2);
  assert.ok(surface(s.x, s.z) !== null);
});

test("voiture : face à un mur, elle le longe au lieu de rester collée", () => {
  // Sur l'herbe du village, droit vers le sud, un mur en travers.
  const mur = { x: 6, z: 0, rot: 0, hx: 3, hz: 0.5, h: 99 };
  let s = { ...nouvelleVoiture({ x: 6.3, z: 6, cap: Math.PI }) };
  s = conduire(s, rien, 4, 0, [mur]).s;
  assert.ok(Math.abs(s.x - 6) > 3.5, `elle a contourné le mur (x=${s.x.toFixed(1)})`);
  assert.ok(s.v > 3, "elle roule encore");
});

test("voiture : du garage au circuit par le pont, en suivant la route", () => {
  // Un pilote simple : vise le point suivant d'un trajet.
  const trajet = [{ x: -5.4, z: -8.6 }, { x: PONT.x0, z: PONT.z0 }, { x: PONT.x1, z: PONT.z1 }, piste()[0]];
  let k = 0;
  const pilote = (i, s) => {
    while (k < trajet.length - 1 && Math.hypot(trajet[k].x - s.x, trajet[k].z - s.z) < 2) k++;
    const voulu = Math.atan2(trajet[k].x - s.x, trajet[k].z - s.z);
    const d = Math.atan2(Math.sin(voulu - s.cap), Math.cos(voulu - s.cap));
    return { ...rien, gauche: d > 0.05, droite: d < -0.05 };
  };
  const { s } = conduire(nouvelleVoiture(), pilote, 12);
  assert.ok(Math.hypot(s.x - ILE_CIRCUIT.x, s.z - ILE_CIRCUIT.z) < ILE_CIRCUIT.rayon, "arrivée sur l'île du circuit");
});

test("chrono : un tour compte après toutes les portes, dans l'ordre", () => {
  const pts = piste();
  let tour = nouveauTour();
  const evenements = [];
  const n = pts.length;
  // Deux tours complets dans le sens des indices, un point par 0,1 s.
  let t = 0;
  for (let i = n - 3; i < n - 3 + 2 * n + 6; i++) {
    const p = pts[((i % n) + n) % n];
    const r = suivreTour(tour, p.x, p.z, t, pts);
    tour = r.tour;
    evenements.push(...r.evenements);
    t += 0.1;
  }
  const tours = evenements.filter((e) => e.type === "tour");
  assert.equal(evenements[0].type, "depart");
  assert.equal(tours.length, 2);
  assert.ok(Math.abs(tours[0].duree - n * 0.1) < 0.01);
  assert.equal(tour.tours, 2);
});

test("chrono : couper la piste ne compte pas", () => {
  const pts = piste();
  let tour = nouveauTour();
  const evenements = [];
  // Départ, puis on saute directement de l'autre côté de la ligne.
  for (const i of [118, 119, 0, 1, 2, 3, 117, 118, 119, 0, 1]) {
    const r = suivreTour(tour, pts[i].x, pts[i].z, i, pts);
    tour = r.tour;
    evenements.push(...r.evenements);
  }
  assert.equal(evenements.filter((e) => e.type === "tour").length, 0);
});

test("chrono : affichage et record dans l'état du village", () => {
  assert.equal(chrono(23.44), "0:23,4");
  assert.equal(chrono(83.06), "1:23,1");
  const etat = { jeux: undefined };
  const e1 = noterCircuit(etat, { meilleur: 24.5, tours: 3 }, validerJeux);
  assert.deepEqual(e1.jeux.circuit, { tour: 24.5, tours: 3 });
  const e2 = noterCircuit(e1, { meilleur: 26, tours: 1 }, validerJeux);
  assert.deepEqual(e2.jeux.circuit, { tour: 24.5, tours: 4 });
  assert.equal(noterCircuit(e2, { meilleur: null, tours: 0 }, validerJeux), null);
});
