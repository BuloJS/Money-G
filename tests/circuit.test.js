import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ILE_CIRCUIT, PISTE, PONT, contourCircuit, hauteurPont, jonction, longueurPiste, hauteurSol, piste, surLaPiste, surLePont, surface, chemins, EMPLACEMENTS,
  capPiste, routeAcces, VERSION_PISTE,
} from "../src/core/geographie.js";
import { decorCircuit } from "../src/core/decorCircuit.js";
import { dedansObstacle } from "../src/core/monture.js";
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

test("géographie : une longue piste sur l'île du circuit, départ côté pont", () => {
  const pts = piste();
  const n = pts.length;
  assert.ok(longueurPiste() > 450, `longueur ${longueurPiste()} m`);
  for (const p of pts) {
    const r = Math.hypot(p.x - ILE_CIRCUIT.x, p.z - ILE_CIRCUIT.z);
    const bord = ILE_CIRCUIT.rayon * contourCircuit(Math.atan2(p.z - ILE_CIRCUIT.z, p.x - ILE_CIRCUIT.x));
    assert.ok(r < bord - PISTE.largeur / 2 - 2, `point à ${r.toFixed(1)} m du centre, herbe jusqu'à ${bord.toFixed(1)}`);
  }
  // Points régulièrement espacés.
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(pts[(i + 1) % n].x - pts[i].x, pts[(i + 1) % n].z - pts[i].z);
    assert.ok(Math.abs(d - PISTE.pas) < 0.1, `écart ${d} au point ${i}`);
  }
  // Deux portions qui ne se suivent pas ne se touchent pas (de l'herbe entre elles).
  for (let i = 0; i < n; i += 2) {
    for (let k = i + 1; k < n; k += 2) {
      if (Math.min(k - i, n - k + i) * PISTE.pas < 20) continue;
      const d = Math.hypot(pts[i].x - pts[k].x, pts[i].z - pts[k].z);
      assert.ok(d > PISTE.largeur + 3, `portions ${i} et ${k} à ${d.toFixed(1)} m`);
    }
  }
  // Pas de virage plus serré que 4,5 m de rayon.
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 4) % n];
    const b = pts[i];
    const c = pts[(i + 4) % n];
    const croix = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
    const r = (Math.hypot(b.x - a.x, b.z - a.z) * Math.hypot(c.x - b.x, c.z - b.z) * Math.hypot(c.x - a.x, c.z - a.z)) / (2 * croix || 1e-9);
    assert.ok(r > 4.5, `rayon ${r.toFixed(1)} m au point ${i}`);
  }
  // La route d'accès part du pont et rejoint la ligne droite un peu avant la ligne.
  const j = jonction();
  assert.ok(n - j > 5 && n - j < 15, `jonction à ${n - j} points de la ligne`);
  const d0 = Math.hypot(pts[0].x - PONT.x1, pts[0].z - PONT.z1);
  assert.ok(d0 < 22, `départ à ${d0.toFixed(1)} m du pont`);
  assert.equal(surface((PONT.x1 + pts[j].x) / 2, (PONT.z1 + pts[j].z) / 2), "route");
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
  assert.ok(Math.abs(Math.sin(r.etat.cap - arret.cap)) < 0.01);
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
  s = conduire(s, rien, 2.5, 0, [mur]).s;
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
  const n = pts.length;
  for (const i of [-2, -1, 0, 1, 2, 3, -3, -2, -1, 0, 1]) {
    const k = (i + n) % n;
    const r = suivreTour(tour, pts[k].x, pts[k].z, k, pts);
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
  assert.deepEqual(e1.jeux.circuit, { tour: 24.5, tours: 3, piste: VERSION_PISTE });
  const e2 = noterCircuit(e1, { meilleur: 26, tours: 1 }, validerJeux);
  assert.deepEqual(e2.jeux.circuit, { tour: 24.5, tours: 4, piste: VERSION_PISTE });
  assert.equal(noterCircuit(e2, { meilleur: null, tours: 0 }, validerJeux), null);
});

test("chrono : un meilleur tour fait sur l'ancien tracé ne compte plus (les tours restent)", () => {
  const ancien = { jeux: { circuit: { tour: 12.5, tours: 6 } } };
  assert.deepEqual(validerJeux(ancien.jeux).circuit, { tour: 0, tours: 6, piste: VERSION_PISTE });
  const e = noterCircuit(ancien, { meilleur: 19.2, tours: 1 }, validerJeux);
  assert.deepEqual(e.jeux.circuit, { tour: 19.2, tours: 7, piste: VERSION_PISTE });
});

test("décor du circuit : rien sur la piste ni sur la route d'accès, et de quoi meubler l'île", () => {
  const d = decorCircuit();
  const acces = routeAcces();
  assert.ok(d.arbres.length >= 100, `${d.arbres.length} arbres`);
  assert.ok(d.pneus.length >= 6, `${d.pneus.length} piles de pneus`);
  for (const o of d.obstacles) {
    for (const p of piste()) assert.equal(dedansObstacle(o, p.x, p.z, PISTE.largeur / 2), null, `obstacle sur la piste en ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`);
    for (let t = 0; t <= 1; t += 0.05) {
      const x = acces.x0 + (acces.x1 - acces.x0) * t;
      const z = acces.z0 + (acces.z1 - acces.z0) * t;
      assert.equal(dedansObstacle(o, x, z, acces.largeur / 2), null, "obstacle sur la route d'accès");
    }
  }
});

test("voiture : volant lâché, l'aide la ramène dans l'axe de la ligne droite", () => {
  const pts = piste();
  const i = pts.length - 30; // la ligne droite du départ
  const s0 = { ...nouvelleVoiture({ x: pts[i].x, z: pts[i].z, cap: capPiste(i) + 0.25 }), v: 10 };
  const s = conduire(s0, rien, 1.2).s;
  const p = surLaPiste(s.x, s.z);
  assert.ok(p.distance < PISTE.largeur / 2, "toujours sur la piste");
  const ecart = Math.atan2(Math.sin(s.cap - capPiste(p.indice)), Math.cos(s.cap - capPiste(p.indice)));
  assert.ok(Math.abs(ecart) < 0.2, `écart au cap de la piste : ${ecart.toFixed(2)}`);
});

test("voiture : sans toucher au volant, elle ne boucle pas le tour toute seule", () => {
  const pts = piste();
  const j = jonction();
  const { evenements } = conduire(nouvelleVoiture({ x: pts[j].x, z: pts[j].z, cap: capPiste(j) }), rien, 30);
  assert.equal(evenements.filter((e) => e.type === "tour").length, 0);
});

test("voiture : un pilote simple boucle un tour en 18 à 32 s sans sortir de la piste", () => {
  const pts = piste();
  const n = pts.length;
  const j = jonction();
  const pilote = (i, s) => {
    const c = pts[(surLaPiste(s.x, s.z).indice + 8) % n];
    const voulu = Math.atan2(c.x - s.x, c.z - s.z);
    const d = Math.atan2(Math.sin(voulu - s.cap), Math.cos(voulu - s.cap));
    return { ...rien, gauche: d > 0.1, droite: d < -0.1 };
  };
  const { s, evenements } = conduire(nouvelleVoiture({ x: pts[j].x, z: pts[j].z, cap: capPiste(j) }), pilote, 45);
  const tours = evenements.filter((e) => e.type === "tour");
  assert.ok(tours.length >= 1, "au moins un tour");
  assert.ok(tours[0].duree > 18 && tours[0].duree < 32, `tour en ${tours[0].duree} s`);
  assert.equal(s.sol, "piste");
});
