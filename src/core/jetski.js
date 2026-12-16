// Jet ski en balade libre autour de l'île : règles pures, sans Three.js.
// Le monde 3D appelle `pas` à chaque image et affiche ce qu'il renvoie.
//
// Repère : x vers l'est, z vers le sud (vers le ponton), y vers le haut.
// Le cap est l'angle de la direction (sin cap, cos cap) dans le plan (x, z).

export const RAYON_ILE = 17;
export const NIVEAU_MER = -0.55;
export const LIMITE = 46; // au-delà, on revient vers l'île
export const VITESSE_MAX = 13;
export const VITESSE_FREIN = 3.5;
export const GRAVITE = 14;
export const SAUT = 4.6; // petit saut au bouton
const VIRAGE = 1.9; // rad/s à pleine vitesse
const TOURS_PAR_SECONDE = 1.7; // vitesse d'une vrille

// Le contour irrégulier de l'île (le même que celui du rendu).
export function contourIle(angle) {
  return 1 + 0.06 * Math.sin(3 * angle) + 0.04 * Math.sin(5 * angle + 1) + 0.03 * Math.cos(7 * angle);
}

// Distance au centre en dessous de laquelle on touche la plage.
export function rivage(angle) {
  return (RAYON_ILE + 2.6) * contourIle(angle);
}

// La houle : la même formule que les sommets de la mer.
export function vague(x, z, t) {
  return 0.12 * Math.sin(x * 0.35 + t * 1.1) + 0.1 * Math.cos(z * 0.3 + t * 0.8);
}
export const hauteurMer = (x, z, t) => NIVEAU_MER + vague(x, z, t);

// Départ et retour : au bout du ponton, cap vers le large (sud).
export const DEPART = { x: 0, z: 25.6, cap: 0 };

// Bosses flottantes : deux pentes dos à dos, on décolle en arrivant par
// l'une ou l'autre. `rot` donne l'axe de la bosse.
export const BOSSE = { longueur: 3.2, largeur: 2.2, hauteur: 0.8 };
export const BOSSES = [
  { x: 0, z: 33, rot: 0 }, // droit devant le ponton : le premier saut vient vite
  ...[0, 60, 120, 180, 240, 300].map((deg) => bosse(27, deg)),
  ...[30, 150, 270].map((deg) => bosse(36, deg)),
];
function bosse(rayon, deg) {
  const a = (deg * Math.PI) / 180;
  // Axe tangent au cercle : on les enchaîne en faisant le tour.
  return { x: Math.cos(a) * rayon, z: Math.sin(a) * rayon, rot: Math.atan2(-Math.sin(a), Math.cos(a)) };
}

// Îlots au loin, au-delà de la limite : du décor pour l'horizon.
export const ILOTS = [
  { x: 52, z: 30, r: 3.2 }, { x: -48, z: 38, r: 2.4 }, { x: -58, z: -20, r: 3.6 },
  { x: 18, z: -58, r: 2.8 }, { x: 60, z: -24, r: 2.2 },
];

// Ce qui flotte près du ponton et qu'on ne traverse pas.
export const OBSTACLES = {
  boites: [{ x0: -1.3, x1: 1.3, z0: 17, z1: 24.5 }], // le ponton
  ronds: [
    { x: 2.3, z: 22, r: 1.2 }, // la barque
    { x: -3.1, z: 21.3, r: 1.3 }, // le voilier (s'il est acheté)
  ],
};

export function nouveauJetski(t = 0) {
  return {
    x: DEPART.x, z: DEPART.z, cap: DEPART.cap,
    y: hauteurMer(DEPART.x, DEPART.z, t), vy: 0, v: 0,
    enLair: false, tAir: 0, vrille: null, // null, ou la fraction de tour faite
    sauts: 0, record: 0,
  };
}

// Avance d'un pas de temps. `entrees` : { gauche, droite, frein, saut } ;
// `saut` est un appui (vrai une seule image). Renvoie le nouvel état et ce
// qui s'est passé (pour les éclaboussures, les sons et les messages).
export function pas(s, entrees, dt, t) {
  const e = { ...s };
  const evenements = [];
  const sens = (entrees.droite ? 1 : 0) - (entrees.gauche ? 1 : 0);

  // Moteur : il accélère tout seul ; freiner ralentit. En l'air, rien ne change.
  if (!e.enLair) {
    const but = entrees.frein ? VITESSE_FREIN : VITESSE_MAX;
    const rythme = but > e.v ? 0.9 : 2.5;
    e.v += (but - e.v) * Math.min(1, dt * rythme);
  }
  // Tourner à droite fait baisser le cap (voir l'en-tête).
  const prise = e.enLair ? 0.35 : 0.35 + 0.65 * Math.min(1, e.v / 6);
  e.cap -= sens * VIRAGE * prise * dt;

  e.x += Math.sin(e.cap) * e.v * dt;
  e.z += Math.cos(e.cap) * e.v * dt;

  collisions(e, evenements);
  if (!e.enLair) bosses(e, evenements);

  // Petit saut au bouton ; en l'air, le bouton lance une vrille.
  if (entrees.saut) {
    if (!e.enLair) {
      decoller(e, SAUT, evenements, "saut");
    } else if (e.vrille === null) {
      e.vrille = 0;
      evenements.push({ type: "vrille" });
    }
  }

  const mer = hauteurMer(e.x, e.z, t);
  if (e.enLair) {
    e.tAir += dt;
    e.vy -= GRAVITE * dt;
    e.y += e.vy * dt;
    if (e.vrille !== null && e.vrille < 1) e.vrille = Math.min(1, e.vrille + TOURS_PAR_SECONDE * dt);
    if (e.y <= mer && e.vy < 0) atterrir(e, evenements);
  } else {
    e.y = mer;
  }
  return { etat: e, evenements };
}

function decoller(e, vy, evenements, type) {
  e.enLair = true;
  e.vy = vy;
  e.tAir = 0;
  e.vrille = null;
  evenements.push({ type, vy });
}

function atterrir(e, evenements) {
  const duree = Math.round(e.tAir * 10) / 10;
  const vrilleRatee = e.vrille !== null && e.vrille < 1;
  const vrille = e.vrille === 1;
  e.enLair = false;
  e.vy = 0;
  e.y = Math.max(e.y, NIVEAU_MER - 0.3);
  e.vrille = null;
  if (vrilleRatee) {
    // Retombé de travers : plouf, on repart doucement.
    e.v *= 0.25;
    evenements.push({ type: "plouf", duree });
    return;
  }
  e.v *= 0.85;
  e.sauts += 1;
  const record = duree > e.record;
  if (record) e.record = duree;
  evenements.push({ type: "atterrissage", duree, vrille, record });
}

// Bosses : arriver par une pente (assez dans l'axe) fait décoller d'autant
// plus haut qu'on va vite ; par le côté, c'est un obstacle.
function bosses(e, evenements) {
  for (const b of BOSSES) {
    const dx = e.x - b.x;
    const dz = e.z - b.z;
    const ax = Math.sin(b.rot);
    const az = Math.cos(b.rot);
    const u = dx * ax + dz * az; // le long de l'axe
    const w = dx * az - dz * ax; // en travers
    if (Math.abs(u) > BOSSE.longueur / 2 || Math.abs(w) > BOSSE.largeur / 2) continue;
    const dansLAxe = Math.abs(Math.sin(e.cap) * ax + Math.cos(e.cap) * az);
    if (dansLAxe > 0.35 && e.v > 2) {
      decoller(e, 3 + e.v * 0.45, evenements, "bosse");
      return;
    }
    // Repoussé sur le côté le plus proche.
    const sortie = Math.sign(w || 1) * (BOSSE.largeur / 2 + 0.05);
    e.x = b.x + u * ax + sortie * az;
    e.z = b.z + u * az - sortie * ax;
    glisser(e, Math.sign(w || 1) * az, -Math.sign(w || 1) * ax, evenements);
  }
}

function collisions(e, evenements) {
  // La plage : on glisse le long du rivage.
  const r = Math.hypot(e.x, e.z);
  const angle = Math.atan2(e.z, e.x);
  const min = rivage(angle);
  if (r < min) {
    const nx = e.x / (r || 1);
    const nz = e.z / (r || 1);
    e.x = nx * min;
    e.z = nz * min;
    if (!e.enLair) glisser(e, nx, nz, evenements);
  }
  // Le large : un mur invisible ramène vers l'île.
  if (r > LIMITE) {
    const nx = -e.x / r;
    const nz = -e.z / r;
    e.x = -nx * LIMITE;
    e.z = -nz * LIMITE;
    glisser(e, nx, nz, evenements);
  }
  if (e.enLair && e.y > NIVEAU_MER + 1.2) return; // assez haut : on survole
  for (const b of OBSTACLES.boites) {
    if (e.x < b.x0 || e.x > b.x1 || e.z < b.z0 || e.z > b.z1) continue;
    const sorties = [
      [e.x - b.x0, -1, 0], [b.x1 - e.x, 1, 0], [e.z - b.z0, 0, -1], [b.z1 - e.z, 0, 1],
    ].sort((p, q) => p[0] - q[0]);
    const [d, nx, nz] = sorties[0];
    e.x += nx * (d + 0.01);
    e.z += nz * (d + 0.01);
    glisser(e, nx, nz, evenements);
  }
  for (const o of OBSTACLES.ronds) {
    const dx = e.x - o.x;
    const dz = e.z - o.z;
    const d = Math.hypot(dx, dz);
    if (d >= o.r) continue;
    const nx = dx / (d || 1);
    const nz = dz / (d || 1);
    e.x = o.x + nx * o.r;
    e.z = o.z + nz * o.r;
    glisser(e, nx, nz, evenements);
  }
}

// Contre un bord de normale (nx, nz) : on garde la part du mouvement qui longe
// le bord, et on perd de la vitesse d'autant plus qu'on arrive de face.
export function glisser(e, nx, nz, evenements) {
  const fx = Math.sin(e.cap);
  const fz = Math.cos(e.cap);
  const contre = fx * nx + fz * nz;
  if (contre >= 0) return;
  const gx = fx - nx * contre;
  const gz = fz - nz * contre;
  if (Math.hypot(gx, gz) > 1e-3) e.cap = Math.atan2(gx, gz);
  else e.cap += Math.PI / 2;
  const avant = e.v;
  e.v *= 1 + contre * 0.7;
  if (avant > 4 && -contre > 0.5) evenements.push({ type: "choc" });
}

// --------------------------------------------------------- records --
// Gardés dans l'état du village : le plus long saut et le nombre de sauts.

export function validerJeux(brut) {
  const j = brut?.jetski;
  const record = Number.isFinite(j?.record) && j.record > 0 ? Math.min(30, j.record) : 0;
  const sauts = Number.isFinite(j?.sauts) && j.sauts > 0 ? Math.floor(j.sauts) : 0;
  return { jetski: { record, sauts } };
}

// Après une balade : renvoie le nouvel état, ou null si rien ne change.
export function noterBalade(etat, { record, sauts }) {
  const avant = validerJeux(etat?.jeux).jetski;
  const apres = { record: Math.max(avant.record, record || 0), sauts: avant.sauts + Math.max(0, Math.floor(sauts || 0)) };
  if (apres.record === avant.record && apres.sauts === avant.sauts) return null;
  return { ...etat, jeux: { ...validerJeux(etat?.jeux), jetski: apres } };
}

// Les mots de la balade (affichés quelques secondes à l'écran).
export function messageSaut(ev) {
  const s = `${String(ev.duree).replace(".", ",")} s`;
  if (ev.type === "plouf") return "💦 Plouf ! Vrille pas finie";
  if (ev.vrille) return ev.record ? `🌀 Vrille ! Record : ${s}` : `🌀 Vrille ! ${s}`;
  if (ev.record && ev.duree >= 0.8) return `🏆 Record : ${s} en l'air`;
  if (ev.duree >= 1.2) return `🤩 Beau saut ! ${s}`;
  return null;
}
