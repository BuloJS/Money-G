// Tous les bâtiments, construits par le code à partir de blocs (voir blocs.js).
// Le niveau ajoute des blocs ; le matériau ne change que les textures.

import * as THREE from "three";
import { construireMaison } from "./maison.js";
import { construireMairie } from "./mairie.js";
import { construireBourse } from "./bourse.js";
import { construireCinema } from "./cinema.js";
import { construireBar } from "./bar.js";
import { construireSci } from "./sci.js";

// (niveau, matériau, détails) → THREE.Group
export const CONSTRUCTEURS = {
  maison: construireMaison,
  mairie: construireMairie,
  bourse: construireBourse,
  cinema: construireCinema,
  bar: construireBar,
  sci1: construireSci,
  sci2: construireSci,
  sci3: construireSci,
};

// Parcelle SCI libre, affichée avant le chargement des données.
export function construireParcelle() {
  return construireSci(0, "bois", { statut: "libre" });
}
