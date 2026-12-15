// 🏗️ Parcelles SCI — l'apparence suit uniquement le statut du projet :
// libre (piquets et panneau), chantier (les murs montent avec l'apport réuni),
// construite (maison prête), acquise (fenêtres allumées, boîte aux lettres, haie).

import * as THREE from "three";
import { couleurs, bloc, cylindre, corps, toit, panneau, materiaux } from "./blocs.js";

const court = (t, n = 14) => (t && t.length > n ? `${t.slice(0, n - 1)}…` : t ?? "");
const euros = (v) => `${Math.round(v).toLocaleString("fr-FR")} €`;

function terrain(g) {
  g.add(bloc(3.2, 0.06, 3.2, couleurs.terre));
  return g;
}

function piquets(g) {
  for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]]) {
    g.add(bloc(0.08, 0.5, 0.08, couleurs.piquet, x, 0, z));
  }
}

function maisonnette(m, allumee) {
  const g = new THREE.Group();
  g.add(bloc(2.5, 0.15, 2.2, m.socle, 0, 0.06, -0.3));
  const c = corps(2.2, 1.9, 1, 1.7, m.mur, { fenetresParFace: 1 });
  c.position.set(0, 0.21, -0.3);
  g.add(c);
  const t = toit(2.2, 1.9, 0.9, m.toit, m.mur, 1.91);
  t.position.z = -0.3;
  g.add(t);
  if (allumee) {
    // Les vitres prennent la couleur d'une ampoule.
    g.traverse((o) => {
      if (o.isMesh && o.material === couleurs.verre) o.material = couleurs.ampoule;
    });
  }
  return g;
}

export function construireSci(_niveau, _materiau, details = {}) {
  const g = new THREE.Group();
  const statut = details.statut ?? "libre";

  if (statut === "libre") {
    terrain(g);
    piquets(g);
    g.add(panneau("Parcelle", "libre", 0, 1.1));
    return g;
  }

  if (statut === "chantier") {
    terrain(g);
    piquets(g);
    const r = Math.max(0, Math.min(1, details.ratio ?? 0));
    const m = materiaux("pierre");
    g.add(bloc(2.5, 0.15, 2.2, couleurs.colonne, 0, 0.06, -0.3)); // dalle
    // Les murs montent avec l'apport réuni.
    const h = 0.15 + r * 1.55;
    for (const [w, d, x, z] of [[2.2, 0.16, 0, 0.57], [2.2, 0.16, 0, -1.17], [0.16, 1.9, -1.02, -0.3], [0.16, 1.9, 1.02, -0.3]]) {
      g.add(bloc(w, h, d, m.mur, x, 0.21, z));
    }
    // Échafaudage et palette de parpaings.
    for (const [x, z] of [[-1.25, 0.8], [1.25, 0.8], [-1.25, -1.4], [1.25, -1.4]]) {
      g.add(cylindre(0.04, 2.1, couleurs.metal, x, 0.06, z, 6));
    }
    g.add(bloc(2.6, 0.05, 0.3, couleurs.piquet, 0, 1.2, 0.8));
    g.add(bloc(0.6, 0.12, 0.6, couleurs.piquet, 1.0, 0.06, 1.15));
    g.add(bloc(0.5, 0.3, 0.5, couleurs.colonne, 1.0, 0.18, 1.15));
    g.add(panneau(court(details.nom), `${Math.round(r * 100)} %`, -0.9, 1.25));
    return g;
  }

  // construite ou acquise
  g.add(bloc(3.2, 0.06, 3.2, couleurs.haie));
  const acquise = statut === "acquise";
  const m = materiaux(acquise ? "brique" : "pierre");
  g.add(maisonnette(m, acquise));
  g.add(bloc(0.7, 0.04, 1.2, couleurs.colonne, 0, 0.06, 1.1)); // allée
  if (acquise) {
    g.add(bloc(3.1, 0.35, 0.18, couleurs.haie, 0, 0.06, -1.5)); // haie du fond
    g.add(bloc(0.25, 0.25, 0.3, couleurs.rouge, 0.9, 0.7, 1.45)); // boîte aux lettres
    g.add(bloc(0.06, 0.64, 0.06, couleurs.piquet, 0.9, 0.06, 1.45));
    g.add(panneau(court(details.nom), `loyer ${euros(details.loyer ?? 0)}`, -1.1, 1.25));
  } else {
    g.add(panneau(court(details.nom), "prête ✓", -1.1, 1.25));
  }
  return g;
}
