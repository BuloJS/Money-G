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
export function volume(cles, { arches = [], rayonArche = ROUE + 0.045, xArche = 0.3 } = {}) {
  const tri = [...cles].sort((a, b) => a.z - b.z);
  const zs = tri.map((c) => c.z);
  const f = {};
  for (const k of CHAMPS) f[k] = pchip(zs, tri.map((c) => c[k] ?? DEFAUTS[k]));
  const zMin = zs[0];
  const zMax = zs[zs.length - 1];
  // Le passage de roue : seulement côté extérieur (|x| > xArche), au-dessus de la roue.
  const section = (z) => {
    const s = { arche: -Infinity };
    for (const k of CHAMPS) s[k] = f[k](z);
    for (const za of arches) {
      const dz = Math.abs(z - za);
      if (dz < rayonArche) s.arche = Math.max(s.arche, ROUE + Math.sqrt(rayonArche * rayonArche - dz * dz));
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
  const geo = new THREE.ExtrudeGeometry(forme, { depth: epaisseur, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 10 });
  geo.rotateY(Math.PI / 2);
  cacheJantes.set(cle, geo);
  return geo;
}

// ——— Les trois modèles ———————————————————————————————————————————————

export const MAQUETTES = {
  // Palier 1 : citadine monospace ronde, roues aux quatre coins, gros vitrage.
  citadine: {
    nom: "Citadine", L: 1.9, W: 1.04, essieu: 0.6, couleur: 0x3fae5a, accent: 0xf3f0e6,
    caisse: [
      { z: -0.95, w: 0.4, yb: 0.27, ym: 0.42, yt: 0.55 },
      { z: -0.925, w: 0.49, yb: 0.17, ym: 0.42, yt: 0.63 },
      { z: -0.8, w: 0.52, yb: 0.14, ym: 0.41, yt: 0.66 },
      { z: 0, w: 0.52, yb: 0.13, ym: 0.39, yt: 0.66 },
      { z: 0.45, w: 0.515, yb: 0.13, ym: 0.37, yt: 0.63 },
      { z: 0.78, w: 0.49, yb: 0.14, ym: 0.34, yt: 0.53 },
      { z: 0.915, w: 0.44, yb: 0.17, ym: 0.32, yt: 0.43 },
      { z: 0.955, w: 0.36, yb: 0.22, ym: 0.31, yt: 0.36 },
    ],
    nb: 3.2, nt: 2.6, wt: 0.86,
    cabine: [
      { z: 0.6, w: 0.42, yt: 0.6 },
      { z: 0.5, w: 0.45, yt: 0.7 },
      { z: 0.2, w: 0.45, yt: 0.96 },
      { z: 0.0, w: 0.445, yt: 1.03 },
      { z: -0.5, w: 0.435, yt: 1.05 },
      { z: -0.8, w: 0.425, yt: 1.0 },
      { z: -0.91, w: 0.41, yt: 0.9 },
      { z: -0.95, w: 0.38, yt: 0.64 },
    ],
    ceinture: 0.6, ntc: 2.6, wtc: 0.8,
    vitres: { toit: [-0.8, 0.12], cote: [-0.86, 0.5], lunette: [-0.95, -0.8], lunetteFx: 0.8, montants: [[-0.2, -0.15], [-0.74, -0.68]] },
    jante: { couleur: 0xe9e8e2, nb: 6, ronds: true, r0: 0.5, r1: 0.82 },
    etrier: null,
  },
  // Palier 2 : fastback, long capot, ceinture haute, poupe relevée, chromes.
  berline: {
    nom: "Fastback 68", L: 2.36, W: 1.1, essieu: 0.72, couleur: 0x2350a8, accent: 0xf6f4ec,
    caisse: [
      { z: -1.18, w: 0.47, yb: 0.22, ym: 0.43, yt: 0.52 },
      { z: -1.14, w: 0.53, yb: 0.15, ym: 0.44, yt: 0.61 },
      { z: -0.95, w: 0.55, yb: 0.13, ym: 0.45, yt: 0.6 },
      { z: -0.6, w: 0.56, yb: 0.13, ym: 0.45, yt: 0.59 },
      { z: 0, w: 0.55, yb: 0.13, ym: 0.45, yt: 0.58 },
      { z: 0.6, w: 0.545, yb: 0.13, ym: 0.45, yt: 0.57 },
      { z: 1.02, w: 0.535, yb: 0.14, ym: 0.44, yt: 0.56 },
      { z: 1.14, w: 0.51, yb: 0.16, ym: 0.44, yt: 0.535 },
      { z: 1.185, w: 0.46, yb: 0.21, ym: 0.43, yt: 0.49 },
    ],
    nb: 5, nt: 3.2, wt: 0.92,
    cabine: [
      { z: 0.36, w: 0.47, yt: 0.58 },
      { z: 0.26, w: 0.48, yt: 0.67 },
      { z: 0.04, w: 0.47, yt: 0.86 },
      { z: -0.18, w: 0.465, yt: 0.9 },
      { z: -0.38, w: 0.455, yt: 0.875 },
      { z: -0.66, w: 0.44, yt: 0.75 },
      { z: -0.93, w: 0.42, yt: 0.62 },
      { z: -0.99, w: 0.39, yt: 0.59 },
    ],
    ceinture: 0.56, ntc: 3, wtc: 0.8,
    vitres: { toit: [-0.42, 0.03], cote: [-0.5, 0.25], lunette: [-0.86, -0.42], lunetteFx: 0.62, montants: [[-0.1, -0.06]] },
    jante: { couleur: 0xd5dade, nb: 5, r0: 0.42, r1: 0.86, da: 0.36 },
    filet: 0xc8242a,
    etrier: null,
  },
  // Palier 3 : GT à moteur arrière, ailes avant en bosse, hanches larges, grand aileron.
  sportive: {
    nom: "GT Piste", L: 2.32, W: 1.16, essieu: 0.68, couleur: 0xd8322c, accent: 0x15171b,
    caisse: [
      { z: -1.16, w: 0.5, yb: 0.22, ym: 0.36, yt: 0.46 },
      { z: -1.11, w: 0.57, yb: 0.15, ym: 0.37, yt: 0.56 },
      { z: -0.72, w: 0.6, yb: 0.13, ym: 0.36, yt: 0.58 },
      { z: -0.3, w: 0.555, yb: 0.13, ym: 0.35, yt: 0.56 },
      { z: 0.2, w: 0.55, yb: 0.13, ym: 0.34, yt: 0.52, bosse: 0.06 },
      { z: 0.66, w: 0.575, yb: 0.13, ym: 0.34, yt: 0.46, bosse: 0.15 },
      { z: 0.98, w: 0.54, yb: 0.14, ym: 0.3, yt: 0.38, bosse: 0.1 },
      { z: 1.12, w: 0.48, yb: 0.16, ym: 0.25, yt: 0.3, bosse: 0.03 },
      { z: 1.16, w: 0.42, yb: 0.19, ym: 0.24, yt: 0.27 },
    ],
    nb: 3.6, nt: 3, wt: 0.84,
    cabine: [
      { z: 0.34, w: 0.43, yt: 0.52 },
      { z: 0.22, w: 0.44, yt: 0.6 },
      { z: 0.0, w: 0.43, yt: 0.76 },
      { z: -0.25, w: 0.42, yt: 0.8 },
      { z: -0.5, w: 0.41, yt: 0.755 },
      { z: -0.8, w: 0.39, yt: 0.63 },
      { z: -1.05, w: 0.34, yt: 0.53 },
      { z: -1.12, w: 0.3, yt: 0.5 },
    ],
    ceinture: 0.5, ntc: 2.8, wtc: 0.78,
    vitres: { toit: [-0.46, -0.02], cote: [-0.52, 0.2], lunette: [-0.84, -0.46], lunetteFx: 0.6, montants: [[-0.14, -0.1]] },
    jante: { couleur: 0x1c1e22, nb: 10, r0: 0.3, r1: 0.88, da: 0.2, ecrou: 0xd9a92e },
    etrier: 0xf2c230,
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

// Des lamelles (ouïes) : une texture de traits noirs sur fond sombre.
const lamelles = (n = 6) => toile(64, 64, (c, l, h) => {
  c.fillStyle = "#24272d";
  c.fillRect(0, 0, l, h);
  c.fillStyle = "#07080a";
  for (let k = 0; k < n; k++) c.fillRect(0, (k + 0.25) * (h / n), l, (h / n) * 0.5);
});

export function construireMaquette(modele) {
  const b = MAQUETTES[modele] ?? MAQUETTES.citadine;
  const g = new THREE.Group();
  const { L, W, essieu } = b;
  const z0 = -L / 2;
  const z1 = L / 2;

  const peinture = peintureVernie(b.couleur, { rugosite: 0.28, metal: 0.25 });
  const peintureVolume = peintureVernie(b.couleur, { rugosite: 0.28, metal: 0.25 });
  peintureVolume.vertexColors = true;
  const verre = refleter(new THREE.MeshStandardMaterial({
    color: 0x0b1620, roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.74, depthWrite: false,
  }), 1);
  const noir = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.65, side: THREE.DoubleSide });
  const noirMat = new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.92, side: THREE.DoubleSide });
  const chrome = refleter(new THREE.MeshStandardMaterial({ color: 0xeef1f4, roughness: 0.12, metalness: 1, side: THREE.DoubleSide }), 1.4);
  const accent = refleter(new THREE.MeshStandardMaterial({ color: b.accent, roughness: 0.3, side: THREE.DoubleSide }), 0.6);
  const pneu = new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.92 });
  const phare = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 0.4, side: THREE.DoubleSide });
  const feu = new THREE.MeshStandardMaterial({ color: 0x6a0f0f, emissive: 0xff2a1f, emissiveIntensity: 0.3, side: THREE.DoubleSide });
  const optique = refleter(new THREE.MeshStandardMaterial({ color: 0xdfe8ee, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.55, side: THREE.DoubleSide }), 1.5);
  const blanc = new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.4, side: THREE.DoubleSide });

  // La caisse.
  const caisse = volume(b.caisse.map((c) => ({ nb: b.nb, nt: b.nt, wt: b.wt, ...c })), { arches: [essieu, -essieu], xArche: W / 2 - 0.2 });
  g.add(new THREE.Mesh(mailler(caisse, { degrade: { bas: 0.16, haut: 0.42, sombre: 0.5 } }), peintureVolume));

  // L'habitacle.
  const yc = b.ceinture;
  const cabine = volume(b.cabine.map((c) => ({ yb: yc - 0.06, ym: yc - 0.04, nb: 2, nt: b.ntc, wt: b.wtc, ...c })));
  const maillage = new THREE.Mesh(mailler(cabine, { n: 70, m: 44, classer: classeur(b.vitres) }), [peinture, verre, noir]);
  maillage.renderOrder = 1;
  g.add(maillage);

  // Un joint noir à la base des vitres latérales.
  for (const sx of [-1, 1]) {
    g.add(new THREE.Mesh(bandeFlanc(cabine, b.vitres.cote[0], b.vitres.cote[1] - 0.12, yc + 0.005, yc + 0.03, sx, { ecart: 0.003 }), noir));
  }

  // Dedans : tableau de bord, volant, pilote.
  const zPilote = modele === "citadine" ? -0.15 : modele === "berline" ? -0.22 : -0.3;
  const k = 0.66;
  const tableau = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, 0.06, 0.12), noirMat);
  tableau.position.set(0, yc + 0.01, zPilote + 0.44);
  g.add(tableau);
  const volant = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 18), noir);
  volant.position.set(0.16, yc + 0.02, zPilote + 0.36);
  volant.rotation.x = -0.9;
  g.add(volant);
  const qui = pilote({
    hanche: V(0.1, 0, 0), epaule: V(0.17, 0.42, -0.04), tete: V(0, 0.6, -0.02),
    coude: V(0.2, 0.2, 0.22), main: V(0.12, 0.2, 0.52), genou: V(0.12, 0.14, 0.48), pied: V(0.1, -0.1, 0.75),
    combi: 0x24272e, accent: b.couleur, casque: 0xf6f4ee,
  });
  qui.scale.setScalar(k);
  qui.position.set(0.16, yc - 0.24, zPilote);
  g.add(qui);

  const reperesFeux = [];
  const ajouter = (geo, mat, ordre = 0) => {
    const o = new THREE.Mesh(geo, mat);
    if (ordre) o.renderOrder = ordre;
    g.add(o);
    return o;
  };
  const repere = (x, y, z) => {
    const r = new THREE.Object3D();
    r.position.set(x, y, z);
    reperesFeux.push(r);
    g.add(r);
  };
  const matPlaque = new THREE.MeshStandardMaterial({ map: textePlaque(), roughness: 0.5, side: THREE.DoubleSide });

  // ——— Détails propres à chaque modèle ———
  if (modele === "citadine") {
    // Les yeux : deux phares ovales sur le haut du nez, cerclés de couleur claire.
    for (const sx of [-1, 1]) {
      // Posé sur le nez, tourné selon la surface.
      const x = sx * 0.27;
      const y = 0.405;
      const p = caisse.bout(x, y, 1);
      const n = caisse.bout(x + sx * 0.02, y, 1).sub(p).cross(caisse.bout(x, y + 0.02, 1).sub(p)).normalize();
      if (n.z < 0) n.negate();
      const oeil = new THREE.Group();
      const cercle = new THREE.Mesh(new THREE.TorusGeometry(1, 0.16, 6, 28), accent);
      cercle.scale.set(0.088, 0.058, 0.06);
      const verreOeil = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), phare);
      verreOeil.scale.set(0.085, 0.055, 0.03);
      oeil.add(cercle, verreOeil);
      oeil.position.copy(p).addScaledVector(n, 0.004);
      oeil.quaternion.setFromUnitVectors(V(0, 0, 1), n);
      g.add(oeil);
      // Clignotant orange sous l'œil.
      ajouter(surBout(caisse, sx * 0.33, 0.33, 0.035, 0.016, 1, { ecart: 0.007 }), new THREE.MeshStandardMaterial({ color: 0xffa020, emissive: 0xff8a00, emissiveIntensity: 0.25, side: THREE.DoubleSide }));
    }
    // Le sourire : une fente de calandre, et un bouclier gris clair.
    ajouter(rectBout(caisse, -0.17, 0.17, 0.33, 0.37, 1, { ecart: 0.006 }), noirMat);
    ajouter(rectBout(caisse, -0.47, 0.47, 0.17, 0.29, 1, { ecart: 0.006, nu: 16 }), new THREE.MeshStandardMaterial({ color: 0x8e949c, roughness: 0.7, side: THREE.DoubleSide }));
    ajouter(rectBout(caisse, -0.3, 0.3, 0.2, 0.25, 1, { ecart: 0.01 }), noirMat);
    ajouter(rectBout(caisse, -0.13, 0.13, 0.205, 0.245, 1, { ecart: 0.014 }), matPlaque);
    ajouter(rectBout(caisse, -0.47, 0.47, 0.17, 0.27, -1, { ecart: 0.006, nu: 16 }), new THREE.MeshStandardMaterial({ color: 0x8e949c, roughness: 0.7, side: THREE.DoubleSide }));
    ajouter(rectBout(caisse, -0.13, 0.13, 0.4, 0.44, -1, { ecart: 0.008 }), matPlaque);
    // Feux arrière verticaux, hauts, sur les coins.
    for (const sx of [-1, 1]) {
      ajouter(rectBout(caisse, sx * 0.25, sx * 0.37, 0.4, 0.62, -1, { ecart: 0.009 }), feu);
      repere(sx * 0.4, 0.55, z0 - 0.02);
    }
    // Baguette de protection grise sur les flancs, et un rond numéroté.
    for (const sx of [-1, 1]) {
      ajouter(bandeFlanc(caisse, -0.32, 0.32, 0.24, 0.29, sx, { ecart: 0.004 }), new THREE.MeshStandardMaterial({ color: 0x8e949c, roughness: 0.7, side: THREE.DoubleSide }));
      ajouter(bandeFlanc(caisse, -0.3, 0.3, 0.505, 0.525, sx, { ecart: 0.004 }), accent);
    }
  }

  if (modele === "berline") {
    // Calandre en creux sur toute la face, deux phares ronds à ses bouts.
    ajouter(rectBout(caisse, -0.41, 0.41, 0.3, 0.435, 1, { ecart: 0.003, nu: 16 }), noirMat);
    ajouter(rectBout(caisse, -0.4, 0.4, 0.44, 0.452, 1, { ecart: 0.006, nu: 16 }), chrome);
    for (const sx of [-1, 1]) {
      ajouter(surBout(caisse, sx * 0.34, 0.375, 0.065, 0.065, 1, { ecart: 0.006 }), chrome);
      ajouter(surBout(caisse, sx * 0.34, 0.375, 0.052, 0.052, 1, { ecart: 0.01, bombe: (u, v) => 0.016 * (1 - v * v) }), phare);
    }
    // Barres horizontales de la calandre.
    for (const y of [0.34, 0.375, 0.41]) ajouter(rectBout(caisse, -0.25, 0.25, y - 0.004, y + 0.004, 1, { ecart: 0.006 }), new THREE.MeshStandardMaterial({ color: 0x3a3f47, roughness: 0.5, side: THREE.DoubleSide }));
    // Pare-chocs chromés fins, avant et arrière.
    ajouter(rectBout(caisse, -0.5, 0.5, 0.22, 0.27, 1, { ecart: 0.012, nu: 18, bombe: (u, v) => 0.01 * Math.sin(v * Math.PI) }), chrome);
    ajouter(rectBout(caisse, -0.5, 0.5, 0.22, 0.27, -1, { ecart: 0.012, nu: 18, bombe: (u, v) => 0.01 * Math.sin(v * Math.PI) }), chrome);
    ajouter(rectBout(caisse, -0.12, 0.12, 0.15, 0.205, 1, { ecart: 0.008 }), matPlaque);
    // L'arrière : un panneau noir en creux, trois feux verticaux de chaque côté.
    ajouter(rectBout(caisse, -0.44, 0.44, 0.3, 0.47, -1, { ecart: 0.003, nu: 16 }), noirMat);
    ajouter(rectBout(caisse, -0.12, 0.12, 0.32, 0.38, -1, { ecart: 0.008 }), matPlaque);
    for (const sx of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const x = sx * (0.2 + j * 0.075);
        ajouter(rectBout(caisse, x - 0.028, x + 0.028, 0.32, 0.45, -1, { ecart: 0.008 }), chrome);
        ajouter(rectBout(caisse, x - 0.022, x + 0.022, 0.327, 0.443, -1, { ecart: 0.012 }), feu);
      }
      repere(sx * 0.3, 0.39, z0 - 0.03);
    }
    // Prise d'air sur le capot.
    ajouter(bandeToit(caisse, 0.42, 0.62, 0, 0.2, { ecart: 0.012, nu: 3, nv: 6, bombe: (u, v) => 0.025 * Math.sin(u * Math.PI) * lisse(v, 0, 0.5) }), peinture);
    ajouter(piece((u, v) => caisse.toit(0.62, (u - 0.5) * 0.16).add(V(0, 0.008 + v * 0.022, 0.001)), { nu: 2, nv: 2, ecart: 0 }), noirMat);
    // Double bande de course du nez à la poupe, par-dessus le toit.
    for (const x of [-0.09, 0.09]) {
      ajouter(bandeToit(caisse, 0.38, z1 - 0.03, x, 0.09, { ecart: 0.004 }), accent);
      ajouter(bandeToit(cabine, -0.9, 0.3, x, 0.09, { ecart: 0.004, nv: 30 }), accent);
      ajouter(bandeToit(caisse, z0 + 0.03, -0.96, x, 0.09, { ecart: 0.004, nv: 6 }), accent);
    }
    // Flancs : la sculpture en creux qui finit en écope devant la roue arrière,
    // baguette chromée basse.
    for (const sx of [-1, 1]) {
      ajouter(bandeFlanc(caisse, -0.42, 0.25, (z) => 0.4 - (z + 0.42) * 0.07, (z) => 0.46 - (z + 0.42) * 0.03, sx, { ecart: 0.004 }), new THREE.MeshStandardMaterial({ color: new THREE.Color(b.couleur).multiplyScalar(0.62), roughness: 0.4, side: THREE.DoubleSide }));
      ajouter(bandeFlanc(caisse, -0.47, -0.4, 0.39, 0.47, sx, { ecart: 0.008 }), noirMat);
      ajouter(bandeFlanc(caisse, -0.42, 0.42, 0.175, 0.19, sx, { ecart: 0.004 }), chrome);
      const disque = new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), new THREE.MeshStandardMaterial({ map: disqueNumero(5), transparent: true, roughness: 0.5, side: THREE.DoubleSide }));
      const p = caisse.flanc(0.05, 0.33, sx);
      disque.position.set(p.x + sx * 0.006, p.y, p.z);
      disque.rotation.y = sx * Math.PI / 2;
      g.add(disque);
    }
    // Deux sorties d'échappement sous le pare-chocs.
    for (const sx of [-1, 1]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.032, 0.12, 12, 1, true).rotateX(Math.PI / 2), chrome);
      pot.position.set(sx * 0.32, 0.17, z0 + 0.0);
      g.add(pot);
    }
  }

  if (modele === "sportive") {
    // Phares ronds en haut des ailes (yeux de grenouille), un anneau lumineux.
    for (const sx of [-1, 1]) {
      const x = sx * 0.37;
      const p = caisse.toit(0.985, x);
      const ph = new THREE.Group();
      const coque = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.105, 0.07, 20, 1, true).rotateX(Math.PI / 2), peinture);
      const fond = new THREE.Mesh(new THREE.CircleGeometry(0.099, 20), noirMat);
      fond.position.z = 0.0;
      const anneau = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.011, 6, 24), phare);
      anneau.position.z = 0.02;
      const coeur = new THREE.Mesh(new THREE.CircleGeometry(0.036, 16), phare);
      coeur.position.z = 0.018;
      const lentille = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.28).rotateX(Math.PI / 2), optique);
      lentille.position.z = -0.045;
      lentille.renderOrder = 2;
      ph.add(coque, fond, anneau, coeur, lentille);
      ph.position.set(x, p.y - 0.025, p.z + 0.03);
      ph.rotation.x = -0.5;
      g.add(ph);
    }
    // Face avant : grandes entrées d'air noires, lame, capot à évent central.
    ajouter(rectBout(caisse, -0.28, 0.28, 0.17, 0.25, 1, { ecart: 0.004, nu: 14 }), noirMat);
    for (const sx of [-1, 1]) ajouter(rectBout(caisse, sx * 0.3, sx * 0.41, 0.17, 0.25, 1, { ecart: 0.004 }), noirMat);
    const lame = new THREE.Mesh(new THREE.BoxGeometry(W * 0.66, 0.018, 0.1), noir);
    lame.position.set(0, 0.155, z1 - 0.07);
    g.add(lame);
    const events = new THREE.MeshStandardMaterial({ map: lamelles(5), roughness: 0.8, side: THREE.DoubleSide });
    ajouter(bandeToit(caisse, 0.8, 0.93, 0, 0.2, { ecart: 0.004, nu: 4, nv: 6 }), events);
    // Ouïes sur le dessus des ailes avant.
    for (const sx of [-1, 1]) ajouter(bandeToit(caisse, 0.56, 0.72, sx * 0.36, 0.08, { ecart: 0.006, nu: 3, nv: 6 }), events);
    // Numéro sur le capot (disque blanc).
    // Flancs : entrée d'air devant la roue arrière, bas de caisse noir, numéro.
    for (const sx of [-1, 1]) {
      ajouter(bandeFlanc(caisse, -0.5, -0.32, (z) => 0.29 + (z + 0.5) * 0.25, 0.47, sx, { ecart: 0.004 }), noirMat);
      ajouter(bandeFlanc(caisse, -0.4, 0.4, 0.145, 0.2, sx, { ecart: 0.004 }), noir);
      const disque = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), new THREE.MeshStandardMaterial({ map: disqueNumero(7), transparent: true, roughness: 0.5, side: THREE.DoubleSide }));
      const p = caisse.flanc(-0.02, 0.33, sx);
      disque.position.set(p.x + sx * 0.006, p.y, p.z);
      disque.rotation.y = sx * Math.PI / 2;
      g.add(disque);
      // Rétroviseur profilé.
      const retro = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), peinture);
      retro.scale.set(1.3, 0.75, 0.9);
      retro.position.set(sx * 0.5, yc + 0.07, 0.16);
      const pied = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.04), noir);
      pied.position.set(sx * 0.45, yc + 0.04, 0.17);
      g.add(retro, pied);
    }
    // Arrière : capot moteur à lamelles, bandeau lumineux sur toute la largeur,
    // diffuseur, deux sorties centrales.
    ajouter(bandeToit(cabine, -1.08, -0.86, 0, 0.42, { ecart: 0.005, nu: 4, nv: 6 }), events);
    ajouter(rectBout(caisse, -0.5, 0.5, 0.415, 0.44, -1, { ecart: 0.006, nu: 18 }), feu);
    for (const sx of [-1, 1]) {
      ajouter(rectBout(caisse, sx * 0.36, sx * 0.5, 0.395, 0.455, -1, { ecart: 0.008 }), feu);
      repere(sx * 0.42, 0.43, z0 - 0.02);
    }
    ajouter(rectBout(caisse, -0.5, 0.5, 0.15, 0.28, -1, { ecart: 0.004, nu: 18 }), noirMat);
    for (let j = -2; j <= 2; j++) {
      const ail = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.08, 0.14), noir);
      ail.position.set(j * 0.12, 0.2, z0 + 0.1);
      g.add(ail);
    }
    ajouter(rectBout(caisse, -0.12, 0.12, 0.31, 0.37, -1, { ecart: 0.006 }), matPlaque);
    for (const sx of [-1, 1]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, 0.12, 14, 1, true).rotateX(Math.PI / 2), chrome);
      pot.position.set(sx * 0.07, 0.24, z0 + 0.02);
      g.add(pot);
    }
    // Le grand aileron « col de cygne » : fixé par-dessus, dérives noires.
    const profil = new THREE.Shape();
    profil.moveTo(-0.17, 0);
    profil.quadraticCurveTo(-0.02, 0.055, 0.17, 0.016);
    profil.lineTo(0.17, -0.004);
    profil.quadraticCurveTo(-0.02, 0.016, -0.17, -0.014);
    profil.closePath();
    const geoAileron = new THREE.ExtrudeGeometry(profil, { depth: W * 0.98, bevelEnabled: false, curveSegments: 8 });
    geoAileron.translate(0, 0, -W * 0.49);
    geoAileron.rotateY(Math.PI / 2);
    const aileron = new THREE.Mesh(geoAileron, noir);
    aileron.position.set(0, 0.8, z0 + 0.14);
    aileron.rotation.x = 0.12;
    g.add(aileron);
    for (const sx of [-1, 1]) {
      // Col de cygne : un bras qui monte de la poupe et vient pincer l'aile par le dessus.
      const bras = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.3, 0.06), noir);
      bras.position.set(sx * 0.26, 0.65, z0 + 0.23);
      bras.rotation.x = -0.32;
      const crochet = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.05, 0.14), noir);
      crochet.position.set(sx * 0.26, 0.835, z0 + 0.15);
      const derive = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.16, 0.38), noir);
      derive.position.set(sx * W * 0.49, 0.82, z0 + 0.13);
      g.add(bras, crochet, derive);
    }
    // Bande blanche fine sur le capot et le toit, décalée.
    ajouter(bandeToit(caisse, 0.36, 0.7, -0.17, 0.05, { ecart: 0.004 }), blanc);
    ajouter(bandeToit(cabine, -0.85, 0.3, -0.17, 0.05, { ecart: 0.004 }), blanc);
  }

  // Rétroviseurs simples (citadine, fastback).
  if (modele !== "sportive") {
    for (const sx of [-1, 1]) {
      const zr = b.vitres.cote[1] - 0.06;
      const p = cabine.flanc(zr, yc + 0.06, sx);
      const retro = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), modele === "berline" ? chrome : peinture);
      retro.scale.set(1.2, 0.85, 0.8);
      retro.position.set(p.x + sx * 0.07, yc + 0.07, zr);
      g.add(retro);
    }
  }

  // Roues : pneu au flanc arrondi, jante du modèle, écrou, disque, étrier.
  const j = b.jante;
  const matJante = refleter(new THREE.MeshStandardMaterial({ color: j.couleur, roughness: modele === "sportive" ? 0.4 : 0.2, metalness: modele === "citadine" ? 0.3 : 0.85 }), 1.1);
  const geoJante = jante(j);
  const geoFond = new THREE.CircleGeometry(ROUE * 0.62, 18).rotateY(Math.PI / 2);
  const geoEcrou = new THREE.CylinderGeometry(ROUE * 0.13, ROUE * 0.15, 0.05, modele === "sportive" ? 6 : 16).rotateZ(Math.PI / 2);
  const geoDisque = new THREE.CylinderGeometry(ROUE * 0.5, ROUE * 0.5, 0.012, 24).rotateZ(Math.PI / 2);
  const geoRebord = new THREE.TorusGeometry(ROUE * 0.63, 0.012, 5, 24).rotateY(Math.PI / 2);
  const geoFilet = new THREE.TorusGeometry(ROUE * 0.78, 0.008, 4, 28).rotateY(Math.PI / 2);
  const matEcrou = j.ecrou ? refleter(new THREE.MeshStandardMaterial({ color: j.ecrou, roughness: 0.25, metalness: 0.9 }), 1) : chrome;
  const acier = refleter(new THREE.MeshStandardMaterial({ color: 0xa9aeb5, roughness: 0.35, metalness: 0.85 }), 1);
  const matEtrier = new THREE.MeshStandardMaterial({ color: b.etrier ?? 0x3a3d43, roughness: 0.4 });
  const matFilet = b.filet ? new THREE.MeshStandardMaterial({ color: b.filet, roughness: 0.5 }) : null;
  const roues = [];
  const pivots = [];
  const essieux = [];
  for (const sz of [1, -1]) {
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * (W / 2 - 0.06), ROUE, sz * essieu);
      const roue = new THREE.Group();
      const fond = new THREE.Mesh(geoFond, noirMat);
      const jn = new THREE.Mesh(geoJante, matJante);
      jn.position.x = sx > 0 ? 0.045 : -0.075;
      const ecrou = new THREE.Mesh(geoEcrou, matEcrou);
      ecrou.position.x = sx * 0.075;
      const rebord = new THREE.Mesh(geoRebord, modele === "citadine" ? matJante : chrome);
      rebord.position.x = sx * 0.07;
      roue.add(new THREE.Mesh(pneuRond(), pneu), fond, jn, ecrou, rebord);
      if (matFilet) {
        const filet = new THREE.Mesh(geoFilet, matFilet);
        filet.position.x = sx * 0.105;
        roue.add(filet);
      }
      roue.userData = { r: ROUE, l: 0.11 };
      const disque = new THREE.Mesh(geoDisque, acier);
      disque.position.x = sx * 0.025;
      pivot.add(disque);
      if (b.etrier) {
        const etrier = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.07), matEtrier);
        etrier.position.set(sx * 0.02, ROUE * 0.3, -sz * ROUE * 0.25);
        pivot.add(etrier);
      }
      pivot.add(roue);
      g.add(pivot);
      roues.push(roue);
      pivot.userData.y0 = ROUE;
      essieux.push(pivot);
      if (sz > 0) pivots.push(pivot);
    }
  }
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  g.userData = { roues, pivots, essieux, phare, feu, longueur: L, essieu, largeur: W, reperesFeux, pilote: qui.userData };
  return g;
}
