// Jour et nuit à l'heure réelle : lumière, couleur de la mer et du ciel,
// fenêtres et ampoules qui s'allument le soir. `nuit` va de 0 (plein jour) à 1.

import * as THREE from "three";
import { couleurs } from "./blocs.js";

// Ambiances clés, interpolées selon l'heure (0 à 24).
const CLES = [
  { h: 0, nuit: 1, ciel: [0x0e1a33, 0x1b2c4f, 0x23406a], hemi: [0x4a5f8a, 0x2a2e33, 0.62], soleil: [0xaec6ff, 0.45], mer: 0x1d4a6b },
  { h: 5.5, nuit: 1, ciel: [0x0e1a33, 0x1b2c4f, 0x23406a], hemi: [0x4a5f8a, 0x2a2e33, 0.62], soleil: [0xaec6ff, 0.45], mer: 0x1d4a6b },
  { h: 7, nuit: 0.3, ciel: [0xf6c9a8, 0xbfd8e8, 0x6fb3d0], hemi: [0xffd9c0, 0x6b7a4a, 1.15], soleil: [0xffb27a, 1.5], mer: 0x3a92b8 },
  { h: 9, nuit: 0, ciel: [0xbfe6f5, 0x8fd0ea, 0x5fb7d8], hemi: [0xdff3ff, 0x6b8a4a, 1.6], soleil: [0xfff1d6, 2.4], mer: 0x3aa6c8 },
  { h: 17.5, nuit: 0, ciel: [0xbfe6f5, 0x8fd0ea, 0x5fb7d8], hemi: [0xdff3ff, 0x6b8a4a, 1.6], soleil: [0xfff1d6, 2.4], mer: 0x3aa6c8 },
  { h: 19.5, nuit: 0.45, ciel: [0xf3a77a, 0xc98aa6, 0x5f7fb0], hemi: [0xffc4a0, 0x5a5a40, 1.1], soleil: [0xff9a5c, 1.3], mer: 0x2f7ea6 },
  { h: 21, nuit: 1, ciel: [0x0e1a33, 0x1b2c4f, 0x23406a], hemi: [0x4a5f8a, 0x2a2e33, 0.62], soleil: [0xaec6ff, 0.45], mer: 0x1d4a6b },
  { h: 24, nuit: 1, ciel: [0x0e1a33, 0x1b2c4f, 0x23406a], hemi: [0x4a5f8a, 0x2a2e33, 0.62], soleil: [0xaec6ff, 0.45], mer: 0x1d4a6b },
];

const a = new THREE.Color();
const b = new THREE.Color();
const melange = (c1, c2, t) => a.setHex(c1).lerp(b.setHex(c2), t).getHex();
const hex = (c) => `#${c.toString(16).padStart(6, "0")}`;

// Fenêtres : bleu nuit le jour, lumière chaude le soir.
const FENETRE_JOUR = new THREE.Color(0x0b1a26);
const FENETRE_NUIT = new THREE.Color(0xffc766);
const VITRE_JOUR = new THREE.Color(0x16303d);

export function ambiance(heure) {
  const h = ((heure % 24) + 24) % 24;
  let i = 0;
  while (CLES[i + 1].h < h) i++;
  const k1 = CLES[i];
  const k2 = CLES[i + 1];
  const t = (h - k1.h) / (k2.h - k1.h || 1);
  return {
    nuit: k1.nuit + (k2.nuit - k1.nuit) * t,
    ciel: k1.ciel.map((c, j) => melange(c, k2.ciel[j], t)),
    hemiCiel: melange(k1.hemi[0], k2.hemi[0], t),
    hemiSol: melange(k1.hemi[1], k2.hemi[1], t),
    hemiForce: k1.hemi[2] + (k2.hemi[2] - k1.hemi[2]) * t,
    soleil: melange(k1.soleil[0], k2.soleil[0], t),
    soleilForce: k1.soleil[1] + (k2.soleil[1] - k1.soleil[1]) * t,
    mer: melange(k1.mer, k2.mer, t),
  };
}

// Heure à afficher : réelle, ou forcée par ?heure=21 (pour voir la nuit en plein jour).
export function heureActuelle() {
  const forcee = Number(new URLSearchParams(location.search).get("heure"));
  if (new URLSearchParams(location.search).has("heure") && Number.isFinite(forcee)) return forcee;
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
}

export function creerCiel({ hemi, soleil, mer, dome = null }) {
  const etat = { nuit: 0 };
  function regler(heure) {
    const x = ambiance(heure);
    etat.nuit = x.nuit;
    hemi.color.setHex(x.hemiCiel);
    hemi.groundColor.setHex(x.hemiSol);
    hemi.intensity = x.hemiForce;
    soleil.color.setHex(x.soleil);
    soleil.intensity = x.soleilForce;
    // Le soleil tourne autour de l'île dans la journée ; la lune reste au sud-est.
    const jour = Math.min(1, Math.max(0, (heure - 6) / 14));
    const angle = x.nuit > 0.9 ? 0.6 : -0.4 + jour * 1.8;
    soleil.position.set(Math.cos(angle) * 18, 26 - Math.abs(jour - 0.5) * 12, Math.sin(angle) * 14 + 4);
    soleil.userData.base = soleil.position.clone(); // vu de l'île ; le monde le décale pendant une balade
    mer.material.color.setHex(x.mer);
    couleurs.verre.emissive.copy(FENETRE_JOUR).lerp(FENETRE_NUIT, x.nuit);
    couleurs.verre.emissiveIntensity = 1 + x.nuit * 0.4;
    couleurs.vitre.emissive.copy(VITRE_JOUR).lerp(FENETRE_NUIT, x.nuit * 0.7);
    couleurs.ampoule.emissiveIntensity = 0.9 + x.nuit * 1.3;
    const racine = document.documentElement.style;
    racine.setProperty("--ciel-haut", hex(x.ciel[0]));
    racine.setProperty("--ciel-milieu", hex(x.ciel[1]));
    racine.setProperty("--ciel-bas", hex(x.ciel[2]));
    document.body.classList.toggle("nuit", x.nuit > 0.6);
    dome?.regler(x, soleil.position);
  }
  return { regler, etat };
}
