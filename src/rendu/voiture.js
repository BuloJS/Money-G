// Au volant : une petite voiture de course (d'après le modèle du garage),
// la caméra qui suit en douceur, la poussière hors de la route, les flammes du
// turbo, les phares la nuit et les feux stop, les étincelles sur les talus,
// et le parachutiste quand on est éjecté. Les règles sont dans
// core/voiture.js et core/parachute.js ; ici, on affiche.

import * as THREE from "three";
import { hauteurSol } from "../core/geographie.js";
import { reculCamera } from "../core/monture.js";
import { hauteurRoulage, nouvelleVoiture, pasVoiture, penche as penchement } from "../core/voiture.js";
import { enSousPas } from "../core/figures.js";
import { solSous } from "../core/parachute.js";
import { creerParticules } from "./jetski.js";
import { construireParachutiste } from "./parachute.js";
import { refleter } from "./reflets.js";
import { BOLIDES, ROUE } from "./bolide.js";
import { construireVoiture } from "./carrosserie.js";
import { construireEngin } from "./engins.js";
import { creerLignesVitesse, creerTraces } from "./vitesse.js";

const nuageK = (k) => (0.4 + k) * (1 - k);

// Le flou d'une roue lancée : un disque aux cercles fondus (pneu sombre,
// jante argent floue, moyeu clair), posé de chaque côté de la roue ; il
// apparaît avec la vitesse, par-dessus la roue qui tourne.
let texFlou = null;
function textureFlou() {
  if (texFlou) return texFlou;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const d = g.createRadialGradient(64, 64, 4, 64, 64, 63);
  d.addColorStop(0, "rgba(220,224,230,0.95)");
  d.addColorStop(0.18, "rgba(150,156,165,0.8)");
  d.addColorStop(0.5, "rgba(190,196,205,0.75)");
  d.addColorStop(0.62, "rgba(120,124,132,0.85)");
  d.addColorStop(0.7, "rgba(40,42,46,0.95)");
  d.addColorStop(0.97, "rgba(30,32,36,0.95)");
  d.addColorStop(1, "rgba(30,32,36,0)");
  g.fillStyle = d;
  g.fillRect(0, 0, 128, 128);
  // Des cercles fins : les branches qui filent.
  g.strokeStyle = "rgba(255,255,255,0.18)";
  for (const r of [20, 27, 34]) {
    g.beginPath();
    g.arc(64, 64, r, 0, Math.PI * 2);
    g.stroke();
  }
  texFlou = new THREE.CanvasTexture(c);
  texFlou.colorSpace = THREE.SRGBColorSpace;
  return texFlou;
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
  // Les deux-roues tournent plus haut, le kart plus bas (voir engins.js).
  const CENTRE = 0.35;
  let centre = CENTRE;
  phares.position.set(0, 0.5 - CENTRE, 1.1);
  phares.target.position.set(0, -0.3 - CENTRE, 9);
  caisse.add(phares.target);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
  const vise = new THREE.Vector3();
  const but = new THREE.Vector3();
  let DISTANCE = 5;
  let HAUTEUR = 1.9;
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
  let inclinaison = 0; // un deux-roues couché dans le virage
  let posture = 0; // le pilote se redresse en l'air
  const matFlou = new THREE.MeshBasicMaterial({ map: textureFlou(), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });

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
    but.set(s.x - fx * recul, hauteurCam + HAUTEUR + (DISTANCE - recul) * 0.4, s.z - fz * recul);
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

  // `modeleVoiture` : citadine, berline ou sportive ; `type` : voiture,
  // moto, scooter ou kart (le modèle ne compte que pour la voiture).
  function demarrer(modeleVoiture, depart, obstacles = [], secret = {}, type = "voiture") {
    const cle = type === "voiture" ? modeleVoiture : type;
    if (modele !== cle) {
      if (auto) caisse.remove(auto);
      auto = type === "voiture" ? construireVoiture(modeleVoiture) : construireEngin(type);
      const u = auto.userData;
      centre = u.centre ?? CENTRE;
      DISTANCE = u.camera?.distance ?? 5;
      HAUTEUR = u.camera?.hauteur ?? 1.9;
      const [ol, oL] = u.ombre ?? [1.3, 2.5];
      ombre.scale.set(ol / 1.3, oL / 2.5, 1);
      ombre.userData.base = ombre.scale.clone();
      phares.position.set(0, 0.5 - centre + (type === "voiture" ? 0 : 0.3), 1.1);
      phares.target.position.set(0, -0.3 - centre, 9);
      auto.position.y = -centre;
      // Un disque de flou de chaque côté de chaque roue.
      for (const roue of u.roues) {
        const r = roue.userData.rFlou ?? roue.userData.r ?? ROUE;
        const l = roue.userData.lFlou ?? roue.userData.l ?? 0.1;
        for (const sx of [-1, 1]) {
          const flou = new THREE.Mesh(new THREE.CircleGeometry(r * 1.01, 28).rotateY(Math.PI / 2), matFlou);
          flou.position.copy(roue.position);
          flou.position.x += sx * (l + 0.006);
          flou.renderOrder = 2;
          roue.parent.add(flou);
        }
      }
      caisse.add(auto);
      if (parachutiste) groupe.remove(parachutiste);
      parachutiste = construireParachutiste(u.couleur ?? (BOLIDES[modeleVoiture] ?? BOLIDES.citadine).couleur);
      parachutiste.visible = false;
      groupe.add(parachutiste);
      modele = cle;
    }
    enVol = false;
    epave = 0;
    parachutiste.visible = false;
    ombrePara.visible = false;
    s = nouvelleVoiture(depart, secret, type);
    capCamera = s.cap;
    inclinaison = 0;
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
    caisse.position.set(s.x, s.y + centre, s.z);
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
    const u = auto.userData;
    // Une voiture roule un peu sur ses ressorts ; un deux-roues se couche
    // dans le virage, pivotant sur ses pneus (le modèle a son origine au sol).
    const deuxRoues = !!u.cabre;
    roulis += ((s.enLair || deuxRoues ? 0 : s.volant * 0.07 * Math.min(1, Math.abs(s.v) / 10)) - roulis) * Math.min(1, dt * 6);
    inclinaison += (penchement(s) - inclinaison) * Math.min(1, dt * 7);
    auto.rotation.z = inclinaison;
    // Roue arrière au boost : l'avant se lève, avec un petit tremblé.
    if (u.cabre) u.cabre.rotation.x = -(s.cabre ?? 0) * (0.42 + Math.sin(t * 9) * 0.025);
    // Le pilote vit : à moto, il se couche plus que la moto dans le virage,
    // se ramasse à grande vitesse, se redresse en roue arrière et en l'air ;
    // en voiture et en kart, la force du virage le pousse vers l'extérieur.
    // Partout, sa tête regarde où l'on tourne.
    const qui = u.pilote;
    if (qui) {
      const vite = Math.min(1, Math.max(0, s.v) / 22);
      posture += ((s.enLair ? 1 : 0) - posture) * Math.min(1, dt * 5);
      if (deuxRoues) {
        qui.haut.rotation.z = inclinaison * 0.5;
        qui.haut.rotation.x = vite * 0.14 - (s.cabre ?? 0) * 0.3 - posture * 0.2;
        qui.tete.rotation.z = -inclinaison * 0.7;
      } else {
        qui.haut.rotation.z = -s.volant * 0.12 * vite;
        qui.haut.rotation.x = -posture * 0.1;
        qui.tete.rotation.z = s.volant * 0.08 * vite;
      }
      qui.tete.rotation.y = -s.volant * 0.4;
    }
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
    const base = ombre.userData.base;
    const reduit = 1 / (1 + hauteur * 0.3);
    ombre.scale.set((base?.x ?? 1) * reduit, (base?.y ?? 1) * reduit, 1);
    ombre.material.opacity = 0.32 / (1 + hauteur * 0.5);

    // Les roues tournent avec la vitesse ; les avant braquent avec le volant.
    for (const roue of u.roues) roue.rotation.x += (s.v * dt) / (roue.userData.r ?? ROUE);
    matFlou.opacity = Math.max(0, Math.min(0.9, (Math.abs(s.v) - 7) / 12));
    for (const p of u.pivots) p.rotation.y = -s.volant * (u.braquage ?? 0.42);
    if (u.volantKart) u.volantKart.rotation.z = -s.volant * 1.4;
    // La caisse monte et descend sur ses ressorts, les roues restent au sol ;
    // en l'air, elles pendent un peu sous la caisse, comme un jouet.
    const pendre = s.enLair ? -0.07 : 0;
    auto.position.y = -centre + ressort;
    for (const p of u.essieux) p.position.y = p.userData.y0 + (pendre - ressort) / (p.userData.k ?? 1);
    auto.scale.y = 1 + Math.max(-0.08, ressort * 0.5);
    const freine = entrees.frein || (entrees.gauche && entrees.droite) || acceleration < -6;
    u.feu.emissiveIntensity = freine ? 2.2 : 0.3 + nuit * 0.9;
    u.phare.emissiveIntensity = 0.4 + nuit * 2.5;

    // Poussière hors du goudron, flammes du turbo.
    minuterie -= dt;
    if (minuterie <= 0 && Math.abs(s.v) > 3) {
      minuterie = 0.05;
      const cote = Math.max(0.05, u.largeur / 2 - 0.05);
      if (!s.enLair && (s.sol === "herbe" || s.sol === "sable")) {
        for (const c of [-1, 1]) {
          poussiere.lancer({
            x: s.x - fx * 0.9 + fz * c * cote, y: s.y + 0.08, z: s.z - fz * 0.9 - fx * c * cote,
            vx: -fx * 0.8, vz: -fz * 0.8, vy: 0.6, vie: 0.8, taille: 0.8 + Math.random(), echelle: nuageK,
          });
        }
      }
      if (!s.enLair && Math.abs(s.glisse ?? 0) > 0.16 && (s.sol === "piste" || s.sol === "route")) {
        for (const c of [-1, 1]) {
          fumee.lancer({
            x: s.x - fx * 0.8 + fz * c * cote, y: s.y + 0.1, z: s.z - fz * 0.8 - fx * c * cote,
            vx: (Math.random() - 0.5) * 0.6, vz: (Math.random() - 0.5) * 0.6, vy: 0.5, vie: 0.9, taille: 0.8 + Math.random() * 0.6, echelle: nuageK,
          });
        }
      }
      if (s.frotte) {
        for (let k = 0; k < 4; k++) {
          const c = Math.random() < 0.5 ? -1 : 1;
          etincelles.lancer({
            x: s.x + fz * c * (cote + 0.1), y: s.y + 0.25, z: s.z - fx * c * (cote + 0.1),
            vx: -fx * 4 + (Math.random() - 0.5) * 3, vz: -fz * 4 + (Math.random() - 0.5) * 3, vy: 1.5 + Math.random() * 2,
            vie: 0.35, taille: 1, echelle: (k) => 1 - k,
          });
        }
      }
      // Flammes bleues au boost, orange au turbo.
      flammes.mesh.material.color.setHex(s.booste ? 0x5ec8ff : 0xffa21f);
      if (s.turbo > 0 || s.booste) {
        // Des pots d'échappement du modèle (deux, derrière, par défaut).
        const pots = u.flammes ?? [{ x: -0.2, y: 0.22, z: -(u.longueur / 2 + 0.1) }, { x: 0.2, y: 0.22, z: -(u.longueur / 2 + 0.1) }];
        const leve = (s.cabre ?? 0) * 0.3;
        for (const q of pots) {
          flammes.lancer({
            x: s.x + fz * q.x + fx * q.z, y: s.y + q.y + leve, z: s.z - fx * q.x + fz * q.z,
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
      (u.traces ?? [-(u.largeur / 2 - 0.05), u.largeur / 2 - 0.05]).forEach((ecart, i) => {
        const x = s.x - fx * u.essieu + fz * ecart;
        const z = s.z - fz * u.essieu - fx * ecart;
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
