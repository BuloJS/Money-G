// La géographie de l'archipel, sans Three.js : l'île du village, l'île du
// circuit au nord-ouest, le pont qui les relie, les routes et la piste.
// Le rendu dessine d'après ces données ; les règles de conduite (voiture,
// jet ski, monture) s'en servent pour savoir où l'on peut aller.
//
// Repère : x vers l'est, z vers le sud, y vers le haut. Unité ≈ 1 m.

export const RAYON_ILE = 17;
export const NIVEAU_MER = -0.55;

// Emplacements fixes (x, z) et orientation de la façade (radians, 0 = vers +z,
// c'est-à-dire vers la plage sud).
export const EMPLACEMENTS = {
  mairie: { x: 0, z: -7.5, rot: 0 },
  maison: { x: -9, z: -1, rot: Math.PI / 2 },
  bourse: { x: 9, z: -1.5, rot: -0.35 },
  cinema: { x: -5.5, z: 7, rot: 0.35 },
  bar: { x: 6, z: 7, rot: -0.35 },
  cartes: { x: -12.8, z: 4, rot: Math.atan2(12.8, -4) }, // espace cartes, près de la Maison
  sci1: { x: 3.5, z: -13.8, rot: 0.35 },
  sci2: { x: 9.5, z: -10.5, rot: 0.2 },
  sci3: { x: 13, z: -5.5, rot: 0 },
};

// Le contour irrégulier de l'île du village.
export function contourIle(angle) {
  return 1 + 0.06 * Math.sin(3 * angle) + 0.04 * Math.sin(5 * angle + 1) + 0.03 * Math.cos(7 * angle);
}

// ------------------------------------------------------- île du circuit --
// Une très grande île ovale à 100 m au nord-ouest, deux fois plus longue (en
// travers du pont) que large. Herbe jusqu'à `rayon` × contour, plage jusqu'à
// `plage` × contour ; `rayon` est le demi-petit axe, vers le pont.
const DIAG = Math.SQRT1_2;
export const ILE_CIRCUIT = { x: -100 * DIAG, z: -100 * DIAG, rayon: 60, plage: 63, allonge: 2 };

// Le contour : l'ovale (rapport au demi-petit axe) un peu cabossé. `angle` est
// l'angle autour du centre, dans le repère du monde (atan2(dz, dx)).
export function contourCircuit(angle) {
  const psi = angle + Math.PI / 4; // depuis l'axe long (a) du repère local
  const ovale = 1 / Math.sqrt((Math.cos(psi) / ILE_CIRCUIT.allonge) ** 2 + Math.sin(psi) ** 2);
  return ovale * (1 + 0.03 * Math.sin(2 * angle + 0.7) + 0.02 * Math.cos(5 * angle));
}
// Le trou au milieu de l'île du circuit : un puits vers le circuit
// souterrain, entouré d'une clôture néon (on n'y entre que du ciel, en parachute).
export const TROU = { x: ILE_CIRCUIT.x, z: ILE_CIRCUIT.z, r: 4.5, cloture: 5.4, fond: -6 };
export const dansTrou = (x, z, marge = 0) => Math.hypot(x - TROU.x, z - TROU.z) < TROU.r + marge;

export function surIleCircuit(x, z, marge = 0, rayon = ILE_CIRCUIT.plage) {
  const dx = x - ILE_CIRCUIT.x;
  const dz = z - ILE_CIRCUIT.z;
  return Math.hypot(dx, dz) <= rayon * contourCircuit(Math.atan2(dz, dx)) - marge;
}

// Repère local de l'île du circuit : b vers le pont (vers le village), a en travers.
const AXE_A = { x: DIAG, z: -DIAG };
const AXE_B = { x: DIAG, z: DIAG };
export function depuisCircuit(a, b) {
  return { x: ILE_CIRCUIT.x + a * AXE_A.x + b * AXE_B.x, z: ILE_CIRCUIT.z + a * AXE_A.z + b * AXE_B.z };
}
export function versCircuit(x, z) {
  const dx = x - ILE_CIRCUIT.x;
  const dz = z - ILE_CIRCUIT.z;
  return { a: dx * AXE_A.x + dz * AXE_A.z, b: dx * AXE_B.x + dz * AXE_B.z };
}

// ----------------------------------------------------------------- pont --
// Un pont en arc, de l'herbe du village à l'herbe du circuit, assez haut au
// milieu pour qu'un jet ski passe dessous.
const BOUT_PONT = depuisCircuit(0, 58.5);
export const PONT = {
  x0: -15.2 * DIAG, z0: -15.2 * DIAG, // tête côté village
  x1: BOUT_PONT.x, z1: BOUT_PONT.z, // tête côté circuit
  largeur: 4.6,
  fleche: 2.1, // hauteur du tablier au milieu
  piles: [0.25, 0.5, 0.75], // fractions de la longueur où le pont porte sur des piles
};
PONT.longueur = Math.hypot(PONT.x1 - PONT.x0, PONT.z1 - PONT.z0);
PONT.cap = Math.atan2(PONT.x1 - PONT.x0, PONT.z1 - PONT.z0); // direction village → circuit

// Position le long du pont : u ∈ [0, 1] du village au circuit, w en travers.
export function surLePont(x, z) {
  const dx = (PONT.x1 - PONT.x0) / PONT.longueur;
  const dz = (PONT.z1 - PONT.z0) / PONT.longueur;
  const px = x - PONT.x0;
  const pz = z - PONT.z0;
  const u = (px * dx + pz * dz) / PONT.longueur;
  const w = px * dz - pz * dx;
  return { u, w, dedans: u >= 0 && u <= 1 && Math.abs(w) <= PONT.largeur / 2 };
}

// Un arc en cloche : pente et courbure partent de zéro à chaque bout (ni
// marche, ni cassure, ni à-coup en arrivant de la route), douces au sommet.
export function hauteurPont(u) {
  const k = Math.min(1, Math.max(0, u));
  const p = k * (1 - k);
  return PONT.fleche * 64 * p * p * p;
}

// Les piles, deux par appui, sous les bords du tablier (obstacles du jet ski).
export function pilesPont() {
  const dx = (PONT.x1 - PONT.x0) / PONT.longueur;
  const dz = (PONT.z1 - PONT.z0) / PONT.longueur;
  const liste = [];
  for (const f of PONT.piles) {
    for (const c of [-1, 1]) {
      liste.push({
        x: PONT.x0 + dx * f * PONT.longueur + dz * c * (PONT.largeur / 2 - 0.3),
        z: PONT.z0 + dz * f * PONT.longueur - dx * c * (PONT.largeur / 2 - 0.3),
        r: 0.45,
      });
    }
  }
  return liste;
}

// Là où le tablier est trop bas pour passer dessous en jet ski (près des
// bouts) : une rangée de ronds le long du pont, qui font mur.
export function basDuPont(hauteur = 1.5) {
  const dx = (PONT.x1 - PONT.x0) / PONT.longueur;
  const dz = (PONT.z1 - PONT.z0) / PONT.longueur;
  const liste = [];
  for (let d = 0; d <= PONT.longueur; d += 1.2) {
    if (hauteurPont(d / PONT.longueur) >= hauteur) continue;
    liste.push({ x: PONT.x0 + dx * d, z: PONT.z0 + dz * d, r: PONT.largeur / 2 });
  }
  return liste;
}

// --------------------------------------------------------------- routes --
// Segments { x0, z0, x1, z1, largeur }. Les chemins pavés du village (élargis
// pour la voiture), la route goudronnée du garage au pont, et l'accès du pont
// à la piste.
export const LARGEUR_CHEMIN = 2.2;
export const PLACE = { rayon: 3.2 };

export const ROUTE_PONT = [
  { x0: -5.4, z0: -4.6, x1: -5.4, z1: -8.6, largeur: 3 },
  { x0: -5.4, z0: -8.6, x1: PONT.x0, z1: PONT.z0, largeur: 3 },
];

export function chemins() {
  const liste = Object.values(EMPLACEMENTS).map((e) => ({ x0: 0, z0: 0, x1: e.x, z1: e.z, largeur: LARGEUR_CHEMIN }));
  liste.push({ x0: 0, z0: 2.5, x1: 0, z1: 17.5, largeur: LARGEUR_CHEMIN }); // vers le ponton
  return liste;
}

export function distanceSegment(x, z, s) {
  const vx = s.x1 - s.x0;
  const vz = s.z1 - s.z0;
  const l2 = vx * vx + vz * vz || 1;
  const t = Math.max(0, Math.min(1, ((x - s.x0) * vx + (z - s.z0) * vz) / l2));
  return Math.hypot(x - (s.x0 + vx * t), z - (s.z0 + vz * t));
}

// ---------------------------------------------------------------- piste --
// Un grand ovale d'environ 510 m, fait pour aller vite : la longue ligne droite
// du départ face au pont, un grand virage, le retour avec un S léger, et un
// autre grand virage ; aucun virage sous 19 m de rayon. Des
// points de passage (repère local a, b) lissés en courbe, puis rééchantillonnés
// tous les `pas` mètres. L'indice 0 est la ligne de départ ; les indices
// croissants vont dans le sens de la course.
export const PISTE = { largeur: 8, pas: 0.8, portes: 6 };
// Le tracé change parfois : le meilleur tour n'est gardé que pour ce tracé-ci.
export const VERSION_PISTE = 3;
export const TRACE = [
  [60, 42], [20, 43], [-20, 43], [-60, 42], [-82, 31], [-101, 14], [-104, -5], [-95, -25], [-75, -38],
  [-45, -45], [-15, -44], [10, -36], [35, -42], [65, -40], [88, -28], [103, -8], [104, 14], [90, 32], [75, 40],
];
const LIGNE = [-8, 43]; // la ligne de départ, sur la ligne droite face au pont

// Catmull-Rom centripète : passe par les points sans faire de boucles.
function catmullRom(p0, p1, p2, p3, t) {
  const d = (a, b) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1e-3;
  const t1 = d(p0, p1);
  const t2 = t1 + d(p1, p2);
  const t3 = t2 + d(p2, p3);
  const tt = t1 + (t2 - t1) * t;
  const mix = (a, b, ta, tb) => [0, 1].map((k) => ((tb - tt) * a[k] + (tt - ta) * b[k]) / (tb - ta));
  const a1 = mix(p0, p1, 0, t1);
  const a2 = mix(p1, p2, t1, t2);
  const a3 = mix(p2, p3, t2, t3);
  return mix(mix(a1, a2, 0, t2), mix(a2, a3, t1, t3), t1, t2);
}

export function tracePiste() {
  const n = TRACE.length;
  const dense = [];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 40; k++) dense.push(catmullRom(TRACE[(i + n - 1) % n], TRACE[i], TRACE[(i + 1) % n], TRACE[(i + 2) % n], k / 40));
  }
  const cumul = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cumul.push(cumul[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const longueur = cumul[dense.length];
  const total = Math.round(longueur / PISTE.pas);
  const local = [];
  let j = 0;
  for (let i = 0; i < total; i++) {
    const s = (i * longueur) / total;
    while (cumul[j + 1] < s) j++;
    const f = (s - cumul[j]) / (cumul[j + 1] - cumul[j]);
    const a = dense[j];
    const b = dense[(j + 1) % dense.length];
    local.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  // On commence à la ligne de départ.
  let depart = 0;
  local.forEach((p, i) => {
    if (Math.hypot(p[0] - LIGNE[0], p[1] - LIGNE[1]) < Math.hypot(local[depart][0] - LIGNE[0], local[depart][1] - LIGNE[1])) depart = i;
  });
  return [...local.slice(depart), ...local.slice(0, depart)].map(([a, b]) => depuisCircuit(a, b));
}

let PISTE_CACHE = null;
export const piste = () => (PISTE_CACHE ??= tracePiste());
export const longueurPiste = () => piste().length * PISTE.pas;

// La direction de la course au point i (cap, comme la voiture).
export function capPiste(i, pts = piste()) {
  const n = pts.length;
  const a = pts[(i + n - 1) % n];
  const b = pts[(i + 1) % n];
  return Math.atan2(b.x - a.x, b.z - a.z);
}

// Le point de la piste le plus proche : son indice et la distance à l'axe.
export function surLaPiste(x, z, pts = piste()) {
  let i0 = 0;
  let dmin = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < dmin) {
      dmin = d;
      i0 = i;
    }
  }
  // Distance au segment le plus proche (avant ou après ce point).
  const n = pts.length;
  const p = pts[i0];
  const a = pts[(i0 + n - 1) % n];
  const b = pts[(i0 + 1) % n];
  const da = distanceSegment(x, z, { x0: a.x, z0: a.z, x1: p.x, z1: p.z });
  const db = distanceSegment(x, z, { x0: p.x, z0: p.z, x1: b.x, z1: b.z });
  // L'abscisse continue (en indices) : pour un relief sans marches.
  const projete = (u, v) => {
    const vx = v.x - u.x;
    const vz = v.z - u.z;
    return Math.max(0, Math.min(1, ((x - u.x) * vx + (z - u.z) * vz) / (vx * vx + vz * vz || 1)));
  };
  const f = da < db ? i0 - 1 + projete(a, p) : i0 + projete(p, b);
  return { indice: i0, distance: Math.min(da, db), f: (f + n) % n };
}

// Accès : du bout du pont tout droit jusqu'à la ligne droite du départ.
export function jonction() {
  return surLaPiste(PONT.x1, PONT.z1).indice;
}
export function routeAcces() {
  const d = piste()[jonction()];
  return { x0: PONT.x1, z0: PONT.z1, x1: d.x, z1: d.z, largeur: 3.6 };
}

// Les talus de l'arène, des deux côtés de la piste, comme le bord d'une
// cuvette : juste derrière les vibreurs, une pente qui se redresse en montant
// (on y glisse, et lancé on décolle de la crête), une crête, puis un dos plus
// raide qui redescend. Ils s'effacent là où la route d'accès rejoint la piste.
// Distances au milieu de la piste, en mètres.
export const BERME = { debut: PISTE.largeur / 2 + 0.6, pente: 2.6, hauteur: 3.4, crete: 0.4, dos: 1.2 };
BERME.sommet = BERME.debut + BERME.pente + BERME.crete / 2; // le milieu de la crête
BERME.fin = BERME.debut + BERME.pente + BERME.crete + BERME.dos;

// La hauteur du talus à la distance d du milieu de la piste (sans l'ouverture).
export function profilBerme(d) {
  const { debut, pente, hauteur, crete, dos } = BERME;
  if (d <= debut || d >= BERME.fin) return 0;
  if (d < debut + pente) return hauteur * ((d - debut) / pente) ** 1.6;
  if (d <= debut + pente + crete) return hauteur;
  return hauteur * (1 - (d - debut - pente - crete) / dos);
}

// 1 loin de la route d'accès, 0 dessus : le talus s'y abaisse en douceur.
export function ouvertureBerme(x, z) {
  const r = routeAcces();
  const acces = (distanceSegment(x, z, r) - (r.largeur / 2 + 0.4)) / 2.5;
  // L'entonnoir secret, aux bords francs.
  const S = ileSecrete();
  let breche = 1;
  if (Math.hypot(x - S.breche.x0, z - S.breche.z0) < 32) {
    for (const v of S.voies) breche = Math.min(breche, (distanceSegment(x, z, v) - v.largeur / 2) / 0.8);
  }
  return Math.max(0, Math.min(1, acces, breche));
}

// ------------------------------------------------------------- relief --
// Le relief de la piste : deux grandes courbes relevées (l'extérieur monte,
// la pente aide à tenir le virage à fond) et une colline sur la ligne droite
// du fond, qui fait décoller un peu à fond. Tout passe par la hauteur du sol :
// la voiture la suit avec la même pesanteur que sur les talus.
// Virages : indices de la piste (début, fin) et hauteur du bord extérieur.
export const RELIEF = {
  virages: [{ de: 108, a: 204, hauteur: 1.7 }, { de: 438, a: 542, hauteur: 1.7 }],
  entree: 16, // indices pour passer du plat au relevé
  colline: { centre: 238, demi: 12, hauteur: 1.5 }, // demi-longueur en indices
  flanc: 6, // la colline s'efface sur 6 m au-delà des talus
};

let DEVERS = null;
// Pour chaque point : la hauteur du bord extérieur et la direction de l'extérieur.
function devers() {
  if (DEVERS) return DEVERS;
  const pts = piste();
  const n = pts.length;
  DEVERS = pts.map((b, i) => {
    let h = 0;
    for (const v of RELIEF.virages) {
      const k = Math.min(i - v.de, v.a - i) / RELIEF.entree;
      if (k > 0) h = Math.max(h, v.hauteur * lisse(Math.min(1, k)));
    }
    // L'extérieur : opposé au centre du cercle passant par i−6, i, i+6.
    const a = pts[(i + n - 6) % n];
    const c = pts[(i + 6) % n];
    const ex = 2 * b.x - a.x - c.x;
    const ez = 2 * b.z - a.z - c.z;
    const l = Math.hypot(ex, ez) || 1;
    return { h, ex: ex / l, ez: ez / l };
  });
  return DEVERS;
}
const lisse = (t) => t * t * (3 - 2 * t);

// La hauteur de la colline au point i de la piste.
export function colline(i) {
  const n = piste().length;
  const { centre, demi, hauteur } = RELIEF.colline;
  let k = Math.abs(i - centre) % n;
  k = Math.min(k, n - k);
  return k >= demi ? 0 : hauteur * 0.5 * (1 + Math.cos((Math.PI * k) / demi));
}

// La hauteur de la piste à l'abscisse f (en indices), à l'aplomb de (x, z) (au-delà du bord,
// celle du bord) : la colline, plus le dévers, qui monte vers l'extérieur.
export function hauteurPiste(f, x, z) {
  const n = piste().length;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const t0 = f - Math.floor(f);
  const d0 = devers()[i0];
  const d1 = devers()[i1];
  let h = colline(f);
  const dh = d0.h + (d1.h - d0.h) * t0;
  if (dh > 0) {
    const ex = d0.ex + (d1.ex - d0.ex) * t0;
    const ez = d0.ez + (d1.ez - d0.ez) * t0;
    const pts = piste();
    const cx = pts[i0].x + (pts[i1].x - pts[i0].x) * t0;
    const cz = pts[i0].z + (pts[i1].z - pts[i0].z) * t0;
    const l = Math.hypot(ex, ez) || 1;
    const u = ((x - cx) * ex + (z - cz) * ez) / l;
    const t = Math.max(0, (u + PISTE.largeur / 2) / PISTE.largeur);
    // Un peu en cuvette : plus raide en haut ; au-delà du bord extérieur, la
    // pente continue (le talus s'y pose sans cassure qui ferait décoller).
    h += t <= 1 ? dh * t * (0.4 + 0.6 * t) : dh * (1 + 1.6 * (t - 1));
  }
  return h;
}

// Le relief de l'île du circuit : la piste, ses talus posés sur le bord, et
// la colline qui s'efface dans l'herbe.
export function hauteurBerme(x, z) {
  if (!surIleCircuit(x, z, -12)) return 0;
  const { f, distance: d } = surLaPiste(x, z);
  const { debut, pente, crete, hauteur, dos } = BERME;
  const haut = colline(f);
  if (d >= BERME.fin) return haut > 0 ? haut * (1 - lisse(Math.min(1, (d - BERME.fin) / RELIEF.flanc))) : 0;
  const base = hauteurPiste(f, x, z);
  if (d <= debut) return base;
  const ouvert = ouvertureBerme(x, z);
  if (d <= debut + pente + crete) return base + profilBerme(d) * ouvert;
  // Le dos redescend de la crête jusqu'au pied (la colline, sans dévers).
  const k = (d - debut - pente - crete) / dos;
  return (base + hauteur * ouvert) * (1 - k) + haut * k;
}

// -------------------------------------------------------- île secrète --
// Une petite île derrière l'île du circuit, côté large, sans pont : on la voit,
// mais pour y aller il faut trouver la brèche dans le talus extérieur de la
// ligne droite du fond (cachée derrière des pneus), suivre le chemin de terre
// et prendre le tremplin secret à fond, boost compris. Dessus : un aérodrome
// et un volcan éteint dont la cascade cache un tunnel sous la mer, qui ressort
// par une porte dans la roche près de la brèche.
export const SECRET = {
  indice: 262, // point de la piste où s'ouvre la brèche (après la colline, avant le tremplin rouge)
  biais: Math.PI / 4, // le chemin part en biais, vers le large
  largeurBreche: 3.4,
  largeurChemin: 3.2,
  // L'entonnoir : le talus est ouvert le long de la piste depuis cet indice
  // (juste après la colline) jusqu'à la brèche ; on quitte la piste en douceur,
  // sans lâcher la vitesse, et tout converge vers le tremplin.
  ouverture: 248,
  largeurVoie: 4.5,
  saut: 29, // de la lèvre du tremplin à l'herbe de l'île (m)
  demiLong: 46, // l'île, ovale, allongée dans l'axe du saut
  demiLarge: 30,
  plage: 3,
  volcan: { u: 20, w: 9, rayon: 15, hauteur: 11, cratere: 3 },
  aerodrome: { u0: -38, u1: 28, w: -13, largeur: 8 },
  hangar: { u: 0, w: -24, long: 11, large: 8, haut: 5 },
  tour: { u: 17, w: -22 },
  manche: { u: -30, w: -22 },
};
// Large et haut : on y monte à fond, et l'on décolle de la lèvre, à 3,6 m.
export const TREMPLIN_SECRET = { longueur: 6, largeur: 6, hauteur: 3.6 };

let SECRETE = null;
// Tout ce qui se calcule d'après la piste : la brèche, le chemin, le
// tremplin, l'île et son repère (u dans l'axe du saut, w en travers).
export function ileSecrete() {
  if (SECRETE) return SECRETE;
  const pts = piste();
  const i = SECRET.indice;
  const p = pts[i];
  const c = capPiste(i, pts);
  const T = { x: Math.sin(c), z: Math.cos(c) };
  let N = { x: Math.cos(c), z: -Math.sin(c) };
  if (versCircuit(p.x + N.x, p.z + N.z).b > versCircuit(p.x, p.z).b) N = { x: -N.x, z: -N.z }; // vers le large
  const H = { x: T.x * Math.cos(SECRET.biais) + N.x * Math.sin(SECRET.biais), z: T.z * Math.cos(SECRET.biais) + N.z * Math.sin(SECRET.biais) };
  const cap = Math.atan2(H.x, H.z);
  const bord = PISTE.largeur / 2 - 0.4;
  const A0 = { x: p.x + N.x * bord, z: p.z + N.z * bord };
  const le = (t) => ({ x: A0.x + H.x * t, z: A0.z + H.z * t });
  let t = 0;
  while (surIleCircuit(le(t).x, le(t).z, 0, ILE_CIRCUIT.rayon)) t += 0.25;
  const L = TREMPLIN_SECRET.longueur;
  const levre = le(t - 0.3);
  const tremplin = { ...le(t - 0.3 - L / 2), rot: cap, secret: true, ...TREMPLIN_SECRET };
  const breche = { x0: A0.x, z0: A0.z, ...(() => { const b = le(12); return { x1: b.x, z1: b.z }; })(), largeur: SECRET.largeurBreche };
  const debutRampe = le(t - 0.3 - L);
  const chemin = { x0: A0.x, z0: A0.z, x1: debutRampe.x, z1: debutRampe.z, largeur: SECRET.largeurChemin };
  // L'entonnoir : du bord de la piste (de l'indice `ouverture` à un peu après
  // la brèche) jusqu'au pied du tremplin, et le tremplin lui-même.
  const bordPiste = (k) => {
    const ck = capPiste(k, pts);
    let n = { x: Math.cos(ck), z: -Math.sin(ck) };
    if (n.x * N.x + n.z * N.z < 0) n = { x: -n.x, z: -n.z };
    return { x: pts[k].x + n.x * bord, z: pts[k].z + n.z * bord };
  };
  const voies = [];
  for (let k = SECRET.ouverture; k <= i + 2; k += 2) {
    const e = bordPiste(k);
    voies.push({ x0: e.x, z0: e.z, x1: debutRampe.x, z1: debutRampe.z, largeur: SECRET.largeurVoie });
  }
  voies.push({ x0: debutRampe.x, z0: debutRampe.z, x1: levre.x, z1: levre.z, largeur: TREMPLIN_SECRET.largeur });
  const debutOuverture = bordPiste(SECRET.ouverture - 3);
  const centre = { x: levre.x + H.x * (SECRET.saut + SECRET.demiLong), z: levre.z + H.z * (SECRET.saut + SECRET.demiLong) };
  const depuis = (u, w) => ({ x: centre.x + H.x * u + H.z * w, z: centre.z + H.z * u - H.x * w });
  // La porte est à côté de l'entonnoir, côté aval (l'amont est ouvert) ;
  // elle regarde l'entonnoir, et l'on en sort vers lui.
  let P = { x: H.z, z: -H.x };
  if (P.x * T.x + P.z * T.z < 0) P = { x: -P.x, z: -P.z };
  const porte = { x: A0.x + H.x * 14 + P.x * 6, z: A0.z + H.z * 14 + P.z * 6 };
  const capPorte = Math.atan2(-P.x, -P.z);
  const v = SECRET.volcan;
  const bouche = depuis(v.u - v.rayon + 0.5, v.w);
  const sortieIle = depuis(v.u - v.rayon - 3.5, v.w);
  SECRETE = {
    centre, cap, H, depuis, tremplin, levre, breche, chemin, voies,
    // La pile de pneus rouges marque le début de l'ouverture.
    pneus: { x: debutOuverture.x + N.x * 1.4, z: debutOuverture.z + N.z * 1.4 },
    // Sorti du tunnel, on est dans l'entonnoir, tourné vers la piste.
    // (un peu écarté du tremplin, qu'on longe en revenant vers la piste)
    porte: { ...porte, cap: capPorte, sortie: { x: porte.x - P.x * 2.4, z: porte.z - P.z * 2.4, cap: Math.atan2(-H.x + 0.2 * P.x, -H.z + 0.2 * P.z) } },
    bouche: { ...bouche, sortie: { ...sortieIle, cap: cap + Math.PI } },
  };
  return SECRETE;
}

// Dans l'entonnoir de terre qui mène au tremplin secret (hors de la piste).
export function dansEntonnoir(x, z) {
  const S = ileSecrete();
  if (Math.hypot(x - S.breche.x0, z - S.breche.z0) > 32) return false;
  return S.voies.some((v) => distanceSegment(x, z, v) <= v.largeur / 2);
}

export function versIleSecrete(x, z) {
  const { centre, H } = ileSecrete();
  const dx = x - centre.x;
  const dz = z - centre.z;
  return { u: dx * H.x + dz * H.z, w: dx * H.z - dz * H.x };
}

// Rapport au bord de l'herbe (1 = le bord) : un ovale un peu cabossé.
function rapportSecret(x, z) {
  const { u, w } = versIleSecrete(x, z);
  const a = Math.atan2(w / SECRET.demiLarge, u / SECRET.demiLong);
  const k = Math.hypot(u / SECRET.demiLong, w / SECRET.demiLarge);
  return k / (1 + 0.04 * Math.sin(3 * a + 0.5) + 0.03 * Math.cos(5 * a));
}
export function surIleSecrete(x, z, avecPlage = false) {
  return rapportSecret(x, z) <= 1 + (avecPlage ? SECRET.plage / SECRET.demiLarge : 0);
}

// Le hangar de l'aérodrome : trois murs (le fond et les côtés), grand ouvert
// vers la piste ; `dedans` dit si l'on est entré.
export function hangarSecret() {
  const S = ileSecrete();
  const h = SECRET.hangar;
  const murs = [
    { ...S.depuis(h.u, h.w - h.large / 2), rot: S.cap, hx: 0.25, hz: h.long / 2, h: h.haut },
    ...[-1, 1].map((s) => ({ ...S.depuis(h.u + (s * h.long) / 2, h.w), rot: S.cap, hx: h.large / 2, hz: 0.25, h: h.haut })),
  ];
  const dedans = (x, z) => {
    const { u, w } = versIleSecrete(x, z);
    return Math.abs(u - h.u) < h.long / 2 - 0.6 && w - h.w > -h.large / 2 + 0.6 && w - h.w < h.large / 2 - 0.4;
  };
  return { ...S.depuis(h.u, h.w), cap: S.cap, murs, dedans };
}

// L'avion part du seuil de la piste, nez vers l'autre bout (+u).
export function departAvion() {
  const S = ileSecrete();
  const a = SECRET.aerodrome;
  return { ...S.depuis(a.u0 + 4, a.w), cap: S.cap };
}

// La piste de l'aérodrome dans son repère : u le long, w en travers (0 = l'axe).
export function versPisteAvion(x, z) {
  const { u, w } = versIleSecrete(x, z);
  return { u, w: w - SECRET.aerodrome.w };
}

// À quelle distance (m, à peu près) de la terre la plus proche : le village,
// l'île du circuit ou l'île secrète. Négatif au-dessus d'une île.
export function distanceTerre(x, z) {
  const d0 = Math.hypot(x, z) - (RAYON_ILE + 2) * contourIle(Math.atan2(z, x));
  const dx = x - ILE_CIRCUIT.x;
  const dz = z - ILE_CIRCUIT.z;
  const d1 = Math.hypot(dx, dz) - ILE_CIRCUIT.plage * contourCircuit(Math.atan2(dz, dx));
  const { u, w } = versIleSecrete(x, z);
  const d2 = (Math.hypot(u / SECRET.demiLong, w / SECRET.demiLarge) - 1) * SECRET.demiLarge;
  return Math.min(d0, d1, d2);
}

// La hauteur sur l'île secrète : l'herbe, la plage qui descend, le volcan.
function hauteurSecrete(x, z) {
  const k = rapportSecret(x, z);
  if (k > 1) return -0.2 * Math.min(1, ((k - 1) * SECRET.demiLarge) / 2);
  const { u, w } = versIleSecrete(x, z);
  const v = SECRET.volcan;
  const r = Math.hypot(u - v.u, w - v.w);
  if (r >= v.rayon) return 0;
  if (r <= v.cratere) return v.hauteur - 2 * (1 - r / v.cratere); // le cratère
  return v.hauteur * (1 - (r - v.cratere) / (v.rayon - v.cratere)) ** 1.3;
}

// ------------------------------------------------------------ surfaces --

let ROUTES = null;
export const routes = () => (ROUTES ??= [...chemins(), ...ROUTE_PONT, routeAcces()]);

// Sur quoi roule-t-on en (x, z) : "piste", "route", "herbe", "sable", ou
// null (dans l'eau).
export function surface(x, z) {
  if (surLePont(x, z).dedans) return "route";
  const r0 = Math.hypot(x, z);
  const a0 = Math.atan2(z, x);
  const village = r0 <= (RAYON_ILE + 1.4) * contourIle(a0);
  const dx = x - ILE_CIRCUIT.x;
  const dz = z - ILE_CIRCUIT.z;
  const c = contourCircuit(Math.atan2(dz, dx));
  const r1 = Math.hypot(dx, dz);
  const circuit = r1 <= (ILE_CIRCUIT.plage - 0.6) * c;
  if (!village && !circuit) {
    if (!surIleSecrete(x, z, true)) return null;
    const a = SECRET.aerodrome;
    const { u, w } = versIleSecrete(x, z);
    if (u >= a.u0 && u <= a.u1 && Math.abs(w - a.w) <= a.largeur / 2) return "route";
    return surIleSecrete(x, z) ? "herbe" : "sable";
  }
  if (circuit && surLaPiste(x, z).distance <= PISTE.largeur / 2) return "piste";
  if (r0 <= PLACE.rayon || routes().some((s) => distanceSegment(x, z, s) <= s.largeur / 2)) return "route";
  if (circuit && dansEntonnoir(x, z)) return "terre";
  if (village) return r0 <= RAYON_ILE * contourIle(a0) ? "herbe" : "sable";
  return r1 <= ILE_CIRCUIT.rayon * c ? "herbe" : "sable";
}

// Hauteur du sol (le tablier sur le pont, la plage qui descend).
export function hauteurSol(x, z) {
  const p = surLePont(x, z);
  if (p.dedans) return hauteurPont(p.u);
  const r0 = Math.hypot(x, z);
  const herbe0 = RAYON_ILE * contourIle(Math.atan2(z, x));
  if (r0 <= herbe0 + 3) return r0 <= herbe0 ? 0 : -0.2 * Math.min(1, (r0 - herbe0) / 2);
  const dx = x - ILE_CIRCUIT.x;
  const dz = z - ILE_CIRCUIT.z;
  const herbe1 = ILE_CIRCUIT.rayon * contourCircuit(Math.atan2(dz, dx));
  const r1 = Math.hypot(dx, dz);
  if (r1 > ILE_CIRCUIT.plage * contourCircuit(Math.atan2(dz, dx)) + 4 && surIleSecrete(x, z, true)) return hauteurSecrete(x, z);
  return (r1 <= herbe1 ? 0 : -0.2 * Math.min(1, (r1 - herbe1) / 2)) + hauteurBerme(x, z);
}

// La pente du sol en (x, z) : le gradient de la hauteur (sans unité).
export function penteSol(x, z, h = 0.25) {
  return {
    gx: (hauteurSol(x + h, z) - hauteurSol(x - h, z)) / (2 * h),
    gz: (hauteurSol(x, z + h) - hauteurSol(x, z - h)) / (2 * h),
  };
}

// Le cap vers la terre le plus proche de `cap` (un point à 2 m), ou null :
// pour longer le rivage au lieu de rester bloqué face à l'eau.
export function versLaTerre(x, z, cap) {
  for (let k = 1; k <= 9; k++) {
    for (const sens of [1, -1]) {
      const a = cap + sens * k * (Math.PI / 9);
      if (surface(x + Math.sin(a) * 2, z + Math.cos(a) * 2) !== null) return a;
    }
  }
  return null;
}
