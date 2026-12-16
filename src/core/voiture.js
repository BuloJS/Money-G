// Conduire sa voiture : du garage, par la route et le pont, jusqu'à l'île du
// circuit, où chaque tour est chronométré. Règles pures, sans Three.js.
// Même repère et mêmes commandes que le jet ski ; le bouton ⤴ devient un turbo.

import { PISTE, PONT, capGuide, hauteurSol, piste, surface, surLaPiste } from "./geographie.js";
import { dedansObstacle } from "./monture.js";

// Vitesse de pointe selon le sol (m/s ; affichée ×6 en km/h).
export const VITESSES = { piste: 22, route: 11, herbe: 7, sable: 5 };
export const TURBO = { bonus: 6, duree: 1.8, recharge: 4 };
const ACCELERATION = 8;
const FREINAGE = 14;
const MARCHE_ARRIERE = -4;
// Le volant : il se tourne et se redresse progressivement (pas de coups de
// volant), et le virage serre d'autant plus qu'on va lentement.
const VOLANT = { tourner: 4.5, redresser: 7 };
const VIRAGE_MAX = 2.4; // rad/s
const RAYON_MIN = 3.2; // m, rayon de braquage à basse vitesse
const ADHERENCE = 32; // m/s² : à haute vitesse, le virage s'élargit (pas de tête-à-queue)
// Aide au pilotage : sans toucher au volant, la voiture revient doucement au
// milieu de la piste ou de la route (si elle n'en est pas trop de travers).
const AIDE = { force: 2.5, angle: 0.7, max: 0.5 }; // max : rad/s, les épingles restent à prendre soi-même
export const RAYON_VOITURE = 0.55;

// Devant le garage, sur la route goudronnée, tournée vers le pont.
export const DEPART_GARAGE = { x: -5.4, z: -5.2, cap: Math.PI };

export function nouvelleVoiture(depart = DEPART_GARAGE) {
  return {
    x: depart.x, z: depart.z, cap: depart.cap, v: 0, volant: 0, y: hauteurSol(depart.x, depart.z),
    turbo: 0, recharge: 0, sol: surface(depart.x, depart.z) ?? "route",
    tour: nouveauTour(),
  };
}

const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// `entrees` : { gauche, droite, frein, saut } (saut = turbo, un appui).
// `t` : l'horloge (secondes), pour le chrono. `obstacles` : ronds et boîtes.
export function pasVoiture(s, entrees, dt, t, obstacles = []) {
  const e = { ...s, volant: s.volant ?? 0 };
  const evenements = [];
  const deuxCotes = entrees.gauche && entrees.droite;
  const sens = deuxCotes ? 0 : (entrees.droite ? 1 : 0) - (entrees.gauche ? 1 : 0);
  const freine = entrees.frein || deuxCotes;

  if (entrees.saut && e.recharge <= 0) {
    e.turbo = TURBO.duree;
    e.recharge = TURBO.recharge;
    evenements.push({ type: "turbo" });
  }
  e.turbo = Math.max(0, e.turbo - dt);
  e.recharge = Math.max(0, e.recharge - dt);

  // Le volant suit le doigt, en douceur.
  const vitesseVolant = sens === 0 || Math.sign(sens) !== Math.sign(e.volant) ? VOLANT.redresser : VOLANT.tourner;
  e.volant += Math.max(-vitesseVolant * dt, Math.min(vitesseVolant * dt, sens - e.volant));

  // Elle avance toute seule ; freiner (ou les deux côtés) freine, puis recule.
  // Braquer fort ralentit un peu : les épingles passent sans freiner.
  const pointe = (VITESSES[e.sol] + (e.turbo > 0 ? TURBO.bonus : 0)) * (1 - 0.22 * Math.abs(e.volant));
  if (freine) {
    e.v = e.v > 0.3 ? Math.max(0, e.v - FREINAGE * dt) : Math.max(MARCHE_ARRIERE, e.v - ACCELERATION * 0.5 * dt);
  } else if (e.v < pointe) {
    e.v = Math.min(pointe, e.v + ACCELERATION * (e.turbo > 0 ? 1.8 : 1) * dt);
  } else {
    e.v = Math.max(pointe, e.v - FREINAGE * 0.4 * dt); // on ralentit en quittant la route
  }

  // Une voiture ne tourne qu'en roulant (à l'envers en marche arrière) ; plus
  // elle va lentement, plus elle serre.
  const lacet = Math.min(VIRAGE_MAX, Math.abs(e.v) / RAYON_MIN, ADHERENCE / Math.max(1, Math.abs(e.v))) * Math.sign(e.v);
  e.cap = angle(e.cap - e.volant * lacet * dt);

  // L'aide : volant lâché, en avant, on revient vers le milieu de la piste.
  if (sens === 0 && !freine && e.v > 2) {
    const guide = capGuide(e.x, e.z, e.cap);
    if (guide !== null) {
      const ecart = angle(guide - e.cap);
      if (Math.abs(ecart) < AIDE.angle) e.cap = angle(e.cap + Math.max(-AIDE.max, Math.min(AIDE.max, ecart * AIDE.force)) * dt);
    }
  }

  const ax = e.x;
  const az = e.z;
  e.x += Math.sin(e.cap) * e.v * dt;
  e.z += Math.cos(e.cap) * e.v * dt;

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
  for (const o of obstacles) {
    const touche = dedansObstacle(o, e.x, e.z, RAYON_VOITURE);
    if (!touche) continue;
    e.x += touche.nx * (touche.sortie + 0.001);
    e.z += touche.nz * (touche.sortie + 0.001);
    const contre = Math.sin(e.cap) * touche.nx + Math.cos(e.cap) * touche.nz;
    if (contre < -0.5 && Math.abs(e.v) > 4) evenements.push({ type: "choc" });
    e.v *= 1 + Math.min(0, contre) * 0.8;
    // On longe le mur : le cap pivote vers la tangente, pour ne jamais
    // rester collé de face (à l'arrêt, une voiture ne tourne plus).
    if (contre < 0 && e.v >= 0 && !freine) {
      const cote = Math.cos(e.cap) * touche.nx - Math.sin(e.cap) * touche.nz >= 0 ? 1 : -1;
      const tangente = Math.atan2(-touche.nz * cote, touche.nx * cote);
      e.cap = angle(e.cap + angle(tangente - e.cap) * Math.min(1, 6 * dt));
      e.v = Math.max(e.v, 1.5);
    }
  }

  e.sol = surface(e.x, e.z) ?? e.sol;
  e.y = hauteurSol(e.x, e.z);
  const suivi = suivreTour(e.tour, e.x, e.z, t);
  e.tour = suivi.tour;
  evenements.push(...suivi.evenements);
  return { etat: e, evenements };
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
