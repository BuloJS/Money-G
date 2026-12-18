import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COURSE, PISTE, classement, enregistrer, hautMur, hauteurPiste, hauteurVol, jet, lireFantome, nouveauBolide, nouveauFantome, pasCourse, profil,
  surPiste, tempsRestant, vague, versMonde,
} from "../src/core/souterrain.js";

const RIEN = { gaz: false, frein: false, gauche: false, droite: false, boost: false, saut: false };
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Un pilote qui vise un point de la piste un peu devant lui, sur la voie `voie`.
function pilote(e, { voie = 0, boost = false, gaz = true } = {}) {
  const cible = versMonde(e.s + 14, voie);
  const voulu = Math.atan2(cible.x - e.x, cible.z - e.z);
  const d = angle(voulu - e.cap);
  return { ...RIEN, gaz, boost, gauche: d > 0.03, droite: d < -0.03 };
}

function courir(e, n, choix = () => ({}), dt = 1 / 60) {
  const evenements = [];
  for (let k = 0; k < n && e.fini === null; k++) {
    const r = pasCourse(e, pilote(e, choix(e)), dt);
    e = r.etat;
    evenements.push(...r.evenements);
  }
  return { e, evenements };
}

test("le tracé : 2,3 km en voiture, le relais, le canal du jet ski, l'avion ; l'arrivée sous le volcan", () => {
  assert.ok(PISTE.relais > 2200 && PISTE.relais < 2400);
  assert.ok(PISTE.transfo.a - PISTE.relais > 1200 && PISTE.transfo.a - PISTE.relais < 1600, "trois quarts de minute de jet ski");
  assert.ok(PISTE.arrivee - PISTE.vol.debut > 800 && PISTE.arrivee - PISTE.vol.debut < 1400, "une demi-minute d'avion");
  assert.ok(PISTE.arrivee < PISTE.L && PISTE.arrivee > PISTE.L - 60);
  assert.equal(PISTE.sauts.length, 8);
  assert.equal(PISTE.sauts.filter((g) => g.eau).length, 4);
  assert.equal(PISTE.sauts.filter((g) => g.mega).length, 1);
  // Le bout de la piste est sous le volcan de l'île secrète.
  const fin = versMonde(PISTE.L);
  assert.ok(Math.hypot(fin.x - PISTE.volcan.x, fin.z - PISTE.volcan.z) < 1);
  // Après le saut de transformation, plus de sol.
  assert.equal(hauteurPiste(PISTE.transfo.a + 50, 0), null);
  assert.equal(hauteurPiste(PISTE.arrivee, 0), null);
  assert.ok(PISTE.sauts.filter((g) => g.eau).every((g) => g.a > PISTE.relais + 150));
  assert.equal(PISTE.boucles.length, 2);
});

test("versMonde et surPiste se répondent", () => {
  for (const s of [10, 500, 1234, 2200]) {
    for (const lat of [-8, 0, 6]) {
      const p = versMonde(s, lat);
      const r = surPiste(p.x, p.z);
      assert.ok(Math.abs(r.s - s) < 0.6, `s ${s} → ${r.s}`);
      assert.ok(Math.abs(r.lat - lat) < 0.3, `lat ${lat} → ${r.lat}`);
    }
  }
  // La droite est à droite : à cap 0 (vers +z), la droite est vers -x.
  const p = versMonde(20, 0);
  const d = versMonde(20, 5);
  assert.ok(Math.abs(p.cap) < 0.05);
  assert.ok(d.x < p.x);
});

test("le vide : rien sous les sauts ; des murs relevés tout le long, hauts", () => {
  const g = PISTE.sauts[0];
  const DEMI = PISTE.largeur / 2;
  assert.equal(hauteurPiste(g.a + g.n / 2, 0), null);
  assert.equal(hauteurPiste(g.a + g.n / 2, DEMI + 4), null);
  assert.ok(hauteurPiste(g.a - 5, 0) > 5); // le haut du tremplin
  for (const s of [20, 400, 1000, 1600, 2300]) {
    assert.ok(hauteurPiste(s, DEMI + 6) > hauteurPiste(s, 0) + 1.5, `pas de mur à ${s}`);
    assert.ok(hauteurPiste(s, -DEMI - 6) > hauteurPiste(s, 0) + 1.5);
  }
  assert.equal(hauteurPiste(400, DEMI + PISTE.banc.large + 1), null);
  assert.ok(hautMur() > 6);
});

test("le compte à rebours bloque le bolide", () => {
  const e = nouveauBolide(0);
  const r = pasCourse(e, { ...RIEN, gaz: true, boost: true }, 1, [], true);
  assert.equal(r.etat.x, e.x);
  assert.equal(r.etat.temps, 0);
  assert.ok(pasCourse(e, { ...RIEN, gaz: true }, 1).etat.v > 5);
});

test("un pilote sage finit la course sans tomber : loopings, relais, sept sauts, transformation, avion", () => {
  const { e, evenements } = courir(nouveauBolide(0), 60 * 200);
  const types = evenements.map((v) => v.type);
  assert.ok(e.fini !== null, `pas fini : s=${e.s.toFixed(0)}`);
  assert.equal(types.filter((t) => t === "vide").length, 0);
  assert.equal(types.filter((t) => t === "boucle").length, 2);
  assert.equal(types.filter((t) => t === "boucle-fin").length, 2);
  assert.equal(evenements.filter((v) => v.type === "envol" && v.quoi === "saut").length, 8);
  assert.equal(types.filter((t) => t === "tube").length, 3);
  assert.equal(types.filter((t) => t === "relais").length, 1);
  assert.equal(types.filter((t) => t === "avion").length, 1);
  assert.ok(e.avion && e.cheminee);
  // Environ une minute et quart en voiture, trois quarts de minute en jet ski, une demi-minute en avion.
  const avion = evenements.find((v) => v.type === "avion").temps;
  assert.ok(e.relais > 55 && e.relais < 100, `relais ${e.relais}`);
  assert.ok(avion - e.relais > 35 && avion - e.relais < 60, `jet ski ${avion - e.relais}`);
  assert.ok(e.fini - avion > 18 && e.fini - avion < 40, `avion ${e.fini - avion}`);
});

test("avec le boost tenu, on va plus vite", () => {
  const lent = courir(nouveauBolide(0), 60 * 200).e.fini;
  const vite = courir(nouveauBolide(0), 60 * 200, () => ({ boost: true })).e.fini;
  assert.ok(vite < lent - 1, `${vite} vs ${lent}`);
});

test("tout le monde a les mêmes performances", () => {
  const t = ["voiture", "moto", "scooter", "kart"].map((engin) => courir(nouveauBolide(0, engin), 60 * 200).e.fini);
  assert.ok(t.every((x) => x === t[0]));
});

test("un tremplin n'est jamais un trou : trop lent ou de travers, la lèvre relance au-dessus du vide", () => {
  const g = PISTE.sauts[2]; // le plus long
  for (const [v, biais] of [[9, 0], [30, 0.8], [14, -0.9], [36, 1.2], [20, 0.5]]) {
    const s = g.a - 3;
    const p = versMonde(s, 2);
    const r = surPiste(p.x, p.z);
    let e = { ...nouveauBolide(0), x: p.x, z: p.z, i: r.i, s: r.s, lat: r.lat, y: hauteurPiste(s, 2), cap: p.cap + biais, dir: p.cap + biais, v };
    const evs = [];
    for (let k = 0; k < 60 * 8 && !(e.s > g.a + g.n && !e.enLair); k++) {
      const q = pasCourse(e, RIEN, 1 / 60);
      e = q.etat;
      evs.push(...q.evenements);
      if (evs.some((x) => x.type === "vide")) break;
    }
    assert.ok(!evs.some((x) => x.type === "vide"), `tombé (v=${v}, biais=${biais})`);
    assert.ok(evs.some((x) => x.type === "envol" && x.quoi === "saut"));
  }
});

test("raté un saut par le côté : on tombe, puis on repart du dernier point de passage", () => {
  let e = nouveauBolide(0);
  const g = PISTE.sauts[0];
  while (e.s < g.a - 120) e = pasCourse(e, pilote(e), 1 / 60).etat;
  const passage = e.passage;
  // Au-dessus du vide, loin sur le côté (poussé par un adversaire, disons).
  const s = g.a + 10;
  const p = versMonde(s, 26);
  const r0 = surPiste(p.x, p.z);
  e = { ...e, x: p.x, z: p.z, i: r0.i, s: r0.s, lat: r0.lat, y: 4, vy: 0, enLair: true, tAir: 0.5, boucle: null };
  const evs = [];
  // (En braquant vers l'extérieur : volant lâché, le nez revient vers la piste.)
  for (let k = 0; k < 60 * 10 && !evs.some((v) => v.type === "repart"); k++) {
    const r = pasCourse(e, { ...RIEN, droite: true }, 1 / 60);
    e = r.etat;
    evs.push(...r.evenements);
  }
  const repart = evs.find((v) => v.type === "repart");
  assert.ok(evs.some((v) => v.type === "vide") && repart);
  assert.ok(repart.s >= passage && repart.s < g.a, `repart à ${repart.s}`);
  assert.equal(e.enLair, false);
  assert.ok(Math.abs(e.v - COURSE.reprise) < 0.5);
});

test("les murs relevés retiennent : braquer à fond d'un côté, à fond, ne fait jamais tomber", () => {
  for (const cote of ["gauche", "droite"]) {
    let e = nouveauBolide(0);
    const evs = [];
    for (let k = 0; k < 60 * 12; k++) {
      // Par à-coups, pour venir taper le mur sous tous les angles.
      const r = pasCourse(e, { ...RIEN, gaz: true, boost: true, [cote]: k % 90 < 60 }, 1 / 60);
      e = r.etat;
      evs.push(...r.evenements);
      if (e.s > PISTE.sauts[0].a - PISTE.rampe - 10) break;
    }
    assert.ok(!evs.some((v) => v.type === "vide"), `tombé côté ${cote}`);
    assert.ok(evs.some((v) => v.type === "frotte"), `pas touché le mur (${cote})`);
    assert.ok(Math.abs(e.lat) <= PISTE.largeur / 2 + PISTE.banc.large);
  }
});

test("les tubes : trois sauts en tube (dont le tube d'eau) ; on en sort dans l'axe, à l'endroit, et l'on se pose", () => {
  const avecTube = PISTE.sauts.filter((g) => g.tube);
  assert.equal(avecTube.length, 3);
  for (const g of avecTube) {
    assert.equal(g.cerceau, null);
    for (const [v, lat, droite] of [[24, 0, false], [41, 6, true], [30, -12, false], [36, 3, true]]) {
      const s = g.a - 3;
      const p = versMonde(s, lat);
      const r = surPiste(p.x, p.z);
      let e = { ...nouveauBolide(0), x: p.x, z: p.z, i: r.i, s: r.s, lat: r.lat, y: hauteurPiste(s, lat), cap: p.cap, dir: p.cap, v, boost: 0 };
      const evs = [];
      for (let k = 0; k < 60 * 8 && !(e.s > g.a + g.n && !e.enLair); k++) {
        const q = pasCourse(e, { ...RIEN, gaz: true, droite }, 1 / 60);
        e = q.etat;
        evs.push(...q.evenements);
        if (e.tube) assert.ok(Math.abs(Math.hypot(e.lat, 0)) <= g.tube.R + Math.abs(lat) + 0.01);
      }
      assert.ok(evs.some((x) => x.type === "tube"), `pas entré (v=${v}, lat=${lat})`);
      const fin = evs.find((x) => x.type === "tube-fin");
      assert.ok(fin, "pas sorti");
      assert.ok(!evs.some((x) => x.type === "vide"), `tombé (v=${v}, lat=${lat})`);
      assert.equal(e.roulis, 0);
      assert.ok(Math.abs(e.lat) < 3, `sorti de travers : lat ${e.lat.toFixed(1)}`);
      // Tenir un côté : au moins un tour complet, qui recharge le boost.
      if (droite) {
        assert.ok(fin.tours >= 1, `tours ${fin.tours} (v=${v})`);
        assert.ok(e.boost >= COURSE.boost.salto - 0.05);
      } else assert.equal(fin.tours, 0);
    }
  }
});

test("en l'air : les côtés tournent à peine, ⤴ lance un salto, réussi il recharge le boost", () => {
  let e = nouveauBolide(0);
  // Jusqu'à la lèvre du premier saut.
  while (!(e.enLair && e.s > PISTE.sauts[0].a - 5)) e = pasCourse(e, pilote(e), 1 / 60).etat;
  const cap0 = e.cap;
  e = { ...e, boost: 0 };
  let r = pasCourse(e, { ...RIEN, droite: true, saut: true }, 0.5);
  assert.ok(Math.abs(angle(r.etat.cap - cap0)) < 0.4);
  e = r.etat;
  const evs = [];
  while (e.enLair) {
    r = pasCourse(e, pilote(e, { gaz: true }), 1 / 60);
    e = r.etat;
    evs.push(...r.evenements);
  }
  const pose = evs.find((v) => v.type === "atterrissage");
  assert.ok(pose, evs.map((v) => v.type).join());
  assert.equal(pose.saltos, 1);
  assert.ok(e.boost >= COURSE.boost.salto - 0.05);
});

test("posé au milieu d'un salto : on perd de l'élan, sans casse", () => {
  let e = nouveauBolide(0);
  while (!(e.enLair && e.s > PISTE.sauts[0].a - 5)) e = pasCourse(e, pilote(e), 1 / 60).etat;
  // Un salto lancé trop tard : on retombe au milieu.
  let evs = [];
  let lance = false;
  while (e.enLair) {
    const bas = e.vy < 0 && e.y < 7;
    const r = pasCourse(e, { ...pilote(e), saut: bas && !lance }, 1 / 60);
    if (bas) lance = true;
    e = r.etat;
    evs.push(...r.evenements);
  }
  assert.ok(evs.some((v) => v.type === "rate"));
});

test("les chocs : on se dégage et l'on prend l'élan de l'autre", () => {
  const e = { ...nouveauBolide(0), v: 0 };
  const autre = { x: e.x - 1.2, y: e.y, z: e.z, vx: 12, vz: 0 }; // il arrive de notre gauche… vers la droite (-x ← +x ?)
  // Placé à notre droite (-x), il fonce vers +x : il nous pousse vers la gauche.
  const r = pasCourse(e, RIEN, 1 / 60, [autre]);
  assert.ok(r.evenements.some((v) => v.type === "choc"));
  assert.ok(Math.hypot(r.etat.x - autre.x, r.etat.z - autre.z) >= COURSE.rayonVoiture * 2 - 0.01);
  const vx = Math.sin(r.etat.dir) * r.etat.v;
  assert.ok(vx > 5, `vx ${vx}`);
});

test("le classement : les arrivés au temps, puis à la distance", () => {
  const c = classement([
    { id: "a", fini: null, s: 900 }, { id: "b", fini: 80, s: 2314 }, { id: "c", fini: 75, s: 2314 }, { id: "d", fini: null, s: 1200 },
  ]);
  assert.deepEqual(c.map((j) => j.id), ["c", "b", "d", "a"]);
});

test("le fantôme rejoue la course", () => {
  const f = nouveauFantome();
  let e = nouveauBolide(0);
  for (let k = 0; k < 600; k++) {
    e = pasCourse(e, pilote(e), 1 / 60).etat;
    enregistrer(f, e);
  }
  assert.ok(f.poses.length >= 99 && f.poses.length <= 101);
  const p = lireFantome(f.poses, 5);
  assert.ok(p && p.x !== undefined);
  const fin = lireFantome(f.poses, 999);
  assert.equal(fin.fini, true);
  assert.equal(lireFantome([], 1), null);
});

test("le trou du circuit : la voile y est aspirée, on y descend, l'atterrissage dit « trou »", async () => {
  const { TROU } = await import("../src/core/geographie.js");
  const { pasParachute, ileSous } = await import("../src/core/parachute.js");
  assert.equal(ileSous(TROU.x + 1, TROU.z), "trou");
  let p = { x: TROU.x + 12, y: 20, z: TROU.z, cap: Math.PI / 2, v: 7, vy: -2.8, t: 4, ouvert: true, ouverture: 1, pique: 0 };
  let fin = null;
  for (let k = 0; k < 60 * 30 && !fin; k++) {
    const r = pasParachute(p, { gauche: false, droite: false, frein: false, saut: false }, 1 / 60);
    p = r.etat;
    fin = r.evenements.find((e) => e.type === "atterri");
  }
  assert.equal(fin?.ile, "trou");
});

test("la clôture du trou arrête la voiture", async () => {
  const { TROU } = await import("../src/core/geographie.js");
  const { decorCircuit } = await import("../src/core/decorCircuit.js");
  assert.ok(decorCircuit().obstacles.some((o) => o.x === TROU.x && o.z === TROU.z && o.r === TROU.cloture));
  assert.ok(decorCircuit().arbres.every((a) => Math.hypot(a.x - TROU.x, a.z - TROU.z) > TROU.cloture + 2));
});

// Le bug « je passe à travers le tremplin » : en l'air (redescendu d'un mur
// relevé, après une bosse), la rampe monte plus vite que la voiture.
function enLairSurElan(dRampe, lat, vy) {
  const g = PISTE.sauts[0];
  const s = g.a - PISTE.rampe + dRampe;
  const p = versMonde(s, lat);
  const r = surPiste(p.x, p.z);
  const sol = hauteurPiste(s, lat);
  return { ...nouveauBolide(0), x: p.x, z: p.z, cap: p.cap, dir: p.cap, i: r.i, s: r.s, lat: r.lat, y: sol + 0.2, v: 30, vy, enLair: true, tAir: 0.3 };
}

test("en l'air sur l'élan d'un tremplin, on ne passe jamais sous la rampe : on s'y pose, puis on décolle", () => {
  for (const [d, lat, vy] of [[10, 0, 0.5], [30, -5, 2], [45, 8, 3.5], [55, 0, 1], [62, 3, 0]]) {
    let e = enLairSurElan(d, lat, vy);
    const evs = [];
    for (let k = 0; k < 60 * 6 && !evs.some((v) => v.type === "atterrissage" && e.s > PISTE.sauts[0].a); k++) {
      const r = pasCourse(e, pilote(e, { voie: lat }), 1 / 60);
      e = r.etat;
      evs.push(...r.evenements);
      const sol = hauteurPiste(e.s, e.lat);
      if (e.enLair && sol !== null) assert.ok(e.y >= sol - 0.05, `sous la rampe à s=${e.s.toFixed(1)} (d=${d})`);
    }
    assert.ok(!evs.some((v) => v.type === "vide"), `tombé (d=${d}, lat=${lat})`);
    assert.ok(evs.some((v) => v.type === "envol" && v.quoi === "saut"), `pas catapulté (d=${d})`);
  }
});

test("redescendre d'un mur relevé juste avant la lèvre : le saut passe", () => {
  let e = nouveauBolide(0);
  const g = PISTE.sauts[1];
  // Sur le mur de droite, puis retour au milieu juste avant la lèvre.
  while (e.s < g.a - 50) e = pasCourse(e, pilote(e, { voie: e.s > g.a - 120 ? 15 : 0 }), 1 / 60).etat;
  const evs = [];
  for (let k = 0; k < 60 * 8 && !(e.s > g.a + g.n && !e.enLair); k++) {
    const r = pasCourse(e, pilote(e, { voie: 0 }), 1 / 60);
    e = r.etat;
    evs.push(...r.evenements);
  }
  assert.ok(!evs.some((v) => v.type === "vide"));
});

test("les bosses ne font pas décoller, même à fond, et s'arrêtent avant le premier tremplin", () => {
  const b = PISTE.bosses;
  assert.ok(b.s + b.long < PISTE.sauts[0].a - PISTE.rampe - 20);
  // Accélération verticale au sommet d'une bosse, à la vitesse d'un accélérateur.
  const k = (2 * Math.PI) / b.onde;
  assert.ok(COURSE.pad.vitesse ** 2 * b.h * k * k < COURSE.gravite * 1.4);
});

test("la route ondulée : après la réception du 2e saut, finie avant l'élan du 3e, on n'en décolle pas", () => {
  const o = PISTE.ondes;
  const [, g2, g3] = PISTE.sauts;
  assert.ok(o.s > g2.a + g2.n + 30);
  assert.ok(o.s + o.long < g3.a - PISTE.rampe - 60);
  const k = (2 * Math.PI) / o.onde;
  assert.ok(COURSE.pad.vitesse ** 2 * o.h * k * k < COURSE.gravite);
  // À fond (boost tenu) sur toute la route ondulée : jamais en l'air.
  let e = nouveauBolide("voiture");
  const q = versMonde(o.s - 30, 0);
  const r = surPiste(q.x, q.z);
  e = { ...e, x: q.x, z: q.z, y: profil(o.s - 30), cap: q.cap, dir: q.cap, v: COURSE.pad.vitesse, i: r.i, s: r.s, lat: r.lat, boucle: null };
  let enLair = 0;
  for (let k2 = 0; k2 < 1500 && e.s < o.s + o.long; k2++) {
    e = pasCourse(e, { gaz: true, frein: false, gauche: false, droite: false, boost: true, saut: false }, 1 / 60).etat;
    if (e.enLair) enLair++;
  }
  assert.ok(e.s >= o.s + o.long, `s ${e.s}`);
  assert.equal(enLair, 0);
});

test("⤴ au sol : un saut bien haut, sans salto possible (pas de boost gratuit)", () => {
  const q = versMonde(250, 0);
  const r = surPiste(q.x, q.z);
  let e = { ...nouveauBolide("voiture"), x: q.x, z: q.z, y: profil(250), cap: q.cap, dir: q.cap, v: 25, i: r.i, s: r.s, lat: r.lat, boucle: null, tSol: 1 };
  const RIEN = { gaz: true, frein: false, gauche: false, droite: false, boost: false, saut: false };
  let res = pasCourse(e, { ...RIEN, saut: true }, 1 / 60);
  e = res.etat;
  assert.ok(e.enLair);
  assert.ok(res.evenements.some((v) => v.type === "envol" && v.quoi === "bond"));
  assert.equal(e.salto, 0); // le bond ne lance pas de salto
  // Un salto demandé pendant le bond : rien.
  const boost = e.boost;
  for (let k = 0; k < 10; k++) e = pasCourse(e, { ...RIEN, saut: k % 3 === 0 }, 1 / 60).etat;
  assert.equal(e.salto, 0);
  const evs = [];
  let haut = 0;
  for (let k = 0; k < 120 && e.enLair; k++) {
    res = pasCourse(e, RIEN, 1 / 60);
    e = res.etat;
    haut = Math.max(haut, e.y - profil(e.s));
    evs.push(...res.evenements);
  }
  assert.ok(!e.enLair);
  assert.ok(haut > 2.8 && haut < 3.8, `haut ${haut}`);
  assert.equal(e.sauts, 0);
  assert.ok(!evs.some((v) => v.type === "rate"));
  assert.equal(e.saltos, 0);
  assert.ok(e.boost <= boost + 0.05);
});

test("⤴ sur un mur relevé, au boost : le bond part quand même, et l'on ne passe pas par-dessus le mur", () => {
  const DEMI = COURSE.largeur / 2;
  const RIEN = { gaz: true, frein: false, gauche: false, droite: false, boost: true, saut: false };
  for (const c of [-1, 1]) {
    for (const d of [1, 4, 7]) {
      const lat = c * (DEMI + d);
      const q = versMonde(250, lat);
      const r = surPiste(q.x, q.z);
      let e = { ...nouveauBolide("voiture"), x: q.x, z: q.z, y: hauteurPiste(250, lat), cap: q.cap, dir: q.cap, v: 32, i: r.i, s: r.s, lat: r.lat, boucle: null, tSol: 1 };
      const res = pasCourse(e, { ...RIEN, saut: true }, 1 / 60);
      e = res.etat;
      assert.ok(res.evenements.some((v) => v.type === "envol" && v.quoi === "bond"), `lat ${lat}`);
      for (let k = 0; k < 180 && e.enLair; k++) {
        e = pasCourse(e, RIEN, 1 / 60).etat;
        assert.ok(Math.abs(e.lat) <= DEMI + PISTE.banc.large, `sorti à lat ${e.lat}`);
      }
      assert.ok(!e.enLair && e.chute === 0, `lat ${lat} : chute ${e.chute}`);
    }
  }
});

test("un bond juste avant la lèvre : la catapulte lance quand même, et le salto revient", () => {
  const g = PISTE.sauts[0];
  const s0 = g.a - 6;
  const q = versMonde(s0, 0);
  const r = surPiste(q.x, q.z);
  let e = { ...nouveauBolide("voiture"), x: q.x, z: q.z, y: profil(s0), cap: q.cap, dir: q.cap, v: 30, i: r.i, s: r.s, lat: r.lat, boucle: null, tSol: 1 };
  const AV = { gaz: true, frein: false, gauche: false, droite: false, boost: false, saut: false };
  e = pasCourse(e, { ...AV, saut: true }, 1 / 60).etat;
  assert.ok(e.enLair && e.bond);
  const evs = [];
  for (let k = 0; k < 60 && e.s < g.a + 5; k++) {
    const res = pasCourse(e, AV, 1 / 60);
    e = res.etat;
    evs.push(...res.evenements);
  }
  assert.ok(evs.some((v) => v.type === "envol" && v.quoi === "saut"));
  assert.ok(!e.bond);
  e = pasCourse(e, { ...AV, saut: true }, 1 / 60).etat;
  assert.ok(e.saltoVise > 0);
});

test("la cheminée du volcan : on y grimpe à la verticale ; l'arrivée, c'est la sortie du cratère, tout en haut", () => {
  const C = PISTE.cheminee;
  let e = avionA(PISTE.entree - 40);
  const vus = [];
  let entre = null;
  for (let k = 0; k < 60 * 30 && e.fini === null; k++) {
    // (Il tourne autour du puits pour éviter les rochers : ici, il ne fait rien.)
    const o = pasCourse(e, RIEN, 1 / 60);
    e = o.etat;
    vus.push(...o.evenements.map((x) => x.type));
    if (e.cheminee && entre === null) entre = e.temps;
    if (e.cheminee) assert.ok(Math.hypot(e.x - C.x, e.z - C.z) < C.paroi + 30);
  }
  assert.equal(vus.filter((t) => t === "cheminee").length, 1);
  assert.equal(vus.filter((t) => t === "arrivee").length, 1);
  assert.ok(e.y >= C.haut && e.fini !== null);
  const montee = e.fini - entre;
  assert.ok(montee > 5 && montee < 16, `montée ${montee}`);
  // Le long de la paroi, à 5 m de l'axe, le nez vers le ciel.
  assert.ok(Math.abs(Math.hypot(e.x - C.x, e.z - C.z) - C.rayon) < 0.3);
  assert.ok(e.tangage > 1);
});

// Un avion dans la cheminée, à l'angle `a`, à la hauteur `y`.
function grimpeur(a, y) {
  const C = PISTE.cheminee;
  return { ...avionA(PISTE.entree), x: C.x + Math.cos(a) * C.rayon, z: C.z + Math.sin(a) * C.rayon, y, vy: C.monte, cheminee: { a, r: C.rayon } };
}
function monter(e, metres, entrees = RIEN) {
  const evs = [];
  const y0 = e.y;
  for (let k = 0; k < 60 * 20 && e.y < y0 + metres; k++) {
    const o = pasCourse(e, entrees, 1 / 60);
    e = o.etat;
    evs.push(...o.evenements.map((x) => x.type));
  }
  return { e, evs };
}

test("dans la cheminée : un rocher fait vriller et ralentit ; tourner autour du puits l'évite ; un anneau donne le boost", () => {
  const C = PISTE.cheminee;
  const r = C.rochers[0];
  const contre = monter(grimpeur(r.a, r.y - 3), 4);
  assert.ok(contre.evs.includes("rocher") && contre.e.touche > 0);
  const lent = monter(grimpeur(r.a, r.y - 3), 10);
  const libre = monter(grimpeur(r.a + Math.PI, r.y - 3), 10);
  assert.ok(!libre.evs.includes("rocher"));
  assert.ok(lent.e.temps > libre.e.temps + 0.4, "le rocher coûte du temps");
  // Tourner (un côté tenu) l'éloigne du rocher.
  const tourne = monter(grimpeur(r.a + r.large + 0.05, r.y - 8), 9, { ...RIEN, droite: true });
  assert.ok(!tourne.evs.includes("rocher"));
  // L'anneau.
  const g = C.anneaux[0];
  const an = monter({ ...grimpeur(g.a, g.y - 2), boost: 0 }, 3);
  assert.ok(an.evs.includes("anneau") && an.e.boost === 1 && an.e.pad > 0);
  // Au boost, on monte plus vite.
  const sans = monter(grimpeur(0.5, C.haut - 30), 25);
  const avec = monter(grimpeur(0.5, C.haut - 30), 25, { ...RIEN, boost: true });
  assert.ok(avec.e.temps < sans.e.temps - 0.3);
});

test("le temps qui reste, pour classer ceux qui courent encore : il diminue en avançant, nul à l'arrivée", () => {
  const t = [nouveauBolide(0), jetSki(200), avionA(PISTE.vol.debut + 100), grimpeur(0, PISTE.cheminee.bas + 10)].map(tempsRestant);
  for (let k = 1; k < t.length; k++) assert.ok(t[k] < t[k - 1], t.join(" "));
  assert.equal(tempsRestant({ ...nouveauBolide(0), fini: 99 }), 0);
});

// ------------------------------------------------------------ le canal --
// Un jet ski posé dans le canal à `s` (après le relais), sur la voie `lat`.
function jetSki(s, lat = 0, v = 30, temps = 60) {
  const p = versMonde(s, lat);
  const r = surPiste(p.x, p.z);
  return { ...nouveauBolide(0), x: p.x, z: p.z, y: hauteurPiste(s, lat, temps), cap: p.cap, dir: p.cap, v, i: r.i, s: r.s, lat: r.lat, temps, relais: temps - 1, tSol: 1 };
}
// Rouler (voie tenue) jusqu'à `fin` ; rend l'état, les événements et le temps.
function filer(e, fin, voie = () => 0, entrees = {}) {
  const evs = [];
  for (let k = 0; k < 60 * 60 && e.s < fin; k++) {
    const r = pasCourse(e, { ...pilote(e, { voie: voie(e) }), ...entrees }, 1 / 60);
    if (e.enLair && !r.etat.enLair) evs.push({ type: "pose", tAir: e.tAir });
    e = r.etat;
    evs.push(...r.evenements);
  }
  return { e, evs };
}

test("les vagues du canal roulent vers l'avant, s'effacent vers les rives, et rien ailleurs", () => {
  assert.equal(PISTE.vagues.length, 2);
  const V = PISTE.vagues[0];
  const DEMI = PISTE.largeur / 2;
  // La crête la plus haute au milieu de la zone, à t = 0 puis 1 s plus tard.
  const crete = (t) => {
    let meilleur = V.s;
    for (let s = V.s + 30; s < V.s + 74; s += 0.1) if (vague(s, 0, t) > vague(meilleur, 0, t)) meilleur = s;
    return meilleur;
  };
  const a = crete(0);
  const b = crete(0.5);
  assert.ok(Math.abs(b - a - V.vitesse * 0.5) < 1, `${a} → ${b}`);
  assert.ok(vague(a, 0, 0) > 1);
  assert.equal(vague(a, DEMI - 0.5, 0), 0);
  assert.equal(vague(V.s - 5, 0, 0), 0);
  assert.equal(vague(V.s + V.long + 5, 0, 0), 0);
  // Sans le temps, la piste reste plate (le décor) ; avec, elle ondule.
  assert.equal(hauteurPiste(a, 0), profil(a));
  assert.ok(hauteurPiste(a, 0, 0) > profil(a) + 1);
});

test("les vagues : prises à fond, les crêtes lancent (assez pour un salto) et rechargent le boost", () => {
  for (const [V, temps] of PISTE.vagues.flatMap((V) => [60, 61.3, 62.1].map((t) => [V, t]))) {
    const { e, evs } = filer({ ...jetSki(V.s - 20, 0, 30, temps), boost: 0 }, V.s + V.long + 5);
    const vagues = evs.filter((x) => x.type === "envol" && x.quoi === "vague");
    assert.ok(vagues.length >= 1, `aucune vague (t=${temps})`);
    assert.ok(evs.some((x) => x.type === "pose" && x.tAir > COURSE.dureeSalto), `vols trop courts (t=${temps})`);
    assert.ok(!evs.some((x) => x.type === "vide" || x.type === "rate"));
    assert.ok(e.boost > 0.1);
  }
});

test("les geysers : en plein jet, ils envoient très haut ; au repos, rien", () => {
  const { liste, cycle, jet: duree } = PISTE.geysers;
  assert.equal(liste.length, 3);
  for (const g of liste) {
    // Le jet : un moment du cycle où il jaillit, un autre où il dort.
    let enJet = null;
    let calme = null;
    for (let t = 60; t < 60 + cycle; t += 0.05) {
      if (jet(g, t) > 0.3 && enJet === null) enJet = t;
      if (jet(g, t) === 0 && calme === null) calme = t;
    }
    assert.ok(duree < cycle && enJet !== null && calme !== null);
    const haut = filer(jetSki(g.s - 1, g.lat, 20, enJet), g.s + 90);
    assert.ok(haut.evs.some((x) => x.type === "envol" && x.quoi === "geyser"), "pas lancé");
    assert.ok(haut.evs.some((x) => x.type === "pose" && x.tAir > 1.8));
    assert.ok(!haut.evs.some((x) => x.type === "vide"));
    const bas = filer(jetSki(g.s - 1, g.lat, 20, calme), g.s + 4);
    assert.ok(!bas.evs.some((x) => x.type === "envol" && x.quoi === "geyser"));
  }
});

test("le passage secret de la cascade : entre les piliers, on part plus haut et plus vite ; un pilier fait vriller", () => {
  const S = PISTE.secret;
  const g = PISTE.sauts[S.k];
  const depart = S.s - 60;
  const fin = PISTE.vagues[0].s + PISTE.vagues[0].long + 20;
  const centre = filer(jetSki(depart, 0), fin);
  const voie = (lat) => (e) => (e.s < g.a ? lat : 0);
  const secret = filer(jetSki(depart, 0), fin, voie(7.8));
  assert.ok(secret.evs.some((x) => x.type === "passage"));
  assert.ok(secret.evs.some((x) => x.type === "secret"));
  assert.ok(!secret.evs.some((x) => x.type === "vide"));
  assert.ok(!centre.evs.some((x) => x.type === "secret"));
  assert.ok(secret.e.temps < centre.e.temps - 0.6, `secret ${secret.e.temps.toFixed(2)} vs ${centre.e.temps.toFixed(2)}`);
  // Sur un pilier : la vrille (et pas de passage secret).
  const pilier = filer(jetSki(depart, 0), g.a + g.n + 30, voie(S.piliers[0]));
  assert.ok(pilier.evs.some((x) => x.type === "pilier"));
  assert.ok(!pilier.evs.some((x) => x.type === "secret" || x.type === "vide"));
});

test("le méga-saut final : plus de 3 s en l'air, on se pose avant l'arrivée, même à fond", () => {
  const g = PISTE.sauts.find((x) => x.mega);
  assert.ok(g.cerceau.y > 20, `sommet ${g.cerceau.y}`);
  for (const [v, boost] of [[24, false], [30, false], [41, true]]) {
    const { evs } = filer(jetSki(g.a - 30, 0, v), PISTE.arrivee + 2, () => 0, { boost });
    const vol = evs.find((x) => x.type === "pose");
    assert.ok(vol && vol.tAir > 3, `vol ${vol?.tAir} (v=${v})`);
    assert.ok(!evs.some((x) => x.type === "vide"), `tombé (v=${v})`);
    assert.ok(evs.some((x) => x.type === "arrivee"));
    assert.ok(evs.findIndex((x) => x.type === "pose") < evs.findIndex((x) => x.type === "arrivee"), "posé après la ligne");
  }
});

test("décalé sur un tremplin, dans un virage : le sol ne fait pas de marches (pas de faux décollages)", () => {
  for (const lat of [-6, 6, 8]) {
    let e = nouveauBolide(0);
    const bosses = [];
    for (let k = 0; k < 60 * 60 && e.s < PISTE.sauts[2].a; k++) {
      const r = pasCourse(e, pilote(e, { voie: e.s > 100 ? lat : 0 }), 1 / 60);
      e = r.etat;
      for (const x of r.evenements) if (x.type === "envol" && x.quoi === "bosse") bosses.push(Math.round(e.s));
    }
    // Seul le haut du pont fait décoller.
    assert.ok(bosses.every((s) => Math.abs(s - PISTE.pont.s) < 30), `voie ${lat} : ${bosses.join(" ")}`);
  }
});

test("on n'évite pas un looping en sautant au bouton par-dessus son pied", () => {
  for (const b of PISTE.boucles) {
    for (const avant of [6, 14, 24]) {
      const s0 = b.s - avant;
      const q = versMonde(s0, 0);
      const r = surPiste(q.x, q.z);
      let e = { ...nouveauBolide("voiture"), x: q.x, z: q.z, y: profil(s0), cap: q.cap, dir: q.cap, v: 30, i: r.i, s: r.s, lat: r.lat, boucle: null, tSol: 1 };
      const evs = [];
      e = pasCourse(e, { ...RIEN, gaz: true, saut: true }, 1 / 60).etat;
      assert.ok(e.enLair && e.bond);
      for (let k = 0; k < 60 * 6; k++) {
        const o = pasCourse(e, { ...RIEN, gaz: true }, 1 / 60);
        e = o.etat;
        evs.push(...o.evenements);
        if (evs.some((x) => x.type === "boucle-fin")) break;
      }
      assert.ok(evs.some((x) => x.type === "boucle"), `looping évité (${avant} m avant)`);
      assert.ok(evs.some((x) => x.type === "boucle-fin"));
      assert.ok(!evs.some((x) => x.type === "vide"));
    }
  }
});

// Un avion posé dans le couloir à `s`.
function avionA(s, lat = 0, dy = 0) {
  const p = versMonde(s, lat);
  const r = surPiste(p.x, p.z);
  return { ...nouveauBolide(0), x: p.x, z: p.z, y: hauteurVol(s) + dy, cap: p.cap, dir: p.cap, v: 40, i: r.i, s: r.s, lat: r.lat, dy, avion: true, enLair: true, temps: 120, relais: 70 };
}

test("le saut de transformation : à l'anneau de feu, tout le monde devient avion, boost plein", () => {
  const g = PISTE.transfo;
  for (const [lat, v] of [[0, 24], [8, 30], [-10, 41]]) {
    let e = { ...jetSki(g.a - 30, lat, v), boost: 0 };
    const evs = [];
    for (let k = 0; k < 60 * 6 && !e.avion; k++) {
      const o = pasCourse(e, { ...RIEN, gaz: true }, 1 / 60);
      e = o.etat;
      evs.push(...o.evenements);
    }
    assert.ok(e.avion, `pas transformé (lat ${lat}, v ${v})`);
    assert.ok(evs.some((x) => x.type === "avion"));
    assert.ok(!evs.some((x) => x.type === "vide"));
    assert.equal(e.boost, 1);
    assert.ok(Math.abs(e.lat) <= PISTE.vol.demiLarge && Math.abs(e.dy) <= PISTE.vol.demiHaut);
  }
});

test("en avion : on ne sort jamais du couloir, quoi qu'on fasse ; ⤴ monte, ↓ descend, lâché il revient dans l'axe", () => {
  const V = PISTE.vol;
  for (const ent of [{ droite: true }, { gauche: true }, { droite: true, monte: true }, { gauche: true, frein: true }, {}]) {
    let e = avionA(V.debut + 5);
    for (let k = 0; k < 60 * 70 && e.fini === null; k++) {
      e = pasCourse(e, { ...RIEN, ...ent }, 1 / 60).etat;
      assert.ok(Math.abs(e.lat) <= V.demiLarge + 0.01, `lat ${e.lat}`);
      if (e.cheminee) continue;
      assert.ok(Math.abs(e.y - hauteurVol(e.s) - e.dy) < 1e-6 && Math.abs(e.dy) <= V.demiHaut + 1e-9);
      assert.ok(e.v >= V.vitesse * 0.5);
    }
    assert.ok(e.fini !== null, `pas arrivé (${JSON.stringify(ent)}) : s=${e.s.toFixed(0)}`);
  }
  let e = avionA(V.debut + 100);
  for (let k = 0; k < 60; k++) e = pasCourse(e, { ...RIEN, monte: true }, 1 / 60).etat;
  assert.ok(e.dy > 6);
  for (let k = 0; k < 60 * 5; k++) e = pasCourse(e, RIEN, 1 / 60).etat;
  assert.ok(Math.abs(e.dy) < 1.5);
});

test("en avion : un anneau traversé remplit le boost et lance l'avion", () => {
  const a = PISTE.anneaux[1];
  let e = { ...avionA(a.s - 30, a.lat, a.dy), boost: 0 };
  const evs = [];
  for (let k = 0; k < 60 && e.s < a.s + 5; k++) {
    const o = pasCourse(e, RIEN, 1 / 60);
    e = o.etat;
    evs.push(...o.evenements);
  }
  // (Lâché, il revient vers l'axe : on tient l'anneau s'il est près de l'axe.)
  assert.ok(evs.some((x) => x.type === "anneau") || Math.hypot(a.lat, a.dy) > 4);
  if (evs.some((x) => x.type === "anneau")) {
    assert.equal(e.boost, 1);
    assert.ok(e.pad > 0);
  }
  assert.ok(PISTE.anneaux.length >= 8);
});

test("le slalom : une porte passée recharge le boost ; une bouée fait rebondir, une seule fois", () => {
  const P = PISTE.bouees.portes;
  // Bien dans la porte.
  const dans = filer({ ...jetSki(P[0].s - 20, P[0].lat), boost: 0 }, P[0].s + 5, () => P[0].lat);
  assert.ok(dans.evs.some((x) => x.type === "porte"));
  assert.ok(dans.e.boost > 0);
  // Sur la bouée intérieure : un rebond, et l'on continue.
  const l = P[0].lat + (PISTE.bouees.demiPorte + PISTE.bouees.rayon);
  const contre = filer(jetSki(P[0].s - 20, l), P[0].s + 30, () => l);
  assert.equal(contre.evs.filter((x) => x.type === "bouee").length, 1);
  assert.ok(contre.e.s > P[0].s + 25 && contre.e.v > 15);
});

test("la grille : 6 places distinctes, sur la piste, à 7 m et 9 m d'écart au moins", async () => {
  const { placeDepart, hauteurPiste } = await import("../src/core/souterrain.js");
  const { MAX_JOUEURS } = await import("../src/core/salle.js");
  const places = Array.from({ length: MAX_JOUEURS }, (_, k) => placeDepart(k));
  assert.equal(MAX_JOUEURS, 6);
  for (const [k, p] of places.entries()) {
    assert.ok(hauteurPiste(p.s, p.lat) !== null, `place ${k} sur la piste`);
    for (const q of places.slice(k + 1)) assert.ok(Math.abs(p.s - q.s) >= 7 || Math.abs(p.lat - q.lat) >= 9);
  }
});
