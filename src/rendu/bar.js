// 🍺 Bar — niveau 0 : buvette. 1 : petit bar et terrasse. 2 : deux étages et
// guirlande. 3 : toit-terrasse et néon. Les stations de ski ⛷ et les stades ⚽
// deviennent des trophées sur l'étagère. Une ardoise devant annonce le dernier
// lieu ajouté dans Menu.

import * as THREE from "three";
import { materiaux, couleurs, bloc, cylindre, corps, toit, enseigne, texteEnseigne, parasol, table, auvent } from "./blocs.js";
import { textureArdoise } from "./textures.js";

export const TITRES_ARDOISE = { restaurant: "DERNIÈRE TABLE", bar: "DERNIER BAR", boite: "DERNIÈRE SOIRÉE", ski: "DERNIÈRE STATION", stade: "DERNIER STADE" };

// Ardoise sur chevalet, posée devant le bar.
function ardoise(lieu, x, z, rot = 0) {
  const g = new THREE.Group();
  const titre = TITRES_ARDOISE[lieu.cat] ?? "DERNIÈRE SORTIE";
  const face = enseigne(textureArdoise(titre, lieu.nom, lieu.ville), 1.2, 0.9, { profondeur: 0.06, cadre: couleurs.piquet });
  face.position.set(0, 1.05, 0);
  face.rotation.x = -0.12;
  g.add(face);
  for (const sx of [-0.5, 0.5]) {
    const pied = bloc(0.07, 1.5, 0.07, couleurs.piquet, sx, 0, 0.05);
    pied.rotation.x = -0.12;
    g.add(pied);
  }
  const arriere = bloc(0.07, 1.4, 0.07, couleurs.piquet, 0, 0, -0.35);
  arriere.rotation.x = 0.3;
  g.add(arriere);
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  return g;
}

const MAX_TROPHEES = 6;

// Étagère à trophées : fanions (ski) et coupes (stades).
function etagere({ ski = 0, stade = 0 }, largeur) {
  const g = new THREE.Group();
  g.add(bloc(largeur, 0.06, 0.3, couleurs.piquet, 0, 0, 0));
  const objets = [
    ...Array.from({ length: Math.min(ski, MAX_TROPHEES) }, () => "ski"),
    ...Array.from({ length: Math.min(stade, MAX_TROPHEES) }, () => "stade"),
  ];
  const pas = largeur / (objets.length + 1);
  objets.forEach((o, i) => {
    const x = -largeur / 2 + pas * (i + 1);
    if (o === "ski") {
      g.add(cylindre(0.015, 0.34, couleurs.metal, x, 0.06, 0, 4));
      const fanion = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 3), couleurs.bleu);
      fanion.rotation.z = -Math.PI / 2;
      fanion.position.set(x + 0.1, 0.33, 0);
      g.add(fanion);
    } else {
      g.add(cylindre(0.05, 0.08, couleurs.or, x, 0.06, 0, 8));
      const coupe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.04, 0.16, 10), couleurs.or);
      coupe.position.set(x, 0.22, 0);
      g.add(coupe);
    }
  });
  return g;
}

// Guirlande d'ampoules entre deux points.
function guirlande(a, b, n = 9) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    p.y -= Math.sin(t * Math.PI) * 0.25;
    const ampoule = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), couleurs.ampoule);
    ampoule.position.copy(p);
    g.add(ampoule);
  }
  return g;
}

function enseigneBar(w, y, z, neon = false) {
  const e = enseigne(
    texteEnseigne("BAR", { fond: neon ? "#1a1030" : "#3b2414", couleur: neon ? "#ff5fa2" : "#f2c14e", hauteur: 128 }),
    w,
    0.45,
    { lumineuse: neon, profondeur: 0.1 },
  );
  e.position.set(0, y, z);
  return e;
}

export function construireBar(niveau, materiau, { trophees = {}, dernier = null } = {}) {
  const m = materiaux(materiau);
  const g = new THREE.Group();

  if (niveau <= 0) {
    // Buvette : comptoir, auvent, deux tabourets, parasol, trophées sur le comptoir.
    g.add(bloc(4.2, 0.1, 3.6, m.planche));
    g.add(bloc(2.4, 1, 0.8, m.mur, -0.3, 0.1, -0.6));
    g.add(bloc(2.6, 0.08, 1, m.planche, -0.3, 1.1, -0.6));
    for (const x of [-1.5, 0.9]) g.add(cylindre(0.06, 2.2, couleurs.piquet, x, 0.1, -1.0, 6));
    g.add(auvent(2.8, 1.3, 2.3, -0.6, "#e0832f", "#f7f2e6"));
    for (const x of [-1, 0.4]) g.add(cylindre(0.16, 0.6, m.planche, x, 0.1, 0.2, 8));
    g.add(parasol(1.4, 0.9));
    g.add(table(1.4, 0.9, m.planche));
    const e = etagere(trophees, 2.2);
    e.position.set(-0.3, 1.18, -0.75);
    g.add(e);
    if (dernier) g.add(ardoise(dernier, -1.35, 1.45, 0.8));
    return g;
  }

  const etages = niveau >= 2 ? 2 : 1;
  const w = niveau >= 2 ? 4.2 : 3.8;
  const d = 3;
  const h = etages * 2.3;
  g.add(bloc(w + 1, 0.15, d + 2.6, m.socle, 0, 0, 0.7));
  const c = corps(w, d, etages, 2.3, m.mur, { fenetresParFace: 2 });
  c.position.set(0, 0.15, -0.6);
  g.add(c);
  g.add(enseigneBar(1.6, 1.85, d / 2 - 0.5));
  // Terrasse.
  const places = niveau >= 2 ? [[-1.4, 1.7], [0, 2.0], [1.4, 1.7]] : [[-0.9, 1.7], [0.9, 1.7]];
  for (const [x, z] of places) {
    g.add(table(x, z, m.planche));
    g.add(parasol(x, z, niveau >= 2 ? couleurs.rouge : couleurs.orange));
  }
  if (dernier) g.add(ardoise(dernier, -w / 2 + 0.15, 3.15, 0.8));
  // Étagère à trophées sur le mur latéral.
  const e = etagere(trophees, 2.4);
  e.rotation.y = Math.PI / 2;
  e.position.set(w / 2 + 0.17, 1.5, -0.6);
  g.add(e);

  if (niveau === 1) {
    g.add(toit(w, d, 1.1, m.toit, m.mur, h + 0.15).translateZ(-0.6));
    return g;
  }

  // Guirlande au-dessus de la terrasse.
  for (const x of [-w / 2 - 0.3, w / 2 + 0.3]) g.add(cylindre(0.05, 2.6, couleurs.metal, x, 0.15, 2.9, 6));
  g.add(guirlande(new THREE.Vector3(-w / 2 - 0.3, 2.7, 2.9), new THREE.Vector3(w / 2 + 0.3, 2.7, 2.9)));
  g.add(guirlande(new THREE.Vector3(-w / 2 - 0.3, 2.7, 2.9), new THREE.Vector3(-w / 2, 2.7, d / 2 - 0.6), 5));
  g.add(guirlande(new THREE.Vector3(w / 2 + 0.3, 2.7, 2.9), new THREE.Vector3(w / 2, 2.7, d / 2 - 0.6), 5));

  if (niveau === 2) {
    g.add(toit(w, d, 1.2, m.toit, m.mur, h + 0.15).translateZ(-0.6));
    return g;
  }

  // Niveau 3 : toit-terrasse avec garde-corps, parasols et néon.
  g.add(bloc(w + 0.2, 0.15, d + 0.2, m.socle, 0, h + 0.15, -0.6));
  for (const [x, z, lx, lz] of [
    [0, d / 2 - 0.5, w + 0.2, 0.06],
    [0, -d / 2 - 0.7, w + 0.2, 0.06],
    [-w / 2 - 0.07, -0.6, 0.06, d + 0.2],
    [w / 2 + 0.07, -0.6, 0.06, d + 0.2],
  ]) {
    g.add(bloc(lx, 0.5, lz, couleurs.metal, x, h + 0.3, z));
  }
  for (const x of [-1, 1]) {
    const p = parasol(x, -0.6, couleurs.orange);
    p.position.y = h + 0.3;
    g.add(p);
  }
  g.add(enseigneBar(2, h + 1.1, d / 2 - 0.42, true));
  return g;
}
