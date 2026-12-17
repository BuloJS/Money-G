// Conduire sa voiture : du garage, par la route et le pont, jusqu'à l'île du
// circuit, où chaque tour est chronométré. Règles pures, sans Three.js.
// Même repère, mêmes commandes et même conduite « fun » que le jet ski : le
// volant vif, ⤴ pour sauter, des figures en l'air, des tremplins sur la piste.
// Une figure réussie donne un turbo ; Maj (ou 🚀) donne un boost, tant que la
// jauge tient. On accélère soi-même (↑ ou Z ; sur téléphone, l'interface tient
// l'accélérateur). La piste est une arène bordée de talus en pente : on y
// glisse, la pente ramène vers la piste, et lancé on décolle de la crête ;
// passer la crête vers l'extérieur à toute vitesse, c'est l'éjection en
// parachute. De l'intérieur de l'ovale, on remonte le talus pour revenir.

import {
  TROU,
  BERME, NIVEAU_MER, PONT, hangarSecret, hauteurSol, ileSecrete, ouvertureBerme, penteSol, piste, surface, surIleCircuit, surIleSecrete, surLaPiste, surLePont, versLaTerre, PISTE,
} from "./geographie.js";
import { nouveauParachute, pasParachute } from "./parachute.js";
import { decorCircuit } from "./decorCircuit.js";
import { bilanAtterrissage, compterCombo, enSousPas, gainPente, pointsSaut, decoller, tomber, gererBoost, hauteurTremplins, sansFigure, suivreDoigt, surTremplin, tempsCombo, tournerFigures, tremplinEnLair, tremplinSous, viserTremplin } from "./figures.js";
import { glisser } from "./jetski.js";
import { dedansObstacle } from "./monture.js";

// Vitesse de pointe selon le sol (m/s ; affichée ×6 en km/h).
// L'herbe ne ralentit pas : seul le sable freine un peu.
export const VITESSES = { piste: 22, route: 22, herbe: 22, terre: 22, sable: 17 };
// Le turbo : gagné en retombant d'une figure réussie. Le boost : à la demande.
export const TURBO = { bonus: 6, duree: 1.8 };
export const BONUS_BOOST = 8;
// La jauge de la voiture tient plus longtemps que celle du jet ski (5 s), se
// recharge plus vite (4 s) et ne se vide pas en l'air.
export const BOOST_VOITURE = { vidage: 1 / 5, recharge: 1 / 4, reprise: 0.1 };
// Au-dessus de la pointe (fin du boost ou du turbo), l'élan ne retombe que
// lentement, accélérateur tenu : on garde la vitesse gagnée (par seconde).
const ELAN = { garde: 0.2, lache: 0.6, sable: 1.2 };
export const GRAVITE = 14;
export const SAUT = 4.6; // petit saut au bouton, comme le jet ski
const FREINAGE = 14;
// Accélération : franche au départ, qui s'adoucit en approchant la pointe.
const ACCELERATION = { normale: 10, turbo: 14, boost: 18 };
// Sur la face d'un talus (côté piste), volant non braqué vers le haut, le nez
// se remet doucement parallèle à la piste : on glisse le long du talus.
// Braquer vers le haut, c'est vouloir sortir.
const LONGER = 3; // par seconde, fois la pente
// Décoller d'une crête : un saut.
const ENVOL_MAX = 6;
// Le haut d'un talus fait quarter-pipe : monté vite (sans la vitesse
// d'éjection), on s'envole tout droit au-dessus de la crête, puis on retombe
// sur la face. `seuil` : vitesse vers le haut de la face, `max` : envol (m/s).
const AIR_TALUS = { seuil: 3, max: 11.5, haut: 0.4, elan: 0.55 };
// Décoller de la colline de la piste : un vrai petit saut.
const ENVOL_COLLINE = 7;
const ROUE_LIBRE = 3; // m/s², accélérateur lâché
const MARCHE_ARRIERE = -4;
// Passer la crête d'un talus vers l'extérieur, avec cette vitesse vers
// l'extérieur (pas en biais) : éjection.
export const VITESSE_EJECTION = 120 / 6;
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
const ADHERENCE = { piste: 5, route: 5, herbe: 4, terre: 4, sable: 3 }; // par seconde
// Le tremplin secret : il envoie d'autant plus loin qu'on va vite. À fond
// (120 km/h et plus), on atteint l'île secrète, et loin dedans avec le boost ;
// vers 110 km/h, la plage ; plus lent, plouf.
export const ELAN_SECRET = 0.46; // vitesse verticale, fois la vitesse (au départ de la lèvre)
export const VITESSE_SECRET = 120 / 6;
const FREIN_GLISSE = 5; // m/s², fois le sinus de l'angle de glisse
// Plus de tolérance à l'arrivée que le jet ski : les figures ratées sont rares.
const TOLERANCE = 0.3;
// Retomber proprement d'un saut d'au moins `duree` s : la jauge de boost
// gagne `jauge`.
export const RECEPTION = { duree: 0.7, jauge: 0.15 };
export const RAYON_VOITURE = 0.55;

// Les engins du garage, tous gratuits : la voiture, et trois autres qui se
// conduisent pareil, avec leur caractère. Des multiplicateurs de la voiture :
// `pointe` (vitesse de pointe), `accel`, `virage`, `accroche` (plus bas, ça
// drifte plus tôt), `glisse` (ce que le drift coûte en vitesse), `saut`
// (hauteur des sauts et des tremplins ; pas le tremplin secret ni la sortie,
// qui doivent passer), `rayon` (la place qu'il prend contre les murs).
// Les deux-roues se penchent dans les virages et lèvent la roue avant au boost.
export const ENGINS = {
  voiture: { pointe: 1, accel: 1, virage: 1, accroche: 1, glisse: 1, saut: 1, rayon: RAYON_VOITURE, deuxRoues: false },
  // La moto : la plus rapide, nerveuse, accrochée au sol.
  moto: { pointe: 1.12, accel: 1.25, virage: 1.05, accroche: 1.2, glisse: 1, saut: 1.05, rayon: 0.4, deuxRoues: true },
  // Le scooter : moins vite, mais il tourne court et se faufile.
  scooter: { pointe: 0.8, accel: 1.15, virage: 1.3, accroche: 1.35, glisse: 1, saut: 0.9, rayon: 0.36, deuxRoues: true },
  // Le kart : ras du sol, très vif, il drifte facilement sans perdre son
  // élan ; ses sauts sont plus courts.
  kart: { pointe: 0.95, accel: 1.35, virage: 1.4, accroche: 0.6, glisse: 0.45, saut: 0.72, rayon: 0.48, deuxRoues: false },
};
export const engin = (e) => ENGINS[e?.engin] ?? ENGINS.voiture;
// La roue arrière : au boost, un deux-roues se cabre (0 → 1), puis retombe.
export const CABRE = { monte: 3.5, descend: 5 };
// L'angle (rad, à fond) dont un deux-roues se penche dans un virage.
const PENCHE_MAX = 0.6;
// Penché (rad, positif à droite) : un deux-roues se couche dans le virage,
// d'autant plus qu'il va vite ; à l'arrêt, il reste droit.
export function penche(e) {
  if (!engin(e).deuxRoues || e.enLair) return 0;
  return (e.volant ?? 0) * PENCHE_MAX * Math.min(1, Math.max(0, e.v) / 12);
}

// La hauteur où roulent les roues : le sol, plus les tremplins du circuit.
export const hauteurRoulage = (x, z) => hauteurSol(x, z) + hauteurTremplins(x, z, decorCircuit().tremplins);

// Devant le garage, sur la route goudronnée, tournée vers le pont.
export const DEPART_GARAGE = { x: -5.4, z: -5.2, cap: Math.PI };
// La moto, le scooter et le kart partent un peu plus loin sur la route :
// la voiture, si on en a une, reste garée devant le garage.
export const DEPART_ENGIN = { x: -5.4, z: -7.8, cap: Math.PI };
// Remonté du circuit souterrain par le tube : la voiture jaillit du trou de
// l'île du circuit, tournée vers le village, et se pose dans la clairière.
export const SORTIE_TROU = { x: TROU.x, z: TROU.z, cap: Math.PI / 4, v: 12, vy: 13, haut: 1.5 };
const maison = (e) => ((e.engin ?? "voiture") === "voiture" ? DEPART_GARAGE : DEPART_ENGIN);

// `depart` peut aussi lancer la voiture : `v` (vitesse), `vy` et `haut` (au-dessus du sol).
// `secret` : ce qu'on sait déjà de l'île secrète ({ decouverte, tunnel }).
// `type` : voiture, moto, scooter ou kart (voir ENGINS).
export function nouvelleVoiture(depart = DEPART_GARAGE, secret = {}, type = "voiture") {
  return {
    engin: ENGINS[type] ? type : "voiture", cabre: 0,
    secret: { decouverte: !!secret.decouverte, tunnel: !!secret.tunnel },
    x: depart.x, z: depart.z, cap: depart.cap, dir: depart.cap, glisse: 0, v: depart.v ?? 0, volant: 0,
    y: hauteurSol(depart.x, depart.z) + (depart.haut ?? 0), vy: depart.vy ?? 0,
    enLair: (depart.vy ?? 0) > 0, tAir: 0, figures: sansFigure(), sauts: 0, record: 0, recordFigures: 0,
    turbo: 0, reserve: 1, booste: false, sol: surface(depart.x, depart.z) ?? "route", frotte: false, parachute: null,
    tour: nouveauTour(),
  };
}

const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const RIEN = { gauche: false, droite: false, frein: false, saut: false, gaz: false, boost: false };

// `entrees` : { gauche, droite, frein, saut, gaz, boost, ejecter } (saut et
// ejecter = un appui, vrai une image ; gaz = l'accélérateur tenu ; boost = Maj tenue). `t` : l'horloge (secondes), pour le
// chrono. `obstacles` : ronds et boîtes. `tremplins` : par défaut ceux du circuit.
// Pendant un vol en parachute, la voiture vide continue sa course seule et
// les commandes dirigent la voile.
export function pasVoiture(s, entrees, dt, t, obstacles = [], tremplins = decorCircuit().tremplins) {
  if (!s.parachute && entrees.ejecter) return ejecter(s);
  if (!s.parachute) return rouler(s, entrees, dt, t, obstacles, tremplins);
  const voiture = rouler({ ...s, parachute: null }, RIEN, dt, t, obstacles, tremplins);
  const vol = pasParachute(s.parachute, entrees, dt);
  const evenements = [...voiture.evenements.filter((e) => e.type === "choc"), ...vol.evenements];
  const atterri = vol.evenements.find((e) => e.type === "atterri");
  if (!atterri) return { etat: { ...voiture.etat, parachute: vol.etat, tour: s.tour }, evenements };
  // Posé sur une île : la voiture revient à côté de nous. Dans l'eau : on
  // repart du garage. Le tour en cours est perdu, le meilleur reste.
  const p = vol.etat;
  // Tombé dans le trou du circuit : la course souterraine prend le relais
  // (la voiture attend à côté de la clôture).
  if (atterri.ile === "trou") return { etat: repartir(s, { x: TROU.x + TROU.cloture + 3, z: TROU.z, cap: 0 }), evenements };
  const depart = atterri.ile ? { x: p.x, z: p.z, cap: p.cap } : maison(s);
  return { etat: repartir(s, depart), evenements };
}

// Le siège éjectable (🪂, ou E), au sol comme en l'air : on monte haut, puis
// on plane où l'on veut ; la voiture vide continue sa course.
function ejecter(s) {
  const e = { ...s, figures: sansFigure() };
  e.parachute = nouveauParachute({ x: e.x, y: e.y, z: e.z, cap: e.dir ?? e.cap, v: e.v });
  e.tour = { ...e.tour, depart: null, indice: null, sens: 0, attendue: null };
  return { etat: e, evenements: [{ type: "ejection", volontaire: true }] };
}

// Une voiture neuve à `depart`, qui garde les records, la jauge, le meilleur
// tour et ce qu'on sait de l'île secrète. Le tour en cours est perdu.
function repartir(s, depart) {
  const neuve = nouvelleVoiture(depart, s.secret, s.engin);
  const { meilleur, dernier, tours } = s.tour;
  return { ...neuve, sauts: s.sauts, record: s.record, recordFigures: s.recordFigures, recordPoints: s.recordPoints, reserve: s.reserve, tour: { ...nouveauTour(), meilleur, dernier, tours } };
}

function rouler(s, entrees, dt, t, obstacles, tremplins) {
  const e = { ...s, volant: s.volant ?? 0, figures: { ...(s.figures ?? sansFigure()) }, frotte: false };
  const evenements = [];
  const deuxCotes = entrees.gauche && entrees.droite;
  const sens = deuxCotes ? 0 : (entrees.droite ? 1 : 0) - (entrees.gauche ? 1 : 0);
  const freine = entrees.frein || deuxCotes;
  e.turbo = Math.max(0, e.turbo - dt);
  tempsCombo(e, dt);
  e.volant = suivreDoigt(e.volant, e.enLair ? 0 : sens, dt, VOLANT);
  // En l'air, la jauge est gardée pour l'arrivée.
  const booste = gererBoost(e, entrees.boost && !freine && !e.enLair, dt, evenements, BOOST_VOITURE);
  const m = engin(e);
  // Au boost, roue arrière : la roue avant se lève, et retombe en le lâchant
  // (ou en l'air, on garde l'assiette des figures).
  if (m.deuxRoues) {
    const vise = booste && !e.enLair && e.v > 4 ? 1 : 0;
    const rythme = vise > (e.cabre ?? 0) ? CABRE.monte : CABRE.descend;
    e.cabre = (e.cabre ?? 0) + (vise - (e.cabre ?? 0)) * Math.min(1, dt * rythme);
  } else e.cabre = 0;

  if (!e.enLair) {
    // L'accélérateur tenu, elle monte en douceur à la vitesse du sol (plus
    // le turbo et le boost) ; freiner (ou les deux côtés) freine, puis recule.
    const pointe = VITESSES[e.sol] * m.pointe + (e.turbo > 0 ? TURBO.bonus : 0) + (booste ? BONUS_BOOST : 0);
    if (freine) {
      e.v = e.v > 0.3 ? Math.max(0, e.v - FREINAGE * dt) : Math.max(MARCHE_ARRIERE, e.v - 4 * dt);
    } else if ((entrees.gaz || booste) && e.v < pointe) {
      const a = (booste ? ACCELERATION.boost : e.turbo > 0 ? ACCELERATION.turbo : ACCELERATION.normale) * m.accel;
      const k = Math.max(0, e.v) / pointe;
      e.v = Math.min(pointe, e.v + a * (1 - k * k) * dt + (e.v < 0 ? 4 * dt : 0));
    } else if (e.v > pointe) {
      // Trop vite pour ce sol (fin du boost, sable) : on revient à sa pointe,
      // doucement tant qu'on tient l'accélérateur.
      const retour = e.sol === "sable" ? ELAN.sable : entrees.gaz ? ELAN.garde : ELAN.lache;
      e.v += (pointe - e.v) * Math.min(1, dt * retour);
    } else {
      // Roue libre : elle ralentit doucement jusqu'à l'arrêt.
      e.v = e.v > 0 ? Math.max(0, e.v - ROUE_LIBRE * dt) : Math.min(0, e.v + ROUE_LIBRE * dt);
    }
    // Tourner à droite fait baisser le cap. Une voiture ne tourne qu'en
    // roulant (à l'envers en marche arrière).
    const v = Math.abs(e.v);
    // Presque arrêtée, accélérateur tenu (calée face à un talus) : elle
    // pivote un peu sur place, pour ne jamais rester bloquée.
    const prise = Math.max(Math.min(1, v / 1.5) * (0.35 + 0.65 * Math.min(1, v / 6)), entrees.gaz && !freine ? 0.3 : 0);
    e.cap = angle(e.cap - e.volant * VIRAGE * m.virage * prise * (e.v < -0.05 ? -1 : 1) * dt);
    if (sens === 0 && !freine && e.v > 4) viserTremplin(e, dt, tremplins, AIMANT);
    const dir0 = e.dir ?? e.cap;
    if (e.v <= 0) e.dir = e.cap;
    else {
      const accroche = (ADHERENCE[e.sol] + Math.max(0, 14 - v) * 2) * m.accroche;
      e.dir = angle(dir0 + angle(e.cap - dir0) * Math.min(1, accroche * dt));
    }
    e.glisse = angle(e.cap - e.dir);
    if (Math.abs(e.glisse) > 0.1) e.v = Math.max(0, e.v - Math.abs(Math.sin(e.glisse)) * FREIN_GLISSE * m.glisse * dt);
    pesanteur(e, dt, sens);
  } else {
    e.glisse = 0;
  }
  e.dir ??= e.cap;

  // La vitesse se compte le long du sol : dans une pente, on avance moins
  // à l'horizontale (et grimper coûte de la vitesse, voir la pesanteur).
  let horizontal = 1;
  if (!e.enLair) {
    const { gx, gz } = penteSol(e.x, e.z);
    const montee = gx * Math.sin(e.dir) + gz * Math.cos(e.dir);
    horizontal = 1 / Math.sqrt(1 + montee * montee);
  }
  const ax = e.x;
  const az = e.z;
  e.x += Math.sin(e.dir) * e.v * horizontal * dt;
  e.z += Math.cos(e.dir) * e.v * horizontal * dt;

  // L'eau : on glisse le long du bord (un axe à la fois), sinon on s'arrête.
  // En l'air, on la survole (le tremplin secret).
  if (!e.enLair && surface(e.x, e.z) === null) {
    if (surface(e.x, az) !== null) e.z = az;
    else if (surface(ax, e.z) !== null) e.x = ax;
    else {
      e.x = ax;
      e.z = az;
    }
    if (Math.abs(e.v) > 4) evenements.push({ type: "choc" });
    e.v *= 0.6;
    // Comme contre un mur : le nez pivote vers la terre la plus proche de
    // son cap, pour longer le rivage au lieu de rester collé face à l'eau.
    if (e.v >= 0 && !freine) {
      const vers = versLaTerre(e.x, e.z, e.dir);
      if (vers !== null) {
        e.cap = angle(e.dir + angle(vers - e.dir) * Math.min(1, 6 * dt));
        e.dir = e.cap;
        e.v = Math.max(e.v, 1.5);
      }
    }
  }
  const sol = hauteurSol(e.x, e.z);
  for (const o of obstacles) {
    if (e.enLair && e.y - sol > (o.h ?? 99)) continue; // assez haut : on survole
    const touche = dedansObstacle(o, e.x, e.z, m.rayon);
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

  ejection(e, ax, az, evenements);
  crete(e, ax, az);
  if (!e.enLair) quartDeTube(e, evenements);
  e.rampe = 0;
  if (!e.enLair) tremplin(e, tremplins, evenements, dt);

  // ⤴ : un petit saut ; en l'air, une vrille de plus à chaque appui.
  if (entrees.saut) {
    if (!e.enLair) decoller(e, SAUT * m.saut, evenements, "saut");
    else {
      e.figures.cibleVrille += 1;
      evenements.push({ type: "figure", figure: "vrille" });
    }
  }

  // En l'air, arrivé par le côté d'un tremplin, bien plus bas que lui : il fait mur.
  if (e.enLair) {
    const t = tremplinEnLair(e, tremplins, hauteurSol(e.x, e.z), { x: ax, z: az });
    if (t?.mur) repousser(e, t.mur, evenements);
  }
  const eau = surface(e.x, e.z) === null;
  // Sur le tremplin secret, on roule sur sa pente (`rampe` : sa hauteur ici).
  // En l'air, on peut retomber sur un tremplin (sa pente, son plateau).
  const ici = eau && e.enLair ? NIVEAU_MER : hauteurSol(e.x, e.z) + (e.enLair ? hauteurTremplins(e.x, e.z, tremplins) : e.rampe);
  if (e.enLair) {
    e.tAir += dt;
    e.vy -= GRAVITE * dt;
    e.y += e.vy * dt;
    // Pas de figure à l'image du décollage : le volant tenu en montant ne lance rien.
    if (s.enLair) tournerFigures(e.figures, entrees, dt);
    // Un sol qui monte plus vite que soi (un talus abordé en l'air) soulève
    // la voiture sans la poser : jamais à travers. On se pose en retombant.
    if (e.y < ici && e.vy >= 0 && !eau) e.y = ici;
    if (e.y <= ici && e.vy < 0) {
      // Dans l'eau : plouf, et l'on repart du garage.
      if (eau) return { etat: repartir(e, maison(e)), evenements: [...evenements, { type: "plouf" }] };
      atterrir(e, ici, evenements, gainPente(e, e.vy, (x, z) => hauteurSol(x, z) + hauteurTremplins(x, z, tremplins)));
      e.rampe = ici - hauteurSol(e.x, e.z); // posée sur un tremplin : on est dessus
    }
  } else {
    // Au sol, on suit le terrain ; si le sol se dérobe sous une voiture qui
    // monte (la crête d'un talus), elle décolle — sauf en plongeant vers la
    // piste : on redescend collé à la pente, comme dans une cuvette.
    // Le sol « tombe » quand sa vitesse verticale chute plus vite que la
    // pesanteur ne le permet (un peu de marge : les petites ondulations
    // ne font pas sauter).
    const vy = e.vy ?? 0;
    const balistique = e.y + vy * dt - (GRAVITE * dt * dt) / 2;
    const vSol = (ici - e.y) / dt;
    // Le pont est une route : on reste collé à son arc, même au boost.
    if (vy > 2 && vy - vSol > GRAVITE * dt * 1.3 && ici < balistique && !versLaPiste(e) && !retenue(e) && !surLePont(e.x, e.z).dedans) {
      e.y = balistique;
      const surPiste = !surIleCircuit(e.x, e.z, -12) || surLaPiste(e.x, e.z).distance < BERME.debut;
      decoller(e, Math.min(vy, surPiste ? ENVOL_COLLINE : ENVOL_MAX), evenements, "envol");
    } else if ((s.rampe ?? 0) > 0.25 && ici < balistique - 0.05) {
      // Sorti d'un tremplin par son bord (ou passé sa crête doucement) : on
      // tombe, au lieu de se retrouver d'un coup au sol.
      e.y = balistique;
      tomber(e, evenements);
      e.vy = Math.min(0, vy) - GRAVITE * dt;
    } else {
      e.vy = Math.max(-30, Math.min(30, (ici - e.y) / dt));
      e.y = ici;
    }
  }

  e.sol = surface(e.x, e.z) ?? e.sol;
  if (!e.enLair) secrets(e, evenements);
  const suivi = suivreTour(e.tour, e.x, e.z, t);
  e.tour = suivi.tour;
  evenements.push(...suivi.evenements);
  return { etat: e, evenements };
}

// L'île secrète : y poser les roues la fait découvrir ; la cascade cache un
// tunnel sous la mer qui ressort par la porte près de la brèche, fermée tant
// qu'on ne l'a pas pris depuis la cascade. Le tunnel est instantané (l'écran
// fait un fondu) ; on en sort lancé.
const TUNNEL = { rayon: 2.2, sortie: 9 };
function secrets(e, evenements) {
  e.secret ??= { decouverte: false, tunnel: false };
  if (!e.secret.decouverte && surIleSecrete(e.x, e.z)) {
    e.secret = { ...e.secret, decouverte: true };
    evenements.push({ type: "decouverte" });
  }
  // Entrer dans le hangar de l'aérodrome (une fois par passage) : c'est là
  // qu'on prend l'avion, s'il est acheté.
  const auHangar = hangarSecret().dedans(e.x, e.z);
  if (auHangar && !e.auHangar) evenements.push({ type: "hangar" });
  e.auHangar = auHangar;
  const { bouche, porte } = ileSecrete();
  const entre = (lieu) => Math.hypot(e.x - lieu.x, e.z - lieu.z) < TUNNEL.rayon
    && e.v > 0.5 && Math.sin(e.dir) * (lieu.x - e.x) + Math.cos(e.dir) * (lieu.z - e.z) > 0;
  let arrivee = null;
  if (entre(bouche)) arrivee = { ...porte.sortie, vers: "circuit" };
  else if (e.secret.tunnel && entre(porte)) arrivee = { ...bouche.sortie, vers: "secrete" };
  if (!arrivee) return;
  const premier = !e.secret.tunnel;
  e.secret = { ...e.secret, tunnel: true };
  Object.assign(e, { x: arrivee.x, z: arrivee.z, cap: arrivee.cap, dir: arrivee.cap, v: Math.max(e.v, TUNNEL.sortie), glisse: 0, vy: 0 });
  e.y = hauteurSol(e.x, e.z);
  e.sol = surface(e.x, e.z) ?? e.sol;
  e.tour = { ...e.tour, depart: null, indice: null, sens: 0, attendue: null };
  evenements.push({ type: "tunnel", vers: arrivee.vers, premier });
}

// Sur un tremplin, assez dans l'axe : on décolle d'autant plus haut qu'on va
// vite. Par le côté, il repousse comme un mur.
function tremplin(e, tremplins, evenements, dt) {
  const sous = tremplinSous(e, tremplins);
  if (!sous) return;
  const { tremplin: b, u, ax, az } = sous;
  if (b.secret) {
    // Le tremplin secret : dans son sens, on le monte droit vers l'île, et
    // l'on décolle de la lèvre, de toute sa hauteur.
    const dansLeSens = Math.sin(e.dir) * ax + Math.cos(e.dir) * az;
    if (dansLeSens > 0.5 && e.v > 3) {
      e.cap = e.dir = b.rot;
      const k = Math.max(0, Math.min(1, (u + b.longueur / 2) / b.longueur));
      if (u + e.v * dt >= b.longueur / 2) {
        e.y = hauteurSol(e.x, e.z) + b.hauteur;
        decoller(e, ELAN_SECRET * e.v, evenements, "secret");
      } else e.rampe = b.hauteur * k;
      return;
    }
  } else {
    // Le tremplin de sortie : pris dans son sens, il dévie vers la mer, assez
    // haut pour passer le talus. À contresens, c'est un tremplin comme un autre.
    const dansLeSens = Math.sin(e.dir) * ax + Math.cos(e.dir) * az;
    if (b.sortie && dansLeSens > 0.5 && e.v > 3 && e.y - hauteurSol(e.x, e.z) < 0.5) {
      e.cap = e.dir = b.rot;
      e.versLaMer = true; // en l'air, ce saut-là passe la crête : éjection
      decoller(e, 16 + e.v * 0.2, evenements, "sortie");
      return;
    }
    // On monte la pente et l'on décolle de la crête, d'autant plus haut qu'on va vite.
    const sol = hauteurSol(e.x, e.z);
    const r = surTremplin(e, sous, e.y - sol, dt, 3);
    if (r?.decolle) {
      e.y = sol + b.hauteur;
      decoller(e, (b.mega ? 5 + e.v * 0.42 : 3 + e.v * 0.3) * engin(e).saut, evenements, b.mega ? "mega" : "bosse");
      return;
    }
    if (r) {
      e.rampe = r.rampe;
      return;
    }
  }
  repousser(e, sous, evenements);
}

// Par le côté, un tremplin fait mur : repoussé sur le côté le plus proche.
// Le tremplin secret a aussi un dos (sa lèvre, à pic) : arrivé par là, on est
// repoussé en arrière, pas projeté sur un côté.
function repousser(e, { tremplin: b, u, w, ax, az }, evenements) {
  const parLeDos = b.secret && b.longueur / 2 - u < b.largeur / 2 - Math.abs(w);
  let nx = Math.sign(w || 1) * az, nz = -Math.sign(w || 1) * ax;
  if (parLeDos) {
    const fin = b.longueur / 2 + engin(e).rayon;
    e.x = b.x + fin * ax + w * az;
    e.z = b.z + fin * az - w * ax;
    nx = ax;
    nz = az;
  } else {
    const sortie = Math.sign(w || 1) * (b.largeur / 2 + engin(e).rayon);
    e.x = b.x + u * ax + sortie * az;
    e.z = b.z + u * az - sortie * ax;
  }
  e.dir ??= e.cap;
  const cap = e.cap;
  e.cap = e.dir; // on glisse selon le mouvement, pas le nez
  glisser(e, nx, nz, evenements);
  e.dir = e.cap;
  if (e.enLair) e.cap = cap;
}

// La pente (les talus, le pont) : la pesanteur tire vers le bas de la pente.
// Elle change la vitesse et la direction du mouvement, pas le nez : sur un
// talus, la voiture glisse doucement vers la piste en gardant son cap.
function pesanteur(e, dt, sens) {
  const { gx, gz } = penteSol(e.x, e.z);
  const s2 = gx * gx + gz * gz;
  if (s2 < 1e-4) return;
  longerTalus(e, dt, sens, gx, gz, Math.sqrt(s2));
  const k = (GRAVITE / Math.sqrt(1 + s2)) * dt;
  if (e.v < 0) {
    e.v -= (gx * Math.sin(e.cap) + gz * Math.cos(e.cap)) * k;
    return;
  }
  const vx = Math.sin(e.dir) * e.v - gx * k;
  const vz = Math.cos(e.dir) * e.v - gz * k;
  const v = Math.hypot(vx, vz);
  if (v < 0.05) {
    e.v = 0;
    return;
  }
  const dir = Math.atan2(vx, vz);
  if (Math.cos(dir - e.cap) >= 0) {
    e.dir = dir;
    e.v = v;
  } else {
    e.dir = angle(dir + Math.PI); // elle redescend en marche arrière
    e.v = -v;
  }
  // Haut sur un talus et lancée : la caisse frotte (étincelles).
  e.frotte = s2 > 0.8 && e.v > 10;
}

function longerTalus(e, dt, sens, gx, gz, pente) {
  if (e.v < 3 || !surIleCircuit(e.x, e.z, -12)) return;
  const d = surLaPiste(e.x, e.z).distance;
  // Seulement sur la face d'un talus : dans un virage relevé, on tourne librement.
  if (d > BERME.sommet || d < BERME.debut - 0.2) return; // le dos du talus : on le franchit
  // Braquer vers le haut de la pente : on laisse faire.
  if (sens * (-gx * Math.cos(e.cap) + gz * Math.sin(e.cap)) > 0) return;
  // Le long du talus : perpendiculaire à la pente, du côté où pointe le nez.
  let longe = Math.atan2(gz, -gx);
  if (Math.cos(longe - e.cap) < 0) longe = angle(longe + Math.PI);
  const k = Math.min(1, LONGER * pente * dt);
  e.cap = angle(e.cap + angle(longe - e.cap) * k);
  e.dir = angle(e.dir + angle(longe - e.dir) * k);
}

// Sur un talus, en roulant vers le milieu de la piste ?
function versLaPiste(e) {
  if (!surIleCircuit(e.x, e.z, -12)) return false;
  const pts = piste();
  const p = surLaPiste(e.x, e.z, pts);
  if (p.distance > BERME.fin || p.distance < PISTE.largeur / 2) return false;
  const c = pts[p.indice];
  return (Math.sin(e.dir) * (c.x - e.x) + Math.cos(e.dir) * (c.z - e.z)) / p.distance > 0.3;
}

// Franchir la crête d'un talus vers l'extérieur, depuis la piste : où, à
// quelle distance du milieu, et à quelle vitesse vers l'extérieur.
const BORD_CRETE = BERME.debut + BERME.pente; // le haut de la face
function franchit(e, ax, az) {
  if (e.parachute || !surIleCircuit(e.x, e.z, -12)) return null;
  const pts = piste();
  const avant = surLaPiste(ax, az, pts).distance;
  if (avant >= BORD_CRETE || avant < BERME.debut - 1) return null;
  const p = surLaPiste(e.x, e.z, pts);
  if (p.distance < BORD_CRETE || ouvertureBerme(e.x, e.z) < 0.5) return null;
  const c = pts[p.indice];
  const nx = (e.x - c.x) / (p.distance || 1);
  const nz = (e.z - c.z) / (p.distance || 1);
  const sortant = Math.sin(e.dir) * nx + Math.cos(e.dir) * nz;
  return { distance: p.distance, nx, nz, sortant };
}

// Passer la crête vers l'extérieur de l'arène, vite : éjection. Il faut
// foncer vers l'extérieur (longer le talus à fond n'éjecte pas), au sol comme
// en l'air ; le tremplin rouge, lui, envoie toujours par-dessus.
function ejection(e, ax, az, evenements) {
  if (e.v < VITESSE_EJECTION) return;
  const f = franchit(e, ax, az);
  if (!f) return;
  const vite = e.enLair && e.versLaMer ? f.sortant > 0.2 : f.sortant * e.v >= VITESSE_EJECTION;
  if (!vite) return;
  e.parachute = nouveauParachute({ x: e.x, y: e.y, z: e.z, cap: e.dir, v: e.v });
  e.tour = { ...e.tour, depart: null, indice: null, sens: 0, attendue: null };
  evenements.push({ type: "ejection" });
}

// Sinon, la crête retient comme un mur : on reste dans l'arène, on garde la
// vitesse le long du talus et on perd celle vers l'extérieur.
function crete(e, ax, az) {
  if (e.parachute) return;
  const f = franchit(e, ax, az);
  if (!f) return;
  const recul = f.distance - (BORD_CRETE - 0.08);
  e.x -= f.nx * recul;
  e.z -= f.nz * recul;
  let vx = Math.sin(e.dir) * e.v;
  let vz = Math.cos(e.dir) * e.v;
  const dehors = vx * f.nx + vz * f.nz;
  if (dehors > 0) {
    vx -= dehors * f.nx;
    vz -= dehors * f.nz;
    const v = Math.hypot(vx, vz);
    if (v > 0.5) {
      const dir = Math.atan2(vx, vz);
      e.dir = Math.cos(dir - e.dir) >= 0 || e.v < 0 ? dir : angle(dir + Math.PI);
      e.cap = angle(e.cap + angle(e.dir - e.cap) * 0.5);
      e.v = Math.sign(e.v) * v;
    } else e.v = 0;
  }
  // En l'air, on garde sa vitesse vers le haut : on monte le long du mur.
}

// Tout en haut de la face, en montant vite (mais pas assez pour l'éjection) :
// on décolle à la verticale, la vitesse vers l'extérieur part en hauteur ; on
// garde celle le long du talus.
function quartDeTube(e, evenements) {
  if (e.parachute || (e.vy ?? 0) < AIR_TALUS.seuil || !surIleCircuit(e.x, e.z, -12)) return;
  const pts = piste();
  const p = surLaPiste(e.x, e.z, pts);
  if (p.distance < BORD_CRETE - AIR_TALUS.haut || p.distance > BORD_CRETE || ouvertureBerme(e.x, e.z) < 0.5) return;
  const c = pts[p.indice];
  const nx = (e.x - c.x) / (p.distance || 1);
  const nz = (e.z - c.z) / (p.distance || 1);
  let vx = Math.sin(e.dir) * e.v;
  let vz = Math.cos(e.dir) * e.v;
  const dehors = vx * nx + vz * nz;
  if (dehors <= 0.5 || dehors >= VITESSE_EJECTION) return;
  vx -= dehors * nx;
  vz -= dehors * nz;
  const v = Math.hypot(vx, vz);
  if (v > 0.5) {
    e.dir = Math.atan2(vx, vz);
    e.v = v;
  } else e.v = 0;
  e.y = Math.max(e.y, hauteurSol(e.x, e.z)); // depuis la face, pas dessous
  decoller(e, Math.min(AIR_TALUS.max, e.vy + dehors * AIR_TALUS.elan), evenements, "envol");
}

// Sur la face d'un talus, côté piste, en montant vers la crête sans la
// vitesse d'éjection : la crête retient, pas d'envol.
function retenue(e) {
  if (!surIleCircuit(e.x, e.z, -12)) return false;
  const pts = piste();
  const p = surLaPiste(e.x, e.z, pts);
  if (p.distance < BERME.debut || p.distance > BORD_CRETE || ouvertureBerme(e.x, e.z) < 0.5) return false;
  const c = pts[p.indice];
  const sortant = (Math.sin(e.dir) * (e.x - c.x) + Math.cos(e.dir) * (e.z - c.z)) / (p.distance || 1);
  // Retenu contre la crête, la vitesse vers l'extérieur est nulle : toujours retenue.
  return sortant > -0.25 && sortant * e.v < VITESSE_EJECTION;
}

// Retomber : on garde sa vitesse, figure finie ou non ; une figure pas finie
// ne donne simplement pas de turbo, une figure réussie le lance.
function atterrir(e, sol, evenements, gain = 0) {
  const { duree, tours, rate, total } = bilanAtterrissage(e, TOLERANCE);
  e.y = sol;
  e.versLaMer = false;
  const combo = compterCombo(e, total, rate);
  if (rate) {
    evenements.push({ type: "rate", duree });
    return;
  }
  // Une réception propre après un vrai saut remplit un peu la jauge de boost.
  if (duree >= RECEPTION.duree) e.reserve = Math.min(1, (e.reserve ?? 1) + RECEPTION.jauge);
  // Posée pile dans une pente qui descend : la chute devient de la vitesse.
  const pente = gain > 0.5;
  if (pente) e.v += gain;
  e.sauts += 1;
  const record = duree > e.record;
  if (record) e.record = duree;
  const recordFigures = total > 0 && total > e.recordFigures;
  if (recordFigures) e.recordFigures = total;
  const points = pointsSaut(tours, duree, combo, pente);
  const recordPoints = points > 0 && points > (e.recordPoints ?? 0);
  if (recordPoints) e.recordPoints = points;
  evenements.push({ type: "atterrissage", duree, tours, total, record, recordFigures, combo, points, recordPoints, pente });
  if (total > 0) {
    // Le turbo dure plus longtemps à chaque figure du combo.
    e.turbo = TURBO.duree * Math.min(2, total) * (1 + 0.25 * Math.min(4, combo - 1));
    e.reserve = Math.min(1, (e.reserve ?? 1) + 0.35 * total); // et de quoi booster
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

// Après une conduite : ce qu'on a appris de l'île secrète. Renvoie le nouvel
// état, ou null si rien ne change (on n'oublie jamais une découverte).
export function noterSecret(etat, secret, validerJeux) {
  const jeux = validerJeux(etat?.jeux);
  const avant = jeux.secret;
  const apres = { decouverte: avant.decouverte || !!secret?.decouverte, tunnel: avant.tunnel || !!secret?.tunnel };
  if (apres.decouverte === avant.decouverte && apres.tunnel === avant.tunnel) return null;
  return { ...etat, jeux: { ...jeux, secret: apres } };
}

export { PONT };
