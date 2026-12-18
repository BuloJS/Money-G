// L'avion de l'aérodrome : un vol d'arcade, sans réglages. Règles pures,
// sans Three.js ; même repère que la voiture (cap : direction (sin, cos)).
//
// Au sol, il roule tout seul vers le décollage ; ⤴ tenu le lève dès qu'il va
// assez vite (sinon il se lève seul au bout de la piste). En l'air : un côté
// pour virer (il s'incline tout seul), ⤴ tenu pour monter, les deux côtés
// pour descendre ; lâché, il se remet à plat. On se pose sur la piste ou sur
// de l'herbe plate ; près de la piste et dans son axe, une aide le guide. Le
// relief, un bâtiment ou l'eau : crash, on s'éjecte en parachute, et le vol
// s'arrête là.

import {
  NIVEAU_MER, SECRET, departAvion, distanceTerre, hauteurSol, ileSecrete, penteSol, surface, versLaTerre, versPisteAvion,
} from "./geographie.js";
import { gererBoost } from "./figures.js";
import { dedansObstacle } from "./monture.js";
import { nouveauParachute, pasParachute } from "./parachute.js";

export const AVION = {
  croisiere: 22, // m/s (132 km/h)
  boost: 34,
  decollage: 15, // vitesse qui suffit pour se lever
  minimum: 14, // en l'air, il ne descend pas sous cette vitesse
  elan: 6, // m/s², l'accélération au sol
  freinSol: 7, // m/s², en freinant (les deux côtés)
  roulage: 4, // m/s², après l'atterrissage, il ralentit tout seul
  virageSol: 0.8, // rad/s
  inclinaison: 0.6, // rad, l'inclinaison maxi en virage
  virage: 1.6, // rad/s par radian d'inclinaison
  montee: 0.32, // rad, le nez levé (⤴)
  descente: -0.3, // rad, le nez baissé (les deux côtés)
  plafond: 60, // m
  horsZone: 60, // m au-delà des îles : demi-tour automatique
  envolMin: 1.5, // s de montée assurée après le décollage
  // Se poser : pas trop vite vers le bas, pas trop penché, sur du plat.
  toucher: { vy: -4.5, roulis: 0.4, pente: 0.15 },
  aide: { devant: 45, travers: 10, cap: 0.5, hauteur: 14 },
};
const RAYON = 1.6; // l'emprise de l'avion au sol (les ailes)
// En l'air, seuls les bâtiments arrêtent (les arbres, non) : les boîtes, et
// les ronds assez gros (phare, fontaine, kiosque). Hauteur inconnue : 8 m.
const HAUT_INCONNU = 8;

const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const solSous = (x, z) => (surface(x, z) === null ? NIVEAU_MER : hauteurSol(x, z));

// `depart.vol` : il part déjà en vol (sorti du cratère du volcan, au bout
// de la course souterraine), `haut` m au-dessus du sol, en pleine montée.
export function nouvelAvion(depart = departAvion()) {
  const vol = !!depart.vol;
  return {
    x: depart.x, z: depart.z, y: hauteurSol(depart.x, depart.z) + (vol ? depart.haut ?? 6 : 0), cap: depart.cap,
    v: vol ? AVION.croisiere : 0, vy: 0, roulis: 0, tangage: vol ? AVION.montee * 0.7 : 0,
    phase: vol ? "vol" : "sol", // "sol", "vol", "parachute" ou "fini"
    roule: !vol, // au sol : il roule vers le décollage (sinon il ralentit)
    tVol: 0, // la durée du vol en cours
    envol: vol ? depart.envol ?? 2.5 : 0, // secondes de montée assurée qui restent
    aide: false, // l'assistance d'atterrissage est en train de guider
    dehors: false, // trop loin des îles : il fait demi-tour
    poses: 0, // atterrissages réussis pendant cette sortie
    plusLong: 0, // le plus long vol posé (s)
    reserve: 1, booste: false,
    parachute: null,
    t: 0,
  };
}

// `entrees` : { gauche, droite, frein, monte, boost }. Renvoie le nouvel
// état et les événements (decollage, pose, crash, aide, limite, voile, fin…).
export function pasAvion(s, entrees, dt, obstacles = []) {
  const e = { ...s };
  const evenements = [];
  e.t += dt;
  if (e.phase === "fini") return { etat: e, evenements };
  // Le siège éjectable (🪂, ou E), en vol ; ou abattu en vol libre (un
  // missile, une rafale) : on s'éjecte aussi.
  if (e.phase === "vol" && (entrees.ejecter || entrees.abattu)) {
    crash(e, entrees.abattu ? "abattu" : "ejection", evenements);
    return { etat: e, evenements };
  }
  if (e.phase === "parachute") {
    const r = pasParachute(e.parachute, { gauche: entrees.gauche, droite: entrees.droite, frein: entrees.frein, saut: entrees.monte }, dt);
    e.parachute = r.etat;
    if (e.epave && !e.epave.pose) e.epave = chute(e.epave, dt);
    for (const ev of r.evenements) {
      evenements.push(ev);
      if (ev.type === "atterri") {
        e.phase = "fini";
        evenements.push({ type: "fin", ile: ev.ile });
      }
    }
    return { etat: e, evenements };
  }
  const deuxCotes = entrees.gauche && entrees.droite;
  const sens = deuxCotes ? 0 : (entrees.droite ? 1 : 0) - (entrees.gauche ? 1 : 0);
  const descend = entrees.frein || deuxCotes;
  gererBoost(e, entrees.boost && e.phase === "vol", dt, evenements);
  if (e.phase === "sol") rouler(e, sens, descend, entrees.monte, dt, obstacles, evenements);
  else voler(e, sens, descend, entrees.monte, dt, obstacles, evenements);
  return { etat: e, evenements };
}

function rouler(e, sens, freine, monte, dt, obstacles, evenements) {
  // Arrêté après un atterrissage : ⤴ relance la course au décollage.
  if (!e.roule && monte && e.v < 1) {
    e.roule = true;
    evenements.push({ type: "relance" });
  }
  if (freine) e.v = Math.max(0, e.v - AVION.freinSol * dt);
  else if (e.roule) e.v = Math.min(AVION.croisiere, e.v + AVION.elan * dt);
  else e.v = Math.max(0, e.v - AVION.roulage * dt);
  e.cap = angle(e.cap - sens * AVION.virageSol * Math.min(1, e.v / 5) * dt);
  e.roulis += (0 - e.roulis) * Math.min(1, dt * 6);
  e.tangage += (0 - e.tangage) * Math.min(1, dt * 6);
  const ax = e.x;
  const az = e.z;
  e.x += Math.sin(e.cap) * e.v * dt;
  e.z += Math.cos(e.cap) * e.v * dt;
  if (surface(e.x, e.z) === null) {
    // Au bord de l'eau, il s'arrête sur la plage, le nez tourné vers la
    // terre : ⤴ le relance le long du rivage (jamais bloqué face à la mer).
    e.x = ax;
    e.z = az;
    if (e.v > 4) evenements.push({ type: "choc" });
    e.v = 0;
    e.roule = false;
    const vers = versLaTerre(e.x, e.z, e.cap);
    if (vers !== null) e.cap = angle(e.cap + angle(vers - e.cap) * Math.min(1, 6 * dt));
  }
  for (const o of obstacles) {
    const touche = dedansObstacle(o, e.x, e.z, RAYON);
    if (!touche) continue;
    e.x += touche.nx * (touche.sortie + 0.001);
    e.z += touche.nz * (touche.sortie + 0.001);
    if (e.v > 4) evenements.push({ type: "choc" });
    e.v *= 0.3;
  }
  e.y = hauteurSol(e.x, e.z);
  if (e.v < 0.05 && Math.hypot(e.x - ax, e.z - az) < 1e-4) e.v = 0;

  // Décoller : ⤴ tenu et assez vite, ou tout seul au bout de la piste.
  const { u, w } = versPisteAvion(e.x, e.z);
  const finPiste = Math.abs(w) <= SECRET.aerodrome.largeur / 2 && u >= SECRET.aerodrome.u1 - 6;
  if (e.roule && e.v >= AVION.decollage && (monte || finPiste)) {
    e.phase = "vol";
    e.tVol = 0;
    e.envol = AVION.envolMin;
    e.tangage = 0.12;
    e.vy = 0;
    e.y += 0.05;
    evenements.push({ type: "decollage", auto: !monte });
  }
}

function voler(e, sens, descend, monte, dt, obstacles, evenements) {
  e.tVol += dt;
  e.envol = Math.max(0, e.envol - dt);
  const sol = solSous(e.x, e.z);
  const hauteur = e.y - sol;

  // Trop loin des îles : il vire tout seul vers elles.
  const loin = distanceTerre(e.x, e.z) > AVION.horsZone;
  if (loin && !e.dehors) evenements.push({ type: "limite" });
  if (!loin && distanceTerre(e.x, e.z) < AVION.horsZone - 15) e.dehors = false;
  if (loin) e.dehors = true;
  if (e.dehors) {
    const centre = ileSecrete().centre;
    const vise = Math.atan2(centre.x * 0.5 - e.x, centre.z * 0.5 - e.z);
    const ecart = angle(vise - e.cap);
    sens = Math.abs(ecart) < 0.1 ? 0 : -Math.sign(ecart);
  }

  // L'aide à l'atterrissage : assez bas, devant la piste et dans son axe,
  // sans tirer sur ⤴. Elle aligne, met à plat et arrondit la descente.
  const aide = aideAtterrissage(e, hauteur, monte);
  if (aide && !e.aide) evenements.push({ type: "aide" });
  e.aide = !!aide;

  let cibleTangage = monte ? AVION.montee : descend ? AVION.descente : 0;
  if (e.envol > 0) cibleTangage = Math.max(cibleTangage, AVION.montee * 0.7);
  if (e.y > AVION.plafond - 3 && cibleTangage > 0) cibleTangage = 0;
  if (e.y > AVION.plafond) cibleTangage = -0.1;
  let cibleRoulis = sens * AVION.inclinaison;
  if (aide) {
    // L'inclinaison fait virer : on penche du côté où il faut tourner.
    cibleRoulis = Math.max(-0.35, Math.min(0.35, -aide.correction * 1.5));
    // Une descente réglée pour toucher au premier tiers de la piste, qui
    // s'arrondit près du sol.
    const temps = Math.max(0.6, aide.distance / Math.max(e.v, 1));
    const voulu = hauteur < 2.5 ? -Math.max(0.8, hauteur * 0.5) : -Math.max(1.2, Math.min(5, hauteur / temps));
    cibleTangage = Math.asin(Math.max(-0.4, Math.min(0.2, voulu / Math.max(e.v, 1))));
  }
  e.roulis += (cibleRoulis - e.roulis) * Math.min(1, dt * 2.5);
  e.tangage += (cibleTangage - e.tangage) * Math.min(1, dt * 2);
  e.cap = angle(e.cap - e.roulis * AVION.virage * dt);

  // La vitesse : la croisière (ou le boost), un peu moins en montée.
  let cible = (e.booste ? AVION.boost : AVION.croisiere) - e.tangage * 12;
  if (aide) cible = Math.min(cible, AVION.decollage + 2);
  e.v += (cible - e.v) * Math.min(1, dt * 0.8);
  e.v = Math.max(AVION.minimum, e.v);
  e.vy = e.v * Math.sin(e.tangage);
  const horizontale = e.v * Math.cos(e.tangage);
  e.x += Math.sin(e.cap) * horizontale * dt;
  e.z += Math.cos(e.cap) * horizontale * dt;
  e.y += e.vy * dt;

  // Un bâtiment (pas les arbres) : crash.
  for (const o of obstacles) {
    if (o.r !== undefined && o.r < 1.2) continue;
    const haut = o.h !== undefined && o.h < 50 ? o.h : HAUT_INCONNU;
    if (e.y - hauteurSol(o.x, o.z) > haut) continue;
    if (dedansObstacle(o, e.x, e.z, 0.6)) return crash(e, "batiment", evenements);
  }

  // Toucher le sol : se poser, ou s'écraser.
  const ici = solSous(e.x, e.z);
  if (e.y > ici + 0.15) return;
  if (surface(e.x, e.z) === null) return crash(e, "eau", evenements);
  const p = penteSol(e.x, e.z, 0.8);
  const raide = Math.hypot(p.gx, p.gz) > AVION.toucher.pente;
  if (raide) return crash(e, "relief", evenements);
  // En montée (juste après le décollage), le sol plat ne fait que le porter.
  if (e.vy > 0) {
    e.y = Math.max(e.y, ici);
    return;
  }
  if (e.vy < AVION.toucher.vy || Math.abs(e.roulis) > AVION.toucher.roulis) return crash(e, "dur", evenements);
  // Posé !
  const duree = Math.round(e.tVol * 10) / 10;
  const record = duree > e.plusLong;
  e.poses += 1;
  e.plusLong = Math.max(e.plusLong, duree);
  Object.assign(e, { phase: "sol", roule: false, y: ici, vy: 0, roulis: 0, aide: false, envol: 0 });
  const { u, w } = versPisteAvion(e.x, e.z);
  const surPiste = Math.abs(w) <= SECRET.aerodrome.largeur / 2 && u >= SECRET.aerodrome.u0 && u <= SECRET.aerodrome.u1;
  evenements.push({ type: "pose", duree, record, surPiste, poses: e.poses });
}

// Devant la piste (d'un bout ou de l'autre), dans son axe et assez bas :
// renvoie l'écart à l'axe (pour s'y ramener), sinon null.
function aideAtterrissage(e, hauteur, monte) {
  const a = AVION.aide;
  if (monte || hauteur > a.hauteur || e.envol > 0) return null;
  const capPiste = ileSecrete().cap;
  const { u, w } = versPisteAvion(e.x, e.z);
  const A = SECRET.aerodrome;
  for (const sensPiste of [1, -1]) {
    const axe = sensPiste > 0 ? capPiste : capPiste + Math.PI;
    const ecartCap = angle(axe - e.cap);
    if (Math.abs(ecartCap) > a.cap) continue;
    // Le seuil d'arrivée et la distance qu'il reste jusqu'au bout de la piste.
    const avant = sensPiste > 0 ? A.u0 - u : u - A.u1;
    const reste = sensPiste > 0 ? A.u1 - u : u - A.u0;
    if (avant > a.devant || reste < 4 || Math.abs(w) > a.travers) continue;
    // Elle s'enclenche en arrivant avant le seuil (pas juste après un
    // décollage, dans l'axe), puis tient jusqu'au toucher.
    if (!e.aide && avant < -5) continue;
    // Ramener vers l'axe : viser un point de l'axe un peu devant.
    // À gauche de l'axe (+) ou à droite (−), vu de l'avion : on vise un
    // point de l'axe 12 m devant. `correction` > 0 : il faut tourner à gauche.
    const travers = w * sensPiste;
    // `distance` : jusqu'au point où l'on veut toucher (15 m après le seuil).
    return { correction: angle(ecartCap - Math.atan2(travers, 12)), distance: Math.max(0, avant + 15) };
  }
  return null;
}

function crash(e, raison, evenements) {
  e.phase = "parachute";
  e.parachute = nouveauParachute({ x: e.x, y: Math.max(e.y, solSous(e.x, e.z)), z: e.z, cap: e.cap, v: e.v });
  // L'avion vide : éjecté en vol, il plane en piquant jusqu'au sol (ou la mer).
  const sol = solSous(e.x, e.z);
  const enVol = raison === "ejection" || raison === "abattu";
  e.epave = { x: e.x, y: e.y, z: e.z, cap: e.cap, v: enVol ? e.v : 0, vy: 0, pose: !enVol || e.y <= sol + 0.1, eau: false };
  e.aide = false;
  evenements.push({ type: "crash", raison });
}

function chute(ep, dt) {
  const p = { ...ep };
  p.vy -= 9 * dt;
  p.v = Math.max(0, p.v - 2 * dt);
  p.x += Math.sin(p.cap) * p.v * dt;
  p.z += Math.cos(p.cap) * p.v * dt;
  p.y += p.vy * dt;
  const sol = solSous(p.x, p.z);
  if (p.y <= sol) Object.assign(p, { y: sol, pose: true, eau: surface(p.x, p.z) === null });
  return p;
}

// ------------------------------------------------------------- records --
// Gardés dans l'état du village (validés par validerJeux, dans jetski.js) :
// atterrissages réussis et plus long vol.

// Après un vol : renvoie le nouvel état, ou null si rien ne change.
export function noterVol(etat, { poses = 0, plusLong = 0 }, validerJeux) {
  const jeux = validerJeux(etat?.jeux);
  const avant = jeux.avion;
  const apres = { poses: avant.poses + Math.max(0, Math.floor(poses)), plusLong: Math.max(avant.plusLong, Math.round((plusLong || 0) * 10) / 10) };
  if (apres.poses === avant.poses && apres.plusLong === avant.plusLong) return null;
  return { ...etat, jeux: { ...jeux, avion: apres } };
}
