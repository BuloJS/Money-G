// Le décor de l'île du circuit, sans Three.js : où poser le portique, la
// tribune, la tour de contrôle, les panneaux, les lampadaires, les arbres et
// les piles de pneus, et les obstacles qu'ils font pour la voiture. Tout est
// calculé d'après la piste, et jamais posé dessus ni sur la route d'accès.

import {
  ILE_CIRCUIT, PISTE, capPiste, contourCircuit, depuisCircuit, distanceSegment, piste, routeAcces, surLaPiste,
} from "./geographie.js";

const DEMI = PISTE.largeur / 2;
const CAP_B = Math.PI / 4; // direction « vers le pont » (axe b du repère local)

// Rayon de courbure au point i et direction de l'extérieur du virage.
export function courbure(i, pts = piste()) {
  const n = pts.length;
  const a = pts[(i + n - 4) % n];
  const b = pts[i];
  const c = pts[(i + 4) % n];
  const croix = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
  const rayon = croix < 1e-9 ? Infinity
    : (Math.hypot(b.x - a.x, b.z - a.z) * Math.hypot(c.x - b.x, c.z - b.z) * Math.hypot(c.x - a.x, c.z - a.z)) / (2 * croix);
  // La différence seconde pointe vers l'intérieur du virage.
  const ex = 2 * b.x - a.x - c.x;
  const ez = 2 * b.z - a.z - c.z;
  const l = Math.hypot(ex, ez) || 1;
  return { rayon, ext: { x: ex / l, z: ez / l } };
}

function dansIle(x, z, marge) {
  const dx = x - ILE_CIRCUIT.x;
  const dz = z - ILE_CIRCUIT.z;
  return Math.hypot(dx, dz) < ILE_CIRCUIT.rayon * contourCircuit(Math.atan2(dz, dx)) - marge;
}

// Assez loin de la piste et de la route d'accès, et sur l'herbe.
function libre(x, z, marge) {
  const acces = routeAcces();
  return dansIle(x, z, 1.2) && surLaPiste(x, z).distance > DEMI + marge && distanceSegment(x, z, acces) > acces.largeur / 2 + marge;
}

// Un nombre pseudo-aléatoire stable (le même décor à chaque visite).
const hasard = (k) => {
  const s = Math.sin(k * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

let CACHE = null;
export const decorCircuit = () => (CACHE ??= calculer());

function calculer() {
  const pts = piste();
  const n = pts.length;
  const obstacles = [];
  const occupe = []; // { x, z, r } : pas d'arbre dessus

  // Le portique de la ligne : deux poteaux de part et d'autre.
  const cap0 = capPiste(0, pts);
  const nx = Math.cos(cap0);
  const nz = -Math.sin(cap0);
  const portique = { x: pts[0].x, z: pts[0].z, cap: cap0, demi: DEMI + 0.9 };
  for (const s of [-1, 1]) {
    const p = { x: pts[0].x + nx * s * portique.demi, z: pts[0].z + nz * s * portique.demi, r: 0.35, h: 99 };
    obstacles.push(p);
  }

  // Tribune et tour de contrôle, entre la ligne droite et le retour, face au départ.
  const t = depuisCircuit(-6, 15.6);
  const tribune = { x: t.x, z: t.z, cap: CAP_B };
  // Les gradins montent vers l'arrière : la boîte est un peu reculée.
  const recul = depuisCircuit(-6, 14.6);
  obstacles.push({ x: recul.x, z: recul.z, rot: CAP_B, hx: 5.4, hz: 2.4, h: 99 });
  occupe.push({ x: recul.x, z: recul.z, r: 6.5 });
  const o = depuisCircuit(8, 15.6);
  const tour = { x: o.x, z: o.z, cap: CAP_B };
  obstacles.push({ x: o.x, z: o.z, rot: CAP_B, hx: 1.8, hz: 1.8, h: 99 });
  occupe.push({ x: o.x, z: o.z, r: 3.2 });

  // Panneaux publicitaires, face à la piste.
  const panneaux = [
    { a: -14, b: 29.6, cap: CAP_B + Math.PI, texte: "MONEY-G" },
    { a: 12, b: 29.6, cap: CAP_B + Math.PI, texte: "🏁 GRAND PRIX" },
    { a: 0, b: -31.6, cap: CAP_B, texte: "🪙 VILLAGE" },
  ].map(({ a, b, cap, texte }) => ({ ...depuisCircuit(a, b), cap, texte }));
  for (const p of panneaux) {
    const ax = Math.cos(p.cap);
    const az = -Math.sin(p.cap);
    for (const s of [-1, 1]) obstacles.push({ x: p.x + ax * s * 1.6, z: p.z + az * s * 1.6, r: 0.25, h: 99 });
    occupe.push({ x: p.x, z: p.z, r: 2.8 });
  }

  // Lampadaires le long de la ligne droite, côté pont.
  const lampadaires = [-20, -9, 5, 17].map((a) => ({ ...depuisCircuit(a, 28.6), cap: CAP_B + Math.PI }));
  for (const l of lampadaires) {
    obstacles.push({ x: l.x, z: l.z, r: 0.25, h: 99 });
    occupe.push({ x: l.x, z: l.z, r: 1.5 });
  }

  // Piles de pneus à l'extérieur des virages serrés.
  const pneus = [];
  for (let i = 0; i < n; i += 2) {
    const c = courbure(i, pts);
    if (c.rayon > 11) continue;
    const x = pts[i].x + c.ext.x * (DEMI + 1.9);
    const z = pts[i].z + c.ext.z * (DEMI + 1.9);
    if (!libre(x, z, 1.2)) continue;
    if (pneus.some((p) => Math.hypot(p.x - x, p.z - z) < 1.5)) continue;
    pneus.push({ x, z, rouge: pneus.length % 3 === 1 });
    obstacles.push({ x, z, r: 0.5, h: 99 });
    occupe.push({ x, z, r: 1.2 });
  }

  // Des arbres sur l'herbe libre (en tournesol : bien répartis).
  const arbres = [];
  const N = 520;
  for (let k = 0; k < N && arbres.length < 70; k++) {
    const angle = k * 2.39996 + hasard(k) * 0.4;
    const r = Math.sqrt((k + 0.5) / N) * ILE_CIRCUIT.rayon * (0.96 + hasard(k + 7) * 0.08);
    const x = ILE_CIRCUIT.x + Math.cos(angle) * r;
    const z = ILE_CIRCUIT.z + Math.sin(angle) * r;
    if (!libre(x, z, 2.6)) continue;
    if (occupe.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 1)) continue;
    if (arbres.some((p) => Math.hypot(p.x - x, p.z - z) < 2.6)) continue;
    arbres.push({ x, z, taille: 0.8 + hasard(k + 3) * 0.6, sapin: hasard(k + 11) < 0.45, teinte: hasard(k + 5) });
    obstacles.push({ x, z, r: 0.55, h: 99 });
  }

  return { portique, tribune, tour, panneaux, lampadaires, pneus, arbres, obstacles };
}
