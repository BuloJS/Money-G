// Le monde 3D : moteur, lumières, île, bâtiments. Il ne décide de rien : il
// affiche ce que le cœur de règles a calculé (niveaux, matériaux).

import * as THREE from "three";
import { creerCamera } from "./camera.js";
import { creerInterieur } from "./interieur.js";
import { EAU, construireIle, construireMer, EMPLACEMENTS } from "./ile.js";
import { creerMouettes } from "./plage.js";
import { CONSTRUCTEURS, construireParcelle } from "./batiments.js";
import { DEFILANTS } from "./textures.js";
import { liberer } from "./liberer.js";
import { creerCiel, heureActuelle } from "./ciel.js";
import { creerHabitants } from "./habitants.js";
import { creerDecos } from "./deco.js";
import { construireHorizon, creerBalade } from "./jetski.js";
import { creerChevauchee } from "./monture.js";
import { creerConduite } from "./voiture.js";
import { creerCourse } from "./souterrain.js";
import { creerArene } from "./arene.js";
import { creerVol } from "./avion.js";
import { construireArchipel } from "./circuit.js";
import { DEPART_ENGIN, DEPART_GARAGE } from "../core/voiture.js";
import { departAvion } from "../core/geographie.js";
import { departEnclos, obstaclesVillage } from "../core/monture.js";
import { creerSaisons } from "./saisons.js";
import { construireEnclos, creerCreatures } from "./creatures.js";
import { poserTexte } from "../ui/icones.js";
import { preparerReflets, reglerReflets } from "./reflets.js";
import { creerEcume } from "./ecume.js";
import { creerNuages } from "./nuages.js";
import { EFFETS, reglerQualite } from "./qualite.js";
import { creerDome } from "./dome.js";
import { NUANCE_NUIT } from "./nuances.js";

export function creerMonde(canvas, { surChoix, bulle, fondu = null }) {
  const petitEcran = Math.min(window.innerWidth, window.innerHeight) < 700;
  const moteur = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  moteur.shadowMap.enabled = true;
  moteur.shadowMap.type = THREE.PCFShadowMap;
  // Les hautes lumières se tassent doucement au lieu de brûler, les couleurs
  // restent franches (« Khronos PBR Neutral »).
  moteur.toneMapping = THREE.NeutralToneMapping;
  moteur.toneMappingExposure = 1.08;
  // Sur ordinateur : image plus fine, ombres adoucies, textures nettes.
  const qualite = reglerQualite(moteur);
  preparerReflets(moteur);
  // Halo, ombres de contact, étalonnage : chargés à part, sur ordinateur
  // seulement (le téléphone ne télécharge rien). Sans eux, rendu direct.
  let effets = null;
  if (EFFETS) {
    import("./postprod.js").then(
      (m) => {
        effets = m.creerPostprod(moteur);
        qualite.surLenteur(effets.alleger);
      },
      (e) => console.warn("Effets d'image indisponibles", e),
    );
  }
  const compiler = (sc, camera) => (effets ? effets.preparer(sc, camera) : moteur.compile(sc, camera));
  function dessiner(sc, camera, lieu, nuit) {
    if (effets) effets.rendre(sc, camera, lieu, nuit);
    else moteur.render(sc, camera);
  }

  const scene = new THREE.Scene();
  const vue = creerCamera(canvas, { surTap: (x, y) => surChoix(choisir(x, y)) });

  // Lumières : ciel + soleil qui porte les ombres.
  const hemi = new THREE.HemisphereLight(0xdff3ff, 0x6b8a4a, 1.6);
  scene.add(hemi);
  const soleil = new THREE.DirectionalLight(0xfff1d6, 2.4);
  soleil.position.set(14, 26, 10);
  soleil.castShadow = true;
  const taille = qualite.tailleOmbres(petitEcran);
  soleil.shadow.mapSize.set(taille, taille);
  Object.assign(soleil.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 });
  soleil.shadow.bias = -0.0005;
  soleil.shadow.normalBias = 0.03;
  scene.add(soleil);

  const mer = construireMer();
  const ile = construireIle();
  const archipel = construireArchipel(); // l'île du circuit et le pont
  const ecume = creerEcume();
  const nuages = creerNuages();
  const mouettes = creerMouettes(petitEcran ? 4 : 6);
  scene.add(mer, ile, archipel, ecume.groupe, nuages.groupe, mouettes.groupe);
  const saisons = creerSaisons(ile, { petitEcran });
  scene.add(saisons.groupe);

  // Jour et nuit à l'heure réelle, recalculés chaque minute.
  const dome = creerDome(); // le ciel des balades
  const ciel = creerCiel({ hemi, soleil, mer, dome });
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
      if (id === "maison" && voitureSortie) garee(false);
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
    if (engin) return null;
    if (lanceur.intersectObjects(decos.touchables(), true).length) return "jetski";
    for (const t of lanceur.intersectObjects([archipel], true)) {
      // Ce qui est caché (l'avion pas encore acheté) ne se touche pas.
      let visible = true;
      for (let o = t.object; o; o = o.parent) visible &&= o.visible;
      if (!visible) continue;
      for (let o = t.object; o; o = o.parent) if (o.userData.id) return o.userData.id;
    }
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
  let avionAchete = false; // garé au hangar, sauf pendant qu'on vole
  function afficherDecos(ids) {
    avionAchete = ids.has("avion");
    if (engin !== "avion") archipel.userData.garerAvion(avionAchete);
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
  // `eclair` : un flash de lumière au lieu du noir (on jaillit du volcan au
  // soleil, sans coupure).
  async function voiler(actif, eclair = false) {
    if (!fondu) return;
    if (actif) fondu.classList.toggle("eclair", eclair);
    fondu.classList.toggle("actif", actif);
    await attendre(eclair ? 140 : 260);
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

  // ------------------------------------------- jet ski et monture --
  // À hauteur d'homme : la caméra passe derrière (en perspective), la brume
  // fond l'horizon. `commandes()` dit à chaque image ce que le joueur tient.
  // Deux engins : le jet ski autour de l'île, une créature dans le village.
  const horizon = construireHorizon(mer);
  horizon.add(dome.dome);
  scene.add(horizon);
  // La course souterraine a sa propre scène (la caverne), comme un intérieur.
  const engins = { jetski: creerBalade(scene), monture: creerChevauchee(scene), voiture: creerConduite(scene), avion: creerVol(scene), course: creerCourse(), arene: creerArene() };
  let engin = null; // le nom de l'engin en route
  let commandes = null;
  let surEvenement = null;
  let obstacles = [];
  let carteMontee = null;

  // L'emprise au sol d'un bâtiment : sa boîte mesurée sans rotation, puis
  // tournée comme lui. Un peu rognée (toits et enseignes débordent) ; sa
  // hauteur dit si un saut la franchit (une parcelle vide, oui).
  // Ce qui est plat (allée, socle bas, parcelle) et la voiture garée ne comptent pas.
  const boite = new THREE.Box3();
  const morceau = new THREE.Box3();
  const centre = new THREE.Vector3();
  function emprise(g) {
    const rot = g.rotation.y;
    g.rotation.y = 0;
    g.updateMatrixWorld(true);
    boite.makeEmpty();
    const parcourir = (o) => {
      if (o.userData.garee) return;
      if (o.isMesh && o.geometry) {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        morceau.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
        if (morceau.max.y > 0.35) boite.union(morceau);
      }
      for (const c of o.children) parcourir(c);
    };
    parcourir(g);
    g.rotation.y = rot;
    g.updateMatrixWorld(true);
    if (boite.isEmpty()) return null;
    boite.getCenter(centre);
    const ox = centre.x - g.position.x;
    const oz = centre.z - g.position.z;
    const c = Math.cos(rot);
    const sn = Math.sin(rot);
    return {
      x: g.position.x + ox * c + oz * sn,
      z: g.position.z - ox * sn + oz * c,
      rot,
      hx: ((boite.max.x - boite.min.x) / 2) * 0.88,
      hz: ((boite.max.z - boite.min.z) / 2) * 0.88,
      h: boite.max.y,
    };
  }

  function obstaclesTerre() {
    const s = ile.userData.saison;
    const batiments = Object.entries(emplacements).filter(([id]) => id !== "cartes").map(([, g]) => emprise(g)).filter(Boolean);
    return [...obstaclesVillage(batiments, [...s.feuillus, ...s.sapins]), ...decos.obstacles()];
  }

  // La voiture garée devant le garage disparaît pendant qu'on la conduit
  // (pas quand on prend la moto, le scooter ou le kart).
  let voitureSortie = false;
  // Restée garée (on a pris un autre engin), la voiture fait obstacle.
  function obstacleGaree() {
    const b = new THREE.Box3();
    emplacements.maison.updateMatrixWorld(true);
    emplacements.maison.traverse((o) => {
      if (o.userData.garee) b.expandByObject(o);
    });
    if (b.isEmpty()) return [];
    return [{ x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, rot: 0, hx: (b.max.x - b.min.x) / 2, hz: (b.max.z - b.min.z) / 2, h: b.max.y - b.min.y }];
  }
  function garee(visible) {
    emplacements.maison.traverse((o) => {
      if (o.userData.garee) o.visible = visible;
    });
  }

  // `type` : "jetski", "monture" (`options.carte`) ou "voiture" (`options.modele`).
  async function piloter(type, options) {
    if (dedans || enTransition || engin) return false;
    enTransition = true;
    taire();
    surligner(null);
    await voiler(true);
    installer(type, options);
    await voiler(false);
    enTransition = false;
    return true;
  }

  // Passer d'un engin à un autre sous un seul fondu (remonter du circuit
  // souterrain en voiture). Rend le bilan de l'engin quitté.
  async function relayer(type, options) {
    if (!engin || enTransition) return null;
    enTransition = true;
    await voiler(true, !!options.eclair);
    const bilan = ranger();
    installer(type, options);
    await voiler(false, !!options.eclair);
    enTransition = false;
    return bilan;
  }

  function installer(type, options) {
    commandes = options.commandes;
    surEvenement = options.surEvenement;
    const teinte = dome.horizon;
    // En voiture on va vite et loin : la brume recule ; en avion, plus encore.
    scene.fog = type === "avion" ? new THREE.Fog(teinte, 140, 420)
      : type === "voiture" ? new THREE.Fog(teinte, 80, 240) : type === "jetski" ? new THREE.Fog(teinte, 55, 170) : new THREE.Fog(teinte, 40, 120);
    horizon.visible = true;
    if (type === "jetski") {
      decos.amarrer(false);
      engins.jetski.demarrer(horloge.getElapsed());
    } else if (type === "voiture") {
      // Les bâtiments ne bougent pas : leur garage non plus ; on ne compte pas
      // la voiture garée, qui part avec nous.
      voitureSortie = (options.engin ?? "voiture") === "voiture";
      if (voitureSortie) garee(false);
      obstacles = [...obstaclesTerre(), ...archipel.userData.obstacles, ...(voitureSortie ? [] : obstacleGaree())];
      const depart = options.depart ?? (voitureSortie ? DEPART_GARAGE : DEPART_ENGIN);
      engins.voiture.demarrer(options.modele, depart, obstacles, options.secret, options.engin ?? "voiture");
    } else if (type === "arene") {
      engins.arene.demarrer(options);
      compiler(engins.arene.scene, engins.arene.camera);
    } else if (type === "course") {
      engins.course.demarrer(options);
      // Toute la caverne préparée pendant le fondu : sinon le navigateur fige
      // l'image la première fois qu'un tremplin, un cerceau ou un faisceau
      // entre dans le champ (juste au moment de sauter).
      compiler(engins.course.scene, engins.course.camera);
    } else if (type === "avion") {
      // Il part du seuil de la piste ; le hangar est vide pendant le vol.
      archipel.userData.garerAvion(false);
      obstacles = [...obstaclesTerre(), ...archipel.userData.obstacles];
      engins.avion.demarrer(options.depart ?? departAvion());
    } else {
      carteMontee = options.carte.id;
      creatures.cacher(carteMontee);
      obstacles = obstaclesTerre();
      engins.monture.demarrer(options.carte, departEnclos(EMPLACEMENTS.cartes), obstacles);
    }
    engin = type;
  }

  // Repartir du seuil de la piste (abattu ou posé, en vol libre).
  async function relancerVol(depart) {
    if (engin !== "avion" || enTransition) return false;
    enTransition = true;
    await voiler(true);
    engins.avion.demarrer(depart ?? departAvion());
    await voiler(false);
    enTransition = false;
    return true;
  }

  async function debarquer() {
    if (!engin || enTransition) return null;
    enTransition = true;
    await voiler(true);
    const bilan = ranger();
    await voiler(false);
    enTransition = false;
    return bilan;
  }

  function ranger() {
    const bilan = engins[engin].arreter();
    scene.fog = null;
    horizon.visible = false;
    decos.amarrer(true);
    creatures.cacher(null);
    garee(true);
    voitureSortie = false;
    archipel.userData.garerAvion(avionAchete);
    carteMontee = null;
    engin = null;
    commandes = null;
    return bilan;
  }

  function redimensionner() {
    const l = canvas.clientWidth;
    const h = canvas.clientHeight;
    moteur.setSize(l, h, false);
    vue.redimensionner(l, h);
    for (const e of Object.values(engins)) e.redimensionner(l, h);
  }
  window.addEventListener("resize", redimensionner);
  redimensionner();

  // Les ombres ne couvrent qu'une vingtaine de mètres autour de la cible du
  // soleil : pendant une balade, le soleil suit l'engin (même direction).
  function suivreSoleil(suivi) {
    const base = soleil.userData.base;
    if (!base) return;
    const x = suivi ? suivi.x : 0;
    const z = suivi ? suivi.z : 0;
    soleil.target.position.set(x, 0, z);
    soleil.target.updateMatrixWorld();
    soleil.position.set(base.x + x, base.y, base.z + z);
  }

  const horloge = new THREE.Timer();
  moteur.setAnimationLoop((temps) => {
    horloge.update(temps);
    const dt = Math.min(horloge.getDelta(), 0.1);
    const t = horloge.getElapsed();
    vue.animer(dt);
    // La caverne et l'arène ont chacune leur scène.
    const aPart = engin === "course" || engin === "arene";
    const sousTerre = aPart && !enTransition;
    if (dedans) {
      interieur.regler(ciel.etat.nuit);
      interieur.animer(dt, t, vue.camera);
    } else if (sousTerre) {
      if (commandes) for (const ev of engins[engin].animer(dt, t, commandes())) surEvenement?.(ev, engins[engin].etat());
    } else {
      mer.userData.onduler(t);
      ecume.animer(t, ciel.etat.nuit);
      nuages.animer(dt, ciel.etat.nuit, soleil);
      mouettes.animer(t, ciel.etat.nuit);
      habitants.animer(dt, t, ciel.etat.nuit);
      decos.animer(t, ciel.etat.nuit);
      saisons.animer(dt, t, ciel.etat.nuit);
      creatures.animer(dt, t);
      archipel.userData.allumerAvion(ciel.etat.nuit, t);
      reglerReflets(ciel.etat.nuit);
      mer.material.userData.jour.value = 1 - ciel.etat.nuit;
      EAU.horizon.value.copy(dome.horizon);
      EAU.soleil.value.subVectors(soleil.position, soleil.target.position).normalize();
      EAU.teinte.value.copy(soleil.color);
      NUANCE_NUIT.value = ciel.etat.nuit;
      if (engin && commandes && !enTransition) {
        const e = engins[engin];
        for (const ev of e.animer(dt, t, commandes(), ciel.etat.nuit, obstacles)) surEvenement?.(ev, e.etat());
      }
      const suivi = engin && !enTransition ? engins[engin].etat() : null;
      suivreSoleil(suivi?.parachute ?? suivi);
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
    // La nuit, un peu plus d'exposition : les tons sombres sortent du « pied »
    // de la courbe (sinon l'herbe vire au vert fluo).
    moteur.toneMappingExposure = aPart ? 1.05 : 1.08 + 0.32 * ciel.etat.nuit;
    const affichee = dedans ? interieur.scene : aPart ? engins[engin].scene : scene;
    qualite.surImage(dt, affichee);
    if (dedans) dessiner(interieur.scene, vue.camera, "interieur", ciel.etat.nuit);
    else if (aPart) dessiner(engins[engin].scene, engins[engin].camera, engin === "arene" ? "arene" : "souterrain", 0);
    else {
      if (engin) {
        dome.suivre(engins[engin].camera);
        scene.fog?.color.copy(dome.horizon);
      }
      dessiner(scene, engin ? engins[engin].camera : vue.camera, engin ? "balade" : "village", ciel.etat.nuit);
    }
  });

  return {
    mettreAJour, surligner, viser, tourner: vue.tourner, zoomer: vue.zoomer, moteur,
    parler, taire, afficherDecos, afficherCartes,
    entrer, sortir, majInterieur, dedans: () => dedans,
    piloter, relayer, relancerVol, debarquer, pilote: () => engin, course: engins.course, arene: engins.arene, vol: engins.avion, temps: () => horloge.getElapsed(), etatPilote: () => (engin ? engins[engin].etat() : null),
    habitantAuHasard: habitants.auHasard,
    regler: ciel.regler,
    saison: saisons.regler,
    nuit: () => ciel.etat.nuit,
    // L'île secrète : la porte du tunnel s'ouvre une fois le tunnel pris.
    secret: ({ tunnel }) => archipel.userData.ouvrirPorte(!!tunnel),
  };
}

function rebond(t) {
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
}
