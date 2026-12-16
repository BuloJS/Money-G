// La scène des intérieurs : une pièce à la fois, vue en maison de poupée.
// Les murs du côté de la caméra se cachent ; la lumière suit l'heure.

import * as THREE from "three";
import { liberer } from "./liberer.js";
import { reglerLampes, reglerVitres } from "./interieurs/commun.js";
import { construireInterieurMaison } from "./interieurs/maison.js";
import { construireInterieurBourse } from "./interieurs/bourse.js";
import { construireInterieurMairie } from "./interieurs/mairie.js";
import { construireInterieurCinema } from "./interieurs/cinema.js";
import { construireInterieurBar } from "./interieurs/bar.js";

const CONSTRUCTEURS = {
  maison: construireInterieurMaison,
  bourse: construireInterieurBourse,
  mairie: construireInterieurMairie,
  cinema: construireInterieurCinema,
  bar: construireInterieurBar,
};

const FOND_JOUR = new THREE.Color(0xd9ecf5);
const FOND_NUIT = new THREE.Color(0x141a2e);

export function creerInterieur({ petitEcran = false } = {}) {
  const scene = new THREE.Scene();
  scene.background = FOND_JOUR.clone();
  const hemi = new THREE.HemisphereLight(0xfff4e0, 0x8a7a66, 1.5);
  const soleil = new THREE.DirectionalLight(0xfff1d6, 1.6);
  soleil.position.set(-6, 12, 4);
  soleil.castShadow = true;
  soleil.shadow.mapSize.set(petitEcran ? 1024 : 2048, petitEcran ? 1024 : 2048);
  Object.assign(soleil.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
  soleil.shadow.bias = -0.0005;
  soleil.shadow.normalBias = 0.03;
  scene.add(hemi, soleil);

  let piece = null; // ce que renvoie le constructeur
  let cle = null;
  let nuit = 0;

  // Reconstruit la pièce si son contenu a changé.
  function afficher(id, ctx) {
    const nouvelle = `${id}|${JSON.stringify(ctx)}`;
    if (nouvelle === cle) return false;
    vider();
    piece = CONSTRUCTEURS[id](ctx);
    cle = nouvelle;
    scene.add(piece.groupe);
    regler(nuit);
    return true;
  }

  function vider() {
    if (!piece) return;
    scene.remove(piece.groupe);
    liberer(piece.groupe);
    piece = null;
    cle = null;
  }

  function regler(n) {
    nuit = n;
    scene.background.copy(FOND_JOUR).lerp(FOND_NUIT, n);
    hemi.intensity = 1.5 - n * 1.05;
    soleil.intensity = 1.6 - n * 1.4;
    soleil.color.setHex(n > 0.5 ? 0xaec6ff : 0xfff1d6);
    reglerVitres(n);
    if (piece) reglerLampes(piece.lampes, n);
  }

  // Cache les murs tournés vers la caméra.
  const versCamera = new THREE.Vector3();
  function animer(dt, t, camera) {
    if (!piece) return;
    versCamera.set(camera.position.x - piece.cadrage.centre.x, 0, camera.position.z - piece.cadrage.centre.z).normalize();
    for (const mur of piece.murs) mur.visible = mur.userData.normale.dot(versCamera) < 0.25;
    piece.animer(dt, t);
  }

  // Ce qu'on a touché : un occupant ({ id }) ou un objet à fiche ({ fiche }).
  function choisir(lanceur) {
    if (!piece) return null;
    for (const touche of lanceur.intersectObject(piece.groupe, true)) {
      if (!visibleJusquEnHaut(touche.object)) continue;
      for (let o = touche.object; o; o = o.parent) {
        if (o.userData.id) return { id: o.userData.id };
        if (o.userData.fiche) return { fiche: o.userData.fiche };
      }
      return null; // un mur ou le sol : rien
    }
    return null;
  }

  return {
    scene, afficher, vider, regler, animer, choisir,
    objet: (id) => piece?.occupants[id] ?? null,
    cadrage: () => piece?.cadrage ?? null,
  };
}

function visibleJusquEnHaut(o) {
  for (; o; o = o.parent) if (o.visible === false) return false;
  return true;
}
