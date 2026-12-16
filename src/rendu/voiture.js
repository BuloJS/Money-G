// Au volant : la voiture du garage en grand, la caméra qui suit, la poussière
// hors de la route, les flammes du turbo et les phares la nuit. Les règles
// sont dans core/voiture.js ; ici, on affiche.

import * as THREE from "three";
import { hauteurSol } from "../core/geographie.js";
import { reculCamera } from "../core/monture.js";
import { nouvelleVoiture, pasVoiture } from "../core/voiture.js";
import { construireVoiture } from "./maison.js";
import { creerParticules } from "./jetski.js";

const ECHELLE = 1.55;
const nuageK = (k) => (0.4 + k) * (1 - k);

export function creerConduite(scene) {
  const groupe = new THREE.Group();
  groupe.visible = false;
  scene.add(groupe);

  const caisse = new THREE.Group();
  caisse.rotation.order = "YXZ";
  groupe.add(caisse);
  let modele = null;
  let auto = null;

  const ombre = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 2.8),
    new THREE.MeshBasicMaterial({ color: 0x1b2420, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  ombre.rotation.x = -Math.PI / 2;
  groupe.add(ombre);

  const poussiere = creerParticules(
    70,
    new THREE.IcosahedronGeometry(0.16, 0),
    new THREE.MeshBasicMaterial({ color: 0xd9c9a3, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  const flammes = creerParticules(40, new THREE.IcosahedronGeometry(0.12, 0), new THREE.MeshBasicMaterial({ color: 0xffa21f }));
  groupe.add(poussiere.mesh, flammes.mesh);

  // Phares : deux faisceaux pour la nuit (ajoutés seulement pendant la conduite).
  const phares = new THREE.SpotLight(0xfff0c8, 0, 30, 0.55, 0.5, 1.2);
  phares.position.set(0, 0.7, 1.5);
  phares.target.position.set(0, -0.4, 10);
  caisse.add(phares.target);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
  const vise = new THREE.Vector3();
  const but = new THREE.Vector3();
  let capCamera = 0;
  let recul = 6;
  let fovBase = 58;
  let s = null;
  let roulis = 0;
  let minuterie = 0;

  function cadrer(dt, obstacles = []) {
    const k = dt === null ? 1 : Math.min(1, dt * 3);
    // En marche arrière, la caméra reste derrière la voiture (pas de demi-tour).
    let ecart = s.cap - capCamera;
    ecart = Math.atan2(Math.sin(ecart), Math.cos(ecart));
    capCamera += ecart * k;
    const voulu = reculCamera(s.x, s.z, capCamera, 6, obstacles);
    recul = dt === null || voulu < recul ? voulu : recul + (voulu - recul) * Math.min(1, dt * 2);
    const fx = Math.sin(capCamera);
    const fz = Math.cos(capCamera);
    but.set(s.x - fx * recul, s.y + 2.5 + (6 - recul) * 0.4, s.z - fz * recul);
    if (dt === null) camera.position.copy(but);
    else camera.position.lerp(but, Math.min(1, dt * 7));
    vise.set(s.x + fx * 4, s.y + 0.8, s.z + fz * 4);
    camera.lookAt(vise);
    const fov = fovBase + (s.turbo > 0 ? 9 : 0) + Math.max(0, s.v - 12) * 0.4;
    camera.fov += (fov - camera.fov) * (dt === null ? 1 : Math.min(1, dt * 4));
    camera.updateProjectionMatrix();
  }

  // `modeleVoiture` : citadine, berline ou sportive.
  function demarrer(modeleVoiture, depart, obstacles = []) {
    if (modele !== modeleVoiture) {
      if (auto) caisse.remove(auto);
      auto = construireVoiture(modeleVoiture);
      auto.scale.setScalar(ECHELLE);
      auto.traverse((o) => {
        if (o.isMesh) o.castShadow = true;
      });
      caisse.add(auto);
      modele = modeleVoiture;
    }
    s = nouvelleVoiture(depart);
    capCamera = s.cap;
    roulis = 0;
    poussiere.vider();
    flammes.vider();
    groupe.visible = true;
    caisse.add(phares);
    cadrer(null, obstacles);
  }

  function arreter() {
    const bilan = s ? { meilleur: s.tour.meilleur, tours: s.tour.tours } : null;
    s = null;
    groupe.visible = false;
    caisse.remove(phares);
    return bilan;
  }

  function animer(dt, t, entrees, nuit, obstacles) {
    if (!s) return [];
    const r = pasVoiture(s, entrees, dt, t, obstacles);
    s = r.etat;

    const fx = Math.sin(s.cap);
    const fz = Math.cos(s.cap);
    caisse.position.set(s.x, s.y, s.z);
    caisse.rotation.y = s.cap;
    // Le nez suit la pente (le pont) ; la caisse penche dans les virages.
    const avant = hauteurSol(s.x + fx, s.z + fz);
    const arriere = hauteurSol(s.x - fx, s.z - fz);
    caisse.rotation.x = -Math.atan2(avant - arriere, 2);
    const sens = (entrees.droite ? 1 : 0) - (entrees.gauche ? 1 : 0);
    roulis += (sens * 0.07 * Math.min(1, Math.abs(s.v) / 10) - roulis) * Math.min(1, dt * 6);
    caisse.rotation.z = roulis;
    ombre.position.set(s.x, s.y + 0.04, s.z);
    ombre.rotation.z = s.cap;

    // Poussière hors du goudron, flammes du turbo.
    minuterie -= dt;
    if (minuterie <= 0 && Math.abs(s.v) > 3) {
      minuterie = 0.05;
      if (s.sol === "herbe" || s.sol === "sable") {
        for (const c of [-1, 1]) {
          poussiere.lancer({
            x: s.x - fx * 1.4 + fz * c * 0.6, y: s.y + 0.1, z: s.z - fz * 1.4 - fx * c * 0.6,
            vx: -fx * 0.8, vz: -fz * 0.8, vy: 0.6, vie: 0.9, taille: 0.8 + Math.random(), echelle: nuageK,
          });
        }
      }
      if (s.turbo > 0) {
        flammes.lancer({
          x: s.x - fx * 1.7, y: s.y + 0.35, z: s.z - fz * 1.7,
          vx: -fx * 3, vz: -fz * 3, vy: 0.3, vie: 0.35, taille: 1.2, echelle: (k) => 1 - k,
        });
      }
    }
    const bouger = (q, d) => {
      q.x += q.vx * d;
      q.y += q.vy * d;
      q.z += q.vz * d;
    };
    poussiere.animer(dt, bouger);
    flammes.animer(dt, bouger);

    phares.intensity = nuit * 40;
    cadrer(dt, obstacles);
    return r.evenements;
  }

  function redimensionner(l, h) {
    camera.aspect = l / h;
    fovBase = camera.aspect < 0.8 ? 72 : 58;
    camera.fov = fovBase;
    camera.updateProjectionMatrix();
  }

  return { camera, demarrer, arreter, animer, redimensionner, etat: () => s };
}
