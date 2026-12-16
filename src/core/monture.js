// Monter une créature de l'enclos et galoper dans le village, comme à cheval.
// Règles pures, sans Three.js : le monde passe les obstacles (bâtiments,
// arbres) et appelle `pasMonture` à chaque image.
//
// Même repère que le jet ski : x vers l'est, z vers le sud, cap = angle de la
// direction (sin cap, cos cap).

import { RAYON_ILE, contourIle, glisser } from "./jetski.js";

export const GALOP = 7; // vitesse de croisière, atteinte toute seule
export const GRAVITE_MONTURE = 16;
export const SAUT_MONTURE = 5.2; // ≈ 0,65 s en l'air, assez pour un banc
const VIRAGE = 2.4; // rad/s en mouvement
const VIRAGE_SUR_PLACE = 1.6;
const RAYON_MONTURE = 0.5; // la largeur de la bête autour de son centre

// Distance au centre au-delà de laquelle les sabots toucheraient l'eau.
export function bordIle(angle) {
  return (RAYON_ILE + 1.4) * contourIle(angle);
}

// Hauteur du sol : l'herbe à 0, puis la plage qui descend doucement.
export function sol(x, z) {
  const r = Math.hypot(x, z);
  const herbe = RAYON_ILE * contourIle(Math.atan2(z, x));
  return r <= herbe ? 0 : -0.2 * Math.min(1, (r - herbe) / 2);
}

// Deux sortes d'obstacles : des ronds { x, z, r, h } (arbres, fontaine…) et
// des boîtes tournées { x, z, rot, hx, hz, h } (l'emprise d'un bâtiment).
// `h` : la hauteur qu'un saut franchit.

// Les arbres en ronds ; les bâtiments arrivent déjà en boîtes (mesurées par le rendu).
export function obstaclesVillage(batiments = [], arbres = []) {
  return [
    ...batiments.map((b) => ({ ...b, h: b.h ?? 99 })),
    ...arbres.map((a) => ({ x: a.x, z: a.z, r: 0.35 + 0.15 * (a.taille ?? 1), h: 99 })),
  ];
}

// Si (x, z) est dans l'obstacle (agrandi de `marge`), renvoie la normale de
// sortie et la distance à parcourir pour sortir ; sinon null.
export function dedansObstacle(o, x, z, marge = 0) {
  const dx = x - o.x;
  const dz = z - o.z;
  if (o.r !== undefined) {
    const d = Math.hypot(dx, dz);
    if (d >= o.r + marge) return null;
    return { nx: dx / (d || 1), nz: dz / (d || 1), sortie: o.r + marge - d };
  }
  // Dans le repère de la boîte : u le long de son x local, w de son z local.
  const c = Math.cos(o.rot);
  const s = Math.sin(o.rot);
  const u = dx * c - dz * s;
  const w = dx * s + dz * c;
  const pu = o.hx + marge - Math.abs(u);
  const pw = o.hz + marge - Math.abs(w);
  if (pu <= 0 || pw <= 0) return null;
  // On sort par le côté le plus proche ; normale ramenée dans le monde.
  if (pu < pw) {
    const su = Math.sign(u) || 1;
    return { nx: su * c, nz: -su * s, sortie: pu };
  }
  const sw = Math.sign(w) || 1;
  return { nx: sw * s, nz: sw * c, sortie: pw };
}

// Caméra derrière la monture : jusqu'où reculer sans entrer dans un mur.
export function reculCamera(x, z, cap, distance, obstacles, marge = 0.4) {
  const fx = Math.sin(cap);
  const fz = Math.cos(cap);
  const pas = 0.25;
  for (let d = pas; d <= distance; d += pas) {
    const px = x - fx * d;
    const pz = z - fz * d;
    if (obstacles.some((o) => o.r === undefined && dedansObstacle(o, px, pz, marge))) return Math.max(1.2, d - pas);
  }
  return distance;
}

// Départ devant l'ouverture de l'enclos, tourné vers le village.
export function departEnclos(enclos) {
  const fx = Math.sin(enclos.rot);
  const fz = Math.cos(enclos.rot);
  return { x: enclos.x + fx * 3.4, z: enclos.z + fz * 3.4, cap: enclos.rot };
}

export function nouvelleMonture({ x, z, cap }) {
  return { x, z, cap, v: 0, h: 0, vh: 0, enLair: false, sauts: 0, distance: 0 };
}

// `entrees` : { gauche, droite, frein, saut } (saut : un appui, vrai une image).
// `h` est la hauteur au-dessus du sol.
export function pasMonture(s, entrees, dt, obstacles = []) {
  const e = { ...s };
  const evenements = [];
  const sens = (entrees.droite ? 1 : 0) - (entrees.gauche ? 1 : 0);

  if (!e.enLair) {
    const but = entrees.frein ? 0 : GALOP;
    e.v += (but - e.v) * Math.min(1, dt * (but > e.v ? 1.4 : 4));
    if (e.v < 0.05 && entrees.frein) e.v = 0;
  }
  // Tourner à droite fait baisser le cap. À l'arrêt, on tourne sur place.
  const virage = e.enLair ? VIRAGE * 0.4 : e.v < 0.5 ? VIRAGE_SUR_PLACE : VIRAGE;
  e.cap -= sens * virage * dt;

  const avant = { x: e.x, z: e.z };
  e.x += Math.sin(e.cap) * e.v * dt;
  e.z += Math.cos(e.cap) * e.v * dt;

  // Le bord de l'île : on longe la plage.
  const r = Math.hypot(e.x, e.z);
  const max = bordIle(Math.atan2(e.z, e.x));
  if (r > max) {
    e.x *= max / r;
    e.z *= max / r;
    glisser(e, -e.x / max, -e.z / max, evenements);
  }
  for (const o of obstacles) {
    if (e.h > o.h) continue;
    const touche = dedansObstacle(o, e.x, e.z, RAYON_MONTURE);
    if (!touche) continue;
    e.x += touche.nx * (touche.sortie + 0.001);
    e.z += touche.nz * (touche.sortie + 0.001);
    glisser(e, touche.nx, touche.nz, evenements);
  }
  e.distance += Math.hypot(e.x - avant.x, e.z - avant.z);

  if (entrees.saut && !e.enLair) {
    e.enLair = true;
    e.vh = SAUT_MONTURE;
    evenements.push({ type: "saut" });
  }
  if (e.enLair) {
    e.vh -= GRAVITE_MONTURE * dt;
    e.h += e.vh * dt;
    if (e.h <= 0) {
      e.h = 0;
      e.vh = 0;
      e.enLair = false;
      e.sauts += 1;
      evenements.push({ type: "atterrissage" });
    }
  }
  return { etat: e, evenements };
}
