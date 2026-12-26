// L'arène du volcan, à l'écran : sa propre scène (comme la caverne du
// circuit souterrain). Un grand cratère de roche à facettes, une douve de
// lave, quatre ponts en croix et leurs tunnels, des tribunes pleines, la
// cuvette en trois niveaux, les plaques de lave, les toupies, les voitures
// avec leur barre de vie. Les règles sont dans core/arene.js.

import * as THREE from "three";
import * as R from "../core/arene.js";
import {
  BUMP, ECHELLE as E, PORTES, TOUPIE, VIE,
  appliquerPanneaux, classementArene, nouvellePartieArene, pasPartieArene, penteArene, porteProche, resumerPanneaux,
} from "../core/arene.js";
import { HAUTE } from "./qualite.js";
import { creerLave } from "./lave.js";
import { construireVoiture } from "./carrosserie.js";
import { construireEngin } from "./engins.js";
import { COULEURS_JOUEURS } from "./souterrain.js";
import { ROUE } from "./bolide.js";

const DB = THREE.DoubleSide;

// Le décor se construit aux cotes de la maquette (R : les vraies, à l'échelle
// E), puis on l'agrandit d'un bloc : gradins, parapets, public et néons
// grandissent avec l'arène, sans toucher à chaque détail.
const reduire = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "number" ? v / E : v]));
const A = reduire(R.A), NIV = reduire(R.NIV), PONT = reduire(R.PONT), LAVE = reduire(R.LAVE), V = reduire(R.V), TUBE = reduire(R.TUBE);
const T = { ...reduire(R.T), marches: R.T.marches };
const TUNNEL = R.TUNNEL / E, HAUT_PISTE = R.HAUT_PISTE / E, HAUT_BORD = R.HAUT_BORD / E;
const PADS = R.PADS.map((p) => ({ ...p, along: p.along / E }));
const solArene = (x, z) => R.solArene(x * E, z * E) / E;
export const NOMS_ROBOTS_ARENE = ["Rouille", "Bielle", "Turbo", "Piston", "Durite"];
const COULEURS_TOUPIES = [0xff3b3b, 0x3bb0ff, 0xb46bff, 0x5cff8a, 0xffc83b, 0xff6bd5];

// Un petit bruit déterministe (les facettes de la roche, le public).
const bruit = (x, y, z) => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
};
const toile = (l, h, dessiner) => {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  dessiner(c.getContext("2d"), l, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

// ------------------------------------------------------------- le décor --
function construireVolcan(petit) {
  const g = new THREE.Group();
  const anime = { tunnels: [] };

  // La mer et l'île, pour l'échelle.
  const mer = new THREE.Mesh(new THREE.CircleGeometry(700, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2f9fc4, roughness: 0.35 }));
  mer.position.y = -0.3;
  const sable = new THREE.Mesh(new THREE.CircleGeometry(V.pied + 14, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe8d6a3, roughness: 1 }));
  sable.position.y = -0.1;
  const herbe = new THREE.Mesh(new THREE.CircleGeometry(V.pied + 9, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x7fb85a, roughness: 1 }));
  g.add(mer, sable, herbe);

  // La lave : une croûte sombre en cellules, des fissures orange qui brillent.
  const texLave = toile(512, 512, (c, l, h) => {
    c.fillStyle = "#ff7a14";
    c.fillRect(0, 0, l, h);
    const pas = 64;
    for (let i = -1; i <= l / pas; i++) for (let j = -1; j <= h / pas; j++) {
      const cx = (i + 0.5 + (bruit(i, j, 1) - 0.5) * 0.9) * pas, cy = (j + 0.5 + (bruit(i, j, 2) - 0.5) * 0.9) * pas;
      const v = 22 + bruit(i, j, 3) * 34;
      c.fillStyle = `rgb(${v + 20},${v * 0.42},${v * 0.25})`;
      c.beginPath();
      for (let a = 0; a < 7; a++) {
        const ang = (a / 7) * Math.PI * 2 + bruit(i, j, 4) * 3, rr = pas * (0.3 + bruit(i, j, a + 5) * 0.28);
        c[a ? "lineTo" : "moveTo"](cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr);
      }
      c.fill();
    }
  });
  texLave.wrapS = texLave.wrapT = THREE.RepeatWrapping;
  texLave.repeat.set(3, 3);
  anime.texLave = texLave;
  const matLave = new THREE.MeshStandardMaterial({ map: texLave, emissiveMap: texLave, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.9, side: DB });
  const matLaveVive = new THREE.MeshStandardMaterial({ color: 0xff7a1a, emissive: 0xff5a00, emissiveIntensity: 2.2, roughness: 0.6, side: DB });

  // Le cratère et le cône : roche à facettes, cendre en haut.
  {
    const p = [];
    for (let k = 0; k <= 8; k++) p.push(new THREE.Vector2(LAVE.r1 - 0.5 + (V.bord - LAVE.r1) * (k / 8) ** 1.6, LAVE.y - 0.4 + (V.haut - LAVE.y + 0.4) * (k / 8) ** 0.8));
    p.push(new THREE.Vector2(V.bord + 1.5, V.haut + 0.6));
    for (let k = 1; k <= 10; k++) p.push(new THREE.Vector2(V.bord + 1.5 + (V.pied - V.bord - 1.5) * (k / 10), (V.haut + 0.6) * (1 - k / 10) ** 1.35));
    const geo = new THREE.LatheGeometry(p, petit ? 40 : 56);
    const pos = geo.attributes.position;
    const col = [];
    const roche = new THREE.Color(0x6b5546), sombre = new THREE.Color(0x3b302b), vert = new THREE.Color(0x6f9e4c);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const r = Math.hypot(x, z);
      const n = bruit(Math.round(x * 3), Math.round(y * 3), Math.round(z * 3)) - 0.5;
      const k = 1 + n * (y > 1 ? 0.035 : 0.01);
      pos.setX(i, x * k);
      pos.setZ(i, z * k);
      pos.setY(i, y + n * (y > 1 && y < V.haut ? 0.8 : 0));
      const h = y / V.haut;
      const c = r > V.bord + 1 && h < 0.12 ? vert.clone().lerp(roche, h / 0.12) : roche.clone().lerp(sombre, Math.min(1, Math.max(0, (h - 0.5) * 1.6)));
      c.multiplyScalar(0.85 + bruit(i, 2, 3) * 0.3);
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    const plat = geo.toNonIndexed();
    plat.computeVertexNormals();
    const m = new THREE.Mesh(plat, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, side: DB }));
    m.receiveShadow = true;
    g.add(m);
  }

  // Les coulées : sur la paroi intérieure et sur le flanc, en croix et en diagonales.
  const coulee = (a, pts, largeur) => {
    const geo = new THREE.BufferGeometry();
    const pos = [], idx = [];
    const n = { x: -Math.sin(a), z: Math.cos(a) };
    pts.forEach(([r, y], i) => {
      const w = largeur * (0.7 + 0.5 * bruit(a, i, 1));
      for (const s of [-1, 1]) pos.push(Math.cos(a) * r + n.x * s * w, y, Math.sin(a) * r + n.z * s * w);
      if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
    });
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, matLaveVive);
  };
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + Math.PI / 8 + (bruit(k, 1, 1) - 0.5) * 0.3;
    const dedans = [];
    for (let j = 0; j <= 8; j++) {
      const t = j / 8;
      dedans.push([LAVE.r1 - 0.5 + (V.bord - LAVE.r1) * t ** 1.6 - 1.3, LAVE.y - 0.4 + (V.haut - LAVE.y + 0.4) * t ** 0.8 + 0.9]);
    }
    g.add(coulee(a, dedans.reverse(), 0.6 + bruit(k, 2, 2) * 0.5));
    if (k % 2 === 0) {
      const dehors = [];
      for (let j = 0; j <= 10; j++) {
        const t = j / 10;
        dehors.push([V.bord + 2 + (V.pied - V.bord - 2) * t, (V.haut + 0.6) * (1 - t) ** 1.35 + 1.1]);
      }
      g.add(coulee(a + 0.25, dehors, 1.1 + bruit(k, 4, 4) * 0.6));
    }
  }

  // La douve, jusque sous les gradins et les ponts.
  const douve = new THREE.Mesh(new THREE.RingGeometry(A.rayon + 0.3, LAVE.r1 + 0.5, 96, 3).rotateX(-Math.PI / 2), matLave);
  douve.position.y = LAVE.y;
  g.add(douve);

  g.add(tribunes(petit));
  g.add(ponts(anime));
  g.add(projecteurs());
  g.add(solArene3d());
  return { groupe: g, anime };
}

// Les tribunes : des gradins en arcs entre les portes, fermés sur les côtés,
// un mur du fond, des piliers, le muret néon du bord, et le public.
function tribunes(petit) {
  const g = new THREE.Group();
  const beton = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.85, flatShading: true, side: DB });
  const sieges = new THREE.MeshStandardMaterial({ color: 0x5a6f8c, roughness: 0.7, flatShading: true, side: DB });
  const sombre = new THREE.MeshStandardMaterial({ color: 0x5b6068, roughness: 0.9, flatShading: true, side: DB });
  const neonMat = new THREE.MeshBasicMaterial({ color: 0x38d9ff, side: DB });
  const trou = (PONT.largeur / 2 + 1.1) / A.rayon;
  const pas = (T.r1 - T.r0) / T.marches;
  const yHaut = HAUT_BORD + 0.4 + (T.marches - 1) * 0.75;
  const public_ = [];
  for (const a0 of PORTES) {
    const debut = a0 + trou, long = Math.PI / 2 - 2 * trou;
    const phi = Math.PI / 2 - debut - long;
    for (let m = 0; m < T.marches; m++) {
      const r = T.r0 + m * pas;
      const y = HAUT_BORD + 0.4 + m * 0.75;
      g.add(new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(r, y - 0.75 - (m ? 0 : 3)), new THREE.Vector2(r, y), new THREE.Vector2(r + pas, y)], 48, phi, long), m % 2 ? beton : sieges));
      for (let s = 0; s < (petit ? 40 : 60); s++) {
        if (bruit(m, s, a0) < 0.35) continue;
        const a = debut + (s + 0.5) * (long / (petit ? 40 : 60));
        public_.push([Math.cos(a) * (r + pas * 0.55), y + 0.25, Math.sin(a) * (r + pas * 0.55), bruit(s, m, a0)]);
      }
    }
    g.add(new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(T.r1, LAVE.y - 1), new THREE.Vector2(T.r1, yHaut + 1.2)], 48, phi, long), sombre));
    for (const a of [debut, debut + long / 3, debut + (2 * long) / 3, debut + long]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, yHaut - HAUT_BORD + 2, T.r1 - T.r0 + 0.4), sombre);
      p.position.set((Math.cos(a) * (T.r0 + T.r1)) / 2, (yHaut + HAUT_BORD) / 2 + 0.6, (Math.sin(a) * (T.r0 + T.r1)) / 2);
      p.rotation.y = -a;
      g.add(p);
    }
    // Les flancs, aux deux portes : on ne voit plus dessous.
    for (const ab of [debut, debut + long]) {
      const f = new THREE.Shape();
      f.moveTo(A.rayon + 0.25, LAVE.y - 1);
      f.lineTo(T.r1, LAVE.y - 1);
      f.lineTo(T.r1, yHaut + 1.2);
      for (let m = T.marches - 1; m >= 0; m--) {
        const y = HAUT_BORD + 0.4 + m * 0.75;
        f.lineTo(T.r0 + (m + 1) * pas, y);
        f.lineTo(T.r0 + m * pas, y);
      }
      f.lineTo(T.r0, HAUT_BORD + 0.9);
      f.lineTo(A.rayon + 0.25, HAUT_BORD + 0.9);
      const flanc = new THREE.Mesh(new THREE.ShapeGeometry(f), sombre);
      flanc.rotation.y = -ab;
      g.add(flanc);
    }
    g.add(new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(A.rayon + 0.25, HAUT_BORD - 0.5), new THREE.Vector2(A.rayon + 0.25, HAUT_BORD + 0.9), new THREE.Vector2(T.r0, HAUT_BORD + 0.9)], 48, phi, long), sombre));
    g.add(new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(A.rayon + 0.2, HAUT_BORD + 0.78), new THREE.Vector2(A.rayon + 0.2, HAUT_BORD + 0.9)], 48, phi, long), neonMat));
  }
  const foule = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.5, 0.32), new THREE.MeshStandardMaterial({ roughness: 0.8 }), public_.length);
  const palette = [0xff5a5a, 0xffd23a, 0x4ade80, 0x38bdf8, 0xf472b6, 0xffffff, 0xfb923c, 0xa78bfa];
  const m4 = new THREE.Matrix4();
  const c = new THREE.Color();
  public_.forEach(([x, y, z, b], i) => {
    m4.makeTranslation(x, y, z);
    foule.setMatrixAt(i, m4);
    foule.setColorAt(i, c.setHex(palette[Math.floor(b * palette.length)]));
  });
  g.add(foule);
  return g;
}

// Le portail d'un tunnel : une spirale qui tourne.
function texPortail() {
  const t = toile(256, 256, (c, l) => {
    const m = l / 2;
    const grad = c.createRadialGradient(m, m, 0, m, m, m);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.3, "#9fe8ff");
    grad.addColorStop(0.75, "#6a3cff");
    grad.addColorStop(1, "#1a0b3a");
    c.fillStyle = grad;
    c.fillRect(0, 0, l, l);
    c.lineCap = "round";
    for (let bras = 0; bras < 5; bras++) {
      c.strokeStyle = "rgba(255,255,255,0.55)";
      c.lineWidth = 6;
      c.beginPath();
      for (let t = 0; t < 1; t += 0.02) {
        const a = (bras * Math.PI * 2) / 5 + t * 5;
        const r = 8 + t * (m - 12);
        c[t ? "lineTo" : "moveTo"](m + Math.cos(a) * r, m + Math.sin(a) * r);
      }
      c.stroke();
    }
  });
  t.center.set(0.5, 0.5);
  return t;
}
// Le profil du tube (murs droits, voûte en demi-cercle), dans un chemin.
function profilTube(chemin, retrait = 0) {
  const d = TUBE.demi - retrait;
  chemin.moveTo(-d, 0);
  chemin.lineTo(-d, TUBE.mur);
  chemin.absarc(0, TUBE.mur, d, Math.PI, 0, true);
  chemin.lineTo(d, 0);
  chemin.lineTo(-d, 0);
  return chemin;
}

// Les quatre ponts (route à bords néon, piles dans la lave), leurs
// tremplins à chevrons, leur tunnel de roche et son portail, et l'anneau
// néon de la porte de l'arène (avec son champ de force au départ).
function ponts(anime) {
  const g = new THREE.Group();
  const route = new THREE.MeshStandardMaterial({ color: 0x3a3e46, roughness: 0.8 });
  const pile = new THREE.MeshStandardMaterial({ color: 0x5b6068, roughness: 0.9, flatShading: true });
  const bleu = new THREE.MeshBasicMaterial({ color: 0x38d9ff });
  const texPad = toile(128, 128, (c, l) => {
    c.fillStyle = "#14161b";
    c.fillRect(0, 0, l, l);
    c.strokeStyle = "#ffd23a";
    c.lineWidth = 14;
    c.lineJoin = "round";
    for (const y of [20, 84]) {
      c.beginPath();
      c.moveTo(14, y + 34);
      c.lineTo(l / 2, y);
      c.lineTo(l - 14, y + 34);
      c.stroke();
    }
  });
  texPad.wrapS = texPad.wrapT = THREE.RepeatWrapping;
  texPad.repeat.set(1, 2);
  anime.texPad = texPad;
  const matPad = new THREE.MeshStandardMaterial({ map: texPad, emissiveMap: texPad, emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.5 });
  const matTunnel = new THREE.MeshStandardMaterial({ color: 0x5b4a3f, roughness: 0.95, flatShading: true, side: DB });
  const neonTube = new THREE.MeshBasicMaterial({ color: 0x38d9ff });
  const neonEntree = new THREE.MeshBasicMaterial({ color: 0xc04bff });
  const pts = profilTube(new THREE.Path(), 0.12).getPoints(24).slice(0, -1).map((q) => new THREE.Vector3(q.x, q.y, 0));
  const geoAnneau = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.filter((q) => q.y > 0.05 || Math.abs(q.x) > 3.5), false, "catmullrom", 0.1), 64, 0.14, 6, false);
  const geoPortail = new THREE.ShapeGeometry(profilTube(new THREE.Shape(), 0.05), 16);
  {
    const pos = geoPortail.attributes.position, uv = geoPortail.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / (2 * TUBE.demi), 0.5 + (pos.getY(i) - TUBE.mur) / (2 * TUBE.demi));
  }
  const roc = new THREE.Shape();
  roc.moveTo(-TUBE.demi - 1.6, -1);
  roc.lineTo(TUBE.demi + 1.6, -1);
  roc.lineTo(TUBE.demi + 1.2, TUBE.mur + TUBE.demi + 1.6);
  roc.lineTo(-TUBE.demi - 1.2, TUBE.mur + TUBE.demi + 1.6);
  roc.lineTo(-TUBE.demi - 1.6, -1);
  roc.holes.push(profilTube(new THREE.Path()));
  const geoBloc = new THREE.ExtrudeGeometry(roc, { depth: TUNNEL - TUBE.debut + 0.6, bevelEnabled: false, curveSegments: 14 });
  anime.portails = [];
  PORTES.forEach((a, k) => {
    const p = new THREE.Group();
    const long = LAVE.r1 + 3 - A.rayon;
    const tablier = new THREE.Mesh(new THREE.BoxGeometry(PONT.largeur, 0.5, long), route);
    tablier.position.set(0, HAUT_PISTE - 0.25, A.rayon + long / 2);
    tablier.receiveShadow = true;
    p.add(tablier);
    for (const s of [-1, 1]) {
      const bord = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.45, long), pile);
      bord.position.set(s * (PONT.largeur / 2 + 0.1), HAUT_PISTE + 0.2, A.rayon + long / 2);
      const n = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, long), bleu);
      n.position.set(s * (PONT.largeur / 2 - 0.05), HAUT_PISTE + 0.44, A.rayon + long / 2);
      p.add(bord, n);
    }
    for (let z = LAVE.r0 + 1.5; z < LAVE.r1; z += 6) for (const s of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, HAUT_PISTE - LAVE.y + 0.5, 7), pile);
      c.position.set(s * 2.2, (HAUT_PISTE + LAVE.y) / 2 - 0.4, z);
      p.add(c);
    }
    for (const pad of PADS) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(PONT.largeur - 1.2, 4).rotateX(-Math.PI / 2), matPad);
      m.position.set(0, HAUT_PISTE + 0.03, pad.along);
      if (pad.sens > 0) m.rotation.y = Math.PI;
      p.add(m);
    }
    const bloc = new THREE.Mesh(geoBloc, matTunnel);
    bloc.position.set(0, HAUT_PISTE - 0.03, TUBE.debut); // (son fond sous la route, pas au même niveau)
    p.add(bloc);
    for (let z = 0; z <= 12; z += 3) {
      const anneau = new THREE.Mesh(geoAnneau, z ? neonTube : neonEntree);
      anneau.position.set(0, HAUT_PISTE, TUBE.debut + (z || 0.05));
      p.add(anneau);
    }
    const tex = texPortail();
    const portail = new THREE.Mesh(geoPortail, new THREE.MeshBasicMaterial({ map: tex, side: DB }));
    portail.position.set(0, HAUT_PISTE, TUNNEL - 0.3);
    p.add(portail);
    anime.tunnels.push(tex);
    const couleur = k % 2 ? 0xc04bff : 0x38d9ff;
    const anneau = new THREE.Mesh(new THREE.TorusGeometry(3.9, 0.18, 10, 48), new THREE.MeshBasicMaterial({ color: couleur }));
    anneau.position.set(0, HAUT_PISTE + 3.2, A.rayon + 0.9);
    const champ = new THREE.Mesh(new THREE.CircleGeometry(3.85, 40), new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: 0.22, side: DB, depthWrite: false, blending: THREE.AdditiveBlending }));
    champ.position.copy(anneau.position);
    p.add(anneau, champ);
    anime.portails.push(champ);
    p.rotation.y = Math.PI / 2 - a;
    g.add(p);
  });
  return g;
}

function projecteurs() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x2b2f36, metalness: 0.6, roughness: 0.4 });
  const ampoule = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2c8, emissiveIntensity: 2.2 });
  const geoMat = new THREE.CylinderGeometry(0.12, 0.16, 7, 6);
  const geoTete = new THREE.BoxGeometry(1.8, 0.9, 0.25);
  const geoGrille = new THREE.BoxGeometry(1.9, 1.0, 0.2);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 + Math.PI / 16;
    const p = new THREE.Group();
    const y0 = HAUT_BORD + 0.4 + (T.marches - 1) * 0.75;
    const m1 = new THREE.Mesh(geoMat, mat);
    m1.position.y = 3.5;
    const tete = new THREE.Mesh(geoTete, ampoule);
    tete.position.set(0, 7, 0.15);
    tete.rotation.x = 0.55;
    const grille = new THREE.Mesh(geoGrille, mat);
    grille.position.set(0, 7.02, -0.04);
    grille.rotation.x = 0.55;
    p.add(m1, grille, tete);
    p.position.set(Math.cos(a) * (T.r1 - 0.4), y0, Math.sin(a) * (T.r1 - 0.4));
    p.lookAt(0, p.position.y, 0);
    g.add(p);
  }
  return g;
}

// Le sol de l'arène : l'entonnoir en plaques, l'anneau des grilles, la
// pente à chevrons, la piste du bord aux néons (une texture en mètres).
const R_SOL = A.rayon + 0.3;
function dessinerSol(g, l, lueur) {
  const c = l / 2, k = c / R_SOL;
  const anneau = (r0, r1, couleur) => {
    g.fillStyle = couleur;
    g.beginPath();
    g.arc(c, c, r1 * k, 0, Math.PI * 2);
    g.arc(c, c, r0 * k, 0, Math.PI * 2, true);
    g.fill();
  };
  const secteur = (r0, r1, a0, a1, couleur) => {
    g.fillStyle = couleur;
    g.beginPath();
    g.arc(c, c, r1 * k, a0, a1);
    g.arc(c, c, r0 * k, a1, a0, true);
    g.fill();
  };
  const cercle = (r, couleur, epaisseur, tirets = null) => {
    g.strokeStyle = couleur;
    g.lineWidth = epaisseur;
    g.setLineDash(tirets ?? []);
    g.beginPath();
    g.arc(c, c, r * k, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
  };
  g.fillStyle = lueur ? "#000" : "#444850";
  g.fillRect(0, 0, l, l);
  if (!lueur) {
    anneau(A.vortex, 4.8, "#8d939b");
    anneau(4.8, NIV.r1, "#5d636c");
    anneau(NIV.r1, NIV.r2, "#5d636c");
    anneau(NIV.r2, NIV.r3, "#363a41");
    anneau(NIV.r3, R_SOL, "#4a4e56");
    g.strokeStyle = "#3b4047";
    g.lineWidth = 4;
    for (let s = 0; s < 16; s++) {
      const a = (s / 16) * Math.PI * 2;
      g.beginPath();
      g.moveTo(c + Math.cos(a) * 4.8 * k, c + Math.sin(a) * 4.8 * k);
      g.lineTo(c + Math.cos(a) * (NIV.r1 - 0.3) * k, c + Math.sin(a) * (NIV.r1 - 0.3) * k);
      g.stroke();
    }
    cercle(8.7, "#3b4047", 4);
    cercle(13, "#3b4047", 4);
    for (let s = 0; s < 48; s++) {
      const a = (s / 48) * Math.PI * 2, r0 = NIV.r2, r1 = NIV.r3;
      g.strokeStyle = "#2a2d33";
      g.lineWidth = 10;
      g.beginPath();
      g.moveTo(c + Math.cos(a - 0.03) * (r0 + 0.6) * k, c + Math.sin(a - 0.03) * (r0 + 0.6) * k);
      g.lineTo(c + Math.cos(a) * (r1 - 0.6) * k, c + Math.sin(a) * (r1 - 0.6) * k);
      g.lineTo(c + Math.cos(a + 0.03) * (r0 + 0.6) * k, c + Math.sin(a + 0.03) * (r0 + 0.6) * k);
      g.stroke();
    }
    for (let s = 0; s < 3000; s++) {
      g.fillStyle = `rgba(255,255,255,${bruit(s, 1, 9) * 0.05})`;
      const a = bruit(s, 2, 9) * Math.PI * 2, r = (NIV.r3 + bruit(s, 3, 9) * 6) * k;
      g.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, 8, 2);
    }
    cercle((NIV.r3 + A.rayon) / 2, "#cfd3d8", 5, [30, 36]);
  }
  for (let s = 0; s < 16; s++) {
    const a0 = (s / 16) * Math.PI * 2 + 0.04, a1 = ((s + 1) / 16) * Math.PI * 2 - 0.04;
    if (!lueur) secteur(NIV.r1, NIV.r2, a0 - 0.04, a0, "#8d939b");
    // Le lit de roche noire autour de chaque plaque de lave.
    secteur(NIV.r1 + 0.7, NIV.r2 - 0.7, a0 + 0.02, a1 - 0.02, lueur ? "#2a0a02" : "#2b211d");
  }
  cercle(NIV.r1 - 0.1, lueur ? "#ff7a1a" : "#ffb070", 7);
  cercle(10.8, lueur ? "#ff7a1a" : "#ffb070", 5, [26, 40]);
  for (const r of [NIV.r2 + 0.1, NIV.r3 - 0.1, A.rayon - 0.1]) cercle(r, lueur ? "#38d9ff" : "#7fe9ff", 8);
}
function solArene3d() {
  const g = new THREE.Group();
  const geo = new THREE.RingGeometry(A.vortex - 0.02, R_SOL, 180, 110).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, solArene(x, z));
    uv.setXY(i, 0.5 + x / (2 * R_SOL), 0.5 - z / (2 * R_SOL));
  }
  geo.computeVertexNormals();
  const taille = HAUTE ? 2048 : 1024;
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: toile(taille, taille, (c, l) => dessinerSol(c, l, false)),
    emissiveMap: toile(taille, taille, (c, l) => dessinerSol(c, l, true)),
    emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.6, metalness: 0.2,
  }));
  m.receiveShadow = true;
  g.add(m);
  return g;
}

// Le tourbillon de lave au centre.
function construireTourbillon() {
  const tex = toile(512, 512, (c, l) => {
    const m = l / 2;
    const grad = c.createRadialGradient(m, m, 0, m, m, m);
    grad.addColorStop(0, "#fff3b0");
    grad.addColorStop(0.25, "#ffb02a");
    grad.addColorStop(0.7, "#e2470e");
    grad.addColorStop(1, "#6b1606");
    c.fillStyle = grad;
    c.fillRect(0, 0, l, l);
    c.lineCap = "round";
    for (let bras = 0; bras < 4; bras++) {
      c.strokeStyle = bras % 2 ? "rgba(90,14,4,0.75)" : "rgba(255,230,140,0.75)";
      c.lineWidth = 16;
      c.beginPath();
      for (let t = 0; t < 1; t += 0.02) {
        const a = bras * (Math.PI / 2) + t * 5.5;
        const r = 20 + t * (m - 26);
        c[t ? "lineTo" : "moveTo"](m + Math.cos(a) * r, m + Math.sin(a) * r);
      }
      c.stroke();
    }
  });
  const m = new THREE.Mesh(new THREE.CircleGeometry(A.vortex + 0.05, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 1.6 }));
  const pos = m.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, solArene(pos.getX(i), pos.getZ(i)) + 0.02);
  return m;
}

// Les 16 plaques de lave, en 3D : la croûte dérive sur la matière en fusion,
// et de temps en temps un bloc entier jaillit du sol.
function construirePanneaux(scene, temps) {
  const liste = [];
  for (let s = 0; s < 16; s++) {
    const a0 = (s / 16) * Math.PI * 2 + 0.06, a1 = ((s + 1) / 16) * Math.PI * 2 - 0.06;
    const forme = new THREE.Shape();
    for (let i = 0; i <= 10; i++) {
      const a = a0 + ((a1 - a0) * i) / 10;
      forme[i ? "lineTo" : "moveTo"](Math.cos(a) * BUMP.r1, Math.sin(a) * BUMP.r1);
    }
    for (let i = 10; i >= 0; i--) {
      const a = a0 + ((a1 - a0) * i) / 10;
      forme.lineTo(Math.cos(a) * BUMP.r0, Math.sin(a) * BUMP.r0);
    }
    const geo = new THREE.ExtrudeGeometry(forme, { depth: 1.8, bevelEnabled: false, curveSegments: 1 }).rotateX(Math.PI / 2);
    const dessus = creerLave({ temps, bord: { r0: BUMP.r0, r1: BUMP.r1, n: 16, marge: 0.06 } });
    const flanc = creerLave({ temps, flanc: true });
    const m = new THREE.Mesh(geo, [dessus.materiau, flanc.materiau]);
    m.position.y = BUMP.base + 0.05;
    m.castShadow = HAUTE;
    m.receiveShadow = true;
    scene.add(m);
    liste.push({ m, reglages: [dessus.reglages, flanc.reglages], mid: (a0 + a1) / 2, chaleur: 0 });
  }
  return liste;
}

// Une toupie d'acier (générique) : une pointe, un disque à quatre lames, un
// cœur lumineux, un halo au sol.
function construireToupie(couleur) {
  const g = new THREE.Group();
  const acier = new THREE.MeshStandardMaterial({ color: 0xb9c0c9, metalness: 0.9, roughness: 0.25 });
  const sombre = new THREE.MeshStandardMaterial({ color: 0x2a2e35, metalness: 0.7, roughness: 0.4 });
  const vive = new THREE.MeshStandardMaterial({ color: couleur, emissive: couleur, emissiveIntensity: 1.2 });
  const pointe = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.55, 16).rotateX(Math.PI), sombre);
  pointe.position.y = 0.28;
  const disque = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.75, 0.22, 28), acier);
  disque.position.y = 0.66;
  const anneau = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 8, 32).rotateX(Math.PI / 2), vive);
  anneau.position.y = 0.79;
  const coeur = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), vive);
  coeur.position.y = 0.78;
  g.add(pointe, disque, anneau, coeur);
  for (let k = 0; k < 4; k++) {
    const lame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.2), acier);
    const a = (k * Math.PI) / 2;
    lame.position.set(Math.cos(a) * 0.98, 0.66, Math.sin(a) * 0.98);
    lame.rotation.y = -a + 0.6;
    g.add(lame);
  }
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.4, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.y = 0.05;
  g.add(halo);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = HAUTE;
  });
  g.scale.setScalar(TOUPIE.rayon / 0.97);
  return g;
}

// ----------------------------------------------------------- particules --
function creerEtincelles(scene) {
  const N = 240;
  const pos = new Float32Array(N * 3);
  const vit = new Float32Array(N * 3);
  const vie = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffd27a, size: 0.16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false;
  scene.add(pts);
  let i0 = 0;
  return {
    lancer(x, y, z, n, force = 6) {
      for (let k = 0; k < n; k++) {
        const i = i0++ % N;
        pos.set([x, y, z], i * 3);
        vit.set([(Math.random() - 0.5) * force, Math.random() * force * 0.8, (Math.random() - 0.5) * force], i * 3);
        vie[i] = 0.4 + Math.random() * 0.4;
      }
    },
    animer(dt) {
      for (let i = 0; i < N; i++) {
        if (vie[i] <= 0) {
          pos[i * 3 + 1] = -99;
          continue;
        }
        vie[i] -= dt;
        vit[i * 3 + 1] -= 14 * dt;
        for (let a = 0; a < 3; a++) pos[i * 3 + a] += vit[i * 3 + a] * dt;
      }
      geo.attributes.position.needsUpdate = true;
    },
    vider() {
      vie.fill(0);
    },
  };
}
function creerFumee(scene) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,0.9)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const stock = [];
  for (let k = 0; k < 80; k++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0x333333, transparent: true, depthWrite: false, opacity: 0 }));
    s.userData.vie = 0;
    scene.add(s);
    stock.push(s);
  }
  let i0 = 0;
  return {
    lancer(x, y, z, noir, taille = 0.6) {
      const s = stock[i0++ % stock.length];
      s.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4);
      s.material.color.setHex(noir ? 0x222222 : 0x9a9a9a);
      s.userData.vie = 1;
      s.scale.setScalar(taille);
      s.userData.monte = taille > 1 ? taille * 1.2 : 1.6;
    },
    animer(dt) {
      for (const s of stock) {
        if (s.userData.vie <= 0) {
          s.material.opacity = 0;
          continue;
        }
        s.userData.vie -= dt * 0.7;
        s.position.y += dt * s.userData.monte;
        s.scale.multiplyScalar(1 + dt * 1.1);
        s.material.opacity = 0.55 * s.userData.vie;
      }
    },
    vider() {
      for (const s of stock) s.userData.vie = 0;
    },
  };
}

// L'étiquette d'un pseudo, au-dessus d'une voiture.
function etiquette(texte, couleur) {
  const t = toile(256, 64, (c, l, h) => {
    c.font = "bold 34px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "rgba(5,7,15,0.7)";
    const w = Math.min(l - 4, c.measureText(texte).width + 28);
    c.fillRect((l - w) / 2, 8, w, h - 16);
    c.fillStyle = couleur;
    c.fillText(texte, l / 2, h / 2 + 1);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, depthTest: false, transparent: true }));
  s.scale.set(2.8, 0.7, 1);
  s.renderOrder = 9;
  return s;
}

// Une voiture de l'arène : la carrosserie (ou l'engin), un halo à sa
// couleur, une barre de vie, et son nom (pas pour soi).
function creerModele(v, couleur, nom) {
  const groupe = new THREE.Group();
  const auto = v.engin === "voiture" ? construireVoiture(v.modele ?? "sportive", { leger: !!nom }) : construireEngin(v.engin);
  const u = auto.userData;
  const caisse = new THREE.Group();
  caisse.add(auto);
  groupe.add(caisse);
  const halo = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.35, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.y = 0.04;
  groupe.add(halo);
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 20;
  const tex = new THREE.CanvasTexture(c);
  const barre = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  barre.scale.set(1.6, 0.25, 1);
  barre.position.y = 2.1;
  barre.renderOrder = 9;
  groupe.add(barre);
  let nomSprite = null;
  if (nom) {
    nomSprite = etiquette(nom, couleur);
    nomSprite.position.y = 2.65;
    groupe.add(nomSprite);
  }
  let vieAffichee = -1;
  let epave = false;
  function dessinerVie(vie) {
    const k = Math.max(0, Math.round(vie));
    if (k === vieAffichee) return;
    vieAffichee = k;
    const g = c.getContext("2d");
    g.clearRect(0, 0, 128, 20);
    g.fillStyle = "#000a";
    g.fillRect(0, 0, 128, 20);
    g.fillStyle = k > 50 ? "#4ade80" : k > 25 ? "#facc15" : "#ef4444";
    g.fillRect(3, 3, (122 * k) / VIE, 14);
    tex.needsUpdate = true;
  }
  // L'épave : tout noircit (des copies des matériaux, pour ne pas noircir les autres).
  function noircir() {
    if (epave) return;
    epave = true;
    auto.traverse((o) => {
      if (!o.isMesh) return;
      const liste = Array.isArray(o.material) ? o.material : [o.material];
      const neufs = liste.map((m) => {
        const x = m.clone();
        if (x.color) x.color.multiplyScalar(0.28);
        if (x.emissive) x.emissiveIntensity = 0;
        return x;
      });
      o.material = Array.isArray(o.material) ? neufs : neufs[0];
    });
    halo.visible = false;
  }
  return { groupe, caisse, auto, u, halo, barre, dessinerVie, noircir, epave: () => epave };
}

// ------------------------------------------------------------- l'arène --
export function creerArene() {
  const petit = Math.min(window.innerWidth, window.innerHeight) < 700;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6fa6c9);
  scene.fog = new THREE.Fog(0x8fb3c9, 260 * E, 760 * E);
  scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x6a3a22, 1.25));
  const soleil = new THREE.DirectionalLight(0xfff1d6, 2.1);
  soleil.position.set(18, 50, 12);
  soleil.castShadow = true;
  // Les ombres : un carré de 80 m qui suit notre voiture (l'arène entière
  // serait trop grande pour des ombres nettes).
  Object.assign(soleil.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 10, far: 160 });
  soleil.shadow.mapSize.setScalar(HAUTE ? 4096 : 2048);
  soleil.shadow.bias = -0.0006;
  soleil.shadow.normalBias = 0.04;
  soleil.target.position.set(0, R.A.fond, 0);
  scene.add(soleil, soleil.target);
  const lueur = new THREE.PointLight(0xff6a1f, 90 * E ** 1.6, 26 * E, 1.6);
  lueur.position.set(0, R.A.fond + 1.2 * E, 0);
  scene.add(lueur);
  for (const a of PORTES) {
    const l = new THREE.PointLight(0xff5a10, 70 * E ** 1.4, 40 * E, 1.4);
    const rl = (R.LAVE.r0 + R.LAVE.r1) / 2;
    l.position.set(Math.cos(a + Math.PI / 4) * rl, R.LAVE.y + 2 * E, Math.sin(a + Math.PI / 4) * rl);
    scene.add(l);
  }
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1300 * E);
  let decor = null;
  let tourbillon = null;
  let grilles = null;
  const tempsLave = { value: 0 };
  const etincelles = creerEtincelles(scene);
  const fumee = creerFumee(scene);

  let p = null; // la partie (core)
  let moiId = "moi";
  let moi = null; // notre voiture (core)
  const modeles = new Map(); // id → modèle 3D
  let toupies3d = [];
  const cibles = new Map(); // id → dernière position reçue (amis)
  const ciblesToupies = [];
  let intro = 0;
  let annonceTrois = false;
  let camCap = 0;
  let secousse = 0;
  let tOrbite = 0;
  let hauteurCam = 0;
  let fovBase = 62;
  const regard = new THREE.Vector3();
  const vise = new THREE.Vector3();

  function preparerDecor() {
    if (decor) return;
    decor = construireVolcan(petit);
    decor.groupe.scale.setScalar(E);
    scene.add(decor.groupe);
    tourbillon = construireTourbillon();
    tourbillon.scale.setScalar(E);
    scene.add(tourbillon);
    grilles = construirePanneaux(scene, tempsLave);
  }

  // `joueurs` : [{ id, nom, engin, modele, robot, local, rang }] ; `moiId` :
  // le nôtre ; `hote` : les toupies et les plaques de lave tournent ici.
  function demarrer(options = {}) {
    preparerDecor();
    moiId = options.moiId ?? "moi";
    const joueurs = options.joueurs ?? [
      { id: "moi", engin: options.engin ?? "voiture", modele: options.modele ?? "sportive", local: true },
      ...NOMS_ROBOTS_ARENE.slice(0, options.robots ?? 2).map((nom, k) => ({ id: `robot${k + 1}`, nom: `🤖 ${nom}`, engin: "voiture", modele: ["citadine", "berline", "sportive"][(k * 2 + 1) % 3], robot: true, local: true })),
    ];
    p = nouvellePartieArene({ joueurs, toupies: options.toupies ?? 5, hote: options.hote !== false });
    if (options.compte !== undefined) p.compte = options.compte;
    moi = p.voitures.find((v) => v.id === moiId) ?? p.voitures[0];
    for (const m of modeles.values()) scene.remove(m.groupe);
    modeles.clear();
    p.voitures.forEach((v, i) => {
      const j = joueurs[i];
      const couleur = COULEURS_JOUEURS[j.rang ?? i] ?? COULEURS_JOUEURS[0];
      const m = creerModele(v, couleur, v === moi ? null : j.nom ?? null);
      m.barre.visible = v !== moi; // (la sienne est dans le bandeau)
      scene.add(m.groupe);
      modeles.set(v.id, m);
    });
    for (const t of toupies3d) scene.remove(t);
    toupies3d = p.toupies.map((t, k) => {
      const g = construireToupie(COULEURS_TOUPIES[k % COULEURS_TOUPIES.length]);
      scene.add(g);
      return g;
    });
    ciblesToupies.length = 0;
    cibles.clear();
    etincelles.vider();
    fumee.vider();
    intro = options.intro === false ? 0 : 3.6;
    annonceTrois = p.compte <= 0;
    camCap = moi.cap;
    tOrbite = 0;
    secousse = 0;
    for (const v of p.voitures) poser(v, 0, true);
    for (const champ of decor.anime.portails) champ.material.opacity = 0.26;
  }

  function arreter() {
    if (!p) return null;
    const c = classementArene(p);
    const bilan = { temps: p.fin?.temps ?? p.temps, place: c.indexOf(moiId) + 1, total: p.voitures.length, gagne: p.fin?.gagnant === moiId };
    p = null;
    moi = null;
    return bilan;
  }

  // Une voiture à l'écran : posée sur le sol (penchée selon la pente, à plat
  // en l'air), le tonneau de l'esquive, les roues, la fumée des épaves.
  const q = new THREE.Quaternion();
  const qy = new THREE.Quaternion();
  const n = new THREE.Vector3();
  const haut = new THREE.Vector3(0, 1, 0);
  function poser(v, dt, net = false) {
    const m = modeles.get(v.id);
    if (!m) return;
    m.groupe.position.set(v.x, v.y, v.z);
    const { gx, gz } = v.enLair ? { gx: 0, gz: 0 } : penteArene(v.x, v.z);
    n.set(-gx, 1, -gz).normalize();
    q.setFromUnitVectors(haut, n);
    qy.setFromAxisAngle(haut, v.cap);
    q.multiply(qy);
    if (net || v.teleporte) m.caisse.quaternion.copy(q);
    else m.caisse.quaternion.slerp(q, 1 - Math.exp(-(v.enLair ? 4 : 14) * dt));
    // Le tonneau : un tour autour de l'axe de la voiture, pivot à mi-hauteur.
    const k = v.roulis > 0 ? 1 - v.roulis / 0.5 : 0;
    const lk = k * k * (3 - 2 * k);
    const ang = -(v.sensRoulis ?? 1) * lk * Math.PI * 2;
    m.auto.rotation.z = ang;
    m.auto.position.x = 0.55 * Math.sin(ang);
    m.auto.position.y = 0.55 - 0.55 * Math.cos(ang) + ((v.choc ?? 0) > 0 ? Math.sin(v.choc * 25) * 0.06 : 0);
    const vf = v.v ?? Math.hypot(v.vx ?? 0, v.vz ?? 0);
    for (const r of m.u.roues ?? []) r.rotation.x += (vf * dt) / (r.userData.r ?? ROUE);
    for (const pv of m.u.pivots ?? []) pv.rotation.y = -(v.volant ?? 0) * (m.u.braquage ?? 0.42);
    if (m.u.feu) m.u.feu.emissiveIntensity = v.freine ? 2.2 : 0.4;
    m.dessinerVie(v.vie ?? VIE);
    if (v.ko) m.noircir();
    if (dt > 0 && ((v.vie ?? VIE) < 45 || v.ko) && Math.random() < (v.ko ? 0.25 : 0.12)) {
      const f = { x: Math.sin(v.cap), z: Math.cos(v.cap) };
      fumee.lancer(v.x + f.x * 0.9, v.y + 0.7, v.z + f.z * 0.9, v.ko || (v.vie ?? VIE) < 20);
    }
    if (dt > 0 && v.booste && Math.random() < 0.6) {
      const f = { x: Math.sin(v.cap), z: Math.cos(v.cap) };
      etincelles.lancer(v.x - f.x * 1.3, v.y + 0.35, v.z - f.z * 1.3, 2, 2);
    }
  }

  // Derrière la voiture, sans sortir de l'arène (plus haut contre le mur),
  // sous la voûte des tunnels et jamais derrière leur portail.
  // La même caméra que le mode libre (rendu/voiture.js) : la distance et la
  // hauteur de l'engin, reculée en l'air, le regard plus loin quand on va vite.
  function poursuite(v) {
    const cam = modeles.get(v.id)?.u?.camera ?? {};
    const D = cam.distance ?? 5, H = cam.hauteur ?? 1.9;
    const recul = D + (v.enLair ? Math.min(1.6, (v.tAir ?? 0) * 1.6) : 0);
    const f = { x: Math.sin(camCap), z: Math.cos(camCap) };
    const pos = new THREE.Vector3(v.x - f.x * recul, hauteurCam + H, v.z - f.z * recul);
    const r = Math.hypot(pos.x, pos.z);
    const lim = R.A.rayon - 1.2;
    const pc = porteProche(pos.x, pos.z);
    if (r > lim && pc.d >= R.PONT.demi + 0.5) {
      pos.x *= lim / r;
      pos.z *= lim / r;
      pos.y += (r - lim) * 0.6;
    }
    pos.y = Math.max(pos.y, R.solArene(pos.x, pos.z) + 1.8);
    if (pc.d < R.TUBE.demi && pc.along > R.TUBE.debut - 0.6) {
      pos.y = Math.min(pos.y, R.HAUT_PISTE + R.TUBE.mur + 2.6);
      const trop = pc.along - (R.TUNNEL - 0.9);
      if (trop > 0) {
        pos.x -= Math.cos(pc.a) * trop;
        pos.z -= Math.sin(pc.a) * trop;
      }
    }
    const loin = 3.5 + Math.max(0, v.v) * 0.12;
    return { pos, regard: new THREE.Vector3(v.x + f.x * loin, (hauteurCam + v.y) / 2 + 0.6, v.z + f.z * loin) };
  }

  function cadrer(dt) {
    if (intro > 0) hauteurCam = moi.y;
    const fin = poursuite(moi);
    if (intro > 0) {
      // Vue de dessus, puis trois-quarts, puis on plonge derrière sa voiture.
      intro = Math.max(0, intro - dt);
      const k = 1 - intro / 3.6;
      const e = k * k * (3 - 2 * k);
      camCap = moi.cap;
      const a = Math.atan2(moi.z, moi.x) + 0.6;
      const p0 = new THREE.Vector3(Math.cos(a) * 3 * E, R.A.fond + 170 * E, Math.sin(a) * 3 * E);
      const p1 = new THREE.Vector3(Math.cos(a) * 95 * E, R.A.fond + 60 * E, Math.sin(a) * 95 * E);
      camera.position.copy(p0).multiplyScalar((1 - e) ** 2).addScaledVector(p1, 2 * e * (1 - e)).addScaledVector(fin.pos, e * e);
      regard.set(0, R.A.fond, 0).lerp(fin.regard, e * e);
    } else if (moi.ko || p.fin) {
      // KO (ou la partie finie) : on tourne au-dessus de l'arène.
      tOrbite += dt;
      const a = tOrbite * 0.15 + Math.atan2(moi.z, moi.x);
      vise.set(Math.cos(a) * 44 * E, R.A.fond + 36 * E, Math.sin(a) * 44 * E);
      camera.position.lerp(vise, 1 - Math.exp(-2 * dt));
      regard.set(0, R.A.fond, 0);
    } else {
      camCap += Math.atan2(Math.sin(moi.cap - camCap), Math.cos(moi.cap - camCap)) * Math.min(1, dt * 4);
      // En l'air, la caméra monte moins vite que la voiture : on la voit s'envoler.
      hauteurCam += (moi.y - hauteurCam) * Math.min(1, dt * (moi.enLair ? 2.5 : 8));
      if (moi.teleporte) {
        camCap = moi.cap;
        hauteurCam = moi.y;
      }
      const c = poursuite(moi);
      regard.copy(c.regard);
      if (moi.teleporte) camera.position.copy(c.pos);
      else camera.position.lerp(c.pos, Math.min(1, dt * 6));
    }
    const fov = moi.ko || p.fin || intro > 0 ? fovBase : fovBase + (moi.booste ? 8 : 0) + Math.max(0, moi.v - 8) * 0.5;
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();
    if (secousse > 0) {
      camera.position.x += (Math.random() - 0.5) * secousse * 0.5;
      camera.position.y += (Math.random() - 0.5) * secousse * 0.5;
      secousse = Math.max(0, secousse - dt * 1.5);
    }
    camera.lookAt(regard);
  }

  // Les autres joueurs (amis) : vers leur dernière position, en douceur.
  function suivreDistants(dt) {
    for (const v of p.voitures) {
      if (!v.distant) continue;
      const c = cibles.get(v.id);
      if (!c) continue;
      const age = Math.min(0.3, (performance.now() - c.recu) / 1000);
      const tx = c.x + c.vx * age, tz = c.z + c.vz * age;
      const k = 1 - Math.exp(-12 * dt);
      if (Math.hypot(tx - v.x, tz - v.z) > 8) {
        v.x = tx;
        v.z = tz;
        v.teleporte = true;
      } else {
        v.x += (tx - v.x) * k;
        v.z += (tz - v.z) * k;
        v.teleporte = false;
      }
      v.y += (c.y - v.y) * k;
      v.cap += Math.atan2(Math.sin(c.cap - v.cap), Math.cos(c.cap - v.cap)) * k;
      Object.assign(v, { vx: c.vx, vz: c.vz, v: c.v, enLair: c.enLair, vie: c.vie, roulis: c.roulis, sensRoulis: c.sensRoulis, volant: c.volant, booste: c.booste });
      if (c.ko) v.ko = true;
    }
  }

  function animer(dt, t, entrees) {
    if (!p) return [];
    suivreDistants(dt);
    if (!p.hote) {
      for (const [k, c] of ciblesToupies.entries()) {
        const tp = p.toupies[k];
        if (!tp || !c) continue;
        const age = Math.min(0.3, (performance.now() - c.recu) / 1000);
        const kk = 1 - Math.exp(-10 * dt);
        tp.x += (c.x + c.vx * age - tp.x) * kk;
        tp.z += (c.z + c.vz * age - tp.z) * kk;
        tp.vx = c.vx;
        tp.vz = c.vz;
      }
    }
    // Pendant l'intro, le compte n'avance pas encore ; à sa fin, « 3 ».
    const enIntro = intro > 0;
    const evenements = enIntro ? [] : pasPartieArene(p, (v) => (v === moi ? entrees : null), dt);
    if (!enIntro && !annonceTrois) {
      annonceTrois = true;
      evenements.unshift({ type: "compte", n: Math.ceil(p.compte) });
    }
    for (const v of p.voitures) poser(v, dt);
    p.toupies.forEach((tp, k) => {
      const g = toupies3d[k];
      g.userData.spin = (g.userData.spin ?? 0) + dt * 28;
      g.position.set(tp.x, R.solArene(tp.x, tp.z), tp.z);
      g.rotation.set(Math.sin(g.userData.spin * 0.13) * 0.05 + tp.vz * 0.01, g.userData.spin * tp.sens, -tp.vx * 0.01);
    });
    p.panneaux.forEach((pn, k) => {
      const gr = grilles[k];
      gr.m.position.y = BUMP.base + 0.05 + pn.h;
      // Alerte : elle clignote en rouge vif ; levée, la croûte fond.
      const alerte = pn.phase === "alerte" && Math.sin(pn.t * (10 + pn.t * 18)) > 0 ? 1 : 0;
      const voulue = pn.phase === "bas" ? 0 : pn.phase === "alerte" ? 0.5 : 1;
      gr.chaleur += (voulue - gr.chaleur) * Math.min(1, dt * 4);
      for (const x of gr.reglages) {
        x.alerte.value = alerte;
        x.chaleur.value = gr.chaleur;
      }
      // Le jaillissement projette des gouttes ; au repos, une bulle éclate
      // de temps en temps.
      const jaillit = pn.phase === "monte" && gr.phase !== "monte";
      if (jaillit || Math.random() < dt * (pn.phase === "bas" ? 0.12 : 2)) {
        for (let n = jaillit ? 6 : 1; n > 0; n--) {
          const a = gr.mid + (Math.random() - 0.5) * 0.24, rr = BUMP.r0 + 1.5 + Math.random() * (BUMP.r1 - BUMP.r0 - 3);
          etincelles.lancer(Math.cos(a) * rr, BUMP.base + pn.h + 0.1, Math.sin(a) * rr, jaillit ? 7 : 5, jaillit ? 12 : 5);
        }
      }
      gr.phase = pn.phase;
    });
    // Les effets des événements.
    for (const e of evenements) {
      if (e.type === "choc") {
        etincelles.lancer(e.x, e.y + 0.6, e.z, Math.round(6 + e.force * 24), 4 + e.force * 8);
        if (e.ids.includes(moiId)) secousse = Math.max(secousse, Math.min(0.6, e.force));
      } else if (e.type === "toupie") {
        etincelles.lancer(e.x, R.solArene(e.x, e.z) + 0.7, e.z, 30, 9);
        if (e.id === moiId) secousse = 0.6;
      } else if (e.type === "toupies") etincelles.lancer(e.x, R.solArene(e.x, e.z) + 0.7, e.z, 26, 10);
      else if (e.type === "mur") {
        etincelles.lancer(e.x, R.solArene(e.x, e.z) + 0.5, e.z, 10, 5);
        if (e.id === moiId) secousse = Math.max(secousse, e.force * 0.6);
      } else if (e.type === "ejecte") {
        etincelles.lancer(e.x, BUMP.base + 1.4, e.z, 24, 7);
        if (e.id === moiId) secousse = 0.5;
      } else if (e.type === "tunnel") {
        const v = p.voitures.find((x) => x.id === e.id);
        if (v) etincelles.lancer(v.x, v.y + 1, v.z, 30, 6);
      } else if (e.type === "tremplin") {
        const v = p.voitures.find((x) => x.id === e.id);
        if (v) etincelles.lancer(v.x, v.y + 0.2, v.z, 20, 6);
        if (e.id === moiId) secousse = 0.3;
      } else if (e.type === "saut" || e.type === "esquive") {
        const v = p.voitures.find((x) => x.id === e.id);
        if (v) etincelles.lancer(v.x, v.y + 0.1, v.z, 6, 3);
      } else if (e.type === "atterrissage" && e.id === moiId) secousse = Math.max(secousse, e.force * 0.5);
      else if (e.type === "ko") {
        const v = p.voitures.find((x) => x.id === e.id);
        if (v) etincelles.lancer(v.x, v.y + 0.8, v.z, 40, 10);
      }
    }
    if (moi.brule && Math.random() < 0.3) etincelles.lancer(moi.x, moi.y + 0.3, moi.z, 2, 3);
    etincelles.animer(dt);
    fumee.animer(dt);
    cadrer(dt);
    // La lave coule, le tourbillon et les portails tournent, les champs de
    // force des portes s'éteignent au départ.
    tempsLave.value = t;
    decor.anime.texLave.offset.set(t * 0.02, t * 0.04);
    decor.anime.texPad.offset.y = -t * 1.8;
    for (const tex of decor.anime.tunnels) tex.rotation = t * 2.5;
    tourbillon.rotation.y = -t * 1.6;
    lueur.intensity = (50 + Math.sin(t * 3) * 10) * E ** 1.6;
    // Le soleil (et son carré d'ombres) suit notre voiture.
    soleil.target.position.set(moi.x, moi.y, moi.z);
    soleil.position.set(moi.x + 18, moi.y + 50, moi.z + 12);
    const ouvert = p.actif ? Math.max(0, 1 - p.temps * 1.5) : 1;
    for (const champ of decor.anime.portails) champ.material.opacity = 0.22 * ouvert + 0.04;
    if (Math.random() < dt * 4) {
      const a = Math.floor(Math.random() * 3) * 2.1 + 0.5;
      fumee.lancer(Math.cos(a) * (R.V.bord - 2 * E), R.V.haut - E, Math.sin(a) * (R.V.bord - 2 * E), false, 3 * E);
    }
    // Ce qui concerne le joueur, avec qui l'a touché.
    return evenements.filter((e) => ["compte", "fin", "ko", "toupies"].includes(e.type) || e.id === moiId || e.ids?.includes(moiId) || e.par === moiId);
  }

  function redimensionner(l, h) {
    camera.aspect = l / h;
    fovBase = camera.aspect < 0.8 ? 72 : 60;
    camera.fov = fovBase;
    camera.updateProjectionMatrix();
  }

  // Ce qu'on envoie aux autres (notre voiture).
  function pose() {
    if (!moi) return null;
    const r = (x, k = 100) => Math.round(x * k) / k;
    const vx = Math.sin(moi.dir) * moi.v + moi.px, vz = Math.cos(moi.dir) * moi.v + moi.pz;
    return {
      arene: 1, x: r(moi.x), y: r(moi.y), z: r(moi.z), cap: r(Math.atan2(Math.sin(moi.cap), Math.cos(moi.cap)), 1000), v: r(moi.v), vx: r(vx), vz: r(vz), enLair: moi.enLair,
      volant: r(moi.volant), vie: Math.round(moi.vie), ko: moi.ko ? 1 : 0, roulis: r(moi.roulis * (moi.sensRoulis ?? 1), 1000), bouclier: moi.booste ? 1 : 0, s: 0,
    };
  }
  // La position d'un ami (reçue du réseau).
  function majDistant(id, m) {
    if (!p) return;
    const v = p.voitures.find((x) => x.id === id && x.distant);
    if (!v) return;
    const avant = cibles.get(id) ?? v;
    cibles.set(id, {
      x: m.x ?? avant.x, y: m.y ?? avant.y, z: m.z ?? avant.z, cap: m.cap ?? avant.cap, v: m.v ?? 0, vx: m.vx ?? 0, vz: m.vz ?? 0, enLair: !!m.enLair, vie: m.vie ?? VIE, ko: !!m.ko,
      roulis: Math.abs(m.roulis ?? 0), sensRoulis: Math.sign(m.roulis ?? 0) || 1, volant: m.volant ?? 0, booste: !!m.bouclier, recu: performance.now(),
    });
  }
  // L'hôte : les toupies et les grilles, aux autres ; les autres les reçoivent.
  function monde() {
    if (!p) return null;
    const r = (x) => Math.round(x * 100) / 100;
    return { t: p.toupies.map((tp) => [r(tp.x), r(tp.z), r(tp.vx), r(tp.vz)]), g: resumerPanneaux(p.panneaux), temps: r(p.temps) };
  }
  function recevoirMonde(m) {
    if (!p || p.hote) return;
    const maintenant = performance.now();
    m.t.forEach(([x, z, vx, vz], k) => {
      ciblesToupies[k] = { x, z, vx, vz, recu: maintenant };
    });
    appliquerPanneaux(p.panneaux, m.g);
  }

  function etat() {
    if (!p || !moi) return null;
    const vivants = p.voitures.filter((v) => !v.ko).length;
    return {
      engin: moi.engin, v: moi.v, vie: moi.vie, ko: moi.ko, enLair: moi.enLair, reserve: moi.reserve, booste: moi.booste,
      x: moi.x, y: moi.y, z: moi.z, tEsquive: moi.tEsquive, vivants, total: p.voitures.length, temps: p.temps,
      compte: intro > 0 ? 3 + intro : p.compte, actif: p.actif, fin: p.fin,
    };
  }
  const classement = () => (p ? classementArene(p).map((id) => {
    const v = p.voitures.find((x) => x.id === id);
    return { id, nom: v.nom, rang: v.rang, engin: v.engin, modele: v.modele, ko: v.ko, vie: Math.round(v.vie) };
  }) : []);

  return {
    scene, camera, demarrer, arreter, animer, redimensionner, etat, pose, majDistant, monde, recevoirMonde, classement,
    partie: () => p,
  };
}
