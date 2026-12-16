// Blocs de construction communs à tous les bâtiments.
// Convention : façade vers +z, origine au sol au centre de l'emplacement.

import * as THREE from "three";
import { materiauTexture, textureEtiquette, textureTexte, textureRayures } from "./textures.js";

const MUR = { bois: "bois", pierre: "pierre", brique: "brique" };
const TOIT = { bois: "toitBois", pierre: "toitTuiles", brique: "toitArdoise" };

// Matériaux d'un bâtiment selon son matériau acheté.
export function materiaux(materiau) {
  return {
    mur: materiauTexture(MUR[materiau] ?? "bois", 2),
    toit: materiauTexture(TOIT[materiau] ?? "toitBois", 2),
    socle: materiauTexture("beton", 2),
    planche: materiauTexture("bois", 1),
  };
}

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

export const couleurs = {
  verre: std(0x2f4f6b, { roughness: 0.2, metalness: 0.1, emissive: 0x0b1a26 }),
  vitre: std(0x8fc3dd, { roughness: 0.15, metalness: 0.3, emissive: 0x16303d }),
  cadre: std(0xf3efe6),
  colonne: std(0xf6f1e4),
  porte: std(0x5b3a22),
  terre: std(0x9a7b55, { roughness: 1 }),
  piquet: std(0x7a5533, { roughness: 1 }),
  haie: std(0x4f8f3a, { roughness: 1, flatShading: true }),
  metal: std(0x4a4f57, { roughness: 0.5, metalness: 0.4 }),
  or: std(0xe8b730, { roughness: 0.35, metalness: 0.7 }),
  blanc: std(0xffffff),
  ecran: std(0xf7f7f2, { emissive: 0x9aa0a6, emissiveIntensity: 0.25 }),
  bleu: std(0x2a54a6),
  rouge: std(0xd23b32),
  vert: std(0x2f9a57),
  orange: std(0xe0832f),
  ampoule: std(0xfff1b8, { emissive: 0xffd36b, emissiveIntensity: 0.9 }),
};
// Matériaux partagés : jamais libérés avec une construction (voir toutJetable).
for (const m of Object.values(couleurs)) m.userData.partage = true;

export function bloc(w, h, d, materiau, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), materiau);
  m.position.set(x, y + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function cylindre(r, h, materiau, x = 0, y = 0, z = 0, segments = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, segments), materiau);
  m.position.set(x, y + h / 2, z);
  m.castShadow = true;
  return m;
}

// Toit à deux pans, faîtage selon l'axe x, posé à la hauteur y.
export function toit(w, d, h, matToit, matPignon, y) {
  const g = new THREE.Group();
  const debord = 0.3;
  const W = w + debord * 2;
  const epaisseur = 0.14;
  const angle = Math.atan2(h, d / 2);
  // Le pan va du faîtage jusqu'au bas du mur, plus le débord.
  const pente = Math.hypot(d / 2, h) + debord;
  const bas = debord / 2; // décalage du centre vers le bas de la pente
  for (const sens of [1, -1]) {
    const pan = new THREE.Mesh(new THREE.BoxGeometry(W, epaisseur, pente), matToit);
    pan.rotation.x = angle * sens;
    pan.position.set(
      0,
      y + h / 2 - Math.sin(angle) * bas + Math.cos(angle) * (epaisseur / 2),
      sens * (d / 4 + Math.cos(angle) * bas + Math.sin(angle) * (epaisseur / 2)),
    );
    pan.castShadow = true;
    pan.receiveShadow = true;
    g.add(pan);
  }
  g.add(pignon(w, d, h, matPignon, y, "x"));
  return g;
}

// Prisme triangulaire (pignon, fronton). `axe` : direction de l'épaisseur.
export function pignon(epaisseur, base, h, materiau, y, axe = "x") {
  const forme = new THREE.Shape([
    new THREE.Vector2(-base / 2, 0),
    new THREE.Vector2(base / 2, 0),
    new THREE.Vector2(0, h),
  ]);
  const geo = new THREE.ExtrudeGeometry(forme, { depth: epaisseur, bevelEnabled: false });
  if (axe === "x") {
    geo.rotateY(Math.PI / 2);
    geo.translate(-epaisseur / 2, 0, 0);
  } else {
    geo.translate(0, 0, -epaisseur / 2);
  }
  const m = new THREE.Mesh(geo, materiau);
  m.position.y = y;
  m.castShadow = true;
  return m;
}

// Toit en pyramide (tour, kiosque).
export function pyramide(cote, h, materiau, y) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(cote * 0.75, h, 4), materiau);
  m.rotation.y = Math.PI / 4;
  m.position.y = y + h / 2;
  m.castShadow = true;
  return m;
}

export function orienter(objet, x, y, z, face) {
  objet.position.set(x, y, z);
  objet.rotation.y = { "+z": 0, "-z": Math.PI, "+x": Math.PI / 2, "-x": -Math.PI / 2 }[face];
  return objet;
}

// Fenêtre sur une face : `face` = +z, -z, +x ou -x.
export function fenetre(x, y, z, face, w = 0.55, h = 0.65) {
  const g = new THREE.Group();
  const cadre = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.06), couleurs.cadre);
  const verre = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), couleurs.verre);
  verre.position.z = 0.01;
  g.add(cadre, verre);
  return orienter(g, x, y, z, face);
}

export function porte(x, z, face, w = 0.7, h = 1.25, materiau = couleurs.porte) {
  const g = new THREE.Group();
  const cadre = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.08, 0.06), couleurs.cadre);
  const battant = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), materiau);
  battant.position.z = 0.01;
  cadre.position.y = battant.position.y = h / 2;
  g.add(cadre, battant);
  return orienter(g, x, 0, z, face);
}

// Corps de bâtiment avec ses fenêtres, rangée par étage.
export function corps(w, d, etages, hEtage, mat, { fenetresParFace = 2, porteDevant = true, fenetresDevant = true } = {}) {
  const g = new THREE.Group();
  g.add(bloc(w, etages * hEtage, d, mat));
  for (let e = 0; e < etages; e++) {
    const y = e * hEtage + hEtage * 0.55;
    for (let i = 0; i < fenetresParFace; i++) {
      const x = -w / 2 + (w / (fenetresParFace + 1)) * (i + 1);
      const central = fenetresParFace % 2 === 1 && i === (fenetresParFace - 1) / 2;
      // Au rez-de-chaussée, la porte prend la place centrale.
      if (fenetresDevant && !(e === 0 && porteDevant && central)) g.add(fenetre(x, y, d / 2 + 0.02, "+z"));
      g.add(fenetre(x, y, -d / 2 - 0.02, "-z"));
    }
    g.add(fenetre(w / 2 + 0.02, y, 0, "+x"));
    g.add(fenetre(-w / 2 - 0.02, y, 0, "-x"));
  }
  if (porteDevant) g.add(porte(0, d / 2 + 0.03, "+z"));
  return g;
}

// Rangée de colonnes devant une façade.
export function colonnade(n, largeur, h, z, y = 0) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const x = -largeur / 2 + (largeur / (n - 1)) * i;
    g.add(cylindre(0.16, h, couleurs.colonne, x, y, z, 12));
  }
  return g;
}

// Enseigne : un panneau dont la face avant porte une texture de texte.
// `lumineuse` la fait briller (néon, marquise de cinéma, bandeau des cours).
export function enseigne(texture, w, h, { profondeur = 0.12, lumineuse = false, cadre = couleurs.metal } = {}) {
  const face = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.6,
    ...(lumineuse ? { emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.55 } : {}),
  });
  face.userData.jetable = true;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, profondeur), [cadre, cadre, cadre, cadre, face, cadre]);
  m.castShadow = true;
  return m;
}

export function texteEnseigne(texte, options) {
  return textureTexte([{ texte, couleur: options?.couleur ?? "#ffffff" }], options);
}

// Auvent rayé incliné, au-dessus d'un comptoir ou d'une porte.
export function auvent(w, profondeur, y, z, a = "#2f9a57", b = "#f7f2e6") {
  const t = textureRayures(a, b).clone();
  t.repeat.set(w / 0.9, 1);
  t.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, profondeur), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
  m.rotation.x = 0.3;
  m.position.set(0, y, z);
  m.castShadow = true;
  return m;
}

// Parasol : mât + chapeau conique.
export function parasol(x, z, couleur = couleurs.orange) {
  const g = new THREE.Group();
  g.add(cylindre(0.04, 1.7, couleurs.metal, 0, 0, 0, 6));
  const chapeau = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.35, 8), couleur);
  chapeau.position.y = 1.8;
  chapeau.castShadow = true;
  g.add(chapeau);
  g.position.set(x, 0, z);
  return g;
}

// Table ronde et deux tabourets.
export function table(x, z, materiau) {
  const g = new THREE.Group();
  g.add(cylindre(0.05, 0.7, couleurs.metal, 0, 0, 0, 6));
  g.add(cylindre(0.38, 0.05, materiau, 0, 0.7, 0, 12));
  for (const dx of [-0.55, 0.55]) g.add(cylindre(0.16, 0.45, materiau, dx, 0, 0, 8));
  g.position.set(x, 0, z);
  return g;
}

// Mât avec drapeau tricolore (mairie).
export function drapeau(x, y, z, hauteur = 1.6) {
  const g = new THREE.Group();
  g.add(cylindre(0.04, hauteur, couleurs.metal, 0, 0, 0, 6));
  [couleurs.bleu, couleurs.blanc, couleurs.rouge].forEach((c, i) => {
    g.add(bloc(0.25, 0.5, 0.03, c, 0.15 + i * 0.25, hauteur - 0.55, 0));
  });
  g.position.set(x, y, z);
  return g;
}

// Panneau en bois planté (terrain réservé, parcelle).
export function panneau(titre, sous, x = 0, z = 0) {
  const g = new THREE.Group();
  g.add(bloc(0.14, 1.5, 0.14, couleurs.piquet, x, 0, z));
  const face = new THREE.MeshStandardMaterial({ map: textureEtiquette([titre, sous]), roughness: 0.9 });
  face.userData.jetable = true; // texte propre à chaque panneau : libéré avec lui
  const planche = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.1, 0.08),
    [couleurs.piquet, couleurs.piquet, couleurs.piquet, couleurs.piquet, face, face],
  );
  planche.position.set(x, 1.7, z);
  planche.castShadow = true;
  g.add(planche);
  return g;
}
