// L'île du circuit au nord-ouest et le pont qui y mène : grande île, piste
// en serpentin (goudron grainé, lignes blanches, vibreurs dans les virages),
// portique de départ à feux, damier, grille, tribune pleine, tour de
// contrôle, panneaux, lampadaires, piles de pneus, arbres, et le pont en arc.
// La géographie vient de core/geographie.js, le décor de core/decorCircuit.js.

import * as THREE from "three";
import { nuancer } from "./nuances.js";
import { construireTouffes } from "./touffes.js";
import {
  BERME, ILE_CIRCUIT, NIVEAU_MER, PISTE, PONT, RELIEF, TROU, contourCircuit, hauteurBerme, hauteurPiste, hauteurPont, hauteurSol, piste, routeAcces,
} from "../core/geographie.js";
import { courbure, decorCircuit } from "../core/decorCircuit.js";
import { pointilles, segmentRoute } from "./ile.js";
import { construireBosse } from "./jetski.js";
import { construireIleSecrete } from "./ileSecrete.js";
import { couleurs, panneau } from "./blocs.js";

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...extra });
const blanc = mat(0xf4f1ea);
const rouge = mat(0xd8413a);
const metal = mat(0x8b939c, { roughness: 0.45, metalness: 0.5 });
const DEMI = PISTE.largeur / 2;

// Goudron grainé : un bruit gris qui se répète le long de la piste.
function textureGoudron() {
  const toile = document.createElement("canvas");
  toile.width = toile.height = 128;
  const c = toile.getContext("2d");
  c.fillStyle = "#4a4f57";
  c.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2600; i++) {
    const v = 60 + Math.floor(Math.random() * 50);
    c.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    c.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5);
  }
  const t = new THREE.CanvasTexture(toile);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const goudron = new THREE.MeshStandardMaterial({ map: textureGoudron(), roughness: 0.85 });
const goudronRoute = mat(0x4a4f57, { flatShading: false });

// Normale à gauche du sens de la piste, au point i.
function normale(pts, i) {
  const n = pts.length;
  const a = pts[(i + n - 1) % n];
  const b = pts[(i + 1) % n];
  const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { x: (b.z - a.z) / l, z: -(b.x - a.x) / l };
}

// Un ruban le long de la piste, du point i0 au point i1 (i1 peut dépasser n),
// entre deux décalages latéraux d0 et d1, à la hauteur y au-dessus du relief
// (virages relevés, colline). Chaque tronçon a ses
// propres sommets : les couleurs (vibreurs) restent nettes.
function ruban(pts, i0, i1, d0, d1, y, materiau, couleur = null) {
  const n = pts.length;
  const pos = [];
  const uv = [];
  const col = [];
  for (let i = i0; i < i1; i++) {
    const p = pts[i % n];
    const q = pts[(i + 1) % n];
    const np = normale(pts, i % n);
    const nq = normale(pts, (i + 1) % n);
    const v0 = (i * PISTE.pas) / 6;
    const v1 = ((i + 1) * PISTE.pas) / 6;
    const sommet = (k, c, nn, d) => {
      const x = c.x + nn.x * d;
      const z = c.z + nn.z * d;
      return [x, hauteurPiste(k % n, x, z) + y, z];
    };
    const A = sommet(i, p, np, d0);
    const B = sommet(i, p, np, d1);
    const C = sommet(i + 1, q, nq, d0);
    const D = sommet(i + 1, q, nq, d1);
    pos.push(...A, ...C, ...B, ...B, ...C, ...D);
    uv.push(0, v0, 0, v1, 1, v0, 1, v0, 0, v1, 1, v1);
    if (couleur) {
      const c = couleur(i);
      for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  if (couleur) geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  // Selon le sens de la boucle, le dessus peut être à l'envers : on garde les deux faces.
  materiau.side = THREE.DoubleSide;
  const m = new THREE.Mesh(geo, materiau);
  m.receiveShadow = true;
  return m;
}

// `trou` : le rayon du puits du milieu (le dessus est alors un anneau).
function galette(rayonHaut, rayonBas, hauteur, materiau, trou = 0) {
  const ovale = (geo, garder = 0) => {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (Math.hypot(pos.getX(i), pos.getZ(i)) <= garder + 1e-3) continue;
      const f = contourCircuit(Math.atan2(pos.getZ(i), pos.getX(i)));
      pos.setX(i, pos.getX(i) * f);
      pos.setZ(i, pos.getZ(i) * f);
    }
    geo.computeVertexNormals();
    return geo;
  };
  if (!trou) {
    const m = new THREE.Mesh(ovale(new THREE.CylinderGeometry(rayonHaut, rayonBas, hauteur, 160, 1)), materiau);
    m.receiveShadow = true;
    return m;
  }
  const g = new THREE.Group();
  const cote = new THREE.Mesh(ovale(new THREE.CylinderGeometry(rayonHaut, rayonBas, hauteur, 160, 1, true)), materiau);
  const dessus = new THREE.Mesh(ovale(new THREE.RingGeometry(trou, rayonHaut, 160, 6).rotateX(-Math.PI / 2), trou), materiau);
  dessus.position.y = hauteur / 2;
  cote.receiveShadow = dessus.receiveShadow = true;
  g.add(cote, dessus);
  return g;
}

// Le puits au milieu de l'île : un trou net dans l'herbe, des parois sombres
// cerclées de néon qui descendent vers la lueur du circuit souterrain, une
// clôture néon tout autour, et un faisceau qui le signale de loin.
function construireTrou() {
  const g = new THREE.Group();
  g.position.set(TROU.x, 0, TROU.z);
  const neon = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x22d3ee).multiplyScalar(1.6) });
  const rose = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3fd8).multiplyScalar(1.4) });
  const paroi = new THREE.Mesh(
    new THREE.CylinderGeometry(TROU.r, TROU.r, 40, 48, 1, true).translate(0, -20, 0),
    new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.9, side: THREE.BackSide }),
  );
  g.add(paroi);
  // Des cercles néon de plus en plus loin, et le fond qui luit.
  for (let k = 0; k < 6; k++) {
    const a = new THREE.Mesh(new THREE.TorusGeometry(TROU.r - 0.05, 0.07, 6, 64).rotateX(Math.PI / 2), k % 2 ? rose : neon);
    a.position.y = -0.4 - k * 3.2;
    g.add(a);
  }
  const fond = new THREE.Mesh(new THREE.CircleGeometry(TROU.r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3fe0ff }));
  fond.position.y = -26;
  g.add(fond);
  // La margelle, puis la clôture : des poteaux et deux lisses néon.
  const margelle = new THREE.Mesh(new THREE.TorusGeometry(TROU.r + 0.15, 0.22, 8, 64).rotateX(Math.PI / 2), mat(0x39424f, { roughness: 0.6 }));
  margelle.position.y = 0.05;
  g.add(margelle);
  const n = 20;
  const poteau = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.08, 1.5, 6).translate(0, 0.75, 0), mat(0x2a313c, { metalness: 0.6, roughness: 0.4 }), n);
  const m = new THREE.Matrix4();
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    m.makeTranslation(Math.cos(a) * TROU.cloture, 0, Math.sin(a) * TROU.cloture);
    poteau.setMatrixAt(k, m);
  }
  g.add(poteau);
  for (const [y, matiere] of [[0.7, neon], [1.4, rose]]) {
    const l = new THREE.Mesh(new THREE.TorusGeometry(TROU.cloture, 0.05, 6, 80).rotateX(Math.PI / 2), matiere);
    l.position.y = y;
    g.add(l);
  }
  // Le faisceau, visible depuis le village.
  const faisceau = new THREE.Mesh(
    new THREE.CylinderGeometry(TROU.r * 0.9, TROU.r, 90, 24, 1, true).translate(0, 45, 0),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );
  g.add(faisceau);
  g.userData.faisceau = faisceau;
  return g;
}

function texteToile(texte, { largeur = 512, hauteur = 96, fond = "#d8413a", encre = "#fff", taille = 54 } = {}) {
  const toile = document.createElement("canvas");
  toile.width = largeur;
  toile.height = hauteur;
  const c = toile.getContext("2d");
  c.fillStyle = fond;
  c.fillRect(0, 0, largeur, hauteur);
  c.fillStyle = encre;
  c.font = `bold ${taille}px system-ui, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(texte, largeur / 2, hauteur / 2 + 3);
  const t = new THREE.CanvasTexture(toile);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function damier(colonnes, lignes, case_ = 16) {
  const toile = document.createElement("canvas");
  toile.width = colonnes * case_;
  toile.height = lignes * case_;
  const c = toile.getContext("2d");
  for (let x = 0; x < colonnes; x++) {
    for (let y = 0; y < lignes; y++) {
      c.fillStyle = (x + y) % 2 ? "#f4f1ea" : "#1b1d22";
      c.fillRect(x * case_, y * case_, case_, case_);
    }
  }
  const t = new THREE.CanvasTexture(toile);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------- la piste --
function construirePiste(g) {
  const pts = piste();
  const n = pts.length;
  g.add(ruban(pts, 0, n, -DEMI, DEMI, 0.04, goudron));
  // Lignes blanches de bord.
  const ligne = mat(0xf4f1ea, { flatShading: false });
  g.add(ruban(pts, 0, n, DEMI - 0.32, DEMI - 0.17, 0.05, ligne));
  g.add(ruban(pts, 0, n, -DEMI + 0.17, -DEMI + 0.32, 0.05, ligne.clone()));
  // Vibreurs rouge et blanc dans les virages, un peu en relief.
  const rougeV = new THREE.Color(0xd8413a);
  const blancV = new THREE.Color(0xf4f1ea);
  const vibre = new Array(n).fill(false);
  for (let i = 0; i < n; i++) {
    if (courbure(i, pts).rayon < 40) for (let k = -4; k <= 4; k++) vibre[(i + k + n) % n] = true;
  }
  const couleur = (k) => (k % 2 ? blancV : rougeV);
  let i = 0;
  while (i < n) {
    if (!vibre[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < n && vibre[j]) j++;
    g.add(ruban(pts, i, j, DEMI, DEMI + 0.75, 0.07, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), couleur));
    g.add(ruban(pts, i, j, -DEMI - 0.75, -DEMI, 0.07, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), couleur));
    i = j;
  }
  // Damier de la ligne et marques de la grille de départ.
  const ligneDepart = new THREE.Mesh(new THREE.PlaneGeometry(PISTE.largeur, 0.75), new THREE.MeshStandardMaterial({ map: damier(16, 2), roughness: 0.8 }));
  ligneDepart.rotation.order = "YXZ";
  ligneDepart.rotation.set(-Math.PI / 2, Math.atan2(pts[1].x - pts[n - 1].x, pts[1].z - pts[n - 1].z), 0);
  ligneDepart.position.set(pts[0].x, 0.06, pts[0].z);
  g.add(ligneDepart);
  for (let k = 1; k <= 6; k++) {
    const i0 = (n + 3 - k * 5) % n;
    const p = pts[i0];
    const nn = normale(pts, i0);
    const cote = k % 2 ? 1 : -1;
    const marque = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.02, 0.12), blanc);
    marque.position.set(p.x + nn.x * cote * DEMI * 0.45, 0.06, p.z + nn.z * cote * DEMI * 0.45);
    marque.rotation.y = Math.atan2(nn.x, nn.z) + Math.PI / 2;
    g.add(marque);
  }
}

// Les talus de l'arène, des deux côtés de la piste (effacés à la jonction de
// la route d'accès) : une face en pente qui se redresse, panneaux bleus et
// blancs sur béton clair ; une crête rouge et blanche ; un dos d'herbe.
// Les hauteurs viennent de la géographie : on voit le sol sur lequel on roule.
function construireTalus() {
  const pts = piste();
  const n = pts.length;
  const { debut, pente, crete, fin } = BERME;
  // Coupe en travers : distances au milieu de la piste.
  // Depuis le bord de la piste (la bande d'herbe, relevée dans les virages),
  // jusqu'au pied de la colline dans l'herbe.
  const coupe = [PISTE.largeur / 2, (PISTE.largeur / 2 + debut) / 2];
  for (let k = 0; k <= 8; k++) coupe.push(debut + (pente * k) / 8);
  coupe.push(debut + pente + crete / 2, debut + pente + crete);
  for (let k = 1; k <= 3; k++) coupe.push(debut + pente + crete + ((fin - debut - pente - crete) * k) / 3);
  for (let k = 1; k <= 4; k++) coupe.push(fin + (RELIEF.flanc * k) / 4);
  const pos = [];
  const col = [];
  const C = (h) => new THREE.Color(h);
  // Béton clair qui s'éclaircit en montant (du relief sans texture), une
  // frise de panneaux turquoise et crème en haut, la crête en vibreur.
  const turquoise = C(0x47c4d2);
  const blancT = C(0xf6f2e8);
  const betonBas = C(0xcfc8ba);
  const betonHaut = C(0xf2ede3);
  const rougeT = C(0xe0473d);
  const herbeT = C(0x84bf5c);
  const tmp = new THREE.Color();
  const quad = (a, b, c, d, couleur, haut = couleur) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    // a et b sont sur le bord bas de la bande, c et d sur le bord haut.
    for (const k of [0, 0, 1, 0, 1, 1]) {
      const cc = k ? haut : couleur;
      col.push(cc.r, cc.g, cc.b);
    }
  };
  for (const cote of [-1, 1]) {
    // Les sommets d'une coupe, au point i.
    const coupes = [];
    for (let i = 0; i <= n; i++) {
      const nn = normale(pts, i % n);
      const p = pts[i % n];
      coupes.push(coupe.map((d) => {
        const x = p.x + nn.x * cote * d;
        const z = p.z + nn.z * cote * d;
        return [x, hauteurBerme(x, z) + 0.03, z];
      }));
    }
    for (let i = 0; i < n; i++) {
      const A = coupes[i];
      const B = coupes[i + 1];
      for (let k = 0; k < coupe.length - 1; k++) {
        if (Math.max(A[k][1], A[k + 1][1], B[k][1], B[k + 1][1]) < 0.06) continue; // effacé
        const d = coupe[k];
        let couleur;
        let haut = null;
        if (d >= debut + pente + crete || d < debut) couleur = herbeT;
        else if (d >= debut + pente - 0.01) couleur = Math.floor(i / 2) % 2 ? blancT : rougeT;
        else if (d >= debut + pente * 0.62) couleur = Math.floor(i / 5) % 2 ? blancT : turquoise;
        else {
          couleur = tmp.copy(betonBas).lerp(betonHaut, (d - debut) / (pente * 0.62)).clone();
          haut = new THREE.Color().copy(betonBas).lerp(betonHaut, (coupe[k + 1] - debut) / (pente * 0.62));
        }
        // Le dessus vers le haut, quel que soit le côté.
        if (cote > 0) quad(A[k], B[k], B[k + 1], A[k + 1], couleur, haut ?? couleur);
        else quad(A[k + 1], B[k + 1], B[k], A[k], haut ?? couleur, couleur);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const talus = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
  talus.castShadow = true;
  talus.receiveShadow = true;
  return talus;
}

// Le portique de départ : deux piliers, une poutre avec le bandeau et cinq feux.
function construirePortique(p) {
  const g = new THREE.Group();
  const l = p.demi * 2;
  for (const s of [-1, 1]) {
    const pilier = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.2, 0.45), metal);
    pilier.position.set(s * p.demi, 2.1, 0);
    pilier.castShadow = true;
    g.add(pilier);
  }
  const face = new THREE.MeshStandardMaterial({ map: texteToile("🏁  MONEY-G  GRAND PRIX  🏁", { taille: 46 }) });
  const poutre = new THREE.Mesh(new THREE.BoxGeometry(l + 0.6, 0.9, 0.35), [rouge, rouge, rouge, rouge, face, face]);
  poutre.position.y = 4.1;
  poutre.castShadow = true;
  g.add(poutre);
  const feu = new THREE.MeshStandardMaterial({ color: 0x2a0d0d, emissive: 0xff3b2f, emissiveIntensity: 1.2 });
  for (let k = 0; k < 5; k++) {
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), feu);
      f.position.set((k - 2) * 0.42, 3.45, s * 0.2);
      g.add(f);
    }
  }
  g.position.set(p.x, Math.max(0, hauteurSol(p.x, p.z)), p.z);
  g.rotation.y = p.cap; // la poutre (selon x) en travers de la piste
  return g;
}

// La tribune : gradins, spectateurs de toutes les couleurs, toit sur pylônes.
function construireTribune(t) {
  const g = new THREE.Group();
  const rangs = 5;
  const largeur = 10;
  const gris = mat(0xd5d9de);
  for (let r = 0; r < rangs; r++) {
    const gradin = new THREE.Mesh(new THREE.BoxGeometry(largeur, 0.45 * (r + 1), 0.8), gris);
    gradin.position.set(0, 0.225 * (r + 1), -r * 0.8);
    gradin.castShadow = gradin.receiveShadow = true;
    g.add(gradin);
  }
  const teintes = [0x3d7fd8, 0xf2c94c, 0xd8413a, 0x3f8f4f, 0xff8a3d, 0xffffff, 0x8e5bd8];
  const places = [];
  for (let r = 0; r < rangs; r++) {
    for (let k = 0; k < 14; k++) if ((k * 7 + r * 5) % 5 !== 0) places.push([r, k]);
  }
  const corps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.42, 0.26), mat(0xffffff), places.length);
  const tetes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.15, 0), mat(0xf1c7a0), places.length);
  const m = new THREE.Matrix4();
  places.forEach(([r, k], i) => {
    const x = -largeur / 2 + 0.55 + k * 0.68;
    const y = 0.45 * (r + 1);
    m.makeTranslation(x, y + 0.21, -r * 0.8);
    corps.setMatrixAt(i, m);
    corps.setColorAt(i, new THREE.Color(teintes[(k * 3 + r) % teintes.length]));
    m.makeTranslation(x, y + 0.55, -r * 0.8);
    tetes.setMatrixAt(i, m);
  });
  g.add(corps, tetes);
  for (const x of [-largeur / 2 + 0.3, 0, largeur / 2 - 0.3]) {
    const pylone = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.6, 0.18), metal);
    pylone.position.set(x, 2.3, -(rangs - 1) * 0.8 - 0.3);
    g.add(pylone);
  }
  const toit = new THREE.Mesh(new THREE.BoxGeometry(largeur + 0.6, 0.14, rangs * 0.8 + 1.2), rouge);
  toit.position.set(0, 4.6, -(rangs - 1) * 0.4 + 0.2);
  toit.rotation.x = -0.1;
  toit.castShadow = true;
  g.add(toit);
  g.position.set(t.x, 0, t.z);
  g.rotation.y = t.cap;
  return g;
}

// La tour de contrôle : un fût blanc, une cabine vitrée, un drapeau à damier.
function construireTour(t) {
  const g = new THREE.Group();
  const fut = new THREE.Mesh(new THREE.BoxGeometry(3, 3.2, 3), blanc);
  fut.position.y = 1.6;
  const cabine = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.4, 3.5), couleurs.vitre);
  cabine.position.y = 3.9;
  const toit = new THREE.Mesh(new THREE.BoxGeometry(4, 0.25, 4), rouge);
  toit.position.y = 4.72;
  const bande = new THREE.Mesh(new THREE.BoxGeometry(3.06, 0.35, 3.06), rouge);
  bande.position.y = 2.6;
  for (const o of [fut, cabine, toit, bande]) {
    o.castShadow = o.receiveShadow = true;
    g.add(o);
  }
  const mat2 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), metal);
  mat2.position.set(1.4, 5.9, 1.4);
  const drapeau = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), new THREE.MeshStandardMaterial({ map: damier(8, 5, 8), side: THREE.DoubleSide }));
  drapeau.position.set(1.95, 6.6, 1.4);
  g.add(mat2, drapeau);
  g.position.set(t.x, 0, t.z);
  g.rotation.y = t.cap;
  return g;
}

function construirePanneauPub(p) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const pied = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.6, 0.16), metal);
    pied.position.set(s * 1.6, 0.8, 0);
    g.add(pied);
  }
  const face = new THREE.MeshStandardMaterial({ map: texteToile(p.texte, { fond: "#13a3b5", taille: 50 }) });
  const dos = mat(0xe9e5dc);
  const toile = new THREE.Mesh(new THREE.BoxGeometry(4, 1.1, 0.12), [dos, dos, dos, dos, face, dos]);
  toile.position.y = 2;
  toile.castShadow = true;
  g.add(toile);
  g.position.set(p.x, Math.max(0, hauteurSol(p.x, p.z)), p.z);
  g.rotation.y = p.cap;
  return g;
}

function construireLampadaire(l) {
  const g = new THREE.Group();
  const fut = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4, 8), metal);
  fut.position.y = 2;
  const bras = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.2), metal);
  bras.position.set(0, 3.95, 0.55);
  const lampe = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.5), couleurs.ampoule);
  lampe.position.set(0, 3.86, 1.05);
  g.add(fut, bras, lampe);
  g.position.set(l.x, Math.max(0, hauteurSol(l.x, l.z)), l.z);
  g.rotation.y = l.cap;
  return g;
}

// Piles de pneus et arbres : instanciés (peu d'appels de dessin).
function construirePneus(liste) {
  const geo = new THREE.TorusGeometry(0.36, 0.15, 7, 14).rotateX(Math.PI / 2);
  const tas = new THREE.InstancedMesh(geo, mat(0xffffff, { roughness: 0.95 }), liste.length * 3);
  const m = new THREE.Matrix4();
  const noir = new THREE.Color(0x24272c);
  liste.forEach((p, i) => {
    for (let k = 0; k < 3; k++) {
      m.makeTranslation(p.x, hauteurSol(p.x, p.z) + 0.15 + k * 0.28, p.z);
      tas.setMatrixAt(i * 3 + k, m);
      tas.setColorAt(i * 3 + k, k === 1 ? new THREE.Color(p.rouge ? 0xd8413a : 0xf4f1ea) : noir);
    }
  });
  tas.castShadow = true;
  return tas;
}

function construireArbres(liste) {
  const g = new THREE.Group();
  const feuillus = liste.filter((a) => !a.sapin);
  const sapins = liste.filter((a) => a.sapin);
  const troncs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.2, 1.2, 6), mat(0x8a6038, { roughness: 1 }), liste.length);
  const boules = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff, { roughness: 1 }), Math.max(1, feuillus.length));
  const cones = new THREE.InstancedMesh(new THREE.ConeGeometry(0.95, 2.6, 7), mat(0xffffff, { roughness: 1 }), Math.max(1, sapins.length * 2));
  boules.count = feuillus.length;
  cones.count = sapins.length * 2;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const haut = new THREE.Vector3(0, 1, 0);
  for (const a of liste) a.y = Math.max(0, hauteurSol(a.x, a.z));
  liste.forEach((a, i) => {
    m.compose(p.set(a.x, a.y + 0.6 * a.taille, a.z), q.identity(), s.setScalar(a.taille));
    troncs.setMatrixAt(i, m);
  });
  feuillus.forEach((a, i) => {
    q.setFromAxisAngle(haut, a.teinte * 6);
    m.compose(p.set(a.x, a.y + 1.9 * a.taille, a.z), q, s.set(a.taille * 1.15, a.taille * 1.05, a.taille * 1.15));
    boules.setMatrixAt(i, m);
    boules.setColorAt(i, new THREE.Color().setHSL(0.27 + a.teinte * 0.06, 0.5, 0.36 + a.teinte * 0.1));
  });
  sapins.forEach((a, i) => {
    for (let k = 0; k < 2; k++) {
      m.compose(p.set(a.x, a.y + (1.6 + k * 0.9) * a.taille, a.z), q.identity(), s.setScalar(a.taille * (1 - k * 0.28)));
      cones.setMatrixAt(i * 2 + k, m);
      cones.setColorAt(i * 2 + k, new THREE.Color().setHSL(0.36 + a.teinte * 0.04, 0.42, 0.27 + a.teinte * 0.06));
    }
  });
  for (const o of [troncs, boules, cones]) {
    o.castShadow = true;
    g.add(o);
  }
  return g;
}

// ------------------------------------------------------------------ pont --
// Le pont : un tablier en arc fait de tronçons, des garde-corps, des piles
// qui plongent dans l'eau, et des lampadaires sur les piles.
function construirePont() {
  const g = new THREE.Group();
  const n = 32;
  const dx = (PONT.x1 - PONT.x0) / PONT.longueur;
  const dz = (PONT.z1 - PONT.z0) / PONT.longueur;
  const point = (u) => ({ x: PONT.x0 + dx * u * PONT.longueur, y: hauteurPont(u), z: PONT.z0 + dz * u * PONT.longueur });
  const ligne = mat(0xf2efe4);
  const pierre = mat(0xc8bfae);
  for (let i = 0; i < n; i++) {
    const a = point(i / n);
    const b = point((i + 1) / n);
    const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const t = new THREE.Group();
    t.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    t.rotation.order = "YXZ";
    t.rotation.y = PONT.cap;
    t.rotation.x = -Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
    const tablier = new THREE.Mesh(new THREE.BoxGeometry(PONT.largeur, 0.3, l + 0.05), goudronRoute);
    tablier.position.y = -0.16;
    tablier.castShadow = tablier.receiveShadow = true;
    t.add(tablier);
    // Le bord du tablier, en pierre claire.
    const bord = new THREE.Mesh(new THREE.BoxGeometry(PONT.largeur + 0.3, 0.32, l + 0.05), pierre);
    bord.position.y = -0.42;
    t.add(bord);
    if (i % 3 === 0) {
      const tiret = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, l * 0.6), ligne);
      tiret.position.y = 0.04;
      t.add(tiret);
    }
    for (const s of [-1, 1]) {
      const rambarde = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, l + 0.05), blanc);
      rambarde.position.set((s * PONT.largeur) / 2, 0.8, 0);
      const lisse = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, l + 0.05), blanc);
      lisse.position.set((s * PONT.largeur) / 2, 0.45, 0);
      const montant = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), blanc);
      montant.position.set((s * PONT.largeur) / 2, 0.4, 0);
      t.add(rambarde, lisse, montant);
    }
    g.add(t);
  }
  for (const f of PONT.piles) {
    const p = point(f);
    for (const s of [-1, 1]) {
      const h = p.y - NIVEAU_MER + 1.5;
      const x = p.x + dz * s * (PONT.largeur / 2 - 0.3);
      const z = p.z - dx * s * (PONT.largeur / 2 - 0.3);
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.55, h, 10), pierre);
      pile.position.set(x, p.y - 0.4 - h / 2, z);
      pile.castShadow = true;
      g.add(pile);
      const fut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.2, 6), metal);
      fut.position.set(x + dz * s * 0.3, p.y + 1.1, z - dx * s * 0.3);
      const lampe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), couleurs.ampoule);
      lampe.position.set(fut.position.x, p.y + 2.25, fut.position.z);
      g.add(fut, lampe);
    }
  }
  return g;
}

// Le panneau à l'entrée du pont, côté village : on le touche pour le circuit.
function panneauCircuit() {
  const p = panneau("Circuit", "🏁 par le pont");
  const dx = (PONT.x1 - PONT.x0) / PONT.longueur;
  const dz = (PONT.z1 - PONT.z0) / PONT.longueur;
  p.position.set(PONT.x0 + dz * 3 + dx * 0.6, 0, PONT.z0 - dx * 3 + dz * 0.6);
  p.rotation.y = Math.PI / 4; // face à la caméra de départ
  p.userData.id = "circuit";
  return p;
}

// Renvoie le groupe ; ses obstacles (pour la voiture) sont dans userData.
// La crête des talus, vue de la piste : des drapeaux (une rangée de chaque
// côté, couleurs en alternance), et du public debout sur le dos du talus le
// long de la ligne droite du départ. Instancié : deux ou trois appels de dessin.
function construireCrete() {
  const g = new THREE.Group();
  const pts = piste();
  const n = pts.length;
  const places = [];
  const pas = 22; // un drapeau tous les ~18 m
  for (let i = 0; i < n; i += pas) {
    const no = normale(pts, i);
    for (const cote of [-1, 1]) {
      const d = cote * (BERME.sommet + 0.05);
      const x = pts[i].x + no.x * d;
      const z = pts[i].z + no.z * d;
      const y = hauteurSol(x, z);
      if (y - hauteurSol(pts[i].x, pts[i].z) < BERME.hauteur * 0.8) continue; // ouverture du talus
      places.push({ x, z, y, i, cote, cap: Math.atan2(pts[(i + 1) % n].x - pts[i].x, pts[(i + 1) % n].z - pts[i].z) });
    }
  }
  const geoMat = new THREE.CylinderGeometry(0.05, 0.06, 3.2, 5);
  geoMat.translate(0, 1.6, 0);
  // Un drapeau qui flotte : une toile ondulée, accrochée en haut du mât.
  const geoToile = new THREE.PlaneGeometry(1.3, 0.8, 6, 1);
  {
    const p = geoToile.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k) + 0.65;
      p.setX(k, x);
      p.setZ(k, Math.sin(x * 3.2) * 0.12 * x);
    }
    geoToile.translate(0.05, 2.75, 0);
    geoToile.computeVertexNormals();
  }
  const mats = new THREE.InstancedMesh(geoMat, metal, places.length);
  const toiles = new THREE.InstancedMesh(geoToile, mat(0xffffff, { side: THREE.DoubleSide, roughness: 0.8 }), places.length);
  const teintes = [0xd8413a, 0xf2c94c, 0x3d7fd8, 0x2bb673, 0xffffff];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const un = new THREE.Vector3(1, 1, 1);
  const c = new THREE.Color();
  places.forEach((p, k) => {
    // Le vent souffle à peu près dans le même sens partout.
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.8 + Math.sin(k * 1.3) * 0.25);
    m.compose(new THREE.Vector3(p.x, p.y, p.z), q, un);
    mats.setMatrixAt(k, m);
    toiles.setMatrixAt(k, m);
    toiles.setColorAt(k, c.setHex(teintes[k % teintes.length]));
  });
  mats.castShadow = toiles.castShadow = true;
  g.add(mats, toiles);

  // Le public, sur le dos du talus de la grande droite (des deux côtés).
  const spectateurs = [];
  for (let i = 0; i < 90; i += 1) {
    const no = normale(pts, i);
    for (const cote of [-1, 1]) {
      for (const rang of [0, 1]) {
        const k = i * 4 + (cote + 1) + rang;
        const hasard = Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1;
        if (hasard > 0.65) continue; // des trous dans la foule
        const d = cote * (BERME.sommet + 0.45 + rang * 0.55);
        const x = pts[i].x + no.x * d + (rang ? 0.3 : 0);
        const z = pts[i].z + no.z * d;
        const y = hauteurSol(x, z);
        if (y - hauteurSol(pts[i].x, pts[i].z) < BERME.hauteur * 0.6) continue;
        spectateurs.push({ x, z, y, k });
      }
    }
  }
  const geoCorps = new THREE.CapsuleGeometry(0.17, 0.5, 2, 6);
  geoCorps.translate(0, 0.42, 0);
  const geoTete = new THREE.SphereGeometry(0.14, 7, 5);
  geoTete.translate(0, 0.98, 0);
  const corps = new THREE.InstancedMesh(geoCorps, mat(0xffffff, { roughness: 0.8 }), spectateurs.length);
  const tetes = new THREE.InstancedMesh(geoTete, mat(0xffffff, { roughness: 0.8 }), spectateurs.length);
  const habits = [0xd8413a, 0x3d7fd8, 0xf2c94c, 0x2bb673, 0xf7f7f2, 0x9b59b6, 0xff8a3d, 0x23262d];
  const peaux = [0xf1c7a1, 0xd9a06f, 0x8d5a3b, 0xe9b98f];
  spectateurs.forEach((p, k) => {
    m.makeTranslation(p.x, p.y, p.z);
    corps.setMatrixAt(k, m);
    tetes.setMatrixAt(k, m);
    corps.setColorAt(k, c.setHex(habits[(k * 7 + p.k) % habits.length]));
    tetes.setColorAt(k, c.setHex(peaux[(k * 3) % peaux.length]));
  });
  corps.castShadow = true;
  g.add(corps, tetes);
  return g;
}

export function construireArchipel() {
  const g = new THREE.Group();
  const ile = new THREE.Group();
  ile.position.set(ILE_CIRCUIT.x, 0, ILE_CIRCUIT.z);
  const matHerbe = nuancer(mat(0x8cc762, { roughness: 1 }));
  const herbe = galette(ILE_CIRCUIT.rayon, ILE_CIRCUIT.rayon + 0.6, 2, matHerbe, TROU.r);
  herbe.position.y = -1;
  const sable = galette(ILE_CIRCUIT.plage, ILE_CIRCUIT.plage + 1.5, 3, mat(0xe8d39c, { roughness: 1 }), TROU.r);
  sable.position.y = -1.65;
  const fond = galette(ILE_CIRCUIT.plage + 1.5, ILE_CIRCUIT.plage + 5, 4, mat(0xc9b27a, { roughness: 1 }), TROU.r);
  fond.position.y = -4.6;
  ile.add(herbe, sable, fond);
  g.add(ile);
  g.add(construireTrou());
  g.add(construireTouffes({
    zone: { x: ILE_CIRCUIT.x, z: ILE_CIRCUIT.z, rayon: ILE_CIRCUIT.rayon * ILE_CIRCUIT.allonge }, materiau: matHerbe, touffes: 900,
    libre: (x, z) => Math.hypot(x - TROU.x, z - TROU.z) > TROU.r + 0.5, plaques: 170, graine: 2,
  }));

  construirePiste(g);
  g.add(construireTalus());
  const acces = routeAcces();
  g.add(segmentRoute(acces, goudronRoute, 0.03));
  g.add(pointilles(acces, mat(0xf2efe4), 0.06));

  const d = decorCircuit();
  g.add(construirePortique(d.portique), construireTribune(d.tribune), construireTour(d.tour));
  for (const p of d.panneaux) g.add(construirePanneauPub(p));
  for (const l of d.lampadaires) g.add(construireLampadaire(l));
  g.add(construirePneus(d.pneus), construireArbres(d.arbres));
  // Les tremplins de la voiture, sur les lignes droites.
  for (const t of d.tremplins.filter((b) => !b.secret)) {
    const o = construireBosse(t, { flotteurs: false });
    o.position.set(t.x, hauteurSol(t.x, t.z) + 0.02, t.z);
    o.rotation.y = t.rot;
    g.add(o);
  }

  g.add(construireCrete());

  // Fanions sur la plage.
  const teintes = [0xd8413a, 0xf2c94c, 0x3d7fd8];
  for (let k = 0; k < 44; k++) {
    const a = (k / 44) * Math.PI * 2 + 0.3;
    const r = (ILE_CIRCUIT.rayon + 0.8) * contourCircuit(a);
    const x = ILE_CIRCUIT.x + Math.cos(a) * r;
    const z = ILE_CIRCUIT.z + Math.sin(a) * r;
    const mat2 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 5), metal);
    mat2.position.set(x, 1, z);
    const fanion = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), mat(teintes[k % 3], { side: THREE.DoubleSide }));
    fanion.position.set(x + 0.4, 1.9, z);
    g.add(mat2, fanion);
  }

  g.add(construirePont(), panneauCircuit());
  g.userData.obstacles = d.obstacles;
  // L'île secrète (et, sur le circuit, son chemin, son tremplin, sa porte).
  const secrete = construireIleSecrete();
  g.add(secrete);
  g.userData.ouvrirPorte = secrete.userData.ouvrirPorte;
  g.userData.garerAvion = secrete.userData.garerAvion;
  g.userData.allumerAvion = secrete.userData.allumerAvion;
  return g;
}
