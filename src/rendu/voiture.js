// Au volant : une petite voiture de course (d'après le modèle du garage),
// la caméra qui suit en douceur, la poussière hors de la route, les flammes du
// turbo, les phares la nuit et les feux stop, les étincelles sur les talus,
// et le parachutiste quand on est éjecté. Les règles sont dans
// core/voiture.js et core/parachute.js ; ici, on affiche.

import * as THREE from "three";
import { hauteurSol } from "../core/geographie.js";
import { reculCamera } from "../core/monture.js";
import { nouvelleVoiture, pasVoiture } from "../core/voiture.js";
import { solSous } from "../core/parachute.js";
import { creerParticules } from "./jetski.js";
import { construireParachutiste } from "./parachute.js";

const nuageK = (k) => (0.4 + k) * (1 - k);

// Les trois modèles du garage, en voiture de course : longueur, largeur,
// hauteur de caisse, habitacle (début, fin, hauteur), couleur, aileron.
const BOLIDES = {
  citadine: { L: 1.9, W: 1.02, h: 0.5, c0: -0.6, c1: 0.32, ch: 0.42, couleur: 0x2f9a57, numero: 3 },
  berline: { L: 2.2, W: 1.06, h: 0.47, c0: -0.68, c1: 0.36, ch: 0.38, couleur: 0x2a54a6, numero: 5 },
  sportive: { L: 2.3, W: 1.12, h: 0.38, c0: -0.55, c1: 0.22, ch: 0.32, couleur: 0xd23b32, numero: 7, aileron: true },
};
const ROUE = 0.22;
const GARDE = 0.12;

// Profil latéral (z vers l'avant, y vers le haut), extrudé sur la largeur.
function extruder(points, largeur, biseau) {
  const forme = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? forme.lineTo(z, y) : forme.moveTo(z, y)));
  forme.closePath();
  const geo = new THREE.ExtrudeGeometry(forme, {
    depth: largeur - biseau * 2, bevelEnabled: true, bevelSize: biseau, bevelThickness: biseau, bevelSegments: 2, curveSegments: 4,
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

export function construireBolide(modele) {
  const b = BOLIDES[modele] ?? BOLIDES.citadine;
  const g = new THREE.Group();
  const peinture = new THREE.MeshStandardMaterial({ color: b.couleur, roughness: 0.35, metalness: 0.25 });
  const noir = new THREE.MeshStandardMaterial({ color: 0x1d2025, roughness: 0.8 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd5dbe2, roughness: 0.3, metalness: 0.8 });
  const verre = new THREE.MeshStandardMaterial({ color: 0x223a4c, roughness: 0.1, metalness: 0.6, transparent: true, opacity: 0.72 });
  const blancMat = new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.5 });
  const { L, W, h } = b;
  const z0 = -L / 2;
  const z1 = L / 2;

  // Caisse : arrière droit, capot qui descend vers un nez arrondi.
  const caisse = new THREE.Mesh(extruder([
    [z0, GARDE + 0.04], [z1 - 0.12, GARDE + 0.04], [z1, GARDE + 0.14], [z1, GARDE + h * 0.55],
    [z1 - 0.25, GARDE + h * 0.8], [b.c1 + 0.1, GARDE + h], [z0 + 0.1, GARDE + h], [z0, GARDE + h * 0.85],
  ], W, 0.06), peinture);
  // Habitacle vitré, pare-brise incliné.
  const hc = GARDE + h;
  const habitacle = new THREE.Mesh(extruder([
    [b.c0, hc - 0.02], [b.c1 + 0.08, hc - 0.02], [b.c1 - 0.14, hc + b.ch], [b.c0 + 0.12, hc + b.ch],
  ], W * 0.84, 0.05), verre);
  // Le biseau déborde de 6 cm tout autour du profil : les détails se posent dessus.
  const B = 0.06;
  const toit = new THREE.Mesh(new THREE.BoxGeometry(W * 0.8, 0.05, b.c1 - b.c0 - 0.3), peinture);
  toit.position.set(0, hc + b.ch + 0.07, (b.c0 + b.c1) / 2 - 0.02);
  // Deux bandes blanches de course, sur le capot (qui descend vers l'avant) et le toit.
  const capotZ0 = b.c1 + 0.1;
  const capotZ1 = z1 - 0.25;
  const pente = Math.atan2(h * 0.2, capotZ1 - capotZ0);
  for (const x of [-0.12, 0.12]) {
    const bande = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, Math.hypot(capotZ1 - capotZ0, h * 0.2)), blancMat);
    bande.position.set(x, GARDE + h * 0.9 + B + 0.01, (capotZ0 + capotZ1) / 2);
    bande.rotation.x = pente;
    const bandeToit = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, b.c1 - b.c0 - 0.34), blancMat);
    bandeToit.position.set(x, hc + b.ch + 0.1, toit.position.z);
    g.add(bande, bandeToit);
  }
  // Pare-chocs, calandre, rétroviseurs, numéro sur les portières.
  const avant = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 0.1, 0.08), noir);
  avant.position.set(0, GARDE + 0.08, z1 + B + 0.02);
  const arriere = avant.clone();
  arriere.position.z = z0 - B - 0.02;
  const calandre = new THREE.Mesh(new THREE.BoxGeometry(W * 0.42, 0.09, 0.02), noir);
  calandre.position.set(0, GARDE + h * 0.3, z1 + B + 0.005);
  const numero = new THREE.MeshStandardMaterial({ map: disqueNumero(b.numero), transparent: true, roughness: 0.6 });
  for (const s of [-1, 1]) {
    const retro = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.1), peinture);
    retro.position.set(s * (W / 2 + 0.03), hc + 0.06, b.c1 - 0.02);
    const disque = new THREE.Mesh(new THREE.CircleGeometry(0.15, 20), numero);
    disque.position.set(s * (W / 2 + 0.004), GARDE + h * 0.55, -0.05);
    disque.rotation.y = s * Math.PI / 2;
    g.add(retro, disque);
  }
  g.add(caisse, habitacle, toit, avant, arriere, calandre);

  // Phares et feux arrière (les feux s'allument au freinage).
  const phare = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 0.4 });
  const feu = new THREE.MeshStandardMaterial({ color: 0x5a0d0d, emissive: 0xff2a1f, emissiveIntensity: 0.3 });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.03), phare);
    p.position.set(s * (W / 2 - 0.17), GARDE + h * 0.42, z1 + B + 0.01);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.03), feu);
    f.position.set(s * (W / 2 - 0.16), GARDE + h * 0.62, z0 - B - 0.01);
    g.add(p, f);
  }

  // Aileron de la sportive.
  if (b.aileron) {
    const lame = new THREE.Mesh(new THREE.BoxGeometry(W * 0.92, 0.04, 0.24), noir);
    lame.position.set(0, GARDE + h + 0.26, z0 + 0.14);
    lame.rotation.x = -0.12;
    g.add(lame);
    for (const x of [-0.3, 0.3]) {
      const pied = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.08), noir);
      pied.position.set(x, GARDE + h + 0.14, z0 + 0.14);
      g.add(pied);
    }
  }

  // Le pilote : un casque derrière le pare-brise.
  const casque = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), new THREE.MeshStandardMaterial({ color: 0xf2c94c, roughness: 0.4 }));
  casque.position.set(0.18, hc + 0.12, (b.c0 + b.c1) / 2 + 0.02);
  const visiere = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.06), noir);
  visiere.position.set(0.18, hc + 0.13, casque.position.z + 0.11);
  g.add(casque, visiere);

  // Roues : pneu, jante chromée ; les avant pivotent pour braquer.
  const geoPneu = new THREE.CylinderGeometry(ROUE, ROUE, 0.18, 18).rotateZ(Math.PI / 2);
  const geoJante = new THREE.CylinderGeometry(ROUE * 0.6, ROUE * 0.6, 0.19, 12).rotateZ(Math.PI / 2);
  const geoRayon = new THREE.BoxGeometry(0.195, ROUE * 1.1, 0.04);
  const roues = [];
  const pivots = [];
  for (const sz of [1, -1]) {
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * (W / 2 - 0.04), ROUE, sz * (L / 2 - 0.4));
      const roue = new THREE.Group();
      roue.add(new THREE.Mesh(geoPneu, noir), new THREE.Mesh(geoJante, chrome));
      const rayon = new THREE.Mesh(geoRayon, noir);
      roue.add(rayon);
      pivot.add(roue);
      g.add(pivot);
      roues.push(roue);
      if (sz > 0) pivots.push(pivot);
    }
  }
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  g.userData = { roues, pivots, phare, feu, longueur: L };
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
    const voulu = reculCamera(s.x, s.z, capCamera, DISTANCE, obstacles);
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
    camera.lookAt(vise);
    const fov = fovBase + (s.turbo > 0 || s.booste ? 8 : 0) + Math.max(0, s.v - 8) * 0.5;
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
    const r = pasVoiture(s, entrees, dt, t, obstacles);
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
      if (ev.type === "atterrissage" || ev.type === "rate") {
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

    caisse.position.set(s.x, s.y + CENTRE, s.z);
    // Le nez suit la pente (le pont) ou la trajectoire en l'air, plonge au
    // freinage, se cabre au turbo ; la caisse penche dans les virages. Les
    // figures ajoutent leurs tours (vrille, tonneau, salto), comme le jet ski.
    const sol = hauteurSol(s.x, s.z);
    const avant = hauteurSol(s.x + fx, s.z + fz);
    const arriere = hauteurSol(s.x - fx, s.z - fz);
    const acceleration = s.enLair ? 0 : (s.v - vAvant) / Math.max(dt, 1e-3);
    vAvant = s.v;
    const pente = s.enLair ? -s.vy * 0.035 : -Math.atan2(avant - arriere, 2);
    // Le dévers (virages relevés, talus) : la caisse se couche avec le sol.
    const droite = hauteurSol(s.x + fz * 0.6, s.z - fx * 0.6);
    const gauche = hauteurSol(s.x - fz * 0.6, s.z + fx * 0.6);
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
    const hauteur = Math.max(0, s.y - sol);
    ombre.position.set(s.x, sol + 0.03, s.z);
    ombre.rotation.z = s.cap;
    ombre.scale.setScalar(1 / (1 + hauteur * 0.3));
    ombre.material.opacity = 0.32 / (1 + hauteur * 0.5);

    // Les roues tournent avec la vitesse ; les avant braquent avec le volant.
    const u = auto.userData;
    for (const roue of u.roues) roue.rotation.x += (s.v * dt) / ROUE;
    for (const p of u.pivots) p.rotation.y = -s.volant * 0.42;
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
    poussiere.animer(dt, bouger);
    flammes.animer(dt, bouger);
    fumee.animer(dt, bouger);
    etincelles.animer(dt, (q, d) => {
      q.vy -= 9 * d;
      bouger(q, d);
    });

    phares.intensity = nuit * 40;
    cadrer(dt, obstacles);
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
