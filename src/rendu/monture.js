// À dos de créature : la créature de l'enclos en grand, toi sur son dos,
// galop qui balance, poussière, et la caméra qui suit. Les règles sont dans
// core/monture.js ; ici, on affiche.

import * as THREE from "three";
import { nouvelleMonture, pasMonture, reculCamera, sol, GALOP } from "../core/monture.js";
import { creature } from "./creatures.js";
import { silhouette } from "./habitants.js";
import { creerParticules } from "./jetski.js";
import { liberer } from "./liberer.js";

const poussiere = (k) => (0.4 + k) * (1 - k);

export function creerChevauchee(scene) {
  const groupe = new THREE.Group();
  groupe.visible = false;
  scene.add(groupe);

  // Le porteur : la créature (reconstruite à chaque balade) et toi.
  const porteur = new THREE.Group();
  porteur.rotation.order = "YXZ";
  groupe.add(porteur);
  const cavalier = silhouette(0xf1c7a0, { haut: 0xe0832f, bas: 0x2b3a55, cheveux: 0x4a2c1a });
  cavalier.scale.setScalar(0.8);
  porteur.add(cavalier);
  let bete = null;
  let hauteurDos = 1.4;

  const ombre = new THREE.Mesh(
    new THREE.CircleGeometry(0.9, 20),
    new THREE.MeshBasicMaterial({ color: 0x223018, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  ombre.rotation.x = -Math.PI / 2;
  groupe.add(ombre);

  const nuage = creerParticules(
    60,
    new THREE.IcosahedronGeometry(0.14, 0),
    new THREE.MeshBasicMaterial({ color: 0xd9c9a3, transparent: true, opacity: 0.6, depthWrite: false }),
  );
  groupe.add(nuage.mesh);

  // Une petite lanterne le soir.
  const lanterne = new THREE.PointLight(0xffc77a, 0, 9, 1.4);
  lanterne.position.set(0, 2.2, 0.6);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
  const vise = new THREE.Vector3();
  let capCamera = 0;
  let s = null;
  let inclinaison = 0;
  let minuterie = 0;
  let foulee = 0;

  // Derrière la monture ; si un mur est dans le dos, la caméra s'approche et
  // monte pour regarder par-dessus.
  let recul = 5.4;
  function cadrer(dt, obstacles = []) {
    const k = dt === null ? 1 : Math.min(1, dt * 3.5);
    let ecart = s.cap - capCamera;
    ecart = Math.atan2(Math.sin(ecart), Math.cos(ecart));
    capCamera += ecart * k;
    const fx = Math.sin(capCamera);
    const fz = Math.cos(capCamera);
    const voulu = reculCamera(s.x, s.z, capCamera, 5.4, obstacles);
    recul = dt === null || voulu < recul ? voulu : recul + (voulu - recul) * Math.min(1, dt * 2);
    const y = sol(s.x, s.z);
    const but = new THREE.Vector3(s.x - fx * recul, y + hauteurDos + 1.9 + (5.4 - recul) * 0.45 + s.h * 0.5, s.z - fz * recul);
    if (dt === null) camera.position.copy(but);
    else camera.position.lerp(but, Math.min(1, dt * 6));
    vise.set(s.x + fx * 3, y + hauteurDos * 0.8 + s.h, s.z + fz * 3);
    camera.lookAt(vise);
  }

  // `carte` : la carte dont la créature vient ; `depart` : { x, z, cap }.
  function demarrer(carte, depart, obstacles = []) {
    if (bete) {
      porteur.remove(bete);
      liberer(bete);
    }
    bete = creature(carte);
    // Toutes à taille de monture ; les plus précieuses restent un peu plus grandes.
    const k = 2.2 + (bete.scale.x - 0.85) * 0.8;
    bete.scale.setScalar(k);
    bete.userData.id = null;
    porteur.add(bete);
    hauteurDos = 0.6 * k;
    cavalier.position.set(0, hauteurDos - 0.28, -0.05 * k);
    ombre.scale.setScalar(k / 2.2);
    s = nouvelleMonture(depart);
    capCamera = s.cap;
    inclinaison = 0;
    nuage.vider();
    groupe.visible = true;
    porteur.add(lanterne);
    cadrer(null, obstacles);
  }

  function arreter() {
    const bilan = s ? { distance: s.distance, sauts: s.sauts } : null;
    s = null;
    groupe.visible = false;
    porteur.remove(lanterne);
    return bilan;
  }

  function soulever(n, force) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      nuage.lancer({
        x: s.x + Math.cos(a) * 0.4, y: sol(s.x, s.z) + 0.1, z: s.z + Math.sin(a) * 0.4,
        vx: Math.cos(a) * force, vz: Math.sin(a) * force, vy: 0.4 + Math.random() * 0.4,
        vie: 0.8 + Math.random() * 0.4, taille: 1 + Math.random(), echelle: poussiere,
      });
    }
  }

  function animer(dt, t, entrees, nuit, obstacles) {
    if (!s) return [];
    const r = pasMonture(s, entrees, dt, obstacles);
    s = r.etat;
    for (const e of r.evenements) {
      if (e.type === "atterrissage") soulever(10, 1.4);
      else if (e.type === "saut") soulever(5, 0.8);
      else if (e.type === "choc") soulever(6, 1);
    }

    // Galop : la foulée s'accélère avec la vitesse, le corps monte et descend
    // en se balançant d'avant en arrière ; on se penche dans les virages.
    const allure = s.v / GALOP;
    foulee += dt * (4 + s.v * 1.3);
    const rebond = s.enLair ? 0 : Math.abs(Math.sin(foulee)) * 0.22 * allure;
    const sens = (entrees.droite ? 1 : 0) - (entrees.gauche ? 1 : 0);
    inclinaison += (sens * 0.22 * allure - inclinaison) * Math.min(1, dt * 6);
    const y = sol(s.x, s.z);
    porteur.position.set(s.x, y + s.h + rebond, s.z);
    porteur.rotation.y = s.cap;
    porteur.rotation.x = s.enLair ? -s.vh * 0.04 : Math.sin(foulee * 2) * 0.07 * allure;
    porteur.rotation.z = inclinaison;
    cavalier.position.y = hauteurDos - 0.28 + (s.enLair ? 0.08 : Math.abs(Math.sin(foulee - 0.6)) * 0.06 * allure);
    cavalier.rotation.x = 0.1 + 0.15 * allure;

    ombre.position.set(s.x, y + 0.04, s.z);
    ombre.material.opacity = 0.3 / (1 + s.h);

    minuterie -= dt;
    if (!s.enLair && s.v > 2.5 && minuterie <= 0) {
      minuterie = 0.09;
      const fx = Math.sin(s.cap);
      const fz = Math.cos(s.cap);
      nuage.lancer({
        x: s.x - fx * 0.6 + (Math.random() - 0.5) * 0.5, y: y + 0.08, z: s.z - fz * 0.6 + (Math.random() - 0.5) * 0.5,
        vx: -fx * 0.6, vz: -fz * 0.6, vy: 0.5, vie: 0.9, taille: 0.6 + allure * 0.6, echelle: poussiere,
      });
    }
    nuage.animer(dt, (q, d) => {
      q.x += q.vx * d;
      q.y += q.vy * d;
      q.z += q.vz * d;
      q.vx *= 1 - d * 2;
      q.vz *= 1 - d * 2;
    });

    lanterne.intensity = nuit * 6;
    cadrer(dt, obstacles);
    return r.evenements;
  }

  function redimensionner(l, h) {
    camera.aspect = l / h;
    camera.fov = camera.aspect < 0.8 ? 72 : 58;
    camera.updateProjectionMatrix();
  }

  return { camera, demarrer, arreter, animer, redimensionner, etat: () => s };
}
