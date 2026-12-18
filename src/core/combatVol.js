// Les armes en vol libre, au-dessus des îles, après la course : chacun a un
// missile non guidé (un toutes les 5 s, le premier 2 s après la sortie du
// volcan) et des mitrailleuses qui tirent seules sur l'avion qu'on a dans
// le nez. Abattu (un missile, ou 0,7 s dans la ligne de tir), on s'éjecte :
// le parachute, puis on repart de la piste de décollage.
//
// Comme dans la course : chacun ne juge que les coups reçus par son propre
// avion. Les missiles partent sur le réseau ; les rafales, par le drapeau
// `tire` de la position. Règles pures, sans Three.js.

import { solSous } from "./parachute.js";

export const ARMES_VOL = {
  missile: { vitesse: 55, vie: 3, rayon: 4, recharge: 5, premier: 2 },
  canon: { portee: 90, cone: 0.14, rafale: 3, refroidit: 5, touche: 0.7, oubli: 0.5 },
};
// Le centre du fuselage, au-dessus du point de l'état (comme à l'écran).
const CENTRE = 1.05;

export function nouveauCombatVol() {
  return { proj: [], n: 0, recharge: ARMES_VOL.missile.premier, pret: false, canon: 1, surchauffe: false, tire: false, impacts: 0 };
}

export const enVolLibre = (a) => !!a && a.phase === "vol";
export const centreAvion = (a) => ({ x: a.x, y: a.y + CENTRE, z: a.z });
// Où pointe le nez (vecteur unitaire).
export function axeAvion(a) {
  const c = Math.cos(a.tangage ?? 0);
  return { x: Math.sin(a.cap) * c, y: Math.sin(a.tangage ?? 0), z: Math.cos(a.cap) * c };
}

// `cible` est-elle dans le nez de `tireur` (portée, cône étroit) ?
export function dansLeViseur(tireur, cible) {
  const C = ARMES_VOL.canon;
  const p = centreAvion(tireur);
  const q = centreAvion(cible);
  const f = axeAvion(tireur);
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const dz = q.z - p.z;
  const d = Math.hypot(dx, dy, dz);
  if (d < 3 || d > C.portee) return false;
  return (dx * f.x + dy * f.y + dz * f.z) / d > Math.cos(C.cone);
}

export function ajouterTirVol(c, tir) {
  if (c.proj.some((p) => p.pid === tir.pid)) return;
  c.proj.push({ ...tir, age: 0 });
}
export function retirerTirVol(c, pid) {
  c.proj = c.proj.filter((p) => p.pid !== pid);
}

// Un pas de nos armes. `moi` : notre avion (core/avion), `id` : le nôtre,
// `autres` : [{ id, x, y, z, cap, tangage, phase, tire }], `tirer` : un appui.
// Rend les événements (arme, tir, surchauffe, abattu) et le missile tiré
// (à envoyer aux autres).
export function armerVol(c, moi, id, autres, dt, tirer) {
  const ev = [];
  const M = ARMES_VOL.missile;
  const C = ARMES_VOL.canon;
  if (!enVolLibre(moi)) {
    c.tire = false;
    c.impacts = 0;
    return { ev, tir: null };
  }
  c.recharge = Math.max(0, c.recharge - dt);
  if (c.recharge === 0 && !c.pret) {
    c.pret = true;
    ev.push({ type: "arme", arme: "missile" });
  }
  let tir = null;
  if (tirer && c.pret) {
    c.pret = false;
    c.recharge = M.recharge;
    const p = centreAvion(moi);
    const f = axeAvion(moi);
    const v = Math.max(0, moi.v) + M.vitesse;
    tir = { pid: `${id}-${++c.n}`, auteur: id, x: p.x + f.x * 3, y: p.y + f.y * 3, z: p.z + f.z * 3, vx: f.x * v, vy: f.y * v, vz: f.z * v };
    ajouterTirVol(c, tir);
    ev.push({ type: "tir", arme: "missile" });
  }
  // Les mitrailleuses : seules, sur l'avion qu'on a dans le nez.
  const vise = autres.some((o) => enVolLibre(o) && dansLeViseur(moi, o));
  c.tire = vise && !c.surchauffe;
  if (c.tire) {
    c.canon = Math.max(0, c.canon - dt / C.rafale);
    if (c.canon === 0) {
      c.surchauffe = true;
      c.tire = false;
      ev.push({ type: "surchauffe" });
    }
  } else {
    c.canon = Math.min(1, c.canon + dt / C.refroidit);
    if (c.surchauffe && c.canon === 1) c.surchauffe = false;
  }
  // Les rafales des autres sur nous.
  const tireur = autres.find((o) => o.tire && enVolLibre(o) && dansLeViseur(o, moi));
  if (tireur) {
    c.impacts += dt;
    if (c.impacts >= C.touche) {
      c.impacts = 0;
      ev.push({ type: "abattu", par: tireur.id, arme: "canon" });
    }
  } else c.impacts = Math.max(0, c.impacts - dt * C.oubli);
  return { ev, tir };
}

// La distance de `q` au segment [a, b].
function auSegment(a, b, q) {
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const uz = b.z - a.z;
  const l2 = ux * ux + uy * uy + uz * uz || 1;
  const t = Math.max(0, Math.min(1, ((q.x - a.x) * ux + (q.y - a.y) * uy + (q.z - a.z) * uz) / l2));
  return Math.hypot(a.x + ux * t - q.x, a.y + uy * t - q.y, a.z + uz * t - q.z);
}

// Les missiles avancent (tous : les nôtres et ceux reçus) ; ils explosent au
// sol, dans l'eau ou au bout de 3 s ; un missile d'un autre qui passe près de
// notre avion l'abat.
export function pasTirsVol(c, moi, id, dt) {
  const ev = [];
  const M = ARMES_VOL.missile;
  const reste = [];
  for (const p of c.proj) {
    const a = { x: p.x, y: p.y, z: p.z };
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.age += dt;
    if (p.auteur !== id && enVolLibre(moi) && auSegment(a, p, centreAvion(moi)) < M.rayon) {
      ev.push({ type: "abattu", par: p.auteur, arme: "missile", pid: p.pid, x: p.x, y: p.y, z: p.z });
      continue;
    }
    if (p.y <= solSous(p.x, p.z) || p.age > M.vie) {
      ev.push({ type: "boum", pid: p.pid, x: p.x, y: Math.max(p.y, solSous(p.x, p.z)), z: p.z });
      continue;
    }
    reste.push(p);
  }
  c.proj = reste;
  return ev;
}
