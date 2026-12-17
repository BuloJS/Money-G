import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ILE_CIRCUIT, PISTE, PONT, contourCircuit, hauteurPont, jonction, longueurPiste, hauteurSol, piste, surLaPiste, surLePont, surface, chemins, EMPLACEMENTS,
  capPiste, routeAcces, VERSION_PISTE, BERME, RELIEF, SECRET, ileSecrete, surIleSecrete, surIleCircuit, ouvertureBerme, profilBerme, versIleSecrete, TREMPLIN_SECRET,
} from "../src/core/geographie.js";
import { nouveauParachute } from "../src/core/parachute.js";
import { courbure, decorCircuit } from "../src/core/decorCircuit.js";
import { dedansObstacle } from "../src/core/monture.js";
import { BONUS_BOOST, DEPART_GARAGE, SORTIE_TROU, TURBO, VITESSES, chrono, noterCircuit, noterSecret, nouvelleVoiture, nouveauTour, pasVoiture, suivreTour } from "../src/core/voiture.js";
import { validerJeux } from "../src/core/jetski.js";

// Pied au plancher, volant lâché (l'accélérateur se tient, comme ↑ ou Z).
const plancher = { gauche: false, droite: false, frein: false, saut: false, gaz: true };
const rien = { ...plancher, gaz: false };
const DT = 1 / 60;

// Sur la longue ligne droite du départ, lancée à v, sans tremplin devant.
function surLaDroite(v) {
  const i = 5;
  const p = piste()[i];
  return { ...nouvelleVoiture({ x: p.x, z: p.z, cap: capPiste(i) }), v, sol: "piste" };
}

function conduire(s, entrees, secondes, t0 = 0, obstacles = [], tremplins) {
  const evenements = [];
  let t = t0;
  for (let i = 0; i < Math.round(secondes / DT); i++) {
    t += DT;
    const r = pasVoiture(s, typeof entrees === "function" ? entrees(i, s) : entrees, DT, t, obstacles, tremplins);
    s = r.etat;
    evenements.push(...r.evenements);
  }
  return { s, evenements, t };
}

test("géographie : le pont relie l'herbe du village à celle du circuit, en arc", () => {
  assert.equal(surface(PONT.x0, PONT.z0), "route");
  assert.equal(surface(PONT.x1, PONT.z1), "route");
  const milieu = { x: (PONT.x0 + PONT.x1) / 2, z: (PONT.z0 + PONT.z1) / 2 };
  assert.ok(surLePont(milieu.x, milieu.z).dedans);
  assert.ok(hauteurSol(milieu.x, milieu.z) > 2, "assez haut pour un jet ski");
  assert.ok(hauteurPont(0) < 0.2 && hauteurPont(1) < 0.2);
  // À côté du pont, au milieu : de l'eau.
  assert.equal(surface(milieu.x + 4, milieu.z - 4), null);
});

test("pont : on passe du village au circuit sans à-coup ni décollage, même au boost", () => {
  const dx = (PONT.x1 - PONT.x0) / PONT.longueur;
  const dz = (PONT.z1 - PONT.z0) / PONT.longueur;
  for (const v of [VITESSES.route, VITESSES.route + BONUS_BOOST]) {
    let s = { ...nouvelleVoiture({ x: PONT.x0 - dx * 8, z: PONT.z0 - dz * 8, cap: PONT.cap }), v, sol: "route" };
    let vyAvant = 0;
    let dvAvant = 0;
    let sursaut = 0;
    for (let i = 0; surLePont(s.x, s.z).u < 1.05; i++) {
      assert.ok(i < 600);
      const r = pasVoiture(s, { ...plancher, boost: v > VITESSES.route }, DT, i * DT);
      s = r.etat;
      assert.ok(!s.enLair, `pas de décollage sur le pont à ${v} m/s`);
      // Un à-coup : l'accélération verticale qui change d'un coup (une marche, une cassure de pente).
      const dv = s.vy - vyAvant;
      if (i > 0) sursaut = Math.max(sursaut, Math.abs(dv - dvAvant));
      dvAvant = dv;
      vyAvant = s.vy;
    }
    assert.ok(sursaut < 0.25, `à-coup de ${sursaut.toFixed(2)} m/s en une image`);
    assert.ok(surLePont(s.x, s.z).u > 1, "de l'autre côté");
  }
});

test("géographie : une longue piste sur l'île du circuit, départ côté pont", () => {
  const pts = piste();
  const n = pts.length;
  assert.ok(longueurPiste() > 450, `longueur ${longueurPiste()} m`);
  for (const p of pts) {
    const r = Math.hypot(p.x - ILE_CIRCUIT.x, p.z - ILE_CIRCUIT.z);
    const bord = ILE_CIRCUIT.rayon * contourCircuit(Math.atan2(p.z - ILE_CIRCUIT.z, p.x - ILE_CIRCUIT.x));
    assert.ok(r < bord - PISTE.largeur / 2 - 2, `point à ${r.toFixed(1)} m du centre, herbe jusqu'à ${bord.toFixed(1)}`);
  }
  // Points régulièrement espacés.
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(pts[(i + 1) % n].x - pts[i].x, pts[(i + 1) % n].z - pts[i].z);
    assert.ok(Math.abs(d - PISTE.pas) < 0.1, `écart ${d} au point ${i}`);
  }
  // Deux portions qui ne se suivent pas ne se touchent pas (de l'herbe entre elles).
  for (let i = 0; i < n; i += 2) {
    for (let k = i + 1; k < n; k += 2) {
      if (Math.min(k - i, n - k + i) * PISTE.pas < 20) continue;
      const d = Math.hypot(pts[i].x - pts[k].x, pts[i].z - pts[k].z);
      assert.ok(d > PISTE.largeur + 3, `portions ${i} et ${k} à ${d.toFixed(1)} m`);
    }
  }
  // Pas de virage plus serré que 4,5 m de rayon.
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 4) % n];
    const b = pts[i];
    const c = pts[(i + 4) % n];
    const croix = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
    const r = (Math.hypot(b.x - a.x, b.z - a.z) * Math.hypot(c.x - b.x, c.z - b.z) * Math.hypot(c.x - a.x, c.z - a.z)) / (2 * croix || 1e-9);
    assert.ok(r > 4.5, `rayon ${r.toFixed(1)} m au point ${i}`);
  }
  // La route d'accès part du pont et rejoint la ligne droite un peu avant la ligne.
  const j = jonction();
  assert.ok(n - j > 5 && n - j < 15, `jonction à ${n - j} points de la ligne`);
  const d0 = Math.hypot(pts[0].x - PONT.x1, pts[0].z - PONT.z1);
  assert.ok(d0 < 22, `départ à ${d0.toFixed(1)} m du pont`);
  assert.equal(surface((PONT.x1 + pts[j].x) / 2, (PONT.z1 + pts[j].z) / 2), "route");
  assert.equal(surface(pts[10].x, pts[10].z), "piste");
  assert.equal(surLaPiste(pts[30].x, pts[30].z).indice, 30);
});

test("géographie : chemins du village élargis, et la place", () => {
  assert.ok(chemins().every((c) => c.largeur >= 2));
  const m = EMPLACEMENTS.mairie;
  assert.equal(surface(m.x / 2, m.z / 2), "route");
  assert.equal(surface(0, 0), "route");
  assert.equal(surface(5, -12), "herbe");
});

test("voiture : elle part du garage sur la route et prend sa vitesse de route", () => {
  const s0 = nouvelleVoiture();
  assert.equal(s0.sol, "route");
  const { s } = conduire(s0, plancher, 0.9);
  assert.ok(s.z < DEPART_GARAGE.z - 2, "vers le nord");
  assert.equal(s.sol, "route");
  assert.ok(s.v > 5, `v = ${s.v}`);
  // Sur l'herbe, on ne ralentit pas.
  const herbe = conduire({ ...nouvelleVoiture({ x: 5, z: -12, cap: Math.PI / 2 }), v: 12 }, plancher, 0.3).s;
  assert.equal(herbe.sol, "herbe");
  assert.ok(herbe.v > 12);
});

test("voiture : freiner arrête puis recule ; elle ne tourne pas à l'arrêt", () => {
  const s0 = { ...nouvelleVoiture(), v: 10 };
  const { s } = conduire(s0, { ...plancher, frein: true }, 0.8);
  assert.ok(s.v <= 0);
  const recul = conduire(s, { ...plancher, frein: true }, 1.5).s;
  assert.ok(recul.v < -2);
  const arret = { ...nouvelleVoiture(), v: 0 };
  const r = pasVoiture(arret, { ...plancher, gauche: true }, DT, 0);
  assert.ok(Math.abs(Math.sin(r.etat.cap - arret.cap)) < 0.01);
});

test("voiture : ⤴ la fait sauter, et elle retombe sur ses roues", () => {
  // Sur le chemin du ponton, vers le sud.
  const s0 = surLaDroite(VITESSES.piste);
  const { s, evenements } = conduire(s0, (i) => ({ ...plancher, saut: i === 0 }), 1.2, 0, [], []);
  assert.equal(evenements[0].type, "saut");
  const a = evenements.find((e) => e.type === "atterrissage");
  assert.ok(a && a.duree > 0.5 && a.duree < 0.8, `saut de ${a?.duree} s`);
  assert.equal(s.enLair, false);
  assert.equal(s.sauts, 1);
  assert.equal(s.turbo, 0, "pas de figure, pas de turbo");
});

test("voiture : une figure réussie lance le turbo, une figure pas finie fait caler", () => {
  const s0 = surLaDroite(VITESSES.piste);
  // Un saut, puis deux appuis en l'air : une vrille... et une seconde pas finie.
  const reussi = conduire(s0, (i) => ({ ...plancher, saut: i === 0 || i === 2 }), 0.66, 0, [], []);
  const a = reussi.evenements.find((e) => e.type === "atterrissage");
  assert.equal(a?.tours.vrille, 1);
  assert.ok(reussi.evenements.some((e) => e.type === "turbo"));
  assert.ok(reussi.s.turbo > 0);
  const apres = conduire(reussi.s, plancher, 0.5, 1, [], []).s;
  assert.ok(apres.v > VITESSES.piste, `le turbo pousse au-delà de la pointe (${apres.v.toFixed(1)})`);
  // Un salto lancé trop tard : il n'a pas le temps de finir son tour.
  const rate = conduire(s0, (i) => ({ ...plancher, saut: i === 0, frein: i >= 20 && i < 50 }), 0.9, 0, [], []);
  assert.ok(rate.evenements.some((e) => e.type === "rate"));
  const avant = conduire(s0, (i) => ({ ...plancher, saut: i === 0, frein: i >= 20 && i < 50 }), 0.85, 0, [], []).s;
  assert.ok(rate.s.v > avant.v - 0.6, `une figure ratée ne ralentit pas (${avant.v.toFixed(1)} → ${rate.s.v.toFixed(1)})`);
  assert.equal(rate.s.turbo, 0, "mais pas de turbo");
  assert.ok(TURBO.bonus > 0);
});

test("voiture : elle ne roule pas dans l'eau", () => {
  // Au milieu du pont, on braque vers le bord : on reste sur le tablier.
  const p = { x: (PONT.x0 + PONT.x1) / 2, z: (PONT.z0 + PONT.z1) / 2 };
  const s0 = { ...nouvelleVoiture({ x: p.x, z: p.z, cap: PONT.cap + Math.PI / 2 }), v: 8 };
  const { s } = conduire(s0, plancher, 2);
  assert.ok(surface(s.x, s.z) !== null);
});

test("voiture : face à un mur, elle le longe au lieu de rester collée", () => {
  // Sur l'herbe du village, droit vers le sud, un mur en travers.
  const mur = { x: 6, z: 0, rot: 0, hx: 3, hz: 0.5, h: 99 };
  let s = { ...nouvelleVoiture({ x: 6.3, z: 6, cap: Math.PI }) };
  s = conduire(s, plancher, 2.6, 0, [mur]).s;
  assert.ok(Math.abs(s.x - 6) > 3.5, `elle a contourné le mur (x=${s.x.toFixed(1)})`);
  assert.ok(s.v > 3, "elle roule encore");
});

test("voiture : du garage au circuit par le pont, en suivant la route", () => {
  // Un pilote simple : vise le point suivant d'un trajet.
  // Par la route d'accès : la piste est fermée par des murs, sauf à la jonction.
  const trajet = [{ x: -5.4, z: -8.6 }, { x: PONT.x0, z: PONT.z0 }, { x: PONT.x1, z: PONT.z1 }, piste()[jonction()], piste()[0]];
  let k = 0;
  const pilote = (i, s) => {
    while (k < trajet.length - 1 && Math.hypot(trajet[k].x - s.x, trajet[k].z - s.z) < 2) k++;
    const voulu = Math.atan2(trajet[k].x - s.x, trajet[k].z - s.z);
    const d = Math.atan2(Math.sin(voulu - s.cap), Math.cos(voulu - s.cap));
    // Au carrefour de la piste, on lève le pied pour tourner.
    return { ...plancher, gaz: s.v < (k >= 3 ? 9 : 22), gauche: d > 0.05, droite: d < -0.05 };
  };
  const { s } = conduire(nouvelleVoiture(), pilote, 12);
  assert.ok(Math.hypot(s.x - ILE_CIRCUIT.x, s.z - ILE_CIRCUIT.z) < ILE_CIRCUIT.rayon, "arrivée sur l'île du circuit");
});

test("chrono : un tour compte après toutes les portes, dans l'ordre", () => {
  const pts = piste();
  let tour = nouveauTour();
  const evenements = [];
  const n = pts.length;
  // Deux tours complets dans le sens des indices, un point par 0,1 s.
  let t = 0;
  for (let i = n - 3; i < n - 3 + 2 * n + 6; i++) {
    const p = pts[((i % n) + n) % n];
    const r = suivreTour(tour, p.x, p.z, t, pts);
    tour = r.tour;
    evenements.push(...r.evenements);
    t += 0.1;
  }
  const tours = evenements.filter((e) => e.type === "tour");
  assert.equal(evenements[0].type, "depart");
  assert.equal(tours.length, 2);
  assert.ok(Math.abs(tours[0].duree - n * 0.1) < 0.01);
  assert.equal(tour.tours, 2);
});

test("chrono : couper la piste ne compte pas", () => {
  const pts = piste();
  let tour = nouveauTour();
  const evenements = [];
  // Départ, puis on saute directement de l'autre côté de la ligne.
  const n = pts.length;
  for (const i of [-2, -1, 0, 1, 2, 3, -3, -2, -1, 0, 1]) {
    const k = (i + n) % n;
    const r = suivreTour(tour, pts[k].x, pts[k].z, k, pts);
    tour = r.tour;
    evenements.push(...r.evenements);
  }
  assert.equal(evenements.filter((e) => e.type === "tour").length, 0);
});

test("chrono : affichage et record dans l'état du village", () => {
  assert.equal(chrono(23.44), "0:23,4");
  assert.equal(chrono(83.06), "1:23,1");
  const etat = { jeux: undefined };
  const e1 = noterCircuit(etat, { meilleur: 24.5, tours: 3 }, validerJeux);
  assert.deepEqual(e1.jeux.circuit, { tour: 24.5, tours: 3, piste: VERSION_PISTE });
  const e2 = noterCircuit(e1, { meilleur: 26, tours: 1 }, validerJeux);
  assert.deepEqual(e2.jeux.circuit, { tour: 24.5, tours: 4, piste: VERSION_PISTE });
  assert.equal(noterCircuit(e2, { meilleur: null, tours: 0 }, validerJeux), null);
});

test("chrono : un meilleur tour fait sur l'ancien tracé ne compte plus (les tours restent)", () => {
  const ancien = { jeux: { circuit: { tour: 12.5, tours: 6 } } };
  assert.deepEqual(validerJeux(ancien.jeux).circuit, { tour: 0, tours: 6, piste: VERSION_PISTE });
  const e = noterCircuit(ancien, { meilleur: 19.2, tours: 1 }, validerJeux);
  assert.deepEqual(e.jeux.circuit, { tour: 19.2, tours: 7, piste: VERSION_PISTE });
});

test("décor du circuit : plancher sur la piste ni sur la route d'accès, et de quoi meubler l'île", () => {
  const d = decorCircuit();
  const acces = routeAcces();
  assert.ok(d.arbres.length >= 100, `${d.arbres.length} arbres`);
  assert.ok(d.pneus.length >= 6, `${d.pneus.length} piles de pneus`);
  for (const o of d.obstacles) {
    for (const p of piste()) assert.equal(dedansObstacle(o, p.x, p.z, PISTE.largeur / 2), null, `obstacle sur la piste en ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`);
    for (let t = 0; t <= 1; t += 0.05) {
      const x = acces.x0 + (acces.x1 - acces.x0) * t;
      const z = acces.z0 + (acces.z1 - acces.z0) * t;
      assert.equal(dedansObstacle(o, x, z, acces.largeur / 2), null, "obstacle sur la route d'accès");
    }
  }
});

test("tremplins : sur les lignes droites, d'un côté de la piste, et on peut passer à côté", () => {
  const tremplins = decorCircuit().tremplins.filter((t) => !t.sortie && !t.secret);
  const pts = piste();
  assert.ok(tremplins.length >= 2); // et la colline du fond fait un saut naturel
  assert.equal(tremplins.filter((t) => t.mega).length, 1);
  for (const t of tremplins) {
    for (let k = -6; k <= 6; k++) assert.ok(courbure((t.indice + k + pts.length) % pts.length).rayon > 60, `tremplin en ligne droite (${t.indice})`);
    const p = surLaPiste(t.x, t.z);
    assert.ok(p.distance + t.largeur / 2 <= PISTE.largeur / 2, "sur le goudron");
    assert.ok(PISTE.largeur - t.largeur > 2.4, "la place de passer à côté");
  }
});

test("tremplins : y arriver lancé fait décoller, plus haut sur le grand", () => {
  const pts = piste();
  const vols = decorCircuit().tremplins.filter((t) => !t.sortie && !t.secret).map((t) => {
    const recul = 14;
    const cap = t.rot;
    const s0 = { ...nouvelleVoiture({ x: t.x - Math.sin(cap) * recul, z: t.z - Math.cos(cap) * recul, cap }), v: VITESSES.piste, sol: "piste" };
    const { evenements } = conduire(s0, plancher, 3);
    const a = evenements.find((e) => e.type === "atterrissage");
    assert.ok(evenements.some((e) => e.type === (t.mega ? "mega" : "bosse")), `décollage au tremplin ${t.indice}`);
    return { mega: t.mega, duree: a.duree };
  });
  const grand = vols.find((v) => v.mega).duree;
  for (const v of vols.filter((v) => !v.mega)) assert.ok(v.duree > 0.8 && v.duree < grand);
  assert.ok(grand >= 1.4, `grand saut de ${grand} s`);
  assert.ok(pts.length > 0);
});

// Une voiture lancée sur la piste au point i, tournée de `angle` vers
// l'extérieur (côté +normale).
function versTalus(i, angle, v) {
  const pts = piste();
  const c = capPiste(i);
  return { ...nouvelleVoiture({ x: pts[i].x, z: pts[i].z, cap: c + angle }), v, sol: "piste" };
}

test("talus : une pente qui se redresse, une crête, un dos ; effacés à la route d'accès", () => {
  assert.equal(profilBerme(BERME.debut - 0.1), 0);
  assert.ok(profilBerme(BERME.debut + BERME.pente * 0.3) < BERME.hauteur * 0.25, "doux au pied");
  assert.equal(profilBerme(BERME.sommet), BERME.hauteur);
  assert.equal(profilBerme(BERME.fin + 0.1), 0);
  const pts = piste();
  const j = jonction();
  const ouverts = pts.map((p, i) => i).filter((i) => {
    const c = capPiste(i);
    return [-1, 1].some((k) => ouvertureBerme(pts[i].x + Math.cos(c) * k * BERME.sommet, pts[i].z - Math.sin(c) * k * BERME.sommet) < 0.5);
  });
  // À la route d'accès, et le long de l'entonnoir secret (côté large).
  assert.ok(ouverts.length >= 3 && ouverts.length <= 40, `${ouverts.length} points ouverts`);
  for (const i of ouverts) assert.ok(Math.abs(i - j) <= 9 || (i >= SECRET.ouverture - 3 && i - SECRET.indice <= 12), `ouvert en ${i}`);
  // Le talus est bien dans le sol (la voiture y monte) et ne mord jamais la piste.
  const i = 400;
  const c = capPiste(i);
  const d = BERME.sommet;
  assert.ok(hauteurSol(pts[i].x + Math.cos(c) * d, pts[i].z - Math.sin(c) * d) > BERME.hauteur - 0.05);
  assert.equal(hauteurSol(pts[i].x, pts[i].z), 0);
});

test("talus : on y monte en biais, on glisse, et la pente ramène sur la piste", () => {
  for (const [angle, v] of [[0.35, 14], [0.5, 10], [-0.4, 14]]) {
    const { s, evenements } = conduire(versTalus(400, angle, v), (k, s) => ({ ...plancher, gauche: false, droite: false }), 3, 0, [], []);
    assert.ok(!evenements.some((e) => e.type === "ejection"), "pas d'éjection");
    assert.ok(surLaPiste(s.x, s.z).distance < BERME.sommet, `revenue côté piste (${surLaPiste(s.x, s.z).distance.toFixed(1)} m)`);
    assert.ok(s.v > 5, "elle roule encore");
  }
});

test("talus : passer la crête vers l'extérieur à toute vitesse, c'est l'éjection", () => {
  // Volant tenu vers le talus (sinon on le longe).
  const { evenements } = conduire(versTalus(400, 0.8, VITESSES.piste), { ...plancher, gauche: true, boost: true }, 1.5, 0, [], []);
  assert.ok(evenements.some((e) => e.type === "ejection"));
});

test("talus : un coup de volant vers le talus à fond ne suffit pas à éjecter (envol en haut)", () => {
  const brief = (i) => ({ ...plancher, gauche: i < 30 });
  const { evenements } = conduire(versTalus(400, 0.8, VITESSES.piste), brief, 2, 0, [], []);
  assert.ok(!evenements.some((e) => e.type === "ejection"));
});

test("talus : depuis l'intérieur de l'ovale, on remonte le talus et l'on revient sur la piste", () => {
  const pts = piste();
  const i = 400;
  const c = capPiste(i);
  // Au milieu de l'ovale, côté intérieur, face à la piste.
  const centre = { x: ILE_CIRCUIT.x, z: ILE_CIRCUIT.z };
  const k = Math.sign(Math.cos(c) * (centre.x - pts[i].x) - Math.sin(c) * (centre.z - pts[i].z));
  const d = BERME.fin + 12;
  const x = pts[i].x + Math.cos(c) * k * d;
  const z = pts[i].z - Math.sin(c) * k * d;
  const cap = Math.atan2(pts[i].x - x, pts[i].z - z);
  let s = nouvelleVoiture({ x, z, cap });
  // Le pilote fonce vers la piste, puis tourne pour la suivre.
  const pilote = (s) => {
    const p = surLaPiste(s.x, s.z);
    if (s.enLair || p.distance > BERME.debut + 1) return plancher;
    const d = Math.atan2(Math.sin(capPiste(p.indice) - s.cap), Math.cos(capPiste(p.indice) - s.cap));
    return { ...plancher, gauche: d > 0.1, droite: d < -0.1 };
  };
  const evenements = [];
  let surPiste = 0;
  for (let n = 0; n < 8 * 60 && surPiste < 60; n++) {
    const r = pasVoiture(s, pilote(s), DT, n * DT, [], []);
    s = r.etat;
    evenements.push(...r.evenements);
    surPiste = !s.enLair && s.sol === "piste" ? surPiste + 1 : 0;
  }
  assert.equal(surPiste, 60, "une seconde de suite sur la piste");
  assert.ok(!evenements.some((e) => e.type === "ejection"));
});

test("voiture : l'herbe ne ralentit pas", () => {
  const s0 = { ...nouvelleVoiture({ x: 6, z: 3, cap: 0.4 }), v: 0 };
  const s = conduire(s0, plancher, 0.1).s;
  assert.equal(s.sol, "herbe");
  assert.equal(VITESSES.herbe, VITESSES.piste);
});

test("boost : Maj tenue pousse au-delà de la pointe, vide la jauge, qui se remplit lâchée", () => {
  const pts = piste();
  const i = 560; // la ligne droite du départ
  const s0 = { ...nouvelleVoiture({ x: pts[i].x, z: pts[i].z, cap: capPiste(i) }), v: VITESSES.piste, sol: "piste" };
  const { s, evenements } = conduire(s0, { ...plancher, boost: true }, 1.2, 0, [], []);
  assert.ok(s.v > VITESSES.piste + 4, `boost : ${s.v.toFixed(1)}`);
  assert.equal(evenements.filter((e) => e.type === "boost").length, 1);
  assert.ok(s.reserve < 0.85 && s.reserve > 0.6, `la jauge tient 5 s (${s.reserve.toFixed(2)})`);
  const vide = conduire({ ...s, reserve: 0.2 }, { ...plancher, boost: true }, 1.1, 1.2, [], []).s;
  assert.equal(vide.reserve < 0.05 || !vide.booste, true, "la jauge se vide");
  // Le boost fini, accélérateur tenu, l'élan retombe lentement.
  const elan = conduire({ ...vide, v: VITESSES.piste + BONUS_BOOST, booste: false, reserve: 0 }, plancher, 1, 2.7, [], []).s;
  assert.ok(elan.v > VITESSES.piste + BONUS_BOOST * 0.75, `l'élan reste (${elan.v.toFixed(1)})`);
  const plein = conduire(vide, plancher, 3, 2.7, [], []).s;
  assert.ok(plein.reserve > vide.reserve + 0.6, "elle se remplit vite");
});

test("boost : en l'air, la jauge ne se vide pas (elle se recharge)", () => {
  const s0 = { ...nouvelleVoiture({ x: 5, z: -12, cap: Math.PI / 2 }), enLair: true, y: 20, vy: 0, v: 20, reserve: 0.5 };
  const { s } = conduire(s0, { ...plancher, boost: true }, 0.5, 0, [], []);
  assert.ok(s.reserve >= 0.5, `${s.reserve}`);
});

test("parachute : le tremplin de sortie éjecte par-dessus le mur ; posé sur l'île, la voiture revient", () => {
  const t = decorCircuit().tremplins.find((b) => b.sortie);
  const cap = capPiste(t.indice);
  const pts = piste();
  const i = (t.indice - 25 + pts.length) % pts.length;
  // On longe le bord de la piste côté tremplin, dans le sens de la course.
  const cote = Math.sign(Math.cos(cap) * (t.x - pts[t.indice].x) - Math.sin(cap) * (t.z - pts[t.indice].z));
  const x = pts[i].x + Math.cos(cap) * cote * 3.4;
  const z = pts[i].z - Math.sin(cap) * cote * 3.4;
  let s = { ...nouvelleVoiture({ x, z, cap }), v: VITESSES.piste, sol: "piste", tour: { ...nouveauTour(), meilleur: 23.5, tours: 4 } };
  const evenements = [];
  let haut = 0;
  for (let k = 0; k < 60 * 30 && !evenements.some((e) => e.type === "atterri"); k++) {
    const r = pasVoiture(s, plancher, DT, k * DT);
    s = r.etat;
    evenements.push(...r.evenements);
    if (s.parachute) haut = Math.max(haut, s.parachute.y);
  }
  const types = evenements.map((e) => e.type);
  assert.ok(types.includes("sortie") && types.includes("ejection") && types.includes("voile"), types.join(","));
  assert.ok(haut > 30, `monté à ${haut.toFixed(0)} m`);
  const a = evenements.find((e) => e.type === "atterri");
  assert.ok(a.duree > 8, `vol de ${a.duree} s`);
  assert.equal(s.parachute, null);
  assert.equal(s.tour.meilleur, 23.5, "le meilleur tour reste");
  if (a.ile) assert.ok(surface(s.x, s.z) !== null, "la voiture revient à côté");
  else assert.deepEqual([s.x, s.z], [DEPART_GARAGE.x, DEPART_GARAGE.z], "dans l'eau : retour au garage");
});

test("parachute : tomber dans l'eau ramène au garage", () => {
  const p = nouveauParachute({ x: ILE_CIRCUIT.x, y: 20, z: ILE_CIRCUIT.z + 90, cap: Math.PI / 2, v: 0 });
  let s = { ...nouvelleVoiture(), parachute: { ...p, ouvert: true, vy: -3 } };
  let atterri = null;
  for (let k = 0; k < 60 * 20 && !atterri; k++) {
    const r = pasVoiture(s, plancher, DT, k * DT);
    s = r.etat;
    atterri = r.evenements.find((e) => e.type === "atterri") ?? null;
  }
  assert.equal(atterri?.ile, null);
  assert.deepEqual([s.x, s.z], [DEPART_GARAGE.x, DEPART_GARAGE.z]);
});

test("voiture : sans accélérateur, elle ne part pas, et lâchée elle ralentit en roue libre", () => {
  const arret = conduire(nouvelleVoiture(), rien, 1).s;
  assert.equal(arret.v, 0);
  const s0 = surLaDroite(VITESSES.piste);
  const s = conduire(s0, rien, 1).s;
  assert.ok(s.v < VITESSES.piste - 2 && s.v > 0, `roue libre : ${s.v.toFixed(1)}`);
});

test("tremplins : on monte la pente et l'on décolle de la crête, à sa hauteur", () => {
  const t = decorCircuit().tremplins.find((b) => b.mega);
  const ax = Math.sin(t.rot);
  const az = Math.cos(t.rot);
  let s = { ...nouvelleVoiture({ x: t.x - ax * 10, z: t.z - az * 10, cap: t.rot }), v: VITESSES.piste, sol: "piste" };
  let monte = 0;
  for (let i = 0; i < 60; i++) {
    const r = pasVoiture(s, plancher, DT, i * DT);
    const envol = r.evenements.find((e) => e.type === "mega");
    s = r.etat;
    const u = (s.x - t.x) * ax + (s.z - t.z) * az;
    if (!envol && s.y - hauteurSol(s.x, s.z) > 0.3) monte += 1; // sur la pente, avant la crête
    if (envol) {
      assert.ok(Math.abs(u) < 1.6, `décolle près de la crête (u = ${u.toFixed(2)})`);
      assert.ok(s.y - hauteurSol(s.x, s.z) > t.hauteur - 0.2, "de toute la hauteur du tremplin");
      assert.ok(monte >= 3, `elle a roulé sur la pente (${monte} images)`);
      return;
    }
  }
  assert.fail("pas de décollage");
});

test("tremplins : au pas, on passe la bosse sans décoller ; par le côté, c'est un mur", () => {
  const t = decorCircuit().tremplins.find((b) => !b.mega && !b.sortie && !b.secret);
  const ax = Math.sin(t.rot);
  const az = Math.cos(t.rot);
  const lent = { ...nouvelleVoiture({ x: t.x - ax * 4, z: t.z - az * 4, cap: t.rot }), v: 2.5, sol: "piste" };
  let haut = 0;
  const { s, evenements } = conduire(lent, (i, e) => {
    haut = Math.max(haut, e.y - hauteurSol(e.x, e.z));
    return { ...rien, gaz: e.v < 2.5 };
  }, 4);
  assert.ok(!evenements.some((e) => e.type === "bosse"), "pas d'envol au pas");
  assert.ok(haut > t.hauteur - 0.1, `elle est montée dessus (${haut.toFixed(2)} m)`);
  assert.ok((s.x - t.x) * ax + (s.z - t.z) * az > t.longueur / 2, "et redescendue de l'autre côté");
  // Par le côté : on ne monte pas, on longe.
  const cote = { ...nouvelleVoiture({ x: t.x + az * 5, z: t.z - ax * 5, cap: t.rot - Math.PI / 2 }), v: 12, sol: "piste" };
  const apres = conduire(cote, plancher, 0.8);
  assert.ok(!apres.evenements.some((e) => e.type === "bosse"));
  assert.ok(apres.s.y - hauteurSol(apres.s.x, apres.s.z) < 0.3, "pas à travers ni dessus");
});

test("tremplins : braquer en montant sur un tremplin ne lance pas de tonneau", () => {
  const t = decorCircuit().tremplins[0];
  const cap = t.rot;
  const s0 = { ...nouvelleVoiture({ x: t.x - Math.sin(cap) * 6, z: t.z - Math.cos(cap) * 6, cap }), v: VITESSES.piste, sol: "piste" };
  // On tient la gauche jusqu'au décollage, puis on lâche.
  let enLair = false;
  const { evenements } = conduire(s0, (i, s) => ({ ...plancher, gauche: !(enLair ||= s.enLair) }), 2);
  const a = evenements.find((e) => e.type === "atterrissage");
  assert.equal(a?.tours.tonneau, 0);
});

test("tremplins : volant lâché, l'aimant cale la voiture sur un tremplin droit devant", () => {
  const t = decorCircuit().tremplins[0];
  const cap = t.rot;
  const decale = 1.6; // un peu à côté de l'axe
  const x = t.x - Math.sin(cap) * 18 + Math.cos(cap) * decale;
  const z = t.z - Math.cos(cap) * 18 - Math.sin(cap) * decale;
  const { evenements } = conduire({ ...nouvelleVoiture({ x, z, cap }), v: VITESSES.piste, sol: "piste" }, plancher, 1.2);
  assert.ok(evenements.some((e) => e.type === "bosse"));
});

test("voiture : sans toucher au volant, elle ne boucle pas le tour toute seule", () => {
  const pts = piste();
  const j = jonction();
  const { evenements } = conduire(nouvelleVoiture({ x: pts[j].x, z: pts[j].z, cap: capPiste(j) }), plancher, 30);
  assert.equal(evenements.filter((e) => e.type === "tour").length, 0);
});

test("voiture : un pilote simple boucle un tour en 18 à 32 s sans sortir de la piste", () => {
  const pts = piste();
  const n = pts.length;
  const j = jonction();
  const pilote = (i, s) => {
    const c = pts[(surLaPiste(s.x, s.z).indice + 8) % n];
    const voulu = Math.atan2(c.x - s.x, c.z - s.z);
    const d = Math.atan2(Math.sin(voulu - s.cap), Math.cos(voulu - s.cap));
    // En l'air, il lâche le volant (sinon il lance des tonneaux).
    return { ...plancher, gauche: !s.enLair && d > 0.1, droite: !s.enLair && d < -0.1 };
  };
  const { s, evenements } = conduire(nouvelleVoiture({ x: pts[j].x, z: pts[j].z, cap: capPiste(j) }), pilote, 45);
  const tours = evenements.filter((e) => e.type === "tour");
  assert.ok(tours.length >= 1, "au moins un tour");
  assert.ok(tours[0].duree > 18 && tours[0].duree < 32, `tour en ${tours[0].duree} s`);
  assert.equal(s.sol, "piste");
});

test("relief : les grandes courbes sont relevées vers l'extérieur, la ligne droite du départ reste plate", () => {
  const pts = piste();
  for (const i of [150, 490]) {
    const c = courbure(i, pts);
    const dehors = hauteurSol(pts[i].x + c.ext.x * 3.5, pts[i].z + c.ext.z * 3.5);
    const dedans = hauteurSol(pts[i].x - c.ext.x * 3.5, pts[i].z - c.ext.z * 3.5);
    assert.ok(dehors - dedans > 1.2, `virage ${i} : ${dehors.toFixed(2)} contre ${dedans.toFixed(2)}`);
  }
  for (const i of [600, 10]) assert.equal(hauteurSol(pts[i].x, pts[i].z), 0);
});

test("relief : la colline du fond fait décoller à fond, assez pour une vrille réussie", () => {
  const pts = piste();
  const i = RELIEF.colline.centre - 30;
  let s = { ...nouvelleVoiture({ x: pts[i].x, z: pts[i].z, cap: capPiste(i) }), v: VITESSES.piste, sol: "piste" };
  let enLair = 0;
  const evenements = [];
  for (let k = 0; k < 150; k++) {
    // On suit la piste (elle tourne un peu) ; ⤴ une fois en l'air : une vrille.
    const c = pts[(surLaPiste(s.x, s.z).indice + 8) % pts.length];
    const d = Math.atan2(Math.sin(Math.atan2(c.x - s.x, c.z - s.z) - s.cap), Math.cos(Math.atan2(c.x - s.x, c.z - s.z) - s.cap));
    const tourne = !s.enLair && Math.abs(d) > 0.05;
    const r = pasVoiture(s, { ...plancher, gauche: tourne && d > 0, droite: tourne && d < 0, saut: s.enLair && enLair === 3 }, DT, k * DT, [], []);
    s = r.etat;
    if (s.enLair) enLair++;
    evenements.push(...r.evenements);
  }
  const envol = evenements.find((e) => e.type === "envol");
  const atterri = evenements.find((e) => e.type === "atterrissage");
  assert.ok(envol, "décolle de la colline");
  assert.ok(atterri && atterri.duree > 0.6 && atterri.duree < 1.2, `en l'air ${atterri?.duree} s`);
  assert.ok(atterri.total >= 1, "la vrille est finie : turbo");
});

// ------------------------------------------------------------ île secrète --
function surLeChemin(v, t = 0) {
  const S = ileSecrete();
  const b = S.chemin;
  const l = Math.hypot(b.x1 - b.x0, b.z1 - b.z0);
  return { ...nouvelleVoiture({ x: b.x0 + ((b.x1 - b.x0) * t) / l, z: b.z0 + ((b.z1 - b.z0) * t) / l, cap: S.cap }), v, sol: "terre" };
}
function sauter(s, entrees) {
  const evenements = [];
  for (let k = 0; k < 400 && !evenements.some((e) => ["plouf", "atterrissage", "rate"].includes(e.type)); k++) {
    const r = pasVoiture(s, entrees, DT, k * DT);
    s = r.etat;
    evenements.push(...r.evenements);
  }
  return { s, types: evenements.map((e) => e.type) };
}

test("île secrète : à l'écart, sans pont, visible du circuit ; la brèche ouvre le talus extérieur", () => {
  const S = ileSecrete();
  assert.equal(surface(S.centre.x, S.centre.z), "herbe");
  assert.ok(!surIleCircuit(S.centre.x, S.centre.z, -20));
  // Entre les deux îles : de l'eau, en ligne droite depuis la lèvre du tremplin.
  const p = { x: S.levre.x + Math.sin(S.cap) * 12, z: S.levre.z + Math.cos(S.cap) * 12 };
  assert.equal(surface(p.x, p.z), null);
  const b = S.breche;
  assert.ok(ouvertureBerme((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2) < 0.1, "la brèche est ouverte");
  assert.equal(surface((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2), "terre");
});

test("île secrète : à fond, le tremplin y envoie (loin avec le boost) ; trop lent, plouf et retour au garage", () => {
  const lent = sauter(surLeChemin(16), { ...plancher, gaz: false });
  assert.ok(lent.types.includes("secret") && lent.types.includes("plouf"), lent.types.join(","));
  assert.ok(Math.hypot(lent.s.x - DEPART_GARAGE.x, lent.s.z - DEPART_GARAGE.z) < 0.01, "au garage");
  const fond = sauter(surLeChemin(VITESSES.terre), plancher);
  assert.ok(fond.types.includes("decouverte"), fond.types.join(","));
  assert.ok(surIleSecrete(fond.s.x, fond.s.z));
  const avec = sauter(surLeChemin(VITESSES.terre), { ...plancher, boost: true });
  assert.ok(avec.s.secret.decouverte);
  assert.ok(versIleSecrete(avec.s.x, avec.s.z).u > versIleSecrete(fond.s.x, fond.s.z).u + 8, "plus loin avec le boost");
});

test("île secrète : le tremplin se monte (on décolle de la lèvre, à sa hauteur)", () => {
  const S = ileSecrete();
  let s = surLeChemin(VITESSES.terre);
  let haut = 0;
  let decolle = null;
  for (let k = 0; k < 120 && !decolle; k++) {
    const r = pasVoiture(s, plancher, DT, k * DT);
    s = r.etat;
    if (!s.enLair) haut = Math.max(haut, s.y);
    if (r.evenements.some((e) => e.type === "secret")) decolle = s;
  }
  assert.ok(haut > TREMPLIN_SECRET.hauteur * 0.7, `monte la rampe (${haut.toFixed(2)} m)`);
  assert.ok(decolle && decolle.y >= TREMPLIN_SECRET.hauteur - 0.1);
  assert.ok(Math.hypot(decolle.x - S.levre.x, decolle.z - S.levre.z) < 1.5, "à la lèvre");
});

test("île secrète : depuis la ligne droite du fond, à fond, on glisse dans l'entonnoir et l'on atterrit sur l'île", () => {
  const S = ileSecrete();
  const pts = piste();
  const { obstacles, tremplins } = decorCircuit();
  const i0 = SECRET.ouverture - 8;
  let s = { ...nouvelleVoiture({ x: pts[i0].x, z: pts[i0].z, cap: capPiste(i0) }), v: VITESSES.piste };
  const types = [];
  for (let k = 0; k < 400 && !types.some((t) => ["plouf", "atterrissage", "rate", "ejection"].includes(t)); k++) {
    // On suit la piste, puis dès l'ouverture on vise le tremplin, en douceur.
    const p = surLaPiste(s.x, s.z);
    const vise = p.indice >= SECRET.ouverture ? Math.atan2(S.tremplin.x - s.x, S.tremplin.z - s.z) : capPiste(p.indice + 6);
    const ecart = Math.atan2(Math.sin(vise - s.cap), Math.cos(vise - s.cap));
    const r = pasVoiture(s, { ...plancher, gauche: ecart > 0.05, droite: ecart < -0.05 }, DT, k * DT, obstacles, tremplins);
    s = r.etat;
    types.push(...r.evenements.map((e) => e.type));
  }
  assert.ok(types.includes("secret"), types.join(","));
  assert.ok(types.includes("decouverte"), types.join(","));
  assert.ok(surIleSecrete(s.x, s.z));
});

test("île secrète : le tunnel de la cascade ressort près de la brèche, puis marche dans les deux sens", () => {
  const S = ileSecrete();
  // La porte est fermée tant qu'on n'a pas pris le tunnel.
  const devantPorte = (secret) => {
    const f = { x: Math.sin(S.porte.cap), z: Math.cos(S.porte.cap) };
    return { ...nouvelleVoiture({ x: S.porte.x + f.x * 4, z: S.porte.z + f.z * 4, cap: S.porte.cap + Math.PI }, secret), v: 6, sol: "herbe" };
  };
  let r = conduire(devantPorte({ decouverte: true }), plancher, 1.2);
  assert.ok(!r.evenements.some((e) => e.type === "tunnel"), "porte fermée");
  // Depuis la cascade : on entre, on ressort devant la porte, lancé.
  const c = S.bouche.sortie;
  const s0 = { ...nouvelleVoiture({ x: c.x, z: c.z, cap: c.cap + Math.PI }, { decouverte: true }), v: 6, sol: "herbe" };
  r = conduire(s0, plancher, 1.5);
  const t = r.evenements.find((e) => e.type === "tunnel");
  assert.ok(t && t.vers === "circuit" && t.premier, JSON.stringify(t));
  assert.ok(surIleCircuit(r.s.x, r.s.z) && r.s.secret.tunnel);
  // Ensuite la porte s'ouvre : on repart vers l'île.
  r = conduire(devantPorte({ decouverte: true, tunnel: true }), plancher, 1.2);
  const t2 = r.evenements.find((e) => e.type === "tunnel");
  assert.ok(t2 && t2.vers === "secrete" && !t2.premier);
  assert.ok(surIleSecrete(r.s.x, r.s.z));
});

test("île secrète : s'y poser en parachute la fait découvrir, la voiture revient à côté", () => {
  const S = ileSecrete();
  let s = { ...nouvelleVoiture(), parachute: { ...nouveauParachute({ x: S.centre.x - 20, y: 1, z: S.centre.z, cap: 0, v: 0 }), ouvert: true, vy: -3 } };
  const evenements = [];
  for (let k = 0; k < 120; k++) {
    const r = pasVoiture(s, rien, DT, k * DT, [], []);
    s = r.etat;
    evenements.push(...r.evenements);
  }
  const a = evenements.find((e) => e.type === "atterri");
  assert.equal(a?.ile, "secrete");
  assert.ok(evenements.some((e) => e.type === "decouverte"));
  assert.ok(!s.parachute && surIleSecrete(s.x, s.z));
});

test("île secrète : la découverte et le tunnel s'enregistrent, et ne s'oublient pas", () => {
  assert.deepEqual(validerJeux(undefined).secret, { decouverte: false, tunnel: false });
  const a = noterSecret({ jeux: {} }, { decouverte: true, tunnel: false }, validerJeux);
  assert.deepEqual(a.jeux.secret, { decouverte: true, tunnel: false });
  assert.equal(noterSecret(a, { decouverte: false, tunnel: false }, validerJeux), null);
  const b = noterSecret(a, { decouverte: true, tunnel: true }, validerJeux);
  assert.deepEqual(b.jeux.secret, { decouverte: true, tunnel: true });
});

test("siège éjectable : au sol comme en l'air, on monte en parachute, la voiture continue seule", () => {
  const pts = piste();
  const i = 560;
  const s0 = { ...nouvelleVoiture({ x: pts[i].x, z: pts[i].z, cap: capPiste(i) }), v: VITESSES.piste, sol: "piste" };
  const r = pasVoiture(s0, { ...plancher, ejecter: true }, DT, 0, [], []);
  assert.ok(r.etat.parachute);
  assert.deepEqual(r.evenements, [{ type: "ejection", volontaire: true }]);
  const { s } = conduire(r.etat, plancher, 1.5, DT, [], []);
  assert.ok(s.parachute.y > 15, `il monte (${s.parachute.y.toFixed(1)})`);
  assert.ok(Math.hypot(s.x - s0.x, s.z - s0.z) > 5, "la voiture vide continue");
  // Déjà sous la voile : l'appui ne fait rien de plus.
  const encore = pasVoiture(s, { ...plancher, ejecter: true }, DT, 2, [], []);
  assert.ok(!encore.evenements.some((e) => e.type === "ejection"));
});

test("voiture : en l'air, un talus qui monte la soulève, jamais à travers (virage relevé)", () => {
  const pts = piste();
  for (const i of [174, 86, 400]) {
    const c = courbure(i, pts);
    const cap = Math.atan2(c.ext.x, c.ext.z) - 0.6; // vers l'extérieur, en biais
    let s = { ...nouvelleVoiture({ x: pts[i].x, z: pts[i].z, cap }), v: 16, sol: "piste", enLair: true, y: hauteurSol(pts[i].x, pts[i].z) + 0.3, vy: 3 };
    for (let k = 0; k < 60; k++) {
      s = pasVoiture(s, plancher, DT, k * DT, [], []).etat;
      if (s.parachute) break;
      assert.ok(s.y >= hauteurSol(s.x, s.z) - 0.05, `virage ${i}, image ${k} : y ${s.y.toFixed(2)} sous le sol ${hauteurSol(s.x, s.z).toFixed(2)}`);
    }
  }
});

test("voiture : arrêtée face à la mer, l'accélérateur la fait longer le rivage", () => {
  // Un point de rive du circuit : on part du centre vers le large.
  let x = ILE_CIRCUIT.x;
  let z = ILE_CIRCUIT.z;
  const a = 2.2;
  while (surface(x + Math.sin(a), z + Math.cos(a)) !== null) {
    x += Math.sin(a) * 0.5;
    z += Math.cos(a) * 0.5;
  }
  const s0 = { ...nouvelleVoiture({ x, z, cap: a }), v: 0, sol: surface(x, z) };
  const { s } = conduire(s0, plancher, 3, 0, [], []);
  assert.ok(Math.hypot(s.x - x, s.z - z) > 4, `elle repart (${Math.hypot(s.x - x, s.z - z).toFixed(1)} m)`);
  assert.notEqual(surface(s.x, s.z), null);
});

test("remonté par le tube : la voiture jaillit du trou et se pose dans la clairière, sans rien heurter", () => {
  const obstacles = decorCircuit().obstacles;
  for (const engin of ["voiture", "moto", "scooter", "kart"]) {
    let s = nouvelleVoiture(SORTIE_TROU, {}, engin);
    assert.ok(s.enLair && s.vy > 0);
    const vus = [];
    for (let i = 0; i < 300; i++) {
      const o = pasVoiture(s, {}, 1 / 60, i / 60, obstacles);
      s = o.etat;
      vus.push(...o.evenements.map((e) => e.type));
    }
    assert.ok(!s.enLair && !s.parachute, engin);
    assert.ok(!vus.includes("choc"), `${engin} : ${vus}`);
    assert.ok(surIleCircuit(s.x, s.z) && Math.hypot(s.x - SORTIE_TROU.x, s.z - SORTIE_TROU.z) > 15, engin);
  }
});
