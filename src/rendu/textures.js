// Textures dessinées par le code : aucun fichier image à télécharger.
// Chaque texture est créée une seule fois, puis partagée.

import * as THREE from "three";

const cache = new Map();

function toile(taille, dessin) {
  const c = document.createElement("canvas");
  c.width = c.height = taille;
  const g = c.getContext("2d");
  dessin(g, taille);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function memo(cle, fabrique) {
  if (!cache.has(cle)) cache.set(cle, fabrique());
  return cache.get(cle);
}

// Petit bruit déterministe pour varier les teintes sans Math.random.
function bruit(i) {
  const x = Math.sin(i * 91.17 + 3.7) * 43758.5453;
  return x - Math.floor(x);
}

function nuance(hex, delta) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, delta);
  return `#${c.getHexString()}`;
}

const DESSINS = {
  // Planches horizontales.
  bois(g, n) {
    const rangs = 8;
    const h = n / rangs;
    for (let r = 0; r < rangs; r++) {
      g.fillStyle = nuance("#a8743f", (bruit(r) - 0.5) * 0.08);
      g.fillRect(0, r * h, n, h);
      g.fillStyle = "rgba(60,30,10,0.55)";
      g.fillRect(0, r * h + h - 3, n, 3);
      // veines
      g.strokeStyle = "rgba(80,45,20,0.18)";
      g.lineWidth = 1;
      for (let v = 0; v < 3; v++) {
        g.beginPath();
        const y = r * h + 5 + v * (h / 3.5);
        g.moveTo(0, y);
        g.bezierCurveTo(n * 0.3, y + 3 * bruit(r + v), n * 0.6, y - 3, n, y + 1);
        g.stroke();
      }
    }
  },
  // Moellons irréguliers.
  pierre(g, n) {
    g.fillStyle = "#8d8a83";
    g.fillRect(0, 0, n, n);
    const rangs = 6;
    const h = n / rangs;
    let k = 0;
    for (let r = 0; r < rangs; r++) {
      let x = r % 2 ? -h * 0.6 : 0;
      while (x < n) {
        const w = h * (1.1 + bruit(k++) * 0.9);
        g.fillStyle = nuance("#b3aea3", (bruit(k++) - 0.5) * 0.14);
        roundRect(g, x + 3, r * h + 3, w - 6, h - 6, 6);
        g.fill();
        x += w;
      }
    }
  },
  // Briques en quinconce.
  brique(g, n) {
    g.fillStyle = "#d9cbb8";
    g.fillRect(0, 0, n, n);
    const rangs = 12;
    const h = n / rangs;
    const w = n / 4;
    let k = 0;
    for (let r = 0; r < rangs; r++) {
      const decal = r % 2 ? -w / 2 : 0;
      for (let x = decal; x < n; x += w) {
        g.fillStyle = nuance("#a84a32", (bruit(k++) - 0.5) * 0.1);
        g.fillRect(x + 2, r * h + 2, w - 4, h - 4);
      }
    }
  },
  toitBois(g, n) {
    bardeaux(g, n, "#6e4527");
  },
  toitTuiles(g, n) {
    bardeaux(g, n, "#b6573a");
  },
  toitArdoise(g, n) {
    bardeaux(g, n, "#3e4757");
  },
  beton(g, n) {
    g.fillStyle = "#b9b4aa";
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 300; i++) {
      g.fillStyle = `rgba(0,0,0,${0.04 + bruit(i) * 0.05})`;
      g.fillRect(bruit(i * 3) * n, bruit(i * 7) * n, 2, 2);
    }
  },
};

function bardeaux(g, n, couleur) {
  g.fillStyle = nuance(couleur, -0.08);
  g.fillRect(0, 0, n, n);
  const rangs = 8;
  const h = n / rangs;
  const w = n / 6;
  let k = 0;
  for (let r = 0; r < rangs; r++) {
    const decal = r % 2 ? -w / 2 : 0;
    for (let x = decal; x < n; x += w) {
      g.fillStyle = nuance(couleur, (bruit(k++) - 0.5) * 0.1);
      g.fillRect(x + 1.5, r * h + 1.5, w - 3, h - 2);
    }
  }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function texture(nom) {
  return memo(nom, () => toile(256, DESSINS[nom]));
}

// Matériau partagé, avec une répétition donnée (en « tuiles » par face).
export function materiauTexture(nom, repetition = 1) {
  return memo(`${nom}@${repetition}`, () => {
    const t = texture(nom).clone();
    t.repeat.set(repetition, repetition);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
  });
}

// Étiquette lisible (panneau en bois) : une texture de texte.
export function textureEtiquette(lignes) {
  return toile(256, (g, n) => {
    g.fillStyle = "#e9d7b0";
    g.fillRect(0, 0, n, n);
    g.strokeStyle = "#6e4527";
    g.lineWidth = 10;
    g.strokeRect(5, 5, n - 10, n - 10);
    g.fillStyle = "#3b2414";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const [titre, sous] = lignes;
    // La police rétrécit pour que les noms longs tiennent sur la planche.
    const ajuster = (texte, taille, gras) => {
      let t = taille;
      do g.font = `${gras ? "bold " : ""}${t}px system-ui, sans-serif`;
      while (g.measureText(texte).width > n - 34 && --t > 16);
    };
    ajuster(titre, 46, true);
    g.fillText(titre, n / 2, sous ? n * 0.4 : n / 2);
    if (sous) {
      ajuster(sous, 32, false);
      g.fillText(sous, n / 2, n * 0.66);
    }
  });
}

// Coupe un texte en lignes qui tiennent dans `largeur`, en réduisant la police
// jusqu'à ce que tout tienne dans `maxLignes` lignes.
function couper(g, texte, largeur, taille, maxLignes, min = 14) {
  for (let t = taille; ; t--) {
    g.font = `bold ${t}px system-ui, sans-serif`;
    const lignes = [];
    let ligne = "";
    for (const mot of String(texte).split(/\s+/)) {
      const essai = ligne ? `${ligne} ${mot}` : mot;
      if (g.measureText(essai).width <= largeur || !ligne) ligne = essai;
      else {
        lignes.push(ligne);
        ligne = mot;
      }
    }
    if (ligne) lignes.push(ligne);
    const tient = lignes.length <= maxLignes && lignes.every((l) => g.measureText(l).width <= largeur);
    if (tient || t <= min) return { lignes: lignes.slice(0, maxLignes), taille: t };
  }
}

function texturePropre(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Affiche de cinéma : le titre de la série et sa note en étoiles.
export function textureAffiche(titre, note, teinte, { largeur = 256, hauteur = 384 } = {}) {
  const c = document.createElement("canvas");
  c.width = largeur;
  c.height = hauteur;
  const g = c.getContext("2d");
  const fond = g.createLinearGradient(0, 0, 0, c.height);
  fond.addColorStop(0, teinte);
  fond.addColorStop(1, "#10151c");
  g.fillStyle = fond;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = "rgba(255,245,214,0.8)";
  g.lineWidth = 6;
  g.strokeRect(10, 10, c.width - 20, c.height - 20);
  g.fillStyle = "#fff5d6";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const paysage = largeur > hauteur;
  const { lignes, taille } = couper(g, titre.toUpperCase(), c.width - 44, paysage ? 64 : 54, paysage ? 2 : 4, 22);
  const haut = c.height * (paysage ? 0.4 : 0.42) - ((lignes.length - 1) * taille * 1.1) / 2;
  lignes.forEach((l, i) => g.fillText(l, c.width / 2, haut + i * taille * 1.1));
  if (note) {
    const pleines = Math.floor(note);
    const etoiles = "★".repeat(pleines) + (note % 1 ? "½" : "");
    g.font = "bold 40px system-ui, sans-serif";
    g.fillStyle = "#ffd34d";
    g.fillText(etoiles, c.width / 2, c.height * 0.82);
  }
  return texturePropre(c);
}

// Ardoise de bar : un titre à la craie, un nom, une ville.
export function textureArdoise(titre, nom, sous) {
  const c = document.createElement("canvas");
  c.width = 384;
  c.height = 288;
  const g = c.getContext("2d");
  g.fillStyle = "#26312c";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "rgba(255,255,255,0.05)";
  for (let i = 0; i < 40; i++) g.fillRect((i * 97) % c.width, (i * 53) % c.height, 30, 2);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#f2c14e";
  g.font = "bold 30px system-ui, sans-serif";
  g.fillText(titre, c.width / 2, 44);
  g.fillStyle = "#f4f1e8";
  const { lignes, taille } = couper(g, nom, c.width - 40, 58, 2, 24);
  const haut = (sous ? 138 : 158) - ((lignes.length - 1) * taille * 1.1) / 2;
  lignes.forEach((l, i) => g.fillText(l, c.width / 2, haut + i * taille * 1.1));
  if (sous) {
    g.fillStyle = "#b8c4bd";
    g.font = "32px system-ui, sans-serif";
    g.fillText(sous, c.width / 2, c.height - 50);
  }
  return texturePropre(c);
}

// Texte sur fond uni (enseignes, bandeau des cours). `segments` est une liste
// de { texte, couleur } posés bout à bout, centrés.
export function textureTexte(segments, { largeur = 512, hauteur = 128, fond = "#1d2630", police = 0.55 } = {}) {
  const c = document.createElement("canvas");
  c.width = largeur;
  c.height = hauteur;
  const g = c.getContext("2d");
  g.fillStyle = fond;
  g.fillRect(0, 0, largeur, hauteur);
  g.font = `bold ${Math.round(hauteur * police)}px system-ui, sans-serif`;
  g.textBaseline = "middle";
  const morceaux = segments.map((s) => ({ ...s, l: g.measureText(s.texte).width }));
  const total = morceaux.reduce((t, m) => t + m.l, 0);
  const echelle = Math.min(1, (largeur * 0.94) / total);
  g.save();
  g.translate((largeur - total * echelle) / 2, hauteur / 2);
  g.scale(echelle, 1);
  let x = 0;
  for (const m of morceaux) {
    g.fillStyle = m.couleur;
    g.fillText(m.texte, x, 0);
    x += m.l;
  }
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Bandeau défilant (cours de bourse) : le texte garde sa vraie taille et
// glisse de droite à gauche. `ratio` = largeur / hauteur de la surface visible.
// Si tout tient, le texte reste immobile et centré.
export const DEFILANTS = new Set();

export function textureDefilante(segments, { ratio, hauteur = 128, fond = "#0d1418", police = 0.62, vitesse = 90 } = {}) {
  const mesure = document.createElement("canvas").getContext("2d");
  mesure.font = `bold ${Math.round(hauteur * police)}px system-ui, sans-serif`;
  const total = segments.reduce((t, s) => t + mesure.measureText(s.texte).width, 0);
  const visible = hauteur * ratio;
  if (total <= visible * 0.94) return textureTexte(segments, { largeur: Math.round(visible), hauteur, fond, police });

  const ecart = visible * 0.35;
  const c = document.createElement("canvas");
  c.width = Math.ceil(total + ecart);
  c.height = hauteur;
  const g = c.getContext("2d");
  g.fillStyle = fond;
  g.fillRect(0, 0, c.width, c.height);
  g.font = mesure.font;
  g.textBaseline = "middle";
  let x = ecart / 2;
  for (const s of segments) {
    g.fillStyle = s.couleur;
    g.fillText(s.texte, x, hauteur / 2);
    x += g.measureText(s.texte).width;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.x = visible / c.width;
  t.userData.vitesse = vitesse / c.width; // fraction de la bande par seconde
  DEFILANTS.add(t);
  return t;
}

// Rayures d'auvent.
export function textureRayures(a, b) {
  return memo(`rayures:${a}:${b}`, () =>
    toile(64, (g, n) => {
      for (let i = 0; i < 4; i++) {
        g.fillStyle = i % 2 ? b : a;
        g.fillRect((i * n) / 4, 0, n / 4, n);
      }
    }),
  );
}
