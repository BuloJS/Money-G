// Les armes du circuit souterrain, à l'écran : les caisses d'armes (des
// caisses militaires qui tournent), les tirs (roquette, grenade, dynamite),
// les explosions, la trace du sniper. Les règles sont dans core/armes.js.

import * as THREE from "three";
import { CAISSES, caisseLibre, placeTir } from "../core/armes.js";
import { hauteurPiste, versMonde } from "../core/souterrain.js";
import { creerParticules } from "./jetski.js";

function toile(l, h, dessin) {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  dessin(c.getContext("2d"), l, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function creerCombat(scene) {
  const groupe = new THREE.Group();
  scene.add(groupe);

  // Les caisses : bois kaki, bandes jaunes, une cible blanche.
  const face = toile(128, 128, (c, l, h) => {
    c.fillStyle = "#56602f";
    c.fillRect(0, 0, l, h);
    c.fillStyle = "rgba(0,0,0,0.25)";
    for (let y = 0; y < h; y += 32) c.fillRect(0, y, l, 3);
    c.fillStyle = "#f2c230";
    c.fillRect(0, 0, l, 10);
    c.fillRect(0, h - 10, l, 10);
    c.strokeStyle = "#f4f1e4";
    c.lineWidth = 7;
    c.beginPath();
    c.arc(l / 2, h / 2, 26, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(l / 2, h / 2 - 40);
    c.lineTo(l / 2, h / 2 + 40);
    c.moveTo(l / 2 - 40, h / 2);
    c.lineTo(l / 2 + 40, h / 2);
    c.stroke();
  });
  const matCaisse = new THREE.MeshStandardMaterial({ map: face, roughness: 0.8, emissive: 0x2a2a10, emissiveMap: face, emissiveIntensity: 0.5 });
  const geoCaisse = new THREE.BoxGeometry(1.5, 1.5, 1.5);
  const halo = new THREE.MeshBasicMaterial({ color: 0xffc040, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending });
  const caisses = CAISSES.map((q) => {
    const m = new THREE.Mesh(geoCaisse, matCaisse);
    const p = versMonde(q.s, q.lat);
    m.position.set(p.x, (hauteurPiste(q.s, q.lat) ?? 0) + 1.3, p.z);
    m.userData.y0 = m.position.y;
    const h = new THREE.Mesh(new THREE.CircleGeometry(1.4, 20).rotateX(-Math.PI / 2), halo);
    h.position.y = -1.22;
    m.add(h);
    groupe.add(m);
    return m;
  });

  // Les tirs.
  const matMetal = new THREE.MeshStandardMaterial({ color: 0x4b5a3a, roughness: 0.5, metalness: 0.5 });
  const matOgive = new THREE.MeshStandardMaterial({ color: 0xb03a2a, roughness: 0.5 });
  const matRouge = new THREE.MeshBasicMaterial({ color: 0xff3020 });
  function modeleTir(arme) {
    const g = new THREE.Group();
    if (arme === "bazooka") {
      const corps = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.1, 10).rotateX(Math.PI / 2), matMetal);
      const ogive = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.4, 10).rotateX(Math.PI / 2), matOgive);
      ogive.position.z = 0.75;
      const feu = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb040 }));
      feu.position.z = -0.65;
      g.add(corps, ogive, feu);
    } else if (arme === "missile") {
      // Le missile de l'avion : blanc, nez rouge, quatre ailettes, une flamme.
      const blanc = new THREE.MeshStandardMaterial({ color: 0xeef0f2, roughness: 0.35, metalness: 0.3 });
      const corps = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.8, 10).rotateX(Math.PI / 2), blanc);
      const ogive = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 10).rotateX(Math.PI / 2), matOgive);
      ogive.position.z = 1.17;
      g.add(corps, ogive);
      for (let k = 0; k < 4; k++) {
        const aileron = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.45), matOgive);
        aileron.position.z = -0.7;
        aileron.rotation.z = (k * Math.PI) / 2;
        aileron.translateY(0.3);
        g.add(aileron);
      }
      const feu = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc060 }));
      feu.scale.z = 1.8;
      feu.position.z = -1.2;
      g.add(feu);
    } else if (arme === "grenade") {
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), matMetal));
      const tete = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.18, 8), new THREE.MeshStandardMaterial({ color: 0x999999, metalness: 0.7 }));
      tete.position.y = 0.3;
      g.add(tete);
    } else if (arme === "dynamite") {
      const baton = new THREE.CylinderGeometry(0.12, 0.12, 0.9, 10).rotateZ(Math.PI / 2);
      const rouge = new THREE.MeshStandardMaterial({ color: 0xc8281e, roughness: 0.6 });
      for (const [y, z] of [[0.12, 0], [0.12, 0.25], [0.34, 0.12]]) {
        const b = new THREE.Mesh(baton, rouge);
        b.position.set(0, y, z);
        g.add(b);
      }
      const voyant = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), matRouge);
      voyant.position.set(0, 0.5, 0.12);
      g.add(voyant);
      g.userData.voyant = voyant;
    }
    return g;
  }
  const tirs = new Map(); // pid → Group

  // Les explosions : du feu, de la fumée, un éclair.
  const feu = creerParticules(160, new THREE.IcosahedronGeometry(0.35, 0), new THREE.MeshBasicMaterial({ color: 0xff8a20 }));
  const fumee = creerParticules(160, new THREE.IcosahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: 0x5a5a62, transparent: true, opacity: 0.7, depthWrite: false }));
  groupe.add(feu.mesh, fumee.mesh);
  const eclairs = [];
  const matEclair = new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  const geoEclair = new THREE.SphereGeometry(1, 14, 10);
  function exploser(x, y, z, force = 1) {
    for (let k = 0; k < 26 * force; k++) {
      const a = Math.random() * Math.PI * 2;
      const v = 3 + Math.random() * 8 * force;
      feu.lancer({ x, y: y + 0.5, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 2 + Math.random() * 7, vie: 0.5 + Math.random() * 0.3, taille: 0.8 + Math.random() * force, echelle: (k2) => 1 - k2 });
    }
    for (let k = 0; k < 14 * force; k++) {
      fumee.lancer({ x: x + (Math.random() - 0.5) * 2, y: y + 0.5, z: z + (Math.random() - 0.5) * 2, vx: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2, vy: 1.5 + Math.random() * 2, vie: 1.2, taille: 0.75 * force, echelle: (k2) => 0.4 + k2 * 1.3 });
    }
    const m = new THREE.Mesh(geoEclair, matEclair.clone());
    m.position.set(x, y + 0.8, z);
    m.userData.age = 0;
    m.userData.force = force;
    groupe.add(m);
    eclairs.push(m);
  }
  // De la fumée sous un bolide en vrille.
  function fumer(x, y, z) {
    fumee.lancer({ x, y: y + 0.4, z, vx: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2, vy: 1.2, vie: 0.9, taille: 0.7, echelle: (k2) => 0.4 + k2 });
  }

  // La trace du sniper : une ligne rouge, un instant.
  const traces = [];
  const matTrace = new THREE.MeshBasicMaterial({ color: 0xff4030, transparent: true, opacity: 0.9, depthWrite: false });
  function tracer(a, b) {
    const d = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, d.length(), 5), matTrace.clone());
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.userData.age = 0;
    groupe.add(m);
    traces.push(m);
  }

  // Les mitrailleuses de l'avion : des balles traçantes jaunes, d'une aile
  // vers la cible (de petites particules, rien de lourd).
  const balles = creerParticules(120, new THREE.IcosahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: 0xffe27a }));
  groupe.add(balles.mesh);
  let aile = 1;
  function mitrailler(a, b) {
    aile = -aile;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    const v = 160;
    // L'aile : à gauche ou à droite du nez (perpendiculaire au tir).
    const ox = (-dz / d) * 1.6 * aile;
    const oz = (dx / d) * 1.6 * aile;
    balles.lancer({ x: a.x + ox, y: a.y, z: a.z + oz, vx: (dx / d) * v, vy: (dy / d) * v, vz: (dz / d) * v, vie: d / v, taille: 1.4, echelle: () => 1 });
  }

  // Chaque image : les caisses (tournent, disparaissent quand prises), les tirs.
  function animer(dt, t, combat, visible, moi) {
    groupe.visible = visible;
    caisses.forEach((m, k) => {
      m.visible = visible && !!combat && caisseLibre(combat, moi, k, combat.t);
      m.rotation.y = t * 1.6 + k;
      m.rotation.x = 0.3;
      m.position.y = m.userData.y0 + Math.sin(t * 2.4 + k) * 0.25;
    });
    const vus = new Set();
    for (const p of combat?.proj ?? []) {
      if (p.arme === "sniper") continue;
      vus.add(p.pid);
      let m = tirs.get(p.pid);
      if (!m) {
        m = modeleTir(p.arme);
        tirs.set(p.pid, m);
        groupe.add(m);
      }
      const q = placeTir(p);
      m.position.set(q.x, p.y, q.z);
      m.rotation.y = q.cap;
      if (p.arme === "grenade") m.rotation.x += dt * 9;
      if (m.userData.voyant) m.userData.voyant.visible = Math.sin(t * 12) > 0;
      if ((p.arme === "bazooka" || p.arme === "missile") && Math.random() < 0.6) fumee.lancer({ x: q.x, y: p.y, z: q.z, vy: 0.4, vie: 0.5, taille: 0.45, echelle: (k2) => 0.5 + k2 });
    }
    for (const [pid, m] of tirs) {
      if (!vus.has(pid)) {
        groupe.remove(m);
        tirs.delete(pid);
      }
    }
    const bouger = (q, d) => {
      q.x += q.vx * d;
      q.y += q.vy * d;
      q.z += q.vz * d;
    };
    feu.animer(dt, (q, d) => {
      q.vy -= 9 * d;
      bouger(q, d);
    });
    fumee.animer(dt, bouger);
    balles.animer(dt, bouger);
    for (const liste of [eclairs, traces]) {
      for (let k = liste.length - 1; k >= 0; k--) {
        const m = liste[k];
        m.userData.age += dt;
        const a = m.userData.age;
        if (liste === eclairs) {
          m.scale.setScalar((1 + a * 14) * m.userData.force);
          m.material.opacity = Math.max(0, 0.9 - a * 3.5);
        } else m.material.opacity = Math.max(0, 0.9 - a * 5);
        if (m.material.opacity <= 0) {
          groupe.remove(m);
          m.material.dispose();
          if (liste === traces) m.geometry.dispose();
          liste.splice(k, 1);
        }
      }
    }
  }

  function vider() {
    for (const m of tirs.values()) groupe.remove(m);
    tirs.clear();
    feu.vider();
    fumee.vider();
    balles.vider();
  }

  return { animer, exploser, tracer, fumer, mitrailler, modeleTir, vider };
}
