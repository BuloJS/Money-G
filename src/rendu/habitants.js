// Les habitants : quelques silhouettes low-poly qui vont et viennent entre la
// place et les bâtiments, par les chemins. Simple balancement, pas de squelette.
// Le maire, lui, attend devant la mairie.

import * as THREE from "three";
import { bloc, cylindre, couleurs } from "./blocs.js";
import { EMPLACEMENTS } from "./ile.js";

const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true });
const PEAUX = [0xf1c7a0, 0xc68c5c, 0x8d5a3b, 0xe8b48a];
const HABITS = [
  { haut: 0xd9534f, bas: 0x34495e, cheveux: 0x3b2414 },
  { haut: 0x2f9a57, bas: 0x6b4f2f, cheveux: 0xe0b050 },
  { haut: 0x3f6fb5, bas: 0x2b2b2b, cheveux: 0x1d1d1d },
  { haut: 0xe0a32f, bas: 0x5a6b7a, cheveux: 0x8a4b2a },
];

export function silhouette(peau, habit, chapeau = null) {
  const g = new THREE.Group();
  const corps = new THREE.Group(); // ce qui se balance
  for (const x of [-0.11, 0.11]) corps.add(bloc(0.14, 0.42, 0.16, mat(habit.bas), x, 0, 0));
  const torse = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.5, 8), mat(habit.haut));
  torse.position.y = 0.67;
  torse.castShadow = true;
  corps.add(torse);
  const tete = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), mat(peau));
  tete.position.y = 1.11;
  tete.castShadow = true;
  corps.add(tete);
  if (chapeau) corps.add(chapeau);
  else corps.add(bloc(0.36, 0.1, 0.36, mat(habit.cheveux), 0, 1.2, -0.02));
  g.add(corps);
  g.userData.corps = corps;
  return g;
}

// Le maire : costume, haut-de-forme et écharpe tricolore.
export function silhouetteMaire() {
  const chapeau = new THREE.Group();
  chapeau.add(cylindre(0.24, 0.04, mat(0x1d1d1d), 0, 1.25, 0, 12));
  chapeau.add(cylindre(0.16, 0.3, mat(0x1d1d1d), 0, 1.27, 0, 12));
  const maire = silhouette(0xf1c7a0, { haut: 0x2b2f3a, bas: 0x2b2f3a }, chapeau);
  for (const [k, c] of [[-1, couleurs.bleu], [0, couleurs.blanc], [1, couleurs.rouge]]) {
    const bande = bloc(0.07, 0.62, 0.05, c, k * 0.07, 0.4, 0.22);
    bande.rotation.z = 0.55;
    maire.userData.corps.add(bande);
  }
  return maire;
}

// Points de passage : le centre de la place et le bout de chaque chemin.
function destinations() {
  const points = [];
  for (const [id, e] of Object.entries(EMPLACEMENTS)) {
    const d = Math.hypot(e.x, e.z);
    const k = Math.max(0.3, (d - (id.startsWith("sci") ? 2.4 : 3.4)) / d);
    points.push(new THREE.Vector3(e.x * k, 0, e.z * k));
  }
  points.push(new THREE.Vector3(0, 0, 15.5)); // vers le ponton
  return points;
}

// Petite suite pseudo-aléatoire reproductible.
function hasard(graine) {
  let s = graine * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function creerHabitants() {
  const groupe = new THREE.Group();
  const fins = destinations();
  const gens = HABITS.map((habit, i) => {
    const h = silhouette(PEAUX[i], habit);
    h.userData.id = `habitant:${i}`;
    const alea = hasard(i + 1);
    const p = { objet: h, alea, chemin: [], pause: alea() * 3, parle: 0, vitesse: 1.05 + alea() * 0.35 };
    const depart = placeAuHasard(alea);
    h.position.copy(depart);
    groupe.add(h);
    return p;
  });

  const maire = silhouetteMaire();
  maire.userData.id = "maire";
  maire.position.set(EMPLACEMENTS.mairie.x + 2.3, 0, EMPLACEMENTS.mairie.z + 3.6);
  maire.rotation.y = -0.3;
  groupe.add(maire);
  let maireParle = 0;

  function placeAuHasard(alea) {
    const a = alea() * Math.PI * 2;
    const r = 1.6 + alea() * 1.1; // autour de la fontaine
    return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
  }

  // Aller à un bout de chemin en passant par la place, puis revenir.
  function nouveauTrajet(p) {
    const fin = fins[Math.floor(p.alea() * fins.length)];
    p.chemin = [placeAuHasard(p.alea), fin.clone(), placeAuHasard(p.alea)];
  }

  const vers = new THREE.Vector3();
  function animer(dt, t, nuit) {
    gens.forEach((p, i) => {
      const o = p.objet;
      // La nuit, la moitié des habitants rentre chez soi.
      o.visible = !(nuit > 0.75 && i >= 2);
      const corps = o.userData.corps;
      if (p.parle > 0) {
        p.parle -= dt;
        corps.position.y = 0;
        corps.rotation.z = 0;
        return;
      }
      if (p.pause > 0) {
        p.pause -= dt;
        corps.position.y = 0;
        corps.rotation.z *= 0.9;
        return;
      }
      if (!p.chemin.length) nouveauTrajet(p);
      const cible = p.chemin[0];
      vers.subVectors(cible, o.position);
      const reste = vers.length();
      const pas = p.vitesse * dt;
      if (reste <= pas) {
        o.position.copy(cible);
        p.chemin.shift();
        if (!p.chemin.length) p.pause = 2 + p.alea() * 4;
        else if (p.chemin.length === 1) p.pause = 1.5 + p.alea() * 2.5; // un temps devant le bâtiment
        return;
      }
      vers.multiplyScalar(pas / reste);
      o.position.add(vers);
      const cap = Math.atan2(vers.x, vers.z);
      o.rotation.y += Math.atan2(Math.sin(cap - o.rotation.y), Math.cos(cap - o.rotation.y)) * Math.min(1, dt * 8);
      corps.position.y = Math.abs(Math.sin(t * 9 + i)) * 0.07;
      corps.rotation.z = Math.sin(t * 9 + i) * 0.06;
    });
    // Le maire se dandine, un peu plus quand il parle.
    if (maireParle > 0) maireParle -= dt;
    maire.userData.corps.rotation.z = Math.sin(t * (maireParle > 0 ? 6 : 1.5)) * (maireParle > 0 ? 0.06 : 0.025);
  }

  // Fait taire et arrête l'habitant le temps de sa phrase ; renvoie l'objet à suivre.
  function parler(id, duree) {
    if (id === "maire") {
      maireParle = duree;
      return maire;
    }
    const p = gens[Number(String(id).split(":")[1])];
    if (!p) return null;
    p.parle = duree;
    return p.objet;
  }

  // Un habitant visible, pour les bavardages spontanés.
  function auHasard(graine) {
    const visibles = gens.filter((p) => p.objet.visible);
    return visibles.length ? visibles[Math.floor(graine) % visibles.length].objet.userData.id : null;
  }

  return { groupe, animer, parler, auHasard };
}
