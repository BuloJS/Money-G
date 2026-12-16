// La déco achetée : chaque objet est construit une fois, à un endroit fixe,
// et ne devient visible qu'une fois acheté. Certains vivent la nuit
// (lampadaires, lampions, phare, feu de camp).

import * as THREE from "three";
import { bloc, cylindre, couleurs } from "./blocs.js";
import { construireJetski } from "./jetski.js";
import { DEPART } from "../core/jetski.js";

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });
const deg = (d) => (d * Math.PI) / 180;
const surCercle = (r, angle) => [Math.cos(deg(angle)) * r, Math.sin(deg(angle)) * r];

// Endroits réservés (les arbres les évitent, achetés ou non).
export const ZONES_DECO = [
  { x: 15.4, z: 4.6, r: 2.2 }, // phare
  { x: -5, z: 15.4, r: 1.8 }, // feu de camp
  { x: 3.3, z: 11.6, r: 2.2 }, // kiosque
];

const lueur = mat(0xffd27a, { emissive: 0xffb347, emissiveIntensity: 0.2 });
const lampion = mat(0xe8452c, { emissive: 0xff6a2a, emissiveIntensity: 0.2 });
const flamme = mat(0xffa21f, { emissive: 0xff7a00, emissiveIntensity: 1.2 });
const eau = mat(0x7fd0f0, { transparent: true, opacity: 0.85, emissive: 0x1d5a78, emissiveIntensity: 0.2 });
const faisceau = new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });

function fleurs() {
  const g = new THREE.Group();
  const teintes = [0xe8457a, 0xf2c94c, 0xffffff, 0x9b59b6, 0xff7f50];
  for (const a of [70, 110, 250]) {
    const [x, z] = surCercle(3.75, a);
    g.add(cylindre(0.55, 0.16, couleurs.terre, x, 0, z, 10));
    for (let i = 0; i < 7; i++) {
      const b = deg(i * 51 + a);
      const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), mat(teintes[(i + a) % teintes.length]));
      f.position.set(x + Math.cos(b) * 0.32, 0.26, z + Math.sin(b) * 0.32);
      g.add(f);
    }
    g.add(bloc(0.1, 0.14, 0.1, couleurs.haie, x, 0.16, z));
  }
  return g;
}

function bancs() {
  const g = new THREE.Group();
  const bois = mat(0x9a6a3c);
  for (const a of [20, 155, 228]) {
    const [x, z] = surCercle(2.75, a);
    const b = new THREE.Group();
    b.add(bloc(1.1, 0.08, 0.38, bois, 0, 0.36, 0));
    b.add(bloc(1.1, 0.3, 0.06, bois, 0, 0.44, -0.18));
    for (const sx of [-0.45, 0.45]) b.add(bloc(0.08, 0.36, 0.34, couleurs.metal, sx, 0, 0));
    b.position.set(x, 0.06, z);
    b.rotation.y = Math.atan2(-x, -z); // tourné vers la fontaine
    g.add(b);
  }
  return g;
}

function lampadaire(x, z) {
  const g = new THREE.Group();
  g.add(cylindre(0.06, 2.1, couleurs.metal, x, 0, z, 8));
  g.add(bloc(0.32, 0.08, 0.32, couleurs.metal, x, 2.1, z));
  const tete = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), lueur);
  tete.position.set(x, 2.02, z);
  g.add(tete);
  return g;
}

function lampadaires() {
  const g = new THREE.Group();
  for (const [ex, ez] of [[0, -7.5], [-9, -1], [9, -1.5], [-5.5, 7], [6, 7], [0, 16]]) {
    const d = Math.hypot(ex, ez);
    const r = Math.min(5.4, d - 3.2);
    const ux = ex / d;
    const uz = ez / d;
    g.add(lampadaire(ux * r - uz * 0.95, uz * r + ux * 0.95));
  }
  return g;
}

function voilier() {
  const g = new THREE.Group();
  const coque = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.35, 2.6, 8, 1, false, 0, Math.PI), mat(0xf4f1ea, { side: THREE.DoubleSide }));
  coque.rotation.set(Math.PI / 2, 0, Math.PI);
  coque.position.y = 0.3;
  g.add(coque);
  g.add(bloc(1.0, 0.06, 2.2, mat(0x9a6a3c), 0, 0.28, 0));
  g.add(cylindre(0.05, 3.2, mat(0x9a6a3c), 0, 0.3, 0.2, 6));
  const voile = new THREE.BufferGeometry();
  voile.setAttribute("position", new THREE.Float32BufferAttribute([0, 0.7, 0.15, 0, 3.3, 0.25, 0, 0.7, -1.2], 3));
  voile.computeVertexNormals();
  const v = new THREE.Mesh(voile, mat(0xffffff, { side: THREE.DoubleSide }));
  v.castShadow = true;
  g.add(v);
  g.position.set(-3.1, -0.55, 21.3);
  g.userData.flotte = true;
  return g;
}

function fontaine() {
  const g = new THREE.Group();
  g.add(cylindre(1.2, 0.35, couleurs.colonne, 0, 0.03, 0, 16));
  g.add(cylindre(1.0, 0.06, eau, 0, 0.36, 0, 16));
  g.add(cylindre(0.18, 0.9, couleurs.colonne, 0, 0.36, 0, 8));
  g.add(cylindre(0.45, 0.12, couleurs.colonne, 0, 1.2, 0, 12));
  const jet = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 8), eau);
  jet.position.y = 1.65;
  g.add(jet);
  g.userData.jet = jet;
  return g;
}

function phare() {
  const g = new THREE.Group();
  g.add(cylindre(1.4, 0.4, mat(0x8a8f96), 0, -0.2, 0, 8)); // rocher
  for (let i = 0; i < 4; i++) {
    const r = 0.62 - i * 0.07;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.07, r, 1.1, 12), i % 2 ? couleurs.blanc : couleurs.rouge);
    t.position.y = 0.2 + i * 1.1 + 0.55;
    t.castShadow = true;
    g.add(t);
  }
  g.add(cylindre(0.45, 0.1, couleurs.metal, 0, 4.6, 0, 12));
  const lanterne = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.5, 10), lueur);
  lanterne.position.y = 4.95;
  g.add(lanterne);
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.45, 10), couleurs.rouge).translateY(5.42));
  // Faisceau qui tourne, visible la nuit.
  const rayon = new THREE.Mesh(new THREE.ConeGeometry(0.8, 10, 16, 1, true), faisceau);
  rayon.rotation.z = Math.PI / 2;
  rayon.position.x = 5.1;
  const pivot = new THREE.Group();
  pivot.position.y = 4.95;
  pivot.add(rayon);
  g.add(pivot);
  g.userData.pivot = pivot;
  g.position.set(15.4, 0, 4.6);
  return g;
}

function fanions() {
  const g = new THREE.Group();
  const teintes = [couleurs.rouge, couleurs.blanc, couleurs.bleu, couleurs.orange, couleurs.vert];
  for (const [a1, a2] of [[20, 200], [110, 290]]) {
    const p1 = surCercle(3.4, a1);
    const p2 = surCercle(3.4, a2);
    for (const [x, z] of [p1, p2]) g.add(cylindre(0.05, 2.7, couleurs.metal, x, 0, z, 6));
    const n = 16;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = p1[0] + (p2[0] - p1[0]) * t;
      const z = p1[1] + (p2[1] - p1[1]) * t;
      const y = 2.65 - Math.sin(t * Math.PI) * 0.55;
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 3), teintes[i % teintes.length]);
      f.rotation.x = Math.PI;
      f.rotation.y = Math.atan2(p2[0] - p1[0], p2[1] - p1[1]);
      f.position.set(x, y - 0.16, z);
      g.add(f);
    }
  }
  return g;
}

function lampions() {
  const g = new THREE.Group();
  for (let z = 5; z <= 14.5; z += 2.4) {
    for (const x of [-1.15, 1.15]) {
      g.add(cylindre(0.035, 1.5, couleurs.piquet, x, 0, z, 6));
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), lampion);
      l.scale.y = 1.25;
      l.position.set(x, 1.38, z);
      g.add(l);
    }
  }
  return g;
}

function feu() {
  const g = new THREE.Group();
  const bois = mat(0x6b4423);
  for (let i = 0; i < 3; i++) {
    const b = cylindre(0.08, 0.9, bois, 0, 0.05, 0, 6);
    b.rotation.z = Math.PI / 2;
    b.rotation.y = deg(i * 60);
    b.position.y = 0.1;
    g.add(b);
  }
  for (let i = 0; i < 6; i++) {
    const a = deg(i * 60);
    g.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), mat(0x8a8f96)).translateX(Math.cos(a) * 0.55).translateZ(Math.sin(a) * 0.55).translateY(0.07));
  }
  const flammes = new THREE.Group();
  for (const [x, z, h] of [[0, 0, 0.7], [0.12, 0.08, 0.45], [-0.1, -0.06, 0.5]]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.16, h, 6), flamme);
    f.position.set(x, 0.15 + h / 2, z);
    flammes.add(f);
  }
  g.add(flammes);
  const lumiere = new THREE.PointLight(0xff8a2a, 0, 7, 1.6);
  lumiere.position.y = 0.8;
  g.add(lumiere);
  for (const [x, z] of [[1.1, 0.3], [-0.9, 0.7]]) g.add(bloc(0.7, 0.25, 0.3, bois, x, 0, z)); // bûches-bancs
  g.userData.flammes = flammes;
  g.userData.lumiere = lumiere;
  g.position.set(-5, -0.05, 15.4);
  return g;
}

function kiosque() {
  const g = new THREE.Group();
  g.add(cylindre(1.5, 0.3, couleurs.colonne, 0, 0, 0, 8));
  for (let i = 0; i < 8; i++) {
    const a = deg(i * 45 + 22.5);
    g.add(cylindre(0.06, 1.7, couleurs.blanc, Math.cos(a) * 1.25, 0.3, Math.sin(a) * 1.25, 6));
  }
  const toitK = new THREE.Mesh(new THREE.ConeGeometry(1.8, 0.9, 8), couleurs.vert);
  toitK.position.y = 2.45;
  toitK.castShadow = true;
  g.add(toitK);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), couleurs.or).translateY(2.95));
  // Un pupitre et un tuba doré.
  g.add(bloc(0.4, 0.7, 0.05, couleurs.metal, 0, 0.3, 0.3));
  const tuba = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 6, 12), couleurs.or);
  tuba.position.set(-0.4, 0.8, -0.2);
  g.add(tuba);
  g.position.set(3.3, 0, 11.6);
  return g;
}

// Le jet ski attend au bout du ponton, nez vers le large. On le touche pour
// partir en balade ; pendant la balade, l'engin amarré disparaît.
function jetski() {
  const g = new THREE.Group();
  const engin = construireJetski();
  g.add(engin);
  // Une bouée d'amarrage et son bout.
  const bouee = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.08, 6, 12), mat(0xe8452c));
  bouee.rotation.x = Math.PI / 2;
  bouee.position.set(-0.75, 0.2, -0.9);
  g.add(bouee);
  g.position.set(DEPART.x, -0.55, DEPART.z);
  g.rotation.y = DEPART.cap;
  g.userData.id = "jetski";
  g.userData.engin = engin;
  return g;
}

const FABRIQUES = { fleurs, bancs, lampadaires, voilier, fontaine, phare, jetski, fanions, lampions, feu, kiosque };

export function creerDecos() {
  const groupe = new THREE.Group();
  const objets = {};
  for (const [id, fabrique] of Object.entries(FABRIQUES)) {
    const o = fabrique();
    o.visible = false;
    o.userData.deco = id;
    objets[id] = o;
    groupe.add(o);
  }

  // Renvoie les objets qui viennent d'apparaître (pour les faire « pousser »).
  function afficher(ids) {
    const nouveaux = [];
    for (const [id, o] of Object.entries(objets)) {
      const voir = ids.has(id);
      if (voir && !o.visible) nouveaux.push(o);
      o.visible = voir;
    }
    return nouveaux;
  }

  function animer(t, nuit) {
    lueur.emissiveIntensity = 0.2 + nuit * 2.2;
    lampion.emissiveIntensity = 0.2 + nuit * 1.8;
    faisceau.opacity = nuit * 0.16;
    objets.phare.userData.pivot.rotation.y = t * 0.8;
    const jet = objets.fontaine.userData.jet;
    jet.scale.set(1, 0.85 + Math.sin(t * 5) * 0.12, 1);
    const f = objets.feu.userData;
    f.flammes.children.forEach((c, i) => c.scale.set(1, 0.8 + Math.abs(Math.sin(t * (7 + i * 2.3) + i)) * 0.45, 1));
    f.lumiere.intensity = objets.feu.visible ? (0.4 + nuit * 6) * (0.85 + Math.sin(t * 11) * 0.15) : 0;
    const j = objets.jetski;
    j.position.y = -0.55 + Math.sin(t * 1.3) * 0.06;
    j.rotation.z = Math.sin(t * 1.1 + 1) * 0.04;
    const v = objets.voilier;
    v.position.y = -0.55 + Math.sin(t * 1.1 - 0.6) * 0.08;
    v.rotation.z = Math.sin(t * 0.9) * 0.05;
  }

  // Ce qui arrête une monture (h : hauteur qu'un saut franchit).
  const OBSTACLES = {
    fontaine: [{ x: 0, z: 0, r: 1.35, h: 99 }],
    kiosque: [{ x: 3.3, z: 11.6, r: 1.7, h: 99 }],
    phare: [{ x: 15.4, z: 4.6, r: 1.4, h: 99 }],
    feu: [{ x: -5, z: 15.4, r: 0.7, h: 0.5 }],
    bancs: [20, 155, 228].map((a) => {
      const [x, z] = surCercle(2.75, a);
      return { x, z, r: 0.6, h: 0.5 };
    }),
  };
  const obstacles = () => Object.entries(OBSTACLES).filter(([id]) => objets[id].visible).flatMap(([, l]) => l);

  // Pendant la balade, l'engin n'est plus au ponton.
  function amarrer(present) {
    objets.jetski.userData.engin.visible = present;
  }
  const touchables = () => [objets.jetski].filter((o) => o.visible && o.userData.engin.visible);

  return { groupe, afficher, animer, amarrer, touchables, obstacles };
}
