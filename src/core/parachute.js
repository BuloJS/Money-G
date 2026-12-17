// Le parachute : éjecté de la voiture par-dessus un mur de l'arène, on monte
// haut (on voit les deux îles), la voile s'ouvre et l'on descend en la
// dirigeant. Règles pures, sans Three.js ; même repère que la voiture.

import { NIVEAU_MER, TROU, dansTrou, hauteurSol, surIleCircuit, surIleSecrete, surface } from "./geographie.js";

export const PARACHUTE = {
  ejection: 30, // m/s vers le haut : environ 45 m au sommet (avec le saut)
  gravite: 14,
  chute: 2.8, // m/s, voile ouverte
  chuteFrein: 1.4, // en freinant : on plane
  pique: 7, // voile repliée (⤴)
  dureePique: 1.5, // s
  avance: 7, // m/s, voile ouverte
  avanceFrein: 3.5,
  virage: 0.9, // rad/s
};

const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// `depuis` : la voiture au moment de l'éjection (x, y, z, cap, v).
export function nouveauParachute({ x, y, z, cap, v }) {
  return { x, y: y + 1, z, cap, v: Math.max(0, v) * 0.5, vy: PARACHUTE.ejection, t: 0, ouvert: false, ouverture: 0, pique: 0 };
}

// Où l'on se pose : "circuit", "village" ou null (dans l'eau).
export function ileSous(x, z) {
  if (dansTrou(x, z)) return "trou";
  if (surface(x, z) === null) return null;
  if (surIleSecrete(x, z, true)) return "secrete";
  return surIleCircuit(x, z) ? "circuit" : "village";
}

// Le sol sous le parachutiste : la terre, ou la mer.
// Dans le trou du circuit, on descend dans le puits.
export const solSous = (x, z) => (dansTrou(x, z) ? TROU.fond : surface(x, z) === null ? NIVEAU_MER : hauteurSol(x, z));

// `entrees` : { gauche, droite, frein, saut } ; ⤴ replie la voile un moment
// pour piquer. Renvoie le nouvel état et les événements (voile, atterri).
export function pasParachute(p, entrees, dt) {
  const e = { ...p };
  const evenements = [];
  const deuxCotes = entrees.gauche && entrees.droite;
  const sens = deuxCotes ? 0 : (entrees.droite ? 1 : 0) - (entrees.gauche ? 1 : 0);
  const freine = entrees.frein || deuxCotes;
  e.t += dt;

  if (!e.ouvert) {
    // La montée : on file en l'air, puis la voile s'ouvre au sommet.
    e.vy -= PARACHUTE.gravite * dt;
    e.v += (PARACHUTE.avance - e.v) * Math.min(1, dt * 0.8);
    if (e.vy <= 0) {
      e.ouvert = true;
      evenements.push({ type: "voile" });
    }
  } else {
    e.ouverture = Math.min(1, e.ouverture + dt * 2.5);
    if (entrees.saut) e.pique = PARACHUTE.dureePique;
    e.pique = Math.max(0, e.pique - dt);
    e.cap = angle(e.cap - sens * PARACHUTE.virage * dt);
    const chute = e.pique > 0 ? PARACHUTE.pique : freine ? PARACHUTE.chuteFrein : PARACHUTE.chute;
    const avance = e.pique > 0 ? PARACHUTE.avance * 1.3 : freine ? PARACHUTE.avanceFrein : PARACHUTE.avance;
    // La voile freine la chute (un peu de retard à l'ouverture).
    e.vy += (-chute - e.vy) * Math.min(1, dt * (1 + 2 * e.ouverture));
    e.v += (avance - e.v) * Math.min(1, dt * 1.5);
  }

  e.x += Math.sin(e.cap) * e.v * dt;
  e.z += Math.cos(e.cap) * e.v * dt;
  e.y += e.vy * dt;
  // Près du trou (moins de 15 m, sous 30 m) : le puits aspire la voile vers
  // son centre, elle cesse d'avancer, et l'on y descend plus vite.
  if (e.ouvert && e.y < 30 && dansTrou(e.x, e.z, 10)) {
    const dx = TROU.x - e.x;
    const dz = TROU.z - e.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.2) {
      e.x += (dx / d) * Math.min(d, 6 * dt);
      e.z += (dz / d) * Math.min(d, 6 * dt);
    }
    e.v *= Math.max(0, 1 - dt * 2);
    if (dansTrou(e.x, e.z)) e.vy = Math.min(e.vy, -5);
  }
  const sol = solSous(e.x, e.z);
  if (e.y <= sol && e.vy < 0) {
    e.y = sol;
    evenements.push({ type: "atterri", ile: ileSous(e.x, e.z), duree: Math.round(e.t * 10) / 10 });
  }
  return { etat: e, evenements };
}
