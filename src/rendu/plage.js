// La plage du village et la vie au-dessus : palmiers penchés vers la mer,
// parasols rayés avec leur serviette, étoiles de mer, un château de sable,
// et des mouettes qui tournent au-dessus de l'île. Tout est léger : quelques
// formes simples, posées une fois ; seules les mouettes bougent.

import * as THREE from "three";
import { RAYON_ILE as RAYON, contourIle } from "../core/geographie.js";
import { ZONES_DECO } from "./deco.js";

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra });
const SABLE_Y = -0.15; // le dessus de la plage

// Ce qui occupe déjà la plage : le ponton, la route du pont, les rochers, les décos.
const OCCUPE = [
  { x: 0, z: 18.5, r: 3 }, // le ponton
  { x: -10.7, z: -10.7, r: 4 }, // la tête du pont
  { x: 17.5, z: 4, r: 2 }, { x: 16.8, z: 6.2, r: 1.5 }, { x: -18, z: 3, r: 2 }, { x: -12, z: 13.5, r: 1.6 },
  { x: 12.5, z: -13, r: 2 }, { x: -16, z: -8.5, r: 1.6 }, { x: 5, z: 17.4, r: 1.4 }, { x: -4.5, z: 17.8, r: 1.6 },
  ...ZONES_DECO.map((z) => ({ ...z, r: z.r + 1 })),
];
const libre = (x, z, marge = 1) => OCCUPE.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + marge);
const surLaPlage = (angle, k = 1.1) => {
  const r = (RAYON + k) * contourIle(angle);
  return { x: Math.cos(angle) * r, z: Math.sin(angle) * r };
};

// Une palme : une feuille longue, nervure au milieu, découpée en folioles.
let geoPalme = null;
function palme() {
  if (geoPalme) return geoPalme;
  const f = new THREE.Shape();
  const L = 1.9;
  f.moveTo(0, 0);
  for (let k = 1; k <= 7; k++) {
    const t = k / 7;
    const l = Math.sin(t * Math.PI) * 0.42 * (1 - t * 0.3);
    f.lineTo(l, t * L - 0.1);
    f.lineTo(l * 0.45, t * L);
  }
  f.lineTo(0, L + 0.05);
  for (let k = 7; k >= 1; k--) {
    const t = k / 7;
    const l = Math.sin(t * Math.PI) * 0.42 * (1 - t * 0.3);
    f.lineTo(-l * 0.45, t * L);
    f.lineTo(-l, t * L - 0.1);
  }
  f.closePath();
  geoPalme = new THREE.ShapeGeometry(f);
  // Elle retombe : plus elle s'éloigne du cœur, plus elle plonge.
  const p = geoPalme.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setZ(i, -0.18 * y * y);
  }
  geoPalme.computeVertexNormals();
  return geoPalme;
}

function palmier(h, penche, graine) {
  const g = new THREE.Group();
  const ecorce = mat(0x9c7348, { flatShading: true });
  const anneau = mat(0x7d5a36, { flatShading: true });
  const feuille = mat(0x3f9a47, { side: THREE.DoubleSide, roughness: 0.8 });
  const feuilleClaire = mat(0x63b54f, { side: THREE.DoubleSide, roughness: 0.8 });
  const noix = mat(0x6b4a2b);
  // Un tronc courbe : des tronçons empilés qui s'inclinent peu à peu.
  const n = 6;
  let x = 0;
  let y = 0;
  let a = 0;
  for (let k = 0; k < n; k++) {
    const l = h / n;
    const r0 = 0.17 - k * 0.012;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r0 - 0.012, r0, l, 7), k % 2 ? anneau : ecorce);
    a += penche / n;
    t.position.set(x + Math.sin(a) * l / 2, y + Math.cos(a) * l / 2, 0);
    t.rotation.z = -a;
    g.add(t);
    x += Math.sin(a) * l;
    y += Math.cos(a) * l;
  }
  // La couronne de palmes, et trois noix de coco.
  const tete = new THREE.Group();
  tete.position.set(x, y, 0);
  for (let f = 0; f < 8; f++) {
    const p = new THREE.Mesh(palme(), f % 2 ? feuilleClaire : feuille);
    const az = (f / 8) * Math.PI * 2 + graine;
    p.rotation.set(-Math.PI / 2 + 0.55 + (f % 2) * 0.25, 0, 0, "YXZ");
    const pivot = new THREE.Group();
    pivot.rotation.y = az;
    pivot.add(p);
    tete.add(pivot);
  }
  for (let k = 0; k < 3; k++) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), noix);
    const az = (k / 3) * Math.PI * 2 + graine;
    c.position.set(Math.cos(az) * 0.12, -0.12, Math.sin(az) * 0.12);
    tete.add(c);
  }
  g.add(tete);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return g;
}

// Un parasol rayé (huit pans de deux couleurs) et sa serviette.
const TEINTES = [[0xe8452c, 0xfaf6ec], [0x2a7fd4, 0xfaf6ec], [0xf2c94c, 0x3aa6a0], [0x9b59b6, 0xfaf6ec]];
function parasol(k) {
  const g = new THREE.Group();
  const [c1, c2] = TEINTES[k % TEINTES.length];
  const mat1 = mat(c1, { roughness: 0.7, side: THREE.DoubleSide });
  const mat2 = mat(c2, { roughness: 0.7, side: THREE.DoubleSide });
  const mat3 = mat(0xdedad0);
  const mat4 = mat(c1, { roughness: 0.8 });
  const mat5 = mat(0xfaf6ec, { roughness: 0.8 });
  const mat7 = mat(0xf2c94c);
  const mat8 = mat(0xe8452c);
  const mat9 = mat(0x2a7fd4);
  const mat0 = mat(0x8a8f96, { metalness: 0.5, roughness: 0.4 });
  const pied = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.9, 6), mat0);
  pied.position.y = 0.95;
  pied.rotation.z = 0.12;
  g.add(pied);
  const toile = new THREE.Group();
  toile.position.set(0.11, 1.85, 0);
  toile.rotation.z = 0.12;
  for (let p = 0; p < 8; p++) {
    const pan = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.35, 1, 1, true, (p / 8) * Math.PI * 2, Math.PI / 4), p % 2 ? mat2 : mat1);
    toile.add(pan);
  }
  const pompon = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), mat3);
  pompon.position.y = 0.19;
  toile.add(pompon);
  g.add(toile);
  // La serviette, à rayures, posée à côté.
  const serviette = new THREE.Group();
  for (let r = 0; r < 5; r++) {
    const bande = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.012, 0.25), r % 2 ? mat5 : mat4);
    bande.position.set(0, 0.006, -0.5 + r * 0.25);
    serviette.add(bande);
  }
  serviette.position.set(0.75, 0, 0.1);
  serviette.rotation.y = 0.3;
  g.add(serviette);
  // Un ballon de plage, parfois.
  if (k % 2 === 0) {
    const ballon = new THREE.Group();
    for (let q = 0; q < 4; q++) {
      const quartier = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8, (q / 4) * Math.PI * 2, Math.PI / 2), [mat7, mat8, mat9, mat5][q]);
      ballon.add(quartier);
    }
    ballon.position.set(-0.55, 0.16, 0.5);
    g.add(ballon);
  }
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return g;
}

function chateauDeSable() {
  const g = new THREE.Group();
  const sable = mat(0xd9bf80, { flatShading: true });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.25, 8), sable);
  base.position.y = 0.12;
  g.add(base);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    const tour = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.4, 6), sable);
    tour.position.set(Math.cos(a) * 0.38, 0.4, Math.sin(a) * 0.38);
    const toit = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.18, 6), sable);
    toit.position.set(Math.cos(a) * 0.38, 0.69, Math.sin(a) * 0.38);
    g.add(tour, toit);
  }
  const donjon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.6, 6), sable);
  donjon.position.y = 0.55;
  const drapeau = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.1), mat(0xe8452c, { side: THREE.DoubleSide }));
  drapeau.position.set(0.09, 1.05, 0);
  const mat0 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 4), mat(0x6b4a2b));
  mat0.position.y = 0.95;
  g.add(donjon, drapeau, mat0);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

export function construirePlage() {
  const g = new THREE.Group();
  // Palmiers : sur le sable, penchés vers le large, jamais sur un passage.
  let k = 0;
  for (const angle of [0.75, 1.05, 2.05, 2.45, 2.9, -0.35, -0.75, -1.25, -1.75, 3.6, -2.95]) {
    const p = surLaPlage(angle, 0.9 + (k % 2) * 0.5);
    if (!libre(p.x, p.z, 0.8)) continue;
    const h = 2.8 + ((k * 37) % 10) / 10;
    const arbre = palmier(h, 0.45 + (k % 3) * 0.12, k);
    arbre.position.set(p.x, SABLE_Y, p.z);
    // Le tronc penche vers +x (local) : on le tourne vers le large.
    arbre.rotation.y = -angle;
    g.add(arbre);
    OCCUPE.push({ x: p.x, z: p.z, r: 1 });
    k++;
  }
  // Parasols et serviettes, par petits groupes.
  let n = 0;
  for (const angle of [1.3, 1.85, -0.1, -1.0, 2.65, 3.3, -2.3]) {
    const p = surLaPlage(angle, 1.15);
    if (!libre(p.x, p.z, 0.6)) continue;
    const ps = parasol(n);
    ps.position.set(p.x, SABLE_Y, p.z);
    ps.rotation.y = -angle + Math.PI / 2;
    g.add(ps);
    OCCUPE.push({ x: p.x, z: p.z, r: 1.2 });
    n++;
  }
  // Un château de sable et des étoiles de mer.
  for (const angle of [1.6, 0.4, -1.5]) {
    const p = surLaPlage(angle, 1.3);
    if (!libre(p.x, p.z, 0.3)) continue;
    const c = chateauDeSable();
    c.position.set(p.x, SABLE_Y, p.z);
    c.rotation.y = angle;
    c.scale.setScalar(0.8);
    g.add(c);
    OCCUPE.push({ x: p.x, z: p.z, r: 0.8 });
    break;
  }
  const etoile = new THREE.Shape();
  for (let q = 0; q < 10; q++) {
    const r = q % 2 ? 0.05 : 0.13;
    const a = (q / 10) * Math.PI * 2;
    if (q === 0) etoile.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else etoile.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const geoEtoile = new THREE.ShapeGeometry(etoile).rotateX(-Math.PI / 2);
  const couleurs = [mat(0xff8a65), mat(0xf06292), mat(0xffb74d)];
  for (let q = 0; q < 14; q++) {
    const angle = q * 0.449 + 0.2;
    const p = surLaPlage(angle, 1.5 + (q % 3) * 0.12);
    if (!libre(p.x, p.z, 0.2)) continue;
    const e = new THREE.Mesh(geoEtoile, couleurs[q % 3]);
    e.position.set(p.x, SABLE_Y + 0.012, p.z);
    e.rotation.y = q;
    g.add(e);
  }
  return g;
}

// Des mouettes qui tournent au-dessus de l'île, ailes qui battent puis planent.
export function creerMouettes(nombre = 6) {
  const groupe = new THREE.Group();
  const blanc = mat(0xf7f7f2, { roughness: 0.6 });
  const gris = mat(0x9aa3ad, { roughness: 0.6, side: THREE.DoubleSide });
  const bec = mat(0xf2a33a);
  const aile = new THREE.BufferGeometry();
  aile.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.1, 0.62, 0.02, -0.12, 0.62, 0.02, -0.12, 0.3, 0.03, 0.12, 0, 0, 0.12], 3));
  aile.computeVertexNormals();
  const oiseaux = [];
  for (let k = 0; k < nombre; k++) {
    const o = new THREE.Group();
    const corps = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.28, 3, 6), blanc);
    corps.rotation.x = Math.PI / 2;
    const b = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.08, 4).rotateX(Math.PI / 2), bec);
    b.position.z = 0.24;
    const gauche = new THREE.Mesh(aile, gris);
    const droite = new THREE.Mesh(aile, gris);
    droite.scale.x = -1;
    o.add(corps, b, gauche, droite);
    groupe.add(o);
    oiseaux.push({
      o, gauche, droite,
      rayon: 9 + (k % 3) * 4 + k * 0.7, hauteur: 9 + (k % 4) * 1.6, vitesse: 0.16 + (k % 3) * 0.05, phase: k * 1.7, sens: k % 2 ? 1 : -1,
    });
  }
  const animer = (t, nuit) => {
    groupe.visible = nuit < 0.6; // la nuit, elles dorment
    if (!groupe.visible) return;
    for (const m of oiseaux) {
      const a = m.phase + t * m.vitesse * m.sens;
      const r = m.rayon + Math.sin(t * 0.3 + m.phase) * 2;
      m.o.position.set(Math.cos(a) * r, m.hauteur + Math.sin(t * 0.7 + m.phase) * 0.8, Math.sin(a) * r);
      m.o.rotation.y = -a + (m.sens > 0 ? 0 : Math.PI);
      m.o.rotation.z = m.sens * 0.25;
      // Quelques battements, puis on plane.
      const bat = Math.sin(t * 0.9 + m.phase) > 0.2 ? Math.sin(t * 11 + m.phase) * 0.5 : 0.08;
      m.gauche.rotation.z = bat;
      m.droite.rotation.z = -bat;
    }
  };
  return { groupe, animer };
}
