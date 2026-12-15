// 🏛️ Mairie — niveau 0 : guichet. 1 : salle à colonnes. 2 : deux étages et
// horloge. 3 : tour de l'horloge et ailes.

import * as THREE from "three";
import { materiaux, couleurs, bloc, cylindre, corps, toit, pignon, pyramide, colonnade, drapeau, enseigne, texteEnseigne } from "./blocs.js";

function horloge(y, z, r = 0.38) {
  const g = new THREE.Group();
  const cadran = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.08, 20), couleurs.blanc);
  cadran.rotation.x = Math.PI / 2;
  const tour = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 6, 20), couleurs.or);
  const aiguille = new THREE.Mesh(new THREE.BoxGeometry(0.04, r * 0.8, 0.02), couleurs.metal);
  aiguille.position.set(0, r * 0.3, 0.05);
  const petite = new THREE.Mesh(new THREE.BoxGeometry(r * 0.6, 0.04, 0.02), couleurs.metal);
  petite.position.set(r * 0.25, 0, 0.05);
  g.add(cadran, tour, aiguille, petite);
  g.position.set(0, y, z);
  return g;
}

function marches(w, d, z, n = 3) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    g.add(bloc(w - i * 0.3, 0.12, d - i * 0.25, couleurs.colonne, 0, i * 0.12, z - i * 0.12));
  }
  return g;
}

export function construireMairie(niveau, materiau) {
  const m = materiaux(materiau);
  const g = new THREE.Group();

  if (niveau <= 0) {
    g.add(bloc(3.4, 0.15, 2.6, m.socle));
    const guichet = corps(1.8, 1.6, 1, 1.9, m.mur, { fenetresParFace: 0, porteDevant: false });
    guichet.position.y = 0.15;
    g.add(guichet, pyramide(2.2, 0.9, m.toit, 2.05));
    g.add(bloc(1, 0.6, 0.06, couleurs.verre, 0, 1.0, 0.83));
    g.add(bloc(1.2, 0.08, 0.35, m.planche, 0, 0.95, 0.98));
    const e = enseigne(texteEnseigne("MAIRIE", { fond: "#1f3d7a", hauteur: 96 }), 1.4, 0.3);
    e.position.set(0, 1.85, 0.86);
    g.add(e, drapeau(1.3, 0.15, 0.6, 2.2));
    return g;
  }

  const etages = niveau >= 2 ? 2 : 1;
  const hEtage = 2.4;
  const w = niveau >= 3 ? 5.2 : 5;
  const d = 3.6;
  const h = etages * hEtage;
  g.add(bloc(w + 1, 0.2, d + 1.6, m.socle, 0, 0, 0.3));
  const c = corps(w, d, etages, hEtage, m.mur, { fenetresParFace: 4 });
  c.position.y = 0.2;
  g.add(c);
  g.add(toit(w, d, 1.2, m.toit, m.mur, h + 0.2));
  g.add(marches(2.4, 1.2, d / 2 + 0.9));

  // Portique à colonnes et fronton.
  g.add(colonnade(4, 2.6, h - 0.1, d / 2 + 0.75, 0.2));
  g.add(bloc(3.2, 0.2, 1.2, couleurs.colonne, 0, h + 0.1, d / 2 + 0.6));
  g.add(pignon(1.2, 3.2, 0.8, couleurs.colonne, h + 0.3, "z").translateZ(d / 2 + 0.6));
  g.add(drapeau(0, h + 1.1, d / 2 + 0.6, 1.4));

  const e = enseigne(texteEnseigne("MAIRIE", { fond: "#1f3d7a", hauteur: 96 }), 1.8, 0.34);
  e.position.set(0, hEtage - 0.25, d / 2 + 0.07);
  g.add(e);

  if (niveau >= 2) g.add(horloge(h + 0.62, d / 2 + 1.22, 0.24));

  if (niveau >= 3) {
    // Tour de l'horloge au centre, ailes basses de chaque côté.
    const tour = bloc(1.5, 2.4, 1.5, m.mur, 0, h + 0.6, -0.2);
    g.add(tour, pyramide(2, 1.3, m.toit, h + 3));
    g.add(horloge(h + 1.9, 0.57, 0.42));
    for (const s of [-1, 1]) {
      const aile = corps(1.8, 3, 1, 2.2, m.mur, { fenetresParFace: 1, porteDevant: false });
      aile.position.set(s * (w / 2 + 0.9), 0.2, 0.1);
      g.add(aile, toit(1.8, 3, 0.8, m.toit, m.mur, 2.4).translateX(s * (w / 2 + 0.9)).translateZ(0.1));
    }
    g.add(cylindre(0.05, 0.6, couleurs.or, 0, h + 4.3, -0.2, 6));
  }
  return g;
}
