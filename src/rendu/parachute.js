// Le parachutiste : un pilote casqué sous une voile à bandes, reliée par des
// suspentes. La voile se déplie à l'ouverture (`ouvrir(k)`, k de 0 à 1).

import * as THREE from "three";

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });

// Une voile en dôme aplati, à bandes de couleurs alternées.
function geometrieVoile(couleurs, bandes = 12) {
  const geo = new THREE.SphereGeometry(1, bandes * 2, 6, 0, Math.PI * 2, 0, Math.PI * 0.42).toNonIndexed();
  const pos = geo.attributes.position;
  const col = [];
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    // La bande d'un triangle : l'angle de son centre autour de l'axe.
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const bande = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * bandes) % bandes;
    c.set(couleurs[bande % couleurs.length]);
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

export function construireParachutiste(couleur = 0xd23b32) {
  const g = new THREE.Group();

  // Le pilote : combinaison à la couleur de la voiture, casque, bras levés
  // vers les commandes, jambes pendantes.
  const pilote = new THREE.Group();
  const combi = mat(couleur);
  const corps = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.45, 4, 8), combi);
  corps.position.y = 0.55;
  const casque = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), mat(0xf4f1ea, { roughness: 0.4 }));
  casque.position.y = 1.08;
  const visiere = new THREE.Mesh(new THREE.SphereGeometry(0.205, 12, 8, -0.9, 1.8, 1.2, 0.7), mat(0x1d2a38, { roughness: 0.2 }));
  visiere.position.y = 1.08;
  pilote.add(corps, casque, visiere);
  for (const s of [-1, 1]) {
    const bras = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.5, 3, 6), combi);
    bras.position.set(s * 0.3, 1.05, 0);
    bras.rotation.z = -s * 0.35;
    const jambe = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.5, 3, 6), mat(0x2a2f38));
    jambe.position.set(s * 0.11, 0.12, 0.05);
    jambe.rotation.x = 0.25;
    pilote.add(bras, jambe);
  }
  pilote.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  g.add(pilote);

  // La voile, au-dessus, et les suspentes jusqu'aux épaules.
  const voile = new THREE.Group();
  voile.position.y = 1.5;
  const dome = new THREE.Mesh(
    geometrieVoile([couleur, 0xf4f1ea, 0xf2c94c, 0xf4f1ea]),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, flatShading: true }),
  );
  dome.scale.set(3.2, 1.3, 2.2);
  dome.position.y = 3.2 - 1.3;
  dome.castShadow = true;
  voile.add(dome);
  const bord = [];
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const r = Math.sin(Math.PI * 0.42);
    bord.push(Math.cos(a) * r * 3.2, 3.2 - 1.3 + Math.cos(Math.PI * 0.42) * 1.3, Math.sin(a) * r * 2.2);
  }
  const lignes = [];
  for (let k = 0; k < 10; k++) {
    const s = bord[k * 3] > 0 ? 1 : -1;
    lignes.push(s * 0.28, -0.4, 0, bord[k * 3], bord[k * 3 + 1], bord[k * 3 + 2]);
  }
  const suspentes = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(lignes, 3)),
    new THREE.LineBasicMaterial({ color: 0x3a3f46 }),
  );
  voile.add(suspentes);
  g.add(voile);

  const ouvrir = (k) => {
    voile.visible = k > 0.02;
    const e = 0.15 + 0.85 * k;
    voile.scale.set(e, 0.4 + 0.6 * k, e);
  };
  ouvrir(0);
  g.userData = { voile, pilote, ouvrir };
  return g;
}
