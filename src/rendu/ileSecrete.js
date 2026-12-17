// L'île secrète, derrière l'île du circuit : herbe et plage, un volcan éteint,
// la falaise et sa cascade qui cache le tunnel, l'aérodrome (piste, hangar,
// tour, manche à air), quelques palmiers. Sur l'île du circuit : le chemin de
// terre de la brèche, le tremplin secret en planches et la porte du tunnel
// dans son rocher. Tout est placé d'après `core/geographie.js`.

import * as THREE from "three";
import { SECRET, TREMPLIN_SECRET, hauteurSol, ileSecrete, surIleSecrete } from "../core/geographie.js";
import { AXE_AVION, construireAvion } from "./avion.js";

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...extra });

// Le contour de l'île à la distance k (1 = le bord de l'herbe), comme dans la
// géographie : dans le repère de l'île, x = w (en travers), z = u (dans l'axe).
const bosse = (a) => 1 + 0.04 * Math.sin(3 * a + 0.5) + 0.03 * Math.cos(5 * a);
function galette(kHaut, kBas, hauteur, materiau) {
  const geo = new THREE.CylinderGeometry(1, 1, hauteur, 96, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 1e-6) continue;
    const a = Math.atan2(x, z); // u = cos, w = sin
    const k = (pos.getY(i) > 0 ? kHaut : kBas) * bosse(a);
    pos.setX(i, SECRET.demiLarge * k * Math.sin(a));
    pos.setZ(i, SECRET.demiLong * k * Math.cos(a));
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, materiau);
  m.receiveShadow = true;
  return m;
}

// Le volcan : un cône creusé d'un cratère, le même profil que le sol.
function volcan() {
  const v = SECRET.volcan;
  const profil = [];
  for (let k = 0; k <= 12; k++) {
    const r = v.rayon - ((v.rayon - v.cratere) * k) / 12;
    profil.push(new THREE.Vector2(r, v.hauteur * (1 - (r - v.cratere) / (v.rayon - v.cratere)) ** 1.3));
  }
  for (let k = 1; k <= 4; k++) {
    const r = v.cratere * (1 - k / 4);
    profil.push(new THREE.Vector2(Math.max(0.01, r), v.hauteur - 2 * (1 - r / v.cratere)));
  }
  const geo = new THREE.LatheGeometry(profil, 28);
  // Des couleurs selon la hauteur : herbe au pied, roche, sommet sombre.
  const pos = geo.attributes.position;
  const col = [];
  const herbe = new THREE.Color(0x7fb85a);
  const roche = new THREE.Color(0x8a7563);
  const cendre = new THREE.Color(0x4f4640);
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) / v.hauteur;
    const c = h < 0.18 ? herbe.clone().lerp(roche, h / 0.18) : roche.clone().lerp(cendre, Math.max(0, (h - 0.6) / 0.4));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  m.castShadow = true;
  m.receiveShadow = true;
  m.position.set(v.w, 0, v.u);
  return m;
}

// Une texture d'eau qui tombe, à faire défiler.
function textureCascade() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#7cc8ea";
  g.fillRect(0, 0, 64, 128);
  for (let k = 0; k < 40; k++) {
    g.fillStyle = `rgba(255,255,255,${0.35 + Math.random() * 0.5})`;
    g.fillRect(Math.random() * 64, Math.random() * 128, 2 + Math.random() * 4, 10 + Math.random() * 30);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// La falaise au pied du volcan, sa cascade, le bassin et l'entrée du tunnel.
function cascade(S) {
  const g = new THREE.Group();
  const v = SECRET.volcan;
  const u0 = v.u - v.rayon + 0.5; // la bouche du tunnel (dans le repère de l'île)
  const falaise = new THREE.Mesh(new THREE.BoxGeometry(8, 4.6, 3.6), mat(0x7d6a59));
  falaise.position.set(v.w, 2.3, u0 + 2.2);
  falaise.castShadow = true;
  g.add(falaise);
  for (const [dx, dz, s] of [[-3.6, 0.6, 1.6], [3.4, 1.2, 1.8], [0.5, 2.5, 2.2], [-1.8, 1.8, 1.4]]) {
    const bloc = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mat(0x8a7563));
    bloc.position.set(v.w + dx, 3.8 + s * 0.3, u0 + 2 + dz);
    bloc.castShadow = true;
    g.add(bloc);
  }
  // L'entrée sombre, derrière le rideau d'eau.
  const bouche = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.6), new THREE.MeshBasicMaterial({ color: 0x0d0f12 }));
  bouche.position.set(v.w, 1.3, u0 + 0.38);
  bouche.rotation.y = Math.PI;
  g.add(bouche);
  const texture = textureCascade();
  const eau = new THREE.Mesh(
    new THREE.PlaneGeometry(3, 4.4),
    new THREE.MeshStandardMaterial({ map: texture, transparent: true, opacity: 0.82, roughness: 0.2, side: THREE.DoubleSide, depthWrite: false }),
  );
  eau.position.set(v.w, 2.3, u0 + 0.3);
  eau.rotation.y = Math.PI;
  eau.onBeforeRender = () => {
    texture.offset.y = (performance.now() / 700) % 1;
  };
  g.add(eau);
  const bassin = new THREE.Mesh(
    new THREE.CircleGeometry(2.6, 20),
    new THREE.MeshStandardMaterial({ color: 0x4aa7d6, roughness: 0.15, transparent: true, opacity: 0.85 }),
  );
  bassin.rotation.x = -Math.PI / 2;
  bassin.scale.set(1.3, 0.8, 1);
  bassin.position.set(v.w, 0.04, u0 - 1.2);
  g.add(bassin);
  return g;
}

// La piste d'atterrissage : goudron, ligne pointillée, bandes de seuil.
function aerodrome() {
  const g = new THREE.Group();
  const a = SECRET.aerodrome;
  const long = a.u1 - a.u0;
  const goudron = new THREE.Mesh(new THREE.PlaneGeometry(a.largeur, long), mat(0x4a4f57, { flatShading: false }));
  goudron.rotation.x = -Math.PI / 2;
  goudron.position.set(a.w, 0.03, (a.u0 + a.u1) / 2);
  goudron.receiveShadow = true;
  g.add(goudron);
  const blancM = mat(0xf4f1ea);
  for (let u = a.u0 + 6; u < a.u1 - 4; u += 4) {
    const tiret = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 2), blancM);
    tiret.rotation.x = -Math.PI / 2;
    tiret.position.set(a.w, 0.04, u);
    g.add(tiret);
  }
  for (const bout of [a.u0 + 1.2, a.u1 - 1.2]) {
    for (let k = -3; k <= 3; k++) {
      if (k === 0) continue;
      const bande = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 2), blancM);
      bande.rotation.x = -Math.PI / 2;
      bande.position.set(a.w + k * 0.9, 0.04, bout);
      g.add(bande);
    }
  }
  // Le hangar : murs, toit arrondi, grande porte ouverte vers la piste.
  const h = SECRET.hangar;
  const hangar = new THREE.Group();
  const tole = mat(0xc9ccd1, { roughness: 0.6, metalness: 0.3 });
  const fond = new THREE.Mesh(new THREE.BoxGeometry(0.3, h.haut * 0.6, h.long), tole);
  fond.position.set(-h.large / 2, h.haut * 0.3, 0);
  hangar.add(fond);
  for (const s of [-1, 1]) {
    const mur = new THREE.Mesh(new THREE.BoxGeometry(h.large, h.haut * 0.6, 0.3), tole);
    mur.position.set(0, h.haut * 0.3, (s * h.long) / 2);
    hangar.add(mur);
  }
  // Une voûte : la moitié haute d'un cylindre couché dans la longueur.
  const toit = new THREE.Mesh(
    new THREE.CylinderGeometry(h.large / 2, h.large / 2, h.long, 16, 1, true, Math.PI / 2, Math.PI),
    mat(0xd8413a, { roughness: 0.7, side: THREE.DoubleSide }),
  );
  toit.rotation.x = Math.PI / 2;
  toit.position.y = h.haut * 0.6;
  toit.scale.set(1, 1, 0.55);
  hangar.add(toit);
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(h.large, h.long), mat(0x3a3d42));
  sol.rotation.x = -Math.PI / 2;
  sol.position.y = 0.04;
  hangar.add(sol);
  hangar.position.set(h.w, 0, h.u);
  hangar.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  g.add(hangar);
  // La tour de contrôle.
  const t = SECRET.tour;
  const tour = new THREE.Group();
  const fut = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 6, 10), mat(0xf4f1ea));
  fut.position.y = 3;
  const cabine = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.4, 1.6, 10), mat(0x6fb6d8, { roughness: 0.2, metalness: 0.2 }));
  cabine.position.y = 6.8;
  const chapeau = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.9, 0.6, 10), mat(0xd8413a));
  chapeau.position.y = 7.9;
  const balise = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff4030 }));
  balise.position.y = 8.4;
  tour.add(fut, cabine, chapeau, balise);
  tour.position.set(t.w, 0, t.u);
  tour.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  g.add(tour);
  // La manche à air, rayée orange et blanc.
  const m = SECRET.manche;
  const manche = new THREE.Group();
  const mat2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.2, 6), mat(0xb9bec4));
  mat2.position.y = 2.1;
  manche.add(mat2);
  for (let k = 0; k < 4; k++) {
    const r0 = 0.42 - k * 0.08;
    const anneau = new THREE.Mesh(new THREE.CylinderGeometry(r0 - 0.08, r0, 0.55, 10, 1, true), mat(k % 2 ? 0xf4f1ea : 0xff7a1f, { side: THREE.DoubleSide }));
    anneau.rotation.z = Math.PI / 2;
    anneau.position.set(0.35 + k * 0.55, 3.95 - k * 0.06, 0);
    manche.add(anneau);
  }
  manche.position.set(m.w, 0, m.u);
  g.add(manche);
  return g;
}

function palmiers(S) {
  const g = new THREE.Group();
  const tronc = mat(0x9c7348);
  const feuille = mat(0x4f9a45, { side: THREE.DoubleSide });
  const a = SECRET.aerodrome;
  const v = SECRET.volcan;
  const places = [];
  for (let k = 0; k < 60 && places.length < 14; k++) {
    const s = Math.sin(k * 91.7 + 13.3) * 43758.5453;
    const t = Math.sin(k * 47.1 + 7.9) * 12345.678;
    const u = (s - Math.floor(s) - 0.5) * 2 * SECRET.demiLong * 0.85;
    const w = (t - Math.floor(t) - 0.5) * 2 * SECRET.demiLarge * 0.85;
    const p = S.depuis(u, w);
    if (!surIleSecrete(p.x, p.z) || hauteurSol(p.x, p.z) > 0.05) continue;
    if (Math.abs(w - a.w) < a.largeur / 2 + 3 && u > a.u0 - 4 && u < a.u1 + 4) continue; // la piste
    if (Math.hypot(u - SECRET.hangar.u, w - SECRET.hangar.w) < 9) continue;
    if (Math.hypot(u - SECRET.tour.u, w - SECRET.tour.w) < 4) continue;
    if (Math.hypot(u - (v.u - v.rayon), w - v.w) < 7) continue; // devant la cascade
    if (u < -SECRET.demiLong + 18 && Math.abs(w) < 8) continue; // là où l'on retombe du saut
    if (places.some((q) => Math.hypot(q.u - u, q.w - w) < 5)) continue;
    places.push({ u, w, k });
  }
  for (const { u, w, k } of places) {
    const palmier = new THREE.Group();
    const h = 3.2 + (k % 3) * 0.6;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, h, 6), tronc);
    t.position.y = h / 2;
    t.rotation.z = 0.12;
    palmier.add(t);
    for (let f = 0; f < 6; f++) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 2.4), feuille);
      p.position.set(Math.sin((f / 6) * Math.PI * 2) * 0.9 + 0.35, h - 0.15, Math.cos((f / 6) * Math.PI * 2) * 0.9);
      p.rotation.set(-1.1, (f / 6) * Math.PI * 2, 0, "YXZ");
      palmier.add(p);
    }
    palmier.position.set(w, 0, u);
    palmier.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
    g.add(palmier);
  }
  return g;
}

// L'entonnoir de terre, du bord de la piste au tremplin, et le tremplin en planches.
function cheminEtTremplin(S) {
  const g = new THREE.Group();
  const terreM = mat(0xa47b52, { flatShading: false });
  for (const v of S.voies) {
    const long = Math.hypot(v.x1 - v.x0, v.z1 - v.z0);
    const terre = new THREE.Mesh(new THREE.PlaneGeometry(v.largeur, long + v.largeur * 0.4), terreM);
    terre.rotation.order = "YXZ";
    terre.rotation.set(-Math.PI / 2, Math.atan2(v.x1 - v.x0, v.z1 - v.z0), 0);
    terre.position.set((v.x0 + v.x1) / 2, 0.035, (v.z0 + v.z1) / 2);
    terre.receiveShadow = true;
    g.add(terre);
  }
  // Le tremplin : un plan incliné qui monte jusqu'à la lèvre, sur pilotis.
  const { longueur: L, largeur: W, hauteur: H } = TREMPLIN_SECRET;
  const rampe = new THREE.Group();
  const profil = new THREE.Shape([new THREE.Vector2(-L / 2, 0), new THREE.Vector2(L / 2, 0), new THREE.Vector2(L / 2, H), new THREE.Vector2(L / 2 - 0.4, H)]);
  const geo = new THREE.ExtrudeGeometry(profil, { depth: W, bevelEnabled: false });
  geo.translate(0, 0, -W / 2);
  geo.rotateY(-Math.PI / 2);
  const bois = mat(0x9a6b3f);
  const plan = new THREE.Mesh(geo, [bois, mat(0xb98a55)]);
  plan.castShadow = true;
  rampe.add(plan);
  for (let k = 1; k < 8; k++) {
    const planche = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, 0.05, 0.08), mat(0x6e4a2a));
    const z = -L / 2 + (k * L) / 8;
    planche.position.set(0, ((z + L / 2) / (L - 0.4)) * H + 0.03, z);
    planche.rotation.x = -Math.atan2(H, L - 0.4);
    rampe.add(planche);
  }
  rampe.position.set(S.tremplin.x, hauteurSol(S.tremplin.x, S.tremplin.z), S.tremplin.z);
  rampe.rotation.y = S.cap;
  g.add(rampe);
  return g;
}

// La porte du tunnel dans son rocher : fermée (planches et ferrures), ou
// ouverte (le noir du tunnel).
function porteTunnel(S) {
  const g = new THREE.Group();
  const p = S.porte;
  const f = { x: Math.sin(p.cap), z: Math.cos(p.cap) };
  const rocher = new THREE.Group();
  for (const [dx, dy, dz, s] of [[0, 1.3, -1.6, 2.2], [-1.9, 0.9, -1.2, 1.5], [1.9, 1, -1.3, 1.6], [0.4, 2.6, -1.9, 1.5]]) {
    const bloc = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mat(0x8c8174));
    bloc.position.set(dx, dy, dz);
    bloc.castShadow = true;
    rocher.add(bloc);
  }
  const cadre = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.5, 0.3), mat(0x6b6158));
  cadre.position.set(0, 1.25, -0.25);
  rocher.add(cadre);
  const fermee = new THREE.Group();
  const battant = new THREE.Mesh(new THREE.BoxGeometry(2, 2.1, 0.12), mat(0x7a5232));
  battant.position.set(0, 1.05, -0.05);
  fermee.add(battant);
  for (const y of [0.45, 1.65]) {
    const ferrure = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.12, 0.15), mat(0x3b3d42, { metalness: 0.5 }));
    ferrure.position.set(0, y, 0.02);
    fermee.add(ferrure);
  }
  const ouverte = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.1), new THREE.MeshBasicMaterial({ color: 0x0d0f12 }));
  ouverte.position.set(0, 1.05, -0.08);
  ouverte.visible = false;
  rocher.add(fermee, ouverte);
  rocher.position.set(p.x, hauteurSol(p.x, p.z), p.z);
  rocher.rotation.y = p.cap;
  g.add(rocher);
  g.userData.ouvrir = (oui) => {
    fermee.visible = !oui;
    ouverte.visible = oui;
  };
  void f;
  return g;
}

export function construireIleSecrete() {
  const S = ileSecrete();
  const g = new THREE.Group();
  const ile = new THREE.Group();
  ile.position.set(S.centre.x, 0, S.centre.z);
  ile.rotation.y = S.cap;
  const herbe = galette(1, 1.02, 2, mat(0x8cc762, { roughness: 1 }));
  herbe.position.y = -1;
  const k = 1 + SECRET.plage / SECRET.demiLarge;
  const sable = galette(k, k + 0.05, 3, mat(0xe8d39c, { roughness: 1 }));
  sable.position.y = -1.65;
  const fond = galette(k + 0.05, k + 0.18, 4, mat(0xc9b27a, { roughness: 1 }));
  fond.position.y = -4.6;
  // L'avion, garé dans le hangar, le nez vers la piste (visible une fois acheté).
  const avion = construireAvion();
  avion.position.set(SECRET.hangar.w + 0.6, AXE_AVION + 0.04, SECRET.hangar.u);
  avion.rotation.y = Math.PI / 2;
  avion.visible = false;
  avion.userData.id = "avion";
  ile.add(herbe, sable, fond, volcan(), cascade(S), aerodrome(), palmiers(S), avion);
  g.add(ile);
  g.userData.garerAvion = (oui) => {
    avion.visible = oui;
  };
  g.userData.allumerAvion = (nuit, t) => avion.userData.allumer(nuit, t);
  g.add(cheminEtTremplin(S));
  const porte = porteTunnel(S);
  g.add(porte);
  g.userData.ouvrirPorte = porte.userData.ouvrir;
  return g;
}
