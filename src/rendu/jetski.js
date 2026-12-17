// Le jet ski : le modèle (amarré au ponton ou piloté), les bosses flottantes,
// le sillage, les éclaboussures et la caméra qui suit. Les règles du pilotage
// sont dans le cœur (core/jetski.js) ; ici, on ne fait qu'afficher.

import * as THREE from "three";
import { refleter } from "./reflets.js";
import { BOSSES, ILOTS, NIVEAU_MER, hauteurMer, nouveauJetski, pas, tailleBosse } from "../core/jetski.js";
import { silhouette } from "./habitants.js";

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, flatShading: true, ...extra });
const blanc = mat(0xf7f7f2);
const sombre = mat(0x23262d);
const chrome = mat(0xb9c2cc, { metalness: 0.6, roughness: 0.35 });
const PEINTURE = 0x13a3b5;

// Vue de dessus : arrière carré aux coins arrondis, flancs, nez effilé.
function contourCoque(echelle = 1) {
  const f = new THREE.Shape();
  const k = echelle;
  f.moveTo(-0.34 * k, -1.02 * k);
  f.lineTo(0.34 * k, -1.02 * k);
  f.quadraticCurveTo(0.45 * k, -1.02 * k, 0.45 * k, -0.85 * k);
  f.lineTo(0.45 * k, 0.15 * k);
  f.quadraticCurveTo(0.42 * k, 0.8 * k, 0, 1.18 * k);
  f.quadraticCurveTo(-0.42 * k, 0.8 * k, -0.45 * k, 0.15 * k);
  f.lineTo(-0.45 * k, -0.85 * k);
  f.quadraticCurveTo(-0.45 * k, -1.02 * k, -0.34 * k, -1.02 * k);
  return f;
}

// La coque : le contour extrudé vers le haut, arrondi, au fond en V, le nez
// qui remonte.
function geometrieCoque() {
  const geo = new THREE.ExtrudeGeometry(contourCoque(), {
    depth: 0.26, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 10,
  });
  geo.rotateX(Math.PI / 2); // le contour (x, y) passe dans le plan (x, z), nez vers +z, l'épaisseur vers le bas
  geo.translate(0, 0.32, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    const z = p.getZ(i);
    if (y < 0.15) x *= 0.62 + y * 1.6; // fond en V
    if (z > 0.45 && y < 0.2) y += (z - 0.45) * 0.32; // le nez remonte
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function construireJetski({ pilote = false, couleur = PEINTURE } = {}) {
  const g = new THREE.Group();
  const peinture = refleter(new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.3, metalness: 0.15 }), 0.9);
  const coque = new THREE.Mesh(geometrieCoque(), refleter(mat(0xf7f7f2, { flatShading: false, roughness: 0.35 }), 0.6));
  // Le pont coloré, un peu plus petit que la coque.
  const geoPont = new THREE.ExtrudeGeometry(contourCoque(0.9), { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 10 });
  geoPont.rotateX(Math.PI / 2);
  const pont = new THREE.Mesh(geoPont, peinture);
  pont.position.y = 0.44;
  // Capot avant arrondi et petit pare-brise fumé.
  const capot = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), peinture);
  capot.scale.set(1.15, 0.6, 1.5);
  capot.position.set(0, 0.44, 0.55);
  const parebrise = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.14, 0.03),
    refleter(new THREE.MeshStandardMaterial({ color: 0x1f3442, roughness: 0.1, metalness: 0.5, transparent: true, opacity: 0.8 }), 1.2),
  );
  parebrise.position.set(0, 0.66, 0.36);
  parebrise.rotation.x = -0.6;
  // Selle longue et rembourrée.
  const selle = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.62, 4, 10), sombre);
  selle.rotation.x = Math.PI / 2;
  selle.scale.set(1.15, 1, 0.75);
  selle.position.set(0, 0.6, -0.35);
  // Colonne, guidon chromé et poignées.
  const colonne = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.3, 8), sombre);
  colonne.position.set(0, 0.7, 0.2);
  colonne.rotation.x = -0.4;
  const guidon = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 8), chrome);
  guidon.rotation.z = Math.PI / 2;
  guidon.position.set(0, 0.84, 0.15);
  for (const s of [-1, 1]) {
    const poignee = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 8), sombre);
    poignee.rotation.z = Math.PI / 2;
    poignee.position.set(s * 0.3, 0.84, 0.15);
    g.add(poignee);
  }
  // Liseré sur les flancs.
  for (const s of [-1, 1]) {
    const lisere = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 1.3), peinture);
    lisere.position.set(s * 0.49, 0.24, -0.3);
    g.add(lisere);
  }
  const phare = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 0.3 }),
  );
  phare.scale.set(1.6, 0.7, 1);
  phare.position.set(0, 0.56, 1.0);
  for (const m of [coque, pont, capot, selle, colonne, guidon]) m.castShadow = true;
  g.add(coque, pont, capot, parebrise, selle, colonne, guidon, phare);
  g.userData.phare = phare.material;
  if (pilote) {
    // Accroupi sur la selle, gilet orange, penché vers le guidon.
    const p = silhouette(0xf1c7a0, { haut: 0xff7a1a, bas: 0x2b3a55, cheveux: 0x4a2c1a });
    p.scale.setScalar(0.85);
    p.position.set(0, 0.42, -0.32);
    p.rotation.x = 0.5;
    g.add(p);
    g.userData.pilote = p;
  }
  return g;
}

// Deux pentes dos à dos (orange, dessus clair), sur des flotteurs jaunes, avec
// un fanion pour les repérer de loin. Les méga-tremplins sont violets, plus
// hauts, avec un plateau plus long et deux grands fanions.
// Un tremplin à deux pentes. Sur l'eau (jet ski) il flotte sur deux boudins ;
// sur la piste (voiture), il est posé sur le goudron avec des bords à damier.
export function construireBosse(b, { flotteurs = true } = {}) {
  const g = new THREE.Group();
  const { longueur: L, largeur: W, hauteur: H } = b.longueur ? b : tailleBosse(b);
  const plateau = b.mega ? 0.9 : 0.35;
  const profil = new THREE.Shape([
    new THREE.Vector2(-L / 2, 0), new THREE.Vector2(L / 2, 0),
    new THREE.Vector2(plateau, H), new THREE.Vector2(-plateau, H),
  ]);
  const geo = new THREE.ExtrudeGeometry(profil, { depth: W, bevelEnabled: false });
  geo.translate(0, 0, -W / 2);
  geo.rotateY(-Math.PI / 2); // le profil court le long de z
  const teinte = b.sortie ? 0xd8413a : b.mega ? 0x7b4bd8 : 0xff8a3d;
  const rampe = new THREE.Mesh(geo, [mat(teinte), mat(b.mega ? 0xf3ecff : 0xfff1d0)]);
  rampe.castShadow = true;
  g.add(rampe);
  // Des flèches sur chaque pente, vers le sommet : on voit de loin par où monter.
  const fleches = new THREE.MeshBasicMaterial({ map: textureFleches(b.mega || b.sortie ? "#ffd23f" : "#e8452c"), transparent: true, depthWrite: false });
  const pente = Math.atan2(H, L / 2 - plateau);
  const longueurPente = Math.hypot(H, L / 2 - plateau);
  for (const sens of [0, Math.PI]) {
    const cote = new THREE.Group();
    cote.rotation.y = sens;
    const support = new THREE.Group();
    support.position.set(0, H / 2 + 0.02, -(L / 2 + plateau) / 2);
    support.rotation.x = -pente;
    const plan = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.7, longueurPente * 0.8), fleches);
    plan.rotation.x = -Math.PI / 2;
    support.add(plan);
    cote.add(support);
    g.add(cote);
  }
  const jaune = mat(0xffd23f);
  const rf = b.mega ? 0.32 : 0.2;
  if (!flotteurs) {
    // Des bordures rouge et blanc au pied des pentes, pour les voir de loin.
    for (const s of [-1, 1]) {
      for (let k = 0; k < 6; k++) {
        const plot = new THREE.Mesh(new THREE.BoxGeometry(W / 6, 0.12, 0.3), mat(k % 2 ? 0xffffff : 0xd8413a));
        plot.position.set(-W / 2 + W / 12 + (k * W) / 6, 0.06, s * (L / 2 + 0.15));
        g.add(plot);
      }
    }
  }
  for (const s of flotteurs ? [-1, 1] : []) {
    const flotteur = new THREE.Mesh(new THREE.CylinderGeometry(rf, rf, L * 0.9, 8), jaune);
    flotteur.rotation.x = Math.PI / 2;
    flotteur.position.set(s * (W / 2 + rf * 0.6), rf * 0.6, 0);
    g.add(flotteur);
  }
  // Fanions : un sur le côté, deux grands sur le plateau d'un méga-tremplin.
  const k = b.mega ? 2.2 : 1;
  const poses = b.mega ? [[-W / 2 - 0.2, H - 0.2], [W / 2 + 0.2, H - 0.2]] : [[W / 2 + 0.12, 0]];
  for (const [x, y] of poses) {
    const mat2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * k, 0.03 * k, 1.6 * k, 5), sombre);
    mat2.position.set(x, y + 0.9 * k, 0);
    const fanion = new THREE.Mesh(new THREE.BufferGeometry(), mat(b.mega ? 0xffd23f : 0xe8452c, { side: THREE.DoubleSide }));
    fanion.geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 1.65, 0, 0, 1.25, 0, 0, 1.45, 0.55], 3));
    fanion.geometry.scale(k, k, k);
    fanion.geometry.computeVertexNormals();
    fanion.position.set(x, y, 0);
    g.add(mat2, fanion);
  }
  return g;
}

// Trois chevrons qui pointent vers le bas de la toile (le haut de la pente).
let FLECHES = {};
function textureFleches(couleur) {
  if (FLECHES[couleur]) return FLECHES[couleur];
  const toile = document.createElement("canvas");
  toile.width = 64;
  toile.height = 128;
  const c = toile.getContext("2d");
  c.strokeStyle = couleur;
  c.lineWidth = 11;
  c.lineCap = "round";
  c.lineJoin = "round";
  for (let k = 0; k < 3; k++) {
    const y = 22 + k * 38;
    c.beginPath();
    c.moveTo(10, y);
    c.lineTo(32, y + 20);
    c.lineTo(54, y);
    c.stroke();
  }
  const t = new THREE.CanvasTexture(toile);
  t.colorSpace = THREE.SRGBColorSpace;
  return (FLECHES[couleur] = t);
}

// Un îlot : sable, rocher et un palmier penché.
function construireIlot(r) {
  const g = new THREE.Group();
  const sable = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.3, 1, 9), mat(0xe8d39c, { roughness: 1 }));
  sable.position.y = -0.4;
  const rocher = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.35, 0), mat(0x9a968c, { roughness: 1 }));
  rocher.position.set(r * 0.35, 0.3, -r * 0.2);
  const tronc = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 3.2, 6), mat(0x8a6038, { roughness: 1 }));
  tronc.position.set(-r * 0.2, 1.6, 0);
  tronc.rotation.z = 0.25;
  g.add(sable, rocher, tronc);
  const feuille = mat(0x3f9a45, { side: THREE.DoubleSide, roughness: 1 });
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.35, 2, 4), feuille);
    f.position.set(-r * 0.2 - 0.4, 3.1, 0);
    f.rotation.set(Math.PI / 2 - 0.5, (i / 6) * Math.PI * 2, 0, "YXZ");
    f.translateY(0.9);
    g.add(f);
  }
  return g;
}

// Particules : des ronds d'écume posés sur l'eau (sillage) et des gouttes
// qui retombent (gerbe, éclaboussures). Instanciées : deux appels de dessin.
export function creerParticules(nombre, geometrie, materiau) {
  const mesh = new THREE.InstancedMesh(geometrie, materiau, nombre);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const liste = Array.from({ length: nombre }, () => ({ vie: 0, age: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, taille: 1 }));
  let prochain = 0;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const pos = new THREE.Vector3();
  function lancer(p) {
    Object.assign(liste[prochain], { vx: 0, vy: 0, vz: 0, taille: 1 }, p, { age: 0 });
    prochain = (prochain + 1) % nombre;
  }
  function animer(dt, maj) {
    liste.forEach((p, i) => {
      let s = 0;
      if (p.age < p.vie) {
        p.age += dt;
        maj(p, dt);
        s = p.echelle(p.age / p.vie) * p.taille;
      }
      m.compose(pos.set(p.x, p.y, p.z), q, sc.setScalar(Math.max(s, 1e-4)));
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  function vider() {
    for (const p of liste) p.age = p.vie;
  }
  return { mesh, lancer, animer, vider };
}

const ecume = (k) => (0.35 + k * 1.1) * (1 - k * k);
const goutte = (k) => 1 - k;

// Ce qu'on voit au loin dès que la caméra descend à hauteur d'homme (jet ski,
// monture) : la mer de l'île s'arrête à 70 m, alors un anneau de la même eau
// la prolonge, des îlots meublent l'horizon et la brume le fond dans le ciel.
export function construireHorizon(mer) {
  const g = new THREE.Group();
  g.visible = false;
  const large = new THREE.Mesh(new THREE.RingGeometry(66, 400, 64, 1).rotateX(-Math.PI / 2), mer.material);
  large.position.y = NIVEAU_MER - 0.15;
  g.add(large);
  for (const i of ILOTS) {
    const o = construireIlot(i.r);
    o.position.set(i.x, NIVEAU_MER, i.z);
    o.rotation.y = i.x;
    g.add(o);
  }
  return g;
}

export function creerBalade(scene) {
  const groupe = new THREE.Group();
  groupe.visible = false;
  scene.add(groupe);

  const engin = construireJetski({ pilote: true });
  engin.rotation.order = "YXZ";
  groupe.add(engin);

  // Ombre ronde sous l'engin : elle dit à quelle hauteur on vole.
  const ombre = new THREE.Mesh(
    new THREE.CircleGeometry(0.9, 20),
    new THREE.MeshBasicMaterial({ color: 0x0b2a3a, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  ombre.rotation.x = -Math.PI / 2;
  groupe.add(ombre);

  const sillage = creerParticules(
    110,
    new THREE.CircleGeometry(0.35, 8).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false }),
  );
  const gouttes = creerParticules(90, new THREE.IcosahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: 0xeaf8ff }));
  groupe.add(sillage.mesh, gouttes.mesh);

  const bosses = BOSSES.map((b) => {
    const o = construireBosse(b);
    o.position.set(b.x, NIVEAU_MER, b.z);
    o.rotation.y = b.rot;
    groupe.add(o);
    return o;
  });

  // Phare avant pour la nuit (ajouté seulement pendant la balade).
  const lampe = new THREE.SpotLight(0xfff0c8, 0, 28, 0.5, 0.6, 1.2);
  lampe.position.set(0, 0.6, 0.9);
  lampe.target.position.set(0, -0.6, 9);
  engin.add(lampe.target);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
  const vise = new THREE.Vector3();
  let capCamera = 0;
  let fovBase = 58;
  let secousse = 0; // la caméra tremble un instant à l'arrivée d'un saut
  let s = null;
  let inclinaison = 0;
  let tangage = 0;
  let minuterie = 0;

  function cadrer(dt) {
    const k = dt === null ? 1 : Math.min(1, dt * 3.5);
    let ecart = s.cap - capCamera;
    ecart = Math.atan2(Math.sin(ecart), Math.cos(ecart));
    capCamera += ecart * k;
    const fx = Math.sin(capCamera);
    const fz = Math.cos(capCamera);
    const haut = NIVEAU_MER + 2.7 + (s.y - NIVEAU_MER) * 0.55;
    const but = new THREE.Vector3(s.x - fx * 6.4, haut, s.z - fz * 6.4);
    if (dt === null) camera.position.copy(but);
    else camera.position.lerp(but, Math.min(1, dt * 6));
    vise.set(s.x + fx * 4, s.y + 0.5, s.z + fz * 4);
    if (secousse > 0 && dt) {
      vise.x += (Math.random() - 0.5) * secousse;
      vise.y += (Math.random() - 0.5) * secousse;
      secousse = Math.max(0, secousse - dt * 1.6);
    }
    camera.lookAt(vise);
    // Un peu plus large quand on file : la vitesse se sent.
    const fov = fovBase + Math.max(0, s.v - 7) * 0.7 + (s.booste ? 6 : 0);
    camera.fov += (fov - camera.fov) * (dt === null ? 1 : Math.min(1, dt * 3));
    camera.updateProjectionMatrix();
  }

  function demarrer(t) {
    s = nouveauJetski(t);
    capCamera = s.cap;
    inclinaison = 0;
    sillage.vider();
    gouttes.vider();
    groupe.visible = true;
    engin.add(lampe);
    cadrer(null);
  }

  function arreter() {
    const bilan = s ? { record: s.record, sauts: s.sauts, figures: s.recordFigures } : { record: 0, sauts: 0, figures: 0 };
    s = null;
    groupe.visible = false;
    engin.remove(lampe);
    return bilan;
  }

  function eclabousser(n, force) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = force * (0.5 + Math.random());
      gouttes.lancer({
        x: s.x, y: s.y + 0.2, z: s.z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: force * (1.2 + Math.random()),
        vie: 0.6 + Math.random() * 0.4, taille: 0.8 + Math.random() * 0.8, echelle: goutte,
      });
    }
  }

  function animer(dt, t, entrees, nuit) {
    if (!s) return [];
    const r = pas(s, entrees, dt, t);
    s = r.etat;
    for (const e of r.evenements) {
      if (e.type === "atterrissage") {
        eclabousser(12 + Math.round(e.duree * 10), 2.2);
        secousse = Math.max(secousse, Math.min(0.4, 0.08 + e.duree * 0.14));
      }
      else if (e.type === "plouf") eclabousser(28, 3);
      else if (e.type === "choc") eclabousser(8, 1.6);
      else if (e.type === "bosse" || e.type === "saut") eclabousser(6, 1.2);
      else if (e.type === "mega") eclabousser(14, 1.8);
    }

    // Position et attitude : penché dans les virages, nez qui suit la houle
    // ou la trajectoire en l'air ; les figures ajoutent leurs tours complets
    // (vrille autour de la verticale, tonneau sur le côté, salto en arrière).
    const sens = s.enLair ? 0 : s.guidon ?? 0;
    inclinaison += (sens * 0.4 * Math.min(1, s.v / 6) - inclinaison) * Math.min(1, dt * 6);
    engin.position.set(s.x, s.y, s.z);
    const fx = Math.sin(s.cap);
    const fz = Math.cos(s.cap);
    const pente = s.enLair
      ? -s.vy * 0.06
      : (hauteurMer(s.x - fx * 0.8, s.z - fz * 0.8, t) - hauteurMer(s.x + fx * 0.8, s.z + fz * 0.8, t)) * 0.6 - 0.05 * (s.v / 13);
    tangage += (pente - tangage) * Math.min(1, dt * 8);
    const f = s.figures;
    engin.rotation.x = tangage - f.salto * Math.PI * 2;
    engin.rotation.y = s.cap + f.vrille * Math.PI * 2;
    engin.rotation.z = inclinaison + f.tonneau * f.sensTonneau * Math.PI * 2;
    const p = engin.userData.pilote;
    p.position.y = 0.42 + (s.enLair ? 0.05 : Math.sin(t * 9) * 0.015 * (s.v / 13));

    const mer = hauteurMer(s.x, s.z, t);
    const hauteur = Math.max(0, s.y - mer);
    ombre.position.set(s.x, mer + 0.03, s.z);
    ombre.scale.setScalar(1 / (1 + hauteur * 0.35));
    ombre.material.opacity = 0.35 / (1 + hauteur * 0.5);

    // Sillage : deux traînées d'écume derrière, et une gerbe quand on file.
    minuterie -= dt;
    if (!s.enLair && s.v > 1.5 && minuterie <= 0) {
      minuterie = 0.035;
      const dx = Math.cos(s.cap) * 0.3; // côtés (perpendiculaire au cap)
      const dz = -Math.sin(s.cap) * 0.3;
      for (const c of [-1, 1]) {
        const x = s.x - fx * 1 + dx * c;
        const z = s.z - fz * 1 + dz * c;
        // L'écume s'écarte : le sillage dessine un V.
        sillage.lancer({ x, z, y: mer + 0.04, vx: dx * c * 2.2, vz: dz * c * 2.2, vie: 1.8, taille: 0.45 + 0.5 * (s.v / 13), echelle: ecume });
      }
      if (s.v > 7) {
        // La gerbe du jet d'eau, à l'arrière : plus haute quand on file.
        // Au boost, une vraie queue de coq.
        for (let k = 0; k < (s.booste ? 5 : 2); k++) {
          gouttes.lancer({
            x: s.x - fx * 1.1, y: mer + 0.25, z: s.z - fz * 1.1,
            vx: -fx * (2 + Math.random()) + (Math.random() - 0.5) * 0.8, vz: -fz * (2 + Math.random()) + (Math.random() - 0.5) * 0.8,
            vy: 2.2 + (s.v / 13) * 1.6 + Math.random() + (s.booste ? 2.5 : 0), vie: 0.6, taille: 0.9 + Math.random() * 0.6, echelle: goutte,
          });
        }
      }
    }
    sillage.animer(dt, (q, d) => {
      q.x += q.vx * d;
      q.z += q.vz * d;
      q.y = hauteurMer(q.x, q.z, t) + 0.04;
    });
    gouttes.animer(dt, (q, d) => {
      q.vy -= 9 * d;
      q.x += q.vx * d;
      q.y += q.vy * d;
      q.z += q.vz * d;
    });

    BOSSES.forEach((b, i) => {
      bosses[i].position.y = hauteurMer(b.x, b.z, t) - 0.12;
    });

    engin.userData.phare.emissiveIntensity = 0.3 + nuit * 2.5;
    lampe.intensity = nuit * 30;
    sillage.mesh.material.opacity = 0.42 * (1 - nuit * 0.55);
    gouttes.mesh.material.color.setHex(nuit > 0.5 ? 0x9fb4c4 : 0xeaf8ff);
    cadrer(dt);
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
