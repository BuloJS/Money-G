// De l'herbe qui n'est pas d'un seul vert : des plaques un peu plus sombres
// ou plus claires posées à plat, et des touffes à facettes. Elles prennent le
// matériau de l'herbe de leur île (les saisons le repeignent : touffes
// enneigées l'hiver) ; la couleur d'instance ne fait que nuancer.
// Deux maillages instanciés par île : presque rien à dessiner.

import * as THREE from "three";
import { surface, hauteurSol } from "../core/geographie.js";

// `zone` : { x, z, rayon } le disque où chercher ; `libre(x, z)` : pas de
// bâtiment ni de piste ici. `materiau` : celui de l'herbe de l'île.
export function construireTouffes({ zone, libre = () => true, materiau, touffes = 300, plaques = 60, graine = 1 }) {
  const g = new THREE.Group();
  let s = graine * 9301 + 49297;
  const hasard = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const ici = (x, z) => surface(x, z) === "herbe" && Math.abs(hauteurSol(x, z)) < 0.05 && libre(x, z);
  const tirer = (n) => {
    const l = [];
    for (let essai = 0; essai < n * 6 && l.length < n; essai++) {
      const a = hasard() * Math.PI * 2;
      const r = Math.sqrt(hasard()) * zone.rayon;
      const x = zone.x + Math.cos(a) * r;
      const z = zone.z + Math.sin(a) * r;
      if (ici(x, z)) l.push({ x, z });
    }
    return l;
  };
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const e = new THREE.Vector3();
  const c = new THREE.Color();
  const haut = new THREE.Vector3(0, 1, 0);

  const lieuxPlaques = tirer(plaques);
  const plaque = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 7).rotateX(-Math.PI / 2), materiau, lieuxPlaques.length);
  lieuxPlaques.forEach((p, i) => {
    const t = 1.2 + hasard() * 2.2;
    q.setFromAxisAngle(haut, hasard() * 6);
    plaque.setMatrixAt(i, m.compose(v.set(p.x, 0.012 + i * 0.0004, p.z), q, e.set(t, 1, t * (0.6 + hasard() * 0.5))));
    plaque.setColorAt(i, c.setScalar(hasard() < 0.5 ? 0.86 : 1.1));
  });
  plaque.receiveShadow = true;

  const lieuxTouffes = tirer(touffes);
  const touffe = new THREE.InstancedMesh(new THREE.ConeGeometry(0.16, 0.42, 4).translate(0, 0.21, 0), materiau, lieuxTouffes.length);
  lieuxTouffes.forEach((p, i) => {
    const t = 0.7 + hasard() * 0.7;
    q.setFromAxisAngle(haut, hasard() * 6);
    touffe.setMatrixAt(i, m.compose(v.set(p.x, 0, p.z), q, e.set(t, t * (0.8 + hasard() * 0.6), t)));
    touffe.setColorAt(i, c.setScalar(0.72 + hasard() * 0.25));
  });
  g.add(plaque, touffe);
  return g;
}
