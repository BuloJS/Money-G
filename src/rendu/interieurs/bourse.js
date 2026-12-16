// 📈 Intérieur de la Bourse, en maison de poupée (à partir du niveau 1).
// Un écran par ligne au mur (vert en plus-value, rouge en moins-value, plus
// grand si la ligne pèse lourd), le bandeau des cours qui défile, l'horloge,
// et le courtier derrière son bureau.

import * as THREE from "three";
import { bloc, cylindre, couleurs, materiaux } from "../blocs.js";
import { textureDefilante } from "../textures.js";
import { silhouette } from "../habitants.js";
import { heureActuelle } from "../ciel.js";
import { piece, lampe, meubles, sols, toutJetable, textureDessin, plaque, ajuster } from "./commun.js";

const SALLES = [
  null,
  { w: 5, d: 4, h: 2.6, sol: "parquet", colonnes: 3 },
  { w: 6, d: 4.6, h: 3, sol: "marbre", colonnes: 4 },
  { w: 6.5, d: 5, h: 3.2, sol: "sombre", colonnes: 4 },
];
const cadreEcran = new THREE.MeshStandardMaterial({ color: 0x1d2127, roughness: 0.5, metalness: 0.3 });
const fr = (v) => v.toFixed(1).replace(".", ",");

// ctx : { contenu (voir core/interieurs.js contenuBourse), materiau }
export function construireInterieurBourse(ctx) {
  const c = ctx.contenu;
  const niveau = Math.max(1, Math.min(3, c.niveau));
  const { w, d, h, sol, colonnes } = SALLES[niveau];
  const m = materiaux(ctx.materiau);
  const groupe = new THREE.Group();
  const lampes = [];
  const occupants = {};

  const salle = piece({
    w, d, h, mur: m.mur, sol: sols[sol],
    fenetres: [
      { face: "-x", u: d / 4, v: 0.9, w: 1, h: 0.8 },
      { face: "+z", u: -w / 4, v: 0.9, w: 1.1, h: 1 },
      ...(niveau === 3 ? [{ face: "+x", u: 0, v: 0.6, w: 2.6, h: 2 }] : []),
    ],
    portes: [{ face: "+z", u: w / 4, w: 1, h: 2 }],
  });
  groupe.add(salle.groupe);

  // --- Le mur d'écrans : deux rangées au fond, le surplus sur le mur de gauche.
  const auFond = colonnes * 2;
  const cellule = { l: (w - 0.8) / colonnes, h: 0.78 };
  const rangees = [1.0, 1.0 + cellule.h + 0.1];
  c.ecrans.forEach((e, i) => {
    const g = construireEcran(e, Math.min(cellule.l - 0.12, 1.05), cellule.h - 0.1);
    if (i < auFond) {
      // Une rangée incomplète reste centrée sur le mur.
      const col = i % colonnes;
      const rang = Math.floor(i / colonnes);
      const dansRang = Math.min(colonnes, Math.min(c.ecrans.length, auFond) - rang * colonnes);
      g.position.set(cellule.l * (col - (dansRang - 1) / 2), rangees[rang], -d / 2 + 0.04);
    } else {
      // Mur de gauche, moitié du fond.
      const j = i - auFond;
      const pas = (d / 2 - 0.3) / 2;
      g.position.set(-w / 2 + 0.04, rangees[Math.floor(j / 2)], -d / 2 + 0.3 + pas * ((j % 2) + 0.5));
      g.rotation.y = Math.PI / 2;
    }
    groupe.add(g);
  });

  // --- Le bandeau des cours, en haut du mur du fond.
  const hb = 0.32;
  const largeurBandeau = w - 0.3;
  const bandeau = plaque(largeurBandeau, hb, textureBandeau(c.bandeau, largeurBandeau / hb), { brille: 0.8 });
  bandeau.position.set(0, h - 0.3, -d / 2 + 0.03);
  groupe.add(bandeau);
  groupe.add(bloc(largeurBandeau + 0.08, hb + 0.08, 0.04, cadreEcran, 0, h - 0.3 - hb / 2 - 0.04, -d / 2 + 0.005));

  // --- L'horloge, sur le mur de gauche au-dessus de la fenêtre.
  const horloge = construireHorloge();
  horloge.position.set(-w / 2 + 0.05, Math.min(h - 0.45, 2.25), d / 4);
  horloge.rotation.y = Math.PI / 2;
  groupe.add(horloge);

  // --- Le bureau du courtier ; sa façade affiche le portefeuille.
  const bureau = new THREE.Group();
  bureau.position.set(0.55, 0, 0.45);
  bureau.add(bloc(1.7, 0.06, 0.7, meubles.bois, 0, 0.76, 0));
  bureau.add(bloc(1.7, 0.74, 0.06, meubles.bois, 0, 0.02, 0.32));
  for (const x of [-0.82, 0.82]) bureau.add(bloc(0.06, 0.76, 0.7, meubles.bois, x, 0, 0));
  const facade = plaque(1.5, 0.6, textureFacade(c.tableau));
  facade.position.set(0, 0.42, 0.355);
  bureau.add(facade);
  // L'écran du courtier, tourné vers lui, et une petite lampe.
  bureau.add(bloc(0.55, 0.36, 0.04, cadreEcran, -0.52, 0.88, -0.12));
  bureau.add(bloc(0.08, 0.1, 0.08, cadreEcran, -0.52, 0.82, -0.1));
  const l = lampe({ x: 0.68, y: 1.12, z: -0.1 });
  l.add(cylindre(0.03, 0.3, couleurs.metal, 0.68, 0.82, -0.1, 6));
  bureau.add(l);
  lampes.push(l);
  bureau.userData.fiche = c.tableau.fiche;
  groupe.add(bureau);

  // Fauteuil et courtier derrière le bureau.
  groupe.add(bloc(0.55, 0.45, 0.5, meubles.tissu, 0.55, 0, -0.45));
  const courtier = toutJetable(silhouette(0xe8b48a, { haut: 0x2b3a55, bas: 0x23262b, cheveux: 0x2a1a10 }));
  courtier.userData.corps.add(bloc(0.07, 0.34, 0.04, couleurs.rouge, 0, 0.5, 0.23)); // cravate
  courtier.position.set(0.55, 0, -0.2);
  courtier.rotation.y = 0.35;
  courtier.userData.id = "occupant:courtier";
  courtier.userData.hauteurBulle = 1.55;
  groupe.add(courtier);
  occupants["occupant:courtier"] = courtier;

  // Deux chaises pour les visiteurs, une lampe sur pied.
  // (sur le côté, pour ne pas cacher la façade du bureau)
  for (const z of [0.05, 0.75]) groupe.add(chaise(-0.65, z, -Math.PI / 2));
  const lp = lampe({ x: -w / 2 + 0.35, y: 1.6, z: d / 2 - 0.4, pied: "sol" });
  groupe.add(lp);
  lampes.push(lp);
  if (niveau >= 2) {
    // Colonnes du temple, aux coins du fond.
    for (const x of [-w / 2 + 0.25, w / 2 - 0.25]) groupe.add(cylindre(0.16, h, couleurs.colonne, x, 0, -d / 2 + 0.25, 12));
  }

  const rayon = Math.hypot(w, d) / 2;
  const dehors = new THREE.Mesh(new THREE.CylinderGeometry(rayon + 4, rayon + 4, 0.1, 40), meubles.herbe);
  dehors.position.y = -0.2;
  dehors.receiveShadow = true;
  groupe.add(dehors);

  let derniere = -1;
  return {
    groupe, murs: salle.murs, lampes, occupants,
    cadrage: { centre: new THREE.Vector3(0, h * 0.4, 0), rayon, hauteur: h },
    animer(dt, t) {
      courtier.userData.corps.rotation.z = Math.sin(t * 1.1) * 0.025;
      // L'horloge suit l'heure (forcée par ?heure= si besoin), recalculée chaque seconde.
      if (Math.floor(t) !== derniere) {
        derniere = Math.floor(t);
        horloge.userData.regler(heureActuelle());
      }
    },
  };
}

// Chaise de visiteur ; `rot` oriente l'assise (0 : on regarde vers −z).
function chaise(x, z, rot) {
  const g = new THREE.Group();
  g.add(bloc(0.44, 0.08, 0.44, meubles.tissu, 0, 0.4, 0));
  g.add(bloc(0.44, 0.5, 0.08, meubles.tissu, 0, 0.48, 0.2));
  for (const [dx, dz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) g.add(bloc(0.04, 0.4, 0.04, couleurs.metal, dx, 0, dz));
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  return g;
}

// Un écran : cadre sombre et image lumineuse (ticker, performance, petite courbe).
function construireEcran(e, largeurMax, hauteurMax) {
  const g = new THREE.Group();
  const k = 0.62 + 0.38 * e.taille;
  const lw = largeurMax * k;
  const lh = hauteurMax * k;
  g.add(bloc(lw + 0.06, lh + 0.06, 0.05, cadreEcran, 0, (hauteurMax - lh) / 2 - 0.03, 0));
  const image = plaque(lw, lh, textureEcran(e), { brille: 0.85 });
  image.position.set(0, hauteurMax / 2, 0.03);
  g.add(image);
  g.userData.fiche = e.fiche;
  return g;
}

function textureEcran(e) {
  return textureDessin(256, 170, (g, W, H) => {
    const teinte = e.manquant ? "#5b6b76" : e.hausse ? "#2fbf6a" : "#e5534b";
    g.fillStyle = "#0d1418";
    g.fillRect(0, 0, W, H);
    g.fillStyle = teinte;
    g.fillRect(0, 0, W, 8);
    g.fillStyle = "#f4f1e8";
    g.textAlign = "left";
    ajuster(g, e.ticker, W - 24, 44);
    g.fillText(e.ticker, 12, 50);
    g.fillStyle = teinte;
    const perf = e.manquant ? "sans cours" : `${e.perf >= 0 ? "▲ +" : "▼ −"}${fr(Math.abs(e.perf))} %`;
    ajuster(g, perf, W - 24, 34);
    g.fillText(perf, 12, 92);
    if (e.manquant) return;
    // Courbe stylisée : elle monte ou descend selon la plus-value.
    g.strokeStyle = teinte;
    g.lineWidth = 4;
    g.beginPath();
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const x = 12 + (i / n) * (W - 24);
      const pente = (e.hausse ? -1 : 1) * (i / n) * 34;
      const y = 140 + pente + Math.sin(i * 1.7 + e.ticker.length) * 7;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
  });
}

// Bandeau : « PHARE ▲ +1,2 %  •  ALIZE ▼ −0,4 % », comme dehors.
function textureBandeau(lignes, ratio) {
  const segments = [];
  const liste = lignes.length ? lignes : [{ ticker: "AUCUNE LIGNE", jour: 0, vide: true }];
  liste.forEach((l, i) => {
    if (i) segments.push({ texte: "   •   ", couleur: "#6b7a86" });
    segments.push({ texte: `${l.ticker} `, couleur: "#f4f1e8" });
    if (!l.vide) {
      const hausse = l.jour >= 0;
      segments.push({ texte: `${hausse ? "▲ +" : "▼ −"}${fr(Math.abs(l.jour))} %`, couleur: hausse ? "#46d17d" : "#ff6b5e" });
    }
  });
  return textureDefilante(segments, { ratio, vitesse: 70 });
}

function textureFacade({ valeur, plusValue }) {
  return textureDessin(512, 205, (g, W, H) => {
    g.fillStyle = "#f6efe0";
    g.fillRect(0, 0, W, H);
    g.strokeStyle = "#c9a227";
    g.lineWidth = 8;
    g.strokeRect(8, 8, W - 16, H - 16);
    g.textAlign = "center";
    g.fillStyle = "#5b6b76";
    g.font = "bold 32px system-ui, sans-serif";
    g.fillText("PORTEFEUILLE", W / 2, 56);
    g.fillStyle = "#22303a";
    const nb = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
    const texte = `${nb.format(valeur)} €`;
    ajuster(g, texte, W - 60, 70);
    g.fillText(texte, W / 2, 128);
    g.fillStyle = plusValue >= 0 ? "#2f9a57" : "#d23b32";
    g.font = "bold 34px system-ui, sans-serif";
    g.fillText(`${plusValue >= 0 ? "+" : "−"}${nb.format(Math.abs(plusValue))} €`, W / 2, 178);
  });
}

// Horloge murale : cadran, aiguilles des heures et des minutes.
function construireHorloge() {
  const g = new THREE.Group();
  const r = 0.3;
  const cadran = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.05, 24), couleurs.blanc);
  cadran.rotation.x = Math.PI / 2;
  g.add(cadran);
  const tour = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 6, 24), couleurs.or);
  g.add(tour);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const repere = bloc(0.02, i % 3 ? 0.04 : 0.07, 0.01, couleurs.metal, Math.sin(a) * r * 0.82, Math.cos(a) * r * 0.82, 0.03);
    repere.rotation.z = -a;
    g.add(repere);
  }
  const aiguille = (long, epais) => {
    const pivot = new THREE.Group();
    pivot.position.z = 0.04;
    const a = new THREE.Mesh(new THREE.BoxGeometry(epais, long, 0.015), couleurs.metal);
    a.position.y = long / 2;
    pivot.add(a);
    g.add(pivot);
    return pivot;
  };
  const heures = aiguille(r * 0.5, 0.035);
  const minutes = aiguille(r * 0.78, 0.022);
  g.userData.regler = (heure) => {
    const hh = ((heure % 12) + 12) % 12;
    heures.rotation.z = -(hh / 12) * Math.PI * 2;
    minutes.rotation.z = -((heure % 1) * Math.PI * 2);
  };
  return g;
}
