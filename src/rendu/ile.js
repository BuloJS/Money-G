// L'île : terre, plage, mer, place, chemins et décor low-poly.

import * as THREE from "three";
import { ZONES_DECO } from "./deco.js";

// Emplacements fixes (x, z) et orientation de la façade (radians, 0 = vers +z,
// c'est-à-dire vers la plage sud). Les bâtiments du sud regardent la mer et le
// ponton plutôt que la place : depuis la caméra de départ, on voit leur façade.
export const EMPLACEMENTS = {
  mairie: { x: 0, z: -7.5, rot: 0 },
  maison: { x: -9, z: -1, rot: Math.PI / 2 },
  bourse: { x: 9, z: -1.5, rot: -0.35 },
  cinema: { x: -5.5, z: 7, rot: 0.35 },
  bar: { x: 6, z: 7, rot: -0.35 },
  cartes: { x: -12.8, z: 4, rot: Math.atan2(12.8, -4) }, // espace cartes, près de la Maison
  sci1: { x: 3.5, z: -13.8, rot: 0.35 },
  sci2: { x: 9.5, z: -10.5, rot: 0.2 },
  sci3: { x: 13, z: -5.5, rot: 0 },
};

const RAYON = 17;
const NIVEAU_MER = -0.55;

function contour(angle) {
  return 1 + 0.06 * Math.sin(3 * angle) + 0.04 * Math.sin(5 * angle + 1) + 0.03 * Math.cos(7 * angle);
}

// Cylindre déformé selon le contour de l'île.
function galette(rayonHaut, rayonBas, hauteur, materiau) {
  const geo = new THREE.CylinderGeometry(rayonHaut, rayonBas, hauteur, 48, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const f = contour(Math.atan2(z, x));
    pos.setX(i, x * f);
    pos.setZ(i, z * f);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, materiau);
  m.receiveShadow = true;
  return m;
}

export function construireIle() {
  const ile = new THREE.Group();
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true, ...extra });

  const matHerbe = mat(0x86c35e);
  const herbe = galette(RAYON, RAYON + 0.6, 2, matHerbe);
  herbe.position.y = -1;
  const sable = galette(RAYON + 2, RAYON + 3.5, 3, mat(0xe8d39c));
  sable.position.y = -1.65;
  const fond = galette(RAYON + 3.5, RAYON + 7, 4, mat(0xc9b27a));
  fond.position.y = -4.6;
  ile.add(herbe, sable, fond);

  // Place centrale et chemins vers chaque emplacement.
  const pave = new THREE.MeshStandardMaterial({ color: 0xd8c7a1, roughness: 1 });
  const place = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.06, 32), pave);
  place.position.y = 0.03;
  place.receiveShadow = true;
  ile.add(place);
  for (const e of Object.values(EMPLACEMENTS)) {
    const longueur = Math.hypot(e.x, e.z);
    const chemin = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, longueur), pave);
    chemin.position.set(e.x / 2, 0.025, e.z / 2);
    chemin.rotation.y = Math.atan2(e.x, e.z);
    chemin.receiveShadow = true;
    ile.add(chemin);
  }
  // Chemin vers le ponton, au sud.
  const versPonton = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 15), pave);
  versPonton.position.set(0, 0.025, 10);
  versPonton.receiveShadow = true;
  ile.add(versPonton);

  const arbres = construireArbres();
  ile.add(construirePonton(), arbres, construireRochers());
  // Ce que les saisons repeignent (voir saisons.js).
  ile.userData.saison = { herbe: matHerbe, ...arbres.userData };
  return ile;
}

function construirePonton() {
  const g = new THREE.Group();
  const bois = new THREE.MeshStandardMaterial({ color: 0x9a6a3c, roughness: 1 });
  for (let i = 0; i < 14; i++) {
    const planche = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.42), bois);
    planche.position.set(0, -0.05, 17.6 + i * 0.5);
    planche.castShadow = planche.receiveShadow = true;
    g.add(planche);
  }
  for (const z of [18, 21, 24]) {
    for (const x of [-1, 1]) {
      const pieu = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2, 6), bois);
      pieu.position.set(x, -0.9, z);
      g.add(pieu);
    }
  }
  // Une barque amarrée.
  const coque = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 0.45, 2.8, 8, 1, false, 0, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xc8553d, roughness: 0.8, side: THREE.DoubleSide, flatShading: true }),
  );
  coque.rotation.set(Math.PI / 2, 0, Math.PI);
  coque.position.set(2.3, NIVEAU_MER + 0.35, 22);
  coque.castShadow = true;
  g.add(coque);
  return g;
}

// Positions des arbres : en couronne, en évitant les emplacements et les chemins.
function positionsArbres() {
  const libres = [];
  const occupe = (x, z) =>
    Object.values(EMPLACEMENTS).some((e) => Math.hypot(x - e.x, z - e.z) < 4.2) ||
    Math.hypot(x, z) < 4.5 ||
    Math.hypot(x + 7.6, z + 5.1) < 2.8 || // garage et allée de la Maison
    ZONES_DECO.some((d) => Math.hypot(x - d.x, z - d.z) < d.r) ||
    (Math.abs(x) < 1.6 && z > 3);
  let k = 0;
  for (let anneau = 0; anneau < 3; anneau++) {
    const r = 10.5 + anneau * 2.3;
    const n = 18 + anneau * 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + anneau * 0.37;
      const h = Math.sin(k++ * 12.9898) * 43758.5453;
      const jitter = h - Math.floor(h);
      const rr = (r + (jitter - 0.5) * 1.4) * contour(a);
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      if (rr > RAYON * contour(a) - 1.2 || occupe(x, z) || jitter < 0.3) continue;
      libres.push({ x, z, taille: 0.75 + jitter * 0.6, sorte: k % 3 });
    }
  }
  return libres;
}

function construireArbres() {
  const g = new THREE.Group();
  const arbres = positionsArbres();
  const tronc = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.12, 0.18, 1, 6),
    new THREE.MeshStandardMaterial({ color: 0x7a5533, roughness: 1 }),
    arbres.length,
  );
  const feuillus = arbres.filter((a) => a.sorte !== 0);
  const sapins = arbres.filter((a) => a.sorte === 0);
  // Feuillage blanc teinté arbre par arbre (couleur d'instance) : les saisons
  // n'ont qu'à changer ces couleurs.
  const boules = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.85, 0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }),
    feuillus.length,
  );
  const cones = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.75, 1.9, 7),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }),
    sapins.length,
  );
  const vert = new THREE.Color(0x4f9a3d);
  feuillus.forEach((_, i) => boules.setColorAt(i, vert));
  const sapin = new THREE.Color(0x3c7f44);
  sapins.forEach((_, i) => cones.setColorAt(i, sapin));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  arbres.forEach((a, i) => {
    m.compose(p.set(a.x, 0.5 * a.taille, a.z), q, s.set(a.taille, a.taille, a.taille));
    tronc.setMatrixAt(i, m);
  });
  feuillus.forEach((a, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a.x);
    m.compose(p.set(a.x, 1.5 * a.taille, a.z), q, s.set(a.taille, a.taille * 0.95, a.taille));
    boules.setMatrixAt(i, m);
  });
  q.identity();
  sapins.forEach((a, i) => {
    m.compose(p.set(a.x, 1.75 * a.taille, a.z), q, s.set(a.taille, a.taille, a.taille));
    cones.setMatrixAt(i, m);
  });
  for (const im of [tronc, boules, cones]) {
    im.castShadow = true;
    im.receiveShadow = true;
    g.add(im);
  }
  g.userData = { boules, cones, feuillus, sapins };
  return g;
}

function construireRochers() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x9a968c, roughness: 1, flatShading: true });
  const geo = new THREE.DodecahedronGeometry(0.8, 0);
  const places = [
    [17.5, 4, 1.3], [16.8, 6.2, 0.8], [-18, 3, 1.1], [-12, 13.5, 0.9],
    [12.5, -13, 1.2], [-16, -8.5, 0.9], [5, 17.4, 0.7], [-4.5, 17.8, 1],
  ];
  for (const [x, z, t] of places) {
    const r = new THREE.Mesh(geo, mat);
    r.position.set(x, -0.2, z);
    r.scale.set(t * 1.2, t * 0.7, t);
    r.rotation.y = x;
    r.castShadow = r.receiveShadow = true;
    g.add(r);
  }
  return g;
}

// La mer : un plan dont les sommets ondulent. L'ombrage plat (flatShading)
// calcule les normales dans le shader : pas besoin de les recalculer.
export function construireMer() {
  const geo = new THREE.PlaneGeometry(140, 140, 56, 56);
  geo.rotateX(-Math.PI / 2);
  const mer = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      color: 0x3aa6c8, roughness: 0.35, metalness: 0.05, flatShading: true, transparent: true, opacity: 0.9,
    }),
  );
  mer.position.y = NIVEAU_MER;
  mer.receiveShadow = true;
  const base = Float32Array.from(geo.attributes.position.array);
  mer.userData.onduler = (t) => {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      const z = base[i * 3 + 2];
      pos.setY(i, 0.12 * Math.sin(x * 0.35 + t * 1.1) + 0.1 * Math.cos(z * 0.3 + t * 0.8));
    }
    pos.needsUpdate = true;
  };
  return mer;
}
