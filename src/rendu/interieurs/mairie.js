// 🏛️ Intérieur de la Mairie, en maison de poupée (à partir du niveau 1).
// Tableau en liège des quêtes en cours (une fiche et sa jauge chacune), mur
// des médailles (une par réussite), maquettes des parcelles SCI sur la table,
// et le maire.

import * as THREE from "three";
import { bloc, cylindre, couleurs, materiaux } from "../blocs.js";
import { silhouetteMaire } from "../habitants.js";
import { construireSci } from "../sci.js";
import { piece, lampe, meubles, sols, toutJetable, textureDessin, plaque, ajuster } from "./commun.js";

const SALLES = [
  null,
  { w: 5.5, d: 4.2, h: 2.8 },
  { w: 6, d: 4.6, h: 3 },
  { w: 6.5, d: 5, h: 3.2 },
];
const liege = new THREE.MeshStandardMaterial({ color: 0xb98b5a, roughness: 1 });
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.6, ...extra });
// Or : quête libre (on se l'est fixée), argent : palier, cuivre : chantier SCI.
const METAUX = { libre: mat(0xe8b730), auto: mat(0xc9ced4), sci: mat(0xc07a45) };
const RUBANS = [0x2a54a6, 0xd23b32, 0x2f9a57, 0x8e44ad].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));

// ctx : { contenu (voir core/interieurs.js contenuMairie), materiau }
export function construireInterieurMairie(ctx) {
  const c = ctx.contenu;
  const niveau = Math.max(1, Math.min(3, c.niveau));
  const { w, d, h } = SALLES[niveau];
  const m = materiaux(ctx.materiau);
  const groupe = new THREE.Group();
  const lampes = [];
  const occupants = {};

  const salle = piece({
    w, d, h, mur: m.mur, sol: sols.damier,
    fenetres: [
      { face: "-x", u: d / 4 + 0.2, v: 1, w: 0.9, h: 1.1 },
      { face: "-z", u: w / 2 - 0.75, v: 1.1, w: 0.7, h: 1.2 },
      { face: "+z", u: -w / 4, v: 1, w: 0.9, h: 1.1 },
    ],
    portes: [{ face: "+z", u: w / 4, w: 1.1, h: 2.1 }],
  });
  groupe.add(salle.groupe);

  // --- Le tableau en liège des quêtes en cours, au fond.
  const notes = c.notes.length ? c.notes : [{ titre: "Aucune quête en cours", ratio: 0, vide: true, fiche: { titre: "📜 Quêtes", lignes: ["Rien en cours", "Crée une quête dans le panneau 📋"] } }];
  const colonnes = Math.max(2, Math.ceil(notes.length / 2));
  const carte = { l: 0.76, h: 0.56 };
  const tl = colonnes * (carte.l + 0.12) + 0.2;
  const th = 2 * (carte.h + 0.12) + 0.2;
  const tableau = new THREE.Group();
  tableau.position.set(Math.min(0, w / 2 - 1.25 - tl / 2), 0.95, -d / 2 + 0.02);
  tableau.add(bloc(tl + 0.1, th + 0.1, 0.04, meubles.bois, 0, -0.05, 0));
  tableau.add(bloc(tl, th, 0.05, liege, 0, 0, 0.01));
  notes.forEach((n, i) => {
    const col = i % colonnes;
    const rang = Math.floor(i / colonnes);
    const g = new THREE.Group();
    g.position.set(-tl / 2 + 0.16 + col * (carte.l + 0.12) + carte.l / 2, th - 0.16 - carte.h / 2 - rang * (carte.h + 0.12), 0.065);
    g.rotation.z = ((i * 37) % 7 - 3) * 0.012; // légèrement de travers, comme à la main
    g.add(plaque(carte.l, carte.h, textureNote(n)));
    const punaise = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), n.libre ? couleurs.rouge : couleurs.bleu);
    punaise.position.set(0, carte.h / 2 - 0.03, 0.02);
    g.add(punaise);
    g.userData.fiche = n.fiche;
    tableau.add(g);
  });
  if (c.autresQuetes > 0) {
    const g = new THREE.Group();
    g.position.set(tl / 2 - 0.2, -0.02, 0.07);
    g.add(plaque(0.36, 0.14, textureTexte(`+${c.autresQuetes} autre${c.autresQuetes > 1 ? "s" : ""}`)));
    tableau.add(g);
  }
  groupe.add(tableau);

  // --- Le mur des médailles, à gauche.
  const mur = new THREE.Group();
  mur.position.set(-w / 2 + 0.03, 0.95, -d / 4);
  mur.rotation.y = Math.PI / 2;
  const parRang = 3;
  const rangs = Math.max(2, Math.ceil(Math.max(1, c.medailles.length) / parRang));
  const ml = 1.5;
  const mh = rangs * 0.42 + 0.35;
  mur.add(bloc(ml, mh, 0.05, meubles.bois, 0, 0, 0));
  const titre = plaque(ml - 0.2, 0.18, textureTexte(`MÉDAILLES · ${c.totalMedailles}`));
  titre.position.set(0, mh - 0.15, 0.03);
  mur.add(titre);
  c.medailles.forEach((med, i) => {
    const g = construireMedaille(med.type, i);
    g.position.set((i % parRang - 1) * 0.45, mh - 0.55 - Math.floor(i / parRang) * 0.42, 0.04);
    g.userData.fiche = med.fiche;
    mur.add(g);
  });
  // Les crochets vides attendent les prochaines réussites.
  for (let i = c.medailles.length; i < rangs * parRang; i++) {
    mur.add(bloc(0.04, 0.04, 0.04, couleurs.metal, (i % parRang - 1) * 0.45, mh - 0.42 - Math.floor(i / parRang) * 0.42, 0.04));
  }
  mur.userData.fiche = c.tableauMedailles.fiche;
  groupe.add(mur);

  // --- La table des maquettes : une par parcelle SCI.
  const table = new THREE.Group();
  table.position.set(w * 0.16, 0, d * 0.16);
  table.add(bloc(2.1, 0.06, 0.95, meubles.boisClair, 0, 0.72, 0));
  for (const [x, z] of [[-0.95, -0.38], [0.95, -0.38], [-0.95, 0.38], [0.95, 0.38]]) table.add(bloc(0.07, 0.72, 0.07, meubles.bois, x, 0, z));
  c.parcelles.forEach((p, i) => {
    const maquette = construireSci(0, "bois", { statut: p.statut, ratio: p.ratio, nom: p.nom, loyer: p.loyer });
    maquette.scale.setScalar(0.2);
    maquette.position.set((i - 1) * 0.66, 0.78, 0.02);
    const socle = bloc(0.6, 0.02, 0.6, meubles.herbe, (i - 1) * 0.66, 0.78, 0.02);
    const g = new THREE.Group();
    g.add(socle, maquette);
    g.userData.fiche = p.fiche;
    table.add(g);
  });
  table.userData.fiche = c.plan.fiche;
  groupe.add(table);

  // --- Le maire, entre le tableau et la table.
  const maire = toutJetable(silhouetteMaire());
  maire.position.set(-w * 0.17, 0, d * 0.06);
  maire.rotation.y = 0.45;
  maire.userData.id = "occupant:maire";
  maire.userData.hauteurBulle = 1.75;
  groupe.add(maire);
  occupants["occupant:maire"] = maire;

  // Lampe sur pied, et colonnes aux coins du fond dès le niveau 2.
  const lp = lampe({ x: w / 2 - 0.35, y: 1.6, z: -0.2, pied: "sol" });
  groupe.add(lp);
  lampes.push(lp);
  if (niveau >= 2) {
    for (const x of [-w / 2 + 0.25, w / 2 - 0.25]) groupe.add(cylindre(0.17, h, couleurs.colonne, x, 0, -d / 2 + 0.25, 12));
  }
  // Un tapis rouge de la porte vers la table.
  groupe.add(bloc(0.9, 0.02, d / 2 - 0.3, couleurs.rouge, w / 4, 0, d / 4 + 0.15));

  const rayon = Math.hypot(w, d) / 2;
  const dehors = new THREE.Mesh(new THREE.CylinderGeometry(rayon + 4, rayon + 4, 0.1, 40), meubles.herbe);
  dehors.position.y = -0.2;
  dehors.receiveShadow = true;
  groupe.add(dehors);

  return {
    groupe, murs: salle.murs, lampes, occupants,
    cadrage: { centre: new THREE.Vector3(0, h * 0.4, 0), rayon, hauteur: h },
    animer(dt, t) {
      maire.userData.corps.rotation.z = Math.sin(t * 0.9) * 0.025;
    },
  };
}

// Une fiche de quête punaisée : titre et jauge.
function textureNote(n) {
  return textureDessin(256, 198, (g, W, H) => {
    g.fillStyle = n.vide ? "#fdf8ea" : n.libre ? "#fff4b8" : "#e8f1fb";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#22303a";
    g.textAlign = "center";
    // Le titre sur deux lignes au plus.
    const mots = String(n.titre).split(/\s+/);
    let lignes = [mots.join(" ")];
    if (ajuster(g, lignes[0], W - 24, 34) < 24 && mots.length > 1) {
      const milieu = Math.ceil(mots.length / 2);
      lignes = [mots.slice(0, milieu).join(" "), mots.slice(milieu).join(" ")];
      const t = Math.min(...lignes.map((l) => ajuster(g, l, W - 24, 30)));
      g.font = `bold ${t}px system-ui, sans-serif`;
    }
    lignes.forEach((l, i) => g.fillText(l, W / 2, 70 + i * 36 - (lignes.length - 1) * 14));
    if (n.vide) return;
    g.fillStyle = "#d9cfbf";
    g.fillRect(20, 140, W - 40, 26);
    g.fillStyle = n.ratio >= 1 ? "#3f8f4f" : "#e0832f";
    g.fillRect(20, 140, (W - 40) * Math.min(1, n.ratio), 26);
    g.fillStyle = "#5b6b76";
    g.font = "bold 22px system-ui, sans-serif";
    g.fillText(`${Math.round(n.ratio * 100)} %`, W / 2, 190);
  });
}

function textureTexte(texte) {
  return textureDessin(384, 64, (g, W, H) => {
    g.fillStyle = "#e9d7b0";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#3b2414";
    g.textAlign = "center";
    g.textBaseline = "middle";
    ajuster(g, texte, W - 20, 38);
    g.fillText(texte, W / 2, H / 2 + 2);
  });
}

// Médaille pendue à son ruban.
function construireMedaille(type, i) {
  const g = new THREE.Group();
  const ruban = bloc(0.12, 0.16, 0.01, RUBANS[i % RUBANS.length], 0, 0.1, 0);
  ruban.castShadow = false;
  g.add(ruban);
  const disque = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 18), METAUX[type] ?? METAUX.auto);
  disque.rotation.x = Math.PI / 2;
  disque.position.y = 0.02;
  g.add(disque);
  const etoile = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), METAUX[type] ?? METAUX.auto);
  etoile.position.set(0, 0.02, 0.025);
  etoile.scale.z = 0.3;
  g.add(etoile);
  return g;
}
