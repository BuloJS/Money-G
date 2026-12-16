// 🏠 Intérieur de la Maison, en maison de poupée.
// Niveau 0 : la cabane (une pièce, les tirelires). 1 : salon + garage.
// 2 : chambre à l'étage (mezzanine au fond). 3 : salon plus grand.
// Les murs suivent le matériau acheté ; les tirelires, l'épargne de Finance.

import * as THREE from "three";
import { bloc, cylindre, couleurs, materiaux } from "../blocs.js";
import { textureTexte } from "../textures.js";
import { silhouette } from "../habitants.js";
import { construireVoiture } from "../maison.js";
import { construireSapinNoel } from "../saisons.js";
import { piece, lampe, tirelire, chat, tapis, meubles, jetable } from "./commun.js";

const DIMENSIONS = [
  { w: 3.4, d: 3, h: 2.2 },
  { w: 5, d: 4, h: 2.4 },
  { w: 5, d: 4, h: 2.4 },
  { w: 6, d: 4.6, h: 2.4 },
];
const GARAGE = { w: 2.8, h: 2.2 };
const parquet = new THREE.MeshStandardMaterial({ color: 0xb98a5a, roughness: 0.8 });
const COULEURS_BILAN = { livret: "#4c9be8", pel: "#6cc3a6", placements: "#e0a526", voiture: "#d9674f", sci: "#8e6bbf", cartes: "#3fb5b0" };

// ctx : { contenu (voir core/interieurs.js contenuMaison), materiau, noel }
export function construireInterieurMaison(ctx) {
  const c = ctx.contenu;
  const niveau = Math.max(0, Math.min(3, c.niveau));
  const { w, d, h } = DIMENSIONS[niveau];
  const hMur = c.etage ? h * 2 + 0.15 : h;
  const m = materiaux(ctx.materiau);
  const groupe = new THREE.Group();
  const murs = [];
  const lampes = [];
  const occupants = {};

  // ---------------------------------------------------------- le salon --
  const fenetres = [
    ...(niveau === 0 ? [{ face: "-z", u: 0.9, v: 1.25, w: 0.6, h: 0.6 }] : [{ face: "-z", u: -w / 4 - 0.3, v: 1.25, w: 0.8, h: 0.75 }, { face: "-z", u: w / 4 + 0.3, v: 1.25, w: 0.8, h: 0.75 }]),
    { face: "-x", u: -d / 4, v: 0.9 },
    { face: "+z", u: -w / 4, v: 0.9 },
  ];
  if (c.etage) fenetres.push({ face: "-z", u: w / 4, v: h + 1, w: 1, h: 0.8 }, { face: "-x", u: -d / 4, v: h + 1 });
  const salon = piece({
    w, d, h: hMur, mur: m.mur, sol: parquet, fenetres,
    portes: [{ face: "+z", u: w / 4, w: 0.85, h: 1.9 }, ...(c.garage ? [{ face: "+x", u: d / 4, w: 0.8, h: 1.85, mat: meubles.boisClair }] : [])],
  });
  groupe.add(salon.groupe);
  murs.push(...salon.murs);

  // Les tirelires, une par enveloppe, au fond de la pièce.
  const k = niveau === 0 ? 0.72 : 1;
  const pas = niveau === 0 ? (w - 0.6) / 4 : Math.min(1.05, (w - 1.3) / 4);
  c.tirelires.forEach((t, i) => {
    const g = new THREE.Group();
    g.position.set((i - 1.5) * pas, 0, -d / 2 + 0.5);
    g.add(bloc(0.62 * k, 0.22, 0.62 * k, meubles.boisClair));
    const cochon = tirelire(t.couleur, t.taille, t.solde <= 0);
    cochon.scale.multiplyScalar(k);
    cochon.position.y = 0.22;
    g.add(cochon);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5 * k, 0.17 * k),
      jetable(new THREE.MeshStandardMaterial({ map: textureTexte([{ texte: t.nom, couleur: "#3b2414" }], { largeur: 256, hauteur: 88, fond: "#e9d7b0", police: 0.6 }) })),
    );
    plaque.position.set(0, 0.12, 0.31 * k + 0.005);
    g.add(plaque);
    g.userData.fiche = t.fiche;
    groupe.add(g);
  });

  // Le cadre « Patrimoine » au-dessus des tirelires ; sous la mezzanine, il
  // serait caché : il monte alors au mur de la chambre.
  const cadreW = niveau === 0 ? 1.1 : c.etage ? 1.1 : 1.5;
  const cadre = new THREE.Group();
  if (c.etage) cadre.position.set(0.05, h + 1.1, -d / 2 + 0.02);
  else cadre.position.set(niveau === 0 ? -0.55 : 0, niveau === 0 ? 1.25 : 1.35, -d / 2 + 0.02);
  cadre.add(bloc(cadreW + 0.1, cadreW * 0.62 + 0.1, 0.05, meubles.bois, 0, 0, 0));
  const toile = new THREE.Mesh(
    new THREE.PlaneGeometry(cadreW, cadreW * 0.62),
    jetable(new THREE.MeshStandardMaterial({ map: textureCadre(c.cadre), roughness: 0.7 })),
  );
  toile.position.set(0, (cadreW * 0.62 + 0.1) / 2, 0.03);
  cadre.add(toile);
  cadre.userData.fiche = c.cadre.fiche;
  groupe.add(cadre);

  // Coussin et chat endormi.
  const coussin = cylindre(0.38, 0.1, meubles.plaid, -w * 0.24, 0, -d * 0.05, 16);
  coussin.scale.z = 0.85;
  groupe.add(coussin);
  const minou = chat();
  minou.position.set(-w * 0.24, 0.1, -d * 0.05);
  minou.rotation.y = 0.6;
  minou.userData.id = "occupant:chat";
  groupe.add(minou);
  occupants["occupant:chat"] = minou;

  // Toi, debout près de l'entrée.
  const toi = silhouette(0xf1c7a0, { haut: 0xe0832f, bas: 0x2b3a55, cheveux: 0x4a2c1a });
  toi.position.set(w * 0.3, 0, d * 0.3);
  toi.rotation.y = 0.5;
  toi.userData.id = "occupant:toi";
  toi.userData.hauteurBulle = 1.55;
  toutJetable(toi);
  groupe.add(toi);
  occupants["occupant:toi"] = toi;

  // Une lampe sur pied.
  const l = niveau === 0
    ? lampe({ x: -w / 2 + 0.3, y: 1.35, z: d / 2 - 0.35, pied: "sol" })
    : lampe({ x: -w / 2 + 0.35, y: 1.55, z: -d / 2 + 0.35, pied: "sol" });
  groupe.add(l);
  lampes.push(l);

  if (niveau === 1) {
    // Petit meuble bas côté gauche.
    groupe.add(bloc(0.4, 0.6, 1.2, meubles.bois, -w / 2 + 0.25, 0, -d / 2 + 1.5));
    groupe.add(bloc(0.3, 0.25, 0.3, meubles.coussin, -w / 2 + 0.25, 0.6, -d / 2 + 1.25));
  }

  if (c.etage) groupe.add(construireEtage(w, d, h, lampes));
  if (c.garage) {
    const g = construireGarage(w, d, c.voiture);
    groupe.add(g.groupe);
    murs.push(...g.murs);
    lampes.push(...g.lampes);
  }

  // En décembre, un petit sapin dans le coin.
  if (ctx.noel) {
    const sapin = construireSapinNoel();
    sapin.visible = true;
    toutJetable(sapin);
    sapin.scale.setScalar(niveau === 0 ? 0.3 : 0.38);
    sapin.position.set(w / 2 - 0.5, 0, d * 0.1);
    groupe.add(sapin);
  }

  // L'herbe autour de la maison.
  const largeur = w + (c.garage ? GARAGE.w + 0.12 : 0);
  const rayon = Math.hypot(largeur, d) / 2;
  const herbe = new THREE.Mesh(new THREE.CylinderGeometry(rayon + 4, rayon + 4, 0.1, 40), meubles.herbe);
  herbe.position.set(c.garage ? (GARAGE.w + 0.12) / 2 : 0, -0.2, 0);
  herbe.receiveShadow = true;
  groupe.add(herbe);

  const centre = new THREE.Vector3(c.garage ? (GARAGE.w + 0.12) / 2 : 0, c.etage ? h * 0.75 : h * 0.35, 0);
  return {
    groupe, murs, lampes, occupants,
    cadrage: { centre, rayon, hauteur: hMur },
    animer(dt, t) {
      minou.userData.respirer(t);
      toi.userData.corps.rotation.z = Math.sin(t * 1.3) * 0.03;
    },
  };
}

// Les silhouettes et le sapin créent leurs propres matériaux : on les libère avec la pièce.
function toutJetable(objet) {
  objet.traverse((o) => {
    if (o.material) jetable(o.material);
  });
}

// --------------------------------------------------------------- l'étage --
// Mezzanine sur la moitié du fond, escalier le long du mur de gauche.
function construireEtage(w, d, h, lampes) {
  const g = new THREE.Group();
  const dalle = bloc(w, 0.15, d / 2, parquet, 0, h, -d / 4);
  g.add(dalle);
  g.add(bloc(w, 0.15, 0.04, couleurs.cadre, 0, h, 0.01));
  // Garde-corps, sauf là où arrive l'escalier.
  const debut = -w / 2 + 0.95;
  g.add(bloc(w / 2 - debut, 0.05, 0.05, meubles.bois, (debut + w / 2) / 2, h + 0.95, -0.03));
  for (let x = debut; x <= w / 2 - 0.05; x += 0.35) g.add(bloc(0.04, 0.95, 0.04, meubles.bois, x, h + 0.15, -0.03));
  // Escalier : marches pleines qui montent de l'avant vers la mezzanine.
  const n = 9;
  const course = (d / 2 - 0.3) / n;
  for (let i = 0; i < n; i++) {
    g.add(bloc(0.85, ((i + 1) * h) / n, course, meubles.boisClair, -w / 2 + 0.45, 0, d / 2 - 0.3 - course * (i + 0.5)));
  }

  // La chambre : lit, table de nuit et sa lampe, armoire, tapis.
  const y = h + 0.15;
  const lit = new THREE.Group();
  lit.add(bloc(1.3, 0.3, 1.9, meubles.bois, 0, 0, 0));
  lit.add(bloc(1.2, 0.18, 1.8, meubles.drap, 0, 0.3, 0));
  lit.add(bloc(1.22, 0.06, 1.1, meubles.plaid, 0, 0.46, 0.33));
  lit.add(bloc(0.8, 0.14, 0.35, meubles.coussin, 0, 0.48, -0.65));
  lit.add(bloc(1.3, 0.8, 0.08, meubles.bois, 0, 0, -0.95));
  lit.rotation.y = Math.PI / 2;
  lit.position.set(w / 2 - 1.05, y, -d / 2 + 0.75);
  g.add(lit);
  g.add(bloc(0.45, 0.5, 0.4, meubles.bois, w / 2 - 2.25, y, -d / 2 + 0.3));
  const l = lampe({ x: w / 2 - 2.25, y: y + 0.72, z: -d / 2 + 0.3 });
  l.add(cylindre(0.03, 0.2, couleurs.metal, w / 2 - 2.25, y + 0.5, -d / 2 + 0.3, 6));
  g.add(l);
  lampes.push(l);
  g.add(bloc(0.9, 1.7, 0.5, meubles.boisClair, -w / 2 + 1.5, y, -d / 2 + 0.3));
  g.add(bloc(0.02, 1.6, 0.02, meubles.bois, -w / 2 + 1.5, y + 0.05, -d / 2 + 0.56));
  const t = tapis(1.4, 0.9, 0x6c8fc0);
  t.position.set(-0.2, y, -d / 4 - 0.1);
  g.add(t);
  return g;
}

// ------------------------------------------------------------- le garage --
function construireGarage(w, d, voiture) {
  const x = w / 2 + 0.12 + GARAGE.w / 2;
  const p = piece({
    w: GARAGE.w, d, h: GARAGE.h, x, mur: materiaux("pierre").socle, sol: meubles.beton,
    faces: ["-z", "+z", "+x"],
    portes: [{ face: "+z", u: 0, w: 2.2, h: 1.75, mat: couleurs.cadre }],
    fenetres: [{ face: "+x", u: -d / 4, v: 1.1, w: 0.7, h: 0.5 }],
  });
  // Étagère du fond avec quelques caisses.
  const e = new THREE.Group();
  e.position.set(0, 0, -d / 2 + 0.22);
  for (const yy of [0.05, 0.6, 1.15]) e.add(bloc(1.8, 0.04, 0.35, meubles.etagere, 0, yy, 0));
  for (const xx of [-0.88, 0.88]) e.add(bloc(0.04, 1.4, 0.35, meubles.etagere, xx, 0, 0));
  e.add(bloc(0.4, 0.3, 0.3, meubles.boisClair, -0.5, 0.64, 0));
  e.add(bloc(0.3, 0.22, 0.28, couleurs.rouge, 0.3, 0.64, 0));
  e.add(bloc(0.5, 0.25, 0.3, couleurs.bleu, 0.2, 1.19, 0));
  p.groupe.add(e);
  if (voiture) {
    const v = construireVoiture(voiture.modele);
    v.position.set(0, 0, 0.35);
    v.userData.fiche = voiture.fiche;
    p.groupe.add(v);
  }
  // Applique au-dessus de l'étagère.
  const l = lampe({ x: 0, y: 1.75, z: -d / 2 + 0.15 });
  l.add(bloc(0.05, 0.05, 0.15, couleurs.metal, 0, 1.78, -d / 2 + 0.06));
  p.groupe.add(l);
  return { groupe: p.groupe, murs: p.murs, lampes: [l] };
}

// --------------------------------------------------------- le tableau --
// Total du patrimoine et barre colorée de ses parts.
function textureCadre({ total, lignes }) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 318;
  const g = c.getContext("2d");
  g.fillStyle = "#fbf4e4";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#5b6b76";
  g.textAlign = "center";
  g.font = "bold 38px system-ui, sans-serif";
  g.fillText("PATRIMOINE", 256, 70);
  g.fillStyle = "#22303a";
  g.font = "bold 76px system-ui, sans-serif";
  g.fillText(`${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(total)} €`, 256, 165, 470);
  const somme = lignes.reduce((t, l) => t + l.valeur, 0);
  let x = 40;
  if (!somme) {
    g.fillStyle = "#e2d4b8";
    g.fillRect(40, 205, 432, 46);
  }
  for (const l of lignes) {
    const lw = (l.valeur / somme) * 432;
    g.fillStyle = COULEURS_BILAN[l.id] ?? "#999";
    g.fillRect(x, 205, lw, 46);
    x += lw;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
