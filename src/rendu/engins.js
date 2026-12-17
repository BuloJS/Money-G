// Les autres engins du garage : la moto, le scooter et le kart, chacun avec
// son pilote. Même interface que la voiture (rendu/bolide.js), pour que la
// conduite les anime pareil : roues qui tournent, pivots qui braquent,
// essieux sur ressorts, phares et feux. En plus :
// - `cabre` : le groupe qui se lève sur la roue arrière (deux-roues) ;
// - `volantKart` : le volant du kart, qui tourne avec les mains ;
// - `centre`, `camera`, `ombre`, `flammes`, `traces`, `braquage` : de quoi
//   régler la caméra, l'ombre, les flammes du boost et les traces de pneus.
// Des formes simples (profils extrudés, capsules), peu de matériaux.

import * as THREE from "three";
import { peintureVernie, refleter } from "./reflets.js";

export const COULEURS_ENGINS = { moto: 0xf06a1d, scooter: 0x6fcbb8, kart: 0xf2c230 };

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });

// Un contour lisse (vu de côté : [z, y]) qui passe par les points donnés.
function contourLisse(points, n = 60) {
  const courbe = new THREE.CatmullRomCurve3(points.map(([z, y]) => new THREE.Vector3(z, y, 0)), true, "centripetal");
  return courbe.getPoints(n).map((p) => [p.x, p.y]);
}

// Extrudé sur la largeur (centré en x), bords arrondis.
function extruder(points, largeur, biseau, lisse = true) {
  const contour = lisse ? contourLisse(points) : points;
  const forme = new THREE.Shape(contour.map(([z, y]) => new THREE.Vector2(z, y)));
  const profondeur = Math.max(0.005, largeur - biseau * 2);
  const geo = new THREE.ExtrudeGeometry(forme, {
    depth: profondeur, bevelEnabled: biseau > 0, bevelSize: biseau, bevelThickness: biseau, bevelSegments: 3, curveSegments: 4,
  });
  geo.translate(0, 0, -profondeur / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// Effile une pièce vue de dessus : sa largeur passe de 1 (en z0) à k (en z1).
function effiler(geo, z0, z1, k) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = Math.max(0, Math.min(1, (p.getZ(i) - z0) / (z1 - z0)));
    p.setX(i, p.getX(i) * (1 + (k - 1) * u * u));
  }
  geo.computeVertexNormals();
  return geo;
}

// Une capsule d'un point à l'autre : bras, jambes, tubes.
const HAUT = new THREE.Vector3(0, 1, 0);
function membre(a, b, r, materiau, radial = 10) {
  const d = new THREE.Vector3().subVectors(b, a);
  const l = d.length();
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, l), 3, radial), materiau);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(HAUT, d.normalize());
  return m;
}

// Un tube (cylindre) d'un point à l'autre.
function tube(a, b, r, materiau, radial = 8) {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), radial), materiau);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(HAUT, d.normalize());
  return m;
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function toile(l, h, dessiner) {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  dessiner(c.getContext("2d"), l, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const disque = (texte, fond = "#fff", encre = "#1b1d22") => toile(64, 64, (c) => {
  c.fillStyle = fond;
  c.beginPath();
  c.arc(32, 32, 30, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = encre;
  c.font = `bold ${texte.length > 1 ? 28 : 40}px system-ui, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(texte, 32, 35);
});

// Un pneu au flanc arrondi : rayon, demi-largeur, rayon de la jante (axe x).
function pneu(r, l, rJante) {
  const c = Math.min(l, (r - rJante) * 0.6);
  const pts = [new THREE.Vector2(rJante, -l * 0.85)];
  for (let k = 0; k <= 10; k++) {
    const a = -Math.PI / 2 + (k / 10) * Math.PI;
    pts.push(new THREE.Vector2(r - c + Math.cos(a) * c, Math.sin(a) * l));
  }
  pts.push(new THREE.Vector2(rJante, l * 0.85));
  return new THREE.LatheGeometry(pts, 28).rotateZ(Math.PI / 2);
}

// Une roue : pneu, jante à branches (pleines pour le kart), moyeu, et un
// disque de frein. `r` est retenu pour la faire tourner à la bonne vitesse.
function roue({ r, l, jante, branches = 5, couleurJante, disqueFrein = 0, mats }) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(pneu(r, l, jante), mats.pneu));
  const metal = couleurJante ? refleter(mat(couleurJante, { roughness: 0.35, metalness: 0.5 }), 1) : mats.argent;
  const cercle = new THREE.Mesh(new THREE.TorusGeometry(jante, Math.min(0.02, l * 0.35), 6, 28).rotateY(Math.PI / 2), metal);
  g.add(cercle);
  const moyeu = new THREE.Mesh(new THREE.CylinderGeometry(jante * 0.22, jante * 0.22, l * 1.5, 12).rotateZ(Math.PI / 2), mats.chrome);
  g.add(moyeu);
  if (branches) {
    for (let k = 0; k < branches; k++) {
      const a = (k / branches) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.BoxGeometry(l * 0.5, jante * 0.85, Math.max(0.018, jante * 0.12)), metal);
      b.position.set(0, Math.cos(a) * jante * 0.55, Math.sin(a) * jante * 0.55);
      b.rotation.x = -a;
      g.add(b);
    }
  } else {
    // Jante pleine (kart) : un disque, et cinq écrous.
    const plein = new THREE.Mesh(new THREE.CylinderGeometry(jante, jante, l * 1.4, 20).rotateZ(Math.PI / 2), metal);
    g.add(plein);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const e = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, l * 1.6, 6).rotateZ(Math.PI / 2), mats.chrome);
      e.position.set(0, Math.cos(a) * jante * 0.45, Math.sin(a) * jante * 0.45);
      g.add(e);
    }
  }
  if (disqueFrein) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(jante * 0.78, jante * 0.78, 0.012, 28).rotateZ(Math.PI / 2), mats.disque);
    d.position.x = disqueFrein;
    g.add(d);
  }
  g.userData.r = r;
  g.userData.l = l;
  return g;
}

function materiaux() {
  return {
    pneu: mat(0x202226, { roughness: 0.92 }),
    noir: mat(0x1b1e23, { roughness: 0.6 }),
    noirMat: mat(0x111316, { roughness: 0.9 }),
    chrome: refleter(mat(0xe6eaef, { roughness: 0.15, metalness: 0.95 }), 1.3),
    argent: refleter(mat(0xc9ced6, { roughness: 0.3, metalness: 0.75 }), 1),
    disque: refleter(mat(0xa9aeb5, { roughness: 0.35, metalness: 0.85 }), 1),
    verre: refleter(mat(0x2a3c4e, { roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.55, side: THREE.DoubleSide }), 1.4),
    phare: mat(0xfff6d8, { emissive: 0xffe9a8, emissiveIntensity: 0.4 }),
    feu: mat(0x5a0d0d, { emissive: 0xff2a1f, emissiveIntensity: 0.3 }),
  };
}

// ------------------------------------------------------------ pilote --
// Un pilote posé par ses articulations (repère de l'engin) : hanches, épaules,
// tête, mains, coudes, genoux, pieds. Combinaison, gants, bottes, casque et
// visière ; une bande de couleur sur le casque.
export function pilote({ hanche, epaule, tete, main, coude, genou, pied, combi, accent, casque, jambes }) {
  const g = new THREE.Group();
  const tissu = mat(combi, { roughness: 0.7 });
  const pantalon = mat(jambes ?? combi, { roughness: 0.75 });
  const gant = mat(0x1d1f24, { roughness: 0.6 });
  const bande = mat(accent, { roughness: 0.6 });
  const coque = peintureVernie(casque, { rugosite: 0.25 });
  const visiere = refleter(mat(0x16202b, { roughness: 0.05, metalness: 0.7 }), 1.5);
  // Le haut du corps pivote aux hanches (il se penche, se couche, se
  // redresse) ; la tête pivote au cou (elle regarde où l'on va).
  const bassin = V(0, hanche.y, hanche.z);
  const cou = V(0, epaule.y, epaule.z);
  const haut = new THREE.Group();
  haut.position.copy(bassin);
  g.add(haut);
  const H = (v) => v.clone().sub(bassin);
  // Le buste : une capsule épaisse, un peu aplatie, une bande de couleur dans le dos.
  const buste = membre(H(bassin), H(cou), 0.15, tissu, 12);
  buste.scale.set(1.25, 1, 0.9);
  const dos = membre(H(bassin.clone().lerp(cou, 0.15)), H(cou.clone().lerp(bassin, 0.1)), 0.152, bande, 12);
  dos.scale.set(0.5, 1, 0.92);
  haut.add(buste, dos);
  for (const s of [-1, 1]) {
    const e = V(s * epaule.x, epaule.y - 0.03, epaule.z);
    const c = V(s * coude.x, coude.y, coude.z);
    const m = V(s * main.x, main.y, main.z);
    const h = V(s * hanche.x, hanche.y, hanche.z);
    const gn = V(s * genou.x, genou.y, genou.z);
    const p = V(s * pied.x, pied.y, pied.z);
    haut.add(membre(H(e), H(c), 0.062, tissu), membre(H(c), H(m), 0.054, tissu));
    const poing = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), gant);
    poing.position.copy(H(m));
    const manchette = membre(H(c.clone().lerp(m, 0.72)), H(c.clone().lerp(m, 0.86)), 0.058, gant);
    const epaulette = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), bande);
    epaulette.position.copy(H(e));
    haut.add(poing, manchette, epaulette);
    g.add(membre(h, gn, 0.085, pantalon), membre(gn, p, 0.068, pantalon));
    // Genouillère de couleur, et la botte.
    const genouillere = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), bande);
    genouillere.position.copy(gn);
    genouillere.scale.set(0.9, 0.9, 0.7);
    const botte = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.17), gant);
    botte.position.copy(p).add(V(0, -0.01, 0.04));
    g.add(genouillere, botte);
  }
  // Casque : coque vernie, visière sur l'avant, bande de couleur, aileron.
  const t = V(0, tete.y, tete.z);
  const teteG = new THREE.Group();
  teteG.position.copy(H(cou));
  haut.add(teteG);
  const T = (v) => v.clone().sub(cou);
  teteG.add(membre(V(0, 0, 0), T(t), 0.05, tissu));
  const coqueM = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 16), coque);
  coqueM.position.copy(T(t));
  coqueM.scale.set(1, 1, 1.1);
  const vis = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), visiere);
  vis.position.copy(T(t)).add(V(0, 0.005, 0.075));
  vis.scale.set(0.118, 0.068, 0.1);
  const ligne = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.016, 6, 24, Math.PI), bande);
  ligne.position.copy(T(t));
  ligne.rotation.set(0, Math.PI / 2, 0);
  ligne.scale.set(1.1, 1, 1);
  const aileron = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.035, 0.1), bande);
  aileron.position.copy(T(t)).add(V(0, 0.13, -0.09));
  aileron.rotation.x = 0.5;
  teteG.add(coqueM, vis, ligne, aileron);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  g.userData = { haut, tete: teteG };
  return g;
}

// La fourche d'un deux-roues : un groupe incliné à la tête de direction, un
// pivot qui braque, et la roue avant au bout, sur son ressort.
function fourche(tete, axe) {
  const dz = axe.z - tete.z;
  const dy = axe.y - tete.y;
  const longueur = Math.hypot(dz, dy);
  const incline = new THREE.Group();
  incline.position.copy(tete);
  incline.rotation.x = -Math.atan2(dz, -dy);
  const pivot = new THREE.Group();
  incline.add(pivot);
  const essieu = new THREE.Group();
  essieu.position.y = -longueur;
  essieu.userData.y0 = -longueur;
  pivot.add(essieu);
  return { incline, pivot, essieu, longueur };
}

// --------------------------------------------------------------- moto --
// Une sportive carénée : nez pointu, bulle teintée, réservoir, selle
// biplace, coque arrière effilée, bras oscillant, échappement relevé.
function construireMoto() {
  const m = materiaux();
  const couleur = COULEURS_ENGINS.moto;
  const peinture = peintureVernie(couleur);
  const blanc = peintureVernie(0xf6f4ee);
  const sombre = peintureVernie(0x22252b, { rugosite: 0.4 });
  const g = new THREE.Group();
  const R = 0.3;
  const zAr = -0.68;
  const zAv = 0.7;
  const cabre = new THREE.Group();
  cabre.position.z = zAr;
  const corps = new THREE.Group();
  corps.position.z = -zAr;
  cabre.add(corps);
  g.add(cabre);

  // Carénage avant (le nez), flancs, ventre, réservoir, selle, coque arrière.
  // Le nez s'effile vers l'avant, la coque arrière vers la queue.
  corps.add(new THREE.Mesh(effiler(extruder([[0.94, 0.82], [0.78, 0.95], [0.56, 1.05], [0.4, 1.04], [0.34, 0.9], [0.42, 0.74], [0.62, 0.69], [0.84, 0.75]], 0.36, 0.045), 0.45, 0.98, 0.42), peinture));
  corps.add(new THREE.Mesh(extruder([[0.42, 0.96], [0.4, 0.7], [0.3, 0.46], [0.08, 0.34], [-0.12, 0.38], [-0.08, 0.56], [0.06, 0.76], [0.22, 0.9]], 0.34, 0.05), peinture));
  corps.add(new THREE.Mesh(extruder([[0.32, 0.46], [0.24, 0.3], [-0.02, 0.24], [-0.16, 0.3], [-0.1, 0.4], [0.1, 0.36]], 0.3, 0.04), sombre));
  const reservoir = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), peinture);
  reservoir.scale.set(0.19, 0.12, 0.27);
  reservoir.position.set(0, 0.98, 0.12);
  corps.add(reservoir);
  const bandeau = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, 0.5), blanc);
  bandeau.scale.set(0.12, 0.122, 0.272);
  bandeau.position.copy(reservoir.position);
  corps.add(bandeau);
  corps.add(new THREE.Mesh(extruder([[0.0, 0.98], [-0.06, 0.92], [-0.46, 0.95], [-0.52, 1.02], [-0.3, 1.03], [-0.08, 1.0]], 0.26, 0.04), m.noir));
  corps.add(new THREE.Mesh(effiler(extruder([[-0.28, 0.95], [-0.84, 1.1], [-0.93, 1.07], [-0.9, 0.98], [-0.52, 0.86], [-0.2, 0.8]], 0.26, 0.04), -0.4, -0.97, 0.55), peinture));
  // Liseré blanc le long de la coque arrière et du flanc.
  for (const s of [-1, 1]) {
    const lis = tube(V(s * 0.15, 0.9, -0.25), V(s * 0.13, 1.03, -0.82), 0.012, blanc);
    const lis2 = tube(V(s * 0.215, 0.5, 0.3), V(s * 0.215, 0.82, 0.08), 0.012, blanc);
    corps.add(lis, lis2);
    // Numéro sur le flanc du carénage.
    const n = new THREE.Mesh(new THREE.CircleGeometry(0.075, 20), mat(0xffffff, { map: disque("27"), transparent: true, side: THREE.DoubleSide }));
    n.position.set(s * 0.227, 0.68, 0.2);
    n.rotation.y = s * Math.PI / 2;
    corps.add(n);
  }
  // Bulle teintée, un peu bombée, couchée vers l'arrière.
  const bulle = new THREE.PlaneGeometry(0.3, 0.2, 8, 2);
  const p = bulle.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, -Math.pow(p.getX(i) / 0.15, 2) * 0.05);
  bulle.computeVertexNormals();
  const vitre = new THREE.Mesh(bulle, m.verre);
  vitre.position.set(0, 1.13, 0.6);
  vitre.rotation.x = -1.0;
  corps.add(vitre);
  // Phares en amande sur le nez, et le feu arrière au bout de la coque.
  for (const s of [-1, 1]) {
    const ph = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), m.phare);
    ph.scale.set(1.2, 0.6, 0.5);
    ph.position.set(s * 0.06, 0.865, 0.905);
    ph.rotation.x = -0.4;
    corps.add(ph);
  }
  const feu = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.03), m.feu);
  feu.position.set(0, 1.06, -0.955);
  feu.rotation.x = 0.3;
  corps.add(feu);
  const repere = new THREE.Object3D();
  repere.position.set(0, 1.06, -0.98);
  corps.add(repere);
  // Support de plaque et garde-boue arrière.
  const support = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.24), m.noir);
  support.position.set(0, 0.85, -0.92);
  support.rotation.x = -0.6;
  corps.add(support);
  // Moteur visible sous le carénage, cadre, bras oscillant et amortisseur.
  const moteur = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.32), m.noirMat);
  moteur.position.set(0, 0.42, 0.06);
  corps.add(moteur);
  for (const s of [-1, 1]) {
    corps.add(tube(V(s * 0.12, 0.92, 0.46), V(s * 0.14, 0.56, -0.1), 0.03, m.argent));
    corps.add(tube(V(s * 0.12, 0.44, -0.08), V(s * 0.12, R, zAr), 0.03, m.argent));
    // Repose-pieds.
    corps.add(tube(V(s * 0.12, 0.5, -0.18), V(s * 0.24, 0.5, -0.18), 0.015, m.chrome));
  }
  const ressort = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.26, 10), mat(0xf2c230, { roughness: 0.4 }));
  ressort.position.set(0, 0.6, -0.2);
  ressort.rotation.x = 0.6;
  corps.add(ressort);
  // Échappement relevé à droite : collecteur, silencieux titane, embout.
  const titane = refleter(mat(0x9aa3ad, { roughness: 0.25, metalness: 0.9 }), 1.2);
  corps.add(tube(V(-0.1, 0.36, 0.2), V(-0.16, 0.34, -0.2), 0.03, m.chrome));
  corps.add(tube(V(-0.16, 0.34, -0.2), V(-0.17, 0.58, -0.5), 0.03, m.chrome));
  const pot = tube(V(-0.17, 0.56, -0.46), V(-0.17, 0.7, -0.8), 0.06, titane, 14);
  const embout = tube(V(-0.17, 0.7, -0.8), V(-0.17, 0.72, -0.84), 0.04, m.noirMat, 12);
  corps.add(pot, embout);
  // Rétroviseurs sur le carénage.
  for (const s of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), peinture);
    r.scale.set(1.5, 0.8, 0.8);
    r.position.set(s * 0.25, 1.02, 0.5);
    corps.add(r, tube(V(s * 0.17, 0.98, 0.52), V(s * 0.23, 1.02, 0.5), 0.008, m.noir));
  }

  // La fourche : tubes dorés inversés, té, guidons bracelets ; la roue avant.
  const tete = V(0, 0.95, 0.46);
  const f = fourche(tete, V(0, R, zAv));
  const or = refleter(mat(0xd7a63a, { roughness: 0.25, metalness: 0.8 }), 1);
  for (const s of [-1, 1]) {
    f.pivot.add(tube(V(s * 0.09, 0.02, 0), V(s * 0.09, -f.longueur * 0.55, 0), 0.028, m.chrome));
    f.pivot.add(tube(V(s * 0.09, -f.longueur * 0.5, 0), V(s * 0.09, -f.longueur, 0), 0.036, or));
    f.pivot.add(tube(V(s * 0.08, 0.02, 0.02), V(s * 0.27, 0.0, -0.05), 0.016, m.noir));
    const poignee = tube(V(s * 0.22, 0.005, -0.035), V(s * 0.3, -0.002, -0.06), 0.022, m.noirMat);
    f.pivot.add(poignee);
  }
  const te = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.08), m.argent);
  te.position.y = 0.02;
  f.pivot.add(te);
  const av = roue({ r: R, l: 0.06, jante: 0.21, branches: 3, couleurJante: 0x1b1e23, disqueFrein: 0.07, mats: m });
  const gardeBoue = new THREE.Mesh(new THREE.TorusGeometry(R + 0.03, 0.05, 6, 16, 1.4).rotateY(Math.PI / 2), peinture);
  gardeBoue.rotation.x = 0.3;
  gardeBoue.scale.set(1, 1, 1);
  const etrier = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.07), mat(0xd8262b));
  etrier.position.set(0.09, 0.14, -0.1);
  f.essieu.add(av, gardeBoue, etrier);
  corps.add(f.incline);

  // La roue arrière, plus large.
  const essieuAr = new THREE.Group();
  essieuAr.position.set(0, R, zAr);
  essieuAr.userData.y0 = R;
  const ar = roue({ r: R + 0.01, l: 0.085, jante: 0.21, branches: 3, couleurJante: 0x1b1e23, disqueFrein: -0.08, mats: m });
  essieuAr.add(ar);
  corps.add(essieuAr);

  // Le pilote, couché sur le réservoir.
  const qui = pilote({
    hanche: V(0.12, 1.02, -0.3), epaule: V(0.17, 1.32, 0.06), tete: V(0, 1.42, 0.2),
    coude: V(0.25, 1.1, 0.2), main: V(0.26, 0.98, 0.44), genou: V(0.2, 0.86, 0.12), pied: V(0.2, 0.52, -0.16),
    combi: 0x24272e, accent: couleur, casque: 0xf6f4ee,
  });
  corps.add(qui);

  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  g.userData = {
    roues: [av, ar], pivots: [f.pivot], essieux: [f.essieu, essieuAr], phare: m.phare, feu: m.feu,
    longueur: 1.9, essieu: -zAr, largeur: 0.4, reperesFeux: [repere], cabre, couleur, pilote: qui.userData,
    centre: 0.55, camera: { distance: 4.6, hauteur: 1.9 }, ombre: [0.55, 2.1], braquage: 0.2,
    flammes: [{ x: -0.17, y: 0.72, z: -0.88 }], traces: [0],
  };
  return g;
}

// ------------------------------------------------------------ scooter --
function tablierGalbe(peinture, chrome) {
  const contour = [[-0.235, 0], [0.235, 0], [0.245, 0.18], [0.21, 0.42], [0.15, 0.6], [0, 0.66], [-0.15, 0.6], [-0.21, 0.42], [-0.245, 0.18]];
  const forme = new THREE.Shape();
  forme.moveTo(...contour[0]);
  forme.lineTo(...contour[1]);
  forme.splineThru(contour.slice(2).concat([[-0.235, 0]]).map(([x, y]) => new THREE.Vector2(x, y)));
  const courber = (x, y) => -1.5 * x * x - y * 0.16;
  const geo = new THREE.ShapeGeometry(forme, 16);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, courber(p.getX(i), p.getY(i)));
  geo.computeVertexNormals();
  const mat2 = peinture.clone();
  mat2.side = THREE.DoubleSide;
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, mat2));
  const bord = forme.getSpacedPoints(48).map((q) => new THREE.Vector3(q.x, q.y, courber(q.x, q.y)));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bord, true), 64, 0.012, 5, true), chrome));
  return g;
}

// Un scooter rétro : tablier qui protège les jambes, plancher plat, coque
// arrière toute ronde, petites roues, phare rond sur le guidon, selle
// matelassée, porte-bagages chromé.
function construireScooter() {
  const m = materiaux();
  const couleur = COULEURS_ENGINS.scooter;
  const peinture = peintureVernie(couleur);
  const creme = peintureVernie(0xf3ead3);
  const g = new THREE.Group();
  const R = 0.2;
  const zAr = -0.52;
  const zAv = 0.56;
  const cabre = new THREE.Group();
  cabre.position.z = zAr;
  const corps = new THREE.Group();
  corps.position.z = -zAr;
  cabre.add(corps);
  g.add(cabre);

  // Coque arrière bombée, ventre, plancher, tablier.
  corps.add(new THREE.Mesh(extruder([[-0.12, 0.3], [-0.16, 0.56], [-0.32, 0.72], [-0.62, 0.74], [-0.8, 0.62], [-0.78, 0.42], [-0.6, 0.3], [-0.32, 0.26]], 0.46, 0.13), peinture));
  corps.add(new THREE.Mesh(extruder([[0.36, 0.28], [0.34, 0.2], [-0.14, 0.2], [-0.16, 0.28]], 0.34, 0.03, false), creme));
  const plancher = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.48), m.noirMat);
  plancher.position.set(0, 0.315, 0.1);
  corps.add(plancher);
  for (let k = 0; k < 5; k++) {
    const strie = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.012, 0.025), m.chrome);
    strie.position.set(0, 0.33, -0.08 + k * 0.09);
    corps.add(strie);
  }
  // Le tablier : plus large en bas, arrondi en haut, galbé vers l'arrière sur
  // les bords, bordé d'un jonc chromé.
  const tablier = tablierGalbe(peinture, m.chrome);
  tablier.position.set(0, 0.29, 0.4);
  corps.add(tablier);
  // Le bas du tablier rejoint le plancher : une plaque crème.
  const nez = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.12), creme);
  nez.position.set(0, 0.27, 0.36);
  corps.add(nez);
  // Liseré chromé autour de la coque, et un écusson rond sur chaque flanc.
  for (const s of [-1, 1]) {
    corps.add(tube(V(s * 0.235, 0.5, -0.18), V(s * 0.235, 0.5, -0.72), 0.01, m.chrome));
    const e = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), mat(0xffffff, { map: disque("MG", "#f3ead3", "#2f7f70"), transparent: true, side: THREE.DoubleSide }));
    e.position.set(s * 0.236, 0.58, -0.45);
    e.rotation.y = s * Math.PI / 2;
    corps.add(e);
  }
  // Selle matelassée (passepoil crème) et porte-bagages.
  corps.add(new THREE.Mesh(extruder([[-0.1, 0.76], [-0.14, 0.83], [-0.56, 0.86], [-0.66, 0.79], [-0.58, 0.74], [-0.16, 0.74]], 0.3, 0.05), mat(0x3a2a22, { roughness: 0.6 })));
  const rack = new THREE.Group();
  for (const s of [-1, 1]) rack.add(tube(V(s * 0.11, 0.8, -0.6), V(s * 0.11, 0.8, -0.86), 0.012, m.chrome));
  for (const z of [-0.66, -0.76, -0.86]) rack.add(tube(V(-0.11, 0.8, z), V(0.11, 0.8, z), 0.01, m.chrome));
  corps.add(rack);
  const feu = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.03), m.feu);
  feu.position.set(0, 0.62, -0.84);
  feu.rotation.x = -0.3;
  corps.add(feu);
  const repere = new THREE.Object3D();
  repere.position.set(0, 0.62, -0.86);
  corps.add(repere);
  // Petit pot d'échappement à droite, près de la roue arrière.
  corps.add(tube(V(-0.13, 0.24, -0.3), V(-0.16, 0.26, -0.68), 0.045, m.noir, 12));
  corps.add(tube(V(-0.16, 0.26, -0.68), V(-0.16, 0.265, -0.72), 0.025, m.chrome, 10));

  // Direction : colonne, garde-boue avant, guidon caréné avec le phare rond.
  const tete = V(0, 0.8, 0.44);
  const f = fourche(tete, V(0, R, zAv));
  f.pivot.add(tube(V(0, 0.28, 0), V(0, -f.longueur * 0.7, 0), 0.035, peinture));
  f.pivot.add(tube(V(0.06, -f.longueur * 0.62, 0), V(0.06, -f.longueur, 0), 0.025, m.noir));
  const garde = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, 1.2), peinture);
  garde.scale.set(0.09, 0.2, 0.22);
  garde.position.set(0, 0.02, 0.01);
  f.essieu.add(garde);
  const guidon = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.26, 4, 10).rotateZ(Math.PI / 2), creme);
  guidon.position.set(0, 0.3, 0.0);
  f.pivot.add(guidon);
  const coquePhare = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.08, 18).rotateX(Math.PI / 2), creme);
  coquePhare.position.set(0, 0.33, 0.06);
  const phare = new THREE.Mesh(new THREE.CircleGeometry(0.06, 18), m.phare);
  phare.position.set(0, 0.33, 0.102);
  const anneau = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.009, 6, 18), m.chrome);
  anneau.position.set(0, 0.33, 0.1);
  f.pivot.add(coquePhare, phare, anneau);
  for (const s of [-1, 1]) {
    f.pivot.add(tube(V(s * 0.17, 0.3, 0), V(s * 0.3, 0.3, -0.02), 0.022, m.noirMat));
    f.pivot.add(tube(V(s * 0.14, 0.33, 0), V(s * 0.2, 0.48, -0.02), 0.007, m.chrome));
    const retro = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.015, 14).rotateX(Math.PI / 2), m.chrome);
    retro.position.set(s * 0.2, 0.5, -0.02);
    f.pivot.add(retro);
  }
  const av = roue({ r: R, l: 0.055, jante: 0.13, branches: 5, couleurJante: 0xe9e4d6, mats: m });
  f.essieu.add(av);
  corps.add(f.incline);

  const essieuAr = new THREE.Group();
  essieuAr.position.set(0, R, zAr);
  essieuAr.userData.y0 = R;
  const ar = roue({ r: R, l: 0.06, jante: 0.13, branches: 5, couleurJante: 0xe9e4d6, mats: m });
  essieuAr.add(ar);
  corps.add(essieuAr);

  // La pilote, assise droite, pieds sur le plancher.
  const qui = pilote({
    hanche: V(0.11, 0.9, -0.3), epaule: V(0.18, 1.34, -0.2), tete: V(0, 1.52, -0.17),
    coude: V(0.25, 1.08, -0.02), main: V(0.27, 1.06, 0.36), genou: V(0.16, 0.82, 0.12), pied: V(0.13, 0.37, 0.14),
    combi: 0xc9563c, accent: 0xf3ead3, casque: couleur, jambes: 0x34496b,
  });
  corps.add(qui);

  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  g.userData = {
    roues: [av, ar], pivots: [f.pivot], essieux: [f.essieu, essieuAr], phare: m.phare, feu: m.feu,
    longueur: 1.5, essieu: -zAr, largeur: 0.46, reperesFeux: [repere], cabre, couleur, pilote: qui.userData,
    centre: 0.5, camera: { distance: 4.4, hauteur: 1.8 }, ombre: [0.6, 1.7], braquage: 0.3,
    flammes: [{ x: -0.16, y: 0.27, z: -0.76 }], traces: [0],
  };
  return g;
}

// --------------------------------------------------------------- kart --
// Un kart de course : châssis tubulaire, pontons, nez, pare-chocs arrière,
// moteur sur le côté, volant qui tourne, siège baquet, gros pneus arrière.
function construireKart() {
  const m = materiaux();
  const couleur = COULEURS_ENGINS.kart;
  const peinture = peintureVernie(couleur);
  const bleu = peintureVernie(0x2a54a6);
  const g = new THREE.Group();
  const rAv = 0.14;
  const rAr = 0.165;
  const zAv = 0.5;
  const zAr = -0.46;

  // Châssis : deux longerons et des traverses, plancher.
  const rougeTube = refleter(mat(0xc7322c, { roughness: 0.3, metalness: 0.6 }), 1);
  for (const s of [-1, 1]) {
    g.add(tube(V(s * 0.2, 0.09, 0.62), V(s * 0.3, 0.09, -0.52), 0.022, rougeTube));
    g.add(tube(V(s * 0.3, 0.09, 0.42), V(s * 0.48, 0.12, zAv), 0.018, rougeTube));
  }
  g.add(tube(V(-0.3, 0.09, -0.3), V(0.3, 0.09, -0.3), 0.02, rougeTube));
  g.add(tube(V(-0.55, rAr, zAr), V(0.55, rAr, zAr), 0.025, m.argent));
  const plancher = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.015, 0.9), m.noirMat);
  plancher.position.set(0, 0.075, 0.05);
  g.add(plancher);

  // Nez (avec le numéro), pontons, pare-chocs arrière en plastique bleu.
  g.add(new THREE.Mesh(extruder([[0.9, 0.07], [0.88, 0.13], [0.68, 0.19], [0.46, 0.2], [0.42, 0.09]], 0.7, 0.04), peinture));
  for (const s of [-1, 1]) {
    const ponton = new THREE.Mesh(extruder([[0.3, 0.08], [0.3, 0.2], [0.05, 0.25], [-0.24, 0.24], [-0.28, 0.1]], 0.2, 0.04), peinture);
    ponton.position.x = s * 0.44;
    g.add(ponton);
    const n = new THREE.Mesh(new THREE.CircleGeometry(0.065, 20), mat(0xffffff, { map: disque("8"), transparent: true, side: THREE.DoubleSide }));
    n.position.set(s * 0.545, 0.18, 0.02);
    n.rotation.y = s * Math.PI / 2;
    g.add(n);
    const bande = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.025, 0.42), bleu);
    bande.position.set(s * 0.546, 0.12, 0.02);
    g.add(bande);
  }
  const parechocs = new THREE.Mesh(extruder([[-0.62, 0.08], [-0.6, 0.22], [-0.7, 0.24], [-0.76, 0.12]], 1.12, 0.04), bleu);
  g.add(parechocs);
  // Le carénage frontal entre les jambes, avec son numéro.
  const panneau = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.03), peinture);
  panneau.position.set(0, 0.3, 0.42);
  panneau.rotation.x = -0.5;
  g.add(panneau);
  const num = new THREE.Mesh(new THREE.CircleGeometry(0.07, 20), mat(0xffffff, { map: disque("8"), transparent: true }));
  num.position.set(0, 0.31, 0.44);
  num.rotation.x = -0.5;
  g.add(num);

  // Colonne de direction et volant (il tourne avec les mains).
  g.add(tube(V(0, 0.12, 0.46), V(0, 0.46, 0.16), 0.016, m.argent));
  const support = new THREE.Group();
  support.position.set(0, 0.47, 0.15);
  support.rotation.x = -0.95;
  const volantKart = new THREE.Group();
  const jante = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 8, 24), m.noirMat);
  const moyeu = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12).rotateX(Math.PI / 2), m.argent);
  volantKart.add(jante, moyeu);
  for (const a of [0, Math.PI * 0.75, -Math.PI * 0.75]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.012), m.argent);
    b.position.set(Math.sin(a) * 0.065, Math.cos(a) * 0.065, 0);
    b.rotation.z = -a;
    volantKart.add(b);
  }
  support.add(volantKart);
  g.add(support);

  // Siège baquet.
  g.add(new THREE.Mesh(extruder([[-0.02, 0.1], [-0.12, 0.3], [-0.3, 0.64], [-0.42, 0.62], [-0.36, 0.12]], 0.38, 0.05), bleu));

  // Moteur à droite : bloc, ailettes, carburateur, échappement jusqu'à l'arrière.
  const moteur = new THREE.Group();
  const bloc = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.2), m.argent);
  bloc.position.set(-0.36, 0.22, -0.32);
  moteur.add(bloc);
  for (let k = 0; k < 5; k++) {
    const ailette = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.18), m.disque);
    ailette.position.set(-0.36, 0.33 + k * 0.025, -0.32);
    moteur.add(ailette);
  }
  const filtre = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 14).rotateZ(Math.PI / 2), m.noir);
  filtre.position.set(-0.22, 0.27, -0.2);
  moteur.add(filtre);
  moteur.add(tube(V(-0.42, 0.26, -0.24), V(-0.46, 0.34, -0.06), 0.03, m.chrome));
  moteur.add(tube(V(-0.46, 0.34, -0.06), V(-0.3, 0.38, -0.08), 0.03, m.chrome));
  moteur.add(tube(V(-0.3, 0.38, -0.08), V(-0.2, 0.36, -0.62), 0.05, m.chrome, 12));
  g.add(moteur);
  // Feux : une bande de LED sur le nez, une sur le pare-chocs.
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.025, 0.01), m.phare);
  led.position.set(0, 0.11, 0.945);
  led.rotation.x = -0.4;
  g.add(led);
  const feu = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.01), m.feu);
  feu.position.set(0.15, 0.17, -0.815);
  g.add(feu);
  const reperesFeux = [];
  for (const s of [-1, 1]) {
    const r = new THREE.Object3D();
    r.position.set(s * 0.5, 0.2, -0.75);
    g.add(r);
    reperesFeux.push(r);
  }

  // Roues : avant sur pivots (elles braquent), gros pneus à l'arrière.
  const roues = [];
  const pivots = [];
  const essieux = [];
  for (const [z, r, l, x] of [[zAv, rAv, 0.065, 0.5], [zAr, rAr, 0.09, 0.53]]) {
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * x, r, z);
      pivot.userData.y0 = r;
      const w = roue({ r, l, jante: r * 0.62, branches: 0, couleurJante: 0xd9dde2, mats: m });
      pivot.add(w);
      if (z > 0) pivot.add(tube(V(-s * 0.08, 0, 0), V(0, 0, 0), 0.014, m.argent));
      g.add(pivot);
      roues.push(w);
      essieux.push(pivot);
      if (z > 0) pivots.push(pivot);
    }
  }

  // Le pilote, assis bas, les mains au volant.
  const qui = pilote({
    hanche: V(0.1, 0.26, -0.18), epaule: V(0.18, 0.66, -0.28), tete: V(0, 0.86, -0.24),
    coude: V(0.25, 0.46, -0.1), main: V(0.12, 0.5, 0.12), genou: V(0.13, 0.42, 0.2), pied: V(0.11, 0.18, 0.6),
    combi: 0x2a54a6, accent: couleur, casque: couleur,
  });
  g.add(qui);

  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  g.userData = {
    roues, pivots, essieux, phare: m.phare, feu: m.feu, longueur: 1.7, essieu: -zAr, largeur: 1.12, reperesFeux, couleur, pilote: qui.userData,
    volantKart, centre: 0.22, camera: { distance: 4.2, hauteur: 1.45 }, ombre: [1.25, 1.9], braquage: 0.5,
    flammes: [{ x: -0.2, y: 0.36, z: -0.66 }],
  };
  return g;
}

export function construireEngin(type) {
  if (type === "moto") return construireMoto();
  if (type === "scooter") return construireScooter();
  return construireKart();
}
