// Bâtiments construits par le code à partir de blocs.
//
// Le niveau ajoute des blocs (étages, annexe, terrasse) ; le matériau ne change
// que les textures. Les deux axes sont donc indépendants, sans modèle à
// télécharger.

import * as THREE from "three";
import { materiauTexture, textureEtiquette } from "./textures.js";

const MUR = { bois: "bois", pierre: "pierre", brique: "brique" };
const TOIT = { bois: "toitBois", pierre: "toitTuiles", brique: "toitArdoise" };

const couleurs = {
  verre: new THREE.MeshStandardMaterial({ color: 0x2f4f6b, roughness: 0.2, metalness: 0.1, emissive: 0x0b1a26 }),
  cadre: new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.8 }),
  porte: new THREE.MeshStandardMaterial({ color: 0x5b3a22, roughness: 0.8 }),
  terre: new THREE.MeshStandardMaterial({ color: 0x9a7b55, roughness: 1 }),
  piquet: new THREE.MeshStandardMaterial({ color: 0x7a5533, roughness: 1 }),
  haie: new THREE.MeshStandardMaterial({ color: 0x4f8f3a, roughness: 1, flatShading: true }),
  metal: new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.5, metalness: 0.4 }),
};

// ------------------------------------------------------------------ blocs --

function bloc(w, h, d, materiau, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), materiau);
  m.position.set(x, y + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Toit à deux pans, faîtage selon l'axe x, posé à la hauteur y.
function toit(w, d, h, matToit, matPignon, y) {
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
  // Pignons : un prisme triangulaire dans la matière des murs.
  const forme = new THREE.Shape([
    new THREE.Vector2(-d / 2, 0),
    new THREE.Vector2(d / 2, 0),
    new THREE.Vector2(0, h),
  ]);
  const geo = new THREE.ExtrudeGeometry(forme, { depth: w, bevelEnabled: false });
  geo.rotateY(Math.PI / 2);
  geo.translate(-w / 2, 0, 0);
  const pignon = new THREE.Mesh(geo, matPignon);
  pignon.position.y = y;
  pignon.castShadow = true;
  g.add(pignon);
  return g;
}

// Fenêtre sur une face : `face` = +z, -z, +x ou -x.
function fenetre(x, y, z, face, w = 0.55, h = 0.65) {
  const g = new THREE.Group();
  const cadre = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.06), couleurs.cadre);
  const verre = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), couleurs.verre);
  verre.position.z = 0.01;
  g.add(cadre, verre);
  orienter(g, x, y, z, face);
  return g;
}

function porte(x, z, face, w = 0.7, h = 1.25) {
  const g = new THREE.Group();
  const cadre = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.08, 0.06), couleurs.cadre);
  const battant = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), couleurs.porte);
  battant.position.z = 0.01;
  cadre.position.y = battant.position.y = h / 2;
  g.add(cadre, battant);
  orienter(g, x, 0, z, face);
  return g;
}

function orienter(objet, x, y, z, face) {
  objet.position.set(x, y, z);
  objet.rotation.y = { "+z": 0, "-z": Math.PI, "+x": Math.PI / 2, "-x": -Math.PI / 2 }[face];
}

// Corps de bâtiment avec ses fenêtres, rangée par étage.
function corps(w, d, etages, hEtage, mat, { fenetresParFace = 2, porteDevant = true } = {}) {
  const g = new THREE.Group();
  g.add(bloc(w, etages * hEtage, d, mat));
  for (let e = 0; e < etages; e++) {
    const y = e * hEtage + hEtage * 0.55;
    for (let i = 0; i < fenetresParFace; i++) {
      const x = -w / 2 + (w / (fenetresParFace + 1)) * (i + 1);
      // Au rez-de-chaussée, la porte prend la place centrale.
      if (!(e === 0 && porteDevant && fenetresParFace % 2 === 1 && i === (fenetresParFace - 1) / 2)) {
        g.add(fenetre(x, y, d / 2 + 0.02, "+z"));
      }
      g.add(fenetre(x, y, -d / 2 - 0.02, "-z"));
    }
    g.add(fenetre(w / 2 + 0.02, y, 0, "+x"));
    g.add(fenetre(-w / 2 - 0.02, y, 0, "-x"));
  }
  if (porteDevant) g.add(porte(0, d / 2 + 0.03, "+z"));
  return g;
}

// ----------------------------------------------------------------- maison --

// Niveau 0 : fondations et cabane. 1 : maison. 2 : deux étages. 3 : villa.
export function construireMaison(niveau, materiau) {
  const mur = materiauTexture(MUR[materiau] ?? "bois", 2);
  const matToit = materiauTexture(TOIT[materiau] ?? "toitBois", 2);
  const socle = materiauTexture("beton", 2);
  const g = new THREE.Group();

  if (niveau <= 0) {
    g.add(bloc(5, 0.25, 4.2, socle));
    const cabane = corps(2, 2, 1, 1.6, mur, { fenetresParFace: 0 });
    cabane.position.set(-1, 0.25, 0.2);
    g.add(cabane);
    g.add(toit(2, 2, 0.9, matToit, mur, 1.85).translateX(-1).translateZ(0.2));
    // tas de planches
    for (let i = 0; i < 3; i++) {
      const p = bloc(1.8, 0.12, 0.3, materiauTexture("bois", 1), 1.3, 0.25 + i * 0.12, 0.6 - i * 0.05);
      p.rotation.y = 0.2 * i;
      g.add(p);
    }
    return g;
  }

  if (niveau === 1) {
    g.add(bloc(4.8, 0.2, 4.2, socle));
    const c = corps(4, 3.4, 1, 2.2, mur, { fenetresParFace: 3 });
    c.position.y = 0.2;
    g.add(c, toit(4, 3.4, 1.4, matToit, mur, 2.4));
    return g;
  }

  // Niveaux 2 et 3 : deux étages, cheminée.
  const w = niveau >= 3 ? 4.6 : 4.4;
  const d = niveau >= 3 ? 3.8 : 3.6;
  g.add(bloc(w + 0.8, 0.2, d + 0.8, socle));
  const c = corps(w, d, 2, 2, mur, { fenetresParFace: 3 });
  c.position.y = 0.2;
  g.add(c, toit(w, d, 1.6, matToit, mur, 4.2));
  g.add(bloc(0.5, 1.6, 0.5, mur, w / 2 - 0.8, 4.4, -d / 4));
  // bandeau entre les étages
  g.add(bloc(w + 0.08, 0.1, d + 0.08, couleurs.cadre, 0, 2.15, 0));

  if (niveau >= 3) {
    // Annexe à toit-terrasse, garde-corps, auvent et haie.
    const annexe = corps(2.6, 3.2, 1, 2.3, mur, { fenetresParFace: 1, porteDevant: false });
    annexe.position.set(w / 2 + 1.3, 0.2, 0.2);
    g.add(annexe);
    g.add(bloc(2.8, 0.15, 3.4, socle, w / 2 + 1.3, 2.5, 0.2));
    for (const [x, z, lx, lz] of [
      [w / 2 + 1.3, 1.85, 2.8, 0.06],
      [w / 2 + 1.3, -1.45, 2.8, 0.06],
      [w / 2 + 2.67, 0.2, 0.06, 3.4],
    ]) {
      g.add(bloc(lx, 0.45, lz, couleurs.metal, x, 2.65, z));
    }
    g.add(bloc(1.6, 0.1, 0.9, matToit, 0, 1.75, d / 2 + 0.45));
    for (const x of [-0.7, 0.7]) g.add(bloc(0.1, 1.55, 0.1, couleurs.cadre, x, 0.2, d / 2 + 0.85));
    for (const [x, z, lx, lz] of [
      [-3.6, 2.6, 0.4, 0.4],
      [-3.6, 0.2, 0.5, 4.6],
    ]) {
      const h = bloc(lx, 0.7, lz, couleurs.haie, x, 0, z);
      g.add(h);
    }
  }
  return g;
}

// --------------------------------------------- emplacements pas encore bâtis --

function panneau(titre, sous, x = 0, z = 0) {
  const g = new THREE.Group();
  g.add(bloc(0.14, 1.5, 0.14, couleurs.piquet, x, 0, z));
  const tex = textureEtiquette([titre, sous]);
  const planche = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.1, 0.08),
    [couleurs.piquet, couleurs.piquet, couleurs.piquet, couleurs.piquet,
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })],
  );
  planche.position.set(x, 1.7, z);
  planche.castShadow = true;
  g.add(planche);
  return g;
}

// Un terrain réservé avec un panneau « bientôt » (jalon M2).
export function construireReserve(titre) {
  const g = new THREE.Group();
  g.add(bloc(5, 0.08, 4, couleurs.terre));
  g.add(panneau(titre, "bientôt", 0, 1.4));
  return g;
}

// Parcelle SCI libre : terre, quatre piquets, un panneau.
export function construireParcelle() {
  const g = new THREE.Group();
  g.add(bloc(3.2, 0.06, 3.2, couleurs.terre));
  for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]]) {
    g.add(bloc(0.08, 0.5, 0.08, couleurs.piquet, x, 0, z));
  }
  g.add(panneau("Parcelle", "libre", 0, 1.1));
  return g;
}
