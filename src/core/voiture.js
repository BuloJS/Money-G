// Conduire sa voiture : du garage, par la route et le pont, jusqu'à l'île du
// circuit, où chaque tour est chronométré. Règles pures, sans Three.js.
// Même repère, mêmes commandes et même conduite « fun » que le jet ski : le
// volant vif, ⤴ pour sauter, des figures en l'air, des tremplins sur la piste.
// Une figure réussie donne un turbo.

import { PONT, hauteurSol, piste, surface, surLaPiste, PISTE } from "./geographie.js";
import { decorCircuit } from "./decorCircuit.js";
import { bilanAtterrissage, decoller, sansFigure, suivreDoigt, tournerFigures, tremplinSous, viserTremplin } from "./figures.js";
import { glisser } from "./jetski.js";
import { dedansObstacle } from "./monture.js";

// Vitesse de pointe selon le sol (m/s ; affichée ×6 en km/h).
export const VITESSES = { piste: 22, route: 11, herbe: 7, sable: 5 };
// Le turbo : gagné en retombant d'une figure réussie.
export const TURBO = { bonus: 6, duree: 1.8 };
export const GRAVITE = 14;
export const SAUT = 4.6; // petit saut au bouton, comme le jet ski
const FREINAGE = 14;
const MARCHE_ARRIERE = -4;
// Comme le guidon du jet ski : il suit le doigt en douceur, et la voiture
// tourne aussi vite à fond qu'à mi-vitesse.
const VOLANT = { tourner: 5, redresser: 8 };
const VIRAGE = 1.9; // rad/s
// Aimant à tremplin : volant lâché, si un tremplin est droit devant, dans son
// axe, on se cale doucement sur son milieu.
const AIMANT = { portee: 22, force: 1.6 };
// La glisse : le nez suit le volant (cap), la voiture va où elle va (dir).
// La direction rattrape le nez d'autant plus vite que le sol accroche et
// qu'on roule lentement ; à vive allure, elle drifte dans les courbes, sans
// que la courbe soit plus large (en virage tenu, les deux tournent ensemble).
const ADHERENCE = { piste: 5, route: 5, herbe: 3, sable: 2.5 }; // par seconde
const FREIN_GLISSE = 5; // m/s², fois le sinus de l'angle de glisse
// Plus de tolérance à l'arrivée que le jet ski : les figures ratées sont rares.
const TOLERANCE = 0.3;
export const RAYON_VOITURE = 0.55;

// Devant le garage, sur la route goudronnée, tournée vers le pont.
export const DEPART_GARAGE = { x: -5.4, z: -5.2, cap: Math.PI };

export function nouvelleVoiture(depart = DEPART_GARAGE) {
  return {
    x: depart.x, z: depart.z, cap: depart.cap, dir: depart.cap, glisse: 0, v: 0, volant: 0, y: hauteurSol(depart.x, depart.z), vy: 0,
    enLair: false, tAir: 0, figures: sansFigure(), sauts: 0, record: 0, recordFigures: 0,
    turbo: 0, sol: surface(depart.x, depart.z) ?? "route",
    tour: nouveauTour(),
  };
}

const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// `entrees` : { gauche, droite, frein, saut } (saut = un appui, vrai une image).
// `t` : l'horloge (secondes), pour le chrono. `obstacles` : ronds et boîtes.
// `tremplins` : par défaut ceux du circuit.
export function pasVoiture(s, entrees, dt, t, obstacles = [], tremplins = decorCircuit().tremplins) {
  const e = { ...s, volant: s.volant ?? 0, figures: { ...(s.figures ?? sansFigure()) } };
  const evenements = [];
  const deuxCotes = entrees.gauche && entrees.droite;
  const sens = deuxCotes ? 0 : (entrees.droite ? 1 : 0) - (entrees.gauche ? 1 : 0);
  const freine = entrees.frein || deuxCotes;
  e.turbo = Math.max(0, e.turbo - dt);
  e.volant = suivreDoigt(e.volant, e.enLair ? 0 : sens, dt, VOLANT);

  if (!e.enLair) {
    // Elle accélère toute seule, en douceur, jusqu'à la vitesse du sol ;
    // freiner (ou les deux côtés) freine, puis recule.
    const pointe = VITESSES[e.sol] + (e.turbo > 0 ? TURBO.bonus : 0);
    if (freine) {
      e.v = e.v > 0.3 ? Math.max(0, e.v - FREINAGE * dt) : Math.max(MARCHE_ARRIERE, e.v - 4 * dt);
    } else {
      const rythme = e.v < pointe ? (e.turbo > 0 ? 2 : 0.9) : 1.2;
      e.v += (pointe - e.v) * Math.min(1, dt * rythme);
    }
    // Tourner à droite fait baisser le cap. Une voiture ne tourne qu'en
    // roulant (à l'envers en marche arrière).
    const v = Math.abs(e.v);
    const prise = Math.min(1, v / 1.5) * (0.35 + 0.65 * Math.min(1, v / 6));
    e.cap = angle(e.cap - e.volant * VIRAGE * prise * Math.sign(e.v) * dt);
    if (sens === 0 && !freine && e.v > 4) viserTremplin(e, dt, tremplins, AIMANT);
    const dir0 = e.dir ?? e.cap;
    if (e.v <= 0) e.dir = e.cap;
    else {
      const accroche = ADHERENCE[e.sol] + Math.max(0, 14 - v) * 2;
      e.dir = angle(dir0 + angle(e.cap - dir0) * Math.min(1, accroche * dt));
    }
    e.glisse = angle(e.cap - e.dir);
    if (Math.abs(e.glisse) > 0.1) e.v = Math.max(0, e.v - Math.abs(Math.sin(e.glisse)) * FREIN_GLISSE * dt);
  } else {
    e.glisse = 0;
  }
  e.dir ??= e.cap;

  const ax = e.x;
  const az = e.z;
  e.x += Math.sin(e.dir) * e.v * dt;
  e.z += Math.cos(e.dir) * e.v * dt;

  // L'eau : on glisse le long du bord (un axe à la fois), sinon on s'arrête.
  if (surface(e.x, e.z) === null) {
    if (surface(e.x, az) !== null) e.z = az;
    else if (surface(ax, e.z) !== null) e.x = ax;
    else {
      e.x = ax;
      e.z = az;
    }
    if (Math.abs(e.v) > 4) evenements.push({ type: "choc" });
    e.v *= 0.6;
  }
  const sol = hauteurSol(e.x, e.z);
  for (const o of obstacles) {
    if (e.enLair && e.y - sol > (o.h ?? 99)) continue; // assez haut : on survole
    const touche = dedansObstacle(o, e.x, e.z, RAYON_VOITURE);
    if (!touche) continue;
    e.x += touche.nx * (touche.sortie + 0.001);
    e.z += touche.nz * (touche.sortie + 0.001);
    const contre = Math.sin(e.dir) * touche.nx + Math.cos(e.dir) * touche.nz;
    if (contre < -0.5 && Math.abs(e.v) > 4) evenements.push({ type: "choc" });
    e.v *= 1 + Math.min(0, contre) * 0.8;
    // On longe le mur : le cap pivote vers la tangente, pour ne jamais
    // rester collé de face (à l'arrêt, une voiture ne tourne plus).
    if (contre < 0 && e.v >= 0 && !freine) {
      const cote = Math.cos(e.dir) * touche.nx - Math.sin(e.dir) * touche.nz >= 0 ? 1 : -1;
      const tangente = Math.atan2(-touche.nz * cote, touche.nx * cote);
      e.cap = angle(e.dir + angle(tangente - e.dir) * Math.min(1, 6 * dt));
      e.dir = e.cap;
      e.v = Math.max(e.v, 1.5);
    }
  }

  if (!e.enLair) tremplin(e, tremplins, evenements);

  // ⤴ : un petit saut ; en l'air, une vrille de plus à chaque appui.
  if (entrees.saut) {
    if (!e.enLair) decoller(e, SAUT, evenements, "saut");
    else {
      e.figures.cibleVrille += 1;
      evenements.push({ type: "figure", figure: "vrille" });
    }
  }

  const ici = hauteurSol(e.x, e.z);
  if (e.enLair) {
    e.tAir += dt;
    e.vy -= GRAVITE * dt;
    e.y += e.vy * dt;
    // Pas de figure à l'image du décollage : le volant tenu en montant ne lance rien.
    if (s.enLair) tournerFigures(e.figures, entrees, dt);
    if (e.y <= ici && e.vy < 0) atterrir(e, ici, evenements);
  } else {
    e.y = ici;
  }

  e.sol = surface(e.x, e.z) ?? e.sol;
  const suivi = suivreTour(e.tour, e.x, e.z, t);
  e.tour = suivi.tour;
  evenements.push(...suivi.evenements);
  return { etat: e, evenements };
}

// Sur un tremplin, assez dans l'axe : on décolle d'autant plus haut qu'on va
// vite. Par le côté, il repousse comme un mur.
function tremplin(e, tremplins, evenements) {
  const sous = tremplinSous(e, tremplins);
  if (!sous) return;
  const { tremplin: b, dansLAxe, u, w, ax, az } = sous;
  if (dansLAxe > 0.35 && e.v > 3) {
    decoller(e, b.mega ? 5 + e.v * 0.42 : 3 + e.v * 0.3, evenements, b.mega ? "mega" : "bosse");
    return;
  }
  const sortie = Math.sign(w || 1) * (b.largeur / 2 + RAYON_VOITURE);
  e.x = b.x + u * ax + sortie * az;
  e.z = b.z + u * az - sortie * ax;
  glisser(e, Math.sign(w || 1) * az, -Math.sign(w || 1) * ax, evenements);
  e.dir = e.cap;
}

// Retomber : de travers (au milieu d'une figure), on cale presque ; une
// figure réussie lance le turbo.
function atterrir(e, sol, evenements) {
  const { duree, tours, rate, total } = bilanAtterrissage(e, TOLERANCE);
  e.y = sol;
  if (rate) {
    e.v *= 0.3;
    e.turbo = 0;
    evenements.push({ type: "rate", duree });
    return;
  }
  e.v *= 0.92;
  e.sauts += 1;
  const record = duree > e.record;
  if (record) e.record = duree;
  const recordFigures = total > 0 && total > e.recordFigures;
  if (recordFigures) e.recordFigures = total;
  evenements.push({ type: "atterrissage", duree, tours, total, record, recordFigures });
  if (total > 0) {
    e.turbo = TURBO.duree * Math.min(2, total);
    evenements.push({ type: "turbo" });
  }
}

// ------------------------------------------------------------ chrono --
// La piste est coupée en portes (la 0 est la ligne de départ). Un tour compte
// quand on repasse la ligne après avoir franchi toutes les portes dans l'ordre,
// dans un sens ou dans l'autre (le sens est fixé par la première porte).

export function nouveauTour() {
  return { indice: null, depart: null, sens: 0, attendue: null, dernier: null, meilleur: null, tours: 0 };
}

const portes = (n) => Array.from({ length: PISTE.portes }, (_, k) => Math.round((k * n) / PISTE.portes));

// Écart signé d'un indice à un autre sur la boucle, dans ]−n/2, n/2].
function ecart(a, b, n) {
  let d = (a - b) % n;
  if (d > n / 2) d -= n;
  if (d <= -n / 2) d += n;
  return d;
}

export function suivreTour(tour, x, z, t, pts = piste()) {
  const evenements = [];
  const n = pts.length;
  const p = surLaPiste(x, z, pts);
  const surPiste = p.distance <= PISTE.largeur / 2 + 1.5;
  const precedent = tour.indice;
  const suivant = { ...tour, indice: surPiste ? p.indice : null };
  if (precedent === null || !surPiste || Math.abs(ecart(p.indice, precedent, n)) > 8) return { tour: suivant, evenements };

  const liste = portes(n);
  for (let k = 0; k < liste.length; k++) {
    const g = liste[k];
    const avant = ecart(precedent, g, n);
    const apres = ecart(p.indice, g, n);
    if (Math.abs(avant) > 8 || Math.abs(apres) > 8) continue; // porte loin d'ici
    let franchi = 0;
    if (avant < 0 && apres >= 0) franchi = 1;
    else if (avant >= 0 && apres < 0) franchi = -1;
    if (!franchi) continue;

    if (k === 0) {
      // La ligne : départ du chrono, ou fin d'un tour complet.
      const complet = suivant.depart !== null && franchi === suivant.sens && suivant.attendue === 0;
      if (complet) {
        const duree = Math.round((t - suivant.depart) * 100) / 100;
        const record = suivant.meilleur === null || duree < suivant.meilleur;
        suivant.dernier = duree;
        if (record) suivant.meilleur = duree;
        suivant.tours += 1;
        evenements.push({ type: "tour", duree, record, tours: suivant.tours });
      } else if (suivant.depart === null || franchi !== suivant.sens) {
        evenements.push({ type: "depart" });
      }
      suivant.depart = t;
      suivant.sens = franchi;
      suivant.attendue = franchi > 0 ? 1 : liste.length - 1;
    } else if (suivant.depart !== null && franchi === suivant.sens && k === suivant.attendue) {
      suivant.attendue = (k + franchi + liste.length) % liste.length;
      evenements.push({ type: "porte", porte: k });
    }
  }
  return { tour: suivant, evenements };
}

// Le chrono à afficher : « 0:23,4 ».
export function chrono(secondes) {
  if (!Number.isFinite(secondes)) return "—";
  const m = Math.floor(secondes / 60);
  const s = secondes - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0").replace(".", ",")}`;
}

// Après une virée : le meilleur tour et le nombre de tours dans l'état du village.
export function noterCircuit(etat, { meilleur, tours }, validerJeux) {
  const jeux = validerJeux(etat?.jeux);
  const avant = jeux.circuit;
  const apres = {
    tour: meilleur && (avant.tour === 0 || meilleur < avant.tour) ? meilleur : avant.tour,
    tours: avant.tours + Math.max(0, Math.floor(tours || 0)),
    piste: avant.piste,
  };
  if (apres.tour === avant.tour && apres.tours === avant.tours) return null;
  return { ...etat, jeux: { ...jeux, circuit: apres } };
}

export { PONT };
