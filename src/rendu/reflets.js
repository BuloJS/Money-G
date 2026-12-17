// Des reflets de ciel pour les engins (peinture, vitres, chromes) : un petit
// ciel en dégradé (bleu en haut, horizon clair, sol sable-gris en bas),
// préfiltré une seule fois. Seuls les matériaux inscrits ici le reçoivent :
// le reste de l'île garde son éclairage. La nuit, les reflets s'éteignent.

import * as THREE from "three";

let texture = null;
const inscrits = new Set();

// À appeler une fois, avec le moteur de rendu.
export function preparerReflets(moteur) {
  if (texture) return;
  const scene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 32, 16);
  const couleurs = [];
  const haut = new THREE.Color(0x4f9fdc);
  const horizon = new THREE.Color(0xf4f1e8);
  const bas = new THREE.Color(0xb4ad98);
  const c = new THREE.Color();
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 10;
    if (y > 0) c.copy(horizon).lerp(haut, Math.pow(y, 0.6));
    else c.copy(horizon).lerp(bas, Math.min(1, -y * 3));
    couleurs.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(couleurs, 3));
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  // Un « soleil » : une tache claire, pour un reflet net sur la carrosserie.
  const soleil = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  soleil.position.set(5, 7, 4);
  scene.add(soleil);
  const pmrem = new THREE.PMREMGenerator(moteur);
  texture = pmrem.fromScene(scene, 0.02).texture;
  pmrem.dispose();
  geo.dispose();
  for (const m of inscrits) appliquer(m);
}

function appliquer(m) {
  if (!texture) return;
  m.envMap = texture;
  m.needsUpdate = true;
}

// Inscrit un matériau : `force` = l'intensité du reflet en plein jour.
export function refleter(materiau, force = 1) {
  materiau.userData.reflet = force;
  materiau.envMapIntensity = force;
  inscrits.add(materiau);
  appliquer(materiau);
  return materiau;
}

// 0 le jour, 1 la nuit.
export function reglerReflets(nuit) {
  for (const m of inscrits) m.envMapIntensity = m.userData.reflet * (1 - nuit * 0.85);
}

// Une peinture vernie : la couleur, et par-dessus un vernis net qui reflète
// le ciel (le reflet reste lisible même sur une teinte sombre).
export function peintureVernie(couleur, { rugosite = 0.32, metal = 0.12, force = 1 } = {}) {
  return refleter(new THREE.MeshPhysicalMaterial({
    color: couleur, roughness: rugosite, metalness: metal, clearcoat: 1, clearcoatRoughness: 0.06,
  }), force);
}
