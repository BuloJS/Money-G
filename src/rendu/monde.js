// Le monde 3D : moteur, lumières, île, bâtiments. Il ne décide de rien : il
// affiche ce que le cœur de règles a calculé (niveaux, matériaux).

import * as THREE from "three";
import { creerCamera } from "./camera.js";
import { construireIle, construireMer, EMPLACEMENTS } from "./ile.js";
import { CONSTRUCTEURS, construireParcelle } from "./batiments.js";

export function creerMonde(canvas, { surChoix }) {
  const petitEcran = Math.min(window.innerWidth, window.innerHeight) < 700;
  const moteur = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  moteur.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  moteur.shadowMap.enabled = true;
  moteur.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const vue = creerCamera(canvas, { surTap: (x, y) => surChoix(choisir(x, y)) });

  // Lumières : ciel + soleil qui porte les ombres.
  scene.add(new THREE.HemisphereLight(0xdff3ff, 0x6b8a4a, 1.6));
  const soleil = new THREE.DirectionalLight(0xfff1d6, 2.4);
  soleil.position.set(14, 26, 10);
  soleil.castShadow = true;
  const taille = petitEcran ? 1024 : 2048;
  soleil.shadow.mapSize.set(taille, taille);
  Object.assign(soleil.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 });
  soleil.shadow.bias = -0.0005;
  soleil.shadow.normalBias = 0.03;
  scene.add(soleil);

  const mer = construireMer();
  scene.add(mer, construireIle());

  // Un emplacement = un groupe placé, dont le contenu est reconstruit quand
  // son niveau ou son matériau change.
  const emplacements = {};
  for (const [id, e] of Object.entries(EMPLACEMENTS)) {
    const g = new THREE.Group();
    g.position.set(e.x, 0, e.z);
    g.rotation.y = e.rot;
    g.userData.id = id;
    g.userData.cle = null;
    scene.add(g);
    emplacements[id] = g;
    if (id.startsWith("sci")) {
      remplir(id, construireParcelle(), null, false);
    }
  }

  // Anneau sous l'emplacement choisi.
  const anneau = new THREE.Mesh(
    new THREE.RingGeometry(3.4, 3.8, 48),
    new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  anneau.rotation.x = -Math.PI / 2;
  anneau.position.y = 0.08;
  anneau.visible = false;
  scene.add(anneau);

  // Apparition : le nouveau bâtiment « pousse » avec un léger rebond.
  const apparitions = [];

  function remplir(id, contenu, cle, animer = true) {
    const g = emplacements[id];
    for (const enfant of [...g.children]) {
      g.remove(enfant);
      liberer(enfant);
    }
    g.add(contenu);
    g.userData.cle = cle;
    if (animer) {
      contenu.scale.setScalar(0.01);
      apparitions.push({ objet: contenu, t: 0 });
    }
  }

  // `batiments` : { maison: { niveau, materiau, details }, mairie: …, … }.
  // Un changement de niveau ou de matériau rejoue l'apparition ; un simple
  // changement de détails (bandeau des cours, titre à l'affiche) reconstruit
  // sans animation.
  function mettreAJour(batiments) {
    for (const [id, b] of Object.entries(batiments)) {
      const g = emplacements[id];
      if (!g || !CONSTRUCTEURS[id]) continue;
      const base = `${b.niveau}:${b.materiau}`;
      const cle = `${base}|${JSON.stringify(b.details ?? {})}`;
      if (g.userData.cle === cle) continue;
      const animer = g.userData.cle !== null && !g.userData.cle.startsWith(`${base}|`);
      remplir(id, CONSTRUCTEURS[id](b.niveau, b.materiau, b.details ?? {}), cle, animer);
    }
  }

  const lanceur = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function choisir(x, y) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    lanceur.setFromCamera(ndc, vue.camera);
    const touches = lanceur.intersectObjects(Object.values(emplacements), true);
    for (const t of touches) {
      for (let o = t.object; o; o = o.parent) if (o.userData.id) return o.userData.id;
    }
    return null;
  }

  function surligner(id) {
    const g = id && emplacements[id];
    anneau.visible = !!g;
    if (g) {
      anneau.position.x = g.position.x;
      anneau.position.z = g.position.z;
      anneau.scale.setScalar(id.startsWith("sci") ? 0.62 : 1);
    }
  }

  function viser(id, fractionHaut) {
    const g = emplacements[id];
    if (g) vue.viser(g.position.x, g.position.z, fractionHaut);
  }

  function redimensionner() {
    const l = canvas.clientWidth;
    const h = canvas.clientHeight;
    moteur.setSize(l, h, false);
    vue.redimensionner(l, h);
  }
  window.addEventListener("resize", redimensionner);
  redimensionner();

  const horloge = new THREE.Timer();
  moteur.setAnimationLoop((temps) => {
    horloge.update(temps);
    const dt = Math.min(horloge.getDelta(), 0.1);
    const t = horloge.getElapsed();
    vue.animer(dt);
    mer.userData.onduler(t);
    anneau.material.opacity = 0.55 + 0.3 * Math.sin(t * 4);
    for (let i = apparitions.length - 1; i >= 0; i--) {
      const a = apparitions[i];
      a.t = Math.min(1, a.t + dt * 1.8);
      a.objet.scale.setScalar(rebond(a.t));
      if (a.t >= 1) apparitions.splice(i, 1);
    }
    moteur.render(scene, vue.camera);
  });

  return { mettreAJour, surligner, viser, tourner: vue.tourner, zoomer: vue.zoomer, moteur };
}

function rebond(t) {
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
}

// Libère les géométries. Les matériaux sont partagés et gardés en cache, sauf
// ceux des enseignes (texte propre à chaque construction), marqués « jetables ».
function liberer(objet) {
  objet.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    for (const m of [o.material].flat()) {
      if (m?.userData?.jetable) {
        m.map?.dispose();
        m.dispose();
      }
    }
  });
}
