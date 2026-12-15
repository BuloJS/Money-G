// 📈 Bourse — niveau 0 : étal de marché. 1 : comptoir. 2 : temple à colonnes.
// 3 : tour vitrée. Un bandeau lumineux affiche mes positions et leur séance.

import * as THREE from "three";
import { materiaux, couleurs, bloc, cylindre, corps, toit, pignon, colonnade, enseigne, auvent } from "./blocs.js";
import { textureDefilante } from "./textures.js";

// Bandeau des cours qui défile : « PHARE ▲ +1,2 %  •  ALIZE ▼ −0,4 % ».
const HAUTEUR_BANDEAU = 0.5;

function texturebandeau(lignes, ratio) {
  const segments = [];
  const liste = lignes.length ? lignes : [{ ticker: "BOURSE", jour: 0, vide: true }];
  liste.forEach((l, i) => {
    if (i) segments.push({ texte: "   •   ", couleur: "#6b7a86" });
    segments.push({ texte: `${l.ticker} `, couleur: "#f4f1e8" });
    if (!l.vide) {
      const hausse = l.jour >= 0;
      const pct = `${hausse ? "▲ +" : "▼ −"}${Math.abs(l.jour).toFixed(1).replace(".", ",")} %`;
      segments.push({ texte: pct, couleur: hausse ? "#46d17d" : "#ff6b5e" });
    }
  });
  return textureDefilante(segments, { ratio });
}

function bandeau(lignes, w, y, z) {
  const b = enseigne(texturebandeau(lignes, w / HAUTEUR_BANDEAU), w, HAUTEUR_BANDEAU, { lumineuse: true });
  b.position.set(0, y, z);
  return b;
}

export function construireBourse(niveau, materiau, { lignes = [] } = {}) {
  const m = materiaux(materiau);
  const g = new THREE.Group();

  if (niveau <= 0) {
    // Étal : comptoir, quatre poteaux, auvent rayé, ardoise des cours.
    g.add(bloc(3.6, 0.1, 2.6, m.socle));
    g.add(bloc(2.6, 1, 1, m.planche, 0, 0.1, 0.2));
    for (const [x, z] of [[-1.3, -0.3], [1.3, -0.3], [-1.3, 0.75], [1.3, 0.75]]) {
      g.add(cylindre(0.06, 2.1, couleurs.piquet, x, 0.1, z, 6));
    }
    g.add(auvent(3, 1.6, 2.25, 0.25));
    const b = bandeau(lignes, 2.4, 1.55, 0.75);
    g.add(b);
    for (let i = 0; i < 3; i++) g.add(bloc(0.35, 0.25, 0.3, couleurs.or, -0.8 + i * 0.6, 1.1, 0.2));
    return g;
  }

  if (niveau === 1) {
    g.add(bloc(4.8, 0.2, 4, m.socle));
    const c = corps(4, 3.2, 1, 2.6, m.mur, { fenetresParFace: 3 });
    c.position.y = 0.2;
    g.add(c);
    g.add(bloc(4.2, 0.35, 3.4, m.socle, 0, 2.8, 0)); // toit plat et acrotère
    g.add(bandeau(lignes, 3.6, 2.45, 1.67));
    return g;
  }

  if (niveau === 2) {
    // Temple : colonnade, fronton, marches.
    const w = 4.6;
    const d = 3.6;
    g.add(bloc(w + 1, 0.3, d + 1.8, couleurs.colonne, 0, 0, 0.3));
    const c = corps(w, d, 1, 3.4, m.mur, { fenetresParFace: 3, fenetresDevant: false });
    c.position.y = 0.3;
    g.add(c);
    g.add(colonnade(5, w - 0.3, 3.2, d / 2 + 0.75, 0.3));
    g.add(bloc(w + 0.4, 0.3, d + 1.4, couleurs.colonne, 0, 3.5, 0.3));
    g.add(toit(w + 0.4, d + 1.4, 0.9, m.toit, couleurs.colonne, 3.8).translateZ(0.3));
    g.add(bandeau(lignes, 3.6, 3.62, d / 2 + 1.02));
    return g;
  }

  // Niveau 3 : socle à colonnes surmonté d'une tour vitrée et d'une antenne.
  const w = 4.8;
  const d = 3.8;
  g.add(bloc(w + 1, 0.3, d + 1.6, couleurs.colonne, 0, 0, 0.3));
  const base = corps(w, d, 1, 3, m.mur, { fenetresParFace: 3, fenetresDevant: false });
  base.position.y = 0.3;
  g.add(base);
  g.add(colonnade(5, w - 0.3, 2.8, d / 2 + 0.7, 0.3));
  g.add(bloc(w + 0.4, 0.3, d + 1.3, couleurs.colonne, 0, 3.1, 0.3));
  g.add(pignon(0.3, w + 0.4, 0.7, couleurs.colonne, 3.4, "z").translateZ(d / 2 + 0.75));
  g.add(bandeau(lignes, 3.8, 3.25, d / 2 + 1.0));
  // Tour : étages vitrés entre des planchers dans la matière du bâtiment.
  for (let i = 0; i < 4; i++) {
    g.add(bloc(3, 0.9, 2.6, couleurs.vitre, 0, 3.4 + i * 1.05, -0.4));
    g.add(bloc(3.15, 0.15, 2.75, m.mur, 0, 4.3 + i * 1.05, -0.4));
  }
  g.add(cylindre(0.05, 1.6, couleurs.metal, 0.9, 7.6, -0.4, 6));
  g.add(cylindre(0.12, 0.12, couleurs.rouge, 0.9, 9.2, -0.4, 8));
  return g;
}
