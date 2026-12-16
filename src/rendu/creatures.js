// L'espace cartes : un enclos près de la Maison, et une petite créature
// originale par carte (les plus précieuses), colorée selon le type de la carte.
// Les créatures sont inventées pour le village : rondes, deux yeux, et une
// petite variation (oreilles, crête ou queue) tirée de l'identifiant de la carte.

import * as THREE from "three";
import { bloc, cylindre, couleurs, panneau } from "./blocs.js";
import { TYPES_CARTE } from "../core/cartes.js";
import { EMPLACEMENTS } from "./ile.js";

export const CREATURES_MAX = 12;
const RAYON_ENCLOS = 2.7;

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, flatShading: true, ...extra });
const noir = mat(0x1d1d22, { roughness: 0.3 });
const blanc = mat(0xffffff, { roughness: 0.3 });
const COULEURS = Object.fromEntries(TYPES_CARTE.map((t) => [t.id, t.couleur]));

function hash(texte) {
  let h = 2166136261;
  for (const c of String(texte)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

// L'enclos : un pré clôturé, ouvert vers la place (+z), et sa pancarte.
export function construireEnclos({ nombre = 0, valeur = "" } = {}) {
  const g = new THREE.Group();
  const pre = new THREE.Mesh(new THREE.CylinderGeometry(RAYON_ENCLOS + 0.2, RAYON_ENCLOS + 0.3, 0.05, 28), mat(0x9fd47a, { roughness: 1 }));
  pre.position.y = 0.025;
  pre.receiveShadow = true;
  g.add(pre);
  const n = 18;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - Math.PI / 2) < 0.4) continue; // l'entrée, côté place
    const x = Math.cos(a) * RAYON_ENCLOS;
    const z = Math.sin(a) * RAYON_ENCLOS;
    g.add(cylindre(0.06, 0.6, couleurs.piquet, x, 0, z, 6));
    const b = (i + 1) / n * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(b), Math.cos(b)) - Math.PI / 2) < 0.4) continue;
    const x2 = Math.cos(b) * RAYON_ENCLOS;
    const z2 = Math.sin(b) * RAYON_ENCLOS;
    const l = Math.hypot(x2 - x, z2 - z);
    const barre = bloc(l, 0.06, 0.05, couleurs.piquet, (x + x2) / 2, 0.42, (z + z2) / 2);
    barre.rotation.y = -Math.atan2(z2 - z, x2 - x);
    g.add(barre);
  }
  // Pancarte à côté de l'entrée, tournée vers le sud (face à la caméra de départ).
  const p = panneau("Cartes", nombre ? `${nombre} carte${nombre > 1 ? "s" : ""} · ${valeur}` : "Ajoute ta 1re carte");
  p.position.set(1.9, 0, RAYON_ENCLOS + 0.3);
  p.rotation.y = -EMPLACEMENTS.cartes.rot;
  g.add(p);
  return g;
}

export function creature(carte) {
  const g = new THREE.Group();
  const h = hash(carte.id);
  const corpsCouleur = new THREE.Color(COULEURS[carte.type] ?? COULEURS.incolore);
  const corps = mat(corpsCouleur);
  const ventre = mat(corpsCouleur.clone().lerp(new THREE.Color(0xffffff), 0.55));
  const fonce = mat(corpsCouleur.clone().multiplyScalar(0.7));

  const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), corps);
  c.scale.set(1, 0.88, 1.05);
  c.position.y = 0.34;
  c.castShadow = true;
  g.add(c);
  const v = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), ventre);
  v.scale.set(1, 1, 0.5);
  v.position.set(0, 0.3, 0.2);
  g.add(v);
  for (const sx of [-1, 1]) {
    const oeil = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), noir);
    oeil.position.set(sx * 0.11, 0.44, 0.27);
    g.add(oeil);
    const reflet = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), blanc);
    reflet.position.set(sx * 0.11 + 0.015, 0.46, 0.32);
    g.add(reflet);
    const pied = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), fonce);
    pied.scale.set(1, 0.5, 1.3);
    pied.position.set(sx * 0.14, 0.04, 0.06);
    g.add(pied);
  }

  // Une variation par créature (l'électrique n'a jamais d'oreilles).
  const variante = carte.type === "electrique" ? 1 + (h % 2) : h % 3;
  if (variante === 0) {
    for (const sx of [-1, 1]) {
      const oreille = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), corps);
      oreille.position.set(sx * 0.18, 0.62, -0.02);
      g.add(oreille);
    }
  } else if (variante === 1) {
    for (let i = 0; i < 3; i++) {
      const pic = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 5), fonce);
      pic.position.set(0, 0.62 - i * 0.05, -0.05 - i * 0.12);
      pic.rotation.x = -0.4 - i * 0.3;
      g.add(pic);
    }
  } else {
    const queue = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.04, 6, 10, Math.PI * 1.4), fonce);
    queue.position.set(0, 0.3, -0.34);
    queue.rotation.y = Math.PI / 2;
    g.add(queue);
    const corne = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 5), ventre);
    corne.position.set(0, 0.67, 0.05);
    g.add(corne);
  }

  // Plus la carte vaut cher, plus la créature est grande (un peu).
  const taille = 0.85 + Math.min(0.55, Math.log10(1 + carte.valeur * carte.quantite) / 6);
  g.scale.setScalar(taille);
  g.userData.id = `carte:${carte.id}`;
  g.userData.hauteurBulle = 0.9 * taille;
  return g;
}

export function creerCreatures(centre) {
  const groupe = new THREE.Group();
  let cle = null;
  const etats = [];
  const point = (alea) => {
    const a = alea * Math.PI * 2;
    const r = Math.sqrt((alea * 7.31) % 1) * (RAYON_ENCLOS - 0.6);
    return new THREE.Vector3(centre.x + Math.cos(a) * r, 0, centre.z + Math.sin(a) * r);
  };

  // `cartes` : les plus précieuses d'abord ; seules les CREATURES_MAX premières viennent.
  function afficher(cartes) {
    const visibles = cartes.slice(0, CREATURES_MAX);
    const nouvelle = JSON.stringify(visibles.map((c) => [c.id, c.type, c.valeur, c.quantite]));
    if (nouvelle === cle) return [];
    cle = nouvelle;
    const anciennes = new Map(etats.map((e) => [e.id, e]));
    for (const o of [...groupe.children]) {
      groupe.remove(o);
      o.traverse((m) => m.geometry?.dispose());
    }
    etats.length = 0;
    const arrivees = [];
    visibles.forEach((carte, i) => {
      const o = creature(carte);
      const avant = anciennes.get(carte.id);
      const depart = avant ? avant.objet.position.clone() : point(((hash(carte.id) % 1000) / 1000 + i * 0.37) % 1);
      o.position.copy(depart);
      o.rotation.y = avant ? avant.objet.rotation.y : (hash(carte.id) % 628) / 100;
      groupe.add(o);
      const graine = (hash(carte.id) % 997) / 997;
      o.visible = carte.id !== montee;
      etats.push({ id: carte.id, objet: o, cible: null, pause: 1 + graine * 3, graine, saut: 0, parle: 0 });
      if (!avant) arrivees.push(o);
    });
    return arrivees;
  }

  // Celle qu'on monte quitte l'enclos le temps de la balade.
  let montee = null;
  function cacher(id) {
    montee = id;
    for (const e of etats) e.objet.visible = e.id !== id;
  }

  function animer(dt, t) {
    for (const e of etats) {
      const o = e.objet;
      if (e.parle > 0) {
        e.parle -= dt;
        o.position.y = Math.abs(Math.sin(t * 6)) * 0.06;
        continue;
      }
      if (e.pause > 0) {
        e.pause -= dt;
        o.position.y = 0;
        continue;
      }
      if (!e.cible) e.cible = point((e.graine + t * 0.137) % 1);
      const dx = e.cible.x - o.position.x;
      const dz = e.cible.z - o.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.05) {
        e.cible = null;
        e.pause = 1.5 + ((e.graine * 13 + t) % 3);
        o.position.y = 0;
        continue;
      }
      const pas = Math.min(d, dt * 0.7);
      o.position.x += (dx / d) * pas;
      o.position.z += (dz / d) * pas;
      o.position.y = Math.abs(Math.sin(t * 9 + e.graine * 6)) * 0.1; // petits sauts
      const voulu = Math.atan2(dx, dz);
      let delta = voulu - o.rotation.y;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      o.rotation.y += delta * Math.min(1, dt * 6);
    }
  }

  // La créature touchée s'arrête et regarde la caméra le temps de sa bulle.
  function objet(id, duree = 4) {
    const e = etats.find((x) => `carte:${x.id}` === id);
    if (!e) return null;
    e.parle = duree;
    return e.objet;
  }

  return { groupe, afficher, animer, objet, cacher };
}
