// Deux effets légers pour sentir la vitesse, communs à la voiture et au jet
// ski : des lignes de vent qui filent autour de l'écran quand on va très vite
// (ou au boost), et des traces de pneus sur le goudron quand on drifte. Tout
// est instancié : un appel de dessin chacun.

import * as THREE from "three";

// Les lignes de vent : de fins traits blancs autour de l'axe de la caméra, qui
// arrivent du fond et passent de chaque côté. `intensite` (0 à 1) règle leur
// opacité ; à 0, rien n'est dessiné.
export function creerLignesVitesse(nombre = 40) {
  const geo = new THREE.PlaneGeometry(0.025, 1.8).rotateX(-Math.PI / 2); // à plat, long le long de z
  const materiau = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const mesh = new THREE.InstancedMesh(geo, materiau, nombre);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 5;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const lignes = Array.from({ length: nombre }, () => nouvelle({}, true));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const axeZ = new THREE.Vector3(0, 0, 1);
  const pos = new THREE.Vector3();
  const echelle = new THREE.Vector3(1, 1, 1);
  let force = 0;

  function nouvelle(l, partout) {
    l.a = Math.random() * Math.PI * 2;
    l.r = 2.2 + Math.random() * 2.6;
    l.z = partout ? -2 - Math.random() * 10 : -11 - Math.random() * 2;
    l.v = 0.8 + Math.random() * 0.5;
    return l;
  }

  // Suivre la caméra : le groupe est dans la scène, placé sur elle.
  function animer(dt, camera, intensite, vitesse) {
    force += (intensite - force) * Math.min(1, dt * 4);
    mesh.visible = force > 0.02;
    if (!mesh.visible) return;
    mesh.position.copy(camera.position);
    mesh.quaternion.copy(camera.quaternion);
    materiau.opacity = 0.5 * force;
    lignes.forEach((l, i) => {
      l.z += Math.max(12, vitesse * 2.2) * l.v * dt;
      if (l.z > -1.5) nouvelle(l, false);
      // Couché face à l'axe de la caméra, du côté de son angle.
      q.setFromAxisAngle(axeZ, l.a + Math.PI / 2);
      pos.set(Math.cos(l.a) * l.r, Math.sin(l.a) * l.r, l.z);
      // Elles naissent au fond et s'amincissent tout près.
      const k = Math.max(1e-3, Math.min(1, (-l.z - 1.5) / 2.5) * Math.min(1, (13 + l.z) / 4));
      echelle.set(k, 1, (0.6 + force) * k);
      m.compose(pos, q, echelle);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { mesh, animer };
}

// Les traces de pneus : des bandes sombres posées sur le sol, de proche en
// proche, pour chaque roue arrière. Les plus vieilles sont réutilisées.
export function creerTraces(nombre = 260) {
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const materiau = new THREE.MeshBasicMaterial({
    color: 0x16171a, transparent: true, opacity: 0.38, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.InstancedMesh(geo, materiau, nombre);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const axeY = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const echelle = new THREE.Vector3();
  const derniers = [];
  let prochain = 0;

  function vider() {
    m.makeScale(0, 0, 0);
    for (let i = 0; i < nombre; i++) mesh.setMatrixAt(i, m);
    mesh.instanceMatrix.needsUpdate = true;
    derniers.length = 0;
  }
  vider();

  // Une trace de la roue `roue` jusqu'à (x, y, z) ; la première pose le point.
  function marquer(roue, x, y, z) {
    const d0 = derniers[roue];
    derniers[roue] = { x, y, z };
    if (!d0) return;
    const dx = x - d0.x;
    const dz = z - d0.z;
    const long = Math.hypot(dx, dz);
    if (long < 0.05 || long > 2) return;
    q.setFromAxisAngle(axeY, Math.atan2(dx, dz));
    pos.set((x + d0.x) / 2, Math.max(y, d0.y) + 0.025, (z + d0.z) / 2);
    echelle.set(0.2, 1, long + 0.04);
    m.compose(pos, q, echelle);
    mesh.setMatrixAt(prochain, m);
    prochain = (prochain + 1) % nombre;
    mesh.instanceMatrix.needsUpdate = true;
  }

  // Roues levées (ou plus de glisse) : la trace suivante repart à zéro.
  function couper() {
    derniers.length = 0;
  }

  return { mesh, marquer, couper, vider };
}
