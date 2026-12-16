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
  fleche: 3, // hauteur du tablier au milieu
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

export function hauteurPont(u) {
  return 0.05 + PONT.fleche * Math.sin(Math.PI * Math.min(1, Math.max(0, u)));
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
  const d = Math.min(
    distanceSegment(x, z, { x0: a.x, z0: a.z, x1: p.x, z1: p.z }),
    distanceSegment(x, z, { x0: p.x, z0: p.z, x1: b.x, z1: b.z }),
  );
  return { indice: i0, distance: d };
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
export const BERME = { debut: PISTE.largeur / 2 + 0.6, pente: 2.2, hauteur: 2, crete: 0.4, dos: 1.2 };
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
  return Math.max(0, Math.min(1, (distanceSegment(x, z, r) - (r.largeur / 2 + 0.4)) / 2.5));
}

export function hauteurBerme(x, z) {
  if (!surIleCircuit(x, z, -12)) return 0;
  const d = surLaPiste(x, z).distance;
  if (d <= BERME.debut || d >= BERME.fin) return 0;
  return profilBerme(d) * ouvertureBerme(x, z);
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
  if (!village && !circuit) return null;
  if (circuit && surLaPiste(x, z).distance <= PISTE.largeur / 2) return "piste";
  if (r0 <= PLACE.rayon || routes().some((s) => distanceSegment(x, z, s) <= s.largeur / 2)) return "route";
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
  return (r1 <= herbe1 ? 0 : -0.2 * Math.min(1, (r1 - herbe1) / 2)) + hauteurBerme(x, z);
}

// La pente du sol en (x, z) : le gradient de la hauteur (sans unité).
export function penteSol(x, z, h = 0.25) {
  return {
    gx: (hauteurSol(x + h, z) - hauteurSol(x - h, z)) / (2 * h),
    gz: (hauteurSol(x, z + h) - hauteurSol(x, z - h)) / (2 * h),
  };
}
