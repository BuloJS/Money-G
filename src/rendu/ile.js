// L'île : terre, plage, mer, place, chemins et décor low-poly.

import * as THREE from "three";
import { nuancer } from "./nuances.js";
import { ZONES_DECO } from "./deco.js";
import { vague } from "../core/jetski.js";
import { construireTouffes } from "./touffes.js";
import { refleter } from "./reflets.js";
import { construirePlage } from "./plage.js";
import {
  EMPLACEMENTS, ILE_CIRCUIT, NIVEAU_MER, RAYON_ILE as RAYON, ROUTE_PONT, chemins, contourIle as contour, distanceSegment, routes,
  TROU,
} from "../core/geographie.js";

// Emplacements fixes (x, z) et orientation de la façade : voir core/geographie.js.
export { EMPLACEMENTS };

// Cylindre déformé selon le contour de l'île.
function galette(rayonHaut, rayonBas, hauteur, materiau) {
  const geo = new THREE.CylinderGeometry(rayonHaut, rayonBas, hauteur, 48, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const f = contour(Math.atan2(z, x));
    pos.setX(i, x * f);
    pos.setZ(i, z * f);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, materiau);
  m.receiveShadow = true;
  return m;
}

export function construireIle() {
  const ile = new THREE.Group();
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true, ...extra });

  const matHerbe = nuancer(mat(0x86c35e));
  const herbe = galette(RAYON, RAYON + 0.6, 2, matHerbe);
  herbe.position.y = -1;
  const sable = galette(RAYON + 2, RAYON + 3.5, 3, mat(0xe8d39c));
  sable.position.y = -1.65;
  const fond = galette(RAYON + 3.5, RAYON + 7, 4, mat(0xc9b27a));
  fond.position.y = -4.6;
  ile.add(herbe, sable, fond);

  // Place centrale et chemins vers chaque emplacement.
  const pave = new THREE.MeshStandardMaterial({ color: 0xd8c7a1, roughness: 1 });
  const place = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.06, 32), pave);
  place.position.y = 0.03;
  place.receiveShadow = true;
  ile.add(place);
  // Chemins pavés vers chaque emplacement et vers le ponton, assez larges
  // pour la voiture ; la route goudronnée du garage au pont.
  for (const c of chemins()) ile.add(segmentRoute(c, pave, 0.025));
  const goudron = new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.95 });
  const ligne = new THREE.MeshStandardMaterial({ color: 0xf2efe4, roughness: 0.8 });
  for (const r of ROUTE_PONT) {
    ile.add(segmentRoute(r, goudron, 0.035));
    ile.add(pointilles(r, ligne, 0.045));
  }

  const arbres = construireArbres();
  ile.add(construirePonton(), arbres, construireRochers(), construirePlage());
  ile.add(construireTouffes({ zone: { x: 0, z: 0, rayon: RAYON }, libre: (x, z) => !occupe(x, z), materiau: matHerbe, touffes: 320, plaques: 45 }));
  // Ce que les saisons repeignent (voir saisons.js).
  ile.userData.saison = { herbe: matHerbe, ...arbres.userData };
  return ile;
}

// Un segment de route { x0, z0, x1, z1, largeur } posé à plat, à la hauteur y.
export function segmentRoute(r, materiau, y) {
  const longueur = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
  // Un peu plus long pour bien raccorder les segments entre eux.
  const m = new THREE.Mesh(new THREE.BoxGeometry(r.largeur, 0.05, longueur + r.largeur * 0.5), materiau);
  m.position.set((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2);
  m.rotation.y = Math.atan2(r.x1 - r.x0, r.z1 - r.z0);
  m.receiveShadow = true;
  return m;
}

// La ligne blanche discontinue au milieu d'une route.
export function pointilles(r, materiau, y) {
  const g = new THREE.Group();
  const longueur = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
  const n = Math.floor(longueur / 1.6);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.7), materiau);
    m.position.set(r.x0 + (r.x1 - r.x0) * t, y, r.z0 + (r.z1 - r.z0) * t);
    m.rotation.y = Math.atan2(r.x1 - r.x0, r.z1 - r.z0);
    g.add(m);
  }
  return g;
}

function construirePonton() {
  const g = new THREE.Group();
  const bois = new THREE.MeshStandardMaterial({ color: 0x9a6a3c, roughness: 1 });
  for (let i = 0; i < 14; i++) {
    const planche = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.42), bois);
    planche.position.set(0, -0.05, 17.6 + i * 0.5);
    planche.castShadow = planche.receiveShadow = true;
    g.add(planche);
  }
  for (const z of [18, 21, 24]) {
    for (const x of [-1, 1]) {
      const pieu = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2, 6), bois);
      pieu.position.set(x, -0.9, z);
      g.add(pieu);
    }
  }
  // Une barque amarrée.
  const coque = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 0.45, 2.8, 8, 1, false, 0, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xc8553d, roughness: 0.8, side: THREE.DoubleSide, flatShading: true }),
  );
  coque.rotation.set(Math.PI / 2, 0, Math.PI);
  coque.position.set(2.3, NIVEAU_MER + 0.35, 22);
  coque.castShadow = true;
  g.add(coque);
  return g;
}

// Les bâtiments, la place, le garage, les décos et les chemins.
const occupe = (x, z) =>
  Object.values(EMPLACEMENTS).some((e) => Math.hypot(x - e.x, z - e.z) < 4.2) ||
  Math.hypot(x, z) < 4.5 ||
  Math.hypot(x + 7.6, z + 5.1) < 2.8 || // garage et allée de la Maison
  ZONES_DECO.some((d) => Math.hypot(x - d.x, z - d.z) < d.r) ||
  routes().some((r) => distanceSegment(x, z, r) < r.largeur / 2 + 0.9);

// Positions des arbres : en couronne, en évitant les emplacements et les chemins.
function positionsArbres() {
  const libres = [];
  let k = 0;
  for (let anneau = 0; anneau < 3; anneau++) {
    const r = 10.5 + anneau * 2.3;
    const n = 18 + anneau * 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + anneau * 0.37;
      const h = Math.sin(k++ * 12.9898) * 43758.5453;
      const jitter = h - Math.floor(h);
      const rr = (r + (jitter - 0.5) * 1.4) * contour(a);
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      if (rr > RAYON * contour(a) - 1.2 || occupe(x, z) || jitter < 0.3) continue;
      libres.push({ x, z, taille: 0.75 + jitter * 0.6, sorte: k % 3 });
    }
  }
  return libres;
}

function construireArbres() {
  const g = new THREE.Group();
  const arbres = positionsArbres();
  const tronc = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.12, 0.18, 1, 6),
    new THREE.MeshStandardMaterial({ color: 0x7a5533, roughness: 1 }),
    arbres.length,
  );
  const feuillus = arbres.filter((a) => a.sorte !== 0);
  const sapins = arbres.filter((a) => a.sorte === 0);
  // Feuillage blanc teinté arbre par arbre (couleur d'instance) : les saisons
  // n'ont qu'à changer ces couleurs.
  const boules = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.85, 0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }),
    feuillus.length,
  );
  const cones = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.75, 1.9, 7),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }),
    sapins.length,
  );
  const vert = new THREE.Color(0x4f9a3d);
  feuillus.forEach((_, i) => boules.setColorAt(i, vert));
  const sapin = new THREE.Color(0x3c7f44);
  sapins.forEach((_, i) => cones.setColorAt(i, sapin));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  arbres.forEach((a, i) => {
    m.compose(p.set(a.x, 0.5 * a.taille, a.z), q, s.set(a.taille, a.taille, a.taille));
    tronc.setMatrixAt(i, m);
  });
  feuillus.forEach((a, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a.x);
    m.compose(p.set(a.x, 1.5 * a.taille, a.z), q, s.set(a.taille, a.taille * 0.95, a.taille));
    boules.setMatrixAt(i, m);
  });
  q.identity();
  sapins.forEach((a, i) => {
    m.compose(p.set(a.x, 1.75 * a.taille, a.z), q, s.set(a.taille, a.taille, a.taille));
    cones.setMatrixAt(i, m);
  });
  for (const im of [tronc, boules, cones]) {
    im.castShadow = true;
    im.receiveShadow = true;
    g.add(im);
  }
  g.userData = { boules, cones, feuillus, sapins };
  return g;
}

function construireRochers() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x9a968c, roughness: 1, flatShading: true });
  const geo = new THREE.DodecahedronGeometry(0.8, 0);
  const places = [
    [17.5, 4, 1.3], [16.8, 6.2, 0.8], [-18, 3, 1.1], [-12, 13.5, 0.9],
    [12.5, -13, 1.2], [-16, -8.5, 0.9], [5, 17.4, 0.7], [-4.5, 17.8, 1],
  ];
  for (const [x, z, t] of places) {
    const r = new THREE.Mesh(geo, mat);
    r.position.set(x, -0.2, z);
    r.scale.set(t * 1.2, t * 0.7, t);
    r.rotation.y = x;
    r.castShadow = r.receiveShadow = true;
    g.add(r);
  }
  return g;
}

// L'eau vivante (dans le shader, rien à recalculer) : plus claire et turquoise
// près des plages (les deux îles), plus profonde au large, et des paillettes de
// soleil qui scintillent et dérivent. Relatif à la couleur du moment : la nuit
// l'assombrit toujours ; les paillettes s'éteignent avec le soleil.
// Partagé par toutes les eaux : la couleur de l'horizon (reflet du ciel au
// loin) et le soleil (son chemin de lumière sur l'eau). Réglés par le monde.
export const EAU = {
  horizon: { value: new THREE.Color(0xbfe6f5) },
  soleil: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
  teinte: { value: new THREE.Color(0xfff1d6) },
};

export function eauVivante(materiau) {
  const temps = { value: 0 };
  const jour = { value: 1 };
  materiau.userData.temps = temps;
  materiau.userData.jour = jour;
  materiau.onBeforeCompile = (shader) => {
    shader.uniforms.uTemps = temps;
    shader.uniforms.uJour = jour;
    shader.uniforms.uHorizon = EAU.horizon;
    shader.uniforms.uSoleilDir = EAU.soleil;
    shader.uniforms.uTeinteSoleil = EAU.teinte;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMonde;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvMonde = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vMonde;
uniform float uTemps;
uniform float uJour;
uniform vec3 uHorizon;
uniform vec3 uSoleilDir;
uniform vec3 uTeinteSoleil;
float rivageVillage(vec2 p) {
  float a = atan(p.y, p.x);
  float c = 1.0 + 0.06 * sin(3.0 * a) + 0.04 * sin(5.0 * a + 1.0) + 0.03 * cos(7.0 * a);
  return length(p) / (${(RAYON + 3.5).toFixed(2)} * c);
}
float rivageCircuit(vec2 p) {
  vec2 d = p - vec2(${ILE_CIRCUIT.x.toFixed(3)}, ${ILE_CIRCUIT.z.toFixed(3)});
  float a = atan(d.y, d.x);
  float psi = a + 0.7853982;
  float ovale = 1.0 / sqrt(pow(cos(psi) / ${ILE_CIRCUIT.allonge.toFixed(2)}, 2.0) + pow(sin(psi), 2.0));
  float c = ovale * (1.0 + 0.03 * sin(2.0 * a + 0.7) + 0.02 * cos(5.0 * a));
  return length(d) / (${ILE_CIRCUIT.plage.toFixed(1)} * c);
}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
if (length(vMonde.xz - vec2(${TROU.x.toFixed(3)}, ${TROU.z.toFixed(3)})) < ${TROU.r.toFixed(2)}) discard; // le puits du circuit
{
  float peu = max(1.0 - smoothstep(1.0, 1.55, rivageVillage(vMonde.xz)), 1.0 - smoothstep(1.0, 1.14, rivageCircuit(vMonde.xz)));
  diffuseColor.rgb = mix(diffuseColor.rgb * 0.86, diffuseColor.rgb * vec3(1.18, 1.42, 1.12) + vec3(0.04, 0.07, 0.03), peu);
}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
{
  vec2 q = vMonde.xz;
  float s1 = sin(q.x * 2.3 + uTemps * 1.7) * sin(q.y * 1.9 - uTemps * 1.3);
  float s2 = sin((q.x + q.y) * 3.1 - uTemps * 2.1) * sin((q.x - q.y) * 2.6 + uTemps * 0.9);
  float paillette = pow(max(0.0, s1 * s2), 10.0);
  // Vue de loin (rasante), l'eau reflète le ciel : elle se fond dans l'horizon.
  vec3 V = normalize(cameraPosition - vMonde);
  float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0);
  diffuseColor.rgb *= 1.0 - fres * 0.75;
  totalEmissiveRadiance += uHorizon * fres * 0.8;
  // Le chemin du soleil : les paillettes se rassemblent vers lui.
  vec3 R = reflect(-V, vec3(0.0, 1.0, 0.0));
  float vers = pow(max(dot(R, uSoleilDir), 0.0), 18.0);
  totalEmissiveRadiance += vec3(1.0, 0.98, 0.9) * paillette * 0.6 * uJour;
  totalEmissiveRadiance += uTeinteSoleil * vers * (0.12 + paillette * 2.6) * uJour;
}`);
  };
  materiau.customProgramCacheKey = () => "eau-vivante";
  return materiau;
}

// La mer : un plan dont les sommets ondulent. L'ombrage plat (flatShading)
// calcule les normales dans le shader : pas besoin de les recalculer.
export function construireMer() {
  const geo = new THREE.PlaneGeometry(140, 140, 56, 56);
  geo.rotateX(-Math.PI / 2);
  const materiau = refleter(new THREE.MeshStandardMaterial({
    color: 0x3aa6c8, roughness: 0.22, metalness: 0.05, flatShading: true, transparent: true, opacity: 0.9,
  }), 0.55);
  eauVivante(materiau);
  const mer = new THREE.Mesh(geo, materiau);
  mer.position.y = NIVEAU_MER;
  mer.receiveShadow = true;
  const base = Float32Array.from(geo.attributes.position.array);
  mer.userData.onduler = (t) => {
    materiau.userData.temps.value = t;
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      const z = base[i * 3 + 2];
      pos.setY(i, vague(x, z, t));
    }
    pos.needsUpdate = true;
  };
  return mer;
}
