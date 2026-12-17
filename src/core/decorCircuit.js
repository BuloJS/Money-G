// Le décor de l'île du circuit, sans Three.js : où poser le portique, la
// tribune, la tour de contrôle, les panneaux, les lampadaires, les arbres et
// les piles de pneus, et les obstacles qu'ils font pour la voiture. Tout est
// calculé d'après la piste, et jamais posé dessus ni sur la route d'accès.

import {
  BERME, ILE_CIRCUIT, PISTE, SECRET, TROU, capPiste, contourCircuit, depuisCircuit, distanceSegment, hangarSecret, ileSecrete, piste, routeAcces, surIleCircuit,
  surLaPiste,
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

const dansIle = (x, z, marge) => surIleCircuit(x, z, marge, ILE_CIRCUIT.rayon);

// Assez loin de la piste (derrière les talus) et de la route d'accès, et sur l'herbe.
const BORD = BERME.fin; // le pied extérieur des talus, depuis le milieu de la piste
function libre(x, z, marge) {
  const acces = routeAcces();
  const { voies, porte } = ileSecrete();
  return dansIle(x, z, 1.2) && surLaPiste(x, z).distance > BORD + marge && distanceSegment(x, z, acces) > acces.largeur / 2 + marge
    && voies.every((v) => distanceSegment(x, z, v) > v.largeur / 2 + marge + 1)
    && Math.hypot(x - porte.x, z - porte.z) > 4 + marge
    && Math.hypot(x - TROU.x, z - TROU.z) > TROU.cloture + 8 + marge; // une clairière autour
}

// Un nombre pseudo-aléatoire stable (le même décor à chaque visite).
const hasard = (k) => {
  const s = Math.sin(k * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// Tremplins sur les lignes droites, pour la voiture : à des fractions du tour,
// d'un côté ou de l'autre de la piste (on choisit de sauter ou de passer à
// côté). Trois sur la grande droite du départ, de quoi enchaîner un combo. Deux pentes dos à dos, comme les bosses du jet ski : on décolle dans
// les deux sens. Chacun a assez de ligne droite derrière lui pour retomber
// sur la piste ; le grand est sur la longue ligne droite du départ.
export const TREMPLIN = { longueur: 4.2, largeur: 3.4, hauteur: 0.9 };
export const GRAND_TREMPLIN = { longueur: 7, largeur: 4.2, hauteur: 1.7 };
// Le tremplin de sortie, rouge, au bout de la ligne droite du fond : pris dans
// le sens de la course, il dévie vers la mer et envoie par-dessus le talus
// (éjection en parachute).
export const TREMPLIN_SORTIE = { longueur: 4, largeur: 2, hauteur: 2.2 };
const SORTIE = { f: 0.428, deviation: 0.35 };
const POSES_TREMPLINS = [
  { f: 0.862, cote: -1 }, { f: 0.928, cote: 1, mega: true },
  // Après la ligne : on enchaîne trois sauts sur la grande droite (combo !).
  { f: 0.045, cote: -1 },
];

let CACHE = null;
export const decorCircuit = () => (CACHE ??= calculer());

function calculer() {
  const pts = piste();
  const n = pts.length;
  const obstacles = [];
  // La clôture du trou : on ne tombe pas dedans en roulant.
  obstacles.push({ x: TROU.x, z: TROU.z, r: TROU.cloture, h: 1.6 });
  const occupe = []; // { x, z, r } : pas d'arbre dessus

  // Le portique de la ligne : deux poteaux de part et d'autre.
  const cap0 = capPiste(0, pts);
  const nx = Math.cos(cap0);
  const nz = -Math.sin(cap0);
  const portique = { x: pts[0].x, z: pts[0].z, cap: cap0, demi: BORD + 0.6 }; // les poteaux derrière les talus
  for (const s of [-1, 1]) {
    const p = { x: pts[0].x + nx * s * portique.demi, z: pts[0].z + nz * s * portique.demi, r: 0.35, h: 99 };
    obstacles.push(p);
  }

  // Tribune et tour de contrôle, entre la ligne droite du départ et la plage,
  // tournées vers la piste (dos au pont).
  const CAP_PISTE = CAP_B + Math.PI;
  const t = depuisCircuit(-24, 54);
  const tribune = { x: t.x, z: t.z, cap: CAP_PISTE };
  // Les gradins montent vers l'arrière (vers le pont) : la boîte est reculée.
  const recul = depuisCircuit(-24, 55.4);
  obstacles.push({ x: recul.x, z: recul.z, rot: CAP_PISTE, hx: 5.4, hz: 2.4, h: 99 });
  occupe.push({ x: recul.x, z: recul.z, r: 6.5 });
  const o = depuisCircuit(22, 54.5);
  const tour = { x: o.x, z: o.z, cap: CAP_PISTE };
  obstacles.push({ x: o.x, z: o.z, rot: CAP_PISTE, hx: 1.8, hz: 1.8, h: 99 });
  occupe.push({ x: o.x, z: o.z, r: 3.2 });

  // Panneaux publicitaires, face à la piste : le long du retour, et dans l'ovale.
  const panneaux = [
    { a: 2, b: -55, cap: CAP_B, texte: "MONEY-G" }, // après l'entonnoir secret
    { a: 40, b: -53.5, cap: CAP_B, texte: "🏁 GRAND PRIX" },
    { a: -30, b: 31, cap: CAP_PISTE + Math.PI, texte: "🪙 VILLAGE" },
    { a: 30, b: 31, cap: CAP_PISTE + Math.PI, texte: "🚀 TURBO" },
  ].map(({ a, b, cap, texte }) => ({ ...depuisCircuit(a, b), cap, texte }));
  for (const p of panneaux) {
    const ax = Math.cos(p.cap);
    const az = -Math.sin(p.cap);
    // Les poteaux (le panneau fait 3,5 m) : en l'air, on passe au-dessus.
    for (const s of [-1, 1]) obstacles.push({ x: p.x + ax * s * 1.6, z: p.z + az * s * 1.6, r: 0.25, h: 3.5 });
    occupe.push({ x: p.x, z: p.z, r: 2.8 });
  }

  // Lampadaires le long de la ligne droite, dans l'ovale (côté pont, la
  // plage est trop près des talus).
  const lampadaires = [-56, -42, -8, 8, 36, 52].map((a) => ({ ...depuisCircuit(a, 32.4), cap: CAP_PISTE + Math.PI }));
  for (const l of lampadaires) {
    obstacles.push({ x: l.x, z: l.z, r: 0.25, h: 99 });
    occupe.push({ x: l.x, z: l.z, r: 1.5 });
  }

  // Murs de pneus au bord des grands virages, derrière les talus.
  // La brèche secrète : une pile de pneus la cache à qui arrive par la piste ;
  // la porte du tunnel, dans un rocher à côté du chemin.
  const secrete = ileSecrete();
  const pneus = [{ ...secrete.pneus, rouge: true }];
  obstacles.push({ ...secrete.pneus, r: 0.5, h: 99 });
  const fp = { x: Math.sin(secrete.porte.cap), z: Math.cos(secrete.porte.cap) };
  const rocher = { x: secrete.porte.x - fp.x * 1.6, z: secrete.porte.z - fp.z * 1.6, rot: secrete.porte.cap, hx: 2.4, hz: 1.6, h: 99 };
  obstacles.push(rocher);
  // Sur l'île secrète : le hangar, la tour, la manche à air.
  const { tour: tourS, manche } = SECRET;
  // Le hangar est ouvert vers la piste : on y entre en voiture (pour
  // prendre l'avion) ; seuls ses trois murs arrêtent.
  obstacles.push(...hangarSecret().murs);
  obstacles.push({ ...secrete.depuis(tourS.u, tourS.w), rot: secrete.cap, hx: 1.6, hz: 1.6, h: 99 });
  obstacles.push({ ...secrete.depuis(manche.u, manche.w), r: 0.2, h: 99 });
  // La falaise de la cascade, au pied du volcan : la bouche du tunnel est devant.
  const v = SECRET.volcan;
  obstacles.push({ ...secrete.depuis(v.u - v.rayon + 2.7, v.w), rot: secrete.cap, hx: 4, hz: 1.8, h: 99 });
  for (let i = 0; i < n; i += 2) {
    const c = courbure(i, pts);
    if (c.rayon > 30) continue;
    // À l'extérieur du virage s'il y a la place avant la plage, sinon dedans.
    let x = pts[i].x + c.ext.x * (BORD + 1.4);
    let z = pts[i].z + c.ext.z * (BORD + 1.4);
    if (!libre(x, z, 0.8)) {
      x = pts[i].x - c.ext.x * (BORD + 1.4);
      z = pts[i].z - c.ext.z * (BORD + 1.4);
    }
    if (!libre(x, z, 0.8)) continue;
    if (pneus.some((p) => Math.hypot(p.x - x, p.z - z) < 3)) continue;
    pneus.push({ x, z, rouge: pneus.length % 3 === 1 });
    obstacles.push({ x, z, r: 0.5, h: 99 });
    occupe.push({ x, z, r: 1.2 });
  }

  // Des arbres sur l'herbe libre (en tournesol : bien répartis sur l'ovale).
  const arbres = [];
  const N = 2400;
  for (let k = 0; k < N && arbres.length < 170; k++) {
    const angle = k * 2.39996 + hasard(k) * 0.4;
    const r = Math.sqrt((k + 0.5) / N) * ILE_CIRCUIT.rayon * contourCircuit(angle) * (0.96 + hasard(k + 7) * 0.06);
    const x = ILE_CIRCUIT.x + Math.cos(angle) * r;
    const z = ILE_CIRCUIT.z + Math.sin(angle) * r;
    if (!libre(x, z, 3)) continue;
    if (occupe.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 1)) continue;
    if (arbres.some((p) => Math.hypot(p.x - x, p.z - z) < 3.4)) continue;
    arbres.push({ x, z, taille: 0.9 + hasard(k + 3) * 0.7, sapin: hasard(k + 11) < 0.45, teinte: hasard(k + 5) });
    obstacles.push({ x, z, r: 0.6, h: 99 });
  }

  const tremplins = POSES_TREMPLINS.map(({ f, cote, mega }) => {
    const i = Math.round(f * n);
    const cap = capPiste(i, pts);
    const taille = mega ? GRAND_TREMPLIN : TREMPLIN;
    const decale = cote * (DEMI - taille.largeur / 2 - 0.3);
    return { x: pts[i].x + Math.cos(cap) * decale, z: pts[i].z - Math.sin(cap) * decale, rot: cap, indice: i, mega: !!mega, ...taille };
  });

  // Côté mer : à l'opposé du centre de l'île.
  const is = Math.round(SORTIE.f * n);
  const caps = capPiste(is, pts);
  const ext = Math.sign(Math.cos(caps) * (pts[is].x - ILE_CIRCUIT.x) - Math.sin(caps) * (pts[is].z - ILE_CIRCUIT.z)) || 1;
  const decaleS = ext * (DEMI - 0.3); // au bord, contre le talus : le milieu de la piste reste libre
  tremplins.push({
    x: pts[is].x + Math.cos(caps) * decaleS, z: pts[is].z - Math.sin(caps) * decaleS,
    rot: caps + ext * SORTIE.deviation, indice: is, mega: false, sortie: true, ...TREMPLIN_SORTIE,
  });

  // Le tremplin secret, au bout du chemin de terre, au bord de l'eau.
  tremplins.push({ ...ileSecrete().tremplin, indice: -1, mega: false });

  return { portique, tribune, tour, panneaux, lampadaires, pneus, arbres, obstacles, tremplins };
}
