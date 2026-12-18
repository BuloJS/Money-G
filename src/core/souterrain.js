// Le circuit souterrain : sous l'île du circuit, une caverne néon où l'on
// fait la course (seul contre son fantôme, ou à 4 entre amis en démo). On y
// tombe en parachute par le trou du milieu de l'île. Un sprint de 2,3 km :
// de longues lignes droites, deux loopings, quatre sauts au-dessus du vide
// (dont deux dans des tubes géants où l'on roule sur la paroi), un pont, des
// bosses, des accélérateurs, une ligne d'arrivée. Des murs relevés bordent
// toute la piste : on ne tombe qu'en ratant un saut.
//
// Le tracé reprend celui du prototype du joueur (réduit à 44 %). Tous les
// engins ont ici les mêmes performances. Règles pures, sans Three.js ;
// unités en mètres et secondes ; cap 0 vers +z, la droite vers -x (comme la
// voiture de l'île).

import { SURFACE, volcan } from "./dessous.js";

export const ECHELLE = 0.44;
const VOLCAN = volcan();
const CTRL = [[0, -150], [0, 200], [0, 550], [70, 900], [230, 1180], [450, 1380], [600, 1650], [560, 1980], [380, 2250], [150, 2480], [-60, 2720], [-80, 2980], [120, 3180], [340, 3330], [450, 3600], [400, 3920], [250, 4200], [30, 4400],
  // Le canal du jet ski, après le relais. Le premier point est celui que la
  // courbe prolongeait déjà : la partie voiture ne change pas d'un millimètre.
  [-190, 4600], [-330, 4880], [-360, 5200], [-260, 5520], [-60, 5780], [150, 6000],
  // La ligne droite du méga-saut (le point que la courbe prolongeait).
  [360, 6220],
  // La suite du canal (le premier point, encore celui que la courbe
  // prolongeait) : deuxièmes vagues, slalom, le saut de transformation.
  [570, 6440], [800, 6600], [1050, 6650], [1300, 6560],
  // La manche en avion : un grand virage dans la caverne, jusque sous le
  // volcan de l'île secrète.
  [1550, 6380], [1700, 6050], [1650, 5650], [1400, 5300], [1050, 5050], [VOLCAN.x / ECHELLE, VOLCAN.z / ECHELLE]];
const FIN_VOITURE = 17; // le dernier point de la partie voiture

export const COURSE = {
  largeur: 22, // la piste
  gravite: 14,
  pointe: 30, // m/s (108 km/h), pour tous les engins
  bonusBoost: 9,
  accel: 17,
  frein: 26,
  recul: 8,
  frottement: 3.5,
  virage: 1.7, // rad/s à petite vitesse
  adherence: 8, // la trajectoire rejoint le nez
  adherenceDrift: 2.4,
  adherenceEau: 5.5, // dans le canal du jet ski
  lacetAir: 0.7, // en l'air, les côtés tournent à peine (viser la réception)
  dureeSalto: 0.8, // un salto par appui sur ⤴
  bond: 9.5, // m/s : ⤴ au sol, un saut (3,2 m de haut, 1,4 s en l'air, sans salto)
  boost: { vidage: 1 / 3, recharge: 1 / 9, salto: 0.35 },
  pad: { vitesse: 41, duree: 0.9, demiLong: 4, demiLarge: 6 },
  rayonVoiture: 1.1,
  vide: -6, // en dessous : on tombe, puis on repart du dernier point de passage
  reprise: 14, // la vitesse en repartant
  vitesseRef: 25, // la vitesse pour laquelle les sauts sont réglés
  pasMax: 1 / 120,
};

// ---------------------------------------------------------------- tracé --
// Catmull-Rom centripète (comme celle de Three.js), rééchantillonnée tous
// les mètres.
function segment(p0, p1, p2, p3) {
  const d = (a, b) => Math.pow((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2, 0.25);
  let dt0 = d(p0, p1);
  let dt1 = d(p1, p2);
  let dt2 = d(p2, p3);
  if (dt1 < 1e-4) dt1 = 1;
  if (dt0 < 1e-4) dt0 = dt1;
  if (dt2 < 1e-4) dt2 = dt1;
  return [0, 1].map((k) => {
    const [x0, x1, x2, x3] = [p0[k], p1[k], p2[k], p3[k]];
    const t1 = ((x1 - x0) / dt0 - (x2 - x0) / (dt0 + dt1) + (x2 - x1) / dt1) * dt1;
    const t2 = ((x2 - x1) / dt1 - (x3 - x1) / (dt1 + dt2) + (x3 - x2) / dt2) * dt1;
    return [x1, t1, -3 * x1 + 3 * x2 - 2 * t1 - t2, 2 * x1 - 2 * x2 + t1 + t2];
  });
}

function construireTrace() {
  const c = CTRL.map(([x, z]) => [x * ECHELLE, z * ECHELLE]);
  const n = c.length;
  const P = [[2 * c[0][0] - c[1][0], 2 * c[0][1] - c[1][1]], ...c, [2 * c[n - 1][0] - c[n - 2][0], 2 * c[n - 1][1] - c[n - 2][1]]];
  const fin = [];
  for (let i = 0; i < n - 1; i++) {
    const q = segment(P[i], P[i + 1], P[i + 2], P[i + 3]);
    for (let k = 0; k < 300; k++) {
      const t = k / 300;
      fin.push(q.map((a) => a[0] + a[1] * t + a[2] * t * t + a[3] * t * t * t));
    }
  }
  fin.push(c[n - 1]);
  const cumul = [0];
  for (let i = 1; i < fin.length; i++) cumul.push(cumul[i - 1] + Math.hypot(fin[i][0] - fin[i - 1][0], fin[i][1] - fin[i - 1][1]));
  const L = cumul[cumul.length - 1];
  const N = Math.round(L);
  const DS = L / N;
  const PX = new Float64Array(N + 1);
  const PZ = new Float64Array(N + 1);
  let j = 0;
  for (let i = 0; i <= N; i++) {
    const s = i * DS;
    while (j < cumul.length - 2 && cumul[j + 1] < s) j++;
    const f = (s - cumul[j]) / (cumul[j + 1] - cumul[j] || 1);
    PX[i] = fin[j][0] + (fin[j + 1][0] - fin[j][0]) * f;
    PZ[i] = fin[j][1] + (fin[j + 1][1] - fin[j][1]) * f;
  }
  const TX = new Float64Array(N + 1);
  const TZ = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(N, i + 1);
    const l = Math.hypot(PX[b] - PX[a], PZ[b] - PZ[a]);
    TX[i] = (PX[b] - PX[a]) / l;
    TZ[i] = (PZ[b] - PZ[a]) / l;
  }
  // L'abscisse de chaque point de contrôle.
  const bornes = c.map((_, j) => cumul[Math.min(cumul.length - 1, j * 300)]);
  return { L, N, DS, PX, PZ, TX, TZ, bornes };
}

const T = construireTrace();
const G = COURSE.gravite;
const DEMI = COURSE.largeur / 2;
const RAMPE = 66; // la longueur d'un tremplin avant le vide

// Les sauts au-dessus du vide : où (en m), la longueur du vide, la hauteur
// du tremplin. À la lèvre, la voiture est catapultée : à la vitesse de
// référence, elle se pose 10 m après le vide (plus vite, plus loin).
// Le 2e et le 4e passent dans un tube géant (voir plus bas) ; les autres ont
// un cerceau néon au sommet.
export const TUBE = { rayon: 8, entree: 2, fondu: 8, tour: 4.6, rappel: 1.5, recentre: 0.78 };
// Le relais : l'ancienne ligne d'arrivée. On y passe en jet ski, et la course
// continue dans un canal d'eau néon (une trentaine de secondes).
const RELAIS = T.bornes[FIN_VOITURE] - 44;
const SAUTS = [
  ...[[760, 48, 14.4], [1700, 62, 21.6, true], [2800, 80, 26], [4200, 68, 22, true]].map(([u, n, h, tube]) => ({ a: u * ECHELLE, n, h: h * ECHELLE, tube })),
  // Le canal : une cascade au-dessus du vide, un tube d'eau, puis le
  // méga-saut final (plus de 3 s de vol, à 26 m de haut).
  { a: RELAIS + 250, n: 44, h: 6, eau: true },
  { a: RELAIS + 560, n: 60, h: 9.5, tube: true, eau: true },
  { a: RELAIS + 800, n: 72, h: 14, eau: true, mega: true },
  // Le saut de transformation : au sommet, un anneau de feu, et l'on repart
  // en avion. Dessous, le vide jusqu'au bout (on ne retombe plus).
  { a: RELAIS + 1390, n: T.L - RELAIS - 1390 + 10, h: 16, eau: true, transfo: true },
].map(({ a, n, h: haut, tube, eau = false, mega = false, transfo = false }) => {
  const t = (n + 10) / COURSE.vitesseRef;
  const vy = transfo ? 16 : ((G * t * t) / 2 - haut) / t;
  const tSommet = vy / G;
  return {
    a, n, h: haut, vy, eau, mega, transfo,
    cerceau: tube ? null : { s: a + COURSE.vitesseRef * tSommet, y: haut + (vy * vy) / (2 * G), r: transfo ? 9 : mega ? 7 : 5.5 },
    tube: tube ? { s0: a + TUBE.entree, s1: a + n - TUBE.entree, R: TUBE.rayon } : null,
  };
});
const PONT = { s: 3450 * ECHELLE, rampe: 11, long: 22, h: 3 };
// Les bosses : douces (on ne décolle pas, même à fond sur un accélérateur), et
// finies 40 m avant le pied du premier tremplin.
const BOSSES = { s: 140, long: 88, h: 0.1, onde: 22 };
// La route ondulée, après la réception du 2e saut : de longues vagues douces
// (on les sent, on n'en décolle pas), finies avant l'élan du 3e saut.
const ONDES = { s: 850, long: 240, h: 0.55, onde: 60 };
// Les vagues du canal, entre la cascade et le tube d'eau : de vraies
// vagues qui roulent vers l'avant (au chrono de la course, les mêmes pour
// tout le monde). Prise à fond, une crête lance en l'air (assez pour un
// salto) et recharge un peu le boost.
const VAGUES = [300, 950].map((d) => ({ s: RELAIS + d, long: 104, h: 1.9, onde: 34, large: 12, vitesse: 8, saut: 7.5, boost: 0.12 }));
// Le slalom : des portes de deux bouées, une à gauche, une à droite. Passer
// une porte recharge un peu le boost ; une bouée, ça rebondit.
const BOUEES = {
  demiPorte: 3.2, rayon: 0.7, boost: 0.08,
  portes: [0, 1, 2, 3, 4].map((k) => ({ s: RELAIS + 1085 + 30 * k, lat: k % 2 ? 5 : -5 })),
};
// Les geysers, après le tube d'eau : chacun jaillit à son tour (3 s de
// cycle, 1,1 s de jet). Passer dessus pendant le jet envoie très haut.
const GEYSERS = {
  cycle: 3, jet: 1.1, rayon: 3, vy: 15, boost: 0.2,
  liste: [[655, -5, 0], [675, 4, 1], [695, 0, 2]].map(([d, lat, phase]) => ({ s: RELAIS + d, lat, phase })),
};
// Le passage secret de la cascade : à droite de la rampe, une fente entre
// deux piliers, derrière un rideau d'eau. Passée sans toucher les piliers,
// la lèvre lance plus haut et plus vite (on survole une partie des vagues).
const SECRET = { k: 4, s: RELAIS + 250 - 20, piliers: [5.6, 10], rayon: 0.6, demiLarge: 0.55, vy: 15, vitesse: 41, elan: 3.6, touche: 0.8 };
// Les loopings : le premier dans la ligne droite du départ, le second juste
// avant l'arrivée. On y entre par la gauche, on en ressort décalé à droite.
const BOUCLES = [{ s: 125, R: 10, decal: 8 }, { s: 2262, R: 10, decal: 8 }];
const PADS = [66, ...SAUTS.flatMap((g) => [g.a - RAMPE - 44, g.a - RAMPE - 84]), PONT.s - PONT.rampe - 44];
// Les murs relevés, tout le long de la piste (on y glisse, on ne passe pas
// par-dessus) : seuls les vides des sauts sont ouverts.
const BANC = { large: 8, rayon: 11, mur: 4 };
const DEPART = 53;

// ----------------------------------------------------------------- vol --
// La troisième manche, en avion : passé l'anneau de feu, on vole dans un
// couloir invisible qui suit la courbe de la piste (16 m de chaque côté,
// 9 m au-dessus et au-dessous de son axe). L'avion avance seul ; un côté
// pour virer (lâché, le nez suit le couloir), ⤴ tenu pour monter, ↓ (ou
// les deux côtés) pour descendre ; lâché, il revient doucement dans l'axe.
// Les parois font rebondir : on ne tombe jamais. Des anneaux rechargent le
// boost et lancent l'avion. L'arrivée : la bouche de la cheminée du volcan.
const TRANSFO = SAUTS.find((g) => g.transfo);
const VOL = {
  debut: TRANSFO.cerceau.s, // l'anneau de feu : on y devient avion
  vitesse: 40, boost: 12, anneau: 56, elan: 1.2,
  virage: 1.3, assiste: 1.5, monte: 9, retour: 0.8, roulis: 0.7,
  demiLarge: 16, demiHaut: 9, rayonAnneau: 4.5,
};
// L'axe du couloir : on plonge dans le vide (au ras de la grille, tout en
// bas), on remonte, puis la grande montée vers le volcan. (s depuis
// l'anneau de feu, hauteur.)
const AXE = [[0, TRANSFO.cerceau.y], [150, 2], [300, -38], [430, -38], [650, 28], [850, 42], [T.L - VOL.debut, 95]];
export function hauteurVol(s) {
  const u = Math.max(0, s - VOL.debut);
  let k = 0;
  while (k < AXE.length - 2 && u > AXE[k + 1][0]) k++;
  const [u0, y0] = AXE[k];
  const [u1, y1] = AXE[k + 1];
  const f = Math.max(0, Math.min(1, (u - u0) / (u1 - u0)));
  return y0 + (y1 - y0) * (1 - Math.cos(Math.PI * f)) / 2;
}
const ANNEAUX = [[60, 0, 0], [200, -6, 0], [300, 5, -3], [380, -5, 3], [470, 0, -2], [560, 6, 4], [700, -6, 0], [800, 4, -4], [930, -2, 3], [1030, 3, 0]]
  .filter(([d]) => VOL.debut + d < T.L - 40)
  .map(([d, lat, dy]) => ({ s: VOL.debut + d, lat, dy, y: hauteurVol(VOL.debut + d) + dy }));
// Au bout du couloir, la bouche de la cheminée du volcan : un puits
// vertical qui monte à travers la roche de l'île. L'avion y grimpe tout seul,
// le nez vers le ciel ; ← → le font tourner autour du puits, pour éviter les
// rochers en saillie (touché : il vrille et ralentit). Des anneaux donnent
// le boost. L'arrivée : la sortie du cratère, tout en haut.
const ENTREE = T.L - 20;
const ARRIVEE = ENTREE; // (la ligne dessinée au sol : la course finit en haut du puits)
const CHEMINEE = (() => {
  const C = { ...versMonde(T.L), bas: hauteurVol(T.L), haut: SURFACE - 8, rayon: 5, paroi: 9, monte: 11, boost: 6, elan: 7, tour: 1.7, ralenti: 2 };
  C.rochers = [[15, 0.3], [27, 2.6], [39, 4.9], [51, 1.2], [63, 3.6], [75, 5.8]].map(([d, a]) => ({ y: C.bas + d, a, large: 0.85 }));
  C.anneaux = [[21, 4.4], [45, 3], [69, 1]].map(([d, a]) => ({ y: C.bas + d, a, large: 0.5 }));
  return C;
})();

// Les points de passage : chaque début de plateforme et tous les 100 m.
const PASSAGES = (() => {
  const p = [DEPART];
  // Pas sur l'élan d'un saut : on repart avant les accélérateurs, pour avoir de quoi le passer.
  for (let s = 100; s < TRANSFO.a; s += 100) if (surPlateforme(s - 3) && surPlateforme(s + 3) && !SAUTS.some((g) => s > g.a - 165 && s < g.a)) p.push(s);
  for (const g of SAUTS) p.push(g.a + g.n + 12, g.a - 165);
  return p.filter((s) => s < TRANSFO.a).sort((a, b) => a - b);
})();

export const PISTE = {
  ...T, largeur: COURSE.largeur, sauts: SAUTS, pont: PONT, bosses: BOSSES, ondes: ONDES, boucles: BOUCLES,
  pads: PADS, banc: BANC, depart: DEPART, arrivee: ARRIVEE, passages: PASSAGES, rampe: RAMPE,
  relais: RELAIS, vagues: VAGUES, geysers: GEYSERS, secret: SECRET, bouees: BOUEES,
  vol: VOL, transfo: TRANSFO, anneaux: ANNEAUX, cheminee: CHEMINEE, volcan: VOLCAN, entree: ENTREE,
};

export function surPlateforme(s) {
  if (s < 0 || s > T.L) return false;
  for (const g of SAUTS) if (s > g.a && s < g.a + g.n) return false;
  return true;
}

// Le profil en long : tremplins, pont, bosses, route ondulée.
export function profil(s) {
  let h = 0;
  for (const g of SAUTS) {
    const d = s - (g.a - RAMPE);
    if (d >= 0 && s <= g.a) h = g.h * Math.pow(d / RAMPE, 1.6);
  }
  const p = PONT;
  if (s >= p.s - p.rampe && s < p.s) h = (p.h * (s - p.s + p.rampe)) / p.rampe;
  else if (s >= p.s && s <= p.s + p.long) h = p.h;
  else if (s > p.s + p.long && s <= p.s + p.long + p.rampe) h = p.h * (1 - (s - p.s - p.long) / p.rampe);
  for (const b of [BOSSES, ONDES]) if (s >= b.s && s <= b.s + b.long) h += b.h * (1 - Math.cos((2 * Math.PI * (s - b.s)) / b.onde));
  return h;
}

// La hauteur des vagues du canal à (s, lat), au temps de course `t` (elles
// s'effacent vers les rives).
export function vague(s, lat, t) {
  const c = crete(s, lat, t);
  if (!c || Math.abs(c.d) >= c.V.large / 2) return 0;
  const k = Math.cos((Math.PI * c.d) / c.V.large);
  return c.haut * k * k;
}
// La crête la plus proche : `d` l'écart (négatif avant la crête), `haut` sa
// hauteur ici, `V` sa zone de vagues.
function crete(s, lat, t) {
  const V = VAGUES.find((z) => s > z.s && s < z.s + z.long);
  if (!V) return null;
  const u = s - V.s;
  const a = Math.abs(lat);
  if (a >= DEMI - 0.8) return null;
  const d = ((((u - V.vitesse * t) % V.onde) + V.onde) % V.onde) - V.onde / 2;
  const k = Math.min(1, (DEMI - 0.8 - a) / 2.2);
  return { d, V, haut: V.h * Math.sin((Math.PI * u) / V.long) * k * k * (3 - 2 * k) };
}

// Un geyser jaillit-il au temps `t` ? (0 au repos ; de 0 à 1 pendant le jet.)
export function jet(g, t) {
  const C = GEYSERS.cycle;
  const p = ((((t + g.phase) % C) + C) % C) - (C - GEYSERS.jet);
  return p > 0 ? p / GEYSERS.jet : 0;
}

// La largeur des murs relevés à `s` (0 au-dessus du vide).
export function largeurBanc(s) {
  return surPlateforme(s) ? BANC.large : 0;
}
// La hauteur du haut du mur (au-dessus du profil) : on ne passe pas en dessous.
export const hautMur = () => hauteurBanc(BANC.large) + BANC.mur;
export const hauteurBanc = (d) => {
  const r = BANC.rayon;
  const x = Math.min(d, r * 0.95);
  return r - Math.sqrt(r * r - x * x);
};

// La hauteur du sol de la piste en (s, lat), ou null au-dessus du vide.
// Avec le temps de course `t`, les vagues du canal en plus.
export function hauteurPiste(s, lat, t = null) {
  if (!surPlateforme(s)) return null;
  const a = Math.abs(lat);
  if (a <= DEMI) return profil(s) + (t === null ? 0 : vague(s, lat, t));
  const b = largeurBanc(s);
  if (a > DEMI + b) return null;
  return profil(s) + hauteurBanc(a - DEMI);
}

// Du repère de la piste au monde : le point à `s` mètres, `lat` à droite.
export function versMonde(s, lat = 0) {
  const f = Math.max(0, Math.min(T.N, s / T.DS));
  const i = Math.min(T.N - 1, Math.floor(f));
  const k = f - i;
  const x = T.PX[i] + (T.PX[i + 1] - T.PX[i]) * k;
  const z = T.PZ[i] + (T.PZ[i + 1] - T.PZ[i]) * k;
  const tx = T.TX[i] + (T.TX[i + 1] - T.TX[i]) * k;
  const tz = T.TZ[i] + (T.TZ[i + 1] - T.TZ[i]) * k;
  const l = Math.hypot(tx, tz);
  return { x: x - (tz / l) * lat, z: z + (tx / l) * lat, cap: Math.atan2(tx, tz) };
}

// ----------------------------------------------------------------- tubes --
// Un tube géant suit la trajectoire d'un saut (à la vitesse de référence) :
// son fond est cette trajectoire, on y roule sur la paroi. `th` : l'angle
// autour de l'axe (0 au fond, positif vers la droite, 2π un tour complet).
export const fondTube = (g, s) => {
  const t = (s - g.a) / COURSE.vitesseRef;
  return g.h + g.vy * t - (G * t * t) / 2;
};
export const penteTube = (g, s) => (g.vy - (G * (s - g.a)) / COURSE.vitesseRef) / COURSE.vitesseRef;
// Le point de la paroi à `s` (le long de l'axe), angle `th` : { s, lat, y }.
export function pointTube(g, s, th, R = g.tube.R) {
  const p = penteTube(g, s);
  const n = Math.sqrt(1 + p * p);
  const monte = R * (1 - Math.cos(th));
  return { s: s - (monte * p) / n, lat: R * Math.sin(th), y: fondTube(g, s) + monte / n };
}
// L'axe du tube à `s`.
export function centreTube(g, s) {
  const p = penteTube(g, s);
  const n = Math.sqrt(1 + p * p);
  return { s: s - (g.tube.R * p) / n, lat: 0, y: fondTube(g, s) + g.tube.R / n };
}

// Du monde à la piste : l'échantillon le plus proche (cherché autour de
// `indice` s'il est connu), l'abscisse `s` et l'écart `lat` (à droite).
export function surPiste(x, z, indice = null) {
  let meilleur = 0;
  let dMin = Infinity;
  const essayer = (i) => {
    const d = (x - T.PX[i]) ** 2 + (z - T.PZ[i]) ** 2;
    if (d < dMin) {
      dMin = d;
      meilleur = i;
    }
  };
  if (indice === null) {
    for (let i = 0; i <= T.N; i += 4) essayer(i);
    const c = meilleur;
    for (let i = Math.max(0, c - 4); i <= Math.min(T.N, c + 4); i++) essayer(i);
  } else {
    for (let i = Math.max(0, indice - 40); i <= Math.min(T.N, indice + 40); i++) essayer(i);
  }
  // Entre deux échantillons, la tangente tourne en douceur : on cherche le
  // point du segment dont la normale passe par (x, z). L'abscisse reste
  // continue dans les virages, même loin du milieu (sinon, décalé sur un
  // tremplin, le sol ferait de petites marches).
  const i = meilleur;
  let j = (x - T.PX[i]) * T.TX[i] + (z - T.PZ[i]) * T.TZ[i] >= 0 ? i : i - 1;
  j = Math.max(0, Math.min(T.N - 1, j));
  const ax = T.PX[j];
  const az = T.PZ[j];
  const bx = T.PX[j + 1] - ax;
  const bz = T.PZ[j + 1] - az;
  const px = x - ax;
  const pz = z - az;
  let f = (px * bx + pz * bz) / (bx * bx + bz * bz);
  let tx = T.TX[j];
  let tz = T.TZ[j];
  for (let k = 0; k < 3; k++) {
    const g = Math.max(-0.5, Math.min(1.5, f));
    tx = T.TX[j] + (T.TX[j + 1] - T.TX[j]) * g;
    tz = T.TZ[j] + (T.TZ[j + 1] - T.TZ[j]) * g;
    f = (px * tx + pz * tz) / (bx * tx + bz * tz);
  }
  const l = Math.hypot(tx, tz);
  const dx = px - f * bx;
  const dz = pz - f * bz;
  return { i, s: (j + f) * T.DS, lat: (-dx * tz + dz * tx) / l };
}

// --------------------------------------------------------------- bolide --
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Les places sur la grille : trois rangs de deux (6 joueurs).
export function placeDepart(rang = 0) {
  const s = DEPART - 7 * Math.floor(rang / 2);
  const lat = rang % 2 ? 4.5 : -4.5;
  return { s, lat };
}

export function nouveauBolide(rang = 0, engin = "voiture") {
  const { s, lat } = placeDepart(rang);
  return poser({ engin, boost: 1, salto: 0, saltoVise: 0, temps: 0, fini: null, relais: null, avion: false, cheminee: null, dy: 0, sortie: false, passage: DEPART, sauts: 0, saltos: 0, cerceaux: [], arme: null, nitro: 0, bouclier: 0, viseur: null }, s, lat, 0);
}

// Pose le bolide sur la piste à (s, lat), dans l'axe, à la vitesse v.
function poser(e, s, lat, v) {
  const p = versMonde(s, lat);
  const r = surPiste(p.x, p.z);
  return {
    ...e, x: p.x, z: p.z, y: hauteurPiste(s, lat) ?? 0, cap: p.cap, dir: p.cap, v, vy: 0, volant: 0,
    enLair: false, tAir: 0, chute: 0, boucle: null, tube: null, roulis: 0, pad: 0, touche: 0, vrille: 0, pousse: 0, booste: false, glisse: 0,
    i: r.i, s: r.s, lat: r.lat, salto: 0, saltoVise: 0, tangage: 0, secret: false, geyser: false,
  };
}

// Un pas de course. `entrees` : { gaz, frein, gauche, droite, boost, saut }.
// `autres` : les adversaires ({ x, y, z, vx, vz }), pour se cogner.
// `bloque` : pendant le compte à rebours, on ne bouge pas.
export function pasCourse(e0, entrees, dt, autres = [], bloque = false) {
  const n = Math.max(1, Math.ceil(dt / COURSE.pasMax - 1e-6));
  const h = dt / n;
  const evenements = [];
  let e = e0;
  for (let k = 0; k < n; k++) {
    e = pas(e, k === 0 ? entrees : { ...entrees, saut: false }, h, autres, bloque, evenements);
  }
  return { etat: e, evenements };
}

function pas(e0, entrees0, dt, autres, bloque, evenements) {
  const e = { ...e0 };
  if (bloque) return e;
  if (e.fini === null) e.temps += dt;
  // Touché (une arme) : en vrille, sans commandes, l'élan s'en va.
  let entrees = entrees0;
  e.bouclier = Math.max(0, (e.bouclier ?? 0) - dt);
  if (e.touche > 0) {
    e.touche = Math.max(0, e.touche - dt);
    e.vrille = (e.vrille ?? 0) + dt * 11;
    if (!e.enLair) e.v -= Math.sign(e.v) * Math.min(Math.abs(e.v), 50 * dt);
    entrees = { gaz: false, frein: false, gauche: false, droite: false, boost: false, saut: false };
    if (e.touche === 0) e.vrille = 0;
  }
  const sens = entrees.gauche && entrees.droite ? 0 : (entrees.droite ? 1 : 0) - (entrees.gauche ? 1 : 0);
  e.volant += (sens - e.volant) * Math.min(1, dt * 7);

  // Le boost : la jauge se vide en le tenant, se recharge doucement.
  e.booste = !!entrees.boost && e.boost > 0.01;
  e.boost = Math.max(0, Math.min(1, e.boost + (e.booste ? -COURSE.boost.vidage : COURSE.boost.recharge) * dt));
  e.pad = Math.max(0, e.pad - dt);

  // La manche en avion (et la cheminée du volcan, après l'arrivée).
  if (e.avion) return e.cheminee ? grimper(e, entrees, dt, evenements) : piloter(e, entrees, dt, autres, evenements);

  if (e.chute > 0) {
    // Tombé dans le vide : un instant de chute, puis on repart du dernier passage.
    e.chute += dt;
    e.vy -= G * dt;
    e.y += e.vy * dt;
    e.x += Math.sin(e.dir) * e.v * dt;
    e.z += Math.cos(e.dir) * e.v * dt;
    if (e.chute > 1.1) {
      evenements.push({ type: "repart", s: e.passage });
      return poser({ ...e, chute: 0 }, e.passage, 0, COURSE.reprise);
    }
    return e;
  }

  if (e.boucle) return boucler(e, dt, evenements);
  if (e.tube) return tuber(e, dt, evenements);

  const pointe = COURSE.pointe + (e.booste ? COURSE.bonusBoost : 0);
  e.tSol = e.enLair ? 0 : (e.tSol ?? 0) + dt;
  if (!e.enLair) rouler(e, entrees, dt, pointe, evenements);
  else voler(e, entrees, dt, pointe);

  // Avancer.
  const sAvant = e.s;
  const yAvant = e.y;
  // Le sol sous nous avant d'avancer : en l'air, si on était au-dessus, on ne
  // peut pas passer dessous (un tremplin qui monte plus vite que nous).
  const t = e.temps;
  const solAvant = hauteurPiste(e.s, e.lat, t);
  const latAvant = e.lat;
  e.x += Math.sin(e.dir) * e.v * dt;
  e.z += Math.cos(e.dir) * e.v * dt;
  // Le souffle d'une grenade pousse sur le côté (le mur retient… ou pas, au bord d'un vide).
  if (e.pousse) {
    const c = versMonde(e.s).cap;
    e.x += -Math.cos(c) * e.pousse * dt;
    e.z += Math.sin(c) * e.pousse * dt;
    e.pousse *= Math.max(0, 1 - 3 * dt);
    if (Math.abs(e.pousse) < 0.2) e.pousse = 0;
  }
  const r = surPiste(e.x, e.z, e.i);
  e.i = r.i;
  e.s = r.s;
  e.lat = r.lat;
  cogner(e, autres, evenements);
  if (!e.enLair) slalom(e, sAvant, evenements);

  // Les murs relevés : au bord, on glisse le long du mur (frôlé, il ne
  // freine presque pas ; pris de face, il freine).
  const banc = largeurBanc(e.s);
  if (banc > 0) {
    const bord = DEMI + banc - 0.6;
    // (Venant de l'intérieur ; ou au bout d'un saut, un peu à côté : le mur
    // rattrape. Plus loin dehors, c'est le vide.)
    // (Au bout du méga-saut, qui porte loin, le filet est plus large.)
    const finSaut = SAUTS.find((g) => e.s > g.a + g.n && e.s < g.a + g.n + 70);
    const dedans = Math.abs(latAvant) < bord + 1 || (finSaut && Math.abs(e.lat) < bord + (finSaut.mega ? 18 : 9));
    // (Lancé par un geyser, ou d'un bond depuis le mur : une vitre retient.)
    if (Math.abs(e.lat) > bord && dedans && (e.y < profil(e.s) + hautMur() || e.geyser)) {
      const signe = Math.sign(e.lat);
      const p = versMonde(e.s, signe * bord);
      e.x = p.x;
      e.z = p.z;
      e.lat = signe * bord;
      const d = angle(e.dir - p.cap);
      e.v *= 1 - dt * (0.1 + 1.6 * Math.abs(Math.sin(d)));
      // On garde la vitesse, la trajectoire se range le long du mur.
      if (Math.abs(d) < Math.PI / 2) e.dir = p.cap + d * 0.3;
      if (Math.abs(angle(e.cap - p.cap)) < Math.PI / 2) e.cap = p.cap + angle(e.cap - p.cap) * 0.6;
      evenements.push({ type: "frotte" });
    }
  }

  if (!e.enLair) {
    // La lèvre d'un tremplin : catapulté au-dessus du vide.
    const saut = SAUTS.find((g) => sAvant <= g.a && e.s > g.a);
    if (saut) {
      decoller(e, saut.vy, evenements, "saut");
      e.y = saut.h;
      lancer(e, saut, evenements);
    } else {
      const sol = hauteurPiste(e.s, e.lat, t);
      if (sol === null) {
        // Sorti par le côté (ou le bord d'une plateforme) : il tombe.
        decoller(e, 0, evenements, "bord");
      } else {
        // Le sol tire plus vite que la gravité (haut d'une bosse, du pont) : on décolle.
        const vySol = (sol - yAvant) / dt;
        // (Pas juste après s'être posé : le temps que la suspension prenne la
        // pente. Jamais sur un mur relevé : on y reste collé, sans s'envoler
        // par-dessus.)
        // Ni sur la route ondulée : ses vagues sont trop douces pour décoller,
        // seuls les à-coups du calcul en virage le feraient croire.
        // (Les vagues du canal non plus : elles lancent à leur crête, plus bas.)
        const surOndes = [ONDES, ...VAGUES].some((o) => e.s >= o.s && e.s <= o.s + o.long);
        if (e.vy - vySol > G * dt * 1.4 && e.v > 8 && e.tSol > 0.15 && Math.abs(e.lat) < DEMI - 0.5 && !surOndes) decoller(e, e.vy, evenements, "bosse");
        else {
          e.y = sol;
          e.vy = vySol;
        }
      }
    }
    // La crête d'une vague, passée à fond : lancé (plus la vague est haute, plus haut).
    if (!e.enLair && e.v > 15 && Math.abs(e.lat) < DEMI - 0.5) {
      const a = crete(sAvant, latAvant, t - dt);
      const b = crete(e.s, e.lat, t);
      if (a && b && a.V === b.V && a.d < 0 && b.d >= 0 && b.d < b.V.large / 2 && b.haut > 0.3) {
        decoller(e, (b.V.saut * b.haut) / b.V.h, evenements, "vague");
        e.boost = Math.min(1, e.boost + b.V.boost);
      }
    }
    // Un geyser en plein jet : envoyé très haut.
    if (!e.enLair) {
      for (const g of GEYSERS.liste) {
        if (jet(g, t) > 0 && Math.hypot(e.s - g.s, e.lat - g.lat) < GEYSERS.rayon) {
          decoller(e, GEYSERS.vy, evenements, "geyser");
          e.geyser = true;
          e.boost = Math.min(1, e.boost + GEYSERS.boost);
          break;
        }
      }
    }
    // Le passage secret de la cascade : la fente entre les piliers… ou un pilier.
    if (sAvant < SECRET.s && e.s >= SECRET.s && e.y < profil(SECRET.s) + 3) {
      const pilier = SECRET.piliers.some((l) => Math.abs(e.lat - l) < SECRET.rayon + SECRET.demiLarge);
      if (pilier) {
        e.touche = Math.max(e.touche ?? 0, SECRET.touche);
        e.secret = false;
        evenements.push({ type: "pilier" });
      } else if (e.lat > SECRET.piliers[0] && e.lat < SECRET.piliers[1]) {
        e.secret = true;
        evenements.push({ type: "passage" });
      }
    }
    // ⤴ au sol : un saut, partout, même sur un mur relevé (à fond, au boost,
    // on y monte souvent dans les virages). Depuis le mur, le bond repart un
    // peu vers le milieu, et une vitre retient au-dessus du mur.
    if (!e.enLair && entrees.saut && !e.boucle && !e.tube && e.tSol > 0.15) {
      decoller(e, COURSE.bond, evenements, "bond");
      if (Math.abs(e.lat) >= DEMI - 0.5) {
        e.geyser = true;
        e.dir = angle(e.dir + Math.sign(e.lat) * 0.1);
        e.cap = angle(e.cap + Math.sign(e.lat) * 0.1);
      }
    }
  } else {
    e.vy -= G * dt;
    e.y += e.vy * dt;
    e.tAir += dt;
    // Les cerceaux néon au sommet des sauts : la jauge de boost se remplit.
    for (const [k, g] of SAUTS.entries()) {
      const c = g.cerceau;
      if (c && sAvant <= c.s && e.s > c.s && !e.cerceaux.includes(k) && Math.hypot(e.lat, e.y - c.y) < c.r) {
        e.cerceaux = [...e.cerceaux, k];
        e.boost = 1;
        evenements.push({ type: "cerceau" });
      }
    }
    // L'anneau de feu, au sommet du saut de transformation : en avion !
    if (sAvant < VOL.debut && e.s >= VOL.debut) return transformer(e, evenements);
    // La lèvre d'un tremplin passée en l'air, au ras de la rampe (un petit
    // saut sur l'élan) : la catapulte marche quand même.
    const lancee = SAUTS.find((g) => sAvant <= g.a && e.s > g.a && e.y > g.h - 1.5 && e.y < g.h + 4);
    if (lancee) {
      e.vy = Math.max(e.vy, lancee.vy);
      e.y = Math.max(e.y, lancee.h);
      lancer(e, lancee, evenements);
      evenements.push({ type: "envol", quoi: "saut" });
    }
    // L'entrée d'un tube : on se pose sur la paroi, là où l'on arrive.
    const k = SAUTS.findIndex((g) => g.tube && sAvant <= g.tube.s0 && e.s > g.tube.s0);
    if (k >= 0) {
      const g = SAUTS[k];
      const fond = fondTube(g, e.s);
      if (e.y > fond - 4 && e.y < fond + 2 * g.tube.R && Math.abs(e.lat) < DEMI + BANC.large + 2) {
        const th = Math.max(-2.6, Math.min(2.6, e.lat / g.tube.R));
        e.tube = { k, u: e.s, th, lat0: e.lat, dy0: e.y - fond };
        e.v = Math.max(Math.abs(e.v), LANCER.vitesseMin);
        e.salto = 0;
        e.saltoVise = 0;
        evenements.push({ type: "tube" });
        return tuber(e, 0, evenements);
      }
    }
    const sol = hauteurPiste(e.s, e.lat, t);
    const auDessus = solAvant !== null && yAvant >= solAvant - 0.3;
    if (sol !== null && e.y <= sol && ((e.vy <= 0 && yAvant >= sol - 1.5) || auDessus)) atterrir(e, sol, evenements);
    else if (e.y < COURSE.vide) {
      e.chute = dt;
      evenements.push({ type: "vide" });
    }
  }

  // Les loopings : en passant leur pied dans le bon sens, on monte sur les
  // rails (même en sautant au bouton : on ne l'évite pas par-dessus).
  for (const b of BOUCLES) {
    if (!e.boucle && (!e.enLair || e.y < profil(b.s) + 4) && sAvant <= b.s && e.s > b.s && Math.abs(e.lat) < DEMI && Math.cos(angle(e.dir - versMonde(b.s).cap)) > 0.7) {
      e.boucle = { b: BOUCLES.indexOf(b), th: 0, l0: Math.max(-DEMI + 1, Math.min(DEMI - 1 - b.decal, e.lat)), entree: e.lat };
      e.v = Math.max(e.v, 16);
      Object.assign(e, { enLair: false, vy: 0, bond: false, salto: 0, saltoVise: 0, tAir: 0 });
      evenements.push({ type: "boucle" });
    }
  }
  // Les points de passage (au sol) et l'arrivée.
  if (!e.enLair && !e.boucle) {
    for (const p of PASSAGES) if (p > e.passage && e.s >= p && e.s < p + 30) e.passage = p;
  }
  // Le relais : transformation en jet ski, jauge de boost pleine.
  if (e.relais == null && sAvant < RELAIS && e.s >= RELAIS && Math.abs(e.lat) < DEMI + BANC.large + 1) {
    e.relais = e.temps;
    e.boost = 1;
    evenements.push({ type: "relais", temps: e.temps });
  }
  // (Sur toute la largeur, murs relevés compris.)
  if (e.fini === null && sAvant < ARRIVEE && e.s >= ARRIVEE && Math.abs(e.lat) < DEMI + BANC.large + 1) {
    e.fini = e.temps;
    evenements.push({ type: "arrivee", temps: e.temps });
  }
  return e;
}

// Le slalom du canal : une porte passée recharge un peu le boost ; une
// bouée fait rebondir (on la contourne, elle pousse sur le côté).
function slalom(e, sAvant, evenements) {
  const B = BOUEES;
  for (const p of B.portes) {
    if (Math.abs(e.s - p.s) > 2) continue;
    for (const c of [-1, 1]) {
      const l = p.lat + c * (B.demiPorte + B.rayon);
      const d = e.lat - l;
      if (Math.abs(d) < B.rayon + 0.6 && Math.abs(e.s - p.s) < B.rayon + 0.6) {
        const sens = Math.sign(d) || -c;
        const q = versMonde(e.s, l + sens * (B.rayon + 0.6));
        e.x = q.x;
        e.z = q.z;
        e.lat = l + sens * (B.rayon + 0.6);
        // (Une seule fois par bouée : on la longe, on ne s'y colle pas.)
        const id = p.s + c;
        if (e.bouee !== id) {
          e.bouee = id;
          e.v *= 0.8;
          evenements.push({ type: "bouee" });
        }
      }
    }
    if (sAvant < p.s && e.s >= p.s && Math.abs(e.lat - p.lat) < B.demiPorte) {
      e.boost = Math.min(1, e.boost + B.boost);
      evenements.push({ type: "porte" });
    }
  }
}

// L'anneau de feu : le jet ski devient avion, la jauge de boost se remplit.
function transformer(e, evenements) {
  Object.assign(e, {
    avion: true, enLair: true, bond: false, salto: 0, saltoVise: 0, tube: null, boucle: null, secret: false, geyser: false,
    dy: Math.max(-VOL.demiHaut, Math.min(VOL.demiHaut, e.y - hauteurVol(e.s))), boost: 1, v: Math.max(e.v, VOL.vitesse),
    lat: Math.max(-VOL.demiLarge, Math.min(VOL.demiLarge, e.lat)),
  });
  evenements.push({ type: "avion", temps: e.temps });
  return e;
}

// Un pas de vol. L'avion avance seul dans le couloir.
function piloter(e, entrees, dt, autres, evenements) {
  const sAvant = e.s;
  // La vitesse : la croisière, le boost, l'élan d'un anneau ; touché, il ralentit.
  const cible = e.pad > 0 ? VOL.anneau : VOL.vitesse + (e.booste ? VOL.boost : 0);
  e.v += (cible - e.v) * Math.min(1, dt * (e.v < cible ? 1.6 : 0.7));
  if (e.touche > 0) e.v = Math.max(VOL.vitesse * 0.6, e.v - 30 * dt);
  // Virer ; volant lâché, le nez suit le couloir (et revient vers son axe).
  const axe = versMonde(e.s).cap;
  if (Math.abs(e.volant) > 0.15) e.cap = angle(e.cap - e.volant * VOL.virage * dt);
  else e.cap = angle(e.cap + angle(axe + e.lat * 0.02 - e.cap) * Math.min(1, dt * VOL.assiste));
  e.dir = e.cap;
  e.roulis += (e.volant * VOL.roulis - e.roulis) * Math.min(1, dt * 4);
  // Monter, descendre ; lâché, retour doux dans l'axe.
  const vz = entrees.monte ? VOL.monte : entrees.frein ? -VOL.monte : -e.dy * VOL.retour;
  const dedans = Math.abs(e.dy) < VOL.demiHaut;
  e.dy += vz * dt;
  if (Math.abs(e.dy) > VOL.demiHaut) {
    e.dy = Math.sign(e.dy) * VOL.demiHaut;
    if (dedans) evenements.push({ type: "plafond" }); // (une fois : on y reste sans frotter)
  }
  e.x += Math.sin(e.cap) * e.v * dt;
  e.z += Math.cos(e.cap) * e.v * dt;
  const r = surPiste(e.x, e.z, e.i);
  e.i = r.i;
  e.s = r.s;
  e.lat = r.lat;
  // Les parois du couloir : on rebondit, on ne sort pas.
  if (Math.abs(e.lat) > VOL.demiLarge) {
    const l = Math.sign(e.lat) * VOL.demiLarge;
    const q = versMonde(e.s, l);
    e.x = q.x;
    e.z = q.z;
    e.lat = l;
    const a = versMonde(e.s).cap;
    e.cap = e.dir = a + angle(e.cap - a) * 0.3;
    e.v *= 1 - dt * 0.5;
    evenements.push({ type: "frotte" });
  }
  const yAvant = e.y;
  e.y = hauteurVol(e.s) + e.dy;
  cogner(e, autres, evenements);
  e.vy = (e.y - yAvant) / dt;
  e.tangage = Math.atan2(e.vy, Math.max(4, e.v));
  e.tAir += dt;
  // Les anneaux : boost plein, et un élan.
  for (const g of ANNEAUX) {
    if (sAvant < g.s && e.s >= g.s && Math.hypot(e.lat - g.lat, e.dy - g.dy) < VOL.rayonAnneau) {
      e.boost = 1;
      e.pad = VOL.elan;
      evenements.push({ type: "anneau" });
    }
  }
  // La bouche de la cheminée (sur toute la largeur du couloir) : on y entre.
  if (sAvant < ENTREE && e.s >= ENTREE) {
    const a = Math.atan2(e.z - CHEMINEE.z, e.x - CHEMINEE.x);
    e.cheminee = { a, r: Math.hypot(e.x - CHEMINEE.x, e.z - CHEMINEE.z) };
    e.vy = Math.max(e.vy, 4);
    evenements.push({ type: "cheminee" });
  }
  return e;
}

// Dans la cheminée du volcan : l'avion grimpe tout seul le long de la paroi,
// le dos tourné vers l'axe du puits ; un côté pour tourner autour.
function grimper(e, entrees, dt, evenements) {
  const C = CHEMINEE;
  const ch = { ...e.cheminee };
  ch.r += (C.rayon - ch.r) * Math.min(1, dt * 2.5);
  const sens = entrees.gauche && entrees.droite ? 0 : (entrees.droite ? 1 : 0) - (entrees.gauche ? 1 : 0);
  ch.a = angle(ch.a + sens * C.tour * dt); // (→ : vers la droite de l'image)
  const cible = e.touche > 0 ? C.ralenti : C.monte + (e.booste ? C.boost : 0) + (e.pad > 0 ? C.elan : 0);
  e.vy += (cible - e.vy) * Math.min(1, dt * 3);
  const yAvant = e.y;
  e.y += e.vy * dt;
  e.x = C.x + Math.cos(ch.a) * ch.r;
  e.z = C.z + Math.sin(ch.a) * ch.r;
  // Le nez vers le ciel, le ventre vers la paroi.
  e.cap = e.dir = Math.atan2(Math.cos(ch.a), Math.sin(ch.a));
  e.tangage += (1.25 - e.tangage) * Math.min(1, dt * 3);
  e.roulis += (sens * 0.45 - e.roulis) * Math.min(1, dt * 4);
  e.v = e.vy;
  e.tAir += dt;
  e.cheminee = ch;
  const passe = (o) => yAvant < o.y && e.y >= o.y && Math.abs(angle(ch.a - o.a)) < o.large;
  for (const r of C.rochers) {
    if (passe(r)) {
      e.touche = 0.8;
      e.vy = C.ralenti;
      evenements.push({ type: "rocher" });
    }
  }
  for (const g of C.anneaux) {
    if (passe(g)) {
      e.boost = 1;
      e.pad = VOL.elan;
      evenements.push({ type: "anneau" });
    }
  }
  // L'arrivée : la sortie du cratère.
  if (e.fini === null && e.y >= C.haut) {
    e.fini = e.temps;
    evenements.push({ type: "arrivee", temps: e.temps });
  }
  return e;
}

// Le temps qu'il reste à peu près jusqu'à l'arrivée (pour classer ceux qui
// courent encore quand on a quitté la caverne : les robots).
export function tempsRestant(e) {
  if (e.fini !== null) return 0;
  const C = CHEMINEE;
  const puits = (y) => Math.max(0, C.haut - y) / C.monte;
  if (e.cheminee) return puits(e.y);
  const s = e.s ?? 0;
  const vol = puits(C.bas) + Math.max(0, ENTREE - Math.max(s, VOL.debut)) / VOL.vitesse;
  return vol + Math.max(0, VOL.debut - s) / 30;
}

function rouler(e, entrees, dt, pointe, evenements) {
  // Les accélérateurs au sol.
  for (const s of PADS) {
    if (Math.abs(e.s - s) < COURSE.pad.demiLong && Math.abs(e.lat) < COURSE.pad.demiLarge) {
      if (e.pad <= 0) evenements.push({ type: "pad" });
      e.pad = COURSE.pad.duree;
      e.boost = Math.min(1, e.boost + 0.5 * dt * 4);
    }
  }
  if (e.pad > 0) e.v = Math.max(e.v, Math.min(COURSE.pad.vitesse, e.v + 40 * dt));
  const plafond = Math.max(pointe, e.pad > 0 ? COURSE.pad.vitesse : 0);
  if (entrees.frein) {
    e.v = e.v > 0.5 ? Math.max(0, e.v - COURSE.frein * dt) : Math.max(-COURSE.recul, e.v - COURSE.frein * 0.4 * dt);
  } else if (entrees.gaz || e.booste) {
    const a = e.booste ? COURSE.accel * 1.6 : COURSE.accel * Math.max(0.25, 1 - (e.v / plafond) ** 2);
    e.v = e.v < plafond ? Math.min(plafond, e.v + a * dt) : Math.max(plafond, e.v - 6 * dt);
  } else {
    e.v -= Math.sign(e.v) * Math.min(Math.abs(e.v), COURSE.frottement * dt);
  }
  if (e.v > plafond) e.v = Math.max(plafond, e.v - 5 * dt);
  // Tourner : vif à petite vitesse, plus large à fond.
  const v = Math.abs(e.v);
  const drift = entrees.frein && v > 15 && e.volant !== 0;
  const taux = (COURSE.virage * Math.min(1, v / 7)) / (1 + v / 45) * (drift ? 1.35 : 1);
  e.cap = angle(e.cap - e.volant * taux * dt * Math.sign(e.v || 1));
  const d = angle(e.cap - e.dir);
  // Sur l'eau, ça glisse un peu plus (le jet ski chasse en virage).
  const eau = e.s >= RELAIS;
  e.dir = angle(e.dir + d * Math.min(1, dt * (drift ? COURSE.adherenceDrift : eau ? COURSE.adherenceEau : COURSE.adherence)));
  e.glisse = angle(e.cap - e.dir);
  // On ne garde pas un nez à 90° de la trajectoire.
  if (Math.abs(e.glisse) > 0.7) e.dir = angle(e.cap - Math.sign(e.glisse) * 0.7);
  if (drift && Math.abs(e.glisse) > 0.2) e.v = Math.max(0, e.v - 2 * dt);
  // Le nez suit la pente.
  e.tangage = Math.atan2(e.vy, Math.max(4, v));
}

function voler(e, entrees, dt, pointe) {
  // En l'air : les côtés tournent à peine (pour viser la réception), le
  // boost pousse encore, ⤴ lance un salto.
  e.cap = angle(e.cap - e.volant * COURSE.lacetAir * dt);
  // Au-dessus du vide, volant lâché, le nez suit doucement la piste (pour
  // retomber dessus) ; en tournant, on peut quand même la manquer.
  if (Math.abs(e.volant) < 0.2 && !surPlateforme(e.s)) {
    const axe = versMonde(e.s).cap;
    const retour = angle(axe + e.lat * 0.012 - e.cap);
    e.cap = angle(e.cap + retour * Math.min(1, dt * 1.2));
  }
  e.dir = angle(e.dir + angle(e.cap - e.dir) * Math.min(1, dt * 0.8));
  if (e.booste && e.v < pointe) e.v = Math.min(pointe, e.v + COURSE.accel * dt);
  if (entrees.saut && !e.bond) e.saltoVise = Math.min(Math.ceil(e.salto - 1e-6) + 1, e.saltoVise + 1);
  if (e.salto < e.saltoVise) e.salto = Math.min(e.saltoVise, e.salto + dt / COURSE.dureeSalto);
  e.tangage += (Math.atan2(e.vy, Math.max(4, e.v)) * 0.6 - e.tangage) * Math.min(1, dt * 3);
}

// Un tremplin n'est jamais un trou : arrivé de travers ou trop lent, la
// lèvre renvoie dans l'axe de la piste, assez vite pour passer le vide (on
// garde un peu de l'angle, pour la conduite).
export const LANCER = { vitesseMin: 24, angleMax: 0.12 };
function lancer(e, g, evenements) {
  e.bond = false; // lancé par un tremplin : les saltos reviennent
  const axe = versMonde(g.a).cap;
  const ecart = Math.max(-LANCER.angleMax, Math.min(LANCER.angleMax, angle(e.dir - axe)));
  e.dir = axe + ecart;
  e.cap = e.dir;
  e.v = Math.max(Math.abs(e.v), LANCER.vitesseMin);
  if (g.mega) evenements.push({ type: "mega" });
  // Venu par le passage secret : plus haut, plus vite, droit dans l'axe.
  if (e.secret && g === SAUTS[SECRET.k]) {
    e.secret = false;
    e.dir = e.cap = axe;
    e.vy = Math.max(e.vy, SECRET.vy);
    e.v = Math.max(e.v, SECRET.vitesse);
    e.pad = Math.max(e.pad, SECRET.elan); // l'élan dure encore un peu, une fois posé
    evenements.push({ type: "secret" });
  }
}

function decoller(e, vy, evenements, quoi) {
  e.enLair = true;
  e.vy = vy;
  e.tAir = 0;
  e.salto = 0;
  e.saltoVise = 0;
  e.bond = quoi === "bond"; // un petit bond : pas de salto pendant
  if (quoi !== "bord") evenements.push({ type: "envol", quoi });
}

function atterrir(e, sol, evenements) {
  const tours = Math.round(e.salto);
  const reste = Math.abs(e.salto - tours);
  e.enLair = false;
  e.geyser = false;
  e.y = sol;
  e.vy = 0;
  const duree = Math.round(e.tAir * 10) / 10;
  if (reste > 0.2) {
    // Posé au milieu d'un salto : ça secoue, on perd de l'élan.
    e.v *= 0.55;
    evenements.push({ type: "rate", duree });
  } else {
    if (tours > 0) {
      e.saltos += tours;
      e.boost = Math.min(1, e.boost + COURSE.boost.salto * tours);
      e.pad = Math.max(e.pad, 0.5 * tours);
    }
    if (e.tAir > 0.6 && !e.bond) e.sauts += 1; // (un saut au bouton ne compte pas)
    evenements.push({ type: "atterrissage", duree, saltos: tours });
  }
  e.salto = 0;
  e.saltoVise = 0;
  e.tAir = 0;
  e.dir = e.dir + angle(e.cap - e.dir) * 0.5;
}

// Sur les rails d'un looping : on monte, on passe la tête en bas, on
// redescend décalé à droite. La gravité freine en montant, relance en
// descendant ; on ne tombe jamais.
function boucler(e, dt, evenements) {
  const b = BOUCLES[e.boucle.b];
  const L = { ...e.boucle };
  e.v = Math.max(14, e.v - G * 0.45 * Math.sin(L.th) * dt + (e.booste ? COURSE.accel * dt : 0));
  e.v = Math.min(e.v, COURSE.pointe + COURSE.bonusBoost);
  L.th += (e.v / b.R) * dt;
  const tour = 2 * Math.PI;
  const p = Math.min(1, L.th / tour);
  const pied = versMonde(b.s);
  if (L.th >= tour) {
    const q = versMonde(b.s + 0.5, L.l0 + b.decal);
    const r = surPiste(q.x, q.z, e.i);
    evenements.push({ type: "boucle-fin" });
    return { ...e, x: q.x, z: q.z, y: profil(b.s), i: r.i, s: r.s, lat: r.lat, cap: pied.cap, dir: pied.cap, vy: 0, boucle: null, tangage: 0 };
  }
  const devant = b.R * Math.sin(L.th);
  // On rejoint en douceur la voie des rails (le premier quart de tour).
  const lat = L.l0 + b.decal * p + (L.entree - L.l0) * Math.max(0, 1 - L.th * 2);
  const fx = Math.sin(pied.cap);
  const fz = Math.cos(pied.cap);
  e.x = pied.x + fx * devant - fz * lat;
  e.z = pied.z + fz * devant + fx * lat;
  e.y = profil(b.s) + b.R * (1 - Math.cos(L.th));
  e.vy = e.v * Math.sin(L.th);
  e.tangage = L.th; // le nez monte, passe à l'envers, revient
  e.boucle = L;
  e.lat = lat;
  e.s = b.s + devant;
  return e;
}

// Dans un tube : on avance le long de l'axe ; les côtés font tourner autour
// (tenu, on fait le tour complet), lâché, on redescend au fond. Sur la fin,
// le tube nous remet à l'endroit, et l'on ressort dans l'axe du saut. Chaque
// tour complet recharge le boost, comme un salto.
function tuber(e, dt, evenements) {
  const g = SAUTS[e.tube.k];
  const T2 = { ...e.tube };
  const { s0, s1, R } = g.tube;
  if (e.booste) e.v = Math.min(COURSE.pointe + COURSE.bonusBoost, e.v + COURSE.accel * dt);
  T2.u += e.v * dt;
  const q = (T2.u - s0) / (s1 - s0);
  const tour = 2 * Math.PI;
  if (q < TUBE.recentre) {
    T2.th += (TUBE.tour * e.volant - TUBE.rappel * Math.sin(T2.th)) * dt;
  } else {
    const vise = Math.round(T2.th / tour) * tour;
    T2.th += (vise - T2.th) * Math.min(1, dt * 9);
  }
  const u = Math.min(T2.u, s1);
  const w = Math.min(1, (u - s0) / TUBE.fondu);
  const p = pointTube(g, u, T2.th, R);
  const lat = T2.lat0 + (p.lat - T2.lat0) * w;
  const y = fondTube(g, u) + T2.dy0 + (p.y - fondTube(g, u) - T2.dy0) * w;
  const sMonde = u + (p.s - u) * w;
  const m = versMonde(sMonde, lat);
  const r = surPiste(m.x, m.z, e.i);
  const axe = versMonde(u).cap;
  const pente = penteTube(g, u);
  Object.assign(e, {
    x: m.x, z: m.z, y, i: r.i, s: sMonde, lat, cap: axe, dir: axe, vy: pente * e.v, enLair: true,
    tangage: Math.atan(pente), tAir: e.tAir + dt, roulis: T2.th * w,
  });
  if (T2.u < s1) {
    e.tube = T2;
    return e;
  }
  // La sortie : en l'air, dans l'axe, à l'endroit.
  const tours = Math.round(Math.abs(T2.th) / tour);
  e.tube = null;
  e.roulis = 0;
  if (tours > 0) {
    e.saltos += tours;
    e.boost = Math.min(1, e.boost + COURSE.boost.salto * tours);
    e.pad = Math.max(e.pad, 0.5 * tours);
  }
  evenements.push({ type: "tube-fin", tours });
  return e;
}

// Les chocs entre bolides : chacun se dégage et prend l'élan de l'autre
// (des boules de billard, un peu plus fortes). Chaque joueur ne règle que
// son propre bolide ; l'adversaire fait de même chez lui.
function cogner(e, autres, evenements) {
  const R = COURSE.rayonVoiture * 2;
  for (const o of autres) {
    if (o.boucle || o.tube || Math.abs((o.y ?? 0) - e.y) > 1.6) continue;
    const dx = e.x - o.x;
    const dz = e.z - o.z;
    const d = Math.hypot(dx, dz);
    if (d >= R || d < 1e-6) continue;
    const nx = dx / d;
    const nz = dz / d;
    e.x += nx * (R - d);
    e.z += nz * (R - d);
    let vx = Math.sin(e.dir) * e.v;
    let vz = Math.cos(e.dir) * e.v;
    const vn = (vx - (o.vx ?? 0)) * nx + (vz - (o.vz ?? 0)) * nz;
    if (vn < 0) {
      vx -= vn * nx * 1.15;
      vz -= vn * nz * 1.15;
      const v = Math.hypot(vx, vz);
      const dir = Math.atan2(vx, vz);
      // Poussé par l'arrière, on garde le nez ; de côté, la trajectoire dévie.
      if (Math.cos(angle(dir - e.cap)) < 0) {
        e.v = -Math.min(v, 6);
      } else {
        e.v = v;
        e.dir = dir;
      }
      evenements.push({ type: "choc", force: -vn });
    }
  }
}

// La vitesse en x, z (pour l'adversaire qui nous cogne).
export const vitesseSol = (e) => ({ vx: Math.sin(e.dir) * e.v, vz: Math.cos(e.dir) * e.v });

// L'avance dans la course : les arrivés d'abord (au temps), puis au mètre.
export function classement(joueurs) {
  return [...joueurs].sort((a, b) => {
    if (a.fini !== null && b.fini !== null) return a.fini - b.fini;
    if (a.fini !== null) return -1;
    if (b.fini !== null) return 1;
    return (b.s ?? 0) - (a.s ?? 0);
  });
}

// --------------------------------------------------------------- fantôme --
// Le meilleur temps en solo, rejoué en transparence : une pose tous les
// dixièmes de seconde.
export const PAS_FANTOME = 0.1;
export function nouveauFantome() {
  return { poses: [], prochain: 0 };
}
export function enregistrer(f, e) {
  if (e.temps + 1e-9 < f.prochain) return f;
  const r = (x) => Math.round(x * 100) / 100;
  f.poses.push([r(e.x), r(e.y), r(e.z), r(e.cap), r(e.tangage + e.salto * Math.PI * 2), r(e.roulis ?? 0)]);
  f.prochain += PAS_FANTOME;
  return f;
}
export function lireFantome(poses, t) {
  if (!poses?.length) return null;
  const f = Math.max(0, t / PAS_FANTOME);
  const i = Math.min(poses.length - 1, Math.floor(f));
  const j = Math.min(poses.length - 1, i + 1);
  const k = Math.min(1, f - i);
  const a = poses[i];
  const b = poses[j];
  return {
    x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, z: a[2] + (b[2] - a[2]) * k,
    cap: a[3] + angle(b[3] - a[3]) * k, tangage: a[4] + (b[4] - a[4]) * k, roulis: (a[5] ?? 0) + ((b[5] ?? 0) - (a[5] ?? 0)) * k,
    fini: i >= poses.length - 1,
  };
}
