// Le jet ski : le modèle (amarré au ponton ou piloté), les bosses flottantes,
// le sillage, les éclaboussures et la caméra qui suit. Les règles du pilotage
// sont dans le cœur (core/jetski.js) ; ici, on ne fait qu'afficher.

import * as THREE from "three";
import { creerLignesVitesse } from "./vitesse.js";
import { refleter } from "./reflets.js";
import { BOSSES, ENFONCE, ILOTS, NIVEAU_MER, hauteurMer, nouveauJetski, pas, tailleBosse } from "../core/jetski.js";
import { enSousPas } from "../core/figures.js";

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, flatShading: true, ...extra });
const blanc = mat(0xf7f7f2);
const sombre = mat(0x23262d);
const chrome = mat(0xb9c2cc, { metalness: 0.6, roughness: 0.35 });
const PEINTURE = 0x13a3b5;

// Vue de dessus : arrière carré aux coins arrondis, flancs, nez effilé.
function contourCoque(echelle = 1) {
  const f = new THREE.Shape();
  const k = echelle;
  f.moveTo(-0.34 * k, -1.02 * k);
  f.lineTo(0.34 * k, -1.02 * k);
  f.quadraticCurveTo(0.45 * k, -1.02 * k, 0.45 * k, -0.85 * k);
  f.lineTo(0.45 * k, 0.15 * k);
  f.quadraticCurveTo(0.42 * k, 0.8 * k, 0, 1.18 * k);
  f.quadraticCurveTo(-0.42 * k, 0.8 * k, -0.45 * k, 0.15 * k);
  f.lineTo(-0.45 * k, -0.85 * k);
  f.quadraticCurveTo(-0.45 * k, -1.02 * k, -0.34 * k, -1.02 * k);
  return f;
}

// La coque : le contour extrudé vers le haut, arrondi, au fond en V, le nez
// qui remonte.
function geometrieCoque() {
  const geo = new THREE.ExtrudeGeometry(contourCoque(), {
    depth: 0.26, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 10,
  });
  geo.rotateX(Math.PI / 2); // le contour (x, y) passe dans le plan (x, z), nez vers +z, l'épaisseur vers le bas
  geo.translate(0, 0.32, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    const z = p.getZ(i);
    if (y < 0.15) x *= 0.62 + y * 1.6; // fond en V
    if (z > 0.45 && y < 0.2) y += (z - 0.45) * 0.32; // le nez remonte
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

const lisse = (color, roughness = 0.5) => new THREE.MeshStandardMaterial({ color, roughness });
const blancLisse = new THREE.MeshStandardMaterial({ color: 0xf7f7f2, roughness: 0.35, side: THREE.DoubleSide });

// Une forme plate dans le plan (z, y), posée contre un flanc en x.
function plaque(points, x) {
  const geo = new THREE.ShapeGeometry(new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y))));
  geo.rotateY(-Math.PI / 2);
  geo.translate(x, 0, 0);
  return geo;
}

// Le contour de la coque vu de dessus, poussé vers l'extérieur de `d` : [x, z].
function contourDecale(d) {
  const pts = contourCoque().getPoints(40).map((p) => [p.x, p.y]);
  if (Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 1e-6) pts.pop();
  return pts.map(([x, z], i) => {
    const [xa, za] = pts[(i - 1 + pts.length) % pts.length];
    const [xb, zb] = pts[(i + 1) % pts.length];
    let nx = zb - za;
    let nz = -(xb - xa);
    const n = Math.hypot(nx, nz) || 1;
    nx /= n;
    nz /= n;
    // Vers l'extérieur : du même côté que le point, vu du centre.
    if (nx * x + nz * (z - 0.05) < 0) {
      nx = -nx;
      nz = -nz;
    }
    return [x + nx * d, z + nz * d];
  });
}

function toileJet(l, h, dessiner) {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  dessiner(c.getContext("2d"), l, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let tapisT = null;
const textureTapis = () => (tapisT ??= toileJet(32, 128, (c, l, h) => {
  c.fillStyle = "#202329";
  c.fillRect(0, 0, l, h);
  c.fillStyle = "#3a3f48";
  for (let y = 2; y < h; y += 6) c.fillRect(2, y, l - 4, 2);
}));
let logoT = null;
const textureLogo = () => (logoT ??= toileJet(128, 40, (c, l, h) => {
  c.font = "italic bold 30px system-ui, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineWidth = 5;
  c.strokeStyle = "#1b1d22";
  c.strokeText("MG·JET", l / 2, h / 2 + 1);
  c.fillStyle = "#ffffff";
  c.fillText("MG·JET", l / 2, h / 2 + 1);
}));

export function construireJetski({ pilote = false, couleur = PEINTURE } = {}) {
  const g = new THREE.Group();
  const peinture = refleter(new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.3, metalness: 0.15 }), 0.9);
  const coque = new THREE.Mesh(geometrieCoque(), refleter(mat(0xf7f7f2, { flatShading: false, roughness: 0.35 }), 0.6));
  // Le pont coloré, un peu plus petit que la coque.
  const geoPont = new THREE.ExtrudeGeometry(contourCoque(0.9), { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 10 });
  geoPont.rotateX(Math.PI / 2);
  const pont = new THREE.Mesh(geoPont, peinture);
  pont.position.y = 0.44;
  // Capot avant arrondi et petit pare-brise fumé.
  const capot = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), peinture);
  capot.scale.set(1.15, 0.6, 1.5);
  capot.position.set(0, 0.44, 0.55);
  // Pare-brise fumé, galbé (un morceau de cylindre incliné).
  const parebrise = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.34, 0.17, 18, 1, true, -0.62, 1.24),
    refleter(new THREE.MeshStandardMaterial({ color: 0x1f3442, roughness: 0.08, metalness: 0.5, transparent: true, opacity: 0.78, side: THREE.DoubleSide }), 1.3),
  );
  parebrise.position.set(0, 0.66, 0.06);
  parebrise.rotation.x = -0.55;
  // Tableau de bord : un bloc sombre, deux cadrans qui s'éclairent la nuit.
  const tableau = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.1), lisse(0x1b1e24, 0.5));
  tableau.position.set(0, 0.67, 0.27);
  tableau.rotation.x = -0.5;
  const cadran = new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x58d6ff, emissiveIntensity: 0.5 });
  for (const s of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.CircleGeometry(0.03, 14), cadran);
    c.position.set(s * 0.06, 0.705, 0.285);
    c.rotation.x = -0.5 - Math.PI / 2 + Math.PI / 2 - 1.07;
    g.add(c);
  }
  // Deux ouïes sur le capot.
  for (const s of [-1, 1]) {
    const ouie = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.16), lisse(0x15181d, 0.8));
    ouie.position.set(s * 0.15, 0.6, 0.62);
    ouie.rotation.x = 0.25;
    g.add(ouie);
  }
  // Selle longue et rembourrée, deux tons, liseré clair.
  const selle = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.62, 6, 14), lisse(0x1d2026, 0.75));
  selle.rotation.x = Math.PI / 2;
  selle.scale.set(1.15, 1, 0.75);
  selle.position.set(0, 0.6, -0.35);
  const bandeSelle = new THREE.Mesh(new THREE.CapsuleGeometry(0.152, 0.3, 6, 14), peinture);
  bandeSelle.rotation.x = Math.PI / 2;
  bandeSelle.scale.set(1.16, 1, 0.76);
  bandeSelle.position.set(0, 0.6, -0.44);
  const passepoil = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.012, 6, 20), lisse(0xd9dde2, 0.4));
  passepoil.scale.set(1.15, 0.75, 1);
  passepoil.position.set(0, 0.6, -0.04);
  g.add(tableau, bandeSelle, passepoil);
  // Colonne, guidon chromé et poignées.
  const colonne = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.3, 8), sombre);
  colonne.position.set(0, 0.7, 0.2);
  colonne.rotation.x = -0.4;
  const guidon = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 8), chrome);
  guidon.rotation.z = Math.PI / 2;
  guidon.position.set(0, 0.84, 0.15);
  for (const s of [-1, 1]) {
    const poignee = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 8), sombre);
    poignee.rotation.z = Math.PI / 2;
    poignee.position.set(s * 0.3, 0.84, 0.15);
    g.add(poignee);
  }
  // Flancs : une vague de couleur qui remonte vers le nez, un liseré blanc,
  // le logo ; tapis antidérapants de chaque côté de la selle.
  const vague = [];
  for (let k = 0; k <= 24; k++) {
    const t = k / 24;
    vague.push([-0.98 + t * 1.12, 0.16 + 0.05 * t + 0.035 * Math.sin(t * Math.PI * 1.5)]);
  }
  const forme = (bas, haut) => [...vague.map(([z, y]) => [z, y + bas]), ...vague.slice().reverse().map(([z, y]) => [z, y + haut + 0.05 * (z + 0.98)])];
  const tapisMat = new THREE.MeshStandardMaterial({ map: textureTapis(), roughness: 0.95 });
  const logo = new THREE.MeshStandardMaterial({ map: textureLogo(), transparent: true, roughness: 0.4, side: THREE.DoubleSide });
  const peintureFlanc = refleter(peinture.clone(), 0.9);
  peintureFlanc.side = THREE.DoubleSide;
  for (const s of [-1, 1]) {
    const x = s * 0.503;
    const bande = new THREE.Mesh(plaque(forme(0.02, 0.09), x), peintureFlanc);
    const lisere = new THREE.Mesh(plaque(forme(0.11, 0.125), x), blancLisse);
    const sigle = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.085), logo);
    sigle.position.set(x + s * 0.002, 0.25, -0.3);
    sigle.rotation.y = s * Math.PI / 2;
    const tapis = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.75), tapisMat);
    tapis.position.set(s * 0.29, 0.49, -0.42);
    // Rétroviseur sur une tige.
    const tige = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 5), sombre);
    tige.position.set(s * 0.2, 0.86, 0.24);
    tige.rotation.z = s * 0.6;
    const retro = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), lisse(0x1b1e24, 0.4));
    retro.scale.set(1.4, 0.8, 0.5);
    retro.position.set(s * 0.26, 0.92, 0.24);
    // Aileron de stabilité à l'arrière, sous la ligne de flottaison.
    const aileron = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.26), sombre);
    aileron.position.set(s * 0.47, 0.12, -0.86);
    g.add(bande, lisere, sigle, tapis, tige, retro, aileron);
  }
  // Le liston : un jonc sombre tout autour du pont.
  const liston = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(contourDecale(0.052).map(([x, z]) => new THREE.Vector3(x, 0.385, z)), true), 120, 0.022, 6, true), lisse(0x2a2e35, 0.5));
  g.add(liston);
  // À l'arrière : la tuyère du jet et une poignée chromée.
  const tuyere = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.14, 12).rotateX(Math.PI / 2), sombre);
  tuyere.position.set(0, 0.17, -1.08);
  const poigneeArriere = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 6, 12, Math.PI), chrome);
  poigneeArriere.position.set(0, 0.5, -0.92);
  g.add(tuyere, poigneeArriere);
  g.userData.tuyere = tuyere;
  const phare = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 0.3 }),
  );
  phare.scale.set(1.6, 0.7, 1);
  phare.position.set(0, 0.56, 1.0);
  for (const m of [coque, pont, capot, selle, colonne, guidon]) m.castShadow = true;
  g.add(coque, pont, capot, parebrise, selle, colonne, guidon, phare);
  g.userData.phare = phare.material;
  if (pilote) {
    const p = construirePilote();
    g.add(p);
    g.userData.pilote = p;
  }
  return g;
}

// Un membre : une gélule d'un point à un autre.
function membre(a, b, r, materiau) {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, d.length(), 4, 8), materiau);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.castShadow = true;
  return m;
}

// Le pilote, assis sur la selle, penché sur le guidon, les mains sur les
// poignées : combinaison sombre, gilet de sauvetage orange, casque à visière.
function construirePilote() {
  const g = new THREE.Group();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const combi = mat(0x2b3a55, { roughness: 0.8 });
  const gilet = mat(0xff7a1a, { roughness: 0.7 });
  const peau = mat(0xf1c7a0);
  for (const s of [-1, 1]) {
    g.add(membre(V(s * 0.1, 0.8, -0.48), V(s * 0.2, 0.84, -0.16), 0.07, combi)); // cuisse
    g.add(membre(V(s * 0.2, 0.84, -0.16), V(s * 0.28, 0.55, -0.3), 0.06, combi)); // jambe
    const pied = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.18), sombre);
    pied.position.set(s * 0.29, 0.53, -0.24);
    g.add(pied);
    g.add(membre(V(s * 0.17, 1.15, -0.25), V(s * 0.27, 0.92, 0.0), 0.05, gilet)); // bras
    g.add(membre(V(s * 0.27, 0.92, 0.0), V(s * 0.3, 0.85, 0.14), 0.045, combi)); // avant-bras
    const main = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), peau);
    main.position.set(s * 0.3, 0.85, 0.15);
    g.add(main);
  }
  // Le buste penché en avant, dans son gilet.
  g.add(membre(V(0, 0.84, -0.48), V(0, 1.12, -0.28), 0.15, gilet));
  const sangle = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.05, 12), sombre);
  sangle.position.set(0, 0.95, -0.4);
  sangle.rotation.x = 0.62;
  g.add(sangle);
  // Le casque et sa visière fumée.
  const casque = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), refleter(mat(0xf7f7f2, { flatShading: false, roughness: 0.3 }), 0.8));
  casque.position.set(0, 1.33, -0.16);
  casque.castShadow = true;
  const bandeau = new THREE.Mesh(new THREE.SphereGeometry(0.143, 14, 4, 0, Math.PI * 2, 1.25, 0.3), mat(PEINTURE));
  bandeau.position.copy(casque.position);
  const visiere = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 12, 6, Math.PI / 2 - 0.9, 1.8, 1.15, 0.55),
    refleter(new THREE.MeshStandardMaterial({ color: 0x1b2a38, roughness: 0.08, metalness: 0.5 }), 1.3),
  );
  visiere.position.copy(casque.position);
  g.add(casque, bandeau, visiere);
  return g;
}

// Un tremplin à deux pentes, façon rampe de cascade : flancs de couleur
// (orange, violet pour le méga, rouge pour la sortie) bordés de rails blancs,
// piste antidérapante sombre avec des chevrons jaunes vers la crête, bande de
// danger jaune et noire et barre chromée à la lèvre. Sur l'eau (jet ski) il
// flotte sur deux boudins ; sur la piste (voiture), il est posé sur le goudron
// avec des bordures à damier.
export function construireBosse(b, { flotteurs = true } = {}) {
  const g = new THREE.Group();
  const { longueur: L, largeur: W, hauteur: H } = b.longueur ? b : tailleBosse(b);
  const plateau = b.mega ? 0.9 : 0.35;
  const profil = new THREE.Shape([
    new THREE.Vector2(-L / 2, 0), new THREE.Vector2(L / 2, 0),
    new THREE.Vector2(plateau, H), new THREE.Vector2(-plateau, H),
  ]);
  const geo = new THREE.ExtrudeGeometry(profil, { depth: W, bevelEnabled: false });
  geo.translate(0, 0, -W / 2);
  geo.rotateY(-Math.PI / 2); // le profil court le long de z
  const teinte = b.sortie ? 0xd8413a : b.mega ? 0x7b4bd8 : 0xff8a3d;
  const flanc = mat(teinte);
  const rampe = new THREE.Mesh(geo, [flanc, mat(0x3a3d44, { roughness: 0.9 })]);
  rampe.castShadow = true;
  g.add(rampe);

  // La piste de chaque pente : une toile posée juste au-dessus.
  const deck = new THREE.MeshStandardMaterial({ map: texturePiste(b.mega || b.sortie ? "#ffd23f" : "#ff9f45"), roughness: 0.85 });
  const pente = Math.atan2(H, L / 2 - plateau);
  const longueurPente = Math.hypot(H, L / 2 - plateau);
  for (const sens of [0, Math.PI]) {
    const cote = new THREE.Group();
    cote.rotation.y = sens;
    const support = new THREE.Group();
    support.position.set(0, H / 2 + 0.015, -(L / 2 + plateau) / 2);
    support.rotation.x = -pente;
    const plan = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.98, longueurPente), deck);
    plan.rotation.x = -Math.PI / 2;
    support.add(plan);
    cote.add(support);
    g.add(cote);
  }
  // Le plateau : bande de danger jaune et noire, et une barre chromée à chaque lèvre.
  const danger = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.98, plateau * 2), new THREE.MeshStandardMaterial({ map: textureDanger(), roughness: 0.7 }));
  danger.rotation.x = -Math.PI / 2;
  danger.position.y = H + 0.015;
  g.add(danger);
  const barre = new THREE.CylinderGeometry(0.06, 0.06, W, 10).rotateZ(Math.PI / 2);
  for (const sz of [-1, 1]) {
    const lev = new THREE.Mesh(barre, chrome);
    lev.position.set(0, H + 0.01, sz * plateau);
    g.add(lev);
  }
  // Des rails blancs le long des arêtes, et une bande claire au milieu des flancs.
  const rail = mat(0xf7f3ea);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, longueurPente + 0.05), rail);
      r.position.set(sx * (W / 2 - 0.02), H / 2 + 0.03, sz * (L / 2 + plateau) / 2);
      r.rotation.x = sz * pente;
      g.add(r);
      const bande = new THREE.Mesh(new THREE.BoxGeometry(0.02, H * 0.14, (L / 2 - plateau) * 0.72), rail);
      bande.position.set(sx * (W / 2 + 0.005), H * 0.3, sz * ((L / 2 + plateau) / 2 + (L / 2 - plateau) * 0.12));
      bande.rotation.x = sz * pente * 0.55;
      g.add(bande);
    }
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, plateau * 2 + 0.05), rail);
    r.position.set(sx * (W / 2 - 0.02), H + 0.03, 0);
    g.add(r);
  }
  const jaune = mat(0xffd23f);
  const rf = b.mega ? 0.32 : 0.2;
  if (!flotteurs) {
    // Des bordures rouge et blanc au pied des pentes, pour les voir de loin.
    for (const s of [-1, 1]) {
      for (let k = 0; k < 6; k++) {
        const plot = new THREE.Mesh(new THREE.BoxGeometry(W / 6, 0.12, 0.3), mat(k % 2 ? 0xffffff : 0xd8413a));
        plot.position.set(-W / 2 + W / 12 + (k * W) / 6, 0.06, s * (L / 2 + 0.15));
        g.add(plot);
      }
    }
  }
  for (const s of flotteurs ? [-1, 1] : []) {
    const flotteur = new THREE.Mesh(new THREE.CylinderGeometry(rf, rf, L * 0.9, 8), jaune);
    flotteur.rotation.x = Math.PI / 2;
    flotteur.position.set(s * (W / 2 + rf * 0.6), rf * 0.6, 0);
    g.add(flotteur);
  }
  // Fanions : un sur le côté, deux sur les flancs d'un méga-tremplin (assez
  // à l'écart pour ne pas boucher la vue en passant dessus).
  const k = b.mega ? 1.5 : 1;
  const poses = b.mega ? [[-W / 2 - 0.7, 0], [W / 2 + 0.7, 0]] : [[W / 2 + 0.12, 0]];
  for (const [x, y] of poses) {
    const mat2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * k, 0.03 * k, 1.6 * k, 5), sombre);
    mat2.position.set(x, y + 0.8 * k, 0);
    const fanion = new THREE.Mesh(new THREE.BufferGeometry(), mat(b.mega ? 0xffd23f : 0xe8452c, { side: THREE.DoubleSide }));
    fanion.geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 1.6, 0, 0, 1.2, 0, 0, 1.4, 0.55], 3));
    fanion.geometry.scale(k, k, k);
    fanion.geometry.computeVertexNormals();
    fanion.position.set(x, y, 0);
    g.add(mat2, fanion);
  }
  return g;
}

// La piste d'une pente : grain sombre, deux lignes blanches au bord, trois
// chevrons qui pointent vers le haut de la pente (le bas de la toile), et la
// bande de danger tout en haut.
const PISTES = {};
function texturePiste(couleur) {
  if (PISTES[couleur]) return PISTES[couleur];
  const toile = document.createElement("canvas");
  toile.width = 128;
  toile.height = 256;
  const c = toile.getContext("2d");
  c.fillStyle = "#3a3d44";
  c.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 500; i++) {
    c.fillStyle = Math.random() < 0.5 ? "#454951" : "#30333a";
    c.fillRect(Math.random() * 128, Math.random() * 256, 2, 2);
  }
  c.fillStyle = "#eeeae0";
  c.fillRect(4, 0, 5, 256);
  c.fillRect(119, 0, 5, 256);
  c.strokeStyle = couleur;
  c.lineWidth = 14;
  c.lineCap = "round";
  c.lineJoin = "round";
  for (let k = 0; k < 3; k++) {
    const y = 50 + k * 56;
    c.beginPath();
    c.moveTo(26, y);
    c.lineTo(64, y + 32);
    c.lineTo(102, y);
    c.stroke();
  }
  rayures(c, 0, 234, 128, 22);
  const t = new THREE.CanvasTexture(toile);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return (PISTES[couleur] = t);
}

// Bandes diagonales jaunes et noires.
function rayures(c, x, y, l, h) {
  c.save();
  c.beginPath();
  c.rect(x, y, l, h);
  c.clip();
  c.fillStyle = "#1d1f24";
  c.fillRect(x, y, l, h);
  c.fillStyle = "#ffd23f";
  for (let k = -h; k < l + h; k += 24) {
    c.beginPath();
    c.moveTo(x + k, y + h);
    c.lineTo(x + k + 12, y + h);
    c.lineTo(x + k + 12 + h, y);
    c.lineTo(x + k + h, y);
    c.fill();
  }
  c.restore();
}

let DANGER = null;
function textureDanger() {
  if (DANGER) return DANGER;
  const toile = document.createElement("canvas");
  toile.width = 128;
  toile.height = 32;
  rayures(toile.getContext("2d"), 0, 0, 128, 32);
  DANGER = new THREE.CanvasTexture(toile);
  DANGER.colorSpace = THREE.SRGBColorSpace;
  return DANGER;
}

// Un îlot : sable, rocher et un palmier penché.
function construireIlot(r) {
  const g = new THREE.Group();
  const sable = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.3, 1, 9), mat(0xe8d39c, { roughness: 1 }));
  sable.position.y = -0.4;
  const rocher = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.35, 0), mat(0x9a968c, { roughness: 1 }));
  rocher.position.set(r * 0.35, 0.3, -r * 0.2);
  const tronc = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 3.2, 6), mat(0x8a6038, { roughness: 1 }));
  tronc.position.set(-r * 0.2, 1.6, 0);
  tronc.rotation.z = 0.25;
  g.add(sable, rocher, tronc);
  const feuille = mat(0x3f9a45, { side: THREE.DoubleSide, roughness: 1 });
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.35, 2, 4), feuille);
    f.position.set(-r * 0.2 - 0.4, 3.1, 0);
    f.rotation.set(Math.PI / 2 - 0.5, (i / 6) * Math.PI * 2, 0, "YXZ");
    f.translateY(0.9);
    g.add(f);
  }
  return g;
}

// Particules : des ronds d'écume posés sur l'eau (sillage) et des gouttes
// qui retombent (gerbe, éclaboussures). Instanciées : deux appels de dessin.
export function creerParticules(nombre, geometrie, materiau) {
  const mesh = new THREE.InstancedMesh(geometrie, materiau, nombre);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const liste = Array.from({ length: nombre }, () => ({ vie: 0, age: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, taille: 1 }));
  let prochain = 0;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const pos = new THREE.Vector3();
  function lancer(p) {
    Object.assign(liste[prochain], { vx: 0, vy: 0, vz: 0, taille: 1 }, p, { age: 0 });
    prochain = (prochain + 1) % nombre;
  }
  function animer(dt, maj) {
    liste.forEach((p, i) => {
      let s = 0;
      if (p.age < p.vie) {
        p.age += dt;
        maj(p, dt);
        s = p.echelle(p.age / p.vie) * p.taille;
      }
      m.compose(pos.set(p.x, p.y, p.z), q, sc.setScalar(Math.max(s, 1e-4)));
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  function vider() {
    for (const p of liste) p.age = p.vie;
  }
  return { mesh, lancer, animer, vider };
}

const ecume = (k) => (0.35 + k * 1.1) * (1 - k * k);
const goutte = (k) => 1 - k;

// Ce qu'on voit au loin dès que la caméra descend à hauteur d'homme (jet ski,
// monture) : la mer de l'île s'arrête à 70 m, alors un anneau de la même eau
// la prolonge, des îlots meublent l'horizon et la brume le fond dans le ciel.
export function construireHorizon(mer) {
  const g = new THREE.Group();
  g.visible = false;
  const large = new THREE.Mesh(new THREE.RingGeometry(66, 400, 64, 1).rotateX(-Math.PI / 2), mer.material);
  large.position.y = NIVEAU_MER - 0.15;
  g.add(large);
  for (const i of ILOTS) {
    const o = construireIlot(i.r);
    o.position.set(i.x, NIVEAU_MER, i.z);
    o.rotation.y = i.x;
    g.add(o);
  }
  return g;
}

export function creerBalade(scene) {
  const groupe = new THREE.Group();
  groupe.visible = false;
  scene.add(groupe);

  const engin = construireJetski({ pilote: true });
  engin.rotation.order = "YXZ";
  groupe.add(engin);

  // Ombre ronde sous l'engin : elle dit à quelle hauteur on vole.
  const ombre = new THREE.Mesh(
    new THREE.CircleGeometry(0.9, 20),
    new THREE.MeshBasicMaterial({ color: 0x0b2a3a, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  ombre.rotation.x = -Math.PI / 2;
  groupe.add(ombre);

  const sillage = creerParticules(
    110,
    new THREE.CircleGeometry(0.35, 8).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false }),
  );
  const gouttes = creerParticules(90, new THREE.IcosahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: 0xeaf8ff }));
  groupe.add(sillage.mesh, gouttes.mesh);
  const lignes = creerLignesVitesse();
  // En l'air, une traînée d'embruns blancs sort de la tuyère : on lit la figure.
  const trainee = creerParticules(
    80,
    new THREE.IcosahedronGeometry(0.07, 0),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  groupe.add(lignes.mesh, trainee.mesh);
  const ici = new THREE.Vector3();
  let pose = 0; // le pilote se lève en l'air, se tend pendant les figures

  const bosses = BOSSES.map((b) => {
    const o = construireBosse(b);
    o.position.set(b.x, NIVEAU_MER, b.z);
    o.rotation.y = b.rot;
    groupe.add(o);
    return o;
  });

  // Phare avant pour la nuit (ajouté seulement pendant la balade).
  const lampe = new THREE.SpotLight(0xfff0c8, 0, 28, 0.5, 0.6, 1.2);
  lampe.position.set(0, 0.6, 0.9);
  lampe.target.position.set(0, -0.6, 9);
  engin.add(lampe.target);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
  const vise = new THREE.Vector3();
  let capCamera = 0;
  let fovBase = 58;
  let secousse = 0; // la caméra tremble un instant à l'arrivée d'un saut
  let coupFov = 0; // le champ s'ouvre d'un coup au décollage
  let yAvant = 0;
  let s = null;
  let inclinaison = 0;
  let tangage = 0;
  let minuterie = 0;

  function cadrer(dt) {
    const k = dt === null ? 1 : Math.min(1, dt * 3.5);
    let ecart = s.cap - capCamera;
    ecart = Math.atan2(Math.sin(ecart), Math.cos(ecart));
    capCamera += ecart * k;
    const fx = Math.sin(capCamera);
    const fz = Math.cos(capCamera);
    const haut = NIVEAU_MER + 2.7 + (s.y - NIVEAU_MER) * 0.55;
    // En l'air, la caméra recule un peu : on voit tout le saut.
    const recul = 6.4 + (s.enLair ? Math.min(1.6, s.tAir * 1.6) : 0);
    const but = new THREE.Vector3(s.x - fx * recul, haut, s.z - fz * recul);
    if (dt === null) camera.position.copy(but);
    else camera.position.lerp(but, Math.min(1, dt * 6));
    vise.set(s.x + fx * 4, s.y + 0.5, s.z + fz * 4);
    if (secousse > 0 && dt) {
      vise.x += (Math.random() - 0.5) * secousse;
      vise.y += (Math.random() - 0.5) * secousse;
      secousse = Math.max(0, secousse - dt * 1.6);
    }
    camera.lookAt(vise);
    // Un peu plus large quand on file : la vitesse se sent.
    coupFov = dt ? Math.max(0, coupFov - dt * 14) : 0;
    const fov = fovBase + Math.max(0, s.v - 7) * 0.7 + (s.booste ? 6 : 0) + coupFov;
    camera.fov += (fov - camera.fov) * (dt === null ? 1 : Math.min(1, dt * 3));
    camera.updateProjectionMatrix();
  }

  function demarrer(t) {
    s = nouveauJetski(t);
    capCamera = s.cap;
    inclinaison = 0;
    sillage.vider();
    gouttes.vider();
    trainee.vider();
    pose = 0;
    groupe.visible = true;
    engin.add(lampe);
    cadrer(null);
  }

  function arreter() {
    const bilan = s ? { record: s.record, sauts: s.sauts, figures: s.recordFigures } : { record: 0, sauts: 0, figures: 0 };
    s = null;
    groupe.visible = false;
    engin.remove(lampe);
    return bilan;
  }

  function eclabousser(n, force) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = force * (0.5 + Math.random());
      gouttes.lancer({
        x: s.x, y: s.y + 0.2, z: s.z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: force * (1.2 + Math.random()),
        vie: 0.6 + Math.random() * 0.4, taille: 0.8 + Math.random() * 0.8, echelle: goutte,
      });
    }
  }

  function animer(dt, t, entrees, nuit) {
    if (!s) return [];
    // En petits pas fixes : les sauts sont les mêmes à toute fréquence d'image.
    const r = enSousPas(pas, s, entrees, dt, t);
    s = r.etat;
    for (const e of r.evenements) {
      if (e.type === "atterrissage") {
        eclabousser(12 + Math.round(e.duree * 10), 2.2);
        secousse = Math.max(secousse, Math.min(0.4, 0.08 + e.duree * 0.14));
      }
      else if (e.type === "plouf") eclabousser(28, 3);
      else if (e.type === "choc") eclabousser(8, 1.6);
      else if (e.type === "bosse" || e.type === "saut") {
        eclabousser(6, 1.2);
        if (e.type === "bosse") coupFov = Math.max(coupFov, 5);
      } else if (e.type === "mega") {
        eclabousser(14, 1.8);
        coupFov = Math.max(coupFov, 9);
      }
    }

    // Position et attitude : penché dans les virages, nez qui suit la houle
    // ou la trajectoire en l'air ; les figures ajoutent leurs tours complets
    // (vrille autour de la verticale, tonneau sur le côté, salto en arrière).
    const sens = s.enLair ? 0 : s.guidon ?? 0;
    inclinaison += (sens * 0.4 * Math.min(1, s.v / 6) - inclinaison) * Math.min(1, dt * 6);
    engin.position.set(s.x, s.y, s.z);
    const fx = Math.sin(s.cap);
    const fz = Math.cos(s.cap);
    // Sur la pente d'une bosse, le nez suit la pente.
    const surBosse = !s.enLair && (s.rampe ?? 0) > 0.01;
    const pente = s.enLair
      ? -s.vy * 0.06
      : surBosse
        ? -Math.atan2(s.y - yAvant, Math.max(0.02, s.v * dt))
        : (hauteurMer(s.x - fx * 0.8, s.z - fz * 0.8, t) - hauteurMer(s.x + fx * 0.8, s.z + fz * 0.8, t)) * 0.6 - 0.05 * (s.v / 13);
    yAvant = s.y;
    tangage += (pente - tangage) * Math.min(1, dt * (surBosse ? 16 : 8));
    const f = s.figures;
    engin.rotation.x = tangage - f.salto * Math.PI * 2;
    engin.rotation.y = s.cap + f.vrille * Math.PI * 2;
    engin.rotation.z = inclinaison + f.tonneau * f.sensTonneau * Math.PI * 2;
    const p = engin.userData.pilote;
    // En l'air il se soulève de la selle ; pendant une figure, il se tend en arrière.
    const enFigure = f.vrille < f.cibleVrille || f.tonneau % 1 > 0.01 || f.salto % 1 > 0.01;
    pose += ((s.enLair ? (enFigure ? 1 : 0.45) : 0) - pose) * Math.min(1, dt * 7);
    p.position.y = pose * 0.14 + (s.enLair ? 0 : Math.sin(t * 9) * 0.015 * (s.v / 13));
    p.position.z = -pose * 0.12;
    p.rotation.x = -pose * 0.35;
    p.rotation.z = s.enLair ? 0 : inclinaison * 0.5; // il se penche encore plus dans le virage
    if (s.enLair && s.tAir > 0.08) {
      engin.updateMatrixWorld(true);
      engin.userData.tuyere.getWorldPosition(ici);
      trainee.lancer({
        x: ici.x, y: ici.y, z: ici.z, vx: fx * s.v * 0.5, vz: fz * s.v * 0.5, vy: s.vy * 0.5,
        vie: 0.6, taille: 1 + Math.random() * 0.5, echelle: (k) => 1 - k,
      });
    }
    trainee.animer(dt, (q, d) => {
      q.x += q.vx * d;
      q.y += q.vy * d;
      q.z += q.vz * d;
    });

    const mer = hauteurMer(s.x, s.z, t);
    const hauteur = Math.max(0, s.y - mer);
    ombre.position.set(s.x, mer + 0.03, s.z);
    ombre.scale.setScalar(1 / (1 + hauteur * 0.35));
    ombre.material.opacity = 0.35 / (1 + hauteur * 0.5);

    // Sillage : deux traînées d'écume derrière, et une gerbe quand on file.
    minuterie -= dt;
    if (!s.enLair && s.v > 1.5 && minuterie <= 0) {
      minuterie = 0.035;
      const dx = Math.cos(s.cap) * 0.3; // côtés (perpendiculaire au cap)
      const dz = -Math.sin(s.cap) * 0.3;
      for (const c of [-1, 1]) {
        const x = s.x - fx * 1 + dx * c;
        const z = s.z - fz * 1 + dz * c;
        // L'écume s'écarte : le sillage dessine un V.
        sillage.lancer({ x, z, y: mer + 0.04, vx: dx * c * 2.2, vz: dz * c * 2.2, vie: 1.8, taille: 0.45 + 0.5 * (s.v / 13), echelle: ecume });
      }
      if (s.v > 7) {
        // La gerbe du jet d'eau, à l'arrière : plus haute quand on file.
        // Au boost, une vraie queue de coq.
        for (let k = 0; k < (s.booste ? 5 : 2); k++) {
          gouttes.lancer({
            x: s.x - fx * 1.1, y: mer + 0.25, z: s.z - fz * 1.1,
            vx: -fx * (2 + Math.random()) + (Math.random() - 0.5) * 0.8, vz: -fz * (2 + Math.random()) + (Math.random() - 0.5) * 0.8,
            vy: 2.2 + (s.v / 13) * 1.6 + Math.random() + (s.booste ? 2.5 : 0), vie: 0.6, taille: 0.9 + Math.random() * 0.6, echelle: goutte,
          });
        }
      }
    }
    sillage.animer(dt, (q, d) => {
      q.x += q.vx * d;
      q.z += q.vz * d;
      q.y = hauteurMer(q.x, q.z, t) + 0.04;
    });
    gouttes.animer(dt, (q, d) => {
      q.vy -= 9 * d;
      q.x += q.vx * d;
      q.y += q.vy * d;
      q.z += q.vz * d;
    });

    BOSSES.forEach((b, i) => {
      bosses[i].position.y = hauteurMer(b.x, b.z, t) - ENFONCE;
    });

    engin.userData.phare.emissiveIntensity = 0.3 + nuit * 2.5;
    lampe.intensity = nuit * 30;
    sillage.mesh.material.opacity = 0.42 * (1 - nuit * 0.55);
    gouttes.mesh.material.color.setHex(nuit > 0.5 ? 0x9fb4c4 : 0xeaf8ff);
    cadrer(dt);
    const vent = Math.max(0, Math.min(1, (s.v - 12) / 6)) * 0.5 + (s.booste ? 0.5 : 0);
    lignes.animer(dt, camera, Math.min(1, vent), s.v * 1.4);
    return r.evenements;
  }

  function redimensionner(l, h) {
    camera.aspect = l / h;
    fovBase = camera.aspect < 0.8 ? 72 : 58;
    camera.fov = fovBase;
    camera.updateProjectionMatrix();
  }

  return { camera, demarrer, arreter, animer, redimensionner, etat: () => s };
}
