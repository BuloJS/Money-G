// Caméra isométrique : glisser pour se déplacer, pincer ou molette pour
// zoomer, tap pour choisir, rotation par pas de 90°.

import * as THREE from "three";

const ELEVATION = THREE.MathUtils.degToRad(35);
const DISTANCE = 60;
const LIMITE_CIBLE = 16;
const ZOOM_MIN = 0.75;
const ZOOM_MAX = 3;
// Demi-largeur et demi-hauteur du monde visibles au zoom 1. En portrait, on
// rogne un peu la plage pour que les bâtiments restent assez grands au doigt.
const DEMI_L = 17;
const DEMI_H = 14;

export function creerCamera(element, { surTap }) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const cible = new THREE.Vector3(0, 0, 0);
  let pas = 0; // nombre de quarts de tour
  let angle = Math.PI / 4;
  let demiH = DEMI_H;
  let hauteurPx = 1;
  let butCible = null; // recentrage en cours, annulé dès qu'on fait glisser

  function placer() {
    camera.position.set(
      cible.x + DISTANCE * Math.cos(ELEVATION) * Math.sin(angle),
      cible.y + DISTANCE * Math.sin(ELEVATION),
      cible.z + DISTANCE * Math.cos(ELEVATION) * Math.cos(angle),
    );
    camera.lookAt(cible);
  }

  function redimensionner(largeur, hauteur) {
    const aspect = largeur / hauteur;
    hauteurPx = hauteur;
    demiH = Math.max(DEMI_H, DEMI_L / aspect);
    camera.left = -demiH * aspect;
    camera.right = demiH * aspect;
    camera.top = demiH;
    camera.bottom = -demiH;
    camera.updateProjectionMatrix();
  }

  function animer(dt) {
    const but = Math.PI / 4 + (pas * Math.PI) / 2;
    angle += (but - angle) * Math.min(1, dt * 9);
    if (butCible) {
      cible.lerp(butCible, Math.min(1, dt * 6));
      if (cible.distanceTo(butCible) < 0.01) butCible = null;
    }
    placer();
  }

  function tourner(sens) {
    pas += sens;
  }

  // Amène le point (x, z) au centre de l'écran, ou plus haut d'une fraction
  // de la hauteur d'écran (pour le laisser visible au-dessus d'un panneau).
  function viser(x, z, fractionHaut = 0) {
    const avant = new THREE.Vector3(-Math.sin(angle), 0, -Math.cos(angle));
    const recul = (fractionHaut * 2 * demiH) / camera.zoom / Math.sin(ELEVATION);
    butCible = new THREE.Vector3(x, 0, z).addScaledVector(avant, -recul);
    if (butCible.length() > LIMITE_CIBLE) butCible.setLength(LIMITE_CIBLE);
  }

  function deplacer(dxPx, dyPx) {
    butCible = null;
    const parPixel = (2 * demiH) / camera.zoom / hauteurPx;
    const droite = new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle));
    const avant = new THREE.Vector3(-Math.sin(angle), 0, -Math.cos(angle));
    cible.addScaledVector(droite, -dxPx * parPixel);
    cible.addScaledVector(avant, (dyPx * parPixel) / Math.sin(ELEVATION));
    if (cible.length() > LIMITE_CIBLE) cible.setLength(LIMITE_CIBLE);
  }

  function zoomer(facteur) {
    camera.zoom = THREE.MathUtils.clamp(camera.zoom * facteur, ZOOM_MIN, ZOOM_MAX);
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
  return { camera, redimensionner, animer, tourner, zoomer, viser };
}
