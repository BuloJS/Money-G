// 🎬 Intérieur du Cinéma, en maison de poupée (à partir du niveau 1).
// L'écran passe la série la mieux notée, le podium est affiché au mur, les
// rangs de fauteuils rouges s'ajoutent avec le niveau, et le projectionniste
// veille sur son projecteur.

import * as THREE from "three";
import { bloc, cylindre, couleurs, materiaux } from "../blocs.js";
import { textureAffiche } from "../textures.js";
import { silhouette } from "../habitants.js";
import { piece, lampe, meubles, toutJetable, plaque, textureDessin, ajuster } from "./commun.js";

const SALLES = [null, { w: 5.5, d: 5, h: 3 }, { w: 6, d: 5.5, h: 3.2 }, { w: 6.5, d: 6, h: 3.4 }];
const TEINTES = ["#a3201c", "#3d5a80", "#2f7a5f"];
const moquette = new THREE.MeshStandardMaterial({ color: 0x5a2328, roughness: 1 });
const velours = new THREE.MeshStandardMaterial({ color: 0xb3262b, roughness: 0.9 });
const veloursFonce = new THREE.MeshStandardMaterial({ color: 0x7e1a1e, roughness: 0.9 });
const noir = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.6 });
const faisceau = new THREE.MeshBasicMaterial({ color: 0xfff3c8, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });

// ctx : { contenu (voir core/interieurs.js contenuCinema), materiau }
export function construireInterieurCinema(ctx) {
  const c = ctx.contenu;
  const niveau = Math.max(1, Math.min(3, c.niveau));
  const { w, d, h } = SALLES[niveau];
  const m = materiaux(ctx.materiau);
  const groupe = new THREE.Group();
  const lampes = [];
  const occupants = {};

  const salle = piece({
    w, d, h, mur: m.mur, sol: moquette,
    fenetres: [{ face: "+z", u: -w / 4, v: 1, w: 0.9, h: 0.9 }],
    portes: [{ face: "+z", u: w / 4, w: 1, h: 2.1 }],
  });
  groupe.add(salle.groupe);

  // --- L'écran, au fond, sur une petite scène.
  const lw = Math.min(w - 1.4, 4.2);
  const lh = lw * 0.5625;
  const yEcran = Math.max(0.75, h - lh - 0.35);
  groupe.add(bloc(w - 0.4, 0.28, 0.7, veloursFonce, 0, 0, -d / 2 + 0.35));
  const ecran = new THREE.Group();
  ecran.add(bloc(lw + 0.2, lh + 0.2, 0.05, noir, 0, yEcran - 0.1, -d / 2 + 0.03));
  const image = c.ecran
    ? textureAffiche(c.ecran.titre, c.ecran.note, "#24344a", { largeur: 512, hauteur: 288 })
    : textureAffiche("Bientôt à l'écran", 0, "#3a3f46", { largeur: 512, hauteur: 288 });
  const toile = plaque(lw, lh, image, { brille: 0.9 });
  toile.position.set(0, yEcran + lh / 2, -d / 2 + 0.06);
  ecran.add(toile);
  // Pans de rideau de chaque côté.
  for (const sx of [-1, 1]) ecran.add(bloc(0.35, lh + 0.5, 0.12, velours, sx * (lw / 2 + 0.3), yEcran - 0.25, -d / 2 + 0.12));
  ecran.userData.fiche = c.ecran?.fiche ?? { titre: "🎞️ L'écran", lignes: ["Rien à l'affiche", "Note une série dans Series"] };
  groupe.add(ecran);

  // --- Les rangs de fauteuils, en gradins, face à l'écran.
  const fauteuils = new THREE.Group();
  const pas = 0.62;
  const zPremier = -d / 2 + 1.75;
  const profondeurRang = Math.min(0.85, (d - 2.6) / c.rangs);
  for (let r = 0; r < c.rangs; r++) {
    const y = r * 0.14;
    const z = zPremier + r * profondeurRang;
    if (r) fauteuils.add(bloc(c.places * pas + 0.3, y, profondeurRang, moquette, 0.35, 0, z));
    for (let p = 0; p < c.places; p++) {
      fauteuils.add(fauteuil(0.35 + (p - (c.places - 1) / 2) * pas, y, z));
    }
  }
  fauteuils.userData.fiche = c.salle.fiche;
  groupe.add(fauteuils);

  // --- Le podium en affiches, sur le mur de gauche.
  c.affiches.forEach((a, i) => {
    const g = new THREE.Group();
    g.position.set(-w / 2 + 0.03, 1.05, -d / 2 + 1.2 + i * 0.95);
    g.rotation.y = Math.PI / 2;
    g.add(bloc(0.78, 1.14, 0.04, couleurs.or, 0, -0.05, 0));
    const aff = plaque(0.7, 1.05, textureAffiche(a.titre, a.note, TEINTES[i % TEINTES.length]));
    aff.position.set(0, 0.52, 0.03);
    g.add(aff);
    const rang = plaque(0.26, 0.26, textureRang(a.rang));
    rang.position.set(0.3, 1.02, 0.045);
    g.add(rang);
    g.userData.fiche = a.fiche;
    groupe.add(g);
  });

  // --- Le projecteur et son faisceau, au fond de la salle (côté entrée).
  const xp = -w / 2 + 0.7;
  const zp = d / 2 - 0.75;
  const projecteur = new THREE.Group();
  projecteur.add(bloc(0.7, 1.0, 0.6, meubles.bois, xp, 0, zp));
  projecteur.add(bloc(0.45, 0.32, 0.55, noir, xp, 1.0, zp));
  const objectif = cylindre(0.08, 0.16, couleurs.metal, xp, 1.12, zp - 0.32, 10);
  objectif.rotation.x = Math.PI / 2;
  projecteur.add(objectif);
  const bobines = [];
  for (const dz of [-0.16, 0.2]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 16), couleurs.metal);
    b.rotation.z = Math.PI / 2;
    b.position.set(xp, 1.52, zp + dz);
    projecteur.add(b);
    bobines.push(b);
  }
  const depart = new THREE.Vector3(xp, 1.16, zp - 0.4);
  const arrivee = new THREE.Vector3(0, yEcran + lh / 2, -d / 2 + 0.1);
  const longueur = depart.distanceTo(arrivee);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(lw * 0.42, longueur, 16, 1, true), faisceau);
  cone.position.copy(depart).lerp(arrivee, 0.5);
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), arrivee.clone().sub(depart).normalize());
  cone.castShadow = false;
  cone.raycast = () => {}; // le faisceau ne se touche pas
  projecteur.add(cone);
  projecteur.userData.fiche = { titre: "📽️ Le projecteur", lignes: ["Il passe la série la mieux notée", c.ecran ? `En ce moment : ${c.ecran.titre}` : "En attente d'une série notée"] };
  groupe.add(projecteur);

  // --- Le projectionniste, à côté de sa machine.
  const casquette = new THREE.Group();
  casquette.add(bloc(0.38, 0.1, 0.38, new THREE.MeshStandardMaterial({ color: 0x2b2b2b }), 0, 1.2, -0.02));
  casquette.add(bloc(0.3, 0.03, 0.18, new THREE.MeshStandardMaterial({ color: 0x2b2b2b }), 0, 1.2, 0.22));
  const projectionniste = toutJetable(silhouette(0xc68c5c, { haut: 0x6d597a, bas: 0x2b2b2b, cheveux: 0x1d1d1d }, casquette));
  projectionniste.position.set(xp + 0.75, 0, zp - 0.1);
  projectionniste.rotation.y = 0.3;
  projectionniste.userData.id = "occupant:projectionniste";
  projectionniste.userData.hauteurBulle = 1.6;
  groupe.add(projectionniste);
  occupants["occupant:projectionniste"] = projectionniste;

  // Appliques murales, entre les affiches.
  for (const [x, z] of [[-w / 2 + 0.18, -d / 2 + 1.68], [-w / 2 + 0.18, -d / 2 + 2.63]]) {
    const l = lampe({ x, y: h - 0.6, z, portee: 5 });
    groupe.add(l);
    lampes.push(l);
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
      for (const b of bobines) b.rotation.x = t * 1.5;
      faisceau.opacity = 0.09 + Math.sin(t * 13) * 0.008 + Math.sin(t * 3.1) * 0.01;
      projectionniste.userData.corps.rotation.z = Math.sin(t * 1.2) * 0.025;
    },
  };
}

function fauteuil(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.add(bloc(0.5, 0.12, 0.45, velours, 0, 0.32, 0));
  g.add(bloc(0.5, 0.6, 0.1, velours, 0, 0.32, 0.22));
  g.add(bloc(0.5, 0.32, 0.4, veloursFonce, 0, 0, 0.02));
  for (const sx of [-0.27, 0.27]) g.add(bloc(0.05, 0.22, 0.42, veloursFonce, sx, 0.32, 0));
  return g;
}

function textureRang(rang) {
  return textureDessin(96, 96, (g, W, H) => {
    g.fillStyle = ["#e8b730", "#c9ced4", "#c07a45"][rang - 1] ?? "#e8b730";
    g.beginPath();
    g.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#22303a";
    g.textAlign = "center";
    g.textBaseline = "middle";
    ajuster(g, String(rang), W - 20, 60);
    g.fillText(String(rang), W / 2, H / 2 + 3);
  });
}
