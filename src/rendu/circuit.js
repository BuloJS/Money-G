// L'île du circuit au nord-ouest et le pont qui y mène : île, piste goudronnée
// à vibreurs rouges et blancs, ligne de départ en damier sous une arche,
// tribune, piles de pneus, et le pont en arc. Tout vient de core/geographie.js.

import * as THREE from "three";
import {
  ILE_CIRCUIT, NIVEAU_MER, PISTE, PONT, contourCircuit, hauteurPont, piste, routeAcces,
} from "../core/geographie.js";
import { pointilles, segmentRoute } from "./ile.js";
import { panneau } from "./blocs.js";

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...extra });
const goudron = mat(0x3f444c, { flatShading: false });
const blanc = mat(0xf4f1ea);
const rouge = mat(0xd8413a);
const bois = mat(0x9a6a3c);
const metal = mat(0x8b939c, { roughness: 0.5 });
const pneu = mat(0x23262b);

function galette(rayonHaut, rayonBas, hauteur, materiau) {
  const geo = new THREE.CylinderGeometry(rayonHaut, rayonBas, hauteur, 48, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const f = contourCircuit(Math.atan2(pos.getZ(i), pos.getX(i)));
    pos.setX(i, pos.getX(i) * f);
    pos.setZ(i, pos.getZ(i) * f);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, materiau);
  m.receiveShadow = true;
  return m;
}

// Un ruban le long d'une boucle de points, entre deux décalages latéraux
// (gauche et droite de l'axe), posé à la hauteur y.
function ruban(pts, d0, d1, y, materiau, { couleurs = null } = {}) {
  const n = pts.length;
  const pos = [];
  const col = [];
  const index = [];
  for (let i = 0; i <= n; i++) {
    const p = pts[i % n];
    const a = pts[(i + n - 1) % n];
    const b = pts[(i + 1) % n];
    let tx = b.x - a.x;
    let tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    // Normale à gauche du sens de la piste.
    const nx = tz;
    const nz = -tx;
    pos.push(p.x + nx * d0, y, p.z + nz * d0, p.x + nx * d1, y, p.z + nz * d1);
    if (couleurs) {
      const c = couleurs[Math.floor(i / 2) % couleurs.length];
      col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
    if (i < n) {
      const k = i * 2;
      index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  if (couleurs) geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // Selon le sens de la boucle, le dessus peut être à l'envers : on garde les deux faces.
  const m = new THREE.Mesh(geo, materiau);
  m.material.side = THREE.DoubleSide;
  m.receiveShadow = true;
  return m;
}

// L'arche de départ, un damier au sol et un bandeau « MONEY-G GP ».
function arche(p, q) {
  const g = new THREE.Group();
  const l = PISTE.largeur + 1.6;
  for (const s of [-1, 1]) {
    const poteau = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.4, 0.35), rouge);
    poteau.position.set((s * l) / 2, 1.7, 0);
    poteau.castShadow = true;
    g.add(poteau);
  }
  const toile = document.createElement("canvas");
  toile.width = 512;
  toile.height = 64;
  const c = toile.getContext("2d");
  c.fillStyle = "#d8413a";
  c.fillRect(0, 0, 512, 64);
  c.fillStyle = "#fff";
  c.font = "bold 40px system-ui, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("🏁  MONEY-G  GP  🏁", 256, 34);
  const texture = new THREE.CanvasTexture(toile);
  texture.colorSpace = THREE.SRGBColorSpace;
  const bandeau = new THREE.Mesh(new THREE.BoxGeometry(l + 0.4, 0.7, 0.2), [rouge, rouge, rouge, rouge,
    new THREE.MeshStandardMaterial({ map: texture }), new THREE.MeshStandardMaterial({ map: texture })]);
  bandeau.position.y = 3.3;
  bandeau.castShadow = true;
  g.add(bandeau);
  // Damier au sol.
  const cases = 8;
  for (let i = 0; i < cases; i++) {
    for (let j = 0; j < 2; j++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(PISTE.largeur / cases, 0.02, 0.4), (i + j) % 2 ? blanc : pneu);
      m.position.set(-PISTE.largeur / 2 + (i + 0.5) * (PISTE.largeur / cases), 0.06, (j - 0.5) * 0.4);
      g.add(m);
    }
  }
  g.position.set(p.x, 0, p.z);
  g.rotation.y = Math.atan2(q.x - p.x, q.z - p.z);
  return g;
}

// Tribune : des gradins colorés, un toit, face à la ligne droite.
function tribune() {
  const g = new THREE.Group();
  const teintes = [0x3d7fd8, 0xf2c94c, 0xd8413a, 0x3f8f4f];
  for (let r = 0; r < 4; r++) {
    const gradin = new THREE.Mesh(new THREE.BoxGeometry(7, 0.45, 0.8), mat(0xcfd3d8));
    gradin.position.set(0, 0.22 + r * 0.45, -r * 0.8);
    gradin.castShadow = gradin.receiveShadow = true;
    g.add(gradin);
    // Des spectateurs : des boules de couleur.
    for (let k = 0; k < 9; k++) {
      if ((k * 7 + r * 3) % 4 === 0) continue;
      const tete = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), mat(teintes[(k + r) % 4]));
      tete.position.set(-3.1 + k * 0.78, 0.62 + r * 0.45, -r * 0.8);
      g.add(tete);
    }
  }
  for (const x of [-3.4, 3.4]) {
    const pied = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3.4, 0.15), metal);
    pied.position.set(x, 1.7, -2.8);
    g.add(pied);
  }
  const toit = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.12, 3.6), mat(0xd8413a));
  toit.position.set(0, 3.4, -1.3);
  toit.rotation.x = -0.12;
  toit.castShadow = true;
  g.add(toit);
  return g;
}

function pilePneus(x, z) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.14, 6, 12), i === 1 ? rouge : pneu);
    t.rotation.x = Math.PI / 2;
    t.position.y = 0.14 + i * 0.26;
    g.add(t);
  }
  g.position.set(x, 0, z);
  return g;
}

// Le pont : un tablier en arc fait de tronçons, des garde-corps, des piles
// qui plongent dans l'eau, et des lanternes aux deux bouts.
function construirePont() {
  const g = new THREE.Group();
  const n = 16;
  const dx = (PONT.x1 - PONT.x0) / PONT.longueur;
  const dz = (PONT.z1 - PONT.z0) / PONT.longueur;
  const point = (u) => ({ x: PONT.x0 + dx * u * PONT.longueur, y: hauteurPont(u), z: PONT.z0 + dz * u * PONT.longueur });
  const ligne = mat(0xf2efe4);
  for (let i = 0; i < n; i++) {
    const a = point(i / n);
    const b = point((i + 1) / n);
    const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const t = new THREE.Group();
    t.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    t.rotation.order = "YXZ";
    t.rotation.y = PONT.cap;
    t.rotation.x = -Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
    const tablier = new THREE.Mesh(new THREE.BoxGeometry(PONT.largeur, 0.3, l + 0.05), goudron);
    tablier.position.y = -0.12;
    tablier.castShadow = tablier.receiveShadow = true;
    t.add(tablier);
    if (i % 2 === 0) {
      const tiret = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, l * 0.6), ligne);
      tiret.position.y = 0.04;
      t.add(tiret);
    }
    for (const s of [-1, 1]) {
      const rambarde = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, l + 0.05), blanc);
      rambarde.position.set((s * PONT.largeur) / 2, 0.75, 0);
      t.add(rambarde);
      const montant = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.75, 0.1), blanc);
      montant.position.set((s * PONT.largeur) / 2, 0.37, 0);
      t.add(montant);
    }
    g.add(t);
  }
  for (const f of PONT.piles) {
    const p = point(f);
    for (const s of [-1, 1]) {
      const h = p.y - NIVEAU_MER + 1.5;
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, h, 8), mat(0xb9b1a3));
      pile.position.set(p.x + dz * s * (PONT.largeur / 2 - 0.3), p.y - 0.25 - h / 2, p.z - dx * s * (PONT.largeur / 2 - 0.3));
      pile.castShadow = true;
      g.add(pile);
    }
  }
  return g;
}

// Le panneau à l'entrée du pont, côté village : on le touche pour le circuit.
function panneauCircuit() {
  const p = panneau("Circuit", "🏁 par le pont");
  const dx = (PONT.x1 - PONT.x0) / PONT.longueur;
  const dz = (PONT.z1 - PONT.z0) / PONT.longueur;
  p.position.set(PONT.x0 + dz * 2.9 + dx * 0.6, 0, PONT.z0 - dx * 2.9 + dz * 0.6);
  p.rotation.y = Math.PI / 4; // face à la caméra de départ
  p.userData.id = "circuit";
  return p;
}

// Renvoie le groupe et les obstacles que la voiture doit éviter sur l'île.
export function construireArchipel() {
  const g = new THREE.Group();
  const ile = new THREE.Group();
  ile.position.set(ILE_CIRCUIT.x, 0, ILE_CIRCUIT.z);
  const herbe = galette(ILE_CIRCUIT.rayon, ILE_CIRCUIT.rayon + 0.6, 2, mat(0x8fc965, { flatShading: true, roughness: 1 }));
  herbe.position.y = -1;
  const sable = galette(ILE_CIRCUIT.plage, ILE_CIRCUIT.plage + 1.5, 3, mat(0xe8d39c, { roughness: 1 }));
  sable.position.y = -1.65;
  const fond = galette(ILE_CIRCUIT.plage + 1.5, ILE_CIRCUIT.plage + 5, 4, mat(0xc9b27a, { roughness: 1 }));
  fond.position.y = -4.6;
  ile.add(herbe, sable, fond);
  g.add(ile);

  const pts = piste();
  const n = pts.length;
  const demi = PISTE.largeur / 2;
  g.add(ruban(pts, -demi, demi, 0.04, goudron));
  // Vibreurs : rouge et blanc en alternance, de chaque côté.
  const vibreur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const alternance = [new THREE.Color(0xd8413a), new THREE.Color(0xf4f1ea)];
  g.add(ruban(pts, demi, demi + 0.55, 0.05, vibreur, { couleurs: alternance }));
  g.add(ruban(pts, -demi - 0.55, -demi, 0.05, vibreur.clone(), { couleurs: alternance }));
  // Ligne blanche au milieu, en tirets.
  for (let i = 0; i < n; i += 4) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.9), blanc);
    t.position.set(a.x, 0.06, a.z);
    t.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    g.add(t);
  }

  const acces = routeAcces();
  g.add(segmentRoute(acces, goudron, 0.035));
  g.add(pointilles(acces, mat(0xf2efe4), 0.045));
  g.add(arche(pts[0], pts[1]));

  // Tribune en face de la ligne de départ, de l'autre côté de la piste.
  const obstacles = [];
  const p0 = pts[0];
  const p1 = pts[1];
  const tx = p1.x - p0.x;
  const tz = p1.z - p0.z;
  const lt = Math.hypot(tx, tz);
  const vx = ILE_CIRCUIT.x - p0.x;
  const vz = ILE_CIRCUIT.z - p0.z;
  // Côté intérieur de la boucle (vers le centre de l'île).
  let nx = tz / lt;
  let nz = -tx / lt;
  if (nx * vx + nz * vz < 0) {
    nx = -nx;
    nz = -nz;
  }
  const t = tribune();
  const tribX = p0.x + nx * (demi + 3.4);
  const tribZ = p0.z + nz * (demi + 3.4);
  t.position.set(tribX, 0, tribZ);
  t.rotation.y = Math.atan2(-nx, -nz); // gradins tournés vers la piste
  g.add(t);
  obstacles.push({ x: tribX + nx * 1.2, z: tribZ + nz * 1.2, rot: t.rotation.y, hx: 3.6, hz: 1.9, h: 99 });
  // Poteaux de l'arche.
  for (const s of [-1, 1]) {
    obstacles.push({ x: p0.x + nx * s * (demi + 0.8), z: p0.z + nz * s * (demi + 0.8), r: 0.3, h: 99 });
  }
  // Piles de pneus à l'extérieur des virages serrés.
  for (const i of [18, 42, 66, 90, 108]) {
    const p = pts[i];
    const dxc = p.x - ILE_CIRCUIT.x;
    const dzc = p.z - ILE_CIRCUIT.z;
    const l = Math.hypot(dxc, dzc) || 1;
    const x = p.x + (dxc / l) * (demi + 1.4);
    const z = p.z + (dzc / l) * (demi + 1.4);
    g.add(pilePneus(x, z));
    obstacles.push({ x, z, r: 0.5, h: 99 });
  }
  // Fanions autour.
  const teintes = [0xd8413a, 0xf2c94c, 0x3d7fd8];
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + 0.3;
    const r = (ILE_CIRCUIT.rayon - 0.6) * contourCircuit(a);
    const x = ILE_CIRCUIT.x + Math.cos(a) * r;
    const z = ILE_CIRCUIT.z + Math.sin(a) * r;
    const mat2 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 5), metal);
    mat2.position.set(x, 1.2, z);
    const fanion = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), mat(teintes[k % 3], { side: THREE.DoubleSide }));
    fanion.position.set(x + 0.4, 2.1, z);
    g.add(mat2, fanion);
  }

  g.add(construirePont(), panneauCircuit());
  g.userData.obstacles = obstacles;
  return g;
}
