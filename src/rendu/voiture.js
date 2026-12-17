// Au volant : une petite voiture de course (d'après le modèle du garage),
// la caméra qui suit en douceur, la poussière hors de la route, les flammes du
// turbo, les phares la nuit et les feux stop, les étincelles sur les talus,
// et le parachutiste quand on est éjecté. Les règles sont dans
// core/voiture.js et core/parachute.js ; ici, on affiche.

import * as THREE from "three";
import { hauteurSol } from "../core/geographie.js";
import { reculCamera } from "../core/monture.js";
import { hauteurRoulage, nouvelleVoiture, pasVoiture } from "../core/voiture.js";
import { enSousPas } from "../core/figures.js";
import { solSous } from "../core/parachute.js";
import { creerParticules } from "./jetski.js";
import { construireParachutiste } from "./parachute.js";
import { refleter } from "./reflets.js";
import { creerLignesVitesse, creerTraces } from "./vitesse.js";

const nuageK = (k) => (0.4 + k) * (1 - k);

// Les trois modèles du garage, en voiture de course : longueur, largeur,
// hauteur de caisse, habitacle (début, fin, hauteur), couleur, aileron.
const BOLIDES = {
  citadine: { L: 1.9, W: 1.02, h: 0.5, c0: -0.6, c1: 0.32, ch: 0.42, couleur: 0x2f9a57, numero: 3 },
  berline: { L: 2.2, W: 1.06, h: 0.47, c0: -0.68, c1: 0.36, ch: 0.38, couleur: 0x2a54a6, numero: 5 },
  sportive: { L: 2.3, W: 1.12, h: 0.38, c0: -0.55, c1: 0.22, ch: 0.32, couleur: 0xd23b32, numero: 7, aileron: true },
};
const ROUE = 0.25;
const GARDE = 0.13;

// Profil latéral (z vers l'avant, y vers le haut), extrudé sur la largeur.
function extruder(points, largeur, biseau, segments = 3) {
  const forme = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? forme.lineTo(z, y) : forme.moveTo(z, y)));
  forme.closePath();
  const geo = new THREE.ExtrudeGeometry(forme, {
    depth: largeur - biseau * 2, bevelEnabled: true, bevelSize: biseau, bevelThickness: biseau, bevelSegments: segments, curveSegments: 6,
  });
  geo.translate(0, 0, -(largeur - biseau * 2) / 2);
  geo.rotateY(-Math.PI / 2); // la longueur du profil part vers +z
  geo.computeVertexNormals();
  return geo;
}

function disqueNumero(n) {
  const toile = document.createElement("canvas");
  toile.width = toile.height = 64;
  const c = toile.getContext("2d");
  c.fillStyle = "#fff";
  c.beginPath();
  c.arc(32, 32, 30, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#1b1d22";
  c.font = "bold 40px system-ui, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(String(n), 32, 35);
  const t = new THREE.CanvasTexture(toile);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Une petite voiture de course façon jouet : basse et large, ailes bombées
// au-dessus de grosses roues qui débordent, bandes de course, échappements.
// Peinture, vitres et chromes reflètent le ciel (voir reflets.js).
export function construireBolide(modele) {
  const b = BOLIDES[modele] ?? BOLIDES.citadine;
  const g = new THREE.Group();
  const peinture = refleter(new THREE.MeshStandardMaterial({ color: b.couleur, roughness: 0.28, metalness: 0.15 }), 0.9);
  const noir = new THREE.MeshStandardMaterial({ color: 0x1d2025, roughness: 0.75 });
  const pneu = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.95 });
  const chrome = refleter(new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.2, metalness: 0.9 }), 1.2);
  const jante = refleter(new THREE.MeshStandardMaterial({ color: 0xd3d8de, roughness: 0.35, metalness: 0.5 }), 0.7);
  const rayons = new THREE.MeshStandardMaterial({ color: 0x5d636b, roughness: 0.5, metalness: 0.3 });
  const verre = refleter(new THREE.MeshStandardMaterial({ color: 0x1b2a38, roughness: 0.06, metalness: 0.5 }), 1.3);
  const blancMat = refleter(new THREE.MeshStandardMaterial({ color: 0xf8f6f0, roughness: 0.35 }), 0.6);
  const { L, W, h } = b;
  const z0 = -L / 2;
  const z1 = L / 2;
  const essieu = L / 2 - 0.42;

  // Caisse : arrière arrondi, capot qui plonge vers un nez bas.
  const caisse = new THREE.Mesh(extruder([
    [z0 + 0.06, GARDE + 0.03], [z1 - 0.16, GARDE + 0.03], [z1, GARDE + 0.12], [z1 + 0.02, GARDE + h * 0.42],
    [z1 - 0.12, GARDE + h * 0.62], [z1 - 0.34, GARDE + h * 0.8], [b.c1 + 0.1, GARDE + h * 0.98], [z0 + 0.16, GARDE + h],
    [z0 + 0.02, GARDE + h * 0.88], [z0, GARDE + h * 0.4],
  ], W, 0.08), peinture);
  // Habitacle vitré, pare-brise et lunette inclinés.
  const hc = GARDE + h;
  const habitacle = new THREE.Mesh(extruder([
    [b.c0, hc - 0.03], [b.c1 + 0.1, hc - 0.03], [b.c1 - 0.16, hc + b.ch], [b.c0 + 0.2, hc + b.ch],
  ], W * 0.8, 0.06), verre);
  const toit = new THREE.Mesh(extruder([
    [b.c0 + 0.18, 0], [b.c1 - 0.14, 0], [b.c1 - 0.2, 0.05], [b.c0 + 0.24, 0.05],
  ], W * 0.74, 0.03, 2), peinture);
  toit.position.y = hc + b.ch + 0.02;
  g.add(caisse, habitacle, toit);

  // Ailes bombées au-dessus de chaque roue : la voiture paraît large et posée.
  const peintureAile = peinture.clone();
  peintureAile.side = THREE.DoubleSide;
  refleter(peintureAile, 0.9);
  const geoAile = new THREE.CylinderGeometry(ROUE + 0.07, ROUE + 0.07, 0.27, 16, 1, true, 0, Math.PI).rotateZ(Math.PI / 2);
  for (const sz of [1, -1]) {
    for (const sx of [-1, 1]) {
      const aile = new THREE.Mesh(geoAile, peintureAile);
      aile.position.set(sx * (W / 2 - 0.02), ROUE, sz * essieu);
      g.add(aile);
    }
  }
  // Bas de caisse noir entre les roues, lame avant, diffuseur arrière.
  for (const sx of [-1, 1]) {
    const bas = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, essieu * 2 - ROUE * 2 - 0.12), noir);
    bas.position.set(sx * (W / 2 + 0.03), GARDE + 0.06, 0);
    g.add(bas);
  }
  const lame = new THREE.Mesh(new THREE.BoxGeometry(W * 1.02, 0.035, 0.18), noir);
  lame.position.set(0, GARDE + 0.01, z1 - 0.02);
  const diffuseur = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.1, 0.12), noir);
  diffuseur.position.set(0, GARDE + 0.06, z0 + 0.02);
  const calandre = new THREE.Mesh(new THREE.BoxGeometry(W * 0.46, 0.08, 0.02), noir);
  calandre.position.set(0, GARDE + h * 0.26, z1 + 0.08);
  g.add(lame, diffuseur, calandre);

  // Deux bandes de course blanches, du nez à la poupe, et une bande sur les flancs.
  const longCapot = Math.hypot(z1 - 0.34 - (b.c1 + 0.1), h * 0.18);
  const penteCapot = Math.atan2(h * 0.18, z1 - 0.34 - (b.c1 + 0.1));
  for (const x of [-0.11, 0.11]) {
    const capot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, longCapot), blancMat);
    capot.position.set(x, GARDE + h * 0.89 + 0.085, (z1 - 0.34 + b.c1 + 0.1) / 2);
    capot.rotation.x = penteCapot;
    const surToit = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, b.c1 - b.c0 - 0.42), blancMat);
    surToit.position.set(x, toit.position.y + 0.085, (b.c0 + b.c1) / 2);
    const coffre = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, b.c0 - z0 - 0.1), blancMat);
    coffre.position.set(x, GARDE + h + 0.085, (z0 + 0.12 + b.c0) / 2);
    g.add(capot, surToit, coffre);
  }
  const numero = new THREE.MeshStandardMaterial({ map: disqueNumero(b.numero), transparent: true, roughness: 0.5 });
  for (const sx of [-1, 1]) {
    const flancBande = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.05, essieu * 2 - ROUE * 2 - 0.1), blancMat);
    flancBande.position.set(sx * (W / 2 + 0.081), GARDE + h * 0.5, 0);
    const disque = new THREE.Mesh(new THREE.CircleGeometry(0.14, 24), numero);
    disque.position.set(sx * (W / 2 + 0.086), GARDE + h * 0.56, b.c0 + 0.32);
    disque.rotation.y = sx * Math.PI / 2;
    const retro = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.09), peinture);
    retro.position.set(sx * (W * 0.42 + 0.06), hc + 0.05, b.c1 - 0.02);
    g.add(flancBande, disque, retro);
  }

  // Phares ronds et feux arrière en bandeau (les feux s'allument au freinage).
  const reperesFeux = [];
  const phare = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 0.4 });
  const feu = new THREE.MeshStandardMaterial({ color: 0x5a0d0d, emissive: 0xff2a1f, emissiveIntensity: 0.3 });
  const geoPhare = new THREE.CylinderGeometry(0.065, 0.065, 0.04, 16).rotateX(Math.PI / 2);
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(geoPhare, phare);
    p.position.set(sx * (W / 2 - 0.16), GARDE + h * 0.46, z1 - 0.02);
    p.rotation.x = -0.5;
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.03), feu);
    f.position.set(sx * (W / 2 - 0.2), GARDE + h * 0.7, z0 - 0.07);
    const repere = new THREE.Object3D(); // d'où partent les traînées en l'air
    repere.position.set(sx * (W / 2 - 0.08), GARDE + h * 0.7, z0 - 0.1);
    reperesFeux.push(repere);
    g.add(p, f, repere);
  }
  // Deux échappements chromés (les flammes du turbo en sortent).
  const geoPot = new THREE.CylinderGeometry(0.045, 0.05, 0.16, 12).rotateX(Math.PI / 2);
  for (const sx of [-1, 1]) {
    const pot = new THREE.Mesh(geoPot, chrome);
    pot.position.set(sx * 0.2, 0.22, z0 - 0.06);
    g.add(pot);
  }

  // Aileron : grand sur la sportive, un becquet sur les autres.
  if (b.aileron) {
    const aileron = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, 0.04, 0.26), noir);
    aileron.position.set(0, GARDE + h + 0.28, z0 + 0.16);
    aileron.rotation.x = -0.12;
    g.add(aileron);
    for (const sx of [-1, 1]) {
      const pied = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.1), noir);
      pied.position.set(sx * 0.32, GARDE + h + 0.15, z0 + 0.16);
      const derive = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.3), peinture);
      derive.position.set(sx * (W * 0.49), GARDE + h + 0.3, z0 + 0.16);
      g.add(pied, derive);
    }
  } else {
    const becquet = new THREE.Mesh(new THREE.BoxGeometry(W * 0.8, 0.035, 0.12), peinture);
    becquet.position.set(0, GARDE + h + 0.03, z0 + 0.1);
    becquet.rotation.x = -0.35;
    g.add(becquet);
  }

  // Le pilote : un casque derrière le pare-brise.
  const casque = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), refleter(new THREE.MeshStandardMaterial({ color: 0xf2c94c, roughness: 0.3 }), 0.8));
  casque.position.set(0.17, hc + 0.12, (b.c0 + b.c1) / 2 + 0.02);
  const visiere = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.06), verre);
  visiere.position.set(0.17, hc + 0.13, casque.position.z + 0.11);
  g.add(casque, visiere);

  // Roues : gros pneu, jante claire à rayons ; elles débordent un peu de la
  // caisse ; les avant pivotent pour braquer.
  const geoPneu = new THREE.CylinderGeometry(ROUE, ROUE, 0.22, 20).rotateZ(Math.PI / 2);
  const geoFlancPneu = new THREE.TorusGeometry(ROUE * 0.82, 0.035, 6, 20).rotateY(Math.PI / 2);
  const geoJante = new THREE.CylinderGeometry(ROUE * 0.6, ROUE * 0.6, 0.23, 14).rotateZ(Math.PI / 2);
  const geoMoyeu = new THREE.CylinderGeometry(ROUE * 0.18, ROUE * 0.18, 0.24, 8).rotateZ(Math.PI / 2);
  const geoRayon = new THREE.BoxGeometry(0.235, ROUE * 1.05, 0.035);
  const roues = [];
  const pivots = [];
  const essieux = [];
  for (const sz of [1, -1]) {
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * (W / 2 - 0.02), ROUE, sz * essieu);
      const roue = new THREE.Group();
      const flancPneu = new THREE.Mesh(geoFlancPneu, noir);
      flancPneu.position.x = sx * 0.1;
      roue.add(new THREE.Mesh(geoPneu, pneu), flancPneu, new THREE.Mesh(geoJante, jante), new THREE.Mesh(geoMoyeu, noir));
      for (const r of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
        const rayon = new THREE.Mesh(geoRayon, rayons);
        rayon.rotation.x = r;
        roue.add(rayon);
      }
      pivot.add(roue);
      g.add(pivot);
      roues.push(roue);
      pivot.userData.y0 = ROUE;
      essieux.push(pivot);
      if (sz > 0) pivots.push(pivot);
    }
  }
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  g.userData = { roues, pivots, essieux, phare, feu, longueur: L, essieu, largeur: W, reperesFeux };
  return g;
}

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
    new THREE.PlaneGeometry(1.3, 2.5),
    new THREE.MeshBasicMaterial({ color: 0x1b2420, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  ombre.rotation.x = -Math.PI / 2;
  groupe.add(ombre);

  const poussiere = creerParticules(
    70,
    new THREE.IcosahedronGeometry(0.13, 0),
    new THREE.MeshBasicMaterial({ color: 0xd9c9a3, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  const flammes = creerParticules(40, new THREE.IcosahedronGeometry(0.1, 0), new THREE.MeshBasicMaterial({ color: 0xffa21f }));
  const etincelles = creerParticules(60, new THREE.IcosahedronGeometry(0.05, 0), new THREE.MeshBasicMaterial({ color: 0xffd65a }));
  // Fumée blanche des pneus quand elle drifte sur le goudron.
  const fumee = creerParticules(
    70,
    new THREE.IcosahedronGeometry(0.16, 0),
    new THREE.MeshBasicMaterial({ color: 0xeeeeee, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  groupe.add(poussiere.mesh, flammes.mesh, etincelles.mesh, fumee.mesh);
  // En l'air, deux traînées rouges partent des feux : on lit la figure.
  const trainees = creerParticules(
    130,
    new THREE.IcosahedronGeometry(0.09, 0),
    new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.85, depthWrite: false }),
  );
  groupe.add(trainees.mesh);
  const ici = new THREE.Vector3();
  let chancelle = 0; // réception ratée : la caisse vacille
  const lignes = creerLignesVitesse();
  const traces = creerTraces();
  groupe.add(lignes.mesh, traces.mesh);

  // Le parachutiste (fait à la couleur de la voiture) et son ombre.
  let parachutiste = null;
  const ombrePara = new THREE.Mesh(
    new THREE.CircleGeometry(1.4, 16),
    new THREE.MeshBasicMaterial({ color: 0x1b2420, transparent: true, opacity: 0.25, depthWrite: false }),
  );
  ombrePara.rotation.x = -Math.PI / 2;
  ombrePara.visible = false;
  groupe.add(ombrePara);
  let enVol = false;
  let epave = 0; // la voiture vide part en tonneaux

  // Phares : un faisceau pour la nuit (ajouté seulement pendant la conduite).
  const phares = new THREE.SpotLight(0xfff0c8, 0, 28, 0.6, 0.5, 1.2);
  // La caisse tourne autour de son centre (pour les figures) : la voiture y
  // est posée CENTRE plus bas.
  const CENTRE = 0.35;
  phares.position.set(0, 0.5 - CENTRE, 1.1);
  phares.target.position.set(0, -0.3 - CENTRE, 9);
  caisse.add(phares.target);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
  const vise = new THREE.Vector3();
  const but = new THREE.Vector3();
  const DISTANCE = 5;
  let capCamera = 0;
  let recul = DISTANCE;
  let hauteurCam = 0;
  let fovBase = 60;
  let secousse = 0; // la caméra tremble un instant à l'atterrissage et aux chocs
  let coupFov = 0; // le champ s'ouvre d'un coup au décollage, puis revient
  let ressort = 0; // la suspension : la caisse s'écrase à l'arrivée, puis rebondit
  let ressortV = 0;
  let vyAvant = 0;
  let s = null;
  let roulis = 0;
  let tangage = 0;
  let devers = 0;
  let assiette = 0;
  let vAvant = 0;
  let minuterie = 0;

  // En parachute : derrière et au-dessus du pilote, le regard plongeant
  // devant lui, pour voir les îles et viser.
  function cadrerVol(dt) {
    const p = s.parachute;
    const k = dt === null ? 1 : Math.min(1, dt * 2);
    capCamera += Math.atan2(Math.sin(p.cap - capCamera), Math.cos(p.cap - capCamera)) * k;
    const fx = Math.sin(capCamera);
    const fz = Math.cos(capCamera);
    // À la montée (très rapide), la caméra suit de près et regarde le pilote ;
    // voile ouverte, elle plonge vers le sol devant lui.
    hauteurCam = dt === null ? p.y : hauteurCam + (p.y - hauteurCam) * Math.min(1, dt * (p.ouvert ? 3 : 6));
    but.set(p.x - fx * 11, hauteurCam + (p.ouvert ? 5.5 : 2), p.z - fz * 11);
    if (dt === null) camera.position.copy(but);
    else camera.position.lerp(but, Math.min(1, dt * (p.ouvert ? 3 : 8)));
    vise.set(p.x + fx * 10, p.ouvert ? p.y - 4 : p.y, p.z + fz * 10);
    camera.lookAt(vise);
    camera.fov += (fovBase + 12 - camera.fov) * (dt === null ? 1 : Math.min(1, dt * 2));
    camera.updateProjectionMatrix();
  }

  function cadrer(dt, obstacles = []) {
    if (s.parachute) return cadrerVol(dt);
    const k = dt === null ? 1 : Math.min(1, dt * 4);
    // En marche arrière, la caméra reste derrière la voiture (pas de demi-tour).
    capCamera += Math.atan2(Math.sin(s.cap - capCamera), Math.cos(s.cap - capCamera)) * k;
    // En l'air, la caméra recule un peu : on voit tout le saut.
    const distance = DISTANCE + (s.enLair ? Math.min(1.6, s.tAir * 1.6) : 0);
    const voulu = reculCamera(s.x, s.z, capCamera, distance, obstacles);
    recul = dt === null || voulu < recul ? voulu : recul + (voulu - recul) * Math.min(1, dt * 2);
    const fx = Math.sin(capCamera);
    const fz = Math.cos(capCamera);
    // En l'air, la caméra monte moins vite que la voiture : on la voit s'envoler.
    hauteurCam = dt === null ? s.y : hauteurCam + (s.y - hauteurCam) * Math.min(1, dt * (s.enLair ? 2.5 : 8));
    but.set(s.x - fx * recul, hauteurCam + 1.9 + (DISTANCE - recul) * 0.4, s.z - fz * recul);
    if (dt === null) camera.position.copy(but);
    else camera.position.lerp(but, Math.min(1, dt * 6));
    // On regarde un peu plus loin quand on va vite.
    const loin = 3.5 + Math.max(0, s.v) * 0.12;
    vise.set(s.x + fx * loin, (hauteurCam + s.y) / 2 + 0.6, s.z + fz * loin);
    if (secousse > 0 && dt) {
      vise.x += (Math.random() - 0.5) * secousse;
      vise.y += (Math.random() - 0.5) * secousse;
      secousse = Math.max(0, secousse - dt * 1.6);
    }
    camera.lookAt(vise);
    coupFov = dt ? Math.max(0, coupFov - dt * 14) : 0;
    const fov = fovBase + (s.turbo > 0 || s.booste ? 8 : 0) + Math.max(0, s.v - 8) * 0.5 + coupFov;
    camera.fov += (fov - camera.fov) * (dt === null ? 1 : Math.min(1, dt * 3));
    camera.updateProjectionMatrix();
  }

  // `modeleVoiture` : citadine, berline ou sportive.
  function demarrer(modeleVoiture, depart, obstacles = [], secret = {}) {
    if (modele !== modeleVoiture) {
      if (auto) caisse.remove(auto);
      auto = construireBolide(modeleVoiture);
      auto.position.y = -CENTRE;
      caisse.add(auto);
      if (parachutiste) groupe.remove(parachutiste);
      parachutiste = construireParachutiste((BOLIDES[modeleVoiture] ?? BOLIDES.citadine).couleur);
      parachutiste.visible = false;
      groupe.add(parachutiste);
      modele = modeleVoiture;
    }
    enVol = false;
    epave = 0;
    parachutiste.visible = false;
    ombrePara.visible = false;
    s = nouvelleVoiture(depart, secret);
    capCamera = s.cap;
    roulis = 0;
    tangage = 0;
    devers = 0;
    assiette = 0;
    vAvant = 0;
    ressort = 0;
    ressortV = 0;
    vyAvant = 0;
    coupFov = 0;
    chancelle = 0;
    trainees.vider();
    traces.vider();
    poussiere.vider();
    flammes.vider();
    etincelles.vider();
    fumee.vider();
    groupe.visible = true;
    caisse.add(phares);
    cadrer(null, obstacles);
  }

  function arreter() {
    const bilan = s ? { meilleur: s.tour.meilleur, tours: s.tour.tours, sauts: s.sauts, secret: s.secret } : null;
    s = null;
    groupe.visible = false;
    caisse.remove(phares);
    return bilan;
  }

  function animer(dt, t, entrees, nuit, obstacles) {
    if (!s) return [];
    // En petits pas fixes : les sauts sont les mêmes à toute fréquence d'image.
    const r = enSousPas(pasVoiture, s, entrees, dt, t, [obstacles]);
    s = r.etat;
    // Un tunnel ou un plouf (retour au garage) : la caméra se replace d'un coup.
    if (r.evenements.some((e) => e.type === "tunnel" || e.type === "plouf")) {
      capCamera = s.cap;
      poussiere.vider();
      fumee.vider();
      cadrer(null, obstacles);
    }

    // Éjection, puis retour au volant (sur l'île, ou au garage) : la caméra
    // suit le pilote, puis se replace d'un coup derrière la voiture.
    const vole = !!s.parachute;
    if (vole !== enVol) {
      enVol = vole;
      parachutiste.visible = vole;
      ombrePara.visible = vole;
      if (!vole) {
        epave = 0;
        capCamera = s.cap;
        poussiere.vider();
        cadrer(null, obstacles);
      }
    }
    if (vole) {
      const p = s.parachute;
      parachutiste.position.set(p.x, p.y, p.z);
      parachutiste.rotation.y = p.cap;
      // Penché dans les virages, et qui se balance un peu sous la voile.
      const sens = (entrees.droite ? 1 : 0) - (entrees.gauche ? 1 : 0);
      parachutiste.rotation.z += ((p.ouvert ? sens * 0.25 : 0) + Math.sin(t * 1.7) * 0.04 - parachutiste.rotation.z) * Math.min(1, dt * 3);
      parachutiste.rotation.x = p.ouvert ? 0 : Math.sin(p.t * 9) * 0.5; // à la montée, il gigote
      parachutiste.userData.ouvrir(p.ouvert ? (p.pique > 0 ? 0.55 : p.ouverture) : 0);
      const solP = solSous(p.x, p.z);
      ombrePara.position.set(p.x, solP + 0.05, p.z);
      ombrePara.material.opacity = 0.28 / (1 + (p.y - solP) * 0.06);
      epave = s.enLair ? epave + dt * 4.5 : 0;
    }

    const fx = Math.sin(s.cap);
    const fz = Math.cos(s.cap);
    // Un nuage de poussière en retombant, plus gros si c'est raté.
    for (const ev of r.evenements) {
      if (ev.type === "choc") secousse = Math.max(secousse, 0.18);
      // Au décollage, le champ s'ouvre ; la suspension se détend.
      if (["bosse", "mega", "envol", "secret", "sortie"].includes(ev.type)) {
        coupFov = Math.max(coupFov, ev.type === "mega" || ev.type === "secret" ? 9 : 5);
        ressortV += 1.2;
      }
      if (ev.type === "rate") {
        chancelle = 1;
        for (let k = 0; k < 14; k++) {
          const a = Math.random() * Math.PI * 2;
          etincelles.lancer({
            x: s.x, y: s.y + 0.15, z: s.z, vx: Math.cos(a) * 4, vz: Math.sin(a) * 4, vy: 2 + Math.random() * 2.5,
            vie: 0.45, taille: 1.2, echelle: (k2) => 1 - k2,
          });
        }
      }
      if (ev.type === "atterrissage" || ev.type === "rate") {
        secousse = Math.max(secousse, Math.min(0.45, (ev.type === "rate" ? 0.25 : 0.1) + (ev.duree ?? 0) * 0.15));
        // La caisse s'écrase sur ses ressorts, d'autant plus que le saut était long.
        ressortV -= Math.min(3.2, 1.2 + (ev.duree ?? 0) * 1.4);
        const n = ev.type === "rate" ? 14 : 8;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2;
          poussiere.lancer({
            x: s.x + Math.cos(a) * 0.6, y: s.y + 0.1, z: s.z + Math.sin(a) * 0.6,
            vx: Math.cos(a) * 2.2, vz: Math.sin(a) * 2.2, vy: 0.9, vie: 0.7, taille: 1 + Math.random(), echelle: nuageK,
          });
        }
      }
    }

    // La suspension : un ressort amorti. Au sol, un changement brusque de
    // pente (le pied d'un tremplin, une bosse) le secoue aussi.
    if (!s.enLair && dt > 0) ressortV -= Math.max(-4, Math.min(4, (s.vy ?? 0) - vyAvant)) * 0.12;
    vyAvant = s.enLair ? 0 : s.vy ?? 0;
    ressortV += (-90 * ressort - 11 * ressortV) * Math.min(dt, 0.05);
    ressort = Math.max(-0.16, Math.min(0.12, ressort + ressortV * Math.min(dt, 0.05)));
    caisse.position.set(s.x, s.y + CENTRE, s.z);
    // Le nez suit la pente (le pont) ou la trajectoire en l'air, plonge au
    // freinage, se cabre au turbo ; la caisse penche dans les virages. Les
    // figures ajoutent leurs tours (vrille, tonneau, salto), comme le jet ski.
    const sol = hauteurRoulage(s.x, s.z);
    const avant = hauteurRoulage(s.x + fx, s.z + fz);
    const arriere = hauteurRoulage(s.x - fx, s.z - fz);
    const acceleration = s.enLair ? 0 : (s.v - vAvant) / Math.max(dt, 1e-3);
    vAvant = s.v;
    const pente = s.enLair ? -s.vy * 0.035 : -Math.atan2(avant - arriere, 2);
    // Le dévers (virages relevés, talus) : la caisse se couche avec le sol.
    const droite = hauteurRoulage(s.x + fz * 0.6, s.z - fx * 0.6);
    const gauche = hauteurRoulage(s.x - fz * 0.6, s.z + fx * 0.6);
    const penche = s.enLair ? 0 : Math.atan2(droite - gauche, 1.2);
    devers += (penche - devers) * Math.min(1, dt * (s.enLair ? 4 : 12));
    tangage += (Math.max(-0.05, Math.min(0.05, -acceleration * 0.006)) - tangage) * Math.min(1, dt * 6);
    assiette += (pente - assiette) * Math.min(1, dt * (s.enLair ? 5 : 14));
    roulis += ((s.enLair ? 0 : s.volant * 0.07 * Math.min(1, Math.abs(s.v) / 10)) - roulis) * Math.min(1, dt * 6);
    const f = s.figures;
    caisse.rotation.y = s.cap + f.vrille * Math.PI * 2;
    caisse.rotation.x = assiette + tangage - f.salto * Math.PI * 2;
    caisse.rotation.z = roulis + devers + f.tonneau * f.sensTonneau * Math.PI * 2 + epave;
    caisse.rotation.x += epave * 0.4;
    // Réception ratée : elle tangue et roule un instant, comme rattrapée de justesse.
    if (chancelle > 0) {
      chancelle = Math.max(0, chancelle - dt * 1.6);
      caisse.rotation.z += Math.sin(t * 26) * 0.2 * chancelle;
      caisse.rotation.x += Math.sin(t * 19) * 0.1 * chancelle;
    }
    const hauteur = Math.max(0, s.y - sol);
    ombre.position.set(s.x, sol + 0.03, s.z);
    ombre.rotation.z = s.cap;
    ombre.scale.setScalar(1 / (1 + hauteur * 0.3));
    ombre.material.opacity = 0.32 / (1 + hauteur * 0.5);

    // Les roues tournent avec la vitesse ; les avant braquent avec le volant.
    const u = auto.userData;
    for (const roue of u.roues) roue.rotation.x += (s.v * dt) / ROUE;
    for (const p of u.pivots) p.rotation.y = -s.volant * 0.42;
    // La caisse monte et descend sur ses ressorts, les roues restent au sol ;
    // en l'air, elles pendent un peu sous la caisse, comme un jouet.
    const pendre = s.enLair ? -0.07 : 0;
    auto.position.y = -CENTRE + ressort;
    for (const p of u.essieux) p.position.y = p.userData.y0 - ressort + pendre;
    auto.scale.y = 1 + Math.max(-0.08, ressort * 0.5);
    const freine = entrees.frein || (entrees.gauche && entrees.droite) || acceleration < -6;
    u.feu.emissiveIntensity = freine ? 2.2 : 0.3 + nuit * 0.9;
    u.phare.emissiveIntensity = 0.4 + nuit * 2.5;

    // Poussière hors du goudron, flammes du turbo.
    minuterie -= dt;
    if (minuterie <= 0 && Math.abs(s.v) > 3) {
      minuterie = 0.05;
      if (!s.enLair && (s.sol === "herbe" || s.sol === "sable")) {
        for (const c of [-1, 1]) {
          poussiere.lancer({
            x: s.x - fx * 0.9 + fz * c * 0.45, y: s.y + 0.08, z: s.z - fz * 0.9 - fx * c * 0.45,
            vx: -fx * 0.8, vz: -fz * 0.8, vy: 0.6, vie: 0.8, taille: 0.8 + Math.random(), echelle: nuageK,
          });
        }
      }
      if (!s.enLair && Math.abs(s.glisse ?? 0) > 0.16 && (s.sol === "piste" || s.sol === "route")) {
        for (const c of [-1, 1]) {
          fumee.lancer({
            x: s.x - fx * 0.8 + fz * c * 0.45, y: s.y + 0.1, z: s.z - fz * 0.8 - fx * c * 0.45,
            vx: (Math.random() - 0.5) * 0.6, vz: (Math.random() - 0.5) * 0.6, vy: 0.5, vie: 0.9, taille: 0.8 + Math.random() * 0.6, echelle: nuageK,
          });
        }
      }
      if (s.frotte) {
        for (let k = 0; k < 4; k++) {
          const c = Math.random() < 0.5 ? -1 : 1;
          etincelles.lancer({
            x: s.x + fz * c * 0.55, y: s.y + 0.25, z: s.z - fx * c * 0.55,
            vx: -fx * 4 + (Math.random() - 0.5) * 3, vz: -fz * 4 + (Math.random() - 0.5) * 3, vy: 1.5 + Math.random() * 2,
            vie: 0.35, taille: 1, echelle: (k) => 1 - k,
          });
        }
      }
      // Flammes bleues au boost, orange au turbo.
      flammes.mesh.material.color.setHex(s.booste ? 0x5ec8ff : 0xffa21f);
      if (s.turbo > 0 || s.booste) {
        for (const c of [-1, 1]) {
          flammes.lancer({
            x: s.x - fx * (u.longueur / 2 + 0.1) + fz * c * 0.2, y: s.y + 0.22, z: s.z - fz * (u.longueur / 2 + 0.1) - fx * c * 0.2,
            vx: -fx * 3, vz: -fz * 3, vy: 0.2, vie: 0.3, taille: 1.1, echelle: (k) => 1 - k,
          });
        }
      }
    }
    const bouger = (q, d) => {
      q.x += q.vx * d;
      q.y += q.vy * d;
      q.z += q.vz * d;
    };
    if (s.enLair && !vole && s.tAir > 0.08) {
      caisse.updateMatrixWorld(true);
      for (const r of u.reperesFeux) {
        r.getWorldPosition(ici);
        // Elles suivent la voiture aux deux tiers de sa vitesse : la traînée reste
        // près d'elle et dessine la figure (une spirale au tonneau).
        const vx = Math.sin(s.dir ?? s.cap) * s.v * 0.65;
        const vz = Math.cos(s.dir ?? s.cap) * s.v * 0.65;
        trainees.lancer({ x: ici.x, y: ici.y, z: ici.z, vx, vz, vy: s.vy * 0.65, vie: 0.4, taille: 1.2, echelle: (k) => 1 - k });
      }
    }
    trainees.animer(dt, bouger);
    poussiere.animer(dt, bouger);
    flammes.animer(dt, bouger);
    fumee.animer(dt, bouger);
    etincelles.animer(dt, (q, d) => {
      q.vy -= 9 * d;
      bouger(q, d);
    });

    // Traces de pneus : en dérapage ou en freinant fort, sur le goudron.
    const marque = !s.enLair && !vole && (s.sol === "piste" || s.sol === "route")
      && ((Math.abs(s.glisse ?? 0) > 0.14 && s.v > 6) || (freine && s.v > 7));
    if (marque) {
      [-1, 1].forEach((c, i) => {
        const x = s.x - fx * u.essieu + fz * c * (u.largeur / 2 - 0.05);
        const z = s.z - fz * u.essieu - fx * c * (u.largeur / 2 - 0.05);
        traces.marquer(i, x, hauteurRoulage(x, z), z);
      });
    } else traces.couper();

    phares.intensity = nuit * 40;
    cadrer(dt, obstacles);
    // Les lignes de vent : à fond, et surtout au boost ou au turbo.
    const vent = vole ? 0 : Math.max(0, Math.min(1, (s.v - 19) / 6)) * 0.6 + (s.booste || s.turbo > 0 ? 0.5 : 0);
    lignes.animer(dt, camera, Math.min(1, vent), s.v);
    return r.evenements;
  }

  function redimensionner(l, h) {
    camera.aspect = l / h;
    fovBase = camera.aspect < 0.8 ? 72 : 60;
    camera.fov = fovBase;
    camera.updateProjectionMatrix();
  }

  return { camera, demarrer, arreter, animer, redimensionner, etat: () => s };
}
