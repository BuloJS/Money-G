// 🏠 Maison — niveau 0 : fondations et cabane. 1 : maison. 2 : deux étages. 3 : villa.
// Garage accolé à droite dès le niveau 1 (toit-terrasse au niveau 3) ; la voiture déclarée est garée devant.

import * as THREE from "three";
import { materiaux, couleurs, bloc, cylindre, corps, toit } from "./blocs.js";

export function construireMaison(niveau, materiau, details = {}) {
  const g = construireCorps(niveau, materiau);
  const m = materiaux(materiau);
  if (niveau >= 1) g.add(construireGarage(m, !!details.voiture, niveau >= 3));
  if (details.voiture) {
    const v = construireVoiture(details.voiture);
    // Dans l'allée du garage, ou à côté de la cabane avant le niveau 1.
    if (niveau >= 1) v.position.set(GARAGE.x, 0, GARAGE.d / 2 + 1.35);
    else v.position.set(1.4, 0, 2.6);
    v.userData.garee = true; // cachée quand on part la conduire
    g.add(v);
  }
  return g;
}

function construireCorps(niveau, materiau) {
  const m = materiaux(materiau);
  const g = new THREE.Group();

  if (niveau <= 0) {
    g.add(bloc(5, 0.25, 4.2, m.socle));
    const cabane = corps(2, 2, 1, 1.6, m.mur, { fenetresParFace: 0 });
    cabane.position.set(-1, 0.25, 0.2);
    g.add(cabane);
    g.add(toit(2, 2, 0.9, m.toit, m.mur, 1.85).translateX(-1).translateZ(0.2));
    for (let i = 0; i < 3; i++) {
      const p = bloc(1.8, 0.12, 0.3, m.planche, 1.3, 0.25 + i * 0.12, 0.6 - i * 0.05);
      p.rotation.y = 0.2 * i;
      g.add(p);
    }
    return g;
  }

  if (niveau === 1) {
    g.add(bloc(4.8, 0.2, 4.2, m.socle));
    const c = corps(4, 3.4, 1, 2.2, m.mur, { fenetresParFace: 3 });
    c.position.y = 0.2;
    g.add(c, toit(4, 3.4, 1.4, m.toit, m.mur, 2.4));
    return g;
  }

  const w = niveau >= 3 ? 4.6 : 4.4;
  const d = niveau >= 3 ? 3.8 : 3.6;
  g.add(bloc(w + 0.8, 0.2, d + 0.8, m.socle));
  const c = corps(w, d, 2, 2, m.mur, { fenetresParFace: 3 });
  c.position.y = 0.2;
  g.add(c, toit(w, d, 1.6, m.toit, m.mur, 4.2));
  g.add(bloc(0.5, 1.6, 0.5, m.mur, w / 2 - 0.8, 4.4, -d / 4)); // cheminée
  g.add(bloc(w + 0.08, 0.1, d + 0.08, couleurs.cadre, 0, 2.15, 0)); // bandeau

  if (niveau >= 3) {
    // Auvent d'entrée et haie ; l'annexe à toit-terrasse est le garage.
    g.add(bloc(1.6, 0.1, 0.9, m.toit, 0, 1.75, d / 2 + 0.45));
    for (const x of [-0.7, 0.7]) g.add(bloc(0.1, 1.55, 0.1, couleurs.cadre, x, 0.2, d / 2 + 0.85));
    g.add(bloc(4.6, 0.7, 0.5, couleurs.haie, 0, 0, -d / 2 - 0.9)); // haie derrière
  }
  return g;
}

// ------------------------------------------------------------------ garage --

const GARAGE = { x: 4.1, w: 2.5, d: 3.2, h: 1.9 };
const gravier = new THREE.MeshStandardMaterial({ color: 0xcfc4ad, roughness: 1 });
const pneu = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.8 });
const phare = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 0.6 });

function construireGarage(m, ouvert, terrasse) {
  const { x, w, d, h } = GARAGE;
  const g = new THREE.Group();
  g.add(bloc(w + 0.3, 0.2, d + 0.3, m.socle, x, 0, 0));
  g.add(bloc(w, h, d, m.mur, x, 0.2, 0));
  g.add(bloc(w + 0.35, 0.18, d + 0.35, m.socle, x, h + 0.2, 0)); // toit plat
  g.add(bloc(w + 0.1, 0.12, 0.1, couleurs.cadre, x, h + 0.08, d / 2 + 0.02));
  // Porte basculante : relevée (ouverture sombre) quand la voiture est sortie.
  const porte = ouvert ? couleurs.verre : couleurs.cadre;
  g.add(bloc(w - 0.5, h - 0.45, 0.06, porte, x, 0.2, d / 2 + 0.01));
  if (!ouvert) {
    for (let i = 1; i < 4; i++) g.add(bloc(w - 0.5, 0.03, 0.08, couleurs.metal, x, 0.2 + (i * (h - 0.45)) / 4, d / 2 + 0.02));
  }
  g.add(bloc(w - 0.2, 0.04, 2.7, gravier, x, 0, d / 2 + 1.35)); // allée
  if (terrasse) {
    const y = h + 0.38;
    for (const [bx, bz, lx, lz] of [
      [x, d / 2 + 0.15, w + 0.35, 0.06],
      [x, -d / 2 - 0.15, w + 0.35, 0.06],
      [x + w / 2 + 0.15, 0, 0.06, d + 0.35],
    ]) {
      g.add(bloc(lx, 0.45, lz, couleurs.metal, bx, y, bz));
    }
    g.add(bloc(0.5, 0.5, 0.5, couleurs.haie, x + 0.6, y, -0.6)); // jardinière
  }
  return g;
}

// Trois silhouettes, selon le modèle tiré de la valeur (voir VOITURES).
const MODELES = {
  citadine: { l: 1.55, la: 0.9, h: 0.42, cl: 0.95, ch: 0.42, cz: -0.1, couleur: couleurs.vert },
  berline: { l: 2.05, la: 0.95, h: 0.42, cl: 1.1, ch: 0.38, cz: -0.1, couleur: couleurs.bleu },
  sportive: { l: 2.15, la: 1.0, h: 0.34, cl: 0.85, ch: 0.28, cz: -0.25, couleur: couleurs.rouge, aileron: true },
};

export function construireVoiture(modele) {
  const c = MODELES[modele] ?? MODELES.citadine;
  const g = new THREE.Group();
  const garde = 0.16;
  g.add(bloc(c.la, c.h, c.l, c.couleur, 0, garde, 0));
  g.add(bloc(c.la * 0.86, c.ch, c.cl, c.couleur, 0, garde + c.h, c.cz));
  g.add(bloc(c.la * 0.88, c.ch * 0.7, c.cl * 0.9, couleurs.vitre, 0, garde + c.h + 0.04, c.cz));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const r = cylindre(0.19, 0.16, pneu, sx * (c.la / 2 - 0.02), 0, sz * (c.l / 2 - 0.38), 12);
      r.rotation.z = Math.PI / 2;
      r.position.y = 0.19;
      g.add(r);
    }
    g.add(bloc(0.2, 0.09, 0.04, phare, sx * (c.la / 2 - 0.18), garde + c.h * 0.5, c.l / 2));
  }
  if (c.aileron) {
    g.add(bloc(c.la * 0.9, 0.05, 0.25, couleurs.metal, 0, garde + c.h + 0.18, -c.l / 2 + 0.15));
    for (const sx of [-0.3, 0.3]) g.add(bloc(0.05, 0.18, 0.05, couleurs.metal, sx, garde + c.h, -c.l / 2 + 0.15));
  }
  return g;
}
