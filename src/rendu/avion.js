// L'avion : un petit monoplan à hélice, rouge et blanc (pas un modèle réel),
// un pilote casqué sous la verrière, des feux de navigation la nuit. Et le
// vol : la caméra qui suit, la fumée du crash, le parachutiste. Les règles
// sont dans core/avion.js ; ici, on affiche.

import * as THREE from "three";
import { creerLignesVitesse } from "./vitesse.js";
import { hauteurSol } from "../core/geographie.js";
import { nouvelAvion, pasAvion } from "../core/avion.js";
import { solSous } from "../core/parachute.js";
import { creerParticules } from "./jetski.js";
import { construireParachutiste } from "./parachute.js";
import { refleter } from "./reflets.js";

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...extra });
// Les roues touchent le sol à y = 0 ; le fuselage est centré à cette hauteur.
export const AXE_AVION = 1.05;

// Le nez vers +z, l'aile gauche (du pilote) vers +x.
export function construireAvion() {
  const g = new THREE.Group();
  const rouge = refleter(mat(0xd8392f, { roughness: 0.3, metalness: 0.15 }), 0.9);
  const blanc = refleter(mat(0xf6f4ee, { roughness: 0.35 }), 0.6);
  const gris = refleter(mat(0xc9ccd1, { roughness: 0.25, metalness: 0.8 }), 1.1);
  const noir = mat(0x1d2025, { roughness: 0.8 });
  const verre = refleter(mat(0x9fd4ee, { roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.45 }), 1.2);

  // Le fuselage : un profil tourné, rond devant, effilé vers la queue.
  const profil = [[0, -2.15], [0.12, -2.1], [0.22, -1.4], [0.36, -0.4], [0.44, 0.5], [0.45, 1.2], [0.42, 1.75], [0, 1.78]]
    .map(([r, z]) => new THREE.Vector2(r, z));
  const geoFuselage = new THREE.LatheGeometry(profil, 18).rotateX(Math.PI / 2);
  geoFuselage.scale(1, 0.92, 1);
  const fuselage = new THREE.Mesh(geoFuselage, rouge);
  // Une bande blanche autour du fuselage, et le capot moteur gris.
  const bande = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.37, 0.28, 18).rotateX(Math.PI / 2), blanc);
  bande.position.z = -0.55;
  bande.scale.set(1.02, 0.94, 1);
  const capot = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.44, 0.5, 18).rotateX(Math.PI / 2), gris);
  capot.position.z = 1.55;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 14).rotateX(Math.PI / 2), rouge);
  cone.position.z = 1.98;
  g.add(fuselage, bande, capot, cone);

  // L'hélice : deux pales, et un disque flou quand elle tourne vite.
  const helice = new THREE.Group();
  helice.position.z = 1.86;
  for (const s of [-1, 1]) {
    const pale = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.85, 0.04), noir);
    pale.position.y = s * 0.45;
    pale.rotation.y = s * 0.25;
    helice.add(pale);
  }
  const flou = new THREE.Mesh(
    new THREE.CircleGeometry(0.92, 24),
    new THREE.MeshBasicMaterial({ color: 0x2a2d33, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
  );
  flou.position.z = 1.87;
  g.add(helice, flou);

  // Les ailes, basses, un peu relevées vers les bouts, blanches à bouts rouges.
  const ailes = [];
  for (const s of [-1, 1]) {
    const aile = new THREE.Group();
    aile.position.set(s * 0.3, -0.28, 0.35);
    aile.rotation.z = s * 0.07;
    const plan = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.09, 1.05), blanc);
    plan.position.x = s * 1.45;
    const bout = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 1.06), rouge);
    bout.position.x = s * 2.68;
    aile.add(plan, bout);
    g.add(aile);
    ailes.push(aile);
  }
  // L'empennage : le plan horizontal et la dérive rouge.
  const stab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.06, 0.55), blanc);
  stab.position.set(0, 0.05, -1.85);
  const formeDerive = new THREE.Shape();
  formeDerive.moveTo(0, 0);
  formeDerive.lineTo(0.75, 0);
  formeDerive.lineTo(0.55, 0.8);
  formeDerive.lineTo(0.15, 0.8);
  formeDerive.closePath();
  const derive = new THREE.Mesh(new THREE.ExtrudeGeometry(formeDerive, { depth: 0.06, bevelEnabled: false }), rouge);
  derive.rotation.y = Math.PI / 2;
  derive.position.set(0.03, 0.1, -1.4);
  g.add(stab, derive);

  // La verrière et le pilote casqué.
  const verriere = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), verre);
  verriere.scale.set(0.95, 0.9, 1.6);
  verriere.position.set(0, 0.32, 0.25);
  const casque = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), mat(0xf2c94c, { roughness: 0.4 }));
  casque.position.set(0, 0.5, 0.15);
  const visiere = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.06), noir);
  visiere.position.set(0, 0.52, 0.28);
  g.add(verriere, casque, visiere);

  // Le train : deux jambes sous les ailes, et la roulette de queue.
  const geoRoue = new THREE.CylinderGeometry(0.22, 0.22, 0.14, 14).rotateZ(Math.PI / 2);
  for (const s of [-1, 1]) {
    const jambe = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 0.1), gris);
    jambe.position.set(s * 0.78, -0.55, 0.6);
    jambe.rotation.z = -s * 0.25;
    const roue = new THREE.Mesh(geoRoue, noir);
    roue.position.set(s * 0.86, -AXE_AVION + 0.22, 0.6);
    const carenage = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), rouge);
    carenage.scale.set(0.6, 0.75, 1.5);
    carenage.position.set(s * 0.86, -AXE_AVION + 0.34, 0.6);
    g.add(jambe, roue, carenage);
  }
  const roulette = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10).rotateZ(Math.PI / 2), noir);
  roulette.position.set(0, -AXE_AVION + 0.09, -1.95);
  const bequille = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.85, 0.06), gris);
  bequille.position.set(0, -0.55, -1.95);
  g.add(roulette, bequille);

  // Les feux : rouge à gauche, vert à droite, blanc à la queue ; un flash
  // blanc qui clignote sous le ventre.
  const feux = [];
  for (const [x, couleur] of [[3.1, 0xff2a1f], [-3.1, 0x2aff5a]]) {
    const m = new THREE.MeshStandardMaterial({ color: couleur, emissive: couleur, emissiveIntensity: 0.3 });
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), m);
    f.position.set(x, -0.08, 0.35);
    g.add(f);
    feux.push(m);
  }
  const queue = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.3 });
  const feuQueue = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), queue);
  feuQueue.position.set(0, 0.95, -1.5);
  g.add(feuQueue);
  feux.push(queue);
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  flash.position.set(0, -0.42, -0.6);
  g.add(flash);

  g.traverse((o) => {
    if (o.isMesh && o !== flou) o.castShadow = true;
  });
  // `allumer(nuit, t)` : les feux de nuit et le flash. `tourner(vitesse, dt)` : l'hélice.
  const allumer = (nuit, t) => {
    for (const m of feux) m.emissiveIntensity = 0.3 + nuit * 3;
    flash.visible = nuit > 0.3 && t % 1.2 < 0.08;
  };
  const tourner = (vitesse, dt) => {
    helice.rotation.z += vitesse * dt;
    const k = Math.min(1, Math.max(0, (vitesse - 12) / 25));
    flou.material.opacity = 0.18 * k;
    for (const p of helice.children) p.visible = k < 0.9;
  };
  allumer(0, 1);
  g.userData = { allumer, tourner, ailes };
  return g;
}

// ------------------------------------------------------------------ vol --

const nuageK = (k) => (0.4 + k) * (1 - k);

export function creerVol(scene) {
  const groupe = new THREE.Group();
  groupe.visible = false;
  scene.add(groupe);

  const corps = new THREE.Group(); // tourne autour du centre du fuselage
  corps.rotation.order = "YXZ";
  const avion = construireAvion();
  corps.add(avion);
  groupe.add(corps);

  const ombre = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 4.4),
    new THREE.MeshBasicMaterial({ color: 0x1b2420, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  ombre.rotation.x = -Math.PI / 2;
  groupe.add(ombre);

  const fumee = creerParticules(
    80,
    new THREE.IcosahedronGeometry(0.35, 0),
    new THREE.MeshBasicMaterial({ color: 0x55575c, transparent: true, opacity: 0.6, depthWrite: false }),
  );
  const flammes = creerParticules(30, new THREE.IcosahedronGeometry(0.25, 0), new THREE.MeshBasicMaterial({ color: 0xffa21f }));
  // Les traînées blanches au bout des ailes, au boost.
  const trainees = creerParticules(
    80,
    new THREE.IcosahedronGeometry(0.09, 0),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }),
  );
  const poussiere = creerParticules(
    40,
    new THREE.IcosahedronGeometry(0.15, 0),
    new THREE.MeshBasicMaterial({ color: 0xd9c9a3, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  groupe.add(fumee.mesh, flammes.mesh, trainees.mesh, poussiere.mesh);
  const lignes = creerLignesVitesse();
  groupe.add(lignes.mesh);

  const parachutiste = construireParachutiste(0xd23b32);
  parachutiste.visible = false;
  groupe.add(parachutiste);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 700);
  const vise = new THREE.Vector3();
  const but = new THREE.Vector3();
  let fovBase = 62;
  let capCamera = 0;
  let hauteurCam = 0;
  let s = null;
  let minuterie = 0;

  function cadrer(dt) {
    const k = (v) => (dt === null ? 1 : Math.min(1, dt * v));
    const p = s.parachute;
    if (p) {
      // En parachute : derrière et au-dessus, le regard plongeant devant.
      capCamera += Math.atan2(Math.sin(p.cap - capCamera), Math.cos(p.cap - capCamera)) * k(2);
      hauteurCam += (p.y - hauteurCam) * k(p.ouvert ? 3 : 6);
      const fx = Math.sin(capCamera);
      const fz = Math.cos(capCamera);
      but.set(p.x - fx * 11, hauteurCam + (p.ouvert ? 5.5 : 2), p.z - fz * 11);
      vise.set(p.x + fx * 10, p.ouvert ? p.y - 4 : p.y, p.z + fz * 10);
      camera.up.set(0, 1, 0);
    } else {
      // Derrière l'avion, un peu au-dessus ; elle suit le virage avec retard
      // et penche un peu avec lui.
      capCamera += Math.atan2(Math.sin(s.cap - capCamera), Math.cos(s.cap - capCamera)) * k(2.2);
      hauteurCam += (s.y - hauteurCam) * k(3);
      const fx = Math.sin(capCamera);
      const fz = Math.cos(capCamera);
      const recul = 9 + Math.max(0, s.v - 20) * 0.12;
      but.set(s.x - fx * recul, hauteurCam + AXE_AVION + 2.6, s.z - fz * recul);
      vise.set(s.x + fx * 8, s.y + AXE_AVION + 0.6 + s.vy * 0.25, s.z + fz * 8);
      const penche = s.roulis * 0.35;
      camera.up.set(-Math.cos(capCamera) * penche, 1, Math.sin(capCamera) * penche).normalize();
    }
    // Jamais sous le sol (ni sous l'eau).
    but.y = Math.max(but.y, solSous(but.x, but.z) + 0.8);
    if (dt === null) camera.position.copy(but);
    else camera.position.lerp(but, k(p ? 3 : 5));
    camera.lookAt(vise);
    const fov = fovBase + (s.booste ? 10 : 0) + Math.max(0, s.v - 20) * 0.3;
    camera.fov += (fov - camera.fov) * k(2);
    camera.updateProjectionMatrix();
  }

  function demarrer(depart) {
    s = nouvelAvion(depart);
    capCamera = s.cap;
    hauteurCam = s.y;
    avion.visible = true;
    parachutiste.visible = false;
    fumee.vider();
    flammes.vider();
    trainees.vider();
    poussiere.vider();
    groupe.visible = true;
    cadrer(null);
  }

  function arreter() {
    const bilan = s ? { poses: s.poses, plusLong: s.plusLong } : null;
    s = null;
    groupe.visible = false;
    return bilan;
  }

  function animer(dt, t, entrees, nuit, obstacles) {
    if (!s) return [];
    const r = pasAvion(s, entrees, dt, obstacles);
    s = r.etat;
    for (const ev of r.evenements) {
      if (ev.type === "crash") {
        // Un nuage de fumée et des flammes, l'avion disparaît.
        avion.visible = false;
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2;
          fumee.lancer({
            x: s.x, y: s.y + 0.8, z: s.z, vx: Math.cos(a) * 2.5, vz: Math.sin(a) * 2.5, vy: 1 + Math.random() * 2,
            vie: 1.6 + Math.random(), taille: 1.2 + Math.random() * 1.5, echelle: nuageK,
          });
        }
        for (let k = 0; k < 14; k++) {
          flammes.lancer({
            x: s.x, y: s.y + 0.6, z: s.z, vx: (Math.random() - 0.5) * 3, vz: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 2,
            vie: 0.6, taille: 1.4, echelle: (q) => 1 - q,
          });
        }
      }
      if (ev.type === "pose") {
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          poussiere.lancer({
            x: s.x + Math.cos(a) * 0.8, y: s.y + 0.1, z: s.z + Math.sin(a) * 0.8,
            vx: Math.cos(a) * 2, vz: Math.sin(a) * 2, vy: 0.8, vie: 0.8, taille: 1 + Math.random(), echelle: nuageK,
          });
        }
      }
    }

    const p = s.parachute;
    parachutiste.visible = !!p;
    // L'avion vide pique vers le sol ; tombé à l'eau, il coule.
    const ep = p && s.epave;
    if (ep) {
      const coule = ep.eau ? Math.min(3, (corps.userData.coule = (corps.userData.coule ?? 0) + dt)) : 0;
      corps.visible = coule < 3;
      corps.position.set(ep.x, ep.y + AXE_AVION - coule, ep.z);
      corps.rotation.y = ep.cap;
      if (!ep.pose) corps.rotation.x = Math.min(0.9, Math.atan2(-ep.vy, Math.max(1, ep.v)));
    } else {
      corps.visible = true;
      corps.userData.coule = 0;
    }
    if (p) {
      parachutiste.position.set(p.x, p.y, p.z);
      parachutiste.rotation.y = p.cap;
      const sens = (entrees.droite ? 1 : 0) - (entrees.gauche ? 1 : 0);
      parachutiste.rotation.z += ((p.ouvert ? sens * 0.25 : 0) + Math.sin(t * 1.7) * 0.04 - parachutiste.rotation.z) * Math.min(1, dt * 3);
      parachutiste.rotation.x = p.ouvert ? 0 : Math.sin(p.t * 9) * 0.5;
      parachutiste.userData.ouvrir(p.ouvert ? (p.pique > 0 ? 0.55 : p.ouverture) : 0);
      const solP = solSous(p.x, p.z);
      ombre.position.set(p.x, solP + 0.05, p.z);
      ombre.scale.setScalar(0.4);
      ombre.material.opacity = 0.25 / (1 + (p.y - solP) * 0.06);
    } else {
      corps.position.set(s.x, s.y + AXE_AVION, s.z);
      corps.rotation.y = s.cap;
      corps.rotation.x = -s.tangage;
      corps.rotation.z = s.roulis;
      avion.userData.tourner(8 + s.v * 2.2, dt);
      avion.userData.allumer(nuit, t);
      const sol = solSous(s.x, s.z);
      const hauteur = Math.max(0, s.y - sol);
      ombre.position.set(s.x, sol + 0.04, s.z);
      ombre.rotation.z = s.cap;
      ombre.scale.setScalar(1 / (1 + hauteur * 0.04));
      ombre.material.opacity = 0.3 / (1 + hauteur * 0.08);
    }

    // Les traînées au boost, la poussière en roulant sur l'herbe.
    minuterie -= dt;
    if (minuterie <= 0 && !p) {
      minuterie = 0.04;
      const fx = Math.sin(s.cap);
      const fz = Math.cos(s.cap);
      if (s.booste && s.phase === "vol") {
        for (const c of [-1, 1]) {
          trainees.lancer({
            x: s.x - fz * c * 3.1, y: s.y + AXE_AVION - 0.08 - c * Math.sin(s.roulis) * 3.1, z: s.z + fx * c * 3.1,
            vie: 0.9, taille: 1, echelle: (q) => 1 - q,
          });
        }
      }
      if (s.phase === "sol" && s.v > 4 && hauteurSol(s.x, s.z) > -0.1) {
        for (const c of [-1, 1]) {
          poussiere.lancer({
            x: s.x - fx * 1.5 + fz * c * 0.8, y: s.y + 0.1, z: s.z - fz * 1.5 - fx * c * 0.8,
            vx: -fx * 1.5, vz: -fz * 1.5, vy: 0.5, vie: 0.6, taille: 0.8 + Math.random() * 0.5, echelle: nuageK,
          });
        }
      }
    }
    const bouger = (q, d) => {
      q.x += q.vx * d;
      q.y += q.vy * d;
      q.z += q.vz * d;
    };
    fumee.animer(dt, (q, d) => {
      q.vx *= 1 - d;
      q.vz *= 1 - d;
      bouger(q, d);
    });
    flammes.animer(dt, bouger);
    trainees.animer(dt, () => {});
    poussiere.animer(dt, bouger);

    cadrer(dt);
    // Le vent file autour de l'écran en vol rapide, surtout au boost.
    const vent = s.phase === "vol" && !s.parachute ? Math.max(0, Math.min(1, (s.v - 22) / 10)) * 0.4 + (s.booste ? 0.5 : 0) : 0;
    lignes.animer(dt, camera, Math.min(1, vent), s.v);
    return r.evenements;
  }

  function redimensionner(l, h) {
    camera.aspect = l / h;
    fovBase = camera.aspect < 0.8 ? 74 : 62;
    camera.fov = fovBase;
    camera.updateProjectionMatrix();
  }

  return { camera, demarrer, arreter, animer, redimensionner, etat: () => s };
}
