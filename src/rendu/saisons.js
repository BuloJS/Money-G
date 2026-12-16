// Les saisons sur l'île : le feuillage et l'herbe changent de teinte, des
// fleurs au printemps, des feuilles mortes en automne, la neige qui tombe en
// hiver, et le sapin de Noël sur la place en décembre. Tout est créé une fois ;
// changer de saison ne fait que repeindre et montrer / cacher.

import * as THREE from "three";
import { bloc, cylindre } from "./blocs.js";

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra });

// Teintes par saison. Chaque arbre pioche dans la liste selon un hasard fixe.
const PALETTES = {
  ete: { herbe: 0x86c35e, feuillus: [0x4f9a3d, 0x5aa845, 0x468c37], sapins: [0x3c7f44], sol: [] },
  printemps: {
    herbe: 0x8fd062,
    feuillus: [0x6cc04a, 0x7bcf55, 0xf4a7c0, 0xfbe0ea, 0x6cc04a],
    sapins: [0x46904d],
    sol: [0xe8457a, 0xf2c94c, 0xffffff, 0xb57edc],
  },
  automne: {
    herbe: 0x9fb556,
    feuillus: [0xd9822b, 0xc0392b, 0xe5b43a, 0xa0522d, 0x8a9a3a, 0xe07b39],
    sapins: [0x3a7442],
    sol: [0xd9822b, 0xc0392b, 0xe5b43a, 0xa0522d],
  },
  hiver: { herbe: 0xe2ebee, feuillus: [0xe8f0f3, 0xd5e2e6, 0xc9d6d0], sapins: [0x3f6e52], sol: [] },
};

function hasard(i) {
  const x = Math.sin(i * 78.233 + 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

// Petits objets au sol autour des arbres : fleurs ou feuilles mortes.
function construireSol(arbres) {
  const parArbre = 4;
  const geo = new THREE.IcosahedronGeometry(0.09, 0);
  const im = new THREE.InstancedMesh(geo, mat(0xffffff), arbres.length * parArbre);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 0.55, 1);
  const p = new THREE.Vector3();
  let k = 0;
  arbres.forEach((a, i) => {
    for (let j = 0; j < parArbre; j++) {
      const angle = hasard(i * 7 + j) * Math.PI * 2;
      const r = 0.6 + hasard(i * 13 + j * 3) * 1.1;
      m.compose(p.set(a.x + Math.cos(angle) * r, 0.04, a.z + Math.sin(angle) * r), q, s);
      im.setMatrixAt(k, m);
      im.setColorAt(k, new THREE.Color(0xffffff));
      k++;
    }
  });
  im.visible = false;
  return im;
}

// Calottes de neige au sommet des sapins.
function construireCalottes(sapins) {
  const im = new THREE.InstancedMesh(new THREE.ConeGeometry(0.42, 0.75, 7), mat(0xf4f8fa), sapins.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  sapins.forEach((a, i) => {
    m.compose(p.set(a.x, (1.75 + 0.62) * a.taille, a.z), q, s.set(a.taille, a.taille, a.taille));
    im.setMatrixAt(i, m);
  });
  im.castShadow = true;
  im.visible = false;
  return im;
}

// Flocons : des points qui tombent en boucle au-dessus de l'île.
function construireNeige(n) {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (hasard(i) - 0.5) * 44;
    pos[i * 3 + 1] = hasard(i + 999) * 16;
    pos[i * 3 + 2] = (hasard(i + 555) - 0.5) * 44;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const points = new THREE.Points(
    geo,
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.26, transparent: true, opacity: 0.9, depthWrite: false }),
  );
  points.visible = false;
  points.userData.tomber = (dt, t) => {
    const a = geo.attributes.position;
    for (let i = 0; i < n; i++) {
      let y = a.getY(i) - dt * (0.9 + hasard(i) * 0.6);
      if (y < 0) y += 16;
      a.setY(i, y);
      a.setX(i, a.getX(i) + Math.sin(t * 0.8 + i) * dt * 0.25);
    }
    a.needsUpdate = true;
  };
  return points;
}

// Le sapin de Noël, entre la place et la mairie, avec ses boules et ses cadeaux.
export const SAPIN_NOEL = { x: -3.6, z: -4.3 };

export function construireSapinNoel() {
  const g = new THREE.Group();
  const vert = mat(0x2f6b3a);
  g.add(cylindre(0.16, 0.5, mat(0x6b4426), 0, 0, 0, 8));
  [[1.25, 1.5, 0.45], [1, 1.3, 1.15], [0.72, 1.1, 1.8]].forEach(([r, h, y]) => {
    const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), vert);
    c.position.y = y + h / 2;
    c.castShadow = true;
    g.add(c);
  });
  const etoile = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mat(0xffd34d, { emissive: 0xffc21a, emissiveIntensity: 0.6 }));
  etoile.position.y = 3.05;
  g.add(etoile);

  // Boules réparties en spirale sur les cônes.
  const couleurs = [0xe8452c, 0xffd34d, 0x4c9be8, 0xf4f1e8];
  const boules = couleurs.map((c) => mat(c, { emissive: c, emissiveIntensity: 0.1, roughness: 0.3 }));
  for (let i = 0; i < 22; i++) {
    const h = 0.6 + (i / 22) * 2.2;
    const r = 1.18 * (1 - (h - 0.45) / 2.75) + 0.08;
    const a = i * 2.4;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), boules[i % boules.length]);
    b.position.set(Math.cos(a) * r, h, Math.sin(a) * r);
    g.add(b);
  }
  // Cadeaux au pied.
  [[0.9, 0.5, 0x8e44ad, 0xffd34d], [-0.8, 0.7, 0xe8452c, 0xffffff], [0.2, 1.05, 0x2f9a57, 0xe8452c]].forEach(([x, z, c, ruban]) => {
    g.add(bloc(0.42, 0.34, 0.42, mat(c), x, 0, z));
    g.add(bloc(0.44, 0.35, 0.08, mat(ruban), x, 0, z));
    g.add(bloc(0.08, 0.35, 0.44, mat(ruban), x, 0, z));
  });
  g.position.set(SAPIN_NOEL.x, 0, SAPIN_NOEL.z);
  g.visible = false;
  g.userData = { etoile, boules };
  return g;
}

export function creerSaisons(ile, { petitEcran = false } = {}) {
  const { herbe, boules, cones, feuillus, sapins } = ile.userData.saison;
  const groupe = new THREE.Group();
  const sol = construireSol(feuillus);
  const calottes = construireCalottes(sapins);
  const neige = construireNeige(petitEcran ? 260 : 450);
  const noel = construireSapinNoel();
  groupe.add(sol, calottes, neige, noel);

  const couleur = new THREE.Color();
  let actuelle = null;

  function regler({ saison, noel: estNoel }) {
    const cle = `${saison}:${estNoel}`;
    if (cle === actuelle) return;
    actuelle = cle;
    const p = PALETTES[saison] ?? PALETTES.ete;
    herbe.color.setHex(p.herbe);
    feuillus.forEach((_, i) => boules.setColorAt(i, couleur.setHex(p.feuillus[Math.floor(hasard(i + 3) * p.feuillus.length)])));
    sapins.forEach((_, i) => cones.setColorAt(i, couleur.setHex(p.sapins[i % p.sapins.length])));
    boules.instanceColor.needsUpdate = true;
    cones.instanceColor.needsUpdate = true;
    sol.visible = p.sol.length > 0;
    if (sol.visible) {
      for (let i = 0; i < sol.count; i++) sol.setColorAt(i, couleur.setHex(p.sol[Math.floor(hasard(i + 71) * p.sol.length)]));
      sol.instanceColor.needsUpdate = true;
    }
    calottes.visible = saison === "hiver";
    neige.visible = saison === "hiver";
    noel.visible = !!estNoel;
  }

  function animer(dt, t, nuit) {
    if (neige.visible) neige.userData.tomber(dt, t);
    if (noel.visible) {
      // Les boules scintillent le soir, l'étoile tourne doucement.
      noel.userData.etoile.rotation.y = t * 0.8;
      noel.userData.boules.forEach((m, i) => {
        m.emissiveIntensity = 0.1 + nuit * (0.6 + 0.4 * Math.sin(t * 2.2 + i * 1.7));
      });
      noel.userData.etoile.material.emissiveIntensity = 0.6 + nuit * 0.8;
    }
  }

  return { groupe, regler, animer };
}
