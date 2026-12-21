// Le circuit souterrain, à l'écran : une caverne sombre où la piste flotte
// au-dessus du vide, bordée de murs relevés néon ; deux loopings, des
// tremplins rayés, deux tubes géants translucides, des cerceaux roses, des accélérateurs, des portiques,
// la ligne d'arrivée à damier. Une scène à part (comme un intérieur), sans
// ombres portées : tout est lumineux par lui-même. Les règles sont dans
// core/souterrain.js ; ici, on dessine, on suit à la caméra, on montre les
// adversaires (et le fantôme du meilleur temps).

import * as THREE from "three";
import {
  COURSE, PISTE, centreTube, hauteurBanc, hauteurPiste, hauteurVol, jet, largeurBanc, nouveauBolide, pasCourse, profil, surPiste, surPlateforme,
  vague, versMonde, enregistrer, lireFantome, nouveauFantome, vitesseSol,
} from "../core/souterrain.js";
import { penche } from "../core/voiture.js";
import {
  ARMES, NOMS_ROBOTS, ajouterTir, armerAvions, dansLaMire, enAvion, nouveauCombat, nouveauRobot, pasCombat, piloteRobot, pilotageAuto, placeTir, ramasser, retirer, utiliser, viser,
} from "../core/armes.js";
import { classement } from "../core/souterrain.js";
import { creerCombat } from "./combat.js";
import { creerDecorZones } from "./decorSouterrain.js";
import { SURFACE, creerPlafond } from "./plafondSouterrain.js";
import { HAUTE } from "./qualite.js";
import { construireAvion } from "./avion.js";
import { ROUE } from "./bolide.js";
import { construireVoiture } from "./carrosserie.js";
import { construireEngin } from "./engins.js";
import { construireJetski, creerParticules } from "./jetski.js";
import { creerLignesVitesse } from "./vitesse.js";

export const COULEURS_JOUEURS = ["#22d3ee", "#ff3fd8", "#9dff3a", "#ffb020", "#ff4d4d", "#9b7bff"];
const CYAN = 0x22d3ee;
const ROSE = 0xff3fd8;
const DEMI = PISTE.largeur / 2;
const DB = THREE.DoubleSide;
const MEGA = PISTE.sauts.find((x) => x.mega);
const TRANSFO = PISTE.transfo;
const VOL = PISTE.vol;
const neon = (c, k = 1.6) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: DB });

function toile(l, h, dessin) {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  dessin(c.getContext("2d"), l, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Un ruban entre deux bords, de s0 à s1 (un sommet par mètre) ; `a(s)` et
// `b(s)` donnent les deux bords (Vector3), `v` la répétition de la texture.
function ruban(s0, s1, a, b, materiau, v = 0.1) {
  const n = Math.max(1, Math.ceil(s1 - s0));
  const pos = [];
  const uv = [];
  const idx = [];
  for (let k = 0; k <= n; k++) {
    const s = s0 + ((s1 - s0) * k) / n;
    const p = a(s);
    const q = b(s);
    pos.push(p.x, p.y, p.z, q.x, q.y, q.z);
    uv.push(0, s * v, 1, s * v);
    if (k < n) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, materiau);
}
const P = (s, lat, y) => {
  const p = versMonde(s, lat);
  return new THREE.Vector3(p.x, y, p.z);
};

// Les plateformes : de bout de vide en bout de vide.
function plateformes() {
  const l = [];
  let debut = 0;
  for (const g of PISTE.sauts) {
    l.push([debut, g.a]);
    debut = g.a + g.n;
  }
  if (debut < PISTE.L) l.push([debut, PISTE.L]);
  return l;
}

// L'anneau de feu de la transformation : un tore incandescent, une lueur,
// une couronne de flammes qui dansent, un voile orangé au milieu.
function anneauDeFeu(c, q) {
  const g = new THREE.Group();
  g.position.set(q.x, c.y, q.z);
  g.rotation.y = q.cap;
  const coeur = new THREE.Mesh(new THREE.TorusGeometry(c.r, 0.7, 12, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff7a1a).multiplyScalar(1.8) }));
  const matLueur = new THREE.MeshBasicMaterial({ color: 0xff5a10, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, side: DB });
  const lueur = new THREE.Mesh(new THREE.TorusGeometry(c.r, 1.8, 10, 48), matLueur);
  const voile = new THREE.Mesh(
    new THREE.CircleGeometry(c.r - 0.6, 48),
    new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: DB }),
  );
  g.add(coeur, lueur, voile);
  const matFlamme = new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, side: DB });
  const geoFlamme = new THREE.ConeGeometry(0.55, 2.4, 6).translate(0, 1.2, 0);
  const flammes = [];
  const N = 28;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2;
    const f = new THREE.Mesh(geoFlamme, matFlamme);
    f.position.set(Math.cos(a) * c.r, Math.sin(a) * c.r, 0);
    f.rotation.z = a - Math.PI / 2; // vers l'extérieur
    f.userData.p = Math.random() * 6;
    g.add(f);
    flammes.push(f);
  }
  g.userData.animer = (t) => {
    for (const f of flammes) {
      const k = 0.7 + 0.45 * Math.abs(Math.sin(t * 9 + f.userData.p)) + 0.2 * Math.sin(t * 23 + f.userData.p * 3);
      f.scale.set(1, k, 1);
    }
    matLueur.opacity = 0.3 + 0.12 * Math.sin(t * 13);
    coeur.material.color.setHSL(0.07 + 0.02 * Math.sin(t * 7), 1, 0.6);
    g.rotation.z = t * 0.4;
  };
  return g;
}

// ----------------------------------------------------------------- décor --
function construireCaverne() {
  const g = new THREE.Group();
  const goudron = toile(512, 512, (c, l, h) => {
    c.fillStyle = "#23272f";
    c.fillRect(0, 0, l, h);
    for (let i = 0; i < 5000; i++) {
      const v = 30 + Math.random() * 30;
      c.fillStyle = `rgba(${v},${v + 4},${v + 10},0.5)`;
      c.fillRect(Math.random() * l, Math.random() * h, 2, 2);
    }
    c.fillStyle = "rgba(0,0,0,0.25)";
    for (const x of [0.22, 0.3, 0.7, 0.78]) c.fillRect(l * x - 14, 0, 28, h);
    c.fillStyle = "#e9eef2";
    for (const x of [1 / 3, 2 / 3]) c.fillRect(l * x - 4, 0, 8, h * 0.45);
  });
  const matGoudron = new THREE.MeshStandardMaterial({ map: goudron, roughness: 0.55, metalness: 0.1, side: DB });
  const rayures = toile(128, 128, (c, l, h) => {
    c.fillStyle = "#f0a531";
    c.fillRect(0, 0, l, h);
    c.fillStyle = "#16181c";
    for (let k = -2; k < 4; k++) {
      c.beginPath();
      c.moveTo(k * 64, 0);
      c.lineTo(k * 64 + 32, 0);
      c.lineTo(k * 64 + 32 + h, h);
      c.lineTo(k * 64 + h, h);
      c.fill();
    }
  });
  rayures.repeat.set(10, 1);
  const matRampe = new THREE.MeshStandardMaterial({ map: rayures, color: 0xb8b8b8, roughness: 0.6, side: DB });
  const vibreur = toile(64, 128, (c, l, h) => {
    c.fillStyle = "#d8262c";
    c.fillRect(0, 0, l, h / 2);
    c.fillStyle = "#f4f4f4";
    c.fillRect(0, h / 2, l, h / 2);
  });
  const matVibreur = new THREE.MeshStandardMaterial({ map: vibreur, roughness: 0.6, side: DB });
  const matDalle = new THREE.MeshStandardMaterial({ color: 0x3a4350, roughness: 0.9, side: DB });
  const banc = toile(256, 256, (c, l, h) => {
    c.fillStyle = "#4f6476";
    c.fillRect(0, 0, l, h);
    c.fillStyle = "rgba(8,12,16,0.8)";
    c.fillRect(0, 0, l, 4);
    c.fillStyle = "#22d3ee";
    c.fillRect(l / 2 - 3, 0, 6, h);
  });
  const matBanc = new THREE.MeshStandardMaterial({ map: banc, roughness: 0.45, metalness: 0.4, side: DB });
  const matNeon = neon(CYAN, 2.2);
  const matRose = neon(ROSE, 1.8);

  // Le canal du jet ski (après le relais) : une eau bleu néon qui coule
  // (la texture défile), des rives d'écume, des rampes de toboggan.
  const vagues = toile(256, 256, (c, l, h) => {
    const d = c.createLinearGradient(0, 0, l, 0);
    d.addColorStop(0, "#0b3f6e");
    d.addColorStop(0.5, "#0f5c96");
    d.addColorStop(1, "#0b3f6e");
    c.fillStyle = d;
    c.fillRect(0, 0, l, h);
    c.lineWidth = 3;
    for (let k = 0; k < 26; k++) {
      const y0 = Math.random() * h;
      const x0 = Math.random() * l;
      c.strokeStyle = `rgba(${140 + Math.random() * 80},${230 + Math.random() * 25},255,${0.25 + Math.random() * 0.4})`;
      c.beginPath();
      for (let x = -20; x <= 60; x += 4) c.lineTo(x0 + x, y0 + Math.sin(x / 9) * 4);
      c.stroke();
    }
    c.fillStyle = "rgba(255,255,255,0.7)";
    for (let k = 0; k < 220; k++) c.fillRect(Math.random() * l, Math.random() * h, 2, 2);
  });
  const matEau = new THREE.MeshStandardMaterial({
    map: vagues, emissive: 0x1aa8ff, emissiveMap: vagues, emissiveIntensity: 0.75, roughness: 0.15, metalness: 0.3, side: DB,
  });
  const toboggan = toile(128, 128, (c, l, h) => {
    c.fillStyle = "#8fd3ee";
    c.fillRect(0, 0, l, h);
    c.fillStyle = "#0d5f99";
    for (let k = 0; k < 4; k++) c.fillRect(0, (k * h) / 4, l, h / 8);
  });
  const matToboggan = new THREE.MeshStandardMaterial({ map: toboggan, emissive: 0x2a9fd8, emissiveMap: toboggan, emissiveIntensity: 0.18, roughness: 0.35, side: DB });
  const ecume = toile(64, 128, (c, l, h) => {
    c.fillStyle = "#d8f6ff";
    c.fillRect(0, 0, l, h);
    c.fillStyle = "rgba(60,180,255,0.6)";
    for (let k = 0; k < 40; k++) c.fillRect(Math.random() * l, Math.random() * h, 6, 3);
  });
  const matEcume = new THREE.MeshStandardMaterial({ map: ecume, emissive: 0x9fe8ff, emissiveMap: ecume, emissiveIntensity: 0.5, roughness: 0.4, side: DB });
  const eaux = [vagues, ecume];

  // La piste, plateforme par plateforme : goudron (rayé sur les tremplins),
  // vibreurs, flancs, néon sous le bord, dessous. Après le relais : l'eau.
  const R = PISTE.relais;
  for (const [p0, p1] of plateformes()) {
    const y = (s) => profil(s);
    const morceaux = [];
    let debut = p0;
    // (L'eau, sauf la zone des vagues : elle est dessinée à part, vivante.)
    const eau = (a, b) => {
      for (const V of PISTE.vagues) {
        const v0 = V.s;
        const v1 = v0 + V.long;
        if (b <= v0 || a >= v1) continue;
        if (a < v0) morceaux.push([a, v0, matEau]);
        a = v1;
        if (a >= b) return;
      }
      morceaux.push([a, b, matEau]);
    };
    const sol = (a, b) => {
      if (b <= R) morceaux.push([a, b, matGoudron]);
      else if (a >= R) eau(a, b);
      else {
        morceaux.push([a, R, matGoudron]);
        eau(R, b);
      }
    };
    for (const sa of PISTE.sauts) {
      const r = sa.a - PISTE.rampe;
      if (r > p0 && r < p1) {
        sol(debut, r);
        morceaux.push([r, sa.a, sa.eau ? matToboggan : matRampe]);
        debut = sa.a;
      }
    }
    if (debut < p1) sol(debut, p1);
    for (const [a, b, m] of morceaux) {
      const rep = m === matRampe || m === matToboggan ? 0.35 : m === matEau ? 1 / 18 : 1 / 14;
      g.add(ruban(a, b, (s) => P(s, -(DEMI - 0.8), y(s) + 0.02), (s) => P(s, DEMI - 0.8, y(s) + 0.02), m, rep));
    }
    const bas = (s) => y(s) - 3;
    // Les bords : vibreurs sur la route, écume dans le canal.
    const bords = p1 <= R ? [[p0, p1, matVibreur]] : p0 >= R ? [[p0, p1, matEcume]] : [[p0, R, matVibreur], [R, p1, matEcume]];
    for (const c of [-1, 1]) {
      for (const [a, b, m] of bords) g.add(ruban(a, b, (s) => P(s, c * (DEMI - 0.8), y(s) + 0.04), (s) => P(s, c * DEMI, y(s) + 0.04), m, 1 / 3));
      g.add(ruban(p0, p1, (s) => P(s, c * DEMI, y(s)), (s) => P(s, c * DEMI, bas(s)), matDalle, 0.1));
      g.add(ruban(p0, p1, (s) => P(s, c * (DEMI + 0.04), y(s) - 0.12), (s) => P(s, c * (DEMI + 0.04), y(s) - 0.36), matNeon, 0));
    }
    g.add(ruban(p0, p1, (s) => P(s, -DEMI, bas(s)), (s) => P(s, DEMI, bas(s)), matDalle, 0.1));
    for (const s of [p0, p1]) {
      const bout = new THREE.Mesh(new THREE.PlaneGeometry(PISTE.largeur, 3), matDalle);
      const p = versMonde(s);
      bout.position.set(p.x, y(s) - 1.5, p.z);
      bout.rotation.y = p.cap;
      g.add(bout);
    }
  }

  // Les murs relevés (on glisse dessus), tout le long de chaque plateforme,
  // coiffés d'un mur droit et d'un néon ; un flanc dessous, un bouchon au bout.
  const large = PISTE.banc.large;
  const hautBanc = hauteurBanc(large);
  const mur = PISTE.banc.mur;
  for (const [p0, p1] of plateformes()) {
    for (const c of [-1, 1]) {
      const NB = 7;
      for (let j = 0; j < NB; j++) {
        const bord = (s, k) => {
          const d = (largeurBanc(s) * k) / NB;
          return P(s, c * (DEMI + d), profil(s) + hauteurBanc(d));
        };
        g.add(ruban(p0, p1, (s) => bord(s, j), (s) => bord(s, j + 1), matBanc, 1 / 10));
      }
      const L = DEMI + large;
      g.add(ruban(p0, p1, (s) => P(s, c * L, profil(s) + hautBanc), (s) => P(s, c * L, profil(s) + hautBanc + mur), matDalle, 0.1));
      g.add(ruban(p0, p1, (s) => P(s, c * L, profil(s) + hautBanc + mur - 0.15), (s) => P(s, c * (L - 0.02), profil(s) + hautBanc + mur + 0.15), matNeon, 0));
      g.add(ruban(p0, p1, (s) => P(s, c * (L - 0.6), profil(s) + hautBanc + mur), (s) => P(s, c * L, profil(s) + hautBanc + mur), matDalle, 0.1));
      g.add(ruban(p0, p1, (s) => P(s, c * L, profil(s) - 3), (s) => P(s, c * L, profil(s) + hautBanc), matDalle, 0.1));
      g.add(ruban(p0, p1, (s) => P(s, c * (L + 0.03), profil(s) - 0.4), (s) => P(s, c * (L + 0.03), profil(s) - 0.7), matRose, 0));
    }
    // Les bouchons, au bord du vide : le profil du mur, plein.
    for (const s of [p0, p1]) {
      const forme = new THREE.Shape();
      const pts = [];
      for (let k = 0; k <= 10; k++) pts.push([DEMI + (large * k) / 10, hauteurBanc((large * k) / 10)]);
      // Le profil complet, d'un haut de mur à l'autre (symétrique).
      const tout = [[-(DEMI + large), -3], [-(DEMI + large), hautBanc + mur], ...pts.map(([x, y]) => [-x, y]).reverse(), ...pts.map(([x, y]) => [x, y]), [DEMI + large, hautBanc + mur], [DEMI + large, -3]];
      tout.forEach(([x, y], i) => (i ? forme.lineTo(x, y) : forme.moveTo(x, y)));
      const bout = new THREE.Mesh(new THREE.ShapeGeometry(forme), matDalle);
      const q = versMonde(s);
      bout.position.set(q.x, profil(s), q.z);
      bout.rotation.y = q.cap;
      g.add(bout);
    }
  }

  // Les piles du pont.
  const p = PISTE.pont;
  for (let s = p.s; s <= p.s + p.long; s += 11) {
    for (const c of [-1, 1]) {
      const q = versMonde(s, c * (DEMI - 2));
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 60, 10), matDalle);
      pile.position.set(q.x, p.h - 3 - 30, q.z);
      g.add(pile);
    }
  }

  // Les loopings : un ruban qui monte, passe à l'envers et revient décalé
  // à droite, bordé de deux tubes néon.
  for (const b of PISTE.boucles) {
    const pied = versMonde(b.s);
    const fx = Math.sin(pied.cap);
    const fz = Math.cos(pied.cap);
    const n = 140;
    const point = (th, lat) => {
      const devant = b.R * Math.sin(th);
      return new THREE.Vector3(pied.x + fx * devant - fz * lat, profil(b.s) + b.R * (1 - Math.cos(th)) + 0.03, pied.z + fz * devant + fx * lat);
    };
    const milieu = (th) => -DEMI + 1 + (DEMI - 1 - b.decal - (-DEMI + 1)) / 2 + (b.decal * th) / (2 * Math.PI);
    const large = 7;
    const pos = [];
    const idx = [];
    const uv = [];
    for (let k = 0; k <= n; k++) {
      const th = (2 * Math.PI * k) / n;
      const a = point(th, milieu(th) - large);
      const c = point(th, milieu(th) + large);
      pos.push(a.x, a.y, a.z, c.x, c.y, c.z);
      uv.push(0, k / 6, 1, k / 6);
      if (k < n) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, matGoudron));
    for (const c of [-1, 1]) {
      const pts = [];
      for (let k = 0; k <= n; k++) {
        const th = (2 * Math.PI * k) / n;
        pts.push(point(th, milieu(th) + c * large).add(new THREE.Vector3(0, 0, 0)));
      }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, 0.22, 6), c < 0 ? matNeon : matRose));
    }
  }

  // Les cerceaux roses au sommet des sauts.
  const cerceaux = [];
  let cerceauFeu = null;
  for (const sa of PISTE.sauts) {
    const c = sa.cerceau;
    if (!c) continue;
    const q = versMonde(c.s);
    // (Celui du méga-saut est doré, plus épais ; celui de la transformation
    // est en feu.)
    const or = sa.mega;
    if (sa.transfo) {
      cerceauFeu = anneauDeFeu(c, q);
      g.add(cerceauFeu);
      continue;
    }
    const anneau = new THREE.Mesh(new THREE.TorusGeometry(c.r, or ? 0.55 : 0.35, 10, 48), or ? neon(0xffc233, 1.8) : matRose);
    anneau.position.set(q.x, c.y, q.z);
    anneau.rotation.y = q.cap;
    const voile = new THREE.Mesh(
      new THREE.CircleGeometry(c.r, 40),
      new THREE.MeshBasicMaterial({ color: or ? 0xffc233 : ROSE, transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: DB }),
    );
    anneau.add(voile);
    g.add(anneau);
    if (!or) cerceaux.push(anneau);
  }

  // Les tubes géants : un tuyau translucide cerclé de néon qui suit la
  // trajectoire du saut ; on roule sur sa paroi.
  const anneaux = toile(256, 64, (c, l, h) => {
    c.fillStyle = "#16263a";
    c.fillRect(0, 0, l, h);
    c.fillStyle = "#22d3ee";
    c.fillRect(0, 0, 12, h);
    c.fillStyle = "rgba(34,211,238,0.35)";
    c.fillRect(l / 2, 0, 5, h);
    c.fillStyle = "rgba(255,63,216,0.55)";
    for (const y of [0, 0.25, 0.5, 0.75]) c.fillRect(0, h * y, l, 2);
  });
  const tubes = [];
  for (const sa of PISTE.sauts) {
    if (!sa.tube) continue;
    const { s0, s1, R } = sa.tube;
    const pts = [];
    for (let s = s0 - 1; s <= s1 + 1.001; s += 2) {
      const c = centreTube(sa, s);
      const q = versMonde(c.s, 0);
      pts.push(new THREE.Vector3(q.x, c.y, q.z));
    }
    const courbe = new THREE.CatmullRomCurve3(pts);
    const t = anneaux.clone();
    t.needsUpdate = true;
    t.repeat.set(courbe.getLength() / 6, 1);
    const mat = new THREE.MeshStandardMaterial({
      map: t, emissive: sa.eau ? 0x2a8cff : CYAN, emissiveMap: t, emissiveIntensity: 0.9, metalness: 0.4, roughness: 0.4,
      side: DB, transparent: true, opacity: 0.5, depthWrite: false,
    });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(courbe, pts.length * 2, R + 0.15, 40, false), mat);
    tube.renderOrder = 2;
    g.add(tube);
    tubes.push(t);
    const z = new THREE.Vector3(0, 0, 1);
    for (const u of [0, 1]) {
      const bord = new THREE.Mesh(new THREE.TorusGeometry(R + 0.3, 0.45, 10, 48), neon(0xaaf6ff, 2));
      bord.position.copy(courbe.getPointAt(u));
      bord.quaternion.setFromUnitVectors(z, courbe.getTangentAt(u));
      g.add(bord);
    }
  }

  // Les accélérateurs : des chevrons qui défilent.
  const chevrons = toile(64, 128, (c, l, h) => {
    c.fillStyle = "#04262f";
    c.fillRect(0, 0, l, h);
    c.strokeStyle = "#7ff0ff";
    c.lineWidth = 9;
    c.lineCap = "round";
    for (let y = 10; y < h; y += 64) {
      c.beginPath();
      c.moveTo(8, y + 26);
      c.lineTo(l / 2, y);
      c.lineTo(l - 8, y + 26);
      c.stroke();
    }
  });
  chevrons.repeat.set(1, 1.5);
  const matPad = new THREE.MeshBasicMaterial({ map: chevrons, color: 0xffffff });
  for (const s of PISTE.pads) {
    const q = versMonde(s);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(COURSE.pad.demiLarge * 2, COURSE.pad.demiLong * 2).rotateX(-Math.PI / 2), matPad);
    pad.position.set(q.x, profil(s) + 0.06, q.z);
    pad.rotation.y = q.cap;
    g.add(pad);
  }

  // Les flèches de guidage, au sol, tous les 12 m.
  const forme = new THREE.Shape();
  [[-2, -1.4], [0, 0.6], [2, -1.4], [2, -2.2], [0, -0.2], [-2, -2.2]].forEach(([x, y], i) => (i ? forme.lineTo(x, y) : forme.moveTo(x, y)));
  const fleche = new THREE.ShapeGeometry(forme).rotateX(Math.PI / 2);
  const lieux = [];
  for (let s = 20; s < PISTE.arrivee - 5; s += 12) if (surPlateforme(s - 3) && surPlateforme(s + 3) && !PISTE.pads.some((p) => Math.abs(p - s) < 6)) lieux.push(s);
  const fleches = new THREE.InstancedMesh(fleche, new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.55, side: DB, depthWrite: false }), lieux.length);
  const o = new THREE.Object3D();
  o.rotation.order = "YXZ";
  lieux.forEach((s, k) => {
    const q = versMonde(s);
    const pente = (profil(s + 1) - profil(s - 1)) / 2;
    o.position.set(q.x, profil(s) + 0.08, q.z);
    o.rotation.set(-Math.atan(pente), q.cap, 0);
    o.updateMatrix();
    fleches.setMatrixAt(k, o.matrix);
  });
  g.add(fleches);

  // Les portiques, et celui du départ avec ses trois feux.
  const portique = (s, { hauteur = 10, couleur = matNeon } = {}) => {
    const q = versMonde(s);
    const gp = new THREE.Group();
    gp.position.set(q.x, profil(s), q.z);
    gp.rotation.y = q.cap;
    for (const c of [-1, 1]) {
      const pied = new THREE.Mesh(new THREE.BoxGeometry(0.7, hauteur, 0.7), matDalle);
      pied.position.set(c * (DEMI + large + 0.6), hauteur / 2, 0);
      gp.add(pied);
    }
    const poutre = new THREE.Mesh(new THREE.BoxGeometry(PISTE.largeur + 2 * large + 2, 0.8, 0.8), matDalle);
    poutre.position.y = hauteur;
    gp.add(poutre);
    const ligne = new THREE.Mesh(new THREE.BoxGeometry(PISTE.largeur + 2 * large, 0.14, 0.14), couleur);
    ligne.position.set(0, hauteur - 0.5, 0.42);
    gp.add(ligne);
    g.add(gp);
    return gp;
  };
  for (let s = 300; s < PISTE.arrivee - 50; s += 300) if (surPlateforme(s) && Math.abs(profil(s)) < 0.01) portique(s);
  const depart = portique(PISTE.depart + 6, { hauteur: 9 });
  const feux = [0, 1, 2].map((k) => {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), new THREE.MeshBasicMaterial({ color: 0x331010 }));
    f.position.set((k - 1) * 1.6, 8.1, -0.5);
    depart.add(f);
    return f;
  });
  // L'arrivée : une arche à damier, un damier au sol, un faisceau vert.
  const damier = toile(256, 64, (c, l, h) => {
    const n = 16;
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
      c.fillStyle = (i + j) % 2 ? "#111" : "#f4f4f4";
      c.fillRect((i * l) / n, (j * h) / 4, l / n, h / 4);
    }
  });
  // (En vol, devant la bouche de la cheminée : un cadre à damier aux
  // dimensions du couloir.)
  const arrivee = new THREE.Group();
  {
    const q = versMonde(PISTE.arrivee);
    arrivee.position.set(q.x, hauteurVol(PISTE.arrivee), q.z);
    arrivee.rotation.y = q.cap;
    const L = VOL.demiLarge + 1;
    const H = VOL.demiHaut + 1;
    // (La bouche de la cheminée : un cadre de braise ; l'arrivée est en haut.)
    const matDamier = neon(0xff7a2a, 1.8);
    for (const c of [-1, 1]) {
      const barre = new THREE.Mesh(new THREE.BoxGeometry(2 * L + 2, 1.4, 0.6), matDamier);
      barre.position.y = c * H;
      const pied = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2 * H, 0.6), matDamier);
      pied.position.x = c * L;
      arrivee.add(barre, pied);
    }
    const cadre = new THREE.Mesh(new THREE.PlaneGeometry(2 * L, 2 * H), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.06, depthWrite: false, blending: THREE.AdditiveBlending, side: DB }));
    arrivee.add(cadre);
    g.add(arrivee);
  }

  // Des faisceaux : après chaque saut (où se poser), à l'arrivée.
  const faisceau = (s, c) => {
    const q = versMonde(s);
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 3, 160, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, side: DB, fog: false }),
    );
    m.position.set(q.x, 80, q.z);
    g.add(m);
  };
  for (const sa of PISTE.sauts) if (!sa.transfo) faisceau(sa.a + sa.n + 22, CYAN);

  // Le vide : une grille néon très loin dessous, des piliers de roche, des
  // poussières lumineuses qui flottent.
  const grille = toile(256, 256, (c, l, h) => {
    c.fillStyle = "#05070f";
    c.fillRect(0, 0, l, h);
    c.strokeStyle = "rgba(34,211,238,0.55)";
    c.lineWidth = 3;
    c.strokeRect(0, 0, l, h);
  });
  grille.repeat.set(160, 160);
  const centre = versMonde(PISTE.L / 2);
  const fond = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: grille }));
  fond.position.set(centre.x, -70, centre.z);
  g.add(fond);
  let graine = 7;
  const hasard = () => ((graine = (graine * 16807) % 2147483647) / 2147483647);
  const roche = new THREE.MeshStandardMaterial({ color: 0x1b2130, roughness: 1, flatShading: true });
  const bande = neon(0x7a5cff, 1.2);
  for (let k = 0; k < 70; k++) {
    const s = hasard() * PISTE.L;
    const c = (hasard() < 0.5 ? -1 : 1) * (40 + hasard() * 120);
    const q = versMonde(s, c);
    const r = 4 + hasard() * 9;
    // (Pas sur une autre partie de la piste, ni dans le couloir de l'avion.)
    if (Math.abs(surPiste(q.x, q.z).lat) < 30 + r) continue;
    // Du fond du vide jusqu'à la surface de la mer.
    const pilier = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, SURFACE + 80, 7), roche);
    pilier.position.set(q.x, (SURFACE - 80) / 2, q.z);
    pilier.rotation.y = hasard() * 3;
    g.add(pilier);
    const anneau = new THREE.Mesh(new THREE.TorusGeometry(r * 0.92, 0.25, 6, 7), bande);
    anneau.rotation.x = Math.PI / 2;
    anneau.position.set(q.x, -10 + hasard() * 40, q.z);
    g.add(anneau);
  }
  const N = 1400;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const teintes = [new THREE.Color(CYAN), new THREE.Color(ROSE), new THREE.Color(0x7a5cff)];
  for (let k = 0; k < N; k++) {
    const q = versMonde(hasard() * PISTE.L, (hasard() - 0.5) * 300);
    pos.set([q.x, -50 + hasard() * 110, q.z], k * 3);
    const t = teintes[k % 3];
    col.set([t.r, t.g, t.b], k * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.add(new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.6, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false })));

  // Le décor des coins vides : tunnel néon, drones, cascades, planète.
  const zones = creerDecorZones();
  g.add(zones);
  // Le plafond : la mer vue d'en dessous, le dessous des îles, le puits.
  const plafond = creerPlafond();
  g.add(plafond);

  // Les cascades : au bout de chaque plateforme du canal (la lèvre d'un saut),
  // l'eau tombe dans le vide en un rideau qui défile.
  const rideau = toile(64, 256, (c, l, h) => {
    c.clearRect(0, 0, l, h);
    for (let k = 0; k < 70; k++) {
      const x = Math.random() * l;
      const d = c.createLinearGradient(0, 0, 0, h);
      d.addColorStop(0, "rgba(220,250,255,0.9)");
      d.addColorStop(1, "rgba(120,210,255,0)");
      c.fillStyle = d;
      c.fillRect(x, Math.random() * h * 0.3, 1 + Math.random() * 2, h);
    }
  });
  rideau.wrapT = THREE.RepeatWrapping;
  const matRideau = new THREE.MeshBasicMaterial({ map: rideau, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: DB, fog: false });
  for (const sa of PISTE.sauts) {
    if (!sa.eau) continue;
    const q = versMonde(sa.a);
    const chute = new THREE.Mesh(new THREE.PlaneGeometry(PISTE.largeur, 60), matRideau);
    chute.position.set(q.x, sa.h - 30, q.z);
    chute.rotation.y = q.cap;
    g.add(chute);
    // L'arrivée de l'autre côté : un bouillon d'écume au bord.
    if (sa.transfo) continue;
    const q2 = versMonde(sa.a + sa.n);
    const chute2 = chute.clone();
    chute2.position.set(q2.x, profil(sa.a + sa.n) - 30, q2.z);
    chute2.rotation.y = q2.cap;
    g.add(chute2);
  }
  eaux.push(rideau);

  // Le portail du relais : un grand anneau d'eau lumineuse qu'on traverse
  // en voiture… et dont on ressort en jet ski.
  const qr = versMonde(R);
  const portail = new THREE.Group();
  portail.position.set(qr.x, profil(R), qr.z);
  portail.rotation.y = qr.cap;
  const rayon = DEMI + 3;
  const arc = new THREE.Mesh(new THREE.TorusGeometry(rayon, 0.7, 12, 64, Math.PI), neon(0x6fe3ff, 2.2));
  portail.add(arc);
  const voileEau = toile(256, 256, (c, l, h) => {
    const d = c.createRadialGradient(l / 2, h, 10, l / 2, h, l * 0.7);
    d.addColorStop(0, "rgba(160,240,255,0.15)");
    d.addColorStop(0.8, "rgba(60,170,255,0.45)");
    d.addColorStop(1, "rgba(60,170,255,0)");
    c.fillStyle = d;
    c.fillRect(0, 0, l, h);
    c.strokeStyle = "rgba(255,255,255,0.35)";
    c.lineWidth = 2;
    for (let k = 1; k < 7; k++) {
      c.beginPath();
      c.arc(l / 2, h, (k * l) / 12, Math.PI, 0);
      c.stroke();
    }
  });
  const membrane = new THREE.Mesh(
    new THREE.CircleGeometry(rayon - 0.3, 48, 0, Math.PI),
    new THREE.MeshBasicMaterial({ map: voileEau, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: DB }),
  );
  portail.add(membrane);
  const panneauRelais = toile(512, 96, (c, l, h) => {
    c.fillStyle = "rgba(4,24,40,0.88)";
    c.fillRect(0, 0, l, h);
    c.fillStyle = "#8ff4ff";
    c.font = "bold 54px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("🌊 RELAIS JET SKI 🌊", l / 2, h / 2 + 3);
  });
  const enseigneRelais = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), new THREE.MeshBasicMaterial({ map: panneauRelais, side: DB }));
  enseigneRelais.position.set(0, rayon + 2.2, -0.3);
  enseigneRelais.rotation.y = Math.PI; // face aux voitures qui arrivent
  portail.add(enseigneRelais);
  g.add(portail);

  // Les vagues qui roulent : une nappe d'eau maillée, soulevée à chaque image
  // par la même formule que la physique (au chrono de la course).
  const NL = 14;
  const bordEau = DEMI - 0.8;
  // (Moins lumineuse par elle-même que le reste du canal : le relief se lit.)
  const matVagues = matEau.clone();
  matVagues.vertexColors = true;
  matVagues.emissiveIntensity = 0.55;
  // L'écume des crêtes brille aussi (la couleur des sommets teinte la lueur).
  matVagues.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;");
  };
  const nappes = PISTE.vagues.map((V) => {
    const NS = Math.ceil(V.long);
    const coord = [];
    const posV = new Float32Array((NS + 1) * (NL + 1) * 3);
    const colV = new Float32Array(posV.length).fill(1);
    const uvV = [];
    const idxV = [];
    for (let k = 0; k <= NS; k++) {
      const sv = V.s + (V.long * k) / NS;
      for (let c = 0; c <= NL; c++) {
        const lat = -bordEau + (2 * bordEau * c) / NL;
        const q = versMonde(sv, lat);
        const n = k * (NL + 1) + c;
        posV.set([q.x, profil(sv) + 0.02, q.z], n * 3);
        coord.push(sv, lat, profil(sv) + 0.02);
        uvV.push(c / NL, sv / 18);
        if (k < NS && c < NL) idxV.push(n, n + 1, n + NL + 1, n + 1, n + NL + 2, n + NL + 1);
      }
    }
    const geoV = new THREE.BufferGeometry();
    geoV.setAttribute("position", new THREE.BufferAttribute(posV, 3));
    geoV.setAttribute("color", new THREE.BufferAttribute(colV, 3));
    geoV.setAttribute("uv", new THREE.Float32BufferAttribute(uvV, 2));
    geoV.setIndex(idxV);
    const nappe = new THREE.Mesh(geoV, matVagues);
    nappe.frustumCulled = false;
    g.add(nappe);
    return { V, coord, posV, colV, geoV };
  });
  // (Seules les vagues proches sont recalculées.)
  const majVagues = (temps, ici = null) => {
    for (const { V, coord, posV, colV, geoV } of nappes) {
      if (ici !== null && (ici < V.s - 250 || ici > V.s + V.long + 80)) continue;
      for (let n = 0; n < coord.length / 3; n++) {
        const h = vague(coord[n * 3], coord[n * 3 + 1], temps);
        posV[n * 3 + 1] = coord[n * 3 + 2] + h;
        // La crête blanchit (l'écume).
        const f = (h / V.h) ** 2;
        colV[n * 3] = 1.25 + 4 * f;
        colV[n * 3 + 1] = 1.25 + 1.8 * f;
        colV[n * 3 + 2] = 1.25 + 0.8 * f;
      }
      geoV.attributes.position.needsUpdate = true;
      geoV.attributes.color.needsUpdate = true;
      geoV.computeVertexNormals();
    }
  };
  majVagues(0);

  // Les geysers : un disque qui bouillonne, puis une colonne d'eau qui
  // jaillit (au même moment que dans la physique).
  const jetEau = rideau.clone();
  jetEau.needsUpdate = true;
  jetEau.repeat.set(3, 1);
  eaux.push(jetEau);
  const matJet = new THREE.MeshBasicMaterial({ map: jetEau, color: 0xbff4ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: DB, fog: false });
  const bulles = toile(128, 128, (c, l, h) => {
    const d = c.createRadialGradient(l / 2, h / 2, 4, l / 2, h / 2, l / 2);
    d.addColorStop(0, "rgba(230,252,255,0.95)");
    d.addColorStop(0.55, "rgba(120,220,255,0.55)");
    d.addColorStop(1, "rgba(60,170,255,0)");
    c.fillStyle = d;
    c.fillRect(0, 0, l, h);
    c.fillStyle = "rgba(255,255,255,0.9)";
    for (let k = 0; k < 40; k++) {
      c.beginPath();
      c.arc(l / 2 + (Math.random() - 0.5) * l * 0.7, h / 2 + (Math.random() - 0.5) * h * 0.7, 1 + Math.random() * 4, 0, Math.PI * 2);
      c.fill();
    }
  });
  const geoColonne = new THREE.CylinderGeometry(0.9, 1.8, 1, 18, 1, true).translate(0, 0.5, 0);
  const geoCouronne = new THREE.IcosahedronGeometry(1.6, 1);
  const matCouronne = new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  const geysers = PISTE.geysers.liste.map((gy) => {
    const q = versMonde(gy.s, gy.lat);
    const base = profil(gy.s) + 0.06;
    const disque = new THREE.Mesh(
      new THREE.CircleGeometry(PISTE.geysers.rayon, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: bulles, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    disque.position.set(q.x, base, q.z);
    const colonne = new THREE.Mesh(geoColonne, matJet);
    colonne.position.set(q.x, base, q.z);
    const couronne = new THREE.Mesh(geoCouronne, matCouronne);
    couronne.position.set(q.x, base, q.z);
    g.add(disque, colonne, couronne);
    return { gy, q, base, disque, colonne, couronne };
  });

  // Le méga-saut : une grande enseigne au pied de la rampe.
  const mega = PISTE.sauts.find((x) => x.mega);
  const panneauMega = toile(512, 96, (c, l, h) => {
    c.fillStyle = "rgba(40,22,0,0.9)";
    c.fillRect(0, 0, l, h);
    c.fillStyle = "#ffd25a";
    c.font = "bold 58px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("🚀 MÉGA-SAUT 🚀", l / 2, h / 2 + 3);
  });
  const enseigneMega = portique(mega.a - PISTE.rampe - 6, { hauteur: 10, couleur: neon(0xffc233, 2) });
  const plaqueMega = new THREE.Mesh(new THREE.PlaneGeometry(16, 3), new THREE.MeshBasicMaterial({ map: panneauMega, side: DB }));
  plaqueMega.position.set(0, 10.5, -0.4);
  plaqueMega.rotation.y = Math.PI;
  enseigneMega.add(plaqueMega);

  // Le passage secret de la cascade : deux piliers de roche cerclés de néon,
  // un linteau, un rideau d'eau entre les deux, et une lueur dorée derrière.
  const S = PISTE.secret;
  const yS = profil(S.s);
  const qS = versMonde(S.s, (S.piliers[0] + S.piliers[1]) / 2);
  const matRoche = new THREE.MeshStandardMaterial({ color: 0x2c3442, roughness: 0.85, metalness: 0.1, flatShading: true });
  for (const l of S.piliers) {
    const q = versMonde(S.s, l);
    const pilier = new THREE.Mesh(new THREE.CylinderGeometry(S.rayon, S.rayon * 1.3, 8, 8), matRoche);
    pilier.position.set(q.x, yS + 4, q.z);
    g.add(pilier);
    for (const hy of [1.2, 4, 6.8]) {
      const bague = new THREE.Mesh(new THREE.TorusGeometry(S.rayon * 1.25, 0.08, 6, 20).rotateX(Math.PI / 2), matNeon);
      bague.position.set(q.x, yS + hy, q.z);
      g.add(bague);
    }
  }
  const largeS = S.piliers[1] - S.piliers[0];
  const linteau = new THREE.Mesh(new THREE.BoxGeometry(largeS + 1.6, 0.9, 1.4), matRoche);
  linteau.position.set(qS.x, yS + 8.2, qS.z);
  linteau.rotation.y = qS.cap;
  g.add(linteau);
  const rideauSecret = new THREE.Mesh(new THREE.PlaneGeometry(largeS - 2 * S.rayon, 7.8), matRideau);
  rideauSecret.position.set(qS.x, yS + 3.9, qS.z);
  rideauSecret.rotation.y = qS.cap;
  g.add(rideauSecret);
  const lueur = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.12, 8, 28), neon(0xffc233, 2));
  const qL = versMonde(S.s + 4, (S.piliers[0] + S.piliers[1]) / 2);
  lueur.position.set(qL.x, profil(S.s + 4) + 2.2, qL.z);
  lueur.rotation.y = qL.cap;
  g.add(lueur);

  // Le slalom : des bouées rouge et blanc qui flottent, deux par porte, et
  // une arche néon fine entre elles.
  const B = PISTE.bouees;
  const matBouee = new THREE.MeshStandardMaterial({ color: 0xe8352b, emissive: 0x5a0d08, roughness: 0.5 });
  const matBlanc = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, emissive: 0x333333, roughness: 0.5 });
  const geoBouee = new THREE.CylinderGeometry(B.rayon, B.rayon * 1.1, 1.3, 14);
  const geoTete = new THREE.SphereGeometry(B.rayon * 0.9, 14, 10);
  const bouees = [];
  for (const porte of B.portes) {
    const q = versMonde(porte.s, porte.lat);
    const y = profil(porte.s);
    for (const c of [-1, 1]) {
      const qb = versMonde(porte.s, porte.lat + c * (B.demiPorte + B.rayon));
      const b = new THREE.Group();
      const corps = new THREE.Mesh(geoBouee, matBouee);
      const tete = new THREE.Mesh(geoTete, matBlanc);
      tete.position.y = 0.75;
      const bague = new THREE.Mesh(new THREE.TorusGeometry(B.rayon * 1.1, 0.07, 6, 18).rotateX(Math.PI / 2), matNeon);
      bague.position.y = 0.2;
      b.add(corps, tete, bague);
      b.position.set(qb.x, y + 0.3, qb.z);
      b.userData.y0 = y + 0.3;
      g.add(b);
      bouees.push(b);
    }
    const arche = new THREE.Mesh(new THREE.TorusGeometry(B.demiPorte + B.rayon, 0.07, 6, 32, Math.PI), neon(0x9dff3a, 1.8));
    arche.position.set(q.x, y + 0.9, q.z);
    arche.rotation.y = q.cap;
    g.add(arche);
  }

  // La transformation : une grande enseigne au pied de la dernière rampe.
  const panneauTransfo = toile(512, 96, (c, l, h) => {
    c.fillStyle = "rgba(40,10,0,0.9)";
    c.fillRect(0, 0, l, h);
    c.fillStyle = "#ff9a4a";
    c.font = "bold 52px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("🔥 ANNEAU DE FEU ✈️", l / 2, h / 2 + 3);
  });
  const enseigneTransfo = portique(TRANSFO.a - PISTE.rampe - 6, { hauteur: 10, couleur: neon(0xff6a1a, 2) });
  const plaqueTransfo = new THREE.Mesh(new THREE.PlaneGeometry(16, 3), new THREE.MeshBasicMaterial({ map: panneauTransfo, side: DB }));
  plaqueTransfo.position.set(0, 10.5, -0.4);
  plaqueTransfo.rotation.y = Math.PI;
  enseigneTransfo.add(plaqueTransfo);

  // Le vol : les anneaux dorés (boost plein, un élan), et le couloir dessiné
  // par de fins cadres néon tous les 60 m (on voit où aller, et jusqu'où).
  const anneauxVol = PISTE.anneaux.map((a) => {
    const q = versMonde(a.s, a.lat);
    const m = new THREE.Mesh(new THREE.TorusGeometry(VOL.rayonAnneau, 0.32, 8, 40), neon(0xffc233, 2));
    m.position.set(q.x, a.y, q.z);
    m.rotation.y = q.cap;
    const voile = new THREE.Mesh(
      new THREE.CircleGeometry(VOL.rayonAnneau, 32),
      new THREE.MeshBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, side: DB }),
    );
    m.add(voile);
    g.add(m);
    return m;
  });
  {
    const pts = [];
    const L = VOL.demiLarge;
    const H = VOL.demiHaut;
    for (let sv = VOL.debut + 40; sv < PISTE.arrivee - 30; sv += 60) {
      const y = hauteurVol(sv);
      const coins = [[-L, -H], [L, -H], [L, H], [-L, H]].map(([l, h]) => {
        const q = versMonde(sv, l);
        return [q.x, y + h, q.z];
      });
      for (let k = 0; k < 4; k++) {
        // Des coins seulement (en L), pas le cadre entier : plus léger à l'œil.
        const a = coins[k];
        for (const b of [coins[(k + 1) % 4], coins[(k + 3) % 4]]) {
          pts.push(...a, a[0] + (b[0] - a[0]) * 0.18, a[1] + (b[1] - a[1]) * 0.18, a[2] + (b[2] - a[2]) * 0.18);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x7ff0ff, transparent: true, opacity: 0.7, fog: false })));
  }

  // La cheminée du volcan : des rochers en saillie (des secteurs de roche
  // qui avancent depuis la paroi), des anneaux dorés couchés, et tout en
  // haut la sortie du cratère : un disque de jour, cerclé d'un damier.
  {
    const C = PISTE.cheminee;
    const matRocher = new THREE.MeshStandardMaterial({ color: 0x3a2520, emissive: 0x4a1606, roughness: 0.9, flatShading: true });
    const matBraise = neon(0xff8a30, 1.6);
    for (const r of C.rochers) {
      const forme = new THREE.Shape();
      const a0 = r.a - r.large;
      const a1 = r.a + r.large;
      const dedans = C.rayon - 2.6;
      const dehors = C.paroi + 1;
      forme.absarc(0, 0, dehors, a0, a1, false);
      forme.absarc(0, 0, dedans, a1, a0, true);
      const geo = new THREE.ExtrudeGeometry(forme, { depth: 1.6, bevelEnabled: false, curveSegments: 18 }).rotateX(Math.PI / 2);
      const m = new THREE.Mesh(geo, matRocher);
      m.position.set(C.x, r.y + 0.8, C.z);
      g.add(m);
      // Le bord qui rougeoie (on le voit venir).
      const bord = new THREE.Mesh(new THREE.TorusGeometry(dedans, 0.12, 6, 24, 2 * r.large).rotateX(Math.PI / 2), matBraise);
      bord.rotation.y = -a0;
      bord.position.set(C.x, r.y + 0.8, C.z);
      g.add(bord);
    }
    for (const a of C.anneaux) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.25, 8, 32).rotateX(Math.PI / 2), neon(0xffc233, 2));
      m.position.set(C.x + Math.cos(a.a) * C.rayon, a.y, C.z + Math.sin(a.a) * C.rayon);
      g.add(m);
      anneauxVol.push(m);
    }
    const jour = new THREE.Mesh(
      new THREE.CircleGeometry(C.paroi + 0.5, 40).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xf4fbff, side: DB, fog: false }),
    );
    jour.position.set(C.x, C.haut + 5, C.z);
    g.add(jour);
    const fin = new THREE.Mesh(new THREE.TorusGeometry(C.paroi, 0.7, 8, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: damier }));
    damier.repeat.set(6, 1);
    fin.position.set(C.x, C.haut, C.z);
    g.add(fin);
  }

  // Le canal vivant, au chrono de la course.
  const animerCanal = (temps, embruns, ici, t) => {
    majVagues(temps, ici);
    for (const x of geysers) {
      const p = jet(x.gy, temps);
      const alerte = p === 0 && jet(x.gy, temps + 0.6) > 0;
      const h = p > 0 ? 10 * Math.min(1, p * 5) * (p > 0.8 ? (1 - p) / 0.2 : 1) : alerte ? 0.9 : 0.25;
      x.colonne.scale.set(1, Math.max(0.05, h), 1);
      x.couronne.position.y = x.base + h;
      x.couronne.scale.setScalar(0.4 + Math.min(1, h / 6));
      x.disque.material.opacity = alerte ? 0.6 + 0.4 * Math.sin(temps * 40) : p > 0 ? 1 : 0.55 + 0.1 * Math.sin(temps * 6 + x.gy.phase);
      x.disque.scale.setScalar(alerte ? 1.15 : 1);
      if (p > 0.1 && p < 0.85 && embruns && Math.random() < 0.7) {
        const a = Math.random() * Math.PI * 2;
        embruns.lancer({
          x: x.q.x, y: x.base + h, z: x.q.z, vx: Math.cos(a) * 3, vz: Math.sin(a) * 3, vy: 1 + Math.random() * 3,
          vie: 0.8, taille: 1.4, echelle: (k2) => 1 - k2,
        });
      }
    }
    lueur.rotation.z = temps * 2;
    for (const [k, b] of bouees.entries()) {
      b.position.y = b.userData.y0 + 0.12 * Math.sin(t * 2.2 + k);
      b.rotation.z = 0.08 * Math.sin(t * 1.7 + k * 2);
    }
    // Le vol : l'anneau de feu crépite, les anneaux palpitent.
    if (cerceauFeu) cerceauFeu.userData.animer(t, embruns);
    for (const [k, a] of anneauxVol.entries()) {
      const f = 1 + 0.06 * Math.sin(t * 5 + k);
      // (Ceux du couloir sont debout et tournent ; ceux de la cheminée, couchés.)
      if (k < PISTE.anneaux.length) {
        a.scale.set(f, f, 1);
        a.rotation.z = t * 0.8 + k;
      } else a.scale.set(f, 1, f);
    }
  };

  g.userData = { feux, cerceaux, chevrons, tubes, zones, plafond, eaux, membrane, animerCanal };
  return g;
}

// -------------------------------------------------------------- bolides --
// Un bolide (le nôtre, un adversaire ou le fantôme) : la caisse qui tourne
// autour de son centre, un halo de la couleur du joueur dessous, un nom.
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
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
  s.scale.set(3.2, 0.8, 1);
  return s;
}

function creerBolide(type, modele, { couleur = COULEURS_JOUEURS[0], nom = null, fantome = false } = {}) {
  const groupe = new THREE.Group();
  const caisse = new THREE.Group();
  caisse.rotation.order = "YXZ";
  groupe.add(caisse);
  const auto = type === "voiture" ? construireVoiture(modele ?? "sportive", { leger: fantome || !!nom }) : construireEngin(type);
  const u = auto.userData;
  const centre = u.centre ?? 0.35;
  auto.position.y = -centre;
  caisse.add(auto);
  // Le jet ski du canal : caché jusqu'au relais, où la voiture se transforme.
  const jet = construireJetski({ pilote: !fantome, couleur: new THREE.Color(couleur) });
  jet.scale.setScalar(1.25);
  jet.position.y = -centre - 0.1;
  jet.visible = false;
  caisse.add(jet);
  // L'avion de la 3e manche : caché jusqu'à l'anneau de feu. Sa carlingue
  // prend la couleur du joueur.
  const avion = construireAvion();
  avion.position.y = -centre;
  avion.visible = false;
  const teinte = new Map();
  avion.traverse((o) => {
    if (!o.isMesh || !o.material?.color || o.material.color.getHex() !== 0xd8392f) return;
    if (!teinte.has(o.material)) {
      const m = o.material.clone();
      m.color.set(couleur);
      teinte.set(o.material, m);
    }
    o.material = teinte.get(o.material);
    o.castShadow = false;
  });
  avion.traverse((o) => (o.castShadow = false));
  caisse.add(avion);
  if (fantome) {
    const m = new THREE.MeshBasicMaterial({ color: 0x9ff3ff, transparent: true, opacity: 0.22, depthWrite: false });
    for (const modele3d of [auto, jet, avion]) {
      modele3d.traverse((o) => {
        if (o.isMesh) o.material = m;
      });
    }
  }
  // L'éclat de la transformation : une bulle d'eau lumineuse qui gonfle et
  // une onde au ras de l'eau.
  const matEclat = new THREE.MeshBasicMaterial({ color: 0xbff8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const eclat = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), matEclat);
  const onde = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 40).rotateX(-Math.PI / 2), matEclat.clone());
  eclat.visible = onde.visible = false;
  groupe.add(eclat, onde);
  let enEau = false;
  let enVol = false;
  let tEclat = 9;
  let houle = Math.random() * 6;
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(1.6, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(couleur), transparent: true, opacity: fantome ? 0.15 : 0.45, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  halo.position.y = -centre + 0.05;
  caisse.add(halo);
  // Le blindage : une coque d'acier bleutée autour du bolide (un dôme léger et
  // ses arêtes), qui palpite tant qu'il protège.
  const cage = new THREE.Group();
  const forme = new THREE.IcosahedronGeometry(1, 1);
  forme.scale(((u.largeur ?? 1.4) + 1) / 2, 0.95, ((u.longueur ?? 2.2) + 1.2) / 2);
  const coque = new THREE.Mesh(forme, new THREE.MeshBasicMaterial({ color: 0x8fd3ff, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const aretes = new THREE.LineSegments(new THREE.EdgesGeometry(forme), new THREE.LineBasicMaterial({ color: 0xd8f1ff, transparent: true, opacity: 0.8 }));
  cage.add(coque, aretes);
  cage.position.y = 0.3;
  cage.visible = false;
  caisse.add(cage);
  let nomSprite = null;
  if (nom) {
    nomSprite = etiquette(nom, couleur);
    groupe.add(nomSprite);
  }
  const haut = new THREE.Vector3();
  const eu = new THREE.Euler(0, 0, 0, "YXZ");
  let inclinaison = 0;
  let roulis = 0;
  const pilote = u.pilote;

  // `st` : x, y, z (le point de contact), cap, tangage, salto (tours),
  // volant, v, enLair, boucle, engin.
  function poser(st, dt) {
    // Au relais : voiture ↔ jet ski (vers l'avant, avec l'éclat).
    const eau = st.s !== undefined && st.s >= PISTE.relais && !st.boucle;
    // À l'anneau de feu : jet ski → avion (l'éclat vire à l'orange).
    const vol = !!st.avion || (st.avion === undefined && st.s !== undefined && st.s >= VOL.debut);
    if (vol !== enVol) {
      enVol = vol;
      if (vol) {
        tEclat = 0;
        matEclat.color.setHex(0xffa040);
      }
    }
    if (eau !== enEau) {
      enEau = eau;
      if (eau) {
        tEclat = 0;
        matEclat.color.setHex(0xbff8ff);
      }
    }
    auto.visible = !enEau && !enVol;
    jet.visible = enEau && !enVol;
    avion.visible = enVol;
    halo.visible = !enVol;
    if (enVol) avion.userData.tourner(8 + (st.v ?? 30) * 2.2, dt);
    tEclat += dt;
    eclat.visible = tEclat < 0.7;
    onde.visible = eclat.visible && !enVol;
    if (eclat.visible) {
      const k = tEclat / 0.7;
      eclat.position.set(st.x, st.y + 0.8, st.z);
      eclat.scale.setScalar(1 + k * 4);
      eclat.material.opacity = (1 - k) * 0.7;
      onde.position.set(st.x, st.y + 0.08, st.z);
      onde.scale.setScalar(1.5 + k * 9);
      onde.material.opacity = (1 - k) * 0.9;
    }
    const deuxRoues = !!u.cabre && !enEau && !enVol;
    // Le dévers des murs relevés.
    let devers = 0;
    // (En avion, `roulis` est l'inclinaison dans les virages, vers l'intérieur.)
    const dansTube = !!st.roulis && !enVol;
    if (enVol) devers = -(st.roulis ?? 0);
    else if (dansTube) devers = st.roulis;
    else if (!st.enLair && !st.boucle && st.s !== undefined) {
      const d = hauteurPiste(st.s, st.lat + 0.6);
      const g = hauteurPiste(st.s, st.lat - 0.6);
      if (d !== null && g !== null) devers = Math.atan2(d - g, 1.2);
    }
    roulis = dansTube || enVol ? devers : roulis + (Math.atan2(Math.sin(devers - roulis), Math.cos(devers - roulis))) * Math.min(1, dt * 10);
    inclinaison += (penche({ engin: type, volant: st.volant ?? 0, v: st.v ?? 0, enLair: st.enLair }) - inclinaison) * Math.min(1, dt * 7);
    auto.rotation.z = deuxRoues ? inclinaison : 0;
    const salto = (st.salto ?? 0) * Math.PI * 2;
    cage.visible = (st.bouclier ?? 0) > 0;
    if (cage.visible) {
      const f = st.bouclier < 1.5 ? 0.5 + 0.5 * Math.sin(st.bouclier * 25) : 1; // clignote avant de s'éteindre
      coque.material.opacity = 0.18 * f;
      aretes.material.opacity = 0.8 * f;
      cage.rotation.y += dt * 0.8;
    }
    eu.set(-(st.tangage ?? 0) - salto, st.cap + (st.vrille ?? 0), -roulis + (deuxRoues ? 0 : -(st.volant ?? 0) * 0.05 * Math.min(1, (st.v ?? 0) / 15)));
    caisse.rotation.copy(eu);
    // Au sol (et dans les loopings) la caisse est posée sur ses roues ; en
    // l'air, elle tourne autour de son centre.
    if (st.enLair && !st.boucle && !dansTube) haut.set(0, 1, 0);
    else haut.set(0, 1, 0).applyEuler(eu);
    caisse.position.set(st.x + haut.x * centre, st.y + haut.y * centre, st.z + haut.z * centre);
    // Sur l'eau, le jet ski danse un peu sur les vaguelettes.
    if (enEau && !st.enLair && !dansTube) {
      houle += dt * (5 + Math.min(4, (st.v ?? 0) / 8));
      caisse.position.y += 0.07 * Math.sin(houle);
      caisse.rotation.x += 0.035 * Math.sin(houle + 1.2) - 0.06 * Math.min(1, (st.v ?? 0) / 25); // le nez se lève
    }
    if (nomSprite) nomSprite.position.set(st.x, st.y + 2.6, st.z);
    for (const r of u.roues) r.rotation.x += ((st.v ?? 0) * dt) / (r.userData.r ?? ROUE);
    for (const p of u.pivots) p.rotation.y = -(st.volant ?? 0) * (u.braquage ?? 0.42);
    if (u.volantKart) u.volantKart.rotation.z = -(st.volant ?? 0) * 1.4;
    if (u.cabre) u.cabre.rotation.x = 0;
    if (pilote) {
      const vite = Math.min(1, Math.max(0, st.v ?? 0) / 25);
      if (deuxRoues) {
        pilote.haut.rotation.z = inclinaison * 0.5;
        pilote.haut.rotation.x = vite * 0.14 - (st.enLair ? 0.2 : 0);
        pilote.tete.rotation.z = -inclinaison * 0.7;
      } else pilote.haut.rotation.z = -(st.volant ?? 0) * 0.12 * vite;
      pilote.tete.rotation.y = -(st.volant ?? 0) * 0.4;
    }
    if (u.feu) u.feu.emissiveIntensity = st.freine ? 2.4 : 0.9;
    if (u.phare) u.phare.emissiveIntensity = 2.2;
  }
  return { groupe, caisse, u, centre, poser, type, modele, enEau: () => enEau, enVol: () => enVol };
}

// ------------------------------------------------------------ la course --
export function creerCourse() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070f);
  scene.fog = new THREE.Fog(0x05070f, 120, 420);
  scene.add(new THREE.HemisphereLight(0x8fb8ff, 0x24133a, 1.5));
  const lumiere = new THREE.DirectionalLight(0xffffff, 1.3);
  lumiere.position.set(30, 80, 20);
  scene.add(lumiere, lumiere.target);
  // Sur ordinateur, les bolides portent leur ombre sur la piste (la lumière
  // suit le nôtre, comme le soleil du village).
  if (HAUTE) {
    lumiere.castShadow = true;
    lumiere.shadow.mapSize.set(2048, 2048);
    Object.assign(lumiere.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 160 });
    lumiere.shadow.bias = -0.0006;
    lumiere.shadow.normalBias = 0.04;
  }
  let decor = null;

  const camera = new THREE.PerspectiveCamera(64, 1, 0.1, 1200);
  let fovBase = 64;
  const vise = new THREE.Vector3();
  const but = new THREE.Vector3();
  let capCamera = 0;
  let hauteurCam = 0;
  let secousse = 0;
  let cine = 0; // au méga-saut, la caméra prend du recul et passe sur le côté
  let ralenti = 1;

  let s = null; // notre bolide (core)
  let moi = null; // son modèle
  let compte = 0; // le compte à rebours (s)
  let dernierCompte = null;
  let fantome = null; // { poses, modele } : le meilleur temps à battre
  let ombreFantome = null;
  let indiceFantome = null;
  let enregistrement = null;
  const adversaires = new Map(); // id → { modele, cible, vu, st }
  // Les armes (mode Bagarre, ou entre amis) et les robots (Bagarre en solo).
  let armes = false;
  let combat = null;
  let moiId = "moi";
  let rangMoi = 0;
  let robots = []; // { id, nom, rang, e, modele, ia }
  const rendu = creerCombat(scene);

  const flammes = creerParticules(40, new THREE.IcosahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: 0x5ec8ff }));
  const etincelles = creerParticules(60, new THREE.IcosahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: 0xffd65a }));
  const lignes = creerLignesVitesse();
  // Les embruns du jet ski (le canal) : une gerbe blanche derrière, une grosse au relais.
  const embruns = creerParticules(140, new THREE.IcosahedronGeometry(0.12, 0), new THREE.MeshBasicMaterial({ color: 0xe6fbff }));
  scene.add(flammes.mesh, etincelles.mesh, lignes.mesh, embruns.mesh);
  let minuterie = 0;
  let rafale = 0;

  function cadrer(dt) {
    const k = dt === null ? 1 : Math.min(1, dt * 4);
    const D = s.avion ? 8.5 : moi.u.camera?.distance ?? 5;
    const H = s.avion ? 2.4 : moi.u.camera?.hauteur ?? 1.9;
    if (s.cheminee) {
      // Dans la cheminée du volcan : la caméra dans l'axe, sous l'avion, le
      // regard vers le haut (la sortie) ; elle tourne avec lui autour du
      // puits, l'avion reste en bas de l'image.
      const C = PISTE.cheminee;
      const ux = Math.cos(s.cheminee.a);
      const uz = Math.sin(s.cheminee.a);
      but.set(C.x - ux * 2, s.y - 11, C.z - uz * 2);
      if (dt === null) camera.position.copy(but);
      else camera.position.lerp(but, Math.min(1, dt * 6));
      vise.set(C.x + ux * 4.5, s.y + 12, C.z + uz * 4.5);
      camera.up.set(-ux, 0, -uz);
      camera.lookAt(vise);
      camera.fov += (fovBase + 6 - camera.fov) * Math.min(1, (dt ?? 1) * 3);
      camera.updateProjectionMatrix();
      capCamera = s.cap;
      hauteurCam = s.y;
      return;
    }
    camera.up.set(0, 1, 0);
    if (s.boucle) {
      // Dans un looping : la caméra passe sur le côté (à gauche, côté entrée)
      // et regarde la voiture faire le tour.
      const b = PISTE.boucles[s.boucle.b];
      const pied = versMonde(b.s, s.boucle.l0 - b.R - 16);
      const fx = Math.sin(pied.cap);
      const fz = Math.cos(pied.cap);
      but.set(pied.x - fx * 4, profil(b.s) + b.R * 0.9, pied.z - fz * 4);
      camera.position.lerp(but, Math.min(1, (dt ?? 1) * 5));
      vise.set(s.x, s.y + 0.5, s.z);
      camera.lookAt(vise);
      capCamera = pied.cap;
      hauteurCam = s.y;
      return;
    }
    if (s.tube) {
      // Dans un tube : la caméra file derrière, entre l'axe et la voiture
      // (elle tourne un peu avec elle), et regarde devant la voiture.
      const sa = PISTE.sauts[s.tube.k];
      const ici = centreTube(sa, s.tube.u);
      const qi = versMonde(ici.s, 0);
      const ox = s.x - qi.x;
      const oy = s.y - ici.y;
      const oz = s.z - qi.z;
      const c = centreTube(sa, Math.max(sa.tube.s0 - 6, s.tube.u - 7.5));
      const q = versMonde(c.s, 0);
      but.set(q.x + ox * 0.55, c.y + oy * 0.55, q.z + oz * 0.55);
      camera.position.lerp(but, Math.min(1, (dt ?? 1) * 8));
      const devant = centreTube(sa, s.tube.u + 10);
      const qd = versMonde(devant.s, 0);
      vise.set(qd.x + ox * 0.6, devant.y + oy * 0.6, qd.z + oz * 0.6);
      camera.lookAt(vise);
      capCamera = s.cap;
      hauteurCam = s.y;
      return;
    }
    if (s.viseur) {
      // La lunette du sniper : au-dessus du capot, dans l'axe de la mire,
      // zoomée.
      const dir = s.cap + s.viseur.angle;
      const fx = Math.sin(dir);
      const fz = Math.cos(dir);
      but.set(s.x + Math.sin(s.cap) * 1.2, s.y + 1.4, s.z + Math.cos(s.cap) * 1.2);
      if (dt === null) camera.position.copy(but);
      else camera.position.lerp(but, Math.min(1, dt * 14));
      vise.set(s.x + fx * 120, s.y + 1.1, s.z + fz * 120);
      camera.lookAt(vise);
      camera.fov += (24 - camera.fov) * (dt === null ? 1 : Math.min(1, dt * 10));
      camera.updateProjectionMatrix();
      capCamera = s.cap;
      hauteurCam = s.y;
      return;
    }
    const cible = s.chute > 0 ? capCamera : s.v < -1 ? s.cap : s.dir;
    capCamera += Math.atan2(Math.sin(cible - capCamera), Math.cos(cible - capCamera)) * k;
    const fx = Math.sin(capCamera);
    const fz = Math.cos(capCamera);
    const recul = D + (s.enLair ? Math.min(2.5, s.tAir * 1.5) : 0) + Math.max(0, s.v - 25) * 0.05 + 7 * cine;
    const y = s.chute > 0 ? Math.max(s.y, -4) : s.y;
    hauteurCam = dt === null ? y : hauteurCam + (y - hauteurCam) * Math.min(1, dt * (s.avion ? 6 : s.enLair ? 2.5 : 8));
    but.set(s.x - fx * recul - fz * 7 * cine, hauteurCam + H + (s.enLair ? 1 : 0) + 2.5 * cine, s.z - fz * recul + fx * 7 * cine);
    if (dt === null) camera.position.copy(but);
    else camera.position.lerp(but, Math.min(1, dt * 7));
    const loin = 4 + Math.max(0, s.v) * 0.14;
    vise.set(s.x + fx * loin, (hauteurCam + s.y) / 2 + 0.7, s.z + fz * loin);
    if (secousse > 0 && dt) {
      vise.x += (Math.random() - 0.5) * secousse;
      vise.y += (Math.random() - 0.5) * secousse;
      secousse = Math.max(0, secousse - dt * 1.6);
    }
    camera.lookAt(vise);
    const fov = fovBase + Math.max(0, s.v - 10) * 0.45 + (s.booste || s.pad > 0 ? 7 : 0);
    camera.fov += (fov - camera.fov) * (dt === null ? 1 : Math.min(1, dt * 3));
    camera.updateProjectionMatrix();
  }

  // `options` : { engin, modele, rang, couleur, nom, fantome (poses), compte (s) }.
  function demarrer(options = {}) {
    if (!decor) {
      decor = construireCaverne();
      scene.add(decor);
      // La piste et ses murs reçoivent les ombres des bolides (sur ordinateur).
      if (HAUTE) decor.traverse((o) => {
        if (o.isMesh && o.material?.isMeshStandardMaterial && !o.material.vertexColors) o.receiveShadow = true;
      });
    }
    const type = options.engin ?? "voiture";
    if (!moi || moi.type !== type || moi.modele !== options.modele || moi.couleur !== options.couleur) {
      if (moi) scene.remove(moi.groupe);
      moi = creerBolide(type, options.modele, { couleur: options.couleur ?? COULEURS_JOUEURS[0] });
      moi.couleur = options.couleur;
      scene.add(moi.groupe);
    }
    s = nouveauBolide(options.rang ?? 0, type);
    compte = options.compte ?? 3;
    dernierCompte = null;
    enregistrement = nouveauFantome();
    if (ombreFantome) scene.remove(ombreFantome.groupe);
    ombreFantome = null;
    indiceFantome = null;
    fantome = options.fantome ?? null;
    if (fantome?.poses?.length) {
      ombreFantome = creerBolide(type, options.modele, { fantome: true, couleur: "#9ff3ff" });
      scene.add(ombreFantome.groupe);
    }
    for (const a of adversaires.values()) scene.remove(a.modele.groupe);
    adversaires.clear();
    armes = !!options.armes;
    moiId = options.moiId ?? "moi";
    rangMoi = options.rang ?? 0;
    combat = armes ? { ...nouveauCombat(), t: 0 } : null;
    rendu.vider();
    for (const r of robots) scene.remove(r.modele.groupe);
    robots = [];
    const places = [0, 1, 2, 3].filter((k) => k !== (options.rang ?? 0));
    const enginsRobots = ["voiture", "moto", "kart", "scooter"];
    for (let k = 0; k < (options.robots ?? 0); k++) {
      const rang = places[k];
      const engin = enginsRobots[(k + rang) % 4];
      const id = `robot${k + 1}`;
      const modele = creerBolide(engin, "sportive", { couleur: COULEURS_JOUEURS[rang], nom: `🤖 ${NOMS_ROBOTS[k]}` });
      scene.add(modele.groupe);
      const e = nouveauBolide(rang, engin);
      modele.poser(e, 0);
      robots.push({ id, nom: NOMS_ROBOTS[k], rang, engin, e, modele, ia: nouveauRobot(id) });
    }
    flammes.vider();
    etincelles.vider();
    embruns.vider();
    cine = 0;
    ralenti = 1;
    capCamera = s.cap;
    moi.poser(s, 0);
    cadrer(null);
    allumerFeux(compte);
  }

  function allumerFeux(c) {
    if (!decor) return;
    const allumes = c > 0 ? Math.min(3, 4 - Math.ceil(c)) : 3;
    decor.userData.feux.forEach((f, k) => f.material.color.setHex(c <= 0 ? 0x40ff90 : k < allumes ? 0xff3030 : 0x331010));
  }

  // Le compte à rebours repart (une revanche, ou le départ donné par l'hôte).
  function relancer(options = {}) {
    demarrer({ engin: moi?.type, modele: moi?.modele, couleur: moi?.couleur, fantome, armes, robots: robots.length, moiId, rang: rangMoi, ...options });
  }

  function arreter() {
    const bilan = s ? { temps: s.fini, saltos: s.saltos, sauts: s.sauts, poses: s.fini !== null ? enregistrement.poses : null } : null;
    s = null;
    return bilan;
  }

  // Les adversaires : la dernière position connue de chacun (reçue du réseau).
  function majAdversaires(liste) {
    const vus = new Set();
    for (const a of liste) {
      vus.add(a.id);
      let x = adversaires.get(a.id);
      if (!x || x.modele.type !== a.engin) {
        if (x) scene.remove(x.modele.groupe);
        x = { modele: creerBolide(a.engin ?? "voiture", a.modele, { couleur: a.couleur, nom: a.nom }), st: { ...a }, cible: a, vu: 0 };
        scene.add(x.modele.groupe);
        adversaires.set(a.id, x);
      }
      x.cible = a;
      x.vu = 0;
    }
    for (const [id, x] of adversaires) {
      if (!vus.has(id)) {
        scene.remove(x.modele.groupe);
        adversaires.delete(id);
      }
    }
  }

  // Où sont les autres maintenant : on prolonge leur dernière position à
  // leur vitesse (le réseau a un peu de retard), et l'on glisse vers elle.
  function animerAdversaires(dt) {
    const autres = [];
    for (const x of adversaires.values()) {
      x.vu += dt;
      const c = x.cible;
      const avance = Math.min(0.25, x.vu);
      const tx = c.x + (c.vx ?? 0) * avance;
      const tz = c.z + (c.vz ?? 0) * avance;
      const k = Math.min(1, dt * 12);
      const st = x.st;
      const saut = Math.hypot(tx - st.x, tz - st.z) > 15 || c.boucle;
      st.x = saut ? tx : st.x + (tx - st.x) * k;
      st.z = saut ? tz : st.z + (tz - st.z) * k;
      st.y += (c.y - st.y) * (saut ? 1 : k);
      st.cap += Math.atan2(Math.sin(c.cap - st.cap), Math.cos(c.cap - st.cap)) * k;
      Object.assign(st, {
        tangage: c.tangage, salto: c.salto, volant: c.volant, v: c.v, enLair: c.enLair, boucle: c.boucle, s: c.s, lat: c.lat, roulis: c.roulis ?? 0, vrille: c.vrille ?? 0, bouclier: c.bouclier ?? 0,
        avion: !!c.avion, dy: c.dy ?? 0, tire: !!c.tire, cheminee: !!c.cheminee,
      });
      x.modele.poser(st, dt);
      autres.push({ x: st.x, y: st.y, z: st.z, vx: c.vx ?? 0, vz: c.vz ?? 0, boucle: c.boucle, tube: !!c.roulis && !c.avion });
    }
    return autres;
  }

  function animer(dt0, t, entrees) {
    if (!s) return [];
    // Le méga-saut : un léger ralenti au sommet, la caméra sur le côté (le
    // ralenti, seul ou contre les robots ; pas entre amis, pour rester à leur
    // rythme). Le chrono compte le temps de jeu : il n'y gagne rien.
    const enMega = s.enLair && !s.tube && !s.avion && s.chute === 0 && ((s.s > MEGA.a - 5 && s.s < MEGA.a + MEGA.n + 60) || s.s > TRANSFO.a - 5);
    cine += ((enMega ? 1 : 0) - cine) * Math.min(1, dt0 * 2.5);
    const lent = enMega && adversaires.size === 0 && s.tAir > 0.4 && s.tAir < 2.4 ? 0.5 : 1;
    ralenti += (lent - ralenti) * Math.min(1, dt0 * 4);
    const dt = dt0 * ralenti;
    const evenements = [];
    // Le compte à rebours : 3, 2, 1, partez.
    if (compte > 0) {
      compte = Math.max(0, compte - dt);
      const n = Math.ceil(compte);
      if (n !== dernierCompte) {
        dernierCompte = n;
        evenements.push({ type: "compte", n });
        allumerFeux(compte);
      }
    }
    const distants = animerAdversaires(dt);
    const enCourse = compte <= 0;
    // Les voitures en jeu, pour les armes : la nôtre et nos robots (réglés
    // ici), les autres joueurs (réglés chez eux).
    const voitures = () => {
      const v = [{ id: moiId, e: s, local: true }, ...robots.map((r) => ({ id: r.id, e: r.e, local: true }))];
      for (const [id, x] of adversaires) v.push({ id, e: { ...x.st, fini: x.cible.fini ?? null }, local: false });
      const ordre = classement(v.map((x) => ({ id: x.id, s: x.e.s ?? 0, fini: x.e.fini ?? null })));
      for (const x of v) {
        x.place = ordre.findIndex((o) => o.id === x.id);
        x.n = v.length;
      }
      return v;
    };
    if (combat && enCourse) {
      combat.t += dt;
      // En avion : le missile se recharge, les mitrailleuses tirent seules.
      const vA = voitures();
      for (const ev of armerAvions(combat, vA, dt)) {
        if (ev.type === "boum") {
          for (const t2 of ev.touches) {
            if (t2.id === moiId) {
              evenements.push({ type: t2.effet, par: ev.auteur, arme: "canon" });
              if (t2.effet === "touche") secousse = Math.max(secousse, 0.5);
            } else if (ev.auteur === moiId) evenements.push({ type: "touche-autre", id: t2.id, effet: t2.effet, nom: robots.find((x) => x.id === t2.id)?.nom });
          }
          const q = versMonde(ev.s, ev.lat);
          rendu.exploser(q.x, ev.y - 0.5, q.z, 0.4);
        } else if (ev.id === moiId) evenements.push(ev);
      }
      // Les balles traçantes de ceux qui tirent (nous, les robots, les autres).
      if ((rafale -= dt) <= 0) {
        rafale = 0.05;
        for (const v of vA) {
          if (!v.e.tire || !enAvion(v.e)) continue;
          const cible = vA.find((o) => o.id !== v.id && enAvion(o.e) && dansLaMire(v.e, o.e));
          const fx = Math.sin(v.e.cap);
          const fz = Math.cos(v.e.cap);
          const de = { x: v.e.x + fx * 2.2, y: v.e.y, z: v.e.z + fz * 2.2 };
          const vers = cible ? { x: cible.e.x, y: cible.e.y, z: cible.e.z } : { x: v.e.x + fx * 90, y: v.e.y, z: v.e.z + fz * 90 };
          rendu.mitrailler(de, vers);
        }
      }
      for (const ev of ramasser(combat, voitures(), combat.t)) if (ev.id === moiId) evenements.push(ev);
      // Au sniper, on vise (2,5 s, la voiture en pilote auto) ; le temps
      // écoulé ou un 2e appui fait partir le coup.
      const feu = s.viseur ? viser(s, entrees, voitures(), dt, moiId) === "feu" : false;
      if ((entrees.arme || feu) && s.arme) {
        const v = voitures();
        const u = utiliser(combat, v[0], v, combat.t, { visee: true });
        if (u.tir) evenements.push({ type: "tir-reseau", tir: u.tir });
        evenements.push(...u.ev);
      }
    }
    const pose = (e) => ({ x: e.x, y: e.y, z: e.z, ...vitesseSol(e), boucle: e.boucle, tube: e.tube });
    const r = pasCourse(s, s.viseur ? pilotageAuto(s) : entrees, dt, [...distants, ...robots.map((x) => pose(x.e))], !enCourse);
    s = r.etat;
    evenements.push(...r.evenements);
    // Les robots.
    for (const rb of robots) {
      let ent = { gaz: false, frein: false, gauche: false, droite: false, boost: false, saut: false };
      if (enCourse) {
        const v = voitures();
        ent = piloteRobot(rb.ia, rb.e, s, v, combat?.t ?? 0, dt);
        if (combat && ent.arme && rb.e.arme) utiliser(combat, v.find((x) => x.id === rb.id), v, combat.t);
      }
      const autresRb = [pose(s), ...distants, ...robots.filter((o) => o !== rb).map((o) => pose(o.e))];
      rb.e = pasCourse(rb.e, ent, dt, autresRb, !enCourse).etat;
      rb.modele.poser(rb.e, dt);
      rb.modele.groupe.visible = !(rb.e.chute > 0.8);
    }
    // Les tirs : ils avancent, explosent, touchent.
    if (combat) {
      const vv = voitures();
      for (const b of pasCombat(combat, vv, dt, combat.t)) {
        const q = placeTir(b);
        if (b.arme === "sniper") {
          const de = vv.find((x) => x.id === b.auteur)?.e;
          const vers = vv.find((x) => x.id === b.cible)?.e;
          if (de && vers) rendu.tracer(new THREE.Vector3(de.x, de.y + 1, de.z), new THREE.Vector3(vers.x, vers.y + 0.6, vers.z));
          if (vers) rendu.exploser(vers.x, vers.y, vers.z, 0.5);
        } else if (!b.eteinte) rendu.exploser(q.x, b.y, q.z, b.arme === "grenade" ? 1.5 : 1);
        const loin = Math.hypot(q.x - s.x, q.z - s.z);
        evenements.push({ type: "boum", arme: b.arme, loin });
        if (b.touches.length && !vv.find((x) => x.id === b.auteur)?.local) evenements.push({ type: "boum-reseau", pid: b.pid });
        for (const t2 of b.touches) {
          if (t2.id === moiId) evenements.push({ type: t2.effet, par: b.auteur, arme: b.arme });
          else if (b.auteur === moiId) evenements.push({ type: "touche-autre", id: t2.id, effet: t2.effet, nom: robots.find((x) => x.id === t2.id)?.nom });
          if (t2.id === moiId && t2.effet === "touche") secousse = Math.max(secousse, 0.6);
        }
      }
      for (const v of vv) if (v.e.touche > 0 && Math.random() < 0.5) rendu.fumer(v.e.x, v.e.y, v.e.z);
    }
    if (compte <= 0 && s.fini === null) enregistrer(enregistrement, s);
    if (ombreFantome) {
      const p = lireFantome(fantome.poses, s.temps);
      ombreFantome.groupe.visible = !!p && !p.fini;
      if (p) {
        // Où il en est sur la piste (pour qu'il passe en jet ski au relais lui aussi).
        const q = surPiste(p.x, p.z, indiceFantome);
        indiceFantome = q.i;
        ombreFantome.poser({ ...p, s: q.s, lat: q.lat, salto: 0, enLair: true, v: 25, roulis: Math.abs(p.roulis) > 0.02 ? p.roulis : 0 }, dt);
      }
    }
    for (const ev of r.evenements) {
      if (ev.type === "choc") secousse = Math.max(secousse, Math.min(0.5, 0.1 + ev.force * 0.02));
      if (ev.type === "atterrissage" || ev.type === "rate") secousse = Math.max(secousse, ev.type === "rate" ? 0.35 : 0.12);
      if (ev.type === "relais") {
        secousse = Math.max(secousse, 0.3);
        for (let k = 0; k < 60; k++) {
          const a = Math.random() * Math.PI * 2;
          const f = 4 + Math.random() * 7;
          embruns.lancer({
            x: s.x, y: s.y + 0.4, z: s.z, vx: Math.cos(a) * f + Math.sin(s.cap) * s.v * 0.6, vz: Math.sin(a) * f + Math.cos(s.cap) * s.v * 0.6,
            vy: 4 + Math.random() * 6, vie: 1, taille: 1.6, echelle: (k2) => 1 - k2,
          });
        }
      }
      if (ev.type === "repart" || ev.type === "boucle-fin") {
        capCamera = s.cap;
        cadrer(null);
      }
    }
    moi.poser({ ...s, freine: entrees.frein }, dt);
    // Dans la lunette du sniper, on ne voit pas sa propre voiture.
    moi.groupe.visible = !(s.chute > 0.8) && !(s.viseur && !s.boucle && !s.tube);

    // Flammes au boost, étincelles contre les murs.
    minuterie -= dt;
    const fx = Math.sin(s.cap);
    const fz = Math.cos(s.cap);
    if (minuterie <= 0) {
      minuterie = 0.04;
      if (s.booste || s.pad > 0) {
        const L = moi.u.longueur ?? 2;
        const pots = s.avion ? [{ x: 0, y: 0, z: -2.4 }] : moi.u.flammes ?? [{ x: -0.2, y: 0.22, z: -(L / 2 + 0.1) }, { x: 0.2, y: 0.22, z: -(L / 2 + 0.1) }];
        for (const q of pots) {
          flammes.lancer({
            x: s.x + fz * q.x + fx * q.z, y: s.y + q.y, z: s.z - fx * q.x + fz * q.z,
            vx: -fx * 3, vz: -fz * 3, vy: 0.2, vie: 0.3, taille: 1.2, echelle: (k) => 1 - k,
          });
        }
      }
      // Sur l'eau, la gerbe du jet ski (plus haute à fond).
      if (moi.enEau() && !s.enLair && !s.tube && s.v > 4) {
        for (const c of [-1, 1]) {
          embruns.lancer({
            x: s.x - fx * 1.3 + fz * c * 0.5, y: s.y + 0.2, z: s.z - fz * 1.3 - fx * c * 0.5,
            vx: -fx * 3 + fz * c * (1.5 + Math.random()), vz: -fz * 3 - fx * c * (1.5 + Math.random()),
            vy: 1.5 + Math.random() * 2.5 * Math.min(1, s.v / 25), vie: 0.6, taille: 1 + Math.random() * 0.6, echelle: (k2) => 1 - k2,
          });
        }
      }
      if (r.evenements.some((e) => e.type === "frotte" || e.type === "choc")) {
        for (let k = 0; k < 5; k++) {
          etincelles.lancer({
            x: s.x, y: s.y + 0.3, z: s.z, vx: -fx * 4 + (Math.random() - 0.5) * 4, vz: -fz * 4 + (Math.random() - 0.5) * 4,
            vy: 1.5 + Math.random() * 2, vie: 0.4, taille: 1, echelle: (k2) => 1 - k2,
          });
        }
      }
    }
    const bouger = (q, d) => {
      q.x += q.vx * d;
      q.y += q.vy * d;
      q.z += q.vz * d;
    };
    flammes.animer(dt, bouger);
    etincelles.animer(dt, (q, d) => {
      q.vy -= 9 * d;
      bouger(q, d);
    });
    embruns.animer(dt, (q, d) => {
      q.vy -= 12 * d;
      bouger(q, d);
    });
    if (decor) {
      decor.userData.chevrons.offset.y = (t * 2) % 1;
      for (const tu of decor.userData.tubes) tu.offset.x = -(t * 0.6) % 1;
      const [vg, ec, rd, je] = decor.userData.eaux;
      vg.offset.y = -(t * 0.55) % 1;
      ec.offset.y = -(t * 0.9) % 1;
      rd.offset.y = (t * 1.4) % 1;
      je.offset.y = -(t * 2.2) % 1; // les geysers montent
      decor.userData.animerCanal(s.temps, embruns, s.s, t);
      decor.userData.membrane.material.opacity = 0.75 + 0.25 * Math.sin(t * 5);
      for (const c of decor.userData.cerceaux) c.material.color.setHSL(0.86, 1, 0.55 + 0.15 * Math.sin(t * 6));
      decor.userData.zones.userData.animer(t, dt, camera);
      decor.userData.plafond.userData.animer(t, dt, camera);
    }
    rendu.animer(dt, t, combat, armes, moiId);
    cadrer(dt);
    if (HAUTE) {
      lumiere.target.position.set(s.x, s.y, s.z);
      lumiere.position.set(s.x + 30, s.y + 80, s.z + 20);
    }
    const vent = Math.max(0, Math.min(1, (s.v - 24) / 8)) * 0.6 + (s.booste || s.pad > 0 ? 0.5 : 0);
    lignes.animer(dt, camera, Math.min(1, s.boucle ? 0 : vent), s.v);
    return evenements;
  }

  function redimensionner(l, h) {
    camera.aspect = l / h;
    fovBase = camera.aspect < 0.8 ? 76 : 64;
    camera.fov = fovBase;
    camera.updateProjectionMatrix();
  }

  // Ce qu'on envoie aux autres joueurs.
  function pose() {
    if (!s) return null;
    const r = (x, k = 100) => Math.round(x * k) / k;
    const { vx, vz } = vitesseSol(s);
    return {
      x: r(s.x), y: r(s.y), z: r(s.z), cap: r(s.cap, 1000), tangage: r(s.tangage, 1000), salto: r(s.salto, 1000),
      volant: r(s.volant), v: r(s.v), vx: r(vx), vz: r(vz), enLair: s.enLair, boucle: s.boucle ? 1 : 0, roulis: r(s.roulis ?? 0, 1000), vrille: r(s.vrille ?? 0, 100), bouclier: s.bouclier > 0 ? 1 : 0,
      s: r(s.s, 10), lat: r(s.lat), fini: s.fini, chute: s.chute > 0 ? 1 : 0,
      avion: s.avion ? 1 : 0, dy: r(s.dy ?? 0, 10), tire: s.tire ? 1 : 0, cheminee: s.cheminee ? 1 : 0,
    };
  }

  // Les tirs des autres joueurs (reçus du réseau) et leur fin.
  function recevoirTir(tir) {
    if (combat && ARMES[tir.arme]) ajouterTir(combat, tir, combat.t);
  }
  function retirerTir(pid) {
    if (!combat) return;
    const p = combat.proj.find((x) => x.pid === pid);
    if (p) {
      const q = placeTir(p);
      rendu.exploser(q.x, p.y, q.z, 1);
    }
    retirer(combat, pid);
  }
  // Où en sont les robots (pour le classement).
  const etatRobots = () => robots.map((r) => ({ id: r.id, nom: r.nom, rang: r.rang, engin: r.engin, s: r.e.s, lat: r.e.lat, arme: r.e.arme, touche: r.e.touche, fini: r.e.fini }));

  return {
    scene, camera, demarrer, relancer, arreter, animer, redimensionner, adversaires: majAdversaires, pose,
    recevoirTir, retirerTir, robots: etatRobots, etatsRobots: () => robots.map((r) => r.e), armes: () => armes, tirs: () => (combat ? combat.proj.map((p) => ({ pid: p.pid, arme: p.arme, s: +p.s.toFixed(1), y: +p.y.toFixed(1), age: +p.age.toFixed(2) })) : null),
    etat: () => s, compte: () => compte, poses: () => enregistrement?.poses ?? [],
    vus: () => [...adversaires.values()].map((a) => ({ ...a.st, visible: a.modele.groupe.visible, dansScene: !!a.modele.groupe.parent, caisse: a.modele.caisse.position.toArray().map((v) => +v.toFixed(1)), enfants: a.modele.caisse.children.length, cam: camera.position.toArray().map((v) => +v.toFixed(1)) })),
  };
}
