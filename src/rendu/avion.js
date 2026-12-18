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
import { creerCombat } from "./combat.js";
import { armerVol, axeAvion, centreAvion, dansLeViseur, enVolLibre, nouveauCombatVol, pasTirsVol, ajouterTirVol, retirerTirVol } from "../core/combatVol.js";

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...extra });
// Les roues touchent le sol à y = 0 ; le fuselage est centré à cette hauteur.
export const AXE_AVION = 1.05;

// Un profil d'aile (corde le long de z, épaisseur en y), bord d'attaque rond.
function profilAile(corde, epaisseur) {
  const f = new THREE.Shape();
  const c = corde;
  const e = epaisseur;
  f.moveTo(-c / 2, 0);
  f.bezierCurveTo(-c / 2 + c * 0.25, e * 0.2, c * 0.25, e * 0.55, c / 2 - c * 0.12, e * 0.5);
  f.quadraticCurveTo(c / 2, e * 0.45, c / 2, 0);
  f.quadraticCurveTo(c / 2, -e * 0.4, c / 2 - c * 0.12, -e * 0.42);
  f.bezierCurveTo(c * 0.25, -e * 0.45, -c / 2 + c * 0.25, -e * 0.12, -c / 2, 0);
  return f;
}

// Une aile effilée : le profil extrudé sur l'envergure (vers +x), la corde
// et l'épaisseur diminuant vers le bout, le bord d'attaque en flèche légère.
function aileEffilee(envergure, cordeRacine, cordeBout, epaisseur, fleche = 0.1) {
  const geo = new THREE.ExtrudeGeometry(profilAile(1, 1), { depth: envergure, bevelEnabled: false, steps: 6, curveSegments: 8 });
  // Le profil est dans (x, y) : x deviendra z (la corde), z deviendra x (l'envergure).
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getZ(i) / envergure;
    const corde = cordeRacine + (cordeBout - cordeRacine) * t;
    const ep = epaisseur * (1 - 0.45 * t);
    // bord de fuite fixe à l'arrière de la racine, flèche au bord d'attaque
    p.setXYZ(i, p.getZ(i), p.getY(i) * ep, -p.getX(i) * corde - fleche * t);
  }
  geo.computeVertexNormals();
  return geo;
}

function toileAvion(l, h, dessiner) {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  dessiner(c.getContext("2d"), l, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Le nez vers +z, l'aile gauche (du pilote) vers +x.
export function construireAvion() {
  const g = new THREE.Group();
  const rouge = refleter(mat(0xd8392f, { roughness: 0.26, metalness: 0.18 }), 1);
  const blanc = refleter(mat(0xf6f4ee, { roughness: 0.32 }), 0.7);
  const gris = refleter(mat(0xc9ccd1, { roughness: 0.22, metalness: 0.85 }), 1.2);
  const noir = mat(0x1d2025, { roughness: 0.8 });
  const bleuNuit = refleter(mat(0x1f3a63, { roughness: 0.3, metalness: 0.15 }), 0.8);
  const verre = refleter(mat(0x9fd4ee, { roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.42 }), 1.3);

  // Le fuselage : un profil tourné, rond devant, effilé vers la queue.
  const profil = [[0, -2.15], [0.1, -2.12], [0.2, -1.6], [0.3, -0.9], [0.4, -0.1], [0.45, 0.6], [0.455, 1.2], [0.43, 1.6], [0.4, 1.78], [0, 1.8]]
    .map(([r, z]) => new THREE.Vector2(r, z));
  const geoFuselage = new THREE.LatheGeometry(new THREE.SplineCurve(profil).getPoints(40), 32).rotateX(Math.PI / 2);
  geoFuselage.scale(1, 0.92, 1);
  const fuselage = new THREE.Mesh(geoFuselage, rouge);
  // Une bande bleu nuit et un liseré blanc le long des flancs (un ruban
  // posé sur le fuselage, du capot à la queue), et l'immatriculation.
  const flancs = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(profil.map((v) => new THREE.Vector2(v.x * 1.012, v.y))).getPoints(40), 32, Math.PI * 0.39, Math.PI * 0.22).rotateX(Math.PI / 2), bleuNuit);
  flancs.scale.set(1, 0.92, 1);
  const flancs2 = flancs.clone();
  flancs2.rotation.z = Math.PI;
  flancs2.scale.set(1, 0.92, 1);
  for (const m of [flancs, flancs2]) m.geometry = m.geometry.clone();
  g.add(fuselage, flancs, flancs2);
  const immat = new THREE.MeshStandardMaterial({
    map: toileAvion(256, 64, (c, l, h) => {
      c.font = "bold 44px system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = "#ffffff";
      c.fillText("MG-01", l / 2, h / 2 + 2);
    }),
    transparent: true, roughness: 0.4, side: THREE.DoubleSide,
  });
  for (const sx of [-1, 1]) {
    const texte = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2), immat);
    texte.position.set(sx * 0.355, 0.1, -1.05);
    texte.rotation.y = sx * Math.PI / 2;
    g.add(texte);
  }
  // Le capot moteur chromé, ses échappements, et la casserole rouge.
  const capot = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.45, 0.5, 32, 1, true).rotateX(Math.PI / 2), gris);
  capot.position.z = 1.55;
  const levre = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.03, 8, 32), gris);
  levre.position.z = 1.8;
  const cone = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.17, 0), new THREE.Vector2(0.15, 0.12), new THREE.Vector2(0.09, 0.27), new THREE.Vector2(0, 0.36)], 20).rotateX(Math.PI / 2), rouge);
  cone.position.z = 1.84;
  g.add(capot, levre, cone);
  for (const sx of [-1, 1]) {
    for (const k of [0, 1]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.16, 8).rotateX(Math.PI / 2 - 0.4), noir);
      pot.position.set(sx * 0.42, -0.12 - k * 0.1, 1.38);
      g.add(pot);
    }
  }
  // Une bande blanche autour du fuselage, derrière la verrière.
  const bande = new THREE.Mesh(new THREE.CylinderGeometry(0.405, 0.375, 0.22, 32, 1, true).rotateX(Math.PI / 2), blanc);
  bande.position.z = -0.5;
  bande.scale.set(1.02, 0.94, 1);
  g.add(bande);

  // L'hélice : deux pales vrillées et effilées, et un disque flou quand elle tourne vite.
  const helice = new THREE.Group();
  helice.position.z = 1.88;
  const formePale = new THREE.Shape();
  formePale.moveTo(-0.05, 0.08);
  formePale.quadraticCurveTo(-0.075, 0.45, -0.04, 0.86);
  formePale.quadraticCurveTo(0, 0.92, 0.04, 0.86);
  formePale.quadraticCurveTo(0.065, 0.45, 0.05, 0.08);
  formePale.closePath();
  const geoPale = new THREE.ExtrudeGeometry(formePale, { depth: 0.025, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1, curveSegments: 6 });
  geoPale.translate(0, 0, -0.0125);
  {
    const p = geoPale.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const a = 0.5 - y * 0.35; // vrillée : plus inclinée au pied
      const x = p.getX(i);
      const z = p.getZ(i);
      p.setXYZ(i, x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a));
    }
    geoPale.computeVertexNormals();
  }
  const boutPale = mat(0xf2c94c, { roughness: 0.5 });
  for (const s of [0, Math.PI]) {
    const pale = new THREE.Mesh(geoPale, noir);
    pale.rotation.z = s;
    const bout = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.07, 0.03), boutPale);
    bout.position.y = 0.83;
    pale.add(bout);
    helice.add(pale);
  }
  const flou = new THREE.Mesh(
    new THREE.CircleGeometry(0.92, 32),
    new THREE.MeshBasicMaterial({ color: 0x2a2d33, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
  );
  flou.position.z = 1.9;
  g.add(helice, flou);

  // Les ailes, basses, profilées et effilées, un peu relevées vers les bouts,
  // blanches à bouts rouges, ailerons dessinés.
  const ailes = [];
  const geoAile = aileEffilee(2.9, 1.15, 0.75, 0.16, 0.12);
  const geoBout = new THREE.SphereGeometry(0.5, 14, 8);
  for (const s of [-1, 1]) {
    const aile = new THREE.Group();
    aile.position.set(s * 0.3, -0.28, 0.35 + 0.57);
    aile.rotation.z = s * 0.07;
    const plan = new THREE.Mesh(geoAile, blanc);
    plan.scale.x = s;
    if (s < 0) plan.material = blanc.clone(), (plan.material.side = THREE.DoubleSide);
    const bout = new THREE.Mesh(geoBout, rouge);
    bout.scale.set(0.22, 0.09, 0.74);
    bout.position.set(s * 2.9, 0, -0.12);
    // L'aileron : un trait gris le long du bord de fuite, vers le bout.
    const aileron = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.01, 0.13), gris);
    aileron.position.set(s * 1.95, 0.03, -0.42);
    const bandeRouge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.01, 0.62), rouge);
    bandeRouge.position.set(s * 2.5, 0.035, -0.12);
    aile.add(plan, bout, aileron, bandeRouge);
    g.add(aile);
    ailes.push(aile);
  }
  // L'empennage : le plan horizontal effilé et la dérive rouge arrondie.
  for (const s of [-1, 1]) {
    const stab = new THREE.Mesh(aileEffilee(1.05, 0.6, 0.38, 0.07, 0.08), blanc);
    stab.scale.x = s;
    if (s < 0) stab.material = blanc.clone(), (stab.material.side = THREE.DoubleSide);
    stab.position.set(0, 0.05, -1.55);
    g.add(stab);
  }
  const formeDerive = new THREE.Shape();
  formeDerive.moveTo(0, 0);
  formeDerive.lineTo(0.85, 0);
  formeDerive.quadraticCurveTo(0.5, 0.35, 0.42, 0.82);
  formeDerive.quadraticCurveTo(0.3, 0.92, 0.12, 0.84);
  formeDerive.quadraticCurveTo(0.05, 0.4, 0, 0);
  const derive = new THREE.Mesh(new THREE.ExtrudeGeometry(formeDerive, { depth: 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 10 }), rouge);
  derive.rotation.y = Math.PI / 2;
  derive.position.set(0.02, 0.12, -1.3);
  // Une étoile blanche (le logo de l'île) sur la dérive, des deux côtés.
  const etoile = new THREE.MeshStandardMaterial({
    map: toileAvion(64, 64, (c) => {
      c.fillStyle = "#fff";
      c.beginPath();
      for (let k = 0; k < 10; k++) {
        const r = k % 2 ? 12 : 28;
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        c.lineTo(32 + Math.cos(a) * r, 34 + Math.sin(a) * r);
      }
      c.fill();
    }),
    transparent: true, roughness: 0.4, side: THREE.DoubleSide,
  });
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), etoile);
    e.position.set(sx * 0.065, 0.5, -1.72);
    e.rotation.y = sx * Math.PI / 2;
    g.add(e);
  }
  g.add(derive);

  // La verrière (cadre chromé) et le pilote casqué.
  const verriere = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), verre);
  verriere.scale.set(0.95, 0.9, 1.6);
  verriere.position.set(0, 0.32, 0.25);
  const cadre = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 6, 24, Math.PI), gris);
  cadre.scale.set(0.95, 0.9, 1);
  cadre.position.set(0, 0.32, 0.3);
  const cadreLong = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.018, 6, 24, Math.PI), gris);
  cadreLong.rotation.y = Math.PI / 2;
  cadreLong.scale.set(1.6, 0.9, 1);
  cadreLong.position.set(0, 0.32, 0.25);
  const casque = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), mat(0xf2c94c, { roughness: 0.35 }));
  casque.position.set(0, 0.5, 0.15);
  const visiere = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.06), noir);
  visiere.position.set(0, 0.52, 0.28);
  g.add(verriere, cadre, cadreLong, casque, visiere);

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

// Repeindre la carlingue (rouge à l'origine) d'une autre couleur.
export function teindreAvion(avion, couleur) {
  const faits = new Map();
  avion.traverse((o) => {
    if (!o.isMesh || !o.material?.color || o.material.color.getHex() !== 0xd8392f) return;
    if (!faits.has(o.material)) {
      const m = o.material.clone();
      m.color.set(couleur);
      faits.set(o.material, m);
    }
    o.material = faits.get(o.material);
  });
  return avion;
}

// Le nom d'un ami, au-dessus de son avion.
function etiquetteNom(texte, couleur) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const x = c.getContext("2d");
  x.font = "bold 34px system-ui, sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillStyle = "rgba(5,7,15,0.7)";
  const w = Math.min(252, x.measureText(texte).width + 28);
  x.fillRect((256 - w) / 2, 8, w, 48);
  x.fillStyle = couleur;
  x.fillText(texte, 128, 33);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
  s.scale.set(4.8, 1.2, 1);
  return s;
}

const versAngle = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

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

  // Le vol libre partagé, après la course : les avions des amis (un nom
  // au-dessus), les missiles, les rafales, les explosions.
  const effets = creerCombat(scene);
  const autres = new Map(); // id → { groupe, corps, para, nom, cible, age, rafale }
  let combat = null;
  let idMoi = "moi";
  let rafale = 0;
  const missiles = new Map(); // pid → Group
  const groupeTirs = new THREE.Group();
  groupe.add(groupeTirs);

  function nouvelAutre(id, nom, couleur) {
    const g = new THREE.Group();
    const c = new THREE.Group();
    c.rotation.order = "YXZ";
    const a = teindreAvion(construireAvion(), couleur);
    c.add(a);
    const para = construireParachutiste(new THREE.Color(couleur).getHex());
    para.visible = false;
    const etiquette = etiquetteNom(nom, couleur);
    g.add(c, para, etiquette);
    groupe.add(g);
    return { id, groupe: g, corps: c, avion: a, para, etiquette, cible: null, age: 0, rafale: 0, premier: true };
  }

  // `liste` : [{ id, nom, couleur, x, y, z, cap, tangage, roulis, v, phase, tire, para }]
  function majAutres(liste) {
    const vus = new Set();
    for (const o of liste) {
      vus.add(o.id);
      let a = autres.get(o.id);
      if (!a) {
        a = nouvelAutre(o.id, o.nom ?? "?", o.couleur ?? "#ffffff");
        autres.set(o.id, a);
      }
      if (!a.cible || o.x !== a.cible.x || o.z !== a.cible.z || o.y !== a.cible.y) a.age = 0;
      a.cible = o;
    }
    for (const [id, a] of autres) {
      if (vus.has(id)) continue;
      groupe.remove(a.groupe);
      autres.delete(id);
    }
  }

  function animerAutres(dt) {
    for (const a of autres.values()) {
      const o = a.cible;
      a.age = Math.min(0.4, a.age + dt);
      const p = o.para;
      a.para.visible = !!p;
      a.corps.visible = !p;
      if (p) {
        a.para.position.set(p.x, p.y, p.z);
        a.para.rotation.y = p.cap;
        a.para.userData.ouvrir(p.ouvert ? 1 : 0);
        a.etiquette.position.set(p.x, p.y + 4.5, p.z);
        a.premier = true;
        continue;
      }
      // Entre deux nouvelles (8 par seconde), il file droit devant.
      const f = axeAvion(o);
      const v = o.phase === "vol" || o.phase === "sol" ? o.v ?? 0 : 0;
      const x = o.x + f.x * v * a.age;
      const y = o.y + f.y * v * a.age;
      const z = o.z + f.z * v * a.age;
      const k = a.premier ? 1 : Math.min(1, dt * 10);
      a.premier = false;
      const c = a.corps;
      c.position.x += (x - c.position.x) * k;
      c.position.y += (y + AXE_AVION - c.position.y) * k;
      c.position.z += (z - c.position.z) * k;
      c.rotation.y = versAngle(c.rotation.y, o.cap, k);
      c.rotation.x += (-(o.tangage ?? 0) - c.rotation.x) * k;
      c.rotation.z += ((o.roulis ?? 0) - c.rotation.z) * k;
      a.avion.userData.tourner(8 + v * 2.2, dt);
      a.etiquette.position.set(c.position.x, c.position.y + 2.6, c.position.z);
      // Ses rafales : des balles traçantes droit devant lui.
      a.rafale -= dt;
      if (o.tire && o.phase === "vol" && a.rafale <= 0) {
        a.rafale = 0.06;
        const d = { x: c.position.x, y: c.position.y, z: c.position.z };
        effets.mitrailler(d, { x: d.x + f.x * 80, y: d.y + f.y * 80, z: d.z + f.z * 80 });
      }
    }
  }

  // Notre carlingue aux couleurs du joueur (en course entre amis) ; null : rouge.
  const carlingues = [];
  avion.traverse((o) => {
    if (o.isMesh && o.material?.color?.getHex() === 0xd8392f) carlingues.push({ o, origine: o.material });
  });
  const teintes = new Map();
  function teinter(couleur = null) {
    for (const c of carlingues) {
      if (!couleur) {
        c.o.material = c.origine;
        continue;
      }
      const cle = `${couleur}:${c.origine.uuid}`;
      if (!teintes.has(cle)) {
        const m = c.origine.clone();
        m.color.set(couleur);
        teintes.set(cle, m);
      }
      c.o.material = teintes.get(cle);
    }
  }

  // Les armes, en vol libre (`actif`), pour notre avion `id`.
  function armer(actif, id = "moi") {
    combat = actif ? nouveauCombatVol() : null;
    idMoi = id;
    if (!actif) {
      for (const m of missiles.values()) groupeTirs.remove(m);
      missiles.clear();
      effets.vider();
      majAutres([]);
    }
  }
  function recevoirTir(tir) {
    if (combat) ajouterTirVol(combat, tir);
  }
  // Un ami abattu (par n'importe qui) : son avion explose.
  function abattuAutre(id, pid) {
    if (combat && pid) retirerTirVol(combat, pid);
    const a = autres.get(id);
    if (a && a.corps.visible) effets.exploser(a.corps.position.x, a.corps.position.y, a.corps.position.z, 1.4);
  }

  function animerTirs(dt, t) {
    const vus = new Set();
    for (const p of combat?.proj ?? []) {
      vus.add(p.pid);
      let m = missiles.get(p.pid);
      if (!m) {
        m = effets.modeleTir("missile");
        m.scale.setScalar(1.6);
        missiles.set(p.pid, m);
        groupeTirs.add(m);
      }
      m.position.set(p.x, p.y, p.z);
      m.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      if (Math.random() < 0.7) fumee.lancer({ x: p.x, y: p.y, z: p.z, vy: 0.3, vie: 0.7, taille: 0.8, echelle: nuageK });
    }
    for (const [pid, m] of missiles) {
      if (vus.has(pid)) continue;
      groupeTirs.remove(m);
      missiles.delete(pid);
    }
    effets.animer(dt, t, null, true, null);
  }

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
    armer(false);
    teinter(null);
    return bilan;
  }

  function animer(dt, t, entrees, nuit, obstacles) {
    if (!s) return [];
    // Les armes du vol libre : le missile au bouton, les mitrailleuses seules.
    const evCombat = [];
    if (combat) {
      const vus = [...autres.values()].filter((a) => a.cible && !a.cible.para).map((a) => ({ ...a.cible, id: a.id }));
      const r1 = armerVol(combat, s, idMoi, vus, dt, !!entrees.arme);
      const tous = [...r1.ev, ...pasTirsVol(combat, s, idMoi, dt)];
      let abattu = false;
      for (const ev of tous) {
        if (ev.type === "abattu") {
          if (abattu) continue;
          abattu = true;
          effets.exploser(s.x, s.y + AXE_AVION, s.z, 1.4);
        }
        if (ev.type === "boum") effets.exploser(ev.x, ev.y, ev.z, 1.1);
        evCombat.push({ ...ev, type: `vol-${ev.type}`, tir: ev.type === "tir" ? r1.tir : undefined });
      }
      if (abattu) entrees = { ...entrees, abattu: true };
      // Nos rafales, vers celui qu'on a dans le nez.
      rafale -= dt;
      if (combat.tire && rafale <= 0) {
        rafale = 0.06;
        const vise = vus.find((o) => enVolLibre(o) && dansLeViseur(s, o));
        const cible = vise ? centreAvion(vise) : null;
        const p = centreAvion(s);
        const f = axeAvion(s);
        effets.mitrailler(p, cible ?? { x: p.x + f.x * 80, y: p.y + f.y * 80, z: p.z + f.z * 80 });
      }
    }
    const r = pasAvion(s, entrees, dt, obstacles);
    s = r.etat;
    r.evenements.push(...evCombat);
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

    animerAutres(dt);
    animerTirs(dt, t);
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

  return {
    camera, demarrer, arreter, animer, redimensionner, etat: () => s,
    armer, teinter, majAutres, recevoirTir, abattuAutre, combat: () => combat,
  };
}
