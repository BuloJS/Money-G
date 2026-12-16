// 🍺 Intérieur du Bar, en maison de poupée (à partir du niveau 1).
// Le comptoir et le barman, la carte de mes sorties avec une punaise par
// ville, l'étagère des trophées (une coupe par catégorie de lieu), l'ardoise
// du dernier lieu, des tables qui s'ajoutent avec le niveau. En décembre, une
// guirlande.

import * as THREE from "three";
import { bloc, cylindre, couleurs, materiaux, enseigne } from "../blocs.js";
import { textureArdoise } from "../textures.js";
import { silhouette } from "../habitants.js";
import { TITRES_ARDOISE } from "../bar.js";
import { piece, lampe, meubles, toutJetable, plaque, textureDessin, ajuster, jetable } from "./commun.js";

const SALLES = [null, { w: 5.5, d: 4.5, h: 2.7 }, { w: 6, d: 5, h: 2.8 }, { w: 6.5, d: 5.5, h: 3 }];
const plancher = new THREE.MeshStandardMaterial({ color: 0x7a5233, roughness: 0.85 });
const zinc = new THREE.MeshStandardMaterial({ color: 0xb8bec4, roughness: 0.3, metalness: 0.7 });
const cuir = new THREE.MeshStandardMaterial({ color: 0x8a3b24, roughness: 0.7 });
const verres = [0x2f7a3a, 0x7a2f2f, 0xc79a2b, 0x3d5a80, 0xe9e2d0].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.85 }));
// Le sujet de chaque coupe, selon la catégorie.
const SUJETS = { restaurant: 0xe9e2d0, bar: 0xc79a2b, boite: 0xb06cc8, ski: 0x4c9be8, stade: 0x5bb04a };
const GUIRLANDE = [0xe8452c, 0xffd34d, 0x4c9be8, 0x5bb04a].map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9 }));

// ctx : { contenu (voir core/interieurs.js contenuBar), materiau, noel }
export function construireInterieurBar(ctx) {
  const c = ctx.contenu;
  const niveau = Math.max(1, Math.min(3, c.niveau));
  const { w, d, h } = SALLES[niveau];
  const m = materiaux(ctx.materiau);
  const groupe = new THREE.Group();
  const lampes = [];
  const occupants = {};

  const salle = piece({
    w, d, h, mur: m.mur, sol: plancher,
    fenetres: [
      { face: "-x", u: d / 2 - 0.8, v: 0.9, w: 0.8, h: 0.8 },
      { face: "+z", u: -w / 4, v: 0.9, w: 1.2, h: 1 },
    ],
    portes: [{ face: "+z", u: w / 4, w: 0.95, h: 2 }],
  });
  groupe.add(salle.groupe);

  // --- Le mur du fond : bouteilles à gauche, trophées à droite.
  const zMur = -d / 2 + 0.17;
  const xBouteilles = -w / 4 + 0.1;
  for (const y of [1.15, 1.65]) {
    groupe.add(bloc(w / 2 - 0.4, 0.05, 0.3, meubles.bois, xBouteilles, y, zMur));
    for (let i = 0; i < 9; i++) {
      const x = xBouteilles - (w / 2 - 0.6) / 2 + (i * (w / 2 - 0.6)) / 8;
      const hauteur = 0.24 + ((i * 7) % 3) * 0.04;
      groupe.add(cylindre(0.045, hauteur, verres[(i + Math.round(y * 10)) % verres.length], x, y + 0.05, zMur, 8));
      groupe.add(cylindre(0.018, 0.08, verres[(i + 2) % verres.length], x, y + 0.05 + hauteur, zMur, 6));
    }
  }
  const etagere = new THREE.Group();
  const lt = w / 2 - 0.6;
  etagere.position.set(w / 4 - 0.05, 1.4, zMur);
  etagere.add(bloc(lt, 0.06, 0.32, meubles.bois, 0, 0, 0));
  c.trophees.forEach((t, i) => {
    const coupe = construireCoupe(t.cat, t.n);
    coupe.position.x = -lt / 2 + (lt / (c.trophees.length + 1)) * (i + 1);
    coupe.position.y = 0.06;
    coupe.userData.fiche = t.fiche;
    etagere.add(coupe);
  });
  groupe.add(etagere);

  // --- Le comptoir et ses tabourets.
  const zComptoir = -d / 2 + 1.15;
  const lc = w - 1.8;
  const xc = 0.3;
  const comptoir = new THREE.Group();
  comptoir.add(bloc(lc, 0.92, 0.5, meubles.bois, xc, 0, zComptoir));
  comptoir.add(bloc(lc + 0.1, 0.06, 0.62, zinc, xc, 0.92, zComptoir));
  comptoir.add(bloc(lc, 0.05, 0.05, couleurs.or, xc, 0.18, zComptoir + 0.3)); // repose-pieds
  // Tireuse à bière.
  comptoir.add(bloc(0.3, 0.06, 0.18, couleurs.metal, xc + lc / 2 - 0.6, 0.98, zComptoir - 0.05));
  for (const dx of [-0.08, 0.08]) {
    comptoir.add(cylindre(0.02, 0.32, zinc, xc + lc / 2 - 0.6 + dx, 0.98, zComptoir - 0.05, 6));
    comptoir.add(cylindre(0.025, 0.12, couleurs.metal, xc + lc / 2 - 0.6 + dx, 1.3, zComptoir - 0.05, 6));
  }
  // Deux chopes posées.
  for (const dx of [-0.55, 0.55]) comptoir.add(cylindre(0.06, 0.16, verres[2], xc + dx, 0.98, zComptoir + 0.1, 10));
  comptoir.userData.fiche = c.carte.fiche;
  groupe.add(comptoir);
  const tabourets = Math.max(3, Math.round(lc / 0.75));
  for (let i = 0; i < tabourets; i++) {
    const x = xc - lc / 2 + (lc / tabourets) * (i + 0.5);
    groupe.add(cylindre(0.04, 0.68, couleurs.metal, x, 0, zComptoir + 0.6, 6));
    groupe.add(cylindre(0.17, 0.07, cuir, x, 0.68, zComptoir + 0.6, 12));
  }

  // --- Le barman, derrière le comptoir.
  const barman = silhouette(0xf1c7a0, { haut: 0xf4f1e8, bas: 0x2b2b2b, cheveux: 0x8a4b2a });
  barman.userData.corps.add(bloc(0.42, 0.42, 0.04, new THREE.MeshStandardMaterial({ color: 0x2b2b2b }), 0, 0.28, 0.23)); // tablier
  barman.userData.corps.add(bloc(0.16, 0.06, 0.04, new THREE.MeshStandardMaterial({ color: 0xa3201c }), 0, 0.88, 0.2)); // nœud papillon
  toutJetable(barman);
  // Il se tient sur un caillebotis, pour dépasser du comptoir.
  groupe.add(bloc(lc - 0.2, 0.15, 0.5, meubles.boisClair, xc, 0, -d / 2 + 0.6));
  barman.position.set(xc - 0.1, 0.15, -d / 2 + 0.62);
  barman.rotation.y = 0.25;
  barman.userData.id = "occupant:barman";
  barman.userData.hauteurBulle = 1.55;
  groupe.add(barman);
  occupants["occupant:barman"] = barman;

  // --- La carte de mes sorties, sur le mur de gauche.
  const carte = new THREE.Group();
  const cl = Math.min(2, d / 2 + 0.1);
  const ch = 1.25;
  carte.position.set(-w / 2 + 0.03, 0.95, -d / 2 + 0.35 + cl / 2);
  carte.rotation.y = Math.PI / 2;
  carte.add(bloc(cl + 0.1, ch + 0.1, 0.04, meubles.bois, 0, -0.05, 0));
  const fond = plaque(cl, ch, textureCarte(c.punaises, c.villesEnTout));
  fond.position.set(0, ch / 2, 0.03);
  carte.add(fond);
  for (const p of c.punaises) {
    const g = new THREE.Group();
    g.position.set((p.x - 0.5) * cl * 0.92, ch / 2 + (0.5 - p.y) * ch * 0.86, 0.04);
    const tete = new THREE.Mesh(new THREE.SphereGeometry(0.035 + Math.min(0.03, p.n * 0.004), 8, 6), couleurs.rouge);
    tete.position.z = 0.06;
    g.add(tete);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 4).rotateX(Math.PI / 2).translate(0, 0, 0.03), couleurs.metal));
    g.userData.fiche = p.fiche;
    carte.add(g);
  }
  carte.userData.fiche = c.carte.fiche;
  groupe.add(carte);

  // --- L'ardoise du dernier lieu, sur son chevalet près de l'entrée.
  if (c.dernier) {
    const ardoise = new THREE.Group();
    ardoise.position.set(-w / 2 + 0.75, 0, d / 2 - 0.7);
    ardoise.rotation.y = 0.55;
    for (const sx of [-0.4, 0.4]) {
      const pied = bloc(0.05, 1.45, 0.05, meubles.bois, sx, 0, 0);
      pied.rotation.x = -0.12;
      ardoise.add(pied);
    }
    const face = enseigne(textureArdoise(TITRES_ARDOISE[c.dernier.cat] ?? "DERNIÈRE SORTIE", c.dernier.nom, c.dernier.ville), 0.95, 0.72, { profondeur: 0.05, cadre: couleurs.piquet });
    face.position.set(0, 0.95, 0.08);
    face.rotation.x = -0.12;
    ardoise.add(face);
    ardoise.userData.fiche = { titre: `🖍️ ${c.dernier.nom}`, lignes: ["Le dernier lieu ajouté dans Menu", c.dernier.ville].filter(Boolean) };
    groupe.add(ardoise);
  }

  // --- Les tables, de plus en plus nombreuses.
  const places = [[1.6, 0.9], [0.1, 1.2], [2.0, 2.0], [-0.9, 1.9]];
  for (const [x, z] of places.slice(0, c.tables)) {
    const xx = Math.min(x, w / 2 - 0.7);
    const zz = Math.min(z, d / 2 - 0.6);
    groupe.add(cylindre(0.05, 0.72, couleurs.metal, xx, 0, zz, 6));
    groupe.add(cylindre(0.38, 0.05, meubles.boisClair, xx, 0.72, zz, 16));
    for (const a of [0.6, 0.6 + Math.PI]) {
      const sx = xx + Math.cos(a) * 0.6;
      const sz = zz + Math.sin(a) * 0.6;
      groupe.add(cylindre(0.03, 0.42, couleurs.metal, sx, 0, sz, 6));
      groupe.add(cylindre(0.17, 0.06, cuir, sx, 0.42, sz, 12));
    }
    groupe.add(cylindre(0.05, 0.13, verres[(Math.round(x * 3) + 5) % verres.length], xx + 0.08, 0.77, zz, 8));
  }

  // --- Suspensions au-dessus du comptoir.
  for (const dx of [-lc / 2.8, lc / 2.8]) {
    const l = lampe({ x: xc + dx, y: h - 0.65, z: zComptoir, portee: 5 });
    l.add(cylindre(0.008, 0.6, couleurs.metal, xc + dx, h - 0.6, zComptoir, 4));
    groupe.add(l);
    lampes.push(l);
  }

  // --- En décembre, une guirlande le long du mur du fond.
  if (ctx.noel) {
    groupe.add(guirlande(new THREE.Vector3(-w / 2 + 0.2, h - 0.25, -d / 2 + 0.1), new THREE.Vector3(w / 2 - 0.2, h - 0.25, -d / 2 + 0.1), 17));
    groupe.add(guirlande(new THREE.Vector3(-w / 2 + 0.1, h - 0.25, -d / 2 + 0.2), new THREE.Vector3(-w / 2 + 0.1, h - 0.25, d / 2 - 0.2), 13));
  }

  const rayon = Math.hypot(w, d) / 2;
  const dehors = new THREE.Mesh(new THREE.CylinderGeometry(rayon + 4, rayon + 4, 0.1, 40), meubles.herbe);
  dehors.position.y = -0.2;
  dehors.receiveShadow = true;
  groupe.add(dehors);

  return {
    groupe, murs: salle.murs, lampes, occupants,
    cadrage: { centre: new THREE.Vector3(0, h * 0.4, 0), rayon, hauteur: h },
    animer(dt, t) {
      barman.userData.corps.rotation.z = Math.sin(t * 1.4) * 0.03;
      // La guirlande clignote doucement, une couleur après l'autre.
      GUIRLANDE.forEach((m, i) => {
        m.emissiveIntensity = 0.5 + 0.5 * Math.max(0, Math.sin(t * 2 + i * 1.6));
      });
    },
  };
}

// Coupe dorée, socle et sujet de la couleur de la catégorie ; plus grande avec le nombre.
function construireCoupe(cat, n) {
  const g = new THREE.Group();
  const k = 0.75 + Math.min(0.6, Math.log10(n + 1) * 0.3);
  g.add(bloc(0.16, 0.08, 0.16, meubles.bois, 0, 0, 0));
  g.add(cylindre(0.025, 0.12, couleurs.or, 0, 0.08, 0, 8));
  const coupe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.04, 0.16, 12), couleurs.or);
  coupe.position.y = 0.28;
  g.add(coupe);
  for (const sx of [-1, 1]) {
    const anse = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.01, 6, 10, Math.PI), couleurs.or);
    anse.rotation.z = (sx * Math.PI) / 2;
    anse.position.set(sx * 0.09, 0.29, 0);
    g.add(anse);
  }
  const sujet = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), jetable(new THREE.MeshStandardMaterial({ color: SUJETS[cat] ?? 0xffffff, roughness: 0.4 })));
  sujet.position.y = 0.4;
  g.add(sujet);
  g.scale.setScalar(k);
  return g;
}

function guirlande(a, b, n) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    p.y -= Math.abs(Math.sin(t * Math.PI * 3)) * 0.18;
    const ampoule = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), GUIRLANDE[i % GUIRLANDE.length]);
    ampoule.position.copy(p);
    g.add(ampoule);
  }
  return g;
}

// Carte sur papier ancien : quadrillage, rose des vents, noms des villes.
function textureCarte(punaises, villesEnTout) {
  return textureDessin(512, 320, (g, W, H) => {
    g.fillStyle = "#efe0bd";
    g.fillRect(0, 0, W, H);
    g.strokeStyle = "rgba(120, 90, 50, 0.18)";
    g.lineWidth = 1;
    for (let x = 0; x < W; x += 32) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, H);
      g.stroke();
    }
    for (let y = 0; y < H; y += 32) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }
    g.strokeStyle = "#8a6a3a";
    g.lineWidth = 6;
    g.strokeRect(3, 3, W - 6, H - 6);
    // Rose des vents.
    g.fillStyle = "#8a6a3a";
    g.beginPath();
    g.moveTo(W - 40, 22);
    g.lineTo(W - 32, 48);
    g.lineTo(W - 48, 48);
    g.fill();
    g.font = "bold 16px system-ui, sans-serif";
    g.textAlign = "center";
    g.fillText("N", W - 40, 64);
    g.textAlign = "left";
    g.font = "bold 22px system-ui, sans-serif";
    g.fillStyle = "#5b4426";
    g.fillText(punaises.length ? "MES SORTIES" : "AUCUN LIEU", 16, 34);
    if (villesEnTout > punaises.length) {
      g.font = "16px system-ui, sans-serif";
      g.fillText(`+${villesEnTout - punaises.length} autres villes`, 16, H - 16);
    }
    for (const p of punaises) {
      const x = W / 2 + (p.x - 0.5) * W * 0.92;
      const y = H / 2 + (p.y - 0.5) * H * 0.86;
      g.fillStyle = "rgba(163, 32, 28, 0.25)";
      g.beginPath();
      g.arc(x, y, 9, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#3b2414";
      g.textAlign = x > W * 0.75 ? "right" : "left";
      ajuster(g, p.ville, 140, 17);
      g.fillText(p.ville, x + (x > W * 0.75 ? -12 : 12), y + 22);
    }
  });
}
