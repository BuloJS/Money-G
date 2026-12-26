// L'arène du volcan : une cuvette de combat dans le cratère, sur trois
// niveaux (l'entonnoir du tourbillon, l'anneau des grilles, la piste du bord),
// quatre ponts en croix qui mènent à des tunnels (on ressort par celui d'en
// face), des grilles qui jaillissent (les bumpers), des toupies d'acier qui
// chassent les voitures. Chacun a ses points de vie ; on se tamponne ; le
// dernier en vie gagne. Jamais de 🪙 ni de 🎟️.
// Règles pures, sans Three.js. La conduite est celle du mode libre (volant
// doux, glisse, boost à jauge, mêmes engins) ; s'y ajoutent les chocs, le
// saut et l'esquive en tonneau.

import { BONUS_BOOST, BOOST_VOITURE, ENGINS, VITESSES } from "./voiture.js";
import { gererBoost, suivreDoigt } from "./figures.js";

// ------------------------------------------------------------- le terrain --
// Toute l'arène (sol, ponts, tunnels, gradins) est à l'échelle ECHELLE : les
// cotes ci-dessous sont celles de la maquette, multipliées ; les voitures,
// leurs sauts et leurs vitesses, eux, ne changent pas.
export const ECHELLE = 3;
const E = ECHELLE;
export const A = { rayon: 34 * E, fond: 9 * E, vortex: 3.4 * E }; // fond = hauteur du centre
export const NIV = { r1: 17 * E, r2: 24 * E, r3: 28 * E, banc: 31 * E, h1: 4.2 * E, h2: 3 * E, bosse: 3 * E };
export const LIMITE = A.rayon - 0.4; // le centre d'une voiture ne va pas plus loin
export const PONT = { demi: 3.4 * E, largeur: 7.4 * E }; // le couloir roulable des ponts
export const T = { r0: A.rayon + 0.7 * E, r1: A.rayon + 8 * E, marches: 7 }; // les tribunes
export const LAVE = { r0: T.r1, r1: T.r1 + 20 * E, y: A.fond + 3 * E }; // la douve (large : de longs ponts)
export const V = { bord: LAVE.r1 + 6 * E, haut: A.fond + 16 * E, pied: LAVE.r1 + 44 * E }; // le cratère
export const PORTES = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]; // les quatre ponts
// Le tunnel : un tube de roche fermé sur le bout du pont, jusqu'au pied de la
// paroi. Au fond, le portail : au-delà de TUNNEL, on ressort dans le tunnel
// d'en face (à SORTIE), tourné vers l'arène, avec son élan (en vol, en vol).
export const TUNNEL = LAVE.r1 - 0.3 * E;
export const TUBE = { debut: TUNNEL - 13 * E, demi: 4.1 * E, mur: 2.5 * E };
export const SORTIE = TUNNEL - 7 * E;
// Les tremplins des ponts : un vers le tunnel, un vers l'arène (en sortant).
// `along` : l'avancée sur le pont ; `sens` +1 : vers l'extérieur.
export const PADS = [{ along: A.rayon + 5 * E, sens: 1 }, { along: TUBE.debut - 1.2 * E, sens: -1 }];
const DEMI_PAD = 2 * E; // la demi-longueur d'un tremplin
export const TREMPLIN = { vitesse: 24, vy: 9.5 };

const lisse = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Le profil des niveaux à r du centre (sans le virage relevé du bord) :
// l'entonnoir (plat au fond, 22° au plus raide, 17° à la lèvre), l'anneau
// des grilles, puis la pente vers la piste du bord.
export function profil(r) {
  const k = Math.min(r, A.rayon);
  const t = Math.min(1, Math.max(0, (k - A.vortex) / (NIV.r1 - A.vortex)));
  let y = A.fond + NIV.h1 * t * t * (2 - t);
  if (k < A.vortex) y -= 0.35 * E * (1 - k / A.vortex) ** 2;
  return y + NIV.h2 * lisse((k - NIV.r2) / (NIV.r3 - NIV.r2));
}
export const HAUT_PISTE = profil(A.rayon); // la piste du bord = le niveau des ponts
export const HAUT_BORD = HAUT_PISTE + NIV.bosse; // le haut du virage relevé

// La porte la plus proche : distance au travers de son axe, avancée, angle.
export function porteProche(x, z) {
  let d = 1e9, along = 0, a = 0;
  for (const p of PORTES) {
    const al = x * Math.cos(p) + z * Math.sin(p);
    if (al <= 0) continue;
    const tr = Math.abs(-x * Math.sin(p) + z * Math.cos(p));
    if (tr < d) {
      d = tr;
      along = al;
      a = p;
    }
  }
  return { d, along, a };
}

// La hauteur du sol (sans les bumpers) : les niveaux, le virage relevé du
// bord (qui s'efface devant les portes), les ponts.
export function solArene(x, z) {
  const r = Math.hypot(x, z);
  const p = porteProche(x, z);
  if (r > A.rayon - 0.6 * E && p.d < PONT.largeur / 2 + 0.3 * E) return HAUT_PISTE;
  let y = profil(r);
  if (r > NIV.banc) y += NIV.bosse * ((Math.min(r, A.rayon) - NIV.banc) / (A.rayon - NIV.banc)) ** 2 * (1 - lisse((PONT.largeur / 2 + 1.3 * E - p.d) / (1.6 * E)));
  return y;
}
export function penteArene(x, z) {
  const e = 0.15;
  return { gx: (solArene(x + e, z) - solArene(x - e, z)) / (2 * e), gz: (solArene(x, z + e) - solArene(x, z - e)) / (2 * e) };
}

// ------------------------------------------------------------- les bumpers --
// Les 16 grilles orange de l'anneau sont des vérins : quelques-unes
// clignotent, puis jaillissent de 1,3 m. Qui est dessus part en l'air ; tant
// qu'elles sont levées, on se les prend en roulant.
export const BUMP = { r0: NIV.r1 + 0.7 * E, r1: NIV.r2 - 0.7 * E, base: profil((NIV.r1 + NIV.r2) / 2), haut: 1.3, alerte: 1.2, monte: 0.18, tenue: 2.6, descend: 0.7, ejection: 14 };
const PHASES = ["bas", "alerte", "monte", "haut", "descend"];
export function nouveauxPanneaux() {
  return Array.from({ length: 16 }, (_, s) => {
    const a0 = (s / 16) * Math.PI * 2 + 0.06, a1 = ((s + 1) / 16) * Math.PI * 2 - 0.06;
    return { i: s, mid: (a0 + a1) / 2, demi: (a1 - a0) / 2, phase: "bas", t: 0, h: 0, lances: [] };
  });
}
// Le panneau sous (x, z), à une marge m près (le plus levé s'il y en a deux).
export function panneauSous(panneaux, x, z, m) {
  const r = Math.hypot(x, z);
  if (r < BUMP.r0 - m || r > BUMP.r1 + m) return null;
  let th = Math.atan2(z, x);
  if (th < 0) th += Math.PI * 2;
  const s = Math.floor(th / (Math.PI / 8)) % 16;
  let meilleur = null;
  for (const k of [s, (s + 1) % 16, (s + 15) % 16]) {
    const p = panneaux[k];
    if (Math.abs(angle(th - p.mid)) < p.demi + m / r && (!meilleur || p.h > meilleur.h)) meilleur = p;
  }
  return meilleur;
}
export const centrePanneau = (p) => ({ x: (Math.cos(p.mid) * (BUMP.r0 + BUMP.r1)) / 2, z: (Math.sin(p.mid) * (BUMP.r0 + BUMP.r1)) / 2 });

// Le cycle : toutes les 3 à 4 s (plus vite avec le temps), deux grilles se
// préparent, souvent sous une voiture. `cibles` : les voitures en vie.
export function majPanneaux(monde, dt, cibles, hasard = Math.random) {
  const { panneaux } = monde;
  if (monde.actif) {
    monde.minuterie -= dt;
    if (monde.minuterie <= 0) {
      monde.minuterie = (3.2 + hasard() * 1.2) / rage(monde.temps);
      for (let k = 0; k < 2; k++) {
        const libres = panneaux.filter((p) => p.phase === "bas");
        if (!libres.length) break;
        let choix = null;
        if (cibles.length && hasard() < 0.55) {
          const v = cibles[Math.floor(hasard() * cibles.length) % cibles.length];
          const p = panneauSous(panneaux, v.x, v.z, 0);
          if (p?.phase === "bas") choix = p;
        }
        choix ??= libres[Math.floor(hasard() * libres.length) % libres.length];
        choix.phase = "alerte";
        choix.t = 0;
      }
    }
  }
  for (const p of panneaux) avancerPanneau(p, dt);
}
function avancerPanneau(p, dt) {
  p.t += dt;
  if (p.phase === "alerte" && p.t >= BUMP.alerte) {
    p.phase = "monte";
    p.t = 0;
    p.lances = [];
  }
  if (p.phase === "monte") {
    p.h = BUMP.haut * Math.min(1, p.t / BUMP.monte);
    if (p.t >= BUMP.monte) {
      p.phase = "haut";
      p.t = 0;
    }
  }
  if (p.phase === "haut" && p.t >= BUMP.tenue) {
    p.phase = "descend";
    p.t = 0;
  }
  if (p.phase === "descend") {
    p.h = BUMP.haut * (1 - Math.min(1, p.t / BUMP.descend));
    if (p.t >= BUMP.descend) {
      p.phase = "bas";
      p.h = 0;
    }
  }
}
// Pour le réseau : l'état des 16 grilles en peu d'octets, et sa lecture.
export const resumerPanneaux = (panneaux) => panneaux.map((p) => [PHASES.indexOf(p.phase), Math.round(p.t * 100) / 100]);
export function appliquerPanneaux(panneaux, resume) {
  if (!Array.isArray(resume) || resume.length !== panneaux.length) return;
  resume.forEach(([ph, t], k) => {
    const p = panneaux[k];
    const phase = PHASES[ph];
    if (!phase || !Number.isFinite(t)) return;
    if (phase !== p.phase) {
      if (phase === "monte") p.lances = [];
      p.phase = phase;
    }
    p.t = Math.max(0, Math.min(10, t));
    p.h = phase === "monte" ? BUMP.haut * Math.min(1, p.t / BUMP.monte) : phase === "haut" ? BUMP.haut : phase === "descend" ? BUMP.haut * (1 - Math.min(1, p.t / BUMP.descend)) : 0;
  });
}

// ------------------------------------------------------------- les voitures --
export const VIE = 200;
export const RAYON_CERCLE = 0.62; // deux cercles par voiture, à ±0,62 m du centre
export const SAUT_ARENE = 8; // de quoi passer au-dessus d'une voiture ou d'une toupie
export const ESQUIVE = { elan: 9, bond: 5, recharge: 1.1, tonneau: 0.5, protege: 0.45 };
const GRAVITE_ARENE = 14;
const VOLANT = { tourner: 5, redresser: 8 };
const VIRAGE = 1.9;
const FREINAGE = 14;
const ACCELERATION = { normale: 10, boost: 18 };
const ROUE_LIBRE = 3;
const MARCHE_ARRIERE = -4;
const RIEN = { gauche: false, droite: false, frein: false, gaz: false, boost: false, saut: false, esquive: 0 };

export const rage = (temps) => 1 + Math.min(0.6, temps / 120);
// Les départs : en cercle sur l'anneau des grilles, tournés vers le centre.
export function depart(i, n) {
  const a = (i / n) * Math.PI * 2 + 0.3;
  const r = (NIV.r1 + NIV.r2) / 2;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  return { x, z, cap: Math.atan2(-x, -z) };
}

export function nouvelleVoitureArene({ id, x, z, cap, engin = "voiture", modele = "sportive", robot = false }) {
  return {
    id, engin: ENGINS[engin] ? engin : "voiture", modele, robot,
    x, z, y: solArene(x, z), cap, dir: cap, v: 0, px: 0, pz: 0, vy: 0, enLair: false, volant: 0,
    reserve: 1, booste: false, vie: VIE, ko: false, freine: false,
    tEsquive: 0, roulis: 0, sensRoulis: 1, invincible: 0, esquiveAir: false, lance: false, teleporte: false,
    chocs: {}, tAir: 0,
    ia: robot ? { cible: null, tCible: 0, recul: 0, bloque: 0, reflexe: 0 } : null,
  };
}
export const vitesseDe = (e) => ({ vx: Math.sin(e.dir) * e.v + e.px, vz: Math.cos(e.dir) * e.v + e.pz });
// Une vitesse imposée (choc, pente, rebond) : la part dans le sens de la
// marche redevient l'élan de la voiture ; le reste est une poussée de côté
// que l'adhérence efface.
export function poserVitesse(e, vx, vz) {
  const ux = Math.sin(e.dir), uz = Math.cos(e.dir);
  let v = vx * ux + vz * uz;
  v = Math.max(-8, Math.min(40, v));
  e.v = v;
  e.px = vx - ux * v;
  e.pz = vz - uz * v;
}
const avant = (cap) => ({ x: Math.sin(cap), z: Math.cos(cap) });
const gauche = (cap) => ({ x: Math.cos(cap), z: -Math.sin(cap) });

// Les dégâts : seulement en jeu, et pas sur une épave.
export function abimer(e, degats, evenements, par = null) {
  if (e.ko || degats <= 0 || !e.actif) return;
  e.vie = Math.max(0, e.vie - degats);
  e.choc = 0.25;
  evenements.push({ type: "degats", id: e.id, n: degats, par });
  if (e.vie <= 0) {
    e.ko = true;
    evenements.push({ type: "ko", id: e.id, par });
  }
}

// Un pas de conduite d'une voiture (en place). `monde` : { panneaux, actif,
// temps }. Rend les événements.
export function pasVoitureArene(e, entrees, dt, monde) {
  const evenements = [];
  const m = ENGINS[e.engin] ?? ENGINS.voiture;
  e.actif = monde.actif;
  const c = e.ko || !monde.actif ? { ...RIEN, frein: !monde.actif && !e.ko } : entrees;
  e.tEsquive = Math.max(0, e.tEsquive - dt);
  e.roulis = Math.max(0, e.roulis - dt);
  e.invincible = Math.max(0, e.invincible - dt);
  e.choc = Math.max(0, (e.choc ?? 0) - dt);
  e.teleporte = false;
  const deuxCotes = c.gauche && c.droite;
  const sens = deuxCotes ? 0 : (c.droite ? 1 : 0) - (c.gauche ? 1 : 0);
  const freine = !!(c.frein || deuxCotes);
  e.freine = freine;
  e.volant = suivreDoigt(e.volant, e.enLair ? 0 : sens, dt, VOLANT);
  const booste = gererBoost(e, c.boost && !freine && !e.enLair, dt, evenements, BOOST_VOITURE);

  // ⤴ : un saut ; A/E (ou ⟲ ⟳) : l'esquive, un bond de côté en tonneau (une
  // fois en l'air au plus) ; pendant l'esquive, les chocs ne font presque rien.
  if (c.saut && !e.enLair) {
    decollerArene(e, SAUT_ARENE * m.saut);
    evenements.push({ type: "saut", id: e.id });
  }
  if (c.esquive && e.tEsquive <= 0 && !(e.enLair && e.esquiveAir)) {
    const g = gauche(e.cap);
    const { vx, vz } = vitesseDe(e);
    poserVitesse(e, vx + g.x * c.esquive * ESQUIVE.elan, vz + g.z * c.esquive * ESQUIVE.elan);
    if (!e.enLair) decollerArene(e, ESQUIVE.bond);
    else e.esquiveAir = true;
    e.tEsquive = ESQUIVE.recharge;
    e.roulis = ESQUIVE.tonneau;
    e.sensRoulis = c.esquive > 0 ? 1 : -1;
    e.invincible = ESQUIVE.protege;
    evenements.push({ type: "esquive", id: e.id });
  }

  if (!e.enLair) {
    const pointe = VITESSES.piste * m.pointe + (booste ? BONUS_BOOST : 0);
    if (freine) e.v = e.v > 0.3 ? Math.max(0, e.v - FREINAGE * dt) : Math.max(MARCHE_ARRIERE, e.v - 4 * dt);
    else if ((c.gaz || booste) && e.v < pointe) {
      const a = (booste ? ACCELERATION.boost : ACCELERATION.normale) * m.accel;
      const k = Math.max(0, e.v) / pointe;
      e.v = Math.min(pointe, e.v + a * (1 - k * k) * dt + (e.v < 0 ? 4 * dt : 0));
    } else if (e.v > pointe) e.v += (pointe - e.v) * Math.min(1, dt * (c.gaz ? 0.2 : 0.6));
    else e.v = e.v > 0 ? Math.max(0, e.v - ROUE_LIBRE * dt) : Math.min(0, e.v + ROUE_LIBRE * dt);
    if (e.ko) e.v *= 1 - 2.5 * dt;
    const va = Math.abs(e.v);
    const prise = Math.max(Math.min(1, va / 1.5) * (0.35 + 0.65 * Math.min(1, va / 6)), c.gaz && !freine ? 0.3 : 0);
    e.cap = angle(e.cap - e.volant * VIRAGE * m.virage * prise * (e.v < -0.05 ? -1 : 1) * dt);
    // La glisse : la direction rattrape le nez (vite à basse vitesse).
    if (e.v <= 0) e.dir = e.cap;
    else {
      const accroche = (5 + Math.max(0, 14 - va) * 2) * m.accroche;
      e.dir = angle(e.dir + angle(e.cap - e.dir) * Math.min(1, accroche * dt));
    }
    const glisse = angle(e.cap - e.dir);
    if (Math.abs(glisse) > 0.1) e.v = Math.max(0, e.v - Math.abs(Math.sin(glisse)) * 5 * m.glisse * dt);
    // La poussée de côté (chocs, esquive) s'efface avec l'adhérence ; la
    // pente, comme en mode libre, courbe la trajectoire vers le bas.
    const k = Math.exp(-(e.ko ? 2 : 4) * dt);
    e.px *= k;
    e.pz *= k;
    pesanteurArene(e, dt);
    if (c.gaz && !freine) longerPente(e, dt, sens);
  }

  // Comme en mode libre : la vitesse se compte le long du sol (dans une
  // pente, on avance moins à l'horizontale).
  let horizontal = 1;
  if (!e.enLair) {
    const { gx, gz } = penteArene(e.x, e.z);
    const montee = gx * Math.sin(e.dir) + gz * Math.cos(e.dir);
    horizontal = 1 / Math.sqrt(1 + montee * montee);
  }
  e.x += (Math.sin(e.dir) * e.v * horizontal + e.px) * dt;
  e.z += (Math.cos(e.dir) * e.v * horizontal + e.pz) * dt;
  murs(e, evenements, dt);
  bumpers(e, monde.panneaux, evenements, 0.85, dt);
  tremplins(e, evenements);
  vertical(e, dt, monde.panneaux, evenements);
  // Le tourbillon brûle, et recrache vers le bord.
  const r = Math.hypot(e.x, e.z);
  if (r < A.vortex - 0.2 && !e.enLair) {
    abimer(e, 20 * dt, evenements);
    const { vx: wx, vz: wz } = vitesseDe(e);
    poserVitesse(e, wx + (e.x / (r || 1)) * 9 * dt, wz + (e.z / (r || 1)) * 9 * dt);
    e.brule = true;
  } else e.brule = false;
  return evenements;
}

// La pesanteur du mode libre (core/voiture.js) : elle ajoute la descente à
// la vitesse et tourne la trajectoire vers le bas, sans pousser de côté.
function pesanteurArene(e, dt) {
  const { gx, gz } = penteArene(e.x, e.z);
  const s2 = gx * gx + gz * gz;
  if (s2 < 1e-4) return;
  const k = (GRAVITE_ARENE / Math.sqrt(1 + s2)) * dt;
  if (e.v < 0) {
    e.v = Math.max(-8, e.v - (gx * Math.sin(e.cap) + gz * Math.cos(e.cap)) * k);
    return;
  }
  const vx = Math.sin(e.dir) * e.v - gx * k;
  const vz = Math.cos(e.dir) * e.v - gz * k;
  const v = Math.hypot(vx, vz);
  // (Seuil minuscule : à l'arrêt dans une pente, l'élan d'un petit pas est
  // faible, et un seuil plus gros clouait la voiture sur place.)
  if (v < 1e-4) {
    e.v = 0;
    return;
  }
  const dir = Math.atan2(vx, vz);
  if (Math.cos(dir - e.cap) >= 0) {
    e.dir = dir;
    e.v = Math.min(40, v);
  } else {
    e.dir = angle(dir + Math.PI); // elle redescend en marche arrière
    e.v = -Math.min(8, v);
  }
}

// Comme en mode libre : contre un mur (n : sa normale, vers où l'on peut
// rouler), le nez pivote vers le long du mur et l'on glisse, au lieu de
// rester collé de face (à l'arrêt, une voiture ne tourne plus).
function longerMur(e, nx, nz, dt) {
  if (!dt || e.enLair || e.v < 0 || e.freine || e.ko) return;
  const contre = Math.sin(e.dir) * nx + Math.cos(e.dir) * nz;
  if (contre >= 0) return;
  const cote = Math.cos(e.dir) * nx - Math.sin(e.dir) * nz >= 0 ? 1 : -1;
  const tangente = Math.atan2(-nz * cote, nx * cote);
  e.cap = angle(e.dir + angle(tangente - e.dir) * Math.min(1, 6 * dt));
  e.dir = e.cap;
  e.v = Math.max(e.v, 1.5);
}
// Comme sur les talus du mode libre : face à une pente trop raide, quand on
// cale, le nez se tourne le long de la pente (sauf si l'on braque vers le haut).
function longerPente(e, dt, sens) {
  if (e.v > 6) return;
  const { gx, gz } = penteArene(e.x, e.z);
  const pente = Math.hypot(gx, gz);
  if (pente < 0.35) return;
  const montee = (gx * Math.sin(e.cap) + gz * Math.cos(e.cap)) / pente;
  if (montee < 0.2) return;
  if (sens * (-gx * Math.cos(e.cap) + gz * Math.sin(e.cap)) > 0) return;
  let longe = Math.atan2(gz, -gx);
  if (Math.cos(longe - e.cap) < 0) longe = angle(longe + Math.PI);
  const k = Math.min(1, 3 * pente * dt * (1 - e.v / 7));
  e.cap = angle(e.cap + angle(longe - e.cap) * k);
  e.dir = angle(e.dir + angle(longe - e.dir) * k);
}

function decollerArene(e, vy) {
  e.vy = vy;
  e.enLair = true;
  e.tAir = 0;
  e.y += 0.05;
}

// La hauteur sous la voiture : le sol, ou le dessus d'une grille levée si
// l'on est dessus (ou qu'on y retombe).
function hauteurSous(e, panneaux) {
  const h = solArene(e.x, e.z);
  const p = panneaux && panneauSous(panneaux, e.x, e.z, 0.3);
  if (p && p.h > 0.02 && e.y >= BUMP.base + p.h - 0.5) return Math.max(h, BUMP.base + p.h);
  return h;
}
// On suit le sol tant qu'il ne se dérobe pas plus vite que la chute ; en
// haut d'une pente, lancé, on décolle (et on retombe).
function vertical(e, dt, panneaux, evenements) {
  const h = hauteurSous(e, panneaux);
  const libre = e.y + e.vy * dt - (GRAVITE_ARENE / 2) * dt * dt;
  if (libre > h + 0.03) {
    e.enLair = true;
    e.y = libre;
    e.vy -= GRAVITE_ARENE * dt;
    e.tAir += dt;
    return;
  }
  if (e.enLair) {
    // Une grosse chute abîme un peu (pas les tremplins ni les grilles).
    if (e.vy < -13 && !e.lance) abimer(e, (-e.vy - 13) * 1.2, evenements);
    if (e.vy < -6) evenements.push({ type: "atterrissage", id: e.id, force: Math.min(1, -e.vy / 20) });
    e.lance = false;
    e.esquiveAir = false;
    e.tAir = 0;
  }
  e.enLair = false;
  e.vy = Math.max(-12, Math.min(9, (h - e.y) / dt));
  e.y = h;
}

// Les murs : le bord de l'arène (on rebondit, on s'abîme si c'est violent),
// sauf devant les portes, où l'on part sur le pont, entre ses parapets ; au
// fond du tunnel, on ressort par celui d'en face.
function murs(e, evenements, dt = 0) {
  const p = porteProche(e.x, e.z);
  if (p.d < PONT.demi + 0.4 && p.along > A.rayon - 2.5 * E) {
    if (p.along > A.rayon - 0.6 * E && p.d > PONT.demi) {
      const nx = -Math.sin(p.a), nz = Math.cos(p.a);
      const cote = Math.sign(-e.x * Math.sin(p.a) + e.z * Math.cos(p.a));
      e.x -= nx * cote * (p.d - PONT.demi);
      e.z -= nz * cote * (p.d - PONT.demi);
      const { vx, vz } = vitesseDe(e);
      const vt = (vx * nx + vz * nz) * cote;
      if (vt > 0) poserVitesse(e, vx - nx * cote * vt * 1.4, vz - nz * cote * vt * 1.4);
      longerMur(e, -nx * cote, -nz * cote, dt);
    }
    if (p.along > TUNNEL) {
      const k = SORTIE / p.along;
      e.x = -e.x * k;
      e.z = -e.z * k;
      e.y = HAUT_PISTE + Math.max(0, e.y - HAUT_PISTE);
      e.teleporte = true;
      evenements.push({ type: "tunnel", id: e.id });
    }
    return;
  }
  const r = Math.hypot(e.x, e.z);
  if (r <= LIMITE) return;
  const nx = e.x / r, nz = e.z / r;
  e.x = nx * LIMITE;
  e.z = nz * LIMITE;
  const { vx, vz } = vitesseDe(e);
  const vr = vx * nx + vz * nz;
  if (vr > 0) {
    poserVitesse(e, vx - 1.35 * vr * nx, vz - 1.35 * vr * nz);
    if (vr > 10) {
      abimer(e, (vr - 10) * 0.6, evenements);
      evenements.push({ type: "mur", id: e.id, x: e.x, z: e.z, force: Math.min(1, vr / 25) });
    }
  }
  longerMur(e, -nx, -nz, dt);
}

// Les grilles : levées, ce sont des blocs ; qui est dessus quand elles
// jaillissent part en l'air. `o` : une voiture (y) ou une toupie (pas de y).
export function bumpers(o, panneaux, evenements, rayon = 0.85, dt = 0) {
  if (!panneaux) return;
  const voiture = o.y !== undefined;
  const m = voiture ? 0.85 : rayon;
  const p = panneauSous(panneaux, o.x, o.z, m);
  if (!p || (p.h <= 0.02 && p.phase !== "monte")) return;
  const top = BUMP.base + p.h;
  if (voiture) {
    if (p.phase === "monte" && !p.lances.includes(o.id) && o.y < top + 0.8 && panneauSous(panneaux, o.x, o.z, 0.2) === p) {
      p.lances.push(o.id);
      o.y = top + 0.05;
      o.vy = BUMP.ejection;
      o.enLair = true;
      o.lance = true;
      o.v *= 0.6;
      o.px *= 0.6;
      o.pz *= 0.6;
      evenements.push({ type: "ejecte", id: o.id, x: o.x, z: o.z });
      return;
    }
    if (o.y >= top - 0.5) return; // on roule dessus
  }
  if (p.h < 0.3) return;
  const r = Math.hypot(o.x, o.z);
  const nx = o.x / r, nz = o.z / r;
  const d = angle(Math.atan2(o.z, o.x) - p.mid);
  const pin = r - (BUMP.r0 - m), pout = BUMP.r1 + m - r, pang = (p.demi + m / r - Math.abs(d)) * r;
  let n;
  if (pin <= pout && pin <= pang) n = [-nx, -nz, pin];
  else if (pout <= pang) n = [nx, nz, pout];
  else {
    const sg = Math.sign(d) || 1;
    n = [-nz * sg, nx * sg, pang];
  }
  o.x += n[0] * n[2];
  o.z += n[1] * n[2];
  const { vx, vz } = voiture ? vitesseDe(o) : o;
  const vn = vx * n[0] + vz * n[1];
  if (voiture) longerMur(o, n[0], n[1], dt);
  if (vn >= 0) return;
  const nvx = vx - 1.5 * vn * n[0], nvz = vz - 1.5 * vn * n[1];
  if (!voiture) {
    o.vx = nvx;
    o.vz = nvz;
    return;
  }
  poserVitesse(o, nvx, nvz);
  if (-vn > 7) {
    abimer(o, (-vn - 7) * 0.9, evenements);
    evenements.push({ type: "mur", id: o.id, x: o.x, z: o.z, force: Math.min(1, -vn / 25) });
  }
}

// Les tremplins des ponts : passés dans le bon sens, on file et on décolle
// (vers le tunnel, ou de la sortie du tunnel vers l'arène).
function tremplins(e, evenements) {
  if (e.enLair) return;
  const p = porteProche(e.x, e.z);
  if (p.d > PONT.largeur / 2 - 0.4 || p.along < A.rayon) return;
  const u = { x: Math.cos(p.a), z: Math.sin(p.a) };
  const { vx, vz } = vitesseDe(e);
  const va = vx * u.x + vz * u.z;
  for (const pad of PADS) {
    if (Math.abs(p.along - pad.along) > DEMI_PAD || va * pad.sens < 2) continue;
    const vitesse = Math.max(Math.abs(va), TREMPLIN.vitesse) * pad.sens;
    const lx = vx - u.x * va, lz = vz - u.z * va;
    poserVitesse(e, u.x * vitesse + lx * 0.4, u.z * vitesse + lz * 0.4);
    decollerArene(e, TREMPLIN.vy);
    e.lance = true;
    evenements.push({ type: "tremplin", id: e.id });
    return;
  }
}

// Deux voitures se touchent (deux cercles chacune). Qui tape de l'avant fait
// mal ; qui prend sur le flanc prend cher ; une épave est lourde. Une voiture
// `distante` (un ami : sa position vient du réseau) n'est pas modifiée ici.
const cercles = (v) => {
  const f = avant(v.cap);
  return [
    { x: v.x + f.x * RAYON_CERCLE, z: v.z + f.z * RAYON_CERCLE, avant: true },
    { x: v.x - f.x * RAYON_CERCLE, z: v.z - f.z * RAYON_CERCLE, avant: false },
  ];
};
export function chocVoitures(a, b, evenements) {
  if (Math.abs(a.y - b.y) > 1.2) return; // l'une passe par-dessus l'autre
  let meilleur = null;
  for (const ca of cercles(a)) for (const cb of cercles(b)) {
    const dx = cb.x - ca.x, dz = cb.z - ca.z;
    const d = Math.hypot(dx, dz);
    if (d < RAYON_CERCLE * 2 && (!meilleur || d < meilleur.d)) meilleur = { d, dx, dz, ca, cb };
  }
  if (!meilleur) return;
  const { d, ca, cb } = meilleur;
  const nx = meilleur.dx / (d || 1e-6), nz = meilleur.dz / (d || 1e-6);
  const recouvre = RAYON_CERCLE * 2 - d;
  const ma = a.ko ? 1.6 : 1, mb = b.ko ? 1.6 : 1;
  const pa = b.distant ? 1 : mb / (ma + mb);
  a.x -= nx * recouvre * pa;
  a.z -= nz * recouvre * pa;
  if (!b.distant) {
    b.x += nx * recouvre * (ma / (ma + mb));
    b.z += nz * recouvre * (ma / (ma + mb));
  }
  const va = a.distant ? { vx: a.vx, vz: a.vz } : vitesseDe(a);
  const vb = b.distant ? { vx: b.vx, vz: b.vz } : vitesseDe(b);
  const vn = (vb.vx - va.vx) * nx + (vb.vz - va.vz) * nz;
  if (vn >= 0) return;
  const j = (-(1 + 0.35) * vn) / (1 / ma + 1 / mb);
  poserVitesse(a, va.vx - (j / ma) * nx, va.vz - (j / ma) * nz);
  if (!b.distant) poserVitesse(b, vb.vx + (j / mb) * nx, vb.vz + (j / mb) * nz);
  const impact = -vn;
  if (impact < 6) return;
  const fa = avant(a.cap), fb = avant(b.cap);
  const attA = ca.avant && fa.x * nx + fa.z * nz > 0.55;
  const attB = cb.avant && -(fb.x * nx + fb.z * nz) > 0.55;
  const base = (impact - 6) * 0.8;
  abimer(a, base * (attA ? 0.35 : attB ? 1.6 : 1) * (a.invincible > 0 ? 0.15 : 1), evenements, b.id);
  if (!b.distant) abimer(b, base * (attB ? 0.35 : attA ? 1.6 : 1) * (b.invincible > 0 ? 0.15 : 1), evenements, a.id);
  // Le choc fait pivoter celui qui le prend sur le flanc.
  if (attB && !attA) a.cap = angle(a.cap + (impact % 2 < 1 ? -1 : 1) * Math.min(1.2, impact / 14));
  if (attA && !attB && !b.distant) b.cap = angle(b.cap + (impact % 2 < 1 ? -1 : 1) * Math.min(1.2, impact / 14));
  evenements.push({ type: "choc", ids: [a.id, b.id], x: (ca.x + cb.x) / 2, y: (a.y + b.y) / 2, z: (ca.z + cb.z) / 2, force: Math.min(1, impact / 25) });
}

// ------------------------------------------------------------- les toupies --
export const TOUPIE = { rayon: 2.4, chasse: 2.1, max: 6, derive: 1.6, haut: 1.9 }; // haut : sautée au-dessus de ça
export function nouvellesToupies(n) {
  return Array.from({ length: n }, (_, k) => {
    const a = (k / Math.max(1, n)) * Math.PI * 2;
    const r = (k % 2 ? 0.55 : 0.3) * NIV.r1; // dans l'entonnoir, sur deux cercles
    return { k, x: Math.cos(a) * r, z: Math.sin(a) * r, vx: -Math.sin(a) * 2.5, vz: Math.cos(a) * 2.5, sens: k % 2 ? 1 : -1 };
  });
}
// Elle glisse un peu vers le fond, chasse la voiture vivante la plus proche
// (de plus en plus vite), dérive sur sa pointe, rebondit sur le bord.
export function pasToupie(t, dt, voitures, monde) {
  const { gx, gz } = penteArene(t.x, t.z);
  t.vx -= gx * 9.8 * 0.15 * dt;
  t.vz -= gz * 9.8 * 0.15 * dt;
  let cible = null, dmin = 1e9;
  for (const v of voitures) {
    if (v.ko) continue;
    const d = Math.hypot(v.x - t.x, v.z - t.z);
    if (d < dmin) {
      dmin = d;
      cible = v;
    }
  }
  const k = rage(monde.temps);
  if (cible && monde.actif) {
    t.vx += ((cible.x - t.x) / (dmin || 1)) * TOUPIE.chasse * k * dt;
    t.vz += ((cible.z - t.z) / (dmin || 1)) * TOUPIE.chasse * k * dt;
  }
  const r = Math.hypot(t.x, t.z) || 1;
  t.vx += (-t.z / r) * t.sens * TOUPIE.derive * dt;
  t.vz += (t.x / r) * t.sens * TOUPIE.derive * dt;
  const s = Math.hypot(t.vx, t.vz);
  const max = TOUPIE.max * k;
  if (s > max) {
    t.vx *= max / s;
    t.vz *= max / s;
  }
  t.x += t.vx * dt;
  t.z += t.vz * dt;
  const lim = A.rayon - TOUPIE.rayon - 0.2;
  const rr = Math.hypot(t.x, t.z);
  if (rr > lim) {
    const nx = t.x / rr, nz = t.z / rr;
    t.x = nx * lim;
    t.z = nz * lim;
    const vr = t.vx * nx + t.vz * nz;
    if (vr > 0) {
      t.vx -= 1.9 * vr * nx;
      t.vz -= 1.9 * vr * nz;
    }
  }
  bumpers(t, monde.panneaux, [], TOUPIE.rayon);
}
// Une toupie frappe une voiture : grosse poussée, gros dégâts (sautée
// par-dessus : rien ; en esquive : poussée, pas abîmée). `bouger` : la
// toupie recule (seulement chez qui la fait tourner).
export function chocToupie(t, v, temps, evenements, bouger = true) {
  if (v.y - solArene(t.x, t.z) > TOUPIE.haut) return;
  const dx = v.x - t.x, dz = v.z - t.z;
  const d = Math.hypot(dx, dz);
  if (d > TOUPIE.rayon + 0.95) {
    const c = cercles(v)[1];
    if (Math.hypot(c.x - t.x, c.z - t.z) > TOUPIE.rayon + RAYON_CERCLE) return;
  }
  const nx = dx / (d || 1e-6), nz = dz / (d || 1e-6);
  const recouvre = Math.max(0, TOUPIE.rayon + 0.95 - d);
  v.x += nx * recouvre;
  v.z += nz * recouvre;
  const { vx, vz } = vitesseDe(v);
  const vn = (vx - t.vx) * nx + (vz - t.vz) * nz;
  if (vn > 2) return;
  const force = 12 + Math.max(0, -vn) * 0.4;
  poserVitesse(v, vx + nx * force - nz * 5 * t.sens, vz + nz * force + nx * 5 * t.sens);
  v.cap = angle(v.cap + t.sens * 1.4);
  if (bouger) {
    t.vx -= nx * 3.5;
    t.vz -= nz * 3.5;
  }
  const dernier = v.chocs[t.k] ?? -9;
  if (temps - dernier > 0.7 && v.invincible <= 0) {
    abimer(v, 8 + Math.max(0, -vn) * 0.3, evenements, "toupie");
    v.chocs[t.k] = temps;
    evenements.push({ type: "toupie", id: v.id, x: t.x + nx * TOUPIE.rayon, z: t.z + nz * TOUPIE.rayon });
  }
}
export function chocToupies(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const d = Math.hypot(dx, dz);
  const R = 2 * TOUPIE.rayon;
  if (d > R) return false;
  const nx = dx / (d || 1e-6), nz = dz / (d || 1e-6);
  a.x -= (nx * (R - d)) / 2;
  a.z -= (nz * (R - d)) / 2;
  b.x += (nx * (R - d)) / 2;
  b.z += (nz * (R - d)) / 2;
  const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
  if (vn >= 0) return false;
  a.vx += vn * nx * 1.1 - nx * 2.5;
  a.vz += vn * nz * 1.1 - nz * 2.5;
  b.vx -= vn * nx * 1.1 - nx * 2.5;
  b.vz -= vn * nz * 1.1 - nz * 2.5;
  return true;
}

// ---------------------------------------------------------------- robots --
// Ils foncent sur la voiture la plus proche (en visant où elle va), boostent
// alignés, évitent les toupies et les grilles qui s'apprêtent à jaillir,
// sautent une toupie qui arrive, esquivent une voiture qui fonce, et
// reculent s'ils sont coincés. Rend leurs commandes.
export function piloterRobot(e, { voitures, toupies, panneaux }, dt, hasard = Math.random) {
  const ia = e.ia;
  const c = { ...RIEN };
  ia.tCible -= dt;
  if (!ia.cible || ia.cible.ko || ia.tCible <= 0) {
    let best = null, dmin = 1e9;
    for (const o of voitures) {
      if (o === e || o.ko) continue;
      const d = Math.hypot(o.x - e.x, o.z - e.z) * (o.robot ? 1 : 0.85);
      if (d < dmin) {
        dmin = d;
        best = o;
      }
    }
    ia.cible = best;
    ia.tCible = 2 + hasard() * 2;
  }
  const t = ia.cible;
  if (!t) return c;
  const d = Math.hypot(t.x - e.x, t.z - e.z);
  const tv = t.distant ? { vx: t.vx, vz: t.vz } : vitesseDe(t);
  const devance = Math.min(0.8, d / 20);
  let gx = t.x + tv.vx * devance - e.x, gz = t.z + tv.vz * devance - e.z;
  for (const tp of toupies) {
    const dx = tp.x - e.x, dz = tp.z - e.z;
    const dd = Math.hypot(dx, dz);
    if (dd < TOUPIE.rayon * 4) {
      gx -= (dx / dd) * 12;
      gz -= (dz / dd) * 12;
    }
  }
  for (const p of panneaux) {
    if (p.phase === "bas") continue;
    const cp = centrePanneau(p);
    const dx = cp.x - e.x, dz = cp.z - e.z;
    const dp = Math.hypot(dx, dz);
    if (dp < 6.5 * E) {
      gx -= (dx / dp) * 10;
      gz -= (dz / dp) * 10;
    }
  }
  const ecart = angle(Math.atan2(gx, gz) - e.cap);
  if (ia.recul > 0) {
    ia.recul -= dt;
    c.frein = true;
    if (ecart > 0) c.droite = true;
    else c.gauche = true;
    return c;
  }
  // Tourner à droite fait baisser le cap.
  if (ecart > 0.06) c.gauche = true;
  else if (ecart < -0.06) c.droite = true;
  c.gaz = Math.abs(ecart) < 2.2;
  c.frein = !c.gaz;
  c.boost = Math.abs(ecart) < 0.2 && d < 11 && d > 3 && e.reserve > 0.5;
  if (Math.abs(e.v) < 1.2 && c.gaz && !e.enLair) {
    ia.bloque += dt;
    if (ia.bloque > 1.2) {
      ia.recul = 0.7;
      ia.bloque = 0;
    }
  } else ia.bloque = 0;
  ia.reflexe -= dt;
  if (ia.reflexe <= 0) {
    ia.reflexe = 0.35;
    for (const tp of toupies) if (Math.hypot(tp.x - e.x, tp.z - e.z) < TOUPIE.rayon + 3 && hasard() < 0.45) c.saut = true;
    for (const o of voitures) {
      if (o === e || o.ko) continue;
      const dx = e.x - o.x, dz = e.z - o.z;
      const dd = Math.hypot(dx, dz);
      const ov = o.distant ? { vx: o.vx, vz: o.vz } : vitesseDe(o);
      const vers = (ov.vx * dx + ov.vz * dz) / (dd || 1);
      if (dd < 7 && vers > 9 && hasard() < 0.4) {
        const g = gauche(e.cap);
        c.esquive = g.x * ov.vx + g.z * ov.vz > 0 ? -1 : 1; // à l'écart de sa trajectoire
      }
    }
  }
  return c;
}

// --------------------------------------------------------------- la partie --
// `joueurs` : [{ id, engin, modele, robot, local }] dans l'ordre de la grille.
// `hote` : c'est ici que tournent les toupies et les grilles (seul, ou l'hôte
// entre amis ; chez les autres, elles viennent du réseau).
export const COMPTE_ARENE = 3;
export function nouvellePartieArene({ joueurs, toupies = 5, hote = true }) {
  const n = joueurs.length;
  const voitures = joueurs.map((j, i) => ({
    ...nouvelleVoitureArene({ ...depart(i, n), id: j.id, engin: j.engin, modele: j.modele, robot: !!j.robot }),
    local: j.local !== false, distant: j.local === false, nom: j.nom ?? null, rang: i,
  }));
  return { voitures, toupies: nouvellesToupies(toupies), panneaux: nouveauxPanneaux(), temps: 0, compte: COMPTE_ARENE, actif: false, hote, minuterie: 3, fin: null, ordreKo: [] };
}

// Un pas de la partie. `commandes(v)` : les commandes d'une voiture locale
// (le joueur, ou rien pour un robot, qui se pilote seul).
export function pasPartieArene(p, commandes, dt, hasard = Math.random) {
  const evenements = [];
  if (p.compte > 0) {
    const avant = Math.ceil(p.compte);
    p.compte = Math.max(0, p.compte - dt);
    if (Math.ceil(p.compte) !== avant) evenements.push({ type: "compte", n: Math.ceil(p.compte) });
    p.actif = p.compte <= 0;
  }
  if (p.actif && !p.fin) p.temps += dt;
  const N = 3;
  const h = dt / N;
  // Les commandes de l'image, une fois par voiture ; les appuis (saut,
  // esquive) ne servent qu'au premier sous-pas.
  const lues = new Map();
  const lire = (v) => {
    if (lues.has(v)) return lues.get(v);
    const c = (v.robot ? (v.ko ? RIEN : piloterRobot(v, p, dt, hasard)) : commandes(v)) ?? RIEN;
    lues.set(v, { ...c, saut: false, esquive: 0 });
    return c;
  };
  for (let s = 0; s < N; s++) {
    for (const v of p.voitures) if (v.local) evenements.push(...pasVoitureArene(v, lire(v), h, p));
    if (p.hote) for (const t of p.toupies) pasToupie(t, h, p.voitures, p);
    const vs = p.voitures;
    for (let a = 0; a < vs.length; a++) for (let b = a + 1; b < vs.length; b++) {
      if (vs[a].local) chocVoitures(vs[a], vs[b], evenements);
      else if (vs[b].local) chocVoitures(vs[b], vs[a], evenements);
    }
    for (const t of p.toupies) for (const v of vs) if (v.local && !v.ko) chocToupie(t, v, p.temps, evenements, p.hote);
    if (p.hote) for (let a = 0; a < p.toupies.length; a++) for (let b = a + 1; b < p.toupies.length; b++) {
      if (chocToupies(p.toupies[a], p.toupies[b])) evenements.push({ type: "toupies", x: (p.toupies[a].x + p.toupies[b].x) / 2, z: (p.toupies[a].z + p.toupies[b].z) / 2 });
    }
  }
  if (p.hote) majPanneaux(p, dt, p.voitures.filter((v) => !v.ko), hasard);
  else for (const pn of p.panneaux) avancerPanneau(pn, dt);
  for (const e of evenements) if (e.type === "ko" && !p.ordreKo.includes(e.id)) p.ordreKo.push(e.id);
  // Un KO venu du réseau compte aussi.
  for (const v of p.voitures) if (v.ko && !p.ordreKo.includes(v.id)) p.ordreKo.push(v.id);
  const vivants = p.voitures.filter((v) => !v.ko);
  if (p.actif && !p.fin && p.voitures.length > 1 && vivants.length <= 1) {
    p.fin = { gagnant: vivants[0]?.id ?? null, temps: p.temps };
    evenements.push({ type: "fin", gagnant: p.fin.gagnant, temps: p.temps });
  }
  return evenements;
}

// Le classement : le survivant, puis les KO du dernier au premier tombé.
export function classementArene(p) {
  const ids = p.voitures.map((v) => v.id);
  const vivants = p.voitures.filter((v) => !v.ko).map((v) => v.id);
  const tombes = [...p.ordreKo].filter((id) => ids.includes(id)).reverse();
  const reste = ids.filter((id) => !vivants.includes(id) && !tombes.includes(id));
  return [...vivants, ...tombes, ...reste];
}
