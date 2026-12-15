// 🎬 Cinéma — niveau 0 : écran en plein air. 1 : petite salle. 2 : grande salle
// avec enseigne verticale. 3 : deux salles. Mes séries les mieux notées
// passent sur l'écran, défilent sur la marquise et font les affiches.

import * as THREE from "three";
import { materiaux, couleurs, bloc, cylindre, corps, enseigne, texteEnseigne } from "./blocs.js";
import { textureAffiche, textureDefilante } from "./textures.js";

const ROUGE_CINE = "#a3201c";

const noteTexte = (n) => String(n).replace(".", ",");

// Marquise : « À L'AFFICHE  1. Titre ★ 5  •  2. … », qui défile si besoin.
function texteMarquise(top, ratio) {
  if (!top.length) return texteEnseigne("CINÉMA", { fond: "#fff5d6", couleur: ROUGE_CINE, largeur: 768, hauteur: 128 });
  const segments = [{ texte: "À L'AFFICHE   ", couleur: "#6b4a2a" }];
  top.forEach((s, i) => {
    if (i) segments.push({ texte: "   •   ", couleur: "#c9a96e" });
    segments.push({ texte: `${i + 1}. ${s.titre}`, couleur: ROUGE_CINE });
    if (s.note) segments.push({ texte: `  ★ ${noteTexte(s.note)}`, couleur: "#c98a00" });
  });
  return textureDefilante(segments, { ratio, fond: "#fff5d6", police: 0.55, vitesse: 70 });
}

function marquise(top, w, y, z) {
  const g = new THREE.Group();
  const e = enseigne(texteMarquise(top, w / 0.5), w, 0.5, {
    lumineuse: true,
    profondeur: 0.6,
    cadre: couleurs.rouge,
  });
  e.position.set(0, y, z);
  g.add(e);
  // Ampoules sous la marquise.
  const n = Math.round(w / 0.35);
  for (let i = 0; i < n; i++) {
    const a = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), couleurs.ampoule);
    a.position.set(-w / 2 + 0.17 + (i * (w - 0.34)) / (n - 1), y - 0.3, z + 0.25);
    g.add(a);
  }
  return g;
}

// Affiches de part et d'autre de la porte : une série du podium chacune.
const TEINTES = ["#3d5a80", "#a3201c", "#2f7a5f", "#b5651d", "#6d597a"];

function affiches(n, w, y, z, top) {
  const g = new THREE.Group();
  let k = 0;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / (n + 1)) * (i + 1);
    if (Math.abs(x) < 0.7) continue; // la porte au centre
    g.add(bloc(0.6, 0.85, 0.05, couleurs.cadre, x, y, z));
    const serie = top.length ? top[k % top.length] : null;
    const face = serie
      ? new THREE.MeshStandardMaterial({ map: textureAffiche(serie.titre, serie.note, TEINTES[k % TEINTES.length]), roughness: 0.6 })
      : new THREE.MeshStandardMaterial({ color: TEINTES[k % TEINTES.length], roughness: 0.6 });
    face.userData.jetable = true;
    g.add(bloc(0.48, 0.72, 0.06, face, x, y + 0.06, z + 0.01));
    k++;
  }
  return g;
}

function enseigneVerticale(x, y, z, h) {
  const e = enseigne(
    texteEnseigne("CINÉ", { fond: ROUGE_CINE, couleur: "#fff5d6", largeur: 128, hauteur: 512, police: 0.2 }),
    0.55,
    h,
    { lumineuse: true, profondeur: 0.15, cadre: couleurs.rouge },
  );
  e.rotation.y = Math.PI / 2;
  e.position.set(x, y, z);
  return e;
}

export function construireCinema(niveau, materiau, { top = [] } = {}) {
  const m = materiaux(materiau);
  const g = new THREE.Group();

  if (niveau <= 0) {
    // Écran sur deux poteaux, trois rangées de bancs.
    g.add(bloc(4.4, 0.06, 4, couleurs.terre));
    for (const x of [-1.6, 1.6]) g.add(cylindre(0.08, 2.6, couleurs.piquet, x, 0, -1.3, 6));
    // L'écran projette la série la mieux notée (il luit le soir).
    if (top.length) {
      const ecran = enseigne(textureAffiche(top[0].titre, top[0].note, "#24344a", { largeur: 512, hauteur: 288 }), 3.4, 1.9, {
        lumineuse: true, profondeur: 0.08, cadre: couleurs.ecran,
      });
      ecran.position.set(0, 0.7 + 0.95, -1.28);
      g.add(ecran);
    } else {
      g.add(bloc(3.4, 1.9, 0.08, couleurs.ecran, 0, 0.7, -1.28));
    }
    g.add(bloc(3.6, 0.12, 0.16, couleurs.piquet, 0, 2.6, -1.3));
    for (let r = 0; r < 3; r++) {
      g.add(bloc(2.6 - r * 0.2, 0.12, 0.35, m.planche, 0, 0.42, 0.2 + r * 0.8));
      for (const x of [-1, 1]) g.add(bloc(0.1, 0.42, 0.3, m.planche, x * (1.1 - r * 0.1), 0, 0.2 + r * 0.8));
    }
    return g;
  }

  const w = niveau >= 2 ? 5 : 4.4;
  const d = niveau >= 2 ? 4 : 3.2;
  const h = niveau >= 2 ? 3.8 : 2.9;
  g.add(bloc(w + 0.8, 0.2, d + 1.2, m.socle, 0, 0, 0.2));
  const c = corps(w, d, 1, h, m.mur, { fenetresParFace: 0 });
  c.position.y = 0.2;
  g.add(c);
  g.add(bloc(w + 0.2, 0.3, d + 0.2, m.socle, 0, h + 0.2, 0)); // corniche
  g.add(marquise(top, Math.min(w - 0.6, 3.6), 1.95, d / 2 + 0.32));
  g.add(affiches(niveau >= 2 ? 6 : 4, w, 0.45, d / 2 + 0.03, top));

  if (niveau >= 2) g.add(enseigneVerticale(w / 2 - 0.2, 2.2, d / 2 + 0.1, 2.4));

  if (niveau >= 3) {
    // Deuxième salle derrière, plus haute, et grand fronton lumineux.
    const salle2 = corps(4, 3, 1, 4.6, m.mur, { fenetresParFace: 0, porteDevant: false });
    salle2.position.set(-0.4, 0.2, -d / 2 - 1.2);
    g.add(salle2);
    g.add(bloc(4.2, 0.3, 3.2, m.socle, -0.4, 4.8, -d / 2 - 1.2));
    const fronton = enseigne(texteEnseigne("CINÉMA", { fond: ROUGE_CINE, couleur: "#fff5d6", largeur: 512, hauteur: 128 }), 2.8, 0.7, {
      lumineuse: true,
      cadre: couleurs.rouge,
    });
    fronton.position.set(0, h + 0.85, d / 2 - 0.1);
    g.add(fronton);
  }
  return g;
}
