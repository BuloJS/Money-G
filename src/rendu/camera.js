// Caméra isométrique : glisser pour se déplacer, pincer ou molette pour
// zoomer, tap pour choisir, rotation par pas de 90°.
// À l'intérieur d'un bâtiment, les réglages changent (voir `configurer`) :
// caméra plus basse, glisser fait tourner autour de la pièce.

import * as THREE from "three";

const DISTANCE = 60;

// Réglages de l'île. Demi-largeur et demi-hauteur du monde visibles au zoom 1 :
// en portrait, on rogne un peu la plage pour que les bâtiments restent assez
// grands au doigt.
export const REGLAGES_ILE = {
  elevation: THREE.MathUtils.degToRad(35),
  demiL: 17,
  demiH: 14,
  limite: 16,
  zoomMin: 0.75,
  zoomMax: 3,
  glisser: "deplacer",
};

export function creerCamera(element, { surTap }) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const cible = new THREE.Vector3(0, 0, 0);
  let r = REGLAGES_ILE;
  let angleBut = Math.PI / 4; // l'île tourne par quarts de tour
  let angle = Math.PI / 4;
  let demiH = r.demiH;
  let largeurPx = 1;
  let hauteurPx = 1;
  let butCible = null; // recentrage en cours, annulé dès qu'on fait glisser
  let butZoom = null; // zoom animé (plongée vers une porte)

  function placer() {
    camera.position.set(
      cible.x + DISTANCE * Math.cos(r.elevation) * Math.sin(angle),
      cible.y + DISTANCE * Math.sin(r.elevation),
      cible.z + DISTANCE * Math.cos(r.elevation) * Math.cos(angle),
    );
    camera.lookAt(cible);
  }

  function redimensionner(largeur, hauteur) {
    const aspect = largeur / hauteur;
    largeurPx = largeur;
    hauteurPx = hauteur;
    demiH = Math.max(r.demiH, r.demiL / aspect);
    camera.left = -demiH * aspect;
    camera.right = demiH * aspect;
    camera.top = demiH;
    camera.bottom = -demiH;
    camera.updateProjectionMatrix();
  }

  // De quoi revenir exactement à la vue actuelle (voir `restaurer`).
  function memoriser() {
    return { reglages: r, cible: (butCible ?? cible).clone(), angleBut, angle: angleBut, zoom: camera.zoom };
  }

  // Change de réglages (île ↔ intérieur) et renvoie de quoi revenir à l'état d'avant.
  function configurer(reglages, { centre = new THREE.Vector3(), angleDepart = null, zoom = 1 } = {}) {
    const avant = memoriser();
    r = reglages;
    cible.copy(centre);
    butCible = null;
    butZoom = null;
    if (angleDepart !== null) angle = angleBut = angleDepart;
    camera.zoom = zoom;
    redimensionner(largeurPx, hauteurPx);
    placer();
    return avant;
  }

  function restaurer(avant) {
    r = avant.reglages;
    cible.copy(avant.cible);
    angleBut = avant.angleBut;
    angle = avant.angle;
    butCible = null;
    butZoom = null;
    camera.zoom = avant.zoom;
    redimensionner(largeurPx, hauteurPx);
    placer();
  }

  function animer(dt) {
    angle += (angleBut - angle) * Math.min(1, dt * 9);
    if (butZoom) {
      camera.zoom += (butZoom - camera.zoom) * Math.min(1, dt * 7);
      camera.updateProjectionMatrix();
    }
    if (butCible) {
      cible.lerp(butCible, Math.min(1, dt * 6));
      if (cible.distanceTo(butCible) < 0.01) butCible = null;
    }
    placer();
  }

  function tourner(sens) {
    // Sur l'île, on revient toujours sur un quart de tour.
    if (r.glisser === "deplacer") {
      const q = Math.round((angleBut - Math.PI / 4) / (Math.PI / 2));
      angleBut = Math.PI / 4 + (q + sens) * (Math.PI / 2);
    } else {
      angleBut += (sens * Math.PI) / 2;
    }
  }

  // Plongée vers un point (avant d'entrer dans un bâtiment).
  function plonger(x, z, zoom) {
    butCible = new THREE.Vector3(x, 0, z);
    butZoom = zoom;
  }

  // Amène le point (x, z) au centre de l'écran, ou plus haut d'une fraction
  // de la hauteur d'écran (pour le laisser visible au-dessus d'un panneau).
  function viser(x, z, fractionHaut = 0) {
    const avant = new THREE.Vector3(-Math.sin(angle), 0, -Math.cos(angle));
    const recul = (fractionHaut * 2 * demiH) / camera.zoom / Math.sin(r.elevation);
    butCible = new THREE.Vector3(x, 0, z).addScaledVector(avant, -recul);
    if (butCible.length() > r.limite) butCible.setLength(r.limite);
  }

  function deplacer(dxPx, dyPx) {
    if (r.glisser === "tourner") {
      // Dans une pièce : glisser fait tourner autour, sans à-coups.
      angleBut -= dxPx * 0.008;
      angle = angleBut;
      return;
    }
    butCible = null;
    const parPixel = (2 * demiH) / camera.zoom / hauteurPx;
    const droite = new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle));
    const avant = new THREE.Vector3(-Math.sin(angle), 0, -Math.cos(angle));
    cible.addScaledVector(droite, -dxPx * parPixel);
    cible.addScaledVector(avant, (dyPx * parPixel) / Math.sin(r.elevation));
    if (cible.length() > r.limite) cible.setLength(r.limite);
  }

  function zoomer(facteur) {
    butZoom = null;
    camera.zoom = THREE.MathUtils.clamp(camera.zoom * facteur, r.zoomMin, r.zoomMax);
    camera.updateProjectionMatrix();
  }

  // --------------------------------------------------------- pointeurs --
  const pointeurs = new Map();
  let geste = null; // { x0, y0, t0, bouge }
  let ecartPince = 0;

  element.addEventListener("pointerdown", (e) => {
    element.setPointerCapture(e.pointerId);
    pointeurs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointeurs.size === 1) {
      geste = { x0: e.clientX, y0: e.clientY, t0: performance.now(), bouge: false };
    } else {
      geste = null; // un pincement n'est jamais un tap
      ecartPince = ecart();
    }
  });

  element.addEventListener("pointermove", (e) => {
    const p = pointeurs.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointeurs.size === 1) {
      if (geste && Math.hypot(e.clientX - geste.x0, e.clientY - geste.y0) > 8) geste.bouge = true;
      if (!geste || geste.bouge) deplacer(dx, dy);
    } else if (pointeurs.size === 2) {
      const nouvel = ecart();
      if (ecartPince > 0) zoomer(nouvel / ecartPince);
      ecartPince = nouvel;
    }
  });

  const fin = (e) => {
    if (!pointeurs.has(e.pointerId)) return;
    pointeurs.delete(e.pointerId);
    if (geste && !geste.bouge && performance.now() - geste.t0 < 600 && e.type === "pointerup") {
      surTap(e.clientX, e.clientY);
    }
    if (pointeurs.size === 0) geste = null;
    if (pointeurs.size < 2) ecartPince = 0;
  };
  element.addEventListener("pointerup", fin);
  element.addEventListener("pointercancel", fin);

  element.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoomer(Math.exp(-e.deltaY * 0.0015));
    },
    { passive: false },
  );

  function ecart() {
    const [a, b] = [...pointeurs.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  placer();
  return { camera, redimensionner, animer, tourner, zoomer, viser, plonger, memoriser, configurer, restaurer };
}
