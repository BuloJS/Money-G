// Le monde 3D : moteur, lumières, île, bâtiments. Il ne décide de rien : il
// affiche ce que le cœur de règles a calculé (niveaux, matériaux).

import * as THREE from "three";
import { creerCamera } from "./camera.js";
import { creerInterieur } from "./interieur.js";
import { construireIle, construireMer, EMPLACEMENTS } from "./ile.js";
import { CONSTRUCTEURS, construireParcelle } from "./batiments.js";
import { DEFILANTS } from "./textures.js";
import { liberer } from "./liberer.js";
import { creerCiel, heureActuelle } from "./ciel.js";
import { creerHabitants } from "./habitants.js";
import { creerDecos } from "./deco.js";
import { creerBalade } from "./jetski.js";
import { creerSaisons } from "./saisons.js";
import { construireEnclos, creerCreatures } from "./creatures.js";
import { poserTexte } from "../ui/icones.js";

export function creerMonde(canvas, { surChoix, bulle, fondu = null }) {
  const petitEcran = Math.min(window.innerWidth, window.innerHeight) < 700;
  const moteur = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  moteur.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  moteur.shadowMap.enabled = true;
  moteur.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const vue = creerCamera(canvas, { surTap: (x, y) => surChoix(choisir(x, y)) });

  // Lumières : ciel + soleil qui porte les ombres.
  const hemi = new THREE.HemisphereLight(0xdff3ff, 0x6b8a4a, 1.6);
  scene.add(hemi);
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
  const ile = construireIle();
  scene.add(mer, ile);
  const saisons = creerSaisons(ile, { petitEcran });
  scene.add(saisons.groupe);

  // Jour et nuit à l'heure réelle, recalculés chaque minute.
  const ciel = creerCiel({ hemi, soleil, mer });
  ciel.regler(heureActuelle());
  setInterval(() => ciel.regler(heureActuelle()), 60_000);

  const habitants = creerHabitants();
  const decos = creerDecos();
  const creatures = creerCreatures(EMPLACEMENTS.cartes);
  scene.add(habitants.groupe, decos.groupe, creatures.groupe);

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
    if (id === "cartes") remplir(id, construireEnclos(), null, false);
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
    if (dedans) {
      // Dans une pièce : un occupant (son id) ou un objet ({ fiche }).
      const touche = interieur.choisir(lanceur);
      return touche?.id ?? (touche ? { fiche: touche.fiche } : null);
    }
    if (balade.etat()) return null;
    if (lanceur.intersectObjects(decos.touchables(), true).length) return "jetski";
    // Les habitants et les créatures d'abord : ils passent devant les bâtiments.
    for (const t of lanceur.intersectObjects([habitants.groupe, creatures.groupe], true)) {
      for (let o = t.object; o; o = o.parent) if (o.userData.id && o.visible !== false) return o.userData.id;
    }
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
      anneau.scale.setScalar(id.startsWith("sci") ? 0.62 : id === "cartes" ? 0.85 : 1);
    }
  }

  function viser(id, fractionHaut) {
    const g = emplacements[id];
    if (g) vue.viser(g.position.x, g.position.z, fractionHaut);
  }

  // Bulle de dialogue au-dessus d'un habitant (élément HTML suivi à chaque image).
  let parleur = null;
  let finBulle = 0;
  const tete = new THREE.Vector3();
  function parler(id, texte, duree = 5) {
    const o = id.startsWith("carte:") ? creatures.objet(id, duree)
      : id.startsWith("occupant:") ? interieur.objet(id)
      : habitants.parler(id, duree);
    if (!o || !bulle) return;
    parleur = o;
    finBulle = performance.now() + duree * 1000;
    poserTexte(bulle, texte);
    bulle.hidden = false;
    placerBulle();
  }
  function placerBulle() {
    if (!parleur) return;
    if (performance.now() > finBulle || !parleur.visible) {
      bulle.hidden = true;
      parleur = null;
      return;
    }
    parleur.getWorldPosition(tete);
    tete.y += parleur.userData.hauteurBulle ?? 1.7;
    tete.project(vue.camera);
    bulle.style.left = `${((tete.x + 1) / 2) * canvas.clientWidth}px`;
    bulle.style.top = `${((1 - tete.y) / 2) * canvas.clientHeight}px`;
  }
  function taire() {
    if (bulle) bulle.hidden = true;
    parleur = null;
  }

  // Espace cartes : la pancarte de l'enclos et une créature par carte.
  let resumeCartes = null;
  function afficherCartes(cartes, resume) {
    const cle = JSON.stringify(resume);
    if (cle !== resumeCartes) {
      resumeCartes = cle;
      remplir("cartes", construireEnclos(resume), null, false);
    }
    for (const o of creatures.afficher(cartes)) {
      o.scale.multiplyScalar(0.01);
      apparitions.push({ objet: o, t: 0, echelle: o.scale.x * 100 });
    }
  }

  // Déco posée : ce qui vient d'être acheté pousse comme un bâtiment.
  let decosVues = false;
  function afficherDecos(ids) {
    const nouveaux = decos.afficher(ids);
    if (decosVues) {
      for (const o of nouveaux) {
        o.scale.setScalar(0.01);
        apparitions.push({ objet: o, t: 0 });
      }
    }
    decosVues = true;
  }

  // ------------------------------------------------------- intérieurs --
  // On entre par la porte : la caméra plonge vers elle, l'écran passe au noir,
  // puis la pièce apparaît en maison de poupée. Sortir fait l'inverse.
  const interieur = creerInterieur({ petitEcran });
  let dedans = null; // id du bâtiment où l'on est
  let enTransition = false;
  let vueIle = null; // la vue de l'île à retrouver en sortant
  const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
  async function voiler(actif) {
    if (!fondu) return;
    fondu.classList.toggle("actif", actif);
    await attendre(260);
  }

  async function entrer(id, ctx) {
    const g = emplacements[id];
    if (!g || dedans || enTransition) return false;
    enTransition = true;
    taire();
    surligner(null);
    vueIle = vue.memoriser();
    const porte = new THREE.Vector3(0, 0, 2.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y).add(g.position);
    vue.plonger(porte.x, porte.z, Math.min(5, vue.camera.zoom * 2.4));
    await attendre(380);
    await voiler(true);
    interieur.afficher(id, ctx);
    const c = interieur.cadrage();
    vue.configurer(
      {
        elevation: THREE.MathUtils.degToRad(28),
        demiL: c.rayon * 1.12,
        demiH: c.rayon * 0.6 + c.hauteur * 0.45,
        limite: 0,
        zoomMin: 0.7,
        zoomMax: 2.6,
        glisser: "tourner",
      },
      { centre: c.centre, angleDepart: 0.55 },
    );
    dedans = id;
    await voiler(false);
    enTransition = false;
    return true;
  }

  async function sortir() {
    if (!dedans || enTransition) return false;
    enTransition = true;
    taire();
    await voiler(true);
    dedans = null;
    interieur.vider();
    vue.restaurer(vueIle);
    await voiler(false);
    enTransition = false;
    return true;
  }

  function majInterieur(ctx) {
    if (dedans) interieur.afficher(dedans, ctx);
  }

  // ------------------------------------------------------- jet ski --
  // Balade libre : la caméra passe derrière l'engin (en perspective), la brume
  // fond l'horizon. `commandes()` dit à chaque image ce que le joueur tient.
  const balade = creerBalade(scene, mer);
  let commandes = null;
  let surEvenement = null;

  async function piloter(options) {
    if (dedans || enTransition || balade.etat()) return false;
    enTransition = true;
    taire();
    surligner(null);
    await voiler(true);
    commandes = options.commandes;
    surEvenement = options.surEvenement;
    const horizon = getComputedStyle(document.documentElement).getPropertyValue("--ciel-bas").trim() || "#5fb7d8";
    scene.fog = new THREE.Fog(horizon, 40, 120);
    decos.amarrer(false);
    balade.demarrer(horloge.getElapsed());
    await voiler(false);
    enTransition = false;
    return true;
  }

  async function debarquer() {
    if (!balade.etat() || enTransition) return null;
    enTransition = true;
    await voiler(true);
    const bilan = balade.arreter();
    scene.fog = null;
    decos.amarrer(true);
    commandes = null;
    await voiler(false);
    enTransition = false;
    return bilan;
  }

  function redimensionner() {
    const l = canvas.clientWidth;
    const h = canvas.clientHeight;
    moteur.setSize(l, h, false);
    vue.redimensionner(l, h);
    balade.redimensionner(l, h);
  }
  window.addEventListener("resize", redimensionner);
  redimensionner();

  const horloge = new THREE.Timer();
  moteur.setAnimationLoop((temps) => {
    horloge.update(temps);
    const dt = Math.min(horloge.getDelta(), 0.1);
    const t = horloge.getElapsed();
    vue.animer(dt);
    if (dedans) {
      interieur.regler(ciel.etat.nuit);
      interieur.animer(dt, t, vue.camera);
    } else {
      mer.userData.onduler(t);
      habitants.animer(dt, t, ciel.etat.nuit);
      decos.animer(t, ciel.etat.nuit);
      saisons.animer(dt, t, ciel.etat.nuit);
      creatures.animer(dt, t);
      if (balade.etat() && commandes) {
        const entrees = commandes();
        for (const e of balade.animer(dt, t, entrees, ciel.etat.nuit)) surEvenement?.(e, balade.etat());
      }
    }
    placerBulle();
    for (const tex of DEFILANTS) tex.offset.x = (t * tex.userData.vitesse) % 1;
    anneau.material.opacity = 0.55 + 0.3 * Math.sin(t * 4);
    for (let i = apparitions.length - 1; i >= 0; i--) {
      const a = apparitions[i];
      a.t = Math.min(1, a.t + dt * 1.8);
      a.objet.scale.setScalar(rebond(a.t) * (a.echelle ?? 1));
      if (a.t >= 1) apparitions.splice(i, 1);
    }
    if (dedans) moteur.render(interieur.scene, vue.camera);
    else moteur.render(scene, balade.etat() ? balade.camera : vue.camera);
  });

  return {
    mettreAJour, surligner, viser, tourner: vue.tourner, zoomer: vue.zoomer, moteur,
    parler, taire, afficherDecos, afficherCartes,
    entrer, sortir, majInterieur, dedans: () => dedans,
    piloter, debarquer, pilote: () => !!balade.etat(), jetski: () => balade.etat(),
    habitantAuHasard: habitants.auHasard,
    regler: ciel.regler,
    saison: saisons.regler,
    nuit: () => ciel.etat.nuit,
  };
}

function rebond(t) {
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
}
