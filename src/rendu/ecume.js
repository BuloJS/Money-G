// L'écume au bord des îles : un ruban blanc posé sur la ligne d'eau, opaque
// contre la plage et qui s'efface vers le large. Il suit la houle (la même
// formule que la mer) et respire doucement. Un seul matériau pour toutes les
// îles ; la nuit, il se teinte de bleu.

import * as THREE from "three";
import { ILOTS, vague } from "../core/jetski.js";
import {
  ILE_CIRCUIT, NIVEAU_MER, RAYON_ILE, SECRET, contourCircuit, contourIle, ileSecrete,
} from "../core/geographie.js";

const DEDANS = 0.6; // sous la plage (caché par le sable qui dépasse)
const DEHORS = 1.5; // vers le large
const JOUR = new THREE.Color(0xffffff);
const NUIT = new THREE.Color(0x6f86a0);

// `bord` : les points (x, z) de la ligne d'eau, dans l'ordre, en boucle.
function ruban(bord, materiau) {
  const n = bord.length;
  const cx = bord.reduce((s, p) => s + p.x, 0) / n;
  const cz = bord.reduce((s, p) => s + p.z, 0) / n;
  const pos = new Float32Array(n * 2 * 3);
  const col = new Float32Array(n * 2 * 4);
  const index = [];
  for (let i = 0; i < n; i++) {
    const a = bord[(i + n - 1) % n];
    const b = bord[(i + 1) % n];
    // Normale vers l'extérieur : perpendiculaire à la tangente, loin du centre.
    let nx = b.z - a.z;
    let nz = -(b.x - a.x);
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    if (nx * (bord[i].x - cx) + nz * (bord[i].z - cz) < 0) {
      nx = -nx;
      nz = -nz;
    }
    const p = bord[i];
    pos.set([p.x - nx * DEDANS, 0, p.z - nz * DEDANS, p.x + nx * DEHORS, 0, p.z + nz * DEHORS], i * 6);
    col.set([1, 1, 1, 0.9, 1, 1, 1, 0], i * 8);
    const j = (i + 1) % n;
    index.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 4));
  geo.setIndex(index);
  const m = new THREE.Mesh(geo, materiau);
  m.renderOrder = 1;
  m.frustumCulled = false;
  return m;
}

export function creerEcume() {
  const groupe = new THREE.Group();
  const materiau = new THREE.MeshBasicMaterial({
    color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide,
  });
  const bords = [];
  const tour = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2));
  // Le village : le sable descend de RAYON+2 (en haut) à RAYON+3,5 sur 3 m.
  const kVillage = RAYON_ILE + 2 + 1.5 * ((-0.15 - NIVEAU_MER) / 3);
  bords.push(tour(120, (a) => ({ x: Math.cos(a) * kVillage * contourIle(a), z: Math.sin(a) * kVillage * contourIle(a) })));
  // Le circuit : même pente, de la plage à plage + 1,5.
  const kCircuit = ILE_CIRCUIT.plage + 1.5 * ((-0.15 - NIVEAU_MER) / 3);
  bords.push(tour(220, (a) => {
    const r = kCircuit * contourCircuit(a);
    return { x: ILE_CIRCUIT.x + Math.cos(a) * r, z: ILE_CIRCUIT.z + Math.sin(a) * r };
  }));
  // L'île secrète : dans son repère (w en travers, u dans l'axe), tournée de son cap.
  const S = ileSecrete();
  const k = 1 + SECRET.plage / SECRET.demiLarge + 0.05 * ((-0.15 - NIVEAU_MER) / 3);
  const bosse = (a) => 1 + 0.04 * Math.sin(3 * a + 0.5) + 0.03 * Math.cos(5 * a);
  const c = Math.cos(S.cap);
  const s = Math.sin(S.cap);
  bords.push(tour(160, (a) => {
    const lx = SECRET.demiLarge * k * bosse(a) * Math.sin(a);
    const lz = SECRET.demiLong * k * bosse(a) * Math.cos(a);
    return { x: S.centre.x + lx * c + lz * s, z: S.centre.z - lx * s + lz * c };
  }));
  // Les îlots du jet ski.
  for (const i of ILOTS) bords.push(tour(18, (a) => ({ x: i.x + Math.cos(a) * i.r * 1.03, z: i.z + Math.sin(a) * i.r * 1.03 })));

  const rubans = bords.map((b) => ruban(b, materiau));
  groupe.add(...rubans);

  function animer(t, nuit) {
    materiau.opacity = 0.62 + 0.22 * Math.sin(t * 1.3);
    materiau.color.copy(JOUR).lerp(NUIT, nuit);
    for (const r of rubans) {
      const p = r.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, NIVEAU_MER + vague(p.getX(i), p.getZ(i), t) + 0.03);
      p.needsUpdate = true;
    }
  }
  return { groupe, animer };
}
