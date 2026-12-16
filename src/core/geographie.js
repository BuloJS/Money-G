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
// À 50 m au nord-ouest. Herbe jusqu'à `rayon`, plage jusqu'à `plage`.
const DIAG = Math.SQRT1_2;
export const ILE_CIRCUIT = { x: -50 * DIAG, z: -50 * DIAG, rayon: 15.5, plage: 18 };

export function contourCircuit(angle) {
  return 1 + 0.05 * Math.sin(2 * angle + 0.7) + 0.035 * Math.cos(5 * angle);
}

// ----------------------------------------------------------------- pont --
// Un pont en arc, de l'herbe du village à l'herbe du circuit, assez haut au
// milieu pour qu'un jet ski passe dessous.
export const PONT = {
  x0: -15.2 * DIAG, z0: -15.2 * DIAG, // tête côté village
  x1: ILE_CIRCUIT.x + 14.5 * DIAG, z1: ILE_CIRCUIT.z + 14.5 * DIAG, // tête côté circuit
  largeur: 4.4,
  fleche: 2.6, // hauteur du tablier au milieu
  piles: [0.3, 0.7], // fractions de la longueur où le pont porte sur des piles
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
// Une boucle fermée autour du centre de l'île du circuit, échantillonnée en
// N points. L'indice 0 (ligne de départ) est du côté du pont.
export const PISTE = { largeur: 5.2, points: 120, portes: 4 };

export function tracePiste() {
  const n = PISTE.points;
  const vers = Math.atan2(PONT.z1 - ILE_CIRCUIT.z, PONT.x1 - ILE_CIRCUIT.x); // direction du pont vu du centre
  const pts = [];
  for (let i = 0; i < n; i++) {
    const th = (i / n) * Math.PI * 2;
    // Un haricot : une ellipse cabossée, deux lignes droites et des virages variés.
    const r = 1 + 0.14 * Math.sin(3 * th + 0.4);
    const lx = 10.2 * Math.cos(th) * r;
    const lz = 7.2 * Math.sin(th) * r + 1.6 * Math.sin(2 * th);
    // L'axe long en travers du pont : lz pointe vers le pont, lx le long de la
    // perpendiculaire ; la ligne droite du départ passe devant l'arrivée du pont.
    const ca = Math.cos(vers);
    const sa = Math.sin(vers);
    pts.push({ x: ILE_CIRCUIT.x - lx * sa + lz * ca, z: ILE_CIRCUIT.z + lx * ca + lz * sa });
  }
  // Ligne de départ : le point le plus proche du pont.
  let meilleur = 0;
  let dmin = Infinity;
  pts.forEach((p, i) => {
    const d = Math.hypot(p.x - PONT.x1, p.z - PONT.z1);
    if (d < dmin) {
      dmin = d;
      meilleur = i;
    }
  });
  return [...pts.slice(meilleur), ...pts.slice(0, meilleur)];
}

let PISTE_CACHE = null;
export const piste = () => (PISTE_CACHE ??= tracePiste());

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

// Accès : du bout du pont jusqu'à la piste, un peu avant la ligne de départ
// (pas dans les poteaux de l'arche) : on rejoint la piste, puis on passe la ligne.
export function routeAcces() {
  const pts = piste();
  const d = pts[pts.length - 12];
  return { x0: PONT.x1, z0: PONT.z1, x1: d.x, z1: d.z, largeur: 3.4 };
}

// ------------------------------------------------------------ surfaces --

export function routes() {
  return [...chemins(), ...ROUTE_PONT, routeAcces()];
}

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
  return r1 <= herbe1 ? 0 : -0.2 * Math.min(1, (r1 - herbe1) / 2);
}
