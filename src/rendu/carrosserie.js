// Maquette : des carrosseries « vraies lignes » pour les trois paliers du
// garage. Au lieu d'un profil extrudé (une caisse plate sur les côtés), la
// caisse est un volume fait de sections successives (largeur, bas, ceinture,
// haut, rondeur), lissées d'un bout à l'autre : le nez s'affine, les hanches
// s'élargissent, les ailes avant dépassent du capot, les passages de roue sont
// découpés. L'habitacle est un second volume dont chaque facette est peinte,
// vitrée ou noire selon sa place (toit, pare-brise, vitres, montants).
//
// Inspirations (les lignes seulement, aucun logo ni nom de marque) :
//   palier 1 : une citadine monospace toute ronde, des yeux de grenouille ;
//   palier 2 : un fastback américain de la fin des années soixante ;
//   palier 3 : une GT de piste à moteur arrière, ailes en bosse, grand aileron.
//
// Le groupe rendu a le même contrat que construireBolide (roues, pivots,
// essieux, phare, feu, reperesFeux, pilote…) : on peut le brancher tel quel.

import * as THREE from "three";
import { peintureVernie, refleter } from "./reflets.js";
import { pilote } from "./engins.js";
import { ROUE, pneuRond, toile } from "./bolide.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerp = THREE.MathUtils.lerp;
const lisse = THREE.MathUtils.smoothstep;

// Interpolation cubique monotone (pas de bosse entre deux clés).
function pchip(xs, ys) {
  const n = xs.length;
  if (n === 1) return () => ys[0];
  const h = [];
  const d = [];
  for (let i = 0; i < n - 1; i++) {
    h.push(xs[i + 1] - xs[i]);
    d.push((ys[i + 1] - ys[i]) / h[i]);
  }
  const m = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i];
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}

const CHAMPS = ["w", "yb", "ym", "yt", "nb", "nt", "wt", "bosse"];
const DEFAUTS = { nb: 3.5, nt: 3, wt: 0.9, bosse: 0 };

// Un volume fait de sections. Chaque clé : z, w (demi-largeur), yb (bas), ym
// (ligne de plus grande largeur), yt (haut au milieu), nb / nt (rondeur du bas
// / du haut : 2 = ellipse, plus = plus carré), wt (le haut se resserre), bosse
// (les épaules montent : ailes au-dessus du capot). `arches` : les essieux où
// découper un passage de roue.
export function volume(cles, { arches = [], xArche = 0.3 } = {}) {
  const tri = [...cles].sort((a, b) => a.z - b.z);
  const zs = tri.map((c) => c.z);
  const f = {};
  for (const k of CHAMPS) f[k] = pchip(zs, tri.map((c) => c[k] ?? DEFAUTS[k]));
  const zMin = zs[0];
  const zMax = zs[zs.length - 1];
  // Le passage de roue : seulement côté extérieur (|x| > xArche), au-dessus de
  // la roue. `arches` : [{ z, y (hauteur de l'axe), r (rayon du passage) }].
  const section = (z) => {
    const s = { arche: -Infinity };
    for (const k of CHAMPS) s[k] = f[k](z);
    for (const a of arches) {
      const dz = Math.abs(z - a.z);
      if (dz < a.r) s.arche = Math.max(s.arche, a.y + Math.sqrt(a.r * a.r - dz * dz));
    }
    return s;
  };
  // Le point de la section à l'angle θ (−π/2 : dessous, 0 : flanc droit, π/2 : dessus).
  const point = (s, th) => {
    const c = Math.cos(th);
    const si = Math.sin(th);
    const haut = si > 0;
    const n = haut ? s.nt : s.nb;
    const fx = Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
    const fy = Math.sign(si) * Math.pow(Math.abs(si), 2 / n);
    let x = s.w * fx;
    let y;
    if (haut) {
      x *= 1 - (1 - s.wt) * fy * fy;
      y = s.ym + Math.max(0.001, s.yt - s.ym) * fy + s.bosse * Math.pow(Math.abs(fx), 2.5) * lisse(fy, 0.15, 0.85);
    } else y = s.ym + (s.ym - s.yb) * fy;
    if (s.arche > y) y = lerp(y, s.arche, lisse(Math.abs(x), xArche - 0.03, xArche));
    return { x, y, fx, fy };
  };
  // La demi-coupe droite à z (du dessous au dessus), gardée en cache.
  const cache = new Map();
  const coupe = (z) => {
    const cle = Math.round(z * 2000);
    let c = cache.get(cle);
    if (c) return c;
    const s = section(z);
    c = [];
    for (let i = 0; i <= 48; i++) c.push(point(s, -Math.PI / 2 + (Math.PI * i) / 48));
    c.s = s;
    if (cache.size > 4000) cache.clear();
    cache.set(cle, c);
    return c;
  };
  // Le plus haut point de la coupe à la position x.
  const toit = (z, x) => {
    const c = coupe(z);
    const ax = Math.abs(x);
    let y = -Infinity;
    for (let i = 0; i < c.length - 1; i++) {
      const p = c[i];
      const q = c[i + 1];
      if ((p.x - ax) * (q.x - ax) > 0 || p.x === q.x) continue;
      y = Math.max(y, p.y + ((ax - p.x) / (q.x - p.x)) * (q.y - p.y));
    }
    if (y === -Infinity) y = c[c.length - 1].y;
    return V(x, y, z);
  };
  // Le flanc le plus large à la hauteur y, côté sx (0 si la coupe n'y passe pas).
  const largeurA = (z, y) => {
    const c = coupe(z);
    let x = -1;
    for (let i = 0; i < c.length - 1; i++) {
      const p = c[i];
      const q = c[i + 1];
      if ((p.y - y) * (q.y - y) > 0 || p.y === q.y) continue;
      x = Math.max(x, p.x + ((y - p.y) / (q.y - p.y)) * (q.x - p.x));
    }
    return x;
  };
  const flanc = (z, y, sx = 1) => V(sx * Math.max(0, largeurA(z, y)), y, z);
  // Le bout (avant sens 1, arrière sens −1) au point (x, y).
  // On part du bout et on rentre jusqu'à toucher la caisse.
  const bout = (x, y, sens = 1) => {
    const ax = Math.abs(x);
    const fin = sens > 0 ? zMax : zMin;
    let dehors = fin;
    let z = fin;
    for (let i = 0; i < 80; i++) {
      z = fin - sens * i * 0.012;
      if (largeurA(z, y) >= ax) break;
      dehors = z;
    }
    let a = z;
    let b = dehors;
    for (let i = 0; i < 12; i++) {
      const m = (a + b) / 2;
      if (largeurA(m, y) >= ax) a = m;
      else b = m;
    }
    return V(x, y, (a + b) / 2);
  };
  return { section, point, toit, flanc, bout, zMin, zMax };
}

// Le maillage d'un volume. `classer(z, fx, fy)` → indice du matériau (0 par défaut).
function mailler(vol, { n = 110, m = 48, classer = null, degrade = null } = {}) {
  const pos = [];
  const infos = [];
  const zs = [];
  for (let i = 0; i <= n; i++) zs.push(lerp(vol.zMin, vol.zMax, (1 - Math.cos((Math.PI * i) / n)) / 2));
  for (const z of zs) {
    const s = vol.section(z);
    for (let j = 0; j <= m; j++) {
      const th = -Math.PI / 2 + (2 * Math.PI * j) / m;
      const p = vol.point(s, th);
      pos.push(p.x, p.y, z);
      infos.push(p);
    }
  }
  const lots = [[], [], []];
  const r = m + 1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      const a = i * r + j;
      const b = a + 1;
      const c = a + r;
      const d = c + 1;
      let k = 0;
      if (classer) {
        const s = vol.section((zs[i] + zs[i + 1]) / 2);
        const p = vol.point(s, -Math.PI / 2 + (2 * Math.PI * (j + 0.5)) / m);
        k = classer((zs[i] + zs[i + 1]) / 2, p.fx, p.fy);
      }
      lots[k].push(a, b, c, b, d, c);
    }
  }
  // Les deux bouts : un éventail (sommets à part, arête franche).
  for (const [i, sens] of [[0, -1], [n, 1]]) {
    const s = vol.section(zs[i]);
    const centre = pos.length / 3;
    pos.push(0, s.ym, zs[i]);
    for (let j = 0; j <= m; j++) pos.push(pos[(i * r + j) * 3], pos[(i * r + j) * 3 + 1], zs[i]);
    for (let j = 0; j < m; j++) {
      const p = centre + 1 + j;
      if (sens > 0) lots[0].push(centre, p, p + 1);
      else lots[0].push(centre, p + 1, p);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const idx = [];
  lots.forEach((l, k) => {
    if (!l.length) return;
    geo.addGroup(idx.length, l.length, k);
    idx.push(...l);
  });
  geo.setIndex(idx);
  geo.computeVertexNormals();
  if (degrade) {
    const p = geo.attributes.position;
    const c = [];
    for (let i = 0; i < p.count; i++) {
      const v = degrade.sombre + (1 - degrade.sombre) * lisse(p.getY(i), degrade.bas, degrade.haut);
      c.push(v, v, v);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  }
  return geo;
}

// Une pièce posée sur une surface : f(u, v) → point de la surface (u, v ∈ [0, 1]).
// Elle est décollée de `ecart` vers l'extérieur ; `bombe(u, v)` ajoute un relief.
function piece(f, { nu = 8, nv = 8, ecart = 0.005, bombe = null, centre = V(0, 0.4, 0) } = {}) {
  const pos = [];
  const uv = [];
  const idx = [];
  const e = 1e-3;
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const v = j / nv;
      const p = f(u, v);
      const du = f(Math.min(1, u + e), v).sub(f(Math.max(0, u - e), v));
      const dv = f(u, Math.min(1, v + e)).sub(f(u, Math.max(0, v - e)));
      const nrm = du.cross(dv).normalize();
      const ref = V(0, centre.y, THREE.MathUtils.clamp(p.z, centre.z - 0.6, centre.z + 0.6));
      if (nrm.dot(p.clone().sub(ref)) < 0) nrm.negate();
      if (!Number.isFinite(nrm.x)) nrm.set(0, 1, 0);
      p.addScaledVector(nrm, ecart + (bombe ? bombe(u, v) : 0));
      pos.push(p.x, p.y, p.z);
      uv.push(u, v);
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i;
        idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Une ellipse (cx, cy, rx, ry) posée sur un bout (avant ou arrière) du volume.
function surBout(vol, cx, cy, rx, ry, sens, opts = {}) {
  return piece((u, v) => {
    const a = u * Math.PI * 2;
    return vol.bout(cx + rx * v * Math.cos(a), cy + ry * v * Math.sin(a), sens);
  }, { nu: 20, nv: 4, ...opts });
}
// Un rectangle (x0..x1, y0..y1) posé sur un bout.
function rectBout(vol, x0, x1, y0, y1, sens, opts = {}) {
  if (sens < 0) [x0, x1] = [x1, x0];
  return piece((u, v) => vol.bout(lerp(x0, x1, u), lerp(y0, y1, v), sens), { nu: 10, nv: 3, ...opts });
}
// Une bande sur le dessus, de za à zb, centrée en x(z), large de l.
function bandeToit(vol, za, zb, x, l, opts = {}) {
  const fx = typeof x === "function" ? x : () => x;
  return piece((u, v) => {
    const z = lerp(za, zb, v);
    return vol.toit(z, fx(z) + (u - 0.5) * l);
  }, { nu: 2, nv: 24, ...opts });
}
// Une bande sur le flanc sx, de za à zb, entre y0(z) et y1(z).
function bandeFlanc(vol, za, zb, y0, y1, sx, opts = {}) {
  const f0 = typeof y0 === "function" ? y0 : () => y0;
  const f1 = typeof y1 === "function" ? y1 : () => y1;
  return piece((u, v) => {
    const z = lerp(za, zb, u);
    return vol.flanc(z, lerp(f0(z), f1(z), v), sx);
  }, { nu: 24, nv: 2, ...opts });
}

// L'habitacle : peint (0), vitré (1) ou noir (2) selon la place de la facette.
function classeur({ toit, cote, lunette = null, lunetteFx = 0.75, montants = [], sR = 0.72, bordA = 0.1 }) {
  return (z, fx, fy) => {
    if (fy <= 0.06) return 0;
    if (fy >= sR) {
      if (z >= toit[0] && z <= toit[1]) return 0;
      if (z > toit[1]) return 1;
      if (lunette && z >= lunette[0] && Math.abs(fx) <= lunetteFx) return 1;
      return 0;
    }
    if (fy > sR - bordA) return 0;
    if (z < cote[0] || z > cote[1]) return 0;
    for (const [a, b] of montants) if (z >= a && z <= b) return 0;
    return 1;
  };
}

// Une jante percée de `nb` trous en goutte (ou ronds), extrudée, axe sur x.
const cacheJantes = new Map();
function jante({ nb = 5, r0 = 0.36, r1 = 0.84, da = 0.42, ronds = false, rayon = ROUE * 0.64, epaisseur = 0.03 }) {
  const cle = JSON.stringify(arguments[0]);
  if (cacheJantes.has(cle)) return cacheJantes.get(cle);
  const r = rayon;
  const forme = new THREE.Shape();
  forme.absarc(0, 0, r, 0, Math.PI * 2, false);
  for (let k = 0; k < nb; k++) {
    const a = (k / nb) * Math.PI * 2 + Math.PI / nb;
    const trou = new THREE.Path();
    if (ronds) {
      const rr = r * (r1 - r0) / 2;
      const rc = r * (r0 + r1) / 2;
      trou.absarc(Math.cos(a) * rc, Math.sin(a) * rc, rr, 0, Math.PI * 2, true);
    } else {
      const a0 = r * r0;
      const a1 = r * r1;
      trou.moveTo(Math.cos(a - da * 0.55) * a0, Math.sin(a - da * 0.55) * a0);
      trou.lineTo(Math.cos(a - da) * a1, Math.sin(a - da) * a1);
      trou.absarc(0, 0, a1, a - da, a + da, false);
      trou.lineTo(Math.cos(a + da * 0.55) * a0, Math.sin(a + da * 0.55) * a0);
      trou.absarc(0, 0, a0, a + da * 0.55, a - da * 0.55, true);
    }
    forme.holes.push(trou);
  }
  const geo = new THREE.ExtrudeGeometry(forme, { depth: epaisseur, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1, curveSegments: 6 });
  geo.rotateY(Math.PI / 2);
  cacheJantes.set(cle, geo);
  return geo;
}

// ——— Les trois modèles, en mètres réels ————————————————————————————————
// Tout est décrit à la vraie taille (cotes d'origine), puis réduit d'une même
// échelle : les trois gardent leurs proportions entre elles (la citadine est
// plus petite que les deux autres, comme en vrai).
export const ECHELLE = 0.6;
// Dans le jeu : un peu plus petites, pour rester faciles à conduire.
export const ECHELLE_JEU = 0.55;
// La voiture du jeu : la maquette à l'échelle du jeu ; `leger` pour les
// voitures des autres (maillage plus grossier).
// `garee` : sans personne au volant (la voiture devant la maison).
export function construireVoiture(modele, { leger = false, garee = false } = {}) {
  return construireMaquette(MAQUETTES[modele] ? modele : "citadine", { echelle: ECHELLE_JEU, detail: leger || garee ? 0.55 : 0.8, avecPilote: !garee });
}

export const MAQUETTES = {
  // Palier 1 : la citadine monospace des années 90 (3,43 × 1,63 × 1,42 m,
  // empattement 2,35 m) : capot très plongeant, gros pare-brise couché, toit
  // plat, hayon presque vertical, yeux ronds sur le bord du capot.
  citadine: {
    nom: "Citadine 93", L: 3.38, W: 1.63, couleur: 0x2c74d8,
    av: { z: 1.12, r: 0.285, voie: 0.7, pneu: 0.155 },
    ar: { z: -1.23, r: 0.285, voie: 0.69, pneu: 0.155 },
    garde: 0.05, xArche: 0.58,
    caisse: [
      { z: -1.69, w: 0.64, yb: 0.4, ym: 0.58, yt: 0.86 },
      { z: -1.665, w: 0.73, yb: 0.33, ym: 0.58, yt: 0.93 },
      { z: -1.55, w: 0.785, yb: 0.27, ym: 0.57, yt: 0.96 },
      { z: -1.1, w: 0.805, yb: 0.2, ym: 0.56, yt: 0.95 },
      { z: 0, w: 0.815, yb: 0.19, ym: 0.55, yt: 0.92 },
      { z: 0.82, w: 0.815, yb: 0.19, ym: 0.54, yt: 1.03 },
      { z: 1.13, w: 0.81, yb: 0.2, ym: 0.53, yt: 0.95 },
      { z: 1.44, w: 0.79, yb: 0.2, ym: 0.5, yt: 0.8 },
      { z: 1.59, w: 0.75, yb: 0.2, ym: 0.47, yt: 0.7 },
      { z: 1.665, w: 0.68, yb: 0.22, ym: 0.44, yt: 0.6 },
      { z: 1.69, w: 0.58, yb: 0.3, ym: 0.43, yt: 0.52 },
    ],
    nb: 3, nt: 2.3, wt: 0.78,
    cabine: [
      { z: 0.86, w: 0.66, yt: 1.03 },
      { z: 0.78, w: 0.69, yt: 1.1 },
      { z: 0.43, w: 0.7, yt: 1.28 },
      { z: 0.2, w: 0.7, yt: 1.37 },
      { z: 0.0, w: 0.7, yt: 1.405 },
      { z: -0.6, w: 0.7, yt: 1.415 },
      { z: -1.3, w: 0.69, yt: 1.39 },
      { z: -1.42, w: 0.68, yt: 1.29 },
      { z: -1.53, w: 0.665, yt: 1.13 },
      { z: -1.62, w: 0.64, yt: 0.96 },
      { z: -1.66, w: 0.6, yt: 0.9 },
    ],
    ceinture: 0.88, ntc: 3.2, wtc: 0.8,
    vitres: { toit: [-1.33, 0.06], cote: [-1.3, 0.76], lunette: [-1.7, -1.4], lunetteFx: 0.82, montants: [[-0.5, -0.43]], sR: 0.84 },
    jante: { couleur: 0xc9ced4, nb: 8, r0: 0.34, r1: 0.86, da: 0.2 },
    pilote: { z: -0.2, y: 0.36 },
  },
  // Palier 2 : le fastback américain de 1968 (4,61 × 1,80 × 1,30 m,
  // empattement 2,74 m) : long capot plat, face verticale à calandre en creux,
  // pavillon fuyant jusqu'à la poupe relevée, ouïes sur les montants arrière.
  berline: {
    nom: "Fastback 68", L: 4.55, W: 1.8, couleur: 0x1f4a35,
    av: { z: 1.355, r: 0.335, voie: 0.735, pneu: 0.19 },
    ar: { z: -1.388, r: 0.335, voie: 0.735, pneu: 0.19 },
    garde: 0.035, xArche: 0.6,
    caisse: [
      { z: -2.37, w: 0.8, yb: 0.36, ym: 0.72, yt: 0.86 },
      { z: -2.34, w: 0.86, yb: 0.3, ym: 0.74, yt: 0.92 },
      { z: -2.1, w: 0.89, yb: 0.22, ym: 0.76, yt: 0.935 },
      { z: -1.39, w: 0.905, yb: 0.21, ym: 0.76, yt: 0.93 },
      { z: 0, w: 0.895, yb: 0.21, ym: 0.74, yt: 0.92 },
      { z: 0.56, w: 0.9, yb: 0.21, ym: 0.75, yt: 0.97 },
      { z: 1.36, w: 0.9, yb: 0.22, ym: 0.75, yt: 0.96, bosse: 0.02 },
      { z: 1.95, w: 0.89, yb: 0.24, ym: 0.74, yt: 0.935, bosse: 0.02 },
      { z: 2.12, w: 0.86, yb: 0.3, ym: 0.72, yt: 0.89 },
      { z: 2.18, w: 0.8, yb: 0.4, ym: 0.68, yt: 0.83 },
    ],
    nb: 4.5, nt: 5, wt: 0.94,
    cabine: [
      { z: 0.6, w: 0.8, yt: 0.97 },
      { z: 0.42, w: 0.81, yt: 1.05 },
      { z: 0.28, w: 0.8, yt: 1.176 },
      { z: 0.14, w: 0.795, yt: 1.28 },
      { z: -0.07, w: 0.79, yt: 1.326 },
      { z: -0.42, w: 0.78, yt: 1.333 },
      { z: -0.77, w: 0.77, yt: 1.3 },
      { z: -1.12, w: 0.75, yt: 1.245 },
      { z: -1.47, w: 0.73, yt: 1.14 },
      { z: -1.81, w: 0.69, yt: 1.02 },
      { z: -2.12, w: 0.62, yt: 0.955 },
      { z: -2.2, w: 0.55, yt: 0.93 },
    ],
    ceinture: 0.86, ntc: 4, wtc: 0.84,
    vitres: { toit: [-0.5, 0.15], cote: [-0.78, 0.4], lunette: [-2.05, -0.6], lunetteFx: 0.6, montants: [], sR: 0.74 },
    jante: { couleur: 0xd8dde2, nb: 5, r0: 0.3, r1: 0.86, da: 0.46 },
    pilote: { z: -0.3, y: 0.3 },
  },
  // Palier 3 : la GT de piste à moteur arrière (4,57 × 1,90 × 1,32 m,
  // empattement 2,46 m) : nez bas, ailes avant en bosse avec les phares ronds
  // dessus, pavillon en arc jusqu'à la poupe, hanches larges, aileron géant.
  sportive: {
    nom: "GT Piste", L: 4.52, W: 1.9, couleur: 0xf1f1ee, noir: 0x16181b, roues: 0xc8202a,
    av: { z: 1.296, r: 0.34, voie: 0.8, pneu: 0.275 },
    ar: { z: -1.161, r: 0.36, voie: 0.78, pneu: 0.335 },
    garde: 0.035, xArche: 0.58,
    caisse: [
      { z: -2.278, w: 0.86, yb: 0.28, ym: 0.6, yt: 0.82, wt: 0.92 },
      { z: -2.25, w: 0.92, yb: 0.18, ym: 0.62, yt: 0.88, wt: 0.92 },
      { z: -2.05, w: 0.945, yb: 0.15, ym: 0.66, yt: 0.95, wt: 0.88 },
      { z: -1.7, w: 0.95, yb: 0.15, ym: 0.66, yt: 0.98 },
      { z: -1.16, w: 0.955, yb: 0.15, ym: 0.65, yt: 0.96 },
      { z: -0.5, w: 0.9, yb: 0.16, ym: 0.62, yt: 0.92 },
      { z: 0.3, w: 0.9, yb: 0.16, ym: 0.6, yt: 0.92 },
      { z: 0.85, w: 0.93, yb: 0.15, ym: 0.6, yt: 0.95, bosse: 0.1 },
      { z: 1.1, w: 0.94, yb: 0.15, ym: 0.6, yt: 0.9, bosse: 0.16 },
      { z: 1.42, w: 0.94, yb: 0.15, ym: 0.58, yt: 0.86, bosse: 0.17 },
      { z: 1.72, w: 0.93, yb: 0.15, ym: 0.55, yt: 0.76, bosse: 0.14 },
      { z: 1.93, w: 0.9, yb: 0.15, ym: 0.5, yt: 0.66, bosse: 0.12 },
      { z: 2.1, w: 0.89, yb: 0.15, ym: 0.45, yt: 0.62, bosse: 0.09 },
      { z: 2.2, w: 0.84, yb: 0.16, ym: 0.42, yt: 0.58, bosse: 0.05 },
      { z: 2.24, w: 0.76, yb: 0.2, ym: 0.4, yt: 0.53 },
      { z: 2.258, w: 0.66, yb: 0.26, ym: 0.4, yt: 0.49 },
    ],
    nb: 3.4, nt: 2.8, wt: 0.82,
    cabine: [
      { z: 0.88, w: 0.72, yt: 0.98 },
      { z: 0.75, w: 0.73, yt: 1.04 },
      { z: 0.6, w: 0.73, yt: 1.11 },
      { z: 0.5, w: 0.73, yt: 1.16 },
      { z: 0.3, w: 0.725, yt: 1.25 },
      { z: 0.1, w: 0.72, yt: 1.33 },
      { z: -0.1, w: 0.715, yt: 1.375 },
      { z: -0.4, w: 0.71, yt: 1.39 },
      { z: -0.75, w: 0.7, yt: 1.365 },
      { z: -1.0, w: 0.69, yt: 1.295 },
      { z: -1.24, w: 0.67, yt: 1.225 },
      { z: -1.44, w: 0.65, yt: 1.157 },
      { z: -1.64, w: 0.63, yt: 1.09 },
      { z: -1.85, w: 0.6, yt: 1.03 },
      { z: -2.05, w: 0.56, yt: 0.98 },
      { z: -2.2, w: 0.48, yt: 0.93 },
    ],
    ceinture: 0.91, ntc: 2.8, wtc: 0.8,
    vitres: { toit: [-0.85, 0.1], cote: [-1.1, 0.55], lunette: [-1.45, -0.85], lunetteFx: 0.6, montants: [[-0.52, -0.44]], sR: 0.64 },
    jante: { couleur: 0xc8202a, nb: 10, r0: 0.3, r1: 0.9, da: 0.2, ecrou: 0x15171a },
    etrier: 0xf2c230,
    pilote: { z: -0.4, y: 0.24 },
  },
};

const disqueNumero = (n, fond = "#fff") => toile(64, 64, (c) => {
  c.fillStyle = fond;
  c.beginPath();
  c.arc(32, 32, 30, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#1b1d22";
  c.font = "bold 40px system-ui, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(String(n), 32, 35);
});

const textePlaque = () => toile(128, 32, (c, l, h) => {
  c.fillStyle = "#f4f1e6";
  c.fillRect(0, 0, l, h);
  c.strokeStyle = "#1b1d22";
  c.lineWidth = 3;
  c.strokeRect(2, 2, l - 4, h - 4);
  c.fillStyle = "#1b1d22";
  c.font = "bold 20px system-ui, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("MONEY·G", l / 2, h / 2 + 1);
});

// Des lamelles (ouïes) : des traits sombres, horizontaux ou verticaux.
const lamelles = (n = 6, vertical = false, fond = "#2a2d33") => toile(64, 64, (c, l, h) => {
  c.fillStyle = fond;
  c.fillRect(0, 0, l, h);
  c.fillStyle = "#050607";
  for (let k = 0; k < n; k++) {
    if (vertical) c.fillRect((k + 0.25) * (l / n), 0, (l / n) * 0.5, h);
    else c.fillRect(0, (k + 0.25) * (h / n), l, (h / n) * 0.5);
  }
});

// Une grille en losanges (calandre des années 60).
const grilleLosanges = () => {
  const t = toile(64, 32, (c, l, h) => {
    c.fillStyle = "#08090b";
    c.fillRect(0, 0, l, h);
    c.strokeStyle = "#8d949c";
    c.lineWidth = 2;
    for (let x = -h; x < l + h; x += 8) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + h, h);
      c.moveTo(x + h, 0);
      c.lineTo(x, h);
      c.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 1);
  return t;
};

export function construireMaquette(modele, { echelle = ECHELLE, detail = 1, avecPilote = true } = {}) {
  const fin = (k) => 2 * Math.max(8, Math.round((k * detail) / 2));
  const b = MAQUETTES[modele] ?? MAQUETTES.citadine;
  const g = new THREE.Group();
  const corps = new THREE.Group();
  corps.scale.setScalar(echelle);
  g.add(corps);
  const { L, W } = b;
  const z0 = Math.min(...b.caisse.map((k) => k.z));
  const z1 = Math.max(...b.caisse.map((k) => k.z));

  const vernis = (c) => {
    const m = peintureVernie(c, { rugosite: 0.26, metal: 0.25 });
    m.side = THREE.DoubleSide;
    return m;
  };
  const peinture = vernis(b.couleur);
  const peintureVolume = vernis(b.couleur);
  peintureVolume.vertexColors = true;
  const verre = refleter(new THREE.MeshStandardMaterial({
    color: 0x0b1620, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.72, depthWrite: false,
  }), 1);
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, side: THREE.DoubleSide, ...o });
  const noir = mat(0x17191d, { roughness: 0.55 });
  const noirMat = mat(0x0b0c0e, { roughness: 0.92 });
  const gris = mat(0x4f545b, { roughness: 0.8 });
  const chrome = refleter(mat(0xf0f3f6, { roughness: 0.1, metalness: 1 }), 1.5);
  const blanc = mat(0xf6f4ee, { roughness: 0.4 });
  const phare = mat(0xfff6d8, { emissive: 0xffe9a8, emissiveIntensity: 0.4 });
  const feu = mat(0x6a0f0f, { emissive: 0xff2a1f, emissiveIntensity: 0.3 });
  const orange = mat(0xffa020, { emissive: 0xff8a00, emissiveIntensity: 0.25 });
  const optique = refleter(mat(0xdfe8ee, { roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.5 }), 1.5);
  const pneu = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.92 });
  const matPlaque = mat(0xffffff, { map: textePlaque(), roughness: 0.5 });

  const ajouter = (geo, m, ordre = 0) => {
    const o = new THREE.Mesh(geo, m);
    if (ordre) o.renderOrder = ordre;
    corps.add(o);
    return o;
  };
  const reperesFeux = [];
  const repere = (x, y, z) => {
    const r = new THREE.Object3D();
    r.position.set(x, y, z);
    reperesFeux.push(r);
    corps.add(r);
  };

  // La caisse et l'habitacle.
  const arches = [b.av, b.ar].map((e) => ({ z: e.z, y: e.r, r: e.r + b.garde }));
  const caisse = volume(b.caisse.map((c) => ({ nb: b.nb, nt: b.nt, wt: b.wt, ...c })), { arches, xArche: b.xArche });
  ajouter(mailler(caisse, { n: fin(120), m: fin(52), degrade: { bas: 0.25, haut: 0.62, sombre: 0.5 } }), peintureVolume);
  const yc = b.ceinture;
  const cabine = volume(b.cabine.map((c) => ({ yb: yc - 0.1, ym: yc - 0.07, nb: 2, nt: b.ntc, wt: b.wtc, ...c })));
  const matsCabine = [peinture, verre, noir];
  ajouter(mailler(cabine, { n: fin(80), m: fin(48), classer: classeur(b.vitres) }), matsCabine, 1);
  // Joint noir sous les vitres latérales.
  for (const sx of [-1, 1]) ajouter(bandeFlanc(cabine, b.vitres.cote[0], b.vitres.cote[1] - 0.18, yc - 0.035, yc + 0.0, sx, { ecart: 0.004 }), noir);

  // Dedans : tableau de bord, volant, pilote.
  const P = b.pilote;
  const tableau = new THREE.Mesh(new THREE.BoxGeometry(W * 0.6, 0.12, 0.25), noirMat);
  tableau.position.set(0, yc + 0.02, P.z + 0.8);
  const volant = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 6, 20), noir);
  volant.position.set(0.36, yc + 0.02, P.z + 0.6);
  volant.rotation.x = -1.0;
  corps.add(tableau, volant);
  const qui = pilote({
    hanche: V(0.1, 0, 0), epaule: V(0.17, 0.42, -0.04), tete: V(0, 0.6, -0.02),
    coude: V(0.2, 0.2, 0.22), main: V(0.12, 0.2, 0.52), genou: V(0.12, 0.14, 0.48), pied: V(0.1, -0.1, 0.75),
    combi: 0x24272e, accent: b.couleur, casque: 0xf6f4ee,
  });
  qui.scale.setScalar(1.1);
  qui.position.set(0.36, P.y, P.z);
  qui.visible = avecPilote;
  corps.add(qui);

  const ctx = { b, corps, caisse, cabine, ajouter, repere, z0, z1, yc, W, peinture, verre, noir, noirMat, gris, chrome, blanc, phare, feu, orange, optique, matPlaque, mat, vernis };
  DETAILS[modele]?.(ctx);

  // Roues : pneu, jante du modèle, écrou, disque, étrier ; à la vraie taille.
  const j = b.jante;
  const matJante = refleter(new THREE.MeshStandardMaterial({ color: j.couleur, roughness: modele === "citadine" ? 0.35 : modele === "berline" ? 0.1 : 0.3, metalness: modele === "citadine" ? 0.55 : modele === "berline" ? 1 : 0.6 }), modele === "berline" ? 1.5 : 1.1);
  const geoJante = jante({ nb: j.nb, r0: j.r0, r1: j.r1, da: j.da });
  const geoFond = new THREE.CircleGeometry(ROUE * 0.62, 18).rotateY(Math.PI / 2);
  const geoEcrou = new THREE.CylinderGeometry(ROUE * 0.13, ROUE * 0.15, 0.05, j.ecrou ? 6 : 16).rotateZ(Math.PI / 2);
  const geoDisque = new THREE.CylinderGeometry(ROUE * 0.52, ROUE * 0.52, 0.012, 24).rotateZ(Math.PI / 2);
  const geoRebord = new THREE.TorusGeometry(ROUE * 0.63, 0.012, 5, 24).rotateY(Math.PI / 2);
  const matEcrou = j.ecrou ? refleter(new THREE.MeshStandardMaterial({ color: j.ecrou, roughness: 0.3, metalness: 0.8 }), 1) : chrome;
  const acier = refleter(new THREE.MeshStandardMaterial({ color: 0xa9aeb5, roughness: 0.35, metalness: 0.85 }), 1);
  const matEtrier = new THREE.MeshStandardMaterial({ color: b.etrier ?? 0x3a3d43, roughness: 0.4 });
  const roues = [];
  const pivots = [];
  const essieux = [];
  for (const [e, avant] of [[b.av, true], [b.ar, false]]) {
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * e.voie, e.r, e.z);
      // Les pièces de roue sont dessinées pour une roue de rayon ROUE et de
      // 0,22 de large : on les met à la taille du modèle.
      const taille = new THREE.Group();
      taille.scale.set(e.pneu / 0.22, e.r / ROUE, e.r / ROUE);
      const roue = new THREE.Group();
      const jn = new THREE.Mesh(geoJante, matJante);
      jn.position.x = sx > 0 ? 0.045 : -0.075;
      const ecrou = new THREE.Mesh(geoEcrou, matEcrou);
      ecrou.position.x = sx * 0.075;
      const rebord = new THREE.Mesh(geoRebord, modele === "citadine" ? matJante : chrome);
      rebord.position.x = sx * 0.07;
      roue.add(new THREE.Mesh(pneuRond(), pneu), new THREE.Mesh(geoFond, noirMat), jn, ecrou, rebord);
      // r, l : la roue dans le monde ; rFlou, lFlou : dans le repère de ses pièces.
      roue.userData = { r: e.r * echelle, l: e.pneu * echelle * 0.5, rFlou: ROUE, lFlou: 0.11 };
      const disque = new THREE.Mesh(geoDisque, acier);
      disque.position.x = sx * 0.025;
      taille.add(disque);
      if (b.etrier) {
        const etrier = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.07), matEtrier);
        etrier.position.set(sx * 0.02, ROUE * 0.32, (avant ? -1 : 1) * ROUE * 0.25);
        taille.add(etrier);
      }
      taille.add(roue);
      pivot.add(taille);
      corps.add(pivot);
      roues.push(roue);
      pivot.userData.y0 = e.r;
      pivot.userData.k = echelle;
      essieux.push(pivot);
      if (avant) pivots.push(pivot);
    }
  }
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  g.userData = {
    roues, pivots, essieux, phare, feu, reperesFeux, pilote: qui.userData,
    longueur: L * echelle, largeur: W * echelle, essieu: ((b.av.z - b.ar.z) / 2) * echelle,
    couleur: b.couleur, ombre: [W * echelle + 0.25, L * echelle + 0.35],
    camera: { distance: 4.4 + L * echelle * 0.3, hauteur: 1.75 + W * echelle * 0.15 },
  };
  return g;
}

// Un objet posé sur un bout (avant ou arrière), tourné selon la surface.
function poserSurBout(vol, objet, x, y, sens, ecart = 0.004) {
  const p = vol.bout(x, y, sens);
  const e = 0.02;
  const n = vol.bout(x + e, y, sens).sub(p).cross(vol.bout(x, y + e, sens).sub(p)).normalize();
  if (n.z * sens < 0) n.negate();
  objet.position.copy(p).addScaledVector(n, ecart);
  objet.quaternion.setFromUnitVectors(V(0, 0, 1), n);
  return objet;
}
// Un rétroviseur : coque ronde sur un pied.
function retroviseur(ctx, z, y, mCoque, mPied = ctx.noir) {
  for (const sx of [-1, 1]) {
    const p = ctx.cabine.flanc(z, y, sx);
    const coque = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), mCoque);
    coque.scale.set(1.5, 0.85, 0.6);
    coque.position.set(p.x + sx * 0.15, y + 0.06, z);
    const pied = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.05), mPied);
    pied.position.set(p.x + sx * 0.06, y + 0.03, z);
    ctx.corps.add(coque, pied);
  }
}

const DETAILS = {
  citadine(c) {
    const { caisse, cabine, ajouter, repere, z0, mat, gris, noir, noirMat, phare, orange, feu, matPlaque, blanc, chrome, corps } = c;
    // Les yeux : deux phares ronds sur le bord du capot, le clignotant orange dessous.
    for (const sx of [-1, 1]) {
      const oeil = new THREE.Group();
      const cercle = new THREE.Mesh(new THREE.TorusGeometry(1, 0.1, 6, 32), gris);
      cercle.scale.set(0.135, 0.105, 0.08);
      const verreOeil = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), phare);
      verreOeil.scale.set(0.13, 0.1, 0.045);
      const reflecteur = new THREE.Mesh(new THREE.CircleGeometry(0.05, 18), mat(0xdfe3e8, { metalness: 0.9, roughness: 0.2 }));
      reflecteur.position.z = 0.03;
      oeil.add(cercle, verreOeil, reflecteur);
      corps.add(poserSurBout(caisse, oeil, sx * 0.47, 0.71, 1, 0.01));
      const clig = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), orange);
      clig.scale.set(0.12, 0.035, 0.02);
      corps.add(poserSurBout(caisse, clig, sx * 0.47, 0.58, 1, 0.008));
    }
    // Les trois naseaux sur le capot (côté droit).
    for (let k = 0; k < 3; k++) ajouter(bandeToit(caisse, 1.36, 1.46, -0.42 + k * 0.07, 0.035, { ecart: 0.004, nu: 1, nv: 4 }), noirMat);
    // Les boucliers gris : de vrais volumes en plastique qui enveloppent les coins.
    const arches = [c.b.av, c.b.ar].map((e) => ({ z: e.z, y: e.r, r: e.r + c.b.garde }));
    const bouclier = (cles) => volume(cles.map((k) => ({ nb: 4, nt: 4, wt: 0.95, yb: 0.18, ym: 0.36, yt: 0.52, ...k })), { arches, xArche: c.b.xArche });
    const avant = bouclier([
      { z: 1.42, w: 0.815 },
      { z: 1.6, w: 0.79 },
      { z: 1.68, w: 0.73 },
      { z: 1.715, w: 0.63, yb: 0.2, yt: 0.5 },
      { z: 1.728, w: 0.5, yb: 0.24, yt: 0.46 },
    ]);
    const arriere = bouclier([
      { z: -1.73, w: 0.5, yb: 0.31, ym: 0.44, yt: 0.57 },
      { z: -1.715, w: 0.66, yb: 0.28, ym: 0.44, yt: 0.6 },
      { z: -1.68, w: 0.76, yb: 0.27, ym: 0.44, yt: 0.6 },
      { z: -1.56, w: 0.815, yb: 0.26, ym: 0.43, yt: 0.6 },
      { z: -1.46, w: 0.82, yb: 0.25, ym: 0.42, yt: 0.6 },
    ]);
    ajouter(mailler(avant, { n: 24, m: 40 }), gris);
    ajouter(mailler(arriere, { n: 24, m: 40 }), gris);
    // Fente de calandre, entrée basse et plaque, sur le bouclier avant.
    ajouter(rectBout(avant, -0.42, 0.42, 0.44, 0.49, 1, { ecart: 0.006, nu: 12 }), noirMat);
    ajouter(rectBout(avant, -0.45, 0.45, 0.24, 0.3, 1, { ecart: 0.006, nu: 12 }), noirMat);
    ajouter(rectBout(avant, -0.26, 0.26, 0.33, 0.42, 1, { ecart: 0.01 }), matPlaque);
    ajouter(rectBout(arriere, -0.26, 0.26, 0.45, 0.55, -1, { ecart: 0.01 }), matPlaque);
    for (const sx of [-1, 1]) {
      ajouter(rectBout(caisse, sx * 0.33, sx * 0.57, 0.605, 0.79, -1, { ecart: 0.014, nu: 8, nv: 4 }), feu);
      ajouter(rectBout(caisse, sx * 0.33, sx * 0.45, 0.605, 0.68, -1, { ecart: 0.018 }), orange);
      repere(sx * 0.5, 0.72, z0 - 0.02);
    }
    // Feu stop en haut du hayon.
    ajouter(rectBout(cabine, -0.16, 0.16, 1.33, 1.36, -1, { ecart: 0.008 }), feu);
    // Flancs : jonc de protection noir, boucliers gris qui débordent sur les côtés.
    for (const sx of [-1, 1]) {
      ajouter(bandeFlanc(caisse, -0.78, 0.66, 0.47, 0.53, sx, { ecart: 0.006 }), noir);
      ajouter(bandeFlanc(caisse, -0.8, 0.8, 0.19, 0.27, sx, { ecart: 0.006 }), noirMat);
      // Poignée de porte et trappe à carburant.
      const p = caisse.flanc(-0.32, 0.76, sx);
      const poignee = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.14), noir);
      poignee.position.set(p.x + sx * 0.01, p.y, p.z);
      corps.add(poignee);
    }
    // Toit ouvrant en toile, noir, du pare-brise à l'arrière.
    ajouter(bandeToit(cabine, -1.2, -0.02, 0, 0.98, { ecart: 0.006, nu: 8, nv: 20 }), mat(0x1c1e22, { roughness: 0.95 }));
    retroviseur(c, 0.66, 0.96, noir);
  },

  berline(c) {
    const { caisse, cabine, ajouter, repere, z0, z1, mat, noir, noirMat, chrome, phare, feu, orange, matPlaque, corps, peinture } = c;
    // Face : calandre en creux à grille en losanges, entourage chromé, phares ronds dans les ailes.
    // La face : un grand trou noir, la grille en losanges au fond, un entourage chromé.
    ajouter(rectBout(caisse, -0.62, 0.62, 0.46, 0.8, 1, { ecart: 0.004, nu: 18 }), noirMat);
    ajouter(rectBout(caisse, -0.5, 0.5, 0.5, 0.76, 1, { ecart: 0.006, nu: 16 }), mat(0xffffff, { map: grilleLosanges(), roughness: 0.5, metalness: 0.4 }));
    ajouter(rectBout(caisse, -0.52, 0.52, 0.76, 0.78, 1, { ecart: 0.01, nu: 16 }), chrome);
    ajouter(rectBout(caisse, -0.52, 0.52, 0.48, 0.5, 1, { ecart: 0.01, nu: 16 }), chrome);
    ajouter(rectBout(caisse, -0.16, 0.16, 0.6, 0.66, 1, { ecart: 0.012 }), chrome);
    for (const sx of [-1, 1]) {
      const ph = new THREE.Group();
      const cercle = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 8, 28), chrome);
      const verreP = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), phare);
      verreP.scale.z = 0.35;
      ph.add(cercle, verreP);
      corps.add(poserSurBout(caisse, ph, sx * 0.71, 0.64, 1, 0.012));
      // Antibrouillard rond dans la calandre, clignotant sous le pare-chocs.
      const ab = new THREE.Mesh(new THREE.CircleGeometry(0.05, 18), phare);
      corps.add(poserSurBout(caisse, ab, sx * 0.4, 0.63, 1, 0.014));
      const cl = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.04), orange);
      corps.add(poserSurBout(caisse, cl, sx * 0.55, 0.33, 1, 0.01));
    }
    // Pare-chocs chromés en lame, qui tournent sur les coins.
    for (const sens of [1, -1]) {
      ajouter(rectBout(caisse, -0.86, 0.86, 0.4, 0.48, sens, { ecart: 0.035, nu: 28, nv: 3, bombe: (u, v) => 0.015 * Math.sin(v * Math.PI) }), chrome);
    }
    ajouter(rectBout(caisse, -0.27, 0.27, 0.28, 0.37, 1, { ecart: 0.012 }), matPlaque);
    // Capot : deux écopes basses vers l'avant.
    for (const sx of [-1, 1]) {
      ajouter(bandeToit(caisse, 1.55, 1.85, sx * 0.3, 0.2, { ecart: 0.012, nu: 3, nv: 6, bombe: (u, v) => 0.02 * Math.sin(u * Math.PI) * lisse(v, 0, 0.6) }), peinture);
      ajouter(piece((u, v) => caisse.toit(1.85, sx * 0.3 + (u - 0.5) * 0.17).add(V(0, 0.01 + v * 0.018, 0.002)), { nu: 2, nv: 2, ecart: 0 }), noirMat);
    }
    // Arrière : panneau noir en creux cerclé de chrome, trois feux verticaux de chaque côté,
    // bouchon d'essence rond au milieu, becquet de poupe relevé.
    ajouter(rectBout(caisse, -0.78, 0.78, 0.81, 0.825, -1, { ecart: 0.008, nu: 18 }), chrome);
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const x = sx * (0.5 + k * 0.095);
        ajouter(rectBout(caisse, x - 0.035, x + 0.035, 0.57, 0.78, -1, { ecart: 0.01 }), chrome);
        ajouter(rectBout(caisse, x - 0.028, x + 0.028, 0.58, 0.77, -1, { ecart: 0.014 }), feu);
      }
      repere(sx * 0.6, 0.68, z0 - 0.02);
    }
    const bouchon = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 24).rotateX(Math.PI / 2), chrome);
    corps.add(poserSurBout(caisse, bouchon, 0, 0.68, -1, 0.02));
    ajouter(rectBout(caisse, -0.27, 0.27, 0.27, 0.37, -1, { ecart: 0.012 }), matPlaque);
    // Quatre sorties d'échappement sous la poupe.
    for (const sx of [-1, 1]) {
      for (const dx of [0, 0.11]) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.2, 14, 1, true).rotateX(Math.PI / 2), chrome);
        pot.position.set(sx * (0.36 + dx), 0.22, z0 + 0.04);
        corps.add(pot);
      }
    }
    // Flancs : l'écope en creux devant la roue arrière (la « sculpture » qui
    // part de la porte), baguette chromée de bas de caisse, ouïes sur le montant arrière.
    const ombre = mat(new THREE.Color(c.b.couleur).multiplyScalar(0.45), { roughness: 0.3 });
    const ouies = mat(0xffffff, { map: lamelles(6, true, "#1a1c20"), roughness: 0.6 });
    for (const sx of [-1, 1]) {
      // La nervure qui court le long du flanc, et le creux qui mène à l'écope.
      ajouter(bandeFlanc(caisse, -2.2, 2.05, 0.765, 0.78, sx, { ecart: 0.004 }), ombre);
      ajouter(bandeFlanc(caisse, -0.66, 0.3, (z) => 0.5 + Math.max(0, -z) * 0.08, (z) => 0.52 + Math.max(0, -z) * 0.12, sx, { ecart: 0.004 }), ombre);
      ajouter(bandeFlanc(caisse, -0.88, -0.66, 0.44, 0.68, sx, { ecart: 0.008 }), noirMat);
      ajouter(bandeFlanc(caisse, -0.89, -0.65, 0.68, 0.7, sx, { ecart: 0.012 }), chrome);
      ajouter(bandeFlanc(caisse, -0.89, -0.865, 0.44, 0.7, sx, { ecart: 0.012 }), chrome);
      ajouter(bandeFlanc(caisse, -0.98, 0.98, 0.2, 0.225, sx, { ecart: 0.006 }), chrome);
      ajouter(bandeFlanc(cabine, -0.98, -0.64, 0.95, 1.14, sx, { ecart: 0.006, nu: 8 }), ouies);
      // Poignée chromée.
      const p = caisse.flanc(-0.28, 0.78, sx);
      const poignee = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.035, 0.16), chrome);
      poignee.position.set(p.x + sx * 0.01, p.y, p.z);
      corps.add(poignee);
    }
    // Cadres chromés des vitres.
    for (const sx of [-1, 1]) ajouter(bandeFlanc(cabine, -0.58, 0.5, c.yc + 0.0, c.yc + 0.02, sx, { ecart: 0.006 }), chrome);
    retroviseur(c, 0.42, 0.95, chrome, chrome);
  },

  sportive(c) {
    const { b, caisse, cabine, ajouter, repere, z0, z1, mat, noir, noirMat, phare, feu, optique, matPlaque, corps, vernis, W } = c;
    const capotNoir = vernis(b.noir);
    // Capot et pavillon noirs (une bande large qui file du nez au moteur).
    ajouter(bandeToit(caisse, 1.0, 2.2, 0, 0.9, { ecart: 0.004, nu: 10, nv: 22 }), capotNoir);
    ajouter(bandeToit(cabine, -0.95, -0.02, 0, 1.0, { ecart: 0.004, nu: 10, nv: 18 }), capotNoir);
    // Les deux grandes ouïes du radiateur central, sur le capot.
    const events = mat(0xffffff, { map: lamelles(5), roughness: 0.8 });
    for (const sx of [-1, 1]) ajouter(bandeToit(caisse, 1.5, 1.86, sx * 0.2, 0.26, { ecart: 0.008, nu: 4, nv: 6 }), events);
    // Ouïes sur le dessus des ailes avant (au-dessus des roues).
    for (const sx of [-1, 1]) ajouter(bandeToit(caisse, 0.95, 1.35, sx * 0.72, 0.18, { ecart: 0.008, nu: 3, nv: 8 }), events);
    // Phares ronds sur le haut des ailes, quatre points lumineux dedans.
    for (const sx of [-1, 1]) {
      const p = caisse.toit(2.0, sx * 0.64);
      const ph = new THREE.Group();
      const coque = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.175, 0.06, 24, 1, true).rotateX(Math.PI / 2), c.peinture);
      const fond = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), noirMat);
      const anneau = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.014, 6, 28), phare);
      anneau.position.z = 0.02;
      ph.add(coque, fond, anneau);
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2;
        const point = new THREE.Mesh(new THREE.CircleGeometry(0.02, 10), phare);
        point.position.set(Math.cos(a) * 0.065, Math.sin(a) * 0.065, 0.022);
        ph.add(point);
      }
      const lentille = new THREE.Mesh(new THREE.SphereGeometry(0.175, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.25).rotateX(Math.PI / 2), optique);
      lentille.position.z = -0.045;
      lentille.renderOrder = 2;
      ph.add(lentille);
      ph.position.set(p.x, p.y - 0.04, p.z + 0.05);
      ph.rotation.x = -0.35;
      ph.scale.set(1.12, 0.85, 1);
      corps.add(ph);
    }
    // Bouclier avant : trois grandes bouches noires et une lame.
    ajouter(rectBout(caisse, -0.3, 0.3, 0.16, 0.36, 1, { ecart: 0.006, nu: 12 }), noirMat);
    for (const sx of [-1, 1]) ajouter(rectBout(caisse, sx * 0.4, sx * 0.72, 0.15, 0.36, 1, { ecart: 0.006, nu: 10 }), noirMat);
    const lame = new THREE.Mesh(new THREE.BoxGeometry(W * 0.74, 0.03, 0.16), noir);
    lame.position.set(0, 0.15, z1 - 0.2);
    corps.add(lame);
    // Flancs : bande rouge en bas des portes, entrée d'air devant la roue
    // arrière, numéro, bas de caisse noir, rétroviseurs.
    const rouge = mat(b.roues, { roughness: 0.4 });
    for (const sx of [-1, 1]) {
      ajouter(bandeFlanc(caisse, -0.6, 0.55, 0.3, 0.37, sx, { ecart: 0.005 }), rouge);
      ajouter(piece((u, v) => {
        const y = lerp(0.58, 0.8, v);
        return caisse.flanc(lerp(-0.62, -0.72, v) + lerp(0, -0.08, u), y, sx);
      }, { nu: 3, nv: 6, ecart: 0.006 }), noirMat);
      ajouter(bandeFlanc(caisse, 0.84, 0.95, 0.17, (z) => 0.5 - (z - 0.84) * 1.2, sx, { ecart: 0.01 }), noirMat);
      ajouter(bandeFlanc(caisse, -1.62, -1.52, 0.17, 0.58, sx, { ecart: 0.01 }), noirMat);
      ajouter(bandeFlanc(caisse, 1.68, 1.9, 0.18, 0.5, sx, { ecart: 0.008 }), noirMat);
      ajouter(bandeFlanc(caisse, -0.75, 0.85, 0.13, 0.22, sx, { ecart: 0.006 }), noir);
    }
    retroviseur(c, 0.4, 0.96, c.peinture, noir);
    // Arrière : bandeau lumineux sur toute la largeur, grille du moteur sous
    // l'aileron, grand diffuseur, deux sorties au centre.
    ajouter(rectBout(caisse, -0.68, 0.68, 0.79, 0.81, -1, { ecart: 0.008, nu: 24 }), feu);
    for (const sx of [-1, 1]) {
      ajouter(rectBout(caisse, sx * 0.46, sx * 0.7, 0.76, 0.82, -1, { ecart: 0.01, nu: 6 }), feu);
      repere(sx * 0.7, 0.82, z0 - 0.02);
    }
    ajouter(bandeToit(cabine, -2.12, -1.7, 0, 0.9, { ecart: 0.006, nu: 6, nv: 6 }), mat(0xffffff, { map: lamelles(8, true), roughness: 0.8 }));
    ajouter(rectBout(caisse, -0.86, 0.86, 0.12, 0.42, -1, { ecart: 0.006, nu: 24, nv: 4 }), noirMat);
    for (let k = -3; k <= 3; k++) {
      const ail = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.16, 0.32), noir);
      ail.position.set(k * 0.2, 0.2, z0 + 0.2);
      corps.add(ail);
    }
    ajouter(rectBout(caisse, -0.26, 0.26, 0.5, 0.6, -1, { ecart: 0.012 }), matPlaque);
    for (const sx of [-1, 1]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.18, 16, 1, true).rotateX(Math.PI / 2), c.chrome);
      pot.position.set(sx * 0.09, 0.36, z0 + 0.06);
      corps.add(pot);
    }
    // L'aileron « col de cygne » : deux plans, grandes dérives, fixé par le dessus.
    const profil = (corde, ep) => {
      const s = new THREE.Shape();
      s.moveTo(-corde / 2, 0);
      s.quadraticCurveTo(-corde * 0.1, ep * 1.6, corde / 2, ep * 0.4);
      s.lineTo(corde / 2, -ep * 0.1);
      s.quadraticCurveTo(-corde * 0.1, ep * 0.4, -corde / 2, -ep * 0.4);
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 1.62, bevelEnabled: false, curveSegments: 8 });
      geo.translate(0, 0, -0.81);
      geo.rotateY(Math.PI / 2);
      return geo;
    };
    const aileNoire = vernis(b.noir);
    const plan = new THREE.Mesh(profil(0.42, 0.06), aileNoire);
    plan.position.set(0, 1.36, z0 + 0.33);
    plan.rotation.x = 0.1;
    const volet = new THREE.Mesh(profil(0.2, 0.035), aileNoire);
    volet.position.set(0, 1.42, z0 + 0.12);
    volet.rotation.x = 0.35;
    corps.add(plan, volet);
    for (const sx of [-1, 1]) {
      const derive = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.5), aileNoire);
      derive.position.set(sx * 0.82, 1.3, z0 + 0.24);
      const bras = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.5, 0.1), noir);
      bras.position.set(sx * 0.36, 1.17, z0 + 0.42);
      bras.rotation.x = -0.35;
      const crochet = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.22), noir);
      crochet.position.set(sx * 0.36, 1.42, z0 + 0.3);
      corps.add(derive, bras, crochet);
    }
  },
};
