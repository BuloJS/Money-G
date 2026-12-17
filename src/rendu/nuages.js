// Des nuages low-poly, loin du village : de quoi habiter le ciel en
// jet ski, en voiture et en avion. Un seul maillage instancié (des boules
// à facettes regroupées par nuage), qui dérive lentement autour de l'archipel.
// Teinte : blanc le jour, rosé au couchant (via le soleil), gris-bleu la nuit.

import * as THREE from "three";
import { ILE_CIRCUIT } from "../core/geographie.js";

const NOMBRE = 18;
const BOULES = 7;
const NUIT = new THREE.Color(0x4d5d78);

export function creerNuages() {
  const groupe = new THREE.Group();
  // Le centre de la ronde : entre le village et l'île du circuit.
  groupe.position.set(ILE_CIRCUIT.x / 2, 0, ILE_CIRCUIT.z / 2);
  // Hors du brouillard : sinon, au loin, ils prennent la couleur du ciel.
  // Lisses (plus de facettes) : des boules de coton, ombrées dessous.
  const materiau = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9aa8ba, emissiveIntensity: 0.42, fog: false });
  const maillage = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), materiau, NOMBRE * BOULES);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  let graine = 7;
  const hasard = () => ((graine = (graine * 16807) % 2147483647) / 2147483647);
  let k = 0;
  for (let n = 0; n < NOMBRE; n++) {
    const a = (n / NOMBRE) * Math.PI * 2 + hasard() * 0.3;
    const r = 95 + hasard() * 180;
    const y = 26 + hasard() * 24; // l'avion (plafond 60 m) passe au milieu
    const taille = 5 + hasard() * 6;
    for (let b = 0; b < BOULES; b++) {
      const t = b / (BOULES - 1) - 0.5;
      v.set(Math.cos(a) * r + t * taille * 2.2 + (hasard() - 0.5) * 2, y + (1 - Math.abs(t) * 1.6) * taille * 0.45, Math.sin(a) * r + (hasard() - 0.5) * taille);
      const e = taille * (1 - Math.abs(t) * 0.9) * (0.75 + hasard() * 0.35);
      s.set(e, e * 0.7, e);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), hasard() * 6);
      maillage.setMatrixAt(k++, m.compose(v, q, s));
    }
  }
  maillage.frustumCulled = false;
  groupe.add(maillage);

  function animer(dt, nuit, soleil) {
    groupe.rotation.y += dt * 0.004;
    // Au couchant, la lumière du soleil (orangée) colore le dessous ; la nuit, gris-bleu.
    materiau.emissive.setHex(0x8796a8).lerp(NUIT, nuit);
    materiau.color.setHex(0xffffff).lerp(NUIT, nuit * 0.8);
    if (soleil) materiau.emissive.lerp(soleil.color, 0.15 * (1 - nuit));
  }
  return { groupe, animer };
}
