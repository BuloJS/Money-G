// La petite voiture de course façon jouet, en plus soigné : une caisse aux
// courbes douces (profils lissés), un habitacle couleur caisse avec de vraies
// vitres (pare-brise, lunette, vitres latérales, montants), des ailes
// évasées, des jantes à cinq branches avec étriers rouges, des phares cerclés
// de chrome, une calandre en nid d'abeille, des plaques, des lignes de portes.
// Rien de lourd : des formes simples, peu de matériaux partagés.

import * as THREE from "three";
import { peintureVernie, refleter } from "./reflets.js";
import { pilote } from "./engins.js";

// Les trois modèles du garage : longueur, largeur, hauteur de caisse,
// habitacle (début, fin, hauteur), couleur, aileron.
export const BOLIDES = {
  citadine: { L: 1.9, W: 1.02, h: 0.5, c0: -0.6, c1: 0.32, ch: 0.42, couleur: 0x2f9a57, numero: 3, jante: 0xf1efe8, accent: 0xffd23a },
  berline: { L: 2.2, W: 1.06, h: 0.47, c0: -0.68, c1: 0.36, ch: 0.38, couleur: 0x2a54a6, numero: 5, jante: 0x3b4049, accent: 0x7fd8ff },
  sportive: { L: 2.3, W: 1.12, h: 0.38, c0: -0.55, c1: 0.22, ch: 0.32, couleur: 0xd23b32, numero: 7, aileron: true, jante: 0xd6a83c, accent: 0xffffff },
};
export const ROUE = 0.25;
const GARDE = 0.13;

// Un contour lisse (side view : [z, y]) qui passe par les points donnés.
function contourLisse(points, n = 90) {
  const courbe = new THREE.CatmullRomCurve3(points.map(([z, y]) => new THREE.Vector3(z, y, 0)), true, "centripetal");
  return courbe.getPoints(n).map((p) => [p.x, p.y]);
}

// Extrudé sur la largeur, bords arrondis ; le profil part vers +z.
function extruder(contour, largeur, biseau, segments = 4) {
  const forme = new THREE.Shape(contour.map(([z, y]) => new THREE.Vector2(z, y)));
  const geo = new THREE.ExtrudeGeometry(forme, {
    depth: largeur - biseau * 2, bevelEnabled: true, bevelSize: biseau, bevelThickness: biseau, bevelSegments: segments, curveSegments: 4,
  });
  geo.translate(0, 0, -(largeur - biseau * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// La hauteur du dessus d'un contour en z (le plus haut des segments qui le croisent).
function dessus(contour, z) {
  let y = -Infinity;
  for (let i = 0; i < contour.length; i++) {
    const [za, ya] = contour[i];
    const [zb, yb] = contour[(i + 1) % contour.length];
    if ((za - z) * (zb - z) > 0 || za === zb) continue;
    y = Math.max(y, ya + ((z - za) / (zb - za)) * (yb - ya));
  }
  return y;
}

// L'avant (sens 1) ou l'arrière (sens -1) d'un contour à la hauteur y.
function bord(contour, y, sens) {
  let z = sens > 0 ? -Infinity : Infinity;
  for (let i = 0; i < contour.length; i++) {
    const [za, ya] = contour[i];
    const [zb, yb] = contour[(i + 1) % contour.length];
    if ((ya - y) * (yb - y) > 0 || ya === yb) continue;
    const zi = za + ((y - ya) / (yb - ya)) * (zb - za);
    z = sens > 0 ? Math.max(z, zi) : Math.min(z, zi);
  }
  return z;
}

// Un ruban posé sur le dessus d'un contour, de za à zb, centré en x, large de
// `largeur` (le dessus extrudé est plat au milieu) : bandes, pare-brise, lunette.
// `biseau` : le dessus réel déborde du contour de cette épaisseur.
function ruban(contour, za, zb, x, largeur, biseau, n = 18) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= n; i++) {
    const z = za + ((zb - za) * i) / n;
    // Le biseau épaissit la caisse selon la normale : plus haut sur une pente.
    const pente = (dessus(contour, z + 0.01) - dessus(contour, z - 0.01)) / 0.02;
    const y = dessus(contour, z) + (biseau + 0.006) * Math.hypot(1, Number.isFinite(pente) ? pente : 0);
    pos.push(x - largeur / 2, y, z, x + largeur / 2, y, z);
    uv.push(0, i / n, 1, i / n);
    if (i < n) idx.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Une forme plate dans le plan (z, y), posée contre un flanc en x.
function plaqueFlanc(points, x) {
  const geo = new THREE.ShapeGeometry(new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y))));
  geo.rotateY(-Math.PI / 2);
  geo.translate(x, 0, 0);
  return geo;
}

export function toile(l, h, dessiner) {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  dessiner(c.getContext("2d"), l, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const disqueNumero = (n) => toile(64, 64, (c) => {
  c.fillStyle = "#fff";
  c.beginPath();
  c.arc(32, 32, 30, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#1b1d22";
  c.font = "bold 40px system-ui, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(String(n), 32, 35);
});

// Le volume de la caisse : plus sombre vers le bas (l'ombre du dessous),
// pleine teinte au-dessus de la ceinture. Des couleurs de sommets, sans
// texture ni lumière en plus. `dy` : la hauteur où la géométrie sera posée.
function degrader(geo, bas, haut, dy = 0, sombre = 0.58) {
  const p = geo.attributes.position;
  const c = [];
  for (let i = 0; i < p.count; i++) {
    const k = THREE.MathUtils.smoothstep(p.getY(i) + dy, bas, haut);
    const f = sombre + (1 - sombre) * k;
    c.push(f, f, f);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  return geo;
}

// Le bandeau pare-soleil : « MONEY·G » en blanc sur une bande sombre.
let bandeau = null;
const texteBandeau = () => (bandeau ??= toile(256, 32, (c, l, h) => {
  c.fillStyle = "#0b0f16";
  c.fillRect(0, 0, l, h);
  c.fillStyle = "#f4f1e6";
  c.font = "900 22px system-ui, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("MONEY · G", l / 2, h / 2 + 1);
}));

let plaque = null;
const textePlaque = () => (plaque ??= toile(128, 32, (c, l, h) => {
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
}));

let nid = null;
const nidAbeille = () => (nid ??= (() => {
  const t = toile(64, 32, (c, l, h) => {
    c.fillStyle = "#0e1013";
    c.fillRect(0, 0, l, h);
    c.strokeStyle = "#3a3f47";
    c.lineWidth = 2;
    for (let y = 0; y < h + 8; y += 8) {
      for (let x = (y / 8) % 2 ? 4 : 0; x < l + 8; x += 8) {
        c.beginPath();
        c.arc(x, y, 3, 0, Math.PI * 2);
        c.stroke();
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
})());

// Une jante à cinq branches : un disque percé de cinq trous en goutte.
let geoJanteCinq = null;
function janteCinq() {
  if (geoJanteCinq) return geoJanteCinq;
  const r = ROUE * 0.64;
  const forme = new THREE.Shape();
  forme.absarc(0, 0, r, 0, Math.PI * 2, false);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + Math.PI / 5;
    const trou = new THREE.Path();
    const r0 = r * 0.36;
    const r1 = r * 0.84;
    const da = 0.42;
    trou.moveTo(Math.cos(a - da * 0.55) * r0, Math.sin(a - da * 0.55) * r0);
    trou.lineTo(Math.cos(a - da) * r1, Math.sin(a - da) * r1);
    trou.absarc(0, 0, r1, a - da, a + da, false);
    trou.lineTo(Math.cos(a + da * 0.55) * r0, Math.sin(a + da * 0.55) * r0);
    trou.absarc(0, 0, r0, a + da * 0.55, a - da * 0.55, true);
    forme.holes.push(trou);
  }
  geoJanteCinq = new THREE.ExtrudeGeometry(forme, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 10 });
  geoJanteCinq.rotateY(Math.PI / 2);
  return geoJanteCinq;
}

// Un pneu au flanc arrondi (tour d'un profil), axe sur x.
let geoPneuRond = null;
export function pneuRond() {
  if (geoPneuRond) return geoPneuRond;
  const l = 0.11;
  const r0 = ROUE * 0.62;
  const pts = [];
  pts.push(new THREE.Vector2(r0, -l));
  for (let k = 0; k <= 8; k++) {
    const a = -Math.PI / 2 + (k / 8) * Math.PI;
    pts.push(new THREE.Vector2(ROUE - 0.045 + Math.cos(a) * 0.045, Math.sin(a) * (l - 0.01) * 1.0));
  }
  pts.push(new THREE.Vector2(r0, l));
  // Bords intérieurs : du flanc vers la jante, de chaque côté.
  const profil = [new THREE.Vector2(r0, -l * 0.9), new THREE.Vector2(ROUE - 0.06, -l), ...pts.slice(1, -1), new THREE.Vector2(ROUE - 0.06, l), new THREE.Vector2(r0, l * 0.9)];
  geoPneuRond = new THREE.LatheGeometry(profil, 24).rotateZ(Math.PI / 2);
  return geoPneuRond;
}

export function construireBolide(modele) {
  const b = BOLIDES[modele] ?? BOLIDES.citadine;
  const g = new THREE.Group();
  // Peinture vernie : la teinte, et un vernis net qui reflète le ciel.
  const peinture = peintureVernie(b.couleur, { rugosite: 0.3, metal: 0.2 });
  // La même, avec le dégradé de volume (pour la caisse et les ailes).
  const peintureVolume = peintureVernie(b.couleur, { rugosite: 0.3, metal: 0.2 });
  peintureVolume.vertexColors = true;
  const accent = new THREE.MeshStandardMaterial({ color: b.accent ?? 0xffffff, roughness: 0.35 });
  const noir = new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.7 });
  const noirMat = new THREE.MeshStandardMaterial({ color: 0x111316, roughness: 0.9 });
  const pneu = new THREE.MeshStandardMaterial({ color: 0x23252a, roughness: 0.92 });
  const chrome = refleter(new THREE.MeshStandardMaterial({ color: 0xe6eaef, roughness: 0.16, metalness: 0.95 }), 1.3);
  const argent = refleter(new THREE.MeshStandardMaterial({ color: b.jante ?? 0xc9ced6, roughness: 0.28, metalness: 0.75 }), 1);
  const blancMat = refleter(new THREE.MeshStandardMaterial({ color: 0xf8f6f0, roughness: 0.32, side: THREE.DoubleSide }), 0.7);
  const rouge = new THREE.MeshStandardMaterial({ color: 0xd8262b, roughness: 0.4 });
  const { L, W, h } = b;
  const z0 = -L / 2;
  const z1 = L / 2;
  const essieu = L / 2 - 0.42;
  const G = GARDE;
  const BISEAU = 0.11;

  // La caisse : un profil lissé (arrière rond, capot qui plonge vers un nez bas).
  const corps = contourLisse([
    [z0 + 0.12, G + 0.02], [0, G + 0.01], [z1 - 0.18, G + 0.02], [z1 - 0.02, G + 0.1], [z1 + 0.02, G + h * 0.36],
    [z1 - 0.08, G + h * 0.6], [z1 - 0.4, G + h * 0.8], [b.c1 + 0.1, G + h * 0.95], [(b.c0 + b.c1) / 2, G + h * 1.0],
    [z0 + 0.24, G + h * 1.0], [z0 + 0.04, G + h * 0.9], [z0 - 0.01, G + h * 0.56], [z0 + 0.03, G + 0.14],
  ]);
  const caisse = new THREE.Mesh(degrader(extruder(corps, W - 0.04, BISEAU), G, G + h * 0.62), peintureVolume);
  g.add(caisse);

  // L'habitacle : une bulle de verre fumé (on voit le pilote dedans), un toit
  // et des montants couleur caisse.
  const hc = G + h * 0.97;
  const cabine = contourLisse([
    [b.c0, hc - 0.04], [(b.c0 + b.c1) / 2, hc - 0.05], [b.c1 + 0.14, hc - 0.04], [b.c1 - 0.06, hc + b.ch * 0.6],
    [b.c1 - 0.2, hc + b.ch], [(b.c0 + b.c1) / 2, hc + b.ch * 1.04], [b.c0 + 0.24, hc + b.ch], [b.c0 + 0.08, hc + b.ch * 0.55],
  ], 70);
  const Wc = W * 0.8;
  const BC = 0.07;
  const bulle = refleter(new THREE.MeshStandardMaterial({
    color: 0x0a141e, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.72, depthWrite: false,
  }), 0.9);
  const vitrage = new THREE.Mesh(extruder(cabine, Wc, BC, 3), bulle);
  vitrage.renderOrder = 1;
  g.add(vitrage);
  // Le toit : un ruban couleur caisse sur le dessus de la bulle.
  g.add(new THREE.Mesh(ruban(cabine, b.c1 - 0.19, b.c0 + 0.25, 0, Wc - BC * 2 + 0.02, BC - 0.004, 14), peinture));
  // Le bandeau en haut du pare-brise, et le même en haut de la lunette.
  const matBandeau = new THREE.MeshStandardMaterial({ map: texteBandeau(), roughness: 0.5 });
  const pareSoleil = new THREE.Mesh(ruban(cabine, b.c1 - 0.03, b.c1 - 0.17, 0, Wc - BC * 2 - 0.02, BC, 8), matBandeau);
  const lunette = new THREE.Mesh(ruban(cabine, b.c0 + 0.24, b.c0 + 0.15, 0, Wc - BC * 2 - 0.04, BC, 6), matBandeau);
  pareSoleil.renderOrder = lunette.renderOrder = 2;
  // (Le texte se lit de devant, et de derrière sur la lunette.)
  const retourner = (geo, u, v) => {
    const a = geo.attributes.uv;
    for (let i = 0; i < a.count; i++) a.setXY(i, u ? 1 - a.getX(i) : a.getX(i), v ? 1 - a.getY(i) : a.getY(i));
    // Face visible vers l'extérieur (le ruban va de l'avant vers l'arrière).
    const idx = geo.index.array;
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    geo.index.needsUpdate = true;
    geo.computeVertexNormals();
  };
  retourner(pareSoleil.geometry, false, false);
  retourner(lunette.geometry, true, true);
  g.add(pareSoleil, lunette);
  const yBas = hc + 0.03;
  const yHaut = hc + b.ch * 0.86;
  const milieu = (b.c0 + b.c1) / 2 - 0.02;
  // Montants : central (B), et un cadre noir autour des vitres.
  for (const sx of [-1, 1]) {
    const x = sx * (Wc / 2 + 0.004);
    g.add(new THREE.Mesh(plaqueFlanc([[milieu - 0.035, yBas - 0.04], [milieu + 0.035, yBas - 0.04], [milieu + 0.035, yHaut + 0.06], [milieu - 0.035, yHaut + 0.06]], x), peinture));
    g.add(new THREE.Mesh(plaqueFlanc([[b.c0 + 0.02, yBas - 0.05], [b.c1 + 0.12, yBas - 0.05], [b.c1 + 0.12, yBas - 0.015], [b.c0 + 0.02, yBas - 0.015]], x), noir));
  }
  // Dedans : tableau de bord, volant, et le pilote au casque blanc.
  const zc = (b.c0 + b.c1) / 2 - 0.06;
  const k = Math.min(0.72, (b.ch + 0.16) / 0.75);
  const tableau = new THREE.Mesh(new THREE.BoxGeometry(Wc - 0.12, 0.08, 0.14), noirMat);
  tableau.position.set(0, hc + 0.02, b.c1 - 0.02);
  g.add(tableau);
  const volant = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 18), noir);
  volant.position.set(0.16, hc - 0.2 + 0.24 * k, zc + 0.5 * k);
  volant.rotation.x = -0.9;
  g.add(volant);
  const qui = pilote({
    hanche: new THREE.Vector3(0.1, 0, 0), epaule: new THREE.Vector3(0.17, 0.42, -0.04), tete: new THREE.Vector3(0, 0.6, -0.02),
    coude: new THREE.Vector3(0.2, 0.2, 0.22), main: new THREE.Vector3(0.12, 0.2, 0.52), genou: new THREE.Vector3(0.12, 0.14, 0.48), pied: new THREE.Vector3(0.1, -0.1, 0.75),
    combi: 0x24272e, accent: b.couleur, casque: 0xf6f4ee,
  });
  qui.scale.setScalar(k);
  qui.position.set(0.16, hc - 0.2, zc);
  g.add(qui);

  // Bandes de course : deux rubans blancs du nez à la poupe, par-dessus le toit.
  for (const x of [-0.11, 0.11]) {
    g.add(new THREE.Mesh(ruban(corps, z1 - 0.06, b.c1 + 0.16, x, 0.085, BISEAU, 24), blancMat));
    g.add(new THREE.Mesh(ruban(corps, b.c0 - 0.02, z0 + 0.06, x, 0.085, BISEAU, 12), blancMat));
    g.add(new THREE.Mesh(ruban(cabine, b.c1 - 0.2, b.c0 + 0.24, x, 0.085, BC, 12), blancMat));
  }

  // Deux ouïes sur le capot.
  for (const x of [-0.3, 0.3]) {
    for (const dz of [0, 0.07]) g.add(new THREE.Mesh(ruban(corps, z1 - 0.5 + dz, z1 - 0.46 + dz, x * (W / 1.12), 0.12, BISEAU + 0.002, 2), noirMat));
  }

  // Flancs : bande, numéro, lignes de portes, prise d'air, rétroviseurs.
  const flanc = W / 2 - 0.02 + 0.004;
  const numero = new THREE.MeshStandardMaterial({ map: disqueNumero(b.numero), transparent: true, roughness: 0.5, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) {
    const x = sx * flanc;
    const zA = -essieu + ROUE + 0.1;
    const zB = essieu - ROUE - 0.1;
    // Une flèche blanche qui file vers l'avant, un liseré de couleur dessous.
    g.add(new THREE.Mesh(plaqueFlanc([[zA, G + h * 0.4], [zB - 0.06, G + h * 0.46], [zB + 0.06, G + h * 0.53], [zB - 0.1, G + h * 0.56], [zA + 0.06, G + h * 0.5]], x), blancMat));
    g.add(new THREE.Mesh(plaqueFlanc([[zA, G + h * 0.33], [zB - 0.1, G + h * 0.385], [zB - 0.14, G + h * 0.405], [zA, G + h * 0.355]], x), accent));
    const disque = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), numero);
    disque.position.set(x + sx * 0.001, G + h * 0.66, (milieu + b.c1) / 2 + 0.02);
    disque.rotation.y = sx * Math.PI / 2;
    g.add(disque);
    // Lignes de portes (fines rainures sombres) et poignée.
    for (const z of [b.c1 + 0.02, milieu]) {
      g.add(new THREE.Mesh(plaqueFlanc([[z - 0.006, G + 0.07], [z + 0.006, G + 0.07], [z + 0.006, G + h * 0.94], [z - 0.006, G + h * 0.94]], x + sx * 0.002), noir));
    }
    g.add(new THREE.Mesh(plaqueFlanc([[milieu + 0.05, G + h * 0.76], [milieu + 0.15, G + h * 0.76], [milieu + 0.15, G + h * 0.8], [milieu + 0.05, G + h * 0.8]], x + sx * 0.002), chrome));
    // Prise d'air derrière la porte.
    g.add(new THREE.Mesh(plaqueFlanc([[milieu - 0.06, G + h * 0.3], [milieu - 0.2, G + h * 0.36], [milieu - 0.2, G + h * 0.5], [milieu - 0.06, G + h * 0.56]], x + sx * 0.002), noirMat));
    // Rétroviseur sur un pied.
    const retro = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), peinture);
    retro.scale.set(1.2, 0.8, 0.7);
    retro.position.set(sx * (Wc / 2 + 0.09), hc + 0.07, b.c1 - 0.02);
    const pied = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.03), noir);
    pied.position.set(sx * (Wc / 2 + 0.04), hc + 0.05, b.c1 - 0.02);
    const miroir = new THREE.Mesh(new THREE.CircleGeometry(0.035, 12), chrome);
    miroir.position.set(sx * (Wc / 2 + 0.09), hc + 0.07, b.c1 - 0.06);
    miroir.rotation.y = Math.PI;
    g.add(retro, pied, miroir);
  }

  // Ailes évasées : une lèvre ronde au-dessus de chaque roue, passage sombre dessous.
  const geoLevre = new THREE.TorusGeometry(ROUE + 0.07, 0.045, 8, 20, Math.PI).rotateY(Math.PI / 2);
  const geoAile = new THREE.CylinderGeometry(ROUE + 0.08, ROUE + 0.08, 0.2, 18, 1, true, 0, Math.PI).rotateZ(Math.PI / 2);
  degrader(geoLevre, G, G + h * 0.62, ROUE);
  degrader(geoAile, G, G + h * 0.62, ROUE);
  const peintureAile = peintureVernie(b.couleur, { rugosite: 0.3, metal: 0.2 });
  peintureAile.side = THREE.DoubleSide;
  peintureAile.vertexColors = true;
  const geoPassage = new THREE.CircleGeometry(ROUE + 0.06, 18, 0, Math.PI).rotateY(Math.PI / 2);
  for (const sz of [1, -1]) {
    for (const sx of [-1, 1]) {
      const aile = new THREE.Mesh(geoAile, peintureAile);
      aile.position.set(sx * (W / 2 - 0.05), ROUE, sz * essieu);
      const levre = new THREE.Mesh(geoLevre, peintureVolume);
      levre.position.set(sx * (W / 2 + 0.04), ROUE, sz * essieu);
      const passage = new THREE.Mesh(geoPassage, noirMat);
      passage.position.set(sx * (W / 2 - 0.16), ROUE, sz * essieu);
      g.add(aile, levre, passage);
    }
  }

  // Bas de caisse, lame avant, diffuseur arrière.
  for (const sx of [-1, 1]) {
    const bas = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, essieu * 2 - ROUE * 2 - 0.16), noir);
    bas.position.set(sx * (W / 2 + 0.0), G + 0.05, 0);
    g.add(bas);
  }
  const lame = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, 0.03, 0.16), noir);
  lame.position.set(0, G + 0.005, z1 - 0.04);
  const diffuseur = new THREE.Mesh(new THREE.BoxGeometry(W * 0.8, 0.09, 0.1), noir);
  diffuseur.position.set(0, G + 0.05, z0 + 0.03);
  g.add(lame, diffuseur);
  for (let k = -2; k <= 2; k++) {
    const ailette = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.09, 0.12), noirMat);
    ailette.position.set(k * 0.12, G + 0.05, z0 + 0.0);
    g.add(ailette);
  }

  // Calandre en nid d'abeille, plaques.
  const grille = nidAbeille().clone();
  grille.repeat.set(3, 1);
  grille.needsUpdate = true;
  const nez = (y) => bord(corps, y, 1) + BISEAU;
  const poupe = (y) => bord(corps, y, -1) - BISEAU;
  const yGrille = G + Math.max(0.1, h * 0.26);
  const calandre = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.5, 0.09), new THREE.MeshStandardMaterial({ map: grille, roughness: 0.8 }));
  calandre.position.set(0, yGrille, nez(yGrille) + 0.012);
  const cadre = new THREE.Mesh(new THREE.BoxGeometry(W * 0.52, 0.105, 0.02), chrome);
  cadre.position.set(0, yGrille, nez(yGrille));
  const matPlaque = new THREE.MeshStandardMaterial({ map: textePlaque(), roughness: 0.5 });
  const plaqueAvant = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.065), matPlaque);
  plaqueAvant.position.set(0, G + 0.065, Math.max(nez(G + 0.065), z1 - 0.02) + 0.02);
  const plaqueArriere = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.065), matPlaque);
  plaqueArriere.position.set(0, G + h * 0.42, poupe(G + h * 0.42) - 0.006);
  plaqueArriere.rotation.y = Math.PI;
  g.add(cadre, calandre, plaqueAvant, plaqueArriere);

  // Phares ronds cerclés de chrome, et feux arrière en bandeau (ils s'allument au freinage).
  const reperesFeux = [];
  const phare = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 0.4 });
  const feu = new THREE.MeshStandardMaterial({ color: 0x5a0d0d, emissive: 0xff2a1f, emissiveIntensity: 0.3 });
  const geoPhare = new THREE.SphereGeometry(0.06, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
  const geoCercle = new THREE.TorusGeometry(0.066, 0.014, 6, 18);
  const yPhare = G + h * 0.5;
  for (const sx of [-1, 1]) {
    const zPhare = nez(yPhare) - 0.025;
    const p = new THREE.Mesh(geoPhare, phare);
    p.position.set(sx * (W / 2 - 0.2), yPhare, zPhare);
    p.rotation.x = -0.35;
    const cercle = new THREE.Mesh(geoCercle, chrome);
    cercle.position.copy(p.position);
    cercle.rotation.x = -0.35;
    // Feux de jour : un sourcil lumineux au-dessus du phare, un trait dessous.
    const jour = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.014, 0.01), phare);
    jour.position.set(sx * (W / 2 - 0.2), yPhare - 0.085, nez(yPhare - 0.085) + 0.004);
    const ySourcil = yPhare + 0.085;
    const sourcil = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.016, 0.014), phare);
    sourcil.position.set(sx * (W / 2 - 0.21), ySourcil, nez(ySourcil) - 0.004);
    sourcil.rotation.set(-0.55, 0, sx * 0.18);
    // Feu arrière : un bandeau rouge dans un cadre noir.
    const yFeu = G + h * 0.7;
    const cadreFeu = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.024), noirMat);
    const zFeu = poupe(yFeu);
    cadreFeu.position.set(sx * (W / 2 - 0.22), yFeu, zFeu + 0.0);
    // Trois segments rouges et un feu de recul blanc, côté intérieur.
    const f = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.062, 0.02), feu);
      seg.position.set(sx * (W / 2 - 0.22) + sx * (0.1 - k * 0.075), yFeu + 0.006, zFeu - 0.01);
      f.add(seg);
    }
    const recul = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.02), blancMat);
    recul.position.set(sx * (W / 2 - 0.22) - sx * 0.12, yFeu - 0.012, zFeu - 0.01);
    f.add(recul);
    const repere = new THREE.Object3D(); // d'où partent les traînées en l'air
    repere.position.set(sx * (W / 2 - 0.1), G + h * 0.7, zFeu - 0.03);
    reperesFeux.push(repere);
    g.add(p, cercle, jour, sourcil, cadreFeu, f, repere);
  }

  // Le bandeau lumineux qui relie les feux, sous le coffre (il s'allume avec eux).
  {
    const y = G + h * 0.7 + 0.03;
    const large = W - 0.8;
    const barre = new THREE.Mesh(new THREE.BoxGeometry(large, 0.016, 0.016), feu);
    barre.position.set(0, y, poupe(y) - 0.004);
    g.add(barre);
  }

  // Deux échappements chromés (les flammes du turbo en sortent).
  const geoPot = new THREE.CylinderGeometry(0.045, 0.05, 0.16, 14, 1, true).rotateX(Math.PI / 2);
  const geoFond = new THREE.CircleGeometry(0.04, 12);
  for (const sx of [-1, 1]) {
    const pot = new THREE.Mesh(geoPot, chrome);
    pot.position.set(sx * 0.2, 0.22, z0 - 0.06);
    const fond = new THREE.Mesh(geoFond, noirMat);
    fond.position.set(sx * 0.2, 0.22, z0 - 0.1);
    fond.rotation.y = Math.PI;
    g.add(pot, fond);
  }

  // Aileron : grand sur la sportive, un becquet sur les autres.
  if (b.aileron) {
    const profilAile = new THREE.Shape();
    profilAile.moveTo(-0.14, 0);
    profilAile.quadraticCurveTo(-0.02, 0.05, 0.14, 0.012);
    profilAile.lineTo(0.14, -0.006);
    profilAile.quadraticCurveTo(-0.02, 0.012, -0.14, -0.012);
    profilAile.closePath();
    const geoAileron = new THREE.ExtrudeGeometry(profilAile, { depth: W * 0.96, bevelEnabled: false, curveSegments: 6 });
    geoAileron.translate(0, 0, -W * 0.48);
    geoAileron.rotateY(Math.PI / 2);
    const aileron = new THREE.Mesh(geoAileron, noir);
    aileron.position.set(0, G + h + 0.28, z0 + 0.16);
    aileron.rotation.x = 0.1;
    g.add(aileron);
    for (const sx of [-1, 1]) {
      const pied = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.08), noir);
      pied.position.set(sx * 0.3, G + h + 0.15, z0 + 0.18);
      pied.rotation.x = -0.25;
      const derive = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.13, 0.32), peinture);
      derive.position.set(sx * (W * 0.485), G + h + 0.3, z0 + 0.16);
      g.add(pied, derive);
    }
  } else {
    const becquet = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.03, 0.12), peinture);
    becquet.position.set(0, G + h + 0.03, z0 + 0.1);
    becquet.rotation.x = -0.35;
    g.add(becquet);
  }
  // Antenne fine sur le toit, vers l'arrière.
  const antenne = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.22, 4), noir);
  antenne.position.set(-Wc * 0.25, hc + b.ch + 0.1, b.c0 + 0.3);
  antenne.rotation.x = -0.35;
  g.add(antenne);

  // Roues : pneu au flanc arrondi, jante argent à cinq branches, écrou
  // central, étrier rouge (fixe, il ne tourne pas) ; elles débordent un peu
  // de la caisse ; les avant pivotent pour braquer.
  const geoFondJante = new THREE.CircleGeometry(ROUE * 0.62, 18).rotateY(Math.PI / 2);
  const geoEcrou = new THREE.CylinderGeometry(ROUE * 0.12, ROUE * 0.14, 0.06, 6).rotateZ(Math.PI / 2);
  const geoEtrier = new THREE.BoxGeometry(0.04, 0.1, 0.07);
  const geoDisque = new THREE.CylinderGeometry(ROUE * 0.5, ROUE * 0.5, 0.012, 24).rotateZ(Math.PI / 2);
  const geoRebord = new THREE.TorusGeometry(ROUE * 0.63, 0.012, 5, 24).rotateY(Math.PI / 2);
  const acier = refleter(new THREE.MeshStandardMaterial({ color: 0xa9aeb5, roughness: 0.35, metalness: 0.85 }), 1);
  const roues = [];
  const pivots = [];
  const essieux = [];
  for (const sz of [1, -1]) {
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * (W / 2 - 0.02), ROUE, sz * essieu);
      const roue = new THREE.Group();
      const fond = new THREE.Mesh(geoFondJante, noirMat);
      fond.position.x = sx * 0.0;
      fond.rotation.y = sx > 0 ? 0 : Math.PI;
      const jante = new THREE.Mesh(janteCinq(), argent);
      jante.position.x = sx > 0 ? 0.045 : -0.075;
      const ecrou = new THREE.Mesh(geoEcrou, chrome);
      ecrou.position.x = sx * 0.075;
      // Un rebord de jante poli, qui accroche la lumière.
      const rebord = new THREE.Mesh(geoRebord, chrome);
      rebord.position.x = sx > 0 ? 0.07 : -0.07;
      roue.add(new THREE.Mesh(pneuRond(), pneu), fond, jante, ecrou, rebord);
      roue.userData = { r: ROUE, l: 0.11 };
      // Disque de frein, visible entre les branches.
      const disque = new THREE.Mesh(geoDisque, acier);
      disque.position.x = sx * 0.025;
      pivot.add(disque);
      const etrier = new THREE.Mesh(geoEtrier, rouge);
      etrier.position.set(sx * 0.02, ROUE * 0.3, -sz * ROUE * 0.25);
      pivot.add(etrier, roue);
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
