// Briques communes des intérieurs : pièce en maison de poupée (sol + murs qui
// se cachent côté caméra), fenêtres, lampes, tirelires, chat.
// Convention : la façade du bâtiment (et la porte) est vers +z.

import * as THREE from "three";
import { bloc, cylindre, couleurs } from "../blocs.js";

const EPAISSEUR = 0.12;
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
// Matériau propre à une construction : libéré avec elle (voir liberer.js).
const jetable = (m) => {
  m.userData.jetable = true;
  return m;
};
const noir = mat(0x1d1d1d);
const fente = mat(0x2a2a2a);

// Vitres vues de l'intérieur : la couleur du ciel, qui fonce la nuit.
export const vitreInterieure = mat(0xa8d8f0, { roughness: 0.2, emissive: 0xa8d8f0, emissiveIntensity: 0.55 });
const CIEL_JOUR = new THREE.Color(0xa8d8f0);
const CIEL_NUIT = new THREE.Color(0x22335a);
export function reglerVitres(nuit) {
  vitreInterieure.color.copy(CIEL_JOUR).lerp(CIEL_NUIT, nuit);
  vitreInterieure.emissive.copy(vitreInterieure.color);
  vitreInterieure.emissiveIntensity = 0.55 - nuit * 0.3;
}

// Normale sortante de chaque mur : le mur se cache quand la caméra est de son côté.
const NORMALES = {
  "-z": new THREE.Vector3(0, 0, -1),
  "+z": new THREE.Vector3(0, 0, 1),
  "-x": new THREE.Vector3(-1, 0, 0),
  "+x": new THREE.Vector3(1, 0, 0),
};

// Pièce rectangulaire centrée en (x, z), sol posé à la hauteur y.
// `fenetres` : [{ face, u, v, w, h }] où u est la position le long du mur
// (0 = centre) et v la hauteur du bas de la fenêtre.
// `murs` : faces à construire (toutes par défaut). Renvoie { groupe, murs }.
export function piece({ w, d, h, x = 0, y = 0, z = 0, mur, sol, plinthe = couleurs.cadre, fenetres = [], faces = ["-z", "+z", "-x", "+x"], portes = [] }) {
  const groupe = new THREE.Group();
  groupe.position.set(x, y, z);
  const s = bloc(w, 0.1, d, sol, 0, -0.1, 0);
  s.castShadow = false;
  groupe.add(s);

  const murs = [];
  for (const face of faces) {
    const g = new THREE.Group();
    g.userData.normale = NORMALES[face];
    const enX = face.endsWith("z"); // mur qui s'étend le long de x
    const long = enX ? w + EPAISSEUR * 2 : d;
    const signe = face.startsWith("+") ? 1 : -1;
    const px = enX ? 0 : signe * (w / 2 + EPAISSEUR / 2);
    const pz = enX ? signe * (d / 2 + EPAISSEUR / 2) : 0;
    g.position.set(px, 0, pz);
    g.rotation.y = enX ? 0 : Math.PI / 2;
    // Dans le repère du mur : il s'étend le long de x local (pour un mur en x,
    // x local = −z du monde) et l'intérieur est vers −signe·z local.
    const versInterieur = -signe;
    const plein = bloc(long, h, EPAISSEUR, mur);
    plein.castShadow = false;
    g.add(plein);
    g.add(bloc(long - 0.02, 0.12, 0.03, plinthe, 0, 0, versInterieur * (EPAISSEUR / 2 + 0.015)));
    for (const f of fenetres.filter((f) => f.face === face)) {
      const u = enX ? f.u : -f.u;
      g.add(fenetre(u, f.v ?? 0.9, f.w ?? 0.9, f.h ?? 0.8));
    }
    for (const p of portes.filter((p) => p.face === face)) {
      const u = enX ? p.u : -p.u;
      g.add(bloc(p.w ?? 0.8, p.h ?? 1.8, EPAISSEUR + 0.04, p.mat ?? couleurs.porte, u, 0, 0));
      g.add(bloc((p.w ?? 0.8) + 0.12, 0.08, EPAISSEUR + 0.06, couleurs.cadre, u, p.h ?? 1.8, 0));
    }
    groupe.add(g);
    murs.push(g);
  }
  return { groupe, murs };
}

function fenetre(u, v, w, h) {
  const g = new THREE.Group();
  const vitre = bloc(w, h, EPAISSEUR + 0.02, vitreInterieure, u, v, 0);
  vitre.castShadow = false;
  g.add(vitre);
  const e = EPAISSEUR + 0.06;
  g.add(bloc(w + 0.1, 0.06, e, couleurs.cadre, u, v - 0.06, 0));
  g.add(bloc(w + 0.1, 0.06, e, couleurs.cadre, u, v + h, 0));
  g.add(bloc(0.06, h, e, couleurs.cadre, u - w / 2 - 0.02, v, 0));
  g.add(bloc(0.06, h, e, couleurs.cadre, u + w / 2 + 0.02, v, 0));
  g.add(bloc(0.04, h, e, couleurs.cadre, u, v, 0));
  return g;
}

// Lampe : une ampoule qui brille et une lumière chaude qui s'allume la nuit.
// Le rendu règle `lumiere.intensity` selon la nuit (voir `reglerLampes`).
export function lampe({ x, y, z, portee = 6, pied = null }) {
  const g = new THREE.Group();
  if (pied === "sol") {
    g.add(cylindre(0.16, 0.04, couleurs.metal, x, 0, z, 10));
    g.add(cylindre(0.025, y - 0.1, couleurs.metal, x, 0, z, 6));
  } else if (pied === "plafond") {
    g.add(cylindre(0.015, 0.4, couleurs.metal, x, y + 0.1, z, 4));
  }
  const abat = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.2, 10, 1, true), jetable(mat(0xf4e6c8, { side: THREE.DoubleSide, emissive: 0xffc98a, emissiveIntensity: 0 })));
  abat.position.set(x, y + 0.05, z);
  g.add(abat);
  const ampoule = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), couleurs.ampoule);
  ampoule.position.set(x, y, z);
  g.add(ampoule);
  const lumiere = new THREE.PointLight(0xffc98a, 0, portee, 1.6);
  lumiere.position.set(x, y - 0.05, z);
  g.add(lumiere);
  g.userData.lampe = { lumiere, abat };
  return g;
}

export function reglerLampes(lampes, nuit) {
  for (const l of lampes) {
    const { lumiere, abat } = l.userData.lampe;
    lumiere.intensity = 0.3 + nuit * 5;
    abat.material.emissiveIntensity = nuit * 0.8;
  }
}

// Tirelire cochon : corps de la couleur de l'enveloppe, groin, oreilles, pattes,
// fente sur le dos. `taille` de 0 à 1 ; grise si vide.
export function tirelire(couleur, taille, vide) {
  const g = new THREE.Group();
  const peau = jetable(mat(vide ? 0xb9b4ad : couleur, { roughness: 0.4, metalness: 0.05 }));
  const fonce = jetable(mat(new THREE.Color(vide ? 0x9a958e : couleur).multiplyScalar(0.75).getHex(), { roughness: 0.5 }));
  const corps = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), peau);
  corps.scale.set(1, 0.85, 1.2);
  corps.position.y = 0.33;
  corps.castShadow = true;
  g.add(corps);
  const groin = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.1, 12), fonce);
  groin.rotation.x = Math.PI / 2;
  groin.position.set(0, 0.32, 0.38);
  g.add(groin);
  for (const sx of [-0.035, 0.035]) {
    const narine = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), noir);
    narine.position.set(sx, 0.33, 0.43);
    g.add(narine);
    const oeil = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), noir);
    oeil.position.set(sx * 3.4, 0.45, 0.3);
    g.add(oeil);
  }
  for (const sx of [-0.15, 0.15]) {
    const oreille = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.12, 4), fonce);
    oreille.position.set(sx, 0.6, 0.12);
    oreille.rotation.z = -sx * 2;
    g.add(oreille);
    for (const sz of [-0.18, 0.18]) g.add(cylindre(0.05, 0.1, fonce, sx, 0, sz, 8));
  }
  g.add(bloc(0.14, 0.02, 0.03, fente, 0, 0.58, -0.02));
  const queue = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 6, 10, Math.PI * 1.5), fonce);
  queue.position.set(0, 0.38, -0.36);
  g.add(queue);
  g.scale.setScalar(0.55 + 0.75 * taille);
  return g;
}

// Chat endormi en boule, queue autour ; il respire (voir userData.respirer).
export function chat(couleur = 0xe39a4a) {
  const g = new THREE.Group();
  const pelage = jetable(mat(couleur, { flatShading: true }));
  const corps = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), pelage);
  corps.scale.set(1.25, 0.6, 1);
  corps.position.y = 0.13;
  corps.castShadow = true;
  g.add(corps);
  const tete = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), pelage);
  tete.position.set(0.2, 0.14, 0.1);
  g.add(tete);
  for (const sz of [0.04, 0.16]) {
    const oreille = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.07, 4), pelage);
    oreille.position.set(0.24, 0.25, sz);
    g.add(oreille);
  }
  const queue = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 14, Math.PI), pelage);
  queue.rotation.x = Math.PI / 2;
  queue.position.set(-0.02, 0.05, 0.02);
  g.add(queue);
  g.userData.respirer = (t) => corps.scale.set(1.25, 0.6 + Math.sin(t * 2) * 0.03, 1);
  g.userData.hauteurBulle = 0.55;
  return g;
}

// Tapis rond ou rectangulaire, posé au sol.
export function tapis(w, d, couleur, rond = false) {
  const m = rond
    ? new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, 0.02, 24), jetable(mat(couleur)))
    : new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), jetable(mat(couleur)));
  if (rond) m.scale.z = d / w;
  m.position.y = 0.01;
  m.receiveShadow = true;
  return m;
}

// Matériaux communs aux meubles.
export { jetable };

// Les silhouettes et le sapin créent leurs propres matériaux : on les libère avec la pièce.
export function toutJetable(objet) {
  objet.traverse((o) => {
    for (const m of [o.material].flat()) if (m && !m.userData.partage) jetable(m);
  });
  return objet;
}

// Sols.
export const sols = {
  parquet: mat(0xb98a5a, { roughness: 0.8 }),
  marbre: mat(0xe9e4d8, { roughness: 0.35 }),
  sombre: mat(0x4d5560, { roughness: 0.4, metalness: 0.1 }),
  damier: damier(),
};

function damier() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "#efe8d8";
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = "#7a6a58";
  g.fillRect(0, 0, 32, 32);
  g.fillRect(32, 32, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 4);
  t.magFilter = THREE.NearestFilter;
  return mat(0xffffff, { map: t, roughness: 0.5 });
}

// Texture de texte libre dessinée par `dessin(g, largeur, hauteur)` (jetable avec son matériau).
export function textureDessin(largeur, hauteur, dessin) {
  const c = document.createElement("canvas");
  c.width = largeur;
  c.height = hauteur;
  dessin(c.getContext("2d"), largeur, hauteur);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Panneau plat portant une texture (face vers +z local).
export function plaque(largeur, hauteur, texture, { brille = 0 } = {}) {
  const m = jetable(new THREE.MeshStandardMaterial({ map: texture, roughness: 0.7, emissive: brille ? 0xffffff : 0x000000, emissiveMap: brille ? texture : null, emissiveIntensity: brille }));
  return new THREE.Mesh(new THREE.PlaneGeometry(largeur, hauteur), m);
}

// Ajuste la police pour qu'un texte tienne dans `largeur`.
export function ajuster(g, texte, largeur, taille, gras = true, min = 12) {
  let t = taille;
  do g.font = `${gras ? "bold " : ""}${t}px system-ui, sans-serif`;
  while (g.measureText(texte).width > largeur && --t > min);
  return t;
}

export const meubles = {
  bois: mat(0x9b6a3f),
  boisClair: mat(0xc99a63),
  tissu: mat(0x4f7fae),
  coussin: mat(0xe9dfcc),
  drap: mat(0xf4f1e8),
  plaid: mat(0xd9674f),
  beton: mat(0xa9a59d, { roughness: 1 }),
  etagere: mat(0x6e7378, { roughness: 0.6, metalness: 0.3 }),
  herbe: mat(0x6fae4f, { roughness: 1 }),
};
