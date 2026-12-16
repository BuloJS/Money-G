// Jet ski en balade libre autour de l'île : règles pures, sans Three.js.
// Le monde 3D appelle `pas` à chaque image et affiche ce qu'il renvoie.
//
// Repère : x vers l'est, z vers le sud (vers le ponton), y vers le haut.
// Le cap est l'angle de la direction (sin cap, cos cap) dans le plan (x, z).

import { ILE_CIRCUIT, NIVEAU_MER, RAYON_ILE, VERSION_PISTE, contourCircuit, contourIle, pilesPont } from "./geographie.js";

export { NIVEAU_MER, RAYON_ILE, contourIle };
export const LIMITE = 52; // au-delà, on revient vers l'île
export const VITESSE_MAX = 13;
export const VITESSE_FREIN = 3.5;
export const GRAVITE = 14;
export const SAUT = 4.6; // petit saut au bouton
const VIRAGE = 1.9; // rad/s à pleine vitesse
// Le guidon suit le doigt en douceur (pas de coups de guidon).
const GUIDON = { tourner: 5, redresser: 8 };
// Aimant à tremplin : guidon lâché, si un tremplin est droit devant, dans son
// axe, on se cale doucement sur son milieu.
const AIMANT = { portee: 18, force: 1.6 };
const TOURS_PAR_SECONDE = 1.7; // vitesse d'une vrille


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
// l'une ou l'autre. `rot` donne l'axe de la bosse. Les méga-tremplins sont
// bien plus grands et envoient assez haut pour enchaîner des figures.
export const BOSSE = { longueur: 3.6, largeur: 3.2, hauteur: 0.85 };
export const MEGA = { longueur: 8, largeur: 5, hauteur: 2.4 };
export const BOSSES = [
  { x: 0, z: 33, rot: 0 }, // droit devant le ponton : le premier saut vient vite
  ...[0, 60, 120, 180, 240, 300].map((deg) => bosse(27, deg)),
  ...[30, 150, 270].map((deg) => ({ ...bosse(37, deg), mega: true })),
];
function bosse(rayon, deg) {
  const a = (deg * Math.PI) / 180;
  // Axe tangent au cercle : on les enchaîne en faisant le tour.
  return { x: Math.cos(a) * rayon, z: Math.sin(a) * rayon, rot: Math.atan2(-Math.sin(a), Math.cos(a)) };
}
export const tailleBosse = (b) => (b.mega ? MEGA : BOSSE);

// Îlots au loin, au-delà de la limite : du décor pour l'horizon.
export const ILOTS = [
  { x: 52, z: 30, r: 3.2 }, { x: -48, z: 38, r: 2.4 }, { x: -70, z: -2, r: 3.6 },
  { x: 18, z: -58, r: 2.8 }, { x: 60, z: -24, r: 2.2 },
];

// Ce qui flotte près du ponton et qu'on ne traverse pas, plus les piles du pont.
export const OBSTACLES = {
  boites: [{ x0: -1.3, x1: 1.3, z0: 17, z1: 24.5 }], // le ponton
  ronds: [
    { x: 2.3, z: 22, r: 1.2 }, // la barque
    { x: -3.1, z: 21.3, r: 1.3 }, // le voilier (s'il est acheté)
    ...pilesPont(),
  ],
};

// La plage de l'île du circuit, vue du jet ski.
export function rivageCircuit(angle) {
  return (ILE_CIRCUIT.plage + 0.6) * contourCircuit(angle);
}

// Figures en l'air, en tours : la vrille (bouton ⤴, autour de la verticale),
// le tonneau (tenir à gauche ou à droite, autour de l'axe de l'engin) et le
// salto (tenir les deux côtés, ou ↓ : la tête en bas). Une figure lancée va
// jusqu'au bout de son tour ; retomber au milieu d'un tour, c'est plouf.
export const FIGURES = {
  vrille: { nom: "Vrille", icone: "🌀", vitesse: 1.7 },
  tonneau: { nom: "Tonneau", icone: "🔄", vitesse: 1.4 },
  salto: { nom: "Salto", icone: "🤸", vitesse: 1.15 },
};
const TOLERANCE = 0.22; // fraction de tour pardonnée à l'arrivée
const sansFigure = () => ({ vrille: 0, tonneau: 0, salto: 0, cibleVrille: 0, sensTonneau: 1 });

export function nouveauJetski(t = 0) {
  return {
    x: DEPART.x, z: DEPART.z, cap: DEPART.cap,
    y: hauteurMer(DEPART.x, DEPART.z, t), vy: 0, v: 0, guidon: 0,
    enLair: false, tAir: 0, figures: sansFigure(),
    sauts: 0, record: 0, recordFigures: 0,
  };
}

// Avance d'un pas de temps. `entrees` : { gauche, droite, frein, saut } ;
// `saut` est un appui (vrai une seule image). Renvoie le nouvel état et ce
// qui s'est passé (pour les éclaboussures, les sons et les messages).
export function pas(s, entrees, dt, t) {
  const e = { ...s, figures: { ...s.figures }, guidon: s.guidon ?? 0 };
  const evenements = [];
  const sens = (entrees.droite ? 1 : 0) - (entrees.gauche ? 1 : 0);
  const vitesseGuidon = sens === 0 || Math.sign(sens) !== Math.sign(e.guidon) ? GUIDON.redresser : GUIDON.tourner;
  e.guidon += Math.max(-vitesseGuidon * dt, Math.min(vitesseGuidon * dt, (e.enLair ? 0 : sens) - e.guidon));

  // Moteur : il accélère tout seul ; freiner ralentit. En l'air, rien ne change.
  if (!e.enLair) {
    const but = entrees.frein ? VITESSE_FREIN : VITESSE_MAX;
    const rythme = but > e.v ? 0.9 : 2.5;
    e.v += (but - e.v) * Math.min(1, dt * rythme);
    // Tourner à droite fait baisser le cap (voir l'en-tête). En l'air, les
    // côtés servent aux figures.
    const prise = 0.35 + 0.65 * Math.min(1, e.v / 6);
    e.cap -= e.guidon * VIRAGE * prise * dt;
    if (sens === 0 && !entrees.frein && e.v > 4) aimanter(e, dt);
  }

  e.x += Math.sin(e.cap) * e.v * dt;
  e.z += Math.cos(e.cap) * e.v * dt;

  collisions(e, evenements);
  if (!e.enLair) bosses(e, evenements);

  // Petit saut au bouton ; en l'air, le bouton lance une vrille (une de plus
  // à chaque appui).
  if (entrees.saut) {
    if (!e.enLair) {
      decoller(e, SAUT, evenements, "saut");
    } else {
      e.figures.cibleVrille += 1;
      evenements.push({ type: "figure", figure: "vrille" });
    }
  }

  const mer = hauteurMer(e.x, e.z, t);
  if (e.enLair) {
    e.tAir += dt;
    e.vy -= GRAVITE * dt;
    e.y += e.vy * dt;
    tournerFigures(e.figures, entrees, sens, dt);
    if (e.y <= mer && e.vy < 0) atterrir(e, evenements);
  } else {
    e.y = mer;
  }
  return { etat: e, evenements };
}

function tournerFigures(f, entrees, sens, dt) {
  const { vrille, tonneau, salto } = FIGURES;
  if (f.vrille < f.cibleVrille) f.vrille = Math.min(f.cibleVrille, f.vrille + vrille.vitesse * dt);
  // Tenir fait tourner ; lâché, on finit le tour commencé.
  const tenir = (cle, tient, vitesse) => {
    const fin = Math.ceil(f[cle] - 1e-6);
    if (tient) f[cle] += vitesse * dt;
    else if (f[cle] < fin) f[cle] = Math.min(fin, f[cle] + vitesse * dt);
  };
  const salto0 = entrees.frein || (entrees.gauche && entrees.droite);
  if (sens !== 0 && !salto0 && f.tonneau === Math.floor(f.tonneau)) f.sensTonneau = sens;
  tenir("tonneau", sens !== 0 && !salto0, tonneau.vitesse);
  tenir("salto", salto0, salto.vitesse);
}

function decoller(e, vy, evenements, type) {
  e.enLair = true;
  e.vy = vy;
  e.tAir = 0;
  e.figures = sansFigure();
  evenements.push({ type, vy });
}

// Tours entiers réussis d'une figure, ou null si l'on retombe au milieu d'un tour.
function toursReussis(valeur) {
  const reste = valeur - Math.floor(valeur);
  if (reste > TOLERANCE && reste < 1 - TOLERANCE) return null;
  return Math.round(valeur);
}

function atterrir(e, evenements) {
  const duree = Math.round(e.tAir * 10) / 10;
  const tours = Object.fromEntries(Object.keys(FIGURES).map((k) => [k, toursReussis(e.figures[k])]));
  const rate = Object.values(tours).some((n) => n === null);
  e.enLair = false;
  e.vy = 0;
  e.y = Math.max(e.y, NIVEAU_MER - 0.3);
  e.figures = sansFigure();
  if (rate) {
    // Retombé de travers : plouf, on repart doucement.
    e.v *= 0.25;
    evenements.push({ type: "plouf", duree });
    return;
  }
  e.v *= 0.85;
  e.sauts += 1;
  const total = tours.vrille + tours.tonneau + tours.salto;
  const record = duree > e.record;
  if (record) e.record = duree;
  const recordFigures = total > 0 && total > e.recordFigures;
  if (recordFigures) e.recordFigures = total;
  evenements.push({ type: "atterrissage", duree, tours, total, vrille: tours.vrille > 0, record, recordFigures });
}

// Le tremplin droit devant (dans son axe, à portée), s'il y en a un : on
// tourne doucement vers son milieu.
function aimanter(e, dt) {
  const fx = Math.sin(e.cap);
  const fz = Math.cos(e.cap);
  for (const b of BOSSES) {
    const dx = b.x - e.x;
    const dz = b.z - e.z;
    const devant = dx * fx + dz * fz;
    if (devant < tailleBosse(b).longueur / 2 + 1 || devant > AIMANT.portee) continue;
    const travers = dx * fz - dz * fx;
    const dansLAxe = Math.abs(Math.sin(b.rot) * fx + Math.cos(b.rot) * fz);
    if (dansLAxe < 0.85 || Math.abs(travers) > tailleBosse(b).largeur * 1.5) continue;
    const ecart = Math.atan2(Math.sin(Math.atan2(dx, dz) - e.cap), Math.cos(Math.atan2(dx, dz) - e.cap));
    e.cap += ecart * Math.min(1, AIMANT.force * dt);
    return;
  }
}

// Bosses : arriver par une pente (assez dans l'axe) fait décoller d'autant
// plus haut qu'on va vite ; par le côté, c'est un obstacle.
function bosses(e, evenements) {
  for (const b of BOSSES) {
    const taille = tailleBosse(b);
    const dx = e.x - b.x;
    const dz = e.z - b.z;
    const ax = Math.sin(b.rot);
    const az = Math.cos(b.rot);
    const u = dx * ax + dz * az; // le long de l'axe
    const w = dx * az - dz * ax; // en travers
    if (Math.abs(u) > taille.longueur / 2 || Math.abs(w) > taille.largeur / 2) continue;
    const dansLAxe = Math.abs(Math.sin(e.cap) * ax + Math.cos(e.cap) * az);
    if (dansLAxe > 0.35 && e.v > 2) {
      decoller(e, b.mega ? 5 + e.v * 0.6 : 3 + e.v * 0.45, evenements, b.mega ? "mega" : "bosse");
      return;
    }
    // Repoussé sur le côté le plus proche.
    const sortie = Math.sign(w || 1) * (taille.largeur / 2 + 0.05);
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
  // L'île du circuit.
  const cx = e.x - ILE_CIRCUIT.x;
  const cz = e.z - ILE_CIRCUIT.z;
  const rc = Math.hypot(cx, cz);
  const minc = rivageCircuit(Math.atan2(cz, cx));
  if (rc < minc) {
    const nx = cx / (rc || 1);
    const nz = cz / (rc || 1);
    e.x = ILE_CIRCUIT.x + nx * minc;
    e.z = ILE_CIRCUIT.z + nz * minc;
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

const positif = (v, max) => (Number.isFinite(v) && v > 0 ? Math.min(max, v) : 0);

export function validerJeux(brut) {
  const j = brut?.jetski;
  const c = brut?.circuit;
  return {
    jetski: { record: positif(j?.record, 30), sauts: Math.floor(positif(j?.sauts, 1e9)), figures: Math.floor(positif(j?.figures, 99)) },
    // Le meilleur tour du circuit (secondes, 0 = aucun) et le nombre de tours
    // bouclés. Un meilleur tour fait sur un ancien tracé ne compte plus.
    circuit: {
      tour: c?.piste === VERSION_PISTE ? positif(c?.tour, 3600) : 0,
      tours: Math.floor(positif(c?.tours, 1e9)),
      piste: VERSION_PISTE,
    },
  };
}

// Après une balade : renvoie le nouvel état, ou null si rien ne change.
export function noterBalade(etat, { record, sauts, figures = 0 }) {
  const jeux = validerJeux(etat?.jeux);
  const avant = jeux.jetski;
  const apres = {
    record: Math.max(avant.record, record || 0),
    sauts: avant.sauts + Math.max(0, Math.floor(sauts || 0)),
    figures: Math.max(avant.figures, Math.floor(figures || 0)),
  };
  if (apres.record === avant.record && apres.sauts === avant.sauts && apres.figures === avant.figures) return null;
  return { ...etat, jeux: { ...jeux, jetski: apres } };
}

// Les mots de la balade (affichés quelques secondes à l'écran).
export function messageSaut(ev) {
  const s = `${String(ev.duree).replace(".", ",")} s`;
  if (ev.type === "plouf") return "💦 Plouf ! Figure pas finie";
  const faites = Object.entries(FIGURES)
    .filter(([k]) => ev.tours?.[k] > 0)
    .map(([k, f]) => `${f.icone} ${f.nom}${ev.tours[k] > 1 ? ` ×${ev.tours[k]}` : ""}`);
  if (faites.length) {
    const fin = ev.recordFigures ? " · 🏆 record" : ev.record ? ` · 🏆 ${s}` : ` · ${s}`;
    return `${faites.join(" + ")}${fin}`;
  }
  if (ev.record && ev.duree >= 0.8) return `🏆 Record : ${s} en l'air`;
  if (ev.duree >= 1.2) return `🤩 Beau saut ! ${s}`;
  return null;
}
