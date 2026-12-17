// Le décor des coins vides du circuit souterrain, léger (pas de lumière en
// plus, pas d'ombre : des matériaux qui brillent seuls) :
// - après le 1er saut, un tunnel d'arches néon et des panneaux holographiques ;
// - sur la route ondulée (après le 2e saut), des barres de lumière au sommet
//   des vagues et des drones qui balaient la piste de leur projecteur ;
// - dans la grande ligne droite, des flèches qui courent sur les murs (pour
//   inviter à monter dessus) et des cascades de lumière de part et d'autre ;
// - dans le vide, une grosse planète à anneau et sa lune, qui se lève sur
//   l'horizon néon, toujours au loin.

import * as THREE from "three";
import { PISTE, hautMur, hauteurBanc, profil, versMonde } from "../core/souterrain.js";

const DEMI = PISTE.largeur / 2;
const CYAN = 0x22d3ee;
const ROSE = 0xff3fd8;
const VIOLET = 0x7a5cff;
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };

// Les trois zones (en m le long de la piste).
export const ZONES_DECOR = {
  tunnel: { s0: 400, s1: 590 },
  ondes: { s0: PISTE.ondes.s, s1: PISTE.ondes.s + PISTE.ondes.long },
  droite: { s0: 1935, s1: 2235 },
};

function toile(l, h, dessin) {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  dessin(c.getContext("2d"), l, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Plusieurs géométries (position, uv, indices) en une seule.
function fusionner(liste) {
  const pos = [];
  const uv = [];
  const idx = [];
  let n = 0;
  for (const geo of liste) {
    pos.push(...geo.attributes.position.array);
    uv.push(...geo.attributes.uv.array);
    for (const i of geo.index.array) idx.push(i + n);
    n += geo.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Poser un objet sur la piste : au point (s, lat), hauteur y au-dessus du
// profil, tourné dans le sens de la piste.
function placer(o, s, lat, y) {
  const q = versMonde(s, lat);
  o.position.set(q.x, profil(s) + y, q.z);
  o.rotation.y = q.cap;
  return o;
}

export function creerDecorZones() {
  const g = new THREE.Group();
  const animations = [];

  // ---------------------------------------------- le tunnel d'arches néon --
  {
    const { s0, s1 } = ZONES_DECOR.tunnel;
    const forme = new THREE.TorusGeometry(DEMI + 11, 0.4, 6, 36, Math.PI);
    const arches = [];
    for (let s = s0, k = 0; s <= s1; s += 10, k++) {
      const m = new THREE.Mesh(forme, new THREE.MeshBasicMaterial({ color: k % 2 ? ROSE : CYAN }));
      placer(m, s, 0, 0);
      m.scale.y = 0.72;
      m.userData = { k, base: new THREE.Color(k % 2 ? ROSE : CYAN) };
      g.add(m);
      arches.push(m);
    }
    // Une vague de lumière court d'arche en arche, dans le sens de la course.
    animations.push((t) => {
      for (const m of arches) {
        const onde = 0.5 + 0.5 * Math.sin(t * 5 - m.userData.k * 0.7);
        m.material.color.copy(m.userData.base).multiplyScalar(0.5 + 1.6 * onde * onde);
      }
    });
    // Les panneaux holographiques, de part et d'autre, au-dessus des murs.
    const textes = [
      ["TURBO ▶▶", CYAN],
      ["MONEY·G", ROSE],
      ["◆ BAGARRE ◆", "#ffb020"],
      ["SAUT ↑", CYAN],
      ["▶ ▶ ▶", ROSE],
      ["NÉON 2,3 KM", "#9dff3a"],
    ];
    const panneaux = [];
    textes.forEach(([texte, couleur], k) => {
      const c = new THREE.Color(couleur).getStyle();
      const tex = toile(512, 256, (x, l, h) => {
        x.fillStyle = "rgba(0,0,0,0)";
        x.clearRect(0, 0, l, h);
        x.strokeStyle = c;
        x.lineWidth = 10;
        x.strokeRect(12, 12, l - 24, h - 24);
        x.fillStyle = c;
        x.globalAlpha = 0.14;
        x.fillRect(12, 12, l - 24, h - 24);
        x.globalAlpha = 1;
        x.font = "bold 92px system-ui, sans-serif";
        x.textAlign = "center";
        x.textBaseline = "middle";
        x.fillText(texte, l / 2, h / 2 + 4);
        // Des lignes de balayage, comme un vieil écran.
        x.globalCompositeOperation = "destination-out";
        x.fillStyle = "rgba(0,0,0,0.35)";
        for (let y = 0; y < h; y += 6) x.fillRect(0, y, l, 2);
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), new THREE.MeshBasicMaterial({ map: tex, ...ADD, opacity: 0.9 }));
      const cote = k % 2 ? 1 : -1;
      const s = ZONES_DECOR.tunnel.s0 + 18 + k * 30;
      placer(m, s, cote * (DEMI + 15), hautMur() + 6);
      // Face à la piste, un peu tourné vers ceux qui arrivent.
      m.rotation.y += cote * (Math.PI / 2) + cote * 0.5;
      m.userData = { y0: m.position.y, k };
      g.add(m);
      panneaux.push(m);
    });
    animations.push((t) => {
      for (const m of panneaux) {
        m.position.y = m.userData.y0 + Math.sin(t * 1.3 + m.userData.k) * 0.5;
        // Un grésillement de temps en temps.
        m.material.opacity = Math.sin(t * 37 + m.userData.k * 11) > 0.97 ? 0.25 : 0.9;
      }
    });
  }

  // ------------------------------------------ la route ondulée et ses drones --
  {
    const o = PISTE.ondes;
    const barre = new THREE.PlaneGeometry(PISTE.largeur, 0.7).rotateX(-Math.PI / 2);
    const matBarre = new THREE.MeshBasicMaterial({ color: new THREE.Color(VIOLET).multiplyScalar(1.6), ...ADD, opacity: 0.8 });
    // Au sommet de chaque vague (là où le profil est le plus haut).
    for (let s = o.s + o.onde / 2; s < o.s + o.long; s += o.onde) g.add(placer(new THREE.Mesh(barre, matBarre), s, 0, 0.04));
    animations.push((t) => {
      matBarre.opacity = 0.45 + 0.4 * (0.5 + 0.5 * Math.sin(t * 4));
    });

    // Les drones : un corps, quatre bras, quatre hélices, un feu, un projecteur.
    const corps = new THREE.MeshStandardMaterial({ color: 0x2b3340, metalness: 0.6, roughness: 0.4 });
    const matHelice = new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
    const geoHelice = new THREE.CircleGeometry(0.55, 14).rotateX(-Math.PI / 2);
    const geoCone = new THREE.ConeGeometry(4.5, 12, 18, 1, true).translate(0, -6, 0);
    const drones = [];
    for (let k = 0; k < 6; k++) {
      const d = new THREE.Group();
      d.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 1.1), corps));
      const helices = [];
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const bras = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.12), corps);
        bras.position.set(x * 0.45, 0.05, z * 0.45);
        bras.rotation.y = x * z > 0 ? -Math.PI / 4 : Math.PI / 4;
        d.add(bras);
        const h = new THREE.Mesh(geoHelice, matHelice);
        h.position.set(x * 0.9, 0.22, z * 0.9);
        d.add(h);
        helices.push(h);
      }
      const couleur = k % 2 ? ROSE : CYAN;
      const feu = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: couleur }));
      feu.position.y = -0.25;
      d.add(feu);
      const cone = new THREE.Mesh(geoCone, new THREE.MeshBasicMaterial({ color: couleur, ...ADD, opacity: 0.07 }));
      d.add(cone);
      d.userData = { k, helices, feu, cone, phase: k * 1.7 };
      g.add(d);
      drones.push(d);
    }
    animations.push((t, dt) => {
      for (const d of drones) {
        const { k, phase } = d.userData;
        // Ils avancent lentement au-dessus des vagues (et reviennent au début).
        const s = o.s + ((k * (o.long / 6) + t * 9) % o.long);
        const lat = Math.sin(t * 0.6 + phase) * (DEMI - 3);
        const q = versMonde(s, lat);
        d.position.set(q.x, profil(s) + 9 + Math.sin(t * 2 + phase) * 0.8, q.z);
        d.rotation.y = q.cap + Math.sin(t * 0.4 + phase) * 0.6;
        d.rotation.z = Math.cos(t * 0.6 + phase) * 0.12; // penché dans le virage
        for (const h of d.userData.helices) h.rotation.y += dt * 40;
        d.userData.feu.visible = Math.sin(t * 6 + phase) > -0.3;
        d.userData.cone.rotation.x = Math.sin(t * 1.1 + phase) * 0.35; // le projecteur balaie
      }
    });
  }

  // ------------------------------- la grande ligne droite : murs et cascades --
  {
    const { s0, s1 } = ZONES_DECOR.droite;
    // Des flèches lumineuses sur les murs relevés, qui courent vers l'avant.
    const fleche = toile(128, 128, (x, l, h) => {
      x.clearRect(0, 0, l, h);
      x.strokeStyle = "#ffffff";
      x.lineWidth = 18;
      x.lineCap = "round";
      x.lineJoin = "round";
      for (const y of [30, 78]) {
        x.beginPath();
        x.moveTo(22, y + 30);
        x.lineTo(l / 2, y);
        x.lineTo(l - 22, y + 30);
        x.stroke();
      }
    });
    const geoFleche = new THREE.PlaneGeometry(4.6, 4.6);
    const phases = [0, 1, 2, 3].map((k) => new THREE.MeshBasicMaterial({ map: fleche, color: k % 2 ? ROSE : CYAN, ...ADD, opacity: 0.6 }));
    // À mi-pente du mur : là où il fait bon y monter.
    const d = 4.5;
    const y = hauteurBanc(d);
    const pente = Math.atan2(hauteurBanc(d + 0.5) - hauteurBanc(d - 0.5), 1);
    // Une seule géométrie par phase (4 objets en tout, pas 76).
    const morceaux = phases.map(() => []);
    const gabarit = new THREE.Object3D();
    for (let s = s0, k = 0; s <= s1; s += 8, k++) {
      for (const cote of [-1, 1]) {
        const q = versMonde(s, cote * (DEMI + d));
        gabarit.position.set(q.x, profil(s) + y + 0.05, q.z);
        // À plat sur le mur, la pointe vers l'avant.
        gabarit.rotation.set(0, 0, 0);
        gabarit.rotateY(q.cap);
        gabarit.rotateZ(-cote * pente);
        gabarit.rotateX(Math.PI / 2);
        gabarit.updateMatrix();
        morceaux[k % 4].push(geoFleche.clone().applyMatrix4(gabarit.matrix));
      }
    }
    morceaux.forEach((liste, k) => g.add(new THREE.Mesh(fusionner(liste), phases[k])));
    animations.push((t) => {
      phases.forEach((mat, k) => {
        const onde = 0.5 + 0.5 * Math.sin(t * 9 - k * (Math.PI / 2));
        mat.opacity = 0.2 + 0.8 * onde * onde;
      });
    });

    // Les cascades de lumière : de hauts rideaux de traits qui tombent dans le vide.
    const traits = toile(64, 512, (x, l, h) => {
      x.clearRect(0, 0, l, h);
      for (let k = 0; k < 26; k++) {
        const px = Math.random() * l;
        const py = Math.random() * h;
        const long = 40 + Math.random() * 120;
        const grad = x.createLinearGradient(0, py, 0, py + long);
        grad.addColorStop(0, "rgba(255,255,255,0)");
        grad.addColorStop(1, "rgba(255,255,255,0.95)");
        x.fillStyle = grad;
        x.fillRect(px, py, 3, long);
      }
    });
    traits.repeat.set(1, 1.5);
    const cascades = [];
    const teintes = [CYAN, ROSE, VIOLET, CYAN];
    for (let k = 0; k < 8; k++) {
      const tex = traits.clone();
      tex.needsUpdate = true;
      tex.offset.x = k * 0.37;
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(11, 130),
        new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(teintes[k % 4]).multiplyScalar(1.8), ...ADD, opacity: 0.9 }),
      );
      const cote = k % 2 ? 1 : -1;
      const s = s0 + 20 + Math.floor(k / 2) * 80 + (k % 2) * 40;
      const q = versMonde(s, cote * (DEMI + 20));
      m.position.set(q.x, profil(s) + 12, q.z);
      m.rotation.y = q.cap + Math.PI / 2; // face à la piste
      m.userData = { tex, v: 0.35 + (k % 3) * 0.12 };
      g.add(m);
      cascades.push(m);
      // Une flaque de lumière là où elle tombe (très loin dessous).
      const flaque = new THREE.Mesh(new THREE.CircleGeometry(9, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: teintes[k % 4], ...ADD, opacity: 0.25 }));
      flaque.position.set(q.x, -60, q.z);
      g.add(flaque);
    }
    animations.push((t) => {
      for (const m of cascades) m.userData.tex.offset.y = (t * m.userData.v) % 1;
    });
  }

  // ---------------------------------------- la planète, toujours au loin --
  const planete = new THREE.Group();
  {
    const peau = toile(512, 256, (x, l, h) => {
      const bandes = ["#3b1d6e", "#5b2a8c", "#a8467a", "#e07a5f", "#f2b880", "#c85a7c", "#6d3a9c", "#3b1d6e"];
      for (let y = 0; y < h; y += 4) {
        const k = (Math.sin(y * 0.045) * 0.5 + 0.5 + Math.sin(y * 0.13) * 0.15) * (bandes.length - 1);
        x.fillStyle = bandes[Math.max(0, Math.min(bandes.length - 1, Math.round(k)))];
        x.fillRect(0, y, l, 4);
      }
      // Une grande tache ovale, comme un orage.
      x.fillStyle = "rgba(255,210,170,0.55)";
      x.beginPath();
      x.ellipse(l * 0.62, h * 0.58, 34, 14, 0, 0, Math.PI * 2);
      x.fill();
    });
    peau.wrapT = THREE.ClampToEdgeWrapping;
    const boule = new THREE.Mesh(new THREE.SphereGeometry(150, 40, 24), new THREE.MeshBasicMaterial({ map: peau, fog: false }));
    planete.add(boule);
    // Un liseré clair côté « soleil ».
    const halo = new THREE.Mesh(new THREE.SphereGeometry(158, 40, 24), new THREE.MeshBasicMaterial({ color: 0xff8fd8, transparent: true, opacity: 0.12, side: THREE.BackSide, depthWrite: false, fog: false }));
    planete.add(halo);
    const anneauTex = toile(512, 8, (x, l, h) => {
      for (let i = 0; i < l; i++) {
        const a = 0.25 + 0.6 * Math.abs(Math.sin(i * 0.09) * Math.sin(i * 0.023));
        x.fillStyle = `rgba(255,220,240,${i < 30 || i > l - 20 ? a * 0.3 : a})`;
        x.fillRect(i, 0, 1, h);
      }
    });
    const geoAnneau = new THREE.RingGeometry(200, 300, 96, 1);
    // Les UV de l'anneau : du bord intérieur au bord extérieur.
    const pos = geoAnneau.attributes.position;
    const uv = geoAnneau.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (Math.hypot(pos.getX(i), pos.getY(i)) - 200) / 100, 0.5);
    const anneau = new THREE.Mesh(geoAnneau, new THREE.MeshBasicMaterial({ map: anneauTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    anneau.rotation.x = -Math.PI / 2 + 0.38;
    anneau.rotation.y = 0.25;
    planete.add(anneau);
    const lune = new THREE.Mesh(new THREE.SphereGeometry(26, 20, 14), new THREE.MeshBasicMaterial({ color: 0x9aa6c8, fog: false }));
    lune.position.set(-330, 120, 60);
    planete.add(lune);
    planete.userData = { boule, lune };
    planete.renderOrder = -1;
  }
  g.add(planete);
  // Elle reste à la même place, quoi qu'on fasse (comme les étoiles), devant
  // le départ, un peu à gauche, posée sur l'horizon néon du vide (la mer est
  // au-dessus) : on en voit le haut se lever derrière la grille.
  const direction = new THREE.Vector3(-0.62, 0.06, 0.72).normalize().multiplyScalar(900);
  const suivre = (camera) => planete.position.copy(camera.position).add(direction);
  animations.push((t) => {
    planete.userData.boule.rotation.y = t * 0.02;
    const a = t * 0.05;
    planete.userData.lune.position.set(Math.cos(a) * -340, 110 + Math.sin(a) * 40, Math.sin(a) * 120);
  });

  g.userData = {
    animer(t, dt, camera) {
      for (const f of animations) f(t, dt);
      if (camera) suivre(camera);
    },
  };
  return g;
}
