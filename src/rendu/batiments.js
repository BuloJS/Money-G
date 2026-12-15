// Tous les bâtiments, construits par le code à partir de blocs (voir blocs.js).
// Le niveau ajoute des blocs ; le matériau ne change que les textures.

import * as THREE from "three";
import { couleurs, bloc, panneau } from "./blocs.js";
import { construireMaison } from "./maison.js";
import { construireMairie } from "./mairie.js";
import { construireBourse } from "./bourse.js";
import { construireCinema } from "./cinema.js";
import { construireBar } from "./bar.js";

// (niveau, matériau, détails) → THREE.Group
export const CONSTRUCTEURS = {
  maison: construireMaison,
  mairie: construireMairie,
  bourse: construireBourse,
  cinema: construireCinema,
  bar: construireBar,
};

// Parcelle SCI libre : terre, quatre piquets, un panneau (chantiers au jalon M3).
export function construireParcelle() {
  const g = new THREE.Group();
  g.add(bloc(3.2, 0.06, 3.2, couleurs.terre));
  for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]]) {
    g.add(bloc(0.08, 0.5, 0.08, couleurs.piquet, x, 0, z));
  }
  g.add(panneau("Parcelle", "libre", 0, 1.1));
  return g;
}
