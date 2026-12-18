import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ARMES, ARMES_EN_JEU, CAISSES, caisseLibre, cibleVisee, pilotageAuto, viser, LISTE_ARMES, REGLES, ajouterTir, nouveauCombat, nouveauRobot, pasCombat, piloteRobot, ramasser, retirer, tirerArme,
  toucher, utiliser, armerAvions, dansLaMire,
} from "../src/core/armes.js";
import { PISTE, hauteurPiste, hauteurVol, nouveauBolide, pasCourse, surPiste, versMonde } from "../src/core/souterrain.js";

const RIEN = { gaz: false, frein: false, gauche: false, droite: false, boost: false, saut: false };
let graine = 5;
const hasard = () => ((graine = (graine * 16807) % 2147483647) / 2147483647);

// Un bolide posé à (s, lat), à la vitesse v.
function bolide(s, lat = 0, v = 0) {
  const p = versMonde(s, lat);
  const r = surPiste(p.x, p.z);
  return { ...nouveauBolide(0), x: p.x, z: p.z, i: r.i, s: r.s, lat: r.lat, y: hauteurPiste(s, lat), cap: p.cap, dir: p.cap, v };
}

test("le sniper est mis de côté : il ne sort plus des caisses", () => {
  assert.ok(!ARMES_EN_JEU.includes("sniper"));
  for (const place of [0, 1, 2, 3]) for (let k = 0; k < 300; k++) assert.notEqual(tirerArme(place, 4, Math.random), "sniper");
});

test("six armes au sol (et le missile de l'avion), des caisses en rangées de quatre sur la piste", () => {
  assert.equal(LISTE_ARMES.length, 7);
  assert.ok(!ARMES_EN_JEU.includes("missile"), "pas de missile dans les caisses");
  for (const a of LISTE_ARMES) assert.ok(ARMES[a].icone && ARMES[a].nom);
  assert.ok(CAISSES.length >= 24 && CAISSES.length % 4 === 0);
  for (const c of CAISSES) assert.ok(hauteurPiste(c.s, c.lat) !== null, `caisse dans le vide à ${c.s}`);
});

test("le tirage dépend de la place : le premier n'a jamais de sniper, le dernier jamais de blindage", () => {
  const compte = (place) => {
    const n = {};
    for (let k = 0; k < 2000; k++) {
      const a = tirerArme(place, 4, hasard);
      n[a] = (n[a] ?? 0) + 1;
    }
    return n;
  };
  const tete = compte(0);
  const queue = compte(3);
  assert.equal(tete.sniper ?? 0, 0);
  assert.equal(queue.blindage ?? 0, 0);
  assert.ok((queue.bazooka ?? 0) > (tete.bazooka ?? 0));
});

test("passer une caisse donne une arme (une seule à la fois) ; la caisse revient après 3 s", () => {
  const c = nouveauCombat();
  const q = CAISSES[0];
  const e = bolide(q.s, q.lat);
  const ev = ramasser(c, [{ id: "moi", e, local: true, place: 0, n: 1 }], 10, hasard);
  assert.equal(ev.length, 1);
  assert.ok(LISTE_ARMES.includes(e.arme));
  const avant = e.arme;
  ramasser(c, [{ id: "moi", e, local: true }], 11, hasard);
  assert.equal(e.arme, avant);
  assert.ok(!caisseLibre(c, "moi", 0, 12.9));
  assert.ok(caisseLibre(c, "moi", 0, 13.1));
  // Un robot qui passe juste devant ne nous la prend pas.
  const c2 = nouveauCombat();
  const rb = bolide(q.s, q.lat), moi = bolide(q.s - 10, q.lat);
  ramasser(c2, [{ id: "moi", e: moi, local: true }, { id: "r", e: rb, local: true }], 10, hasard);
  assert.ok(rb.arme && !moi.arme);
  moi.s = q.s;
  ramasser(c2, [{ id: "moi", e: moi, local: true }, { id: "r", e: rb, local: true }], 10.5, hasard);
  assert.ok(moi.arme);
});

test("touché : en vrille sur place, plus de commandes, puis on repart", () => {
  let e = bolide(500, 0, 30);
  assert.equal(toucher(e), "touche");
  for (let k = 0; k < 30; k++) e = pasCourse(e, { ...RIEN, gaz: true }, 1 / 60).etat;
  assert.ok(e.v < 10, `v ${e.v}`);
  assert.ok(e.vrille > 0);
  for (let k = 0; k < 60 * 3; k++) e = pasCourse(e, { ...RIEN, gaz: true }, 1 / 60).etat;
  assert.equal(e.touche, 0);
  assert.ok(e.v > 15);
  assert.ok(e.s > 480 && e.s < 620, `pas renvoyé en arrière : ${e.s}`);
});

test("le blindage arrête un coup", () => {
  const c = nouveauCombat();
  const e = bolide(500);
  e.arme = "blindage";
  utiliser(c, { id: "moi", e }, [], 0);
  assert.ok(e.bouclier > 0);
  assert.equal(toucher(e), "bloque");
  assert.equal(e.touche, 0);
  assert.equal(toucher(e), "touche");
});

test("le bazooka part tout droit le long de la piste et touche la voiture devant", () => {
  const c = nouveauCombat();
  const moi = bolide(500, 0, 30);
  moi.arme = "bazooka";
  const cible = bolide(540, 0.5, 20);
  const voitures = [{ id: "moi", e: moi, local: true }, { id: "lui", e: cible, local: true }];
  const { tir } = utiliser(c, voitures[0], voitures, 0);
  assert.equal(tir.arme, "bazooka");
  let boum = null;
  for (let k = 0; k < 120 && !boum; k++) boum = pasCombat(c, voitures, 1 / 60, k / 60).find((v) => v.type === "boum");
  assert.ok(boum);
  assert.deepEqual(boum.touches.map((x) => x.id), ["lui"]);
  assert.ok(cible.touche > 0);
  assert.equal(moi.touche, 0);
  assert.equal(c.proj.length, 0);
});

test("la roquette rattrape une voiture lancée à fond, même à côté de sa voie", () => {
  const c = nouveauCombat();
  const moi = bolide(1300, 0, 5);
  moi.arme = "bazooka";
  const lui = bolide(1325, 4, 41);
  const voitures = [{ id: "moi", e: moi, local: true }, { id: "lui", e: lui, local: true }];
  const { tir } = utiliser(c, voitures[0], voitures, 0);
  assert.equal(tir.cible, "lui");
  let boum = null;
  for (let k = 0; k < 200 && !boum; k++) {
    lui.s += 41 / 60;
    boum = pasCombat(c, voitures, 1 / 60, k / 60).find((v) => v.type === "boum");
  }
  assert.deepEqual(boum?.touches.map((x) => x.id), ["lui"]);
});

test("le sniper touche la voiture juste devant (en tête : celle juste derrière)", () => {
  const c = nouveauCombat();
  const moi = bolide(500);
  const devant = bolide(600, 3);
  const loin = bolide(680);
  const v = [{ id: "moi", e: moi, local: true }, { id: "a", e: devant, local: true }, { id: "b", e: loin, local: true }];
  moi.arme = "sniper";
  assert.equal(utiliser(c, v[0], v, 0).tir.cible, "a");
  pasCombat(c, v, 1 / 60, 0);
  assert.ok(devant.touche > 0);
  loin.arme = "sniper";
  assert.equal(utiliser(c, v[2], v, 1).tir.cible, "a");
});

test("sniper du joueur : 2,5 s pour viser en pilote auto, ←/→ tournent la mire, touché si la mire est sur la voiture", () => {
  const c = nouveauCombat();
  // Une portion presque droite (entre le départ et le 1er saut).
  const moi = bolide(232, 0, 30);
  const a = bolide(272, 0);
  const b = bolide(300, 6);
  const v = [{ id: "moi", e: moi, local: true }, { id: "a", e: a, local: true }, { id: "b", e: b, local: true }];
  moi.arme = "sniper";
  // 1er appui : on vise, l'arme est toujours là, rien ne part.
  const u = utiliser(c, v[0], v, 0, { visee: true });
  assert.equal(u.tir, null);
  assert.equal(u.ev[0].type, "visee");
  assert.equal(moi.arme, "sniper");
  assert.ok(moi.viseur);
  // Pilote auto : plein gaz, sans boost ni saut.
  const auto = pilotageAuto(moi);
  assert.ok(auto.gaz && !auto.boost && !auto.saut);
  // Mire droit devant : la voiture « a ».
  assert.equal(viser(moi, RIEN, v, 0.1, "moi"), null);
  assert.equal(moi.viseur.cible, "a");
  // Tourner la mire à droite (b est à 6 m sur la droite, plus loin).
  let feu = null;
  for (let k = 0; k < 30 && moi.viseur.cible !== "b"; k++) feu = viser(moi, { ...RIEN, droite: true }, v, 1 / 60, "moi");
  assert.equal(moi.viseur.cible, "b");
  assert.equal(feu, null);
  // La souris aussi déplace la mire (vers la gauche : retour sur « a »).
  const angleAvant = moi.viseur.angle;
  viser(moi, { ...RIEN, mire: -0.05 }, v, 1 / 60, "moi");
  assert.ok(moi.viseur.angle > angleAvant);
  viser(moi, { ...RIEN, mire: 0.05 }, v, 1 / 60, "moi");
  assert.equal(moi.viseur.cible, "b");
  // 2e appui : le coup part sur « b ».
  const u2 = utiliser(c, v[0], v, 0.5, { visee: true });
  assert.equal(u2.tir.cible, "b");
  assert.equal(moi.arme, null);
  assert.equal(moi.viseur, null);
  pasCombat(c, v, 1 / 60, 0.5);
  assert.ok(b.touche > 0 && a.touche === 0);
});

test("sniper du joueur : le temps écoulé tire tout seul ; mire dans le vide = raté ; touché pendant la visée = on garde l'arme", () => {
  const c = nouveauCombat();
  const moi = bolide(232, 0, 30);
  const a = bolide(272, 0);
  const v = [{ id: "moi", e: moi, local: true }, { id: "a", e: a, local: true }];
  moi.arme = "sniper";
  utiliser(c, v[0], v, 0, { visee: true });
  let feu = null;
  for (let k = 0; k < 200 && !feu; k++) feu = viser(moi, { ...RIEN, gauche: true }, v, 1 / 60, "moi");
  assert.equal(feu, "feu");
  assert.equal(cibleVisee(moi, v, "moi"), null); // la mire est partie à gauche (depuis longtemps)
  const u = utiliser(c, v[0], v, 3, { visee: true });
  assert.equal(u.tir.cible, null);
  assert.ok(u.ev.some((x) => x.type === "manque"));
  // Sortie de la mire juste avant le coup : ça compte encore.
  moi.arme = "sniper";
  utiliser(c, v[0], v, 3.5, { visee: true });
  viser(moi, RIEN, v, 1 / 60, "moi");
  assert.equal(moi.viseur.cible, "a");
  for (let k = 0; k < 60 && moi.viseur.cible; k++) viser(moi, { ...RIEN, gauche: true }, v, 1 / 60, "moi");
  assert.equal(moi.viseur.cible, null);
  assert.equal(utiliser(c, v[0], v, 3.8, { visee: true }).tir.cible, "a");
  // Touché pendant la visée.
  moi.arme = "sniper";
  utiliser(c, v[0], v, 4, { visee: true });
  moi.touche = 1;
  viser(moi, RIEN, v, 1 / 60, "moi");
  assert.equal(moi.viseur, null);
  assert.equal(moi.arme, "sniper");
});

test("la grenade retombe devant et souffle tout autour : touche et pousse sur le côté", () => {
  const c = nouveauCombat();
  const moi = bolide(420, 0, 25);
  moi.arme = "grenade";
  // Où tombe-t-elle ? On la lance seule, pour voir.
  const essai = nouveauCombat();
  const temoin = bolide(420, 0, 25);
  temoin.arme = "grenade";
  utiliser(essai, { id: "t", e: temoin }, [], 0);
  let ou = null;
  for (let k = 0; k < 300 && !ou; k++) ou = pasCombat(essai, [], 1 / 60, k / 60).find((v) => v.type === "boum");
  assert.ok(ou && ou.s > 445 && ou.s < 500, `tombée à ${ou?.s}`);
  const voisin = bolide(ou.s + 1, 3, 20);
  const v = [{ id: "moi", e: moi, local: true }, { id: "v", e: voisin, local: true }];
  utiliser(c, v[0], v, 0);
  let boum = null;
  for (let k = 0; k < 300 && !boum; k++) boum = pasCombat(c, v, 1 / 60, k / 60).find((x) => x.type === "boum");
  assert.ok(voisin.touche > 0);
  assert.ok(voisin.pousse > 5, `pousse ${voisin.pousse}`);
});

test("la dynamite attend derrière ; son poseur ne saute pas dessus en partant", () => {
  const c = nouveauCombat();
  const moi = bolide(500, 0, 0);
  moi.arme = "dynamite";
  const v = [{ id: "moi", e: moi, local: true }];
  utiliser(c, v[0], v, 0);
  for (let k = 0; k < 60; k++) assert.equal(pasCombat(c, v, 1 / 60, k / 60).length, 0);
  assert.equal(c.proj.length, 1);
  const suiveur = bolide(c.proj[0].s, c.proj[0].lat, 10);
  const ev = pasCombat(c, [...v, { id: "s", e: suiveur, local: true }], 1 / 60, 2);
  assert.ok(ev.some((x) => x.type === "boum") && suiveur.touche > 0);
});

test("la nitro : trois coups de boost", () => {
  const c = nouveauCombat();
  const e = bolide(500);
  e.arme = "nitro";
  e.nitro = REGLES.nitro;
  for (let k = 0; k < 3; k++) {
    e.pad = 0;
    utiliser(c, { id: "moi", e }, [], k);
    assert.ok(e.pad > 0);
  }
  assert.equal(e.arme, null);
});

test("un tir reçu d'un autre joueur se rejoue ; « boum » le retire partout ; seuls nos bolides sont touchés ici", () => {
  const c = nouveauCombat();
  const moi = bolide(530);
  const lui = bolide(530, 0);
  ajouterTir(c, { pid: "x-1", arme: "bazooka", s: 500, lat: 0, y: moi.y + 0.9, vs: 60, vy: 0, auteur: "x" }, 0);
  ajouterTir(c, { pid: "x-1", arme: "bazooka", s: 500, lat: 0, y: 1, vs: 60, vy: 0, auteur: "x" }, 0);
  assert.equal(c.proj.length, 1);
  let ev = [];
  for (let k = 0; k < 60 && !ev.length; k++) ev = pasCombat(c, [{ id: "moi", e: moi, local: true }, { id: "lui", e: lui, local: false }], 1 / 60, k / 60);
  assert.deepEqual(ev[0].touches.map((x) => x.id), ["moi"]);
  assert.equal(lui.touche, 0);
  ajouterTir(c, { pid: "x-2", arme: "dynamite", s: 900, lat: 0, y: 0, vs: 0, vy: 0, auteur: "x" }, 0);
  retirer(c, "x-2");
  assert.equal(c.proj.length, 0);
});

test("trois robots finissent la course en se tirant dessus, sans rester coincés", () => {
  const c = nouveauCombat();
  const robots = [1, 2, 3].map((k) => ({ id: `r${k}`, ia: nouveauRobot(`r${k}`, hasard), e: nouveauBolide(k) }));
  let t = 0;
  const dt = 1 / 30;
  let tirs = 0;
  let touches = 0;
  for (let k = 0; k < 30 * 200 && robots.some((r) => r.e.fini === null); k++) {
    t += dt;
    const voitures = robots.map((r, i) => ({ id: r.id, e: r.e, local: true, place: i, n: 3 }));
    ramasser(c, voitures, t, hasard);
    for (const r of robots) {
      const entrees = piloteRobot(r.ia, r.e, null, voitures, t, dt, hasard);
      if (entrees.arme && r.e.arme) {
        utiliser(c, voitures.find((v) => v.id === r.id), voitures, t);
        tirs++;
      }
      const autres = robots.filter((o) => o !== r).map((o) => ({ x: o.e.x, y: o.e.y, z: o.e.z, vx: 0, vz: 0 }));
      r.e = pasCourse(r.e, entrees, dt, autres).etat;
    }
    const vv = robots.map((r) => ({ id: r.id, e: r.e, local: true }));
    for (const b of pasCombat(c, vv, dt, t)) touches += b.touches.length;
  }
  for (const r of robots) assert.ok(r.e.fini !== null, `${r.id} pas fini (s=${r.e.s.toFixed(0)})`);
  assert.ok(tirs >= 6, `tirs ${tirs}`);
  assert.ok(touches >= 1, `touches ${touches}`);
  assert.ok(PISTE.L > 0);
});

// Un avion dans le couloir, à `d` m de l'anneau de feu.
function avion(d, lat = 0, dy = 0) {
  const s = PISTE.vol.debut + d;
  const p = versMonde(s, lat);
  const r = surPiste(p.x, p.z);
  return { ...nouveauBolide(0), x: p.x, z: p.z, i: r.i, s: r.s, lat: r.lat, y: hauteurVol(s) + dy, dy, cap: p.cap, dir: p.cap, v: 40, avion: true, enLair: true };
}

test("en avion : un missile à l'infini, rechargé en 5 s ; il file droit dans le couloir et fait vriller", () => {
  const c = nouveauCombat();
  const a = avion(100);
  const b = avion(150);
  const v = [{ id: "a", e: a, local: true }, { id: "b", e: b, local: true }];
  const ev = [];
  for (let k = 0; k < 60 * 2.2; k++) ev.push(...armerAvions(c, v, 1 / 60));
  assert.equal(a.arme, "missile");
  assert.ok(ev.some((x) => x.type === "arme" && x.id === "a"));
  const u = utiliser(c, v[0], v, 0);
  assert.equal(u.tir.arme, "missile");
  assert.equal(a.arme, null);
  let touche = false;
  for (let k = 0; k < 60 * 3 && !touche; k++) touche = pasCombat(c, v, 1 / 60, k / 60).some((x) => x.touches?.some((y) => y.id === "b"));
  assert.ok(touche && b.touche > 0);
  // Rechargé en 5 s.
  for (let k = 0; k < 60 * 4.8; k++) armerAvions(c, v, 1 / 60);
  assert.equal(a.arme, null);
  for (let k = 0; k < 30; k++) armerAvions(c, v, 1 / 60);
  assert.equal(a.arme, "missile");
  // Les armes du sol restent au sol (et pas de missile hors de l'avion).
  const sol = { ...bolide(500), arme: "bazooka" };
  armerAvions(c, [{ id: "s", e: sol, local: true }], 1);
  assert.equal(sol.arme, "bazooka");
});

test("en avion : les mitrailleuses tirent seules sur l'avion juste devant ; 0,7 s dans la mire fait vriller ; 3 s de rafale, 5 s pour refroidir", () => {
  const c = nouveauCombat();
  const a = avion(200);
  const b = avion(240, 1, 1);
  const loin = avion(400, 0, 0);
  assert.ok(dansLaMire(a, b) && !dansLaMire(a, loin) && !dansLaMire(b, a));
  const v = [{ id: "a", e: a, local: true }, { id: "b", e: b, local: true }];
  let ev = [];
  for (let k = 0; k < 60 * 0.5; k++) ev.push(...armerAvions(c, v, 1 / 60));
  assert.ok(a.tire && !b.tire);
  assert.equal(b.touche ?? 0, 0);
  for (let k = 0; k < 60 * 0.3; k++) ev.push(...armerAvions(c, v, 1 / 60));
  assert.ok(b.touche > 0);
  assert.ok(ev.some((x) => x.type === "boum" && x.arme === "canon" && x.auteur === "a"));
  // On garde la cible dans la mire : au bout de 3 s, ça chauffe.
  b.touche = 0;
  for (let k = 0; k < 60 * 2.5; k++) {
    ev.push(...armerAvions(c, v, 1 / 60));
    b.touche = 0;
  }
  assert.ok(ev.some((x) => x.type === "surchauffe" && x.id === "a"));
  assert.ok(!a.tire && a.surchauffe);
  for (let k = 0; k < 60 * 4.4; k++) armerAvions(c, v, 1 / 60);
  assert.ok(a.surchauffe);
  for (let k = 0; k < 60; k++) armerAvions(c, v, 1 / 60);
  assert.ok(!a.surchauffe && a.tire);
  // Les rafales d'un autre joueur (reçues du réseau) touchent aussi nos avions.
  const c2 = nouveauCombat();
  const moi = avion(300);
  const lui = { ...avion(260), tire: true };
  for (let k = 0; k < 60; k++) armerAvions(c2, [{ id: "moi", e: moi, local: true }, { id: "lui", e: lui, local: false }], 1 / 60);
  assert.ok(moi.touche > 0);
});

test("en avion, un robot vire, change d'altitude et tire ses missiles", () => {
  const r = nouveauRobot("r", hasard);
  const e = { ...avion(300, 10, 0), arme: "missile" };
  const cible = avion(360, 10, 0);
  const v = [{ id: "r", e, local: true }, { id: "x", e: cible, local: true }];
  let vire = false;
  let tire = false;
  let alt = false;
  for (let k = 0; k < 600; k++) {
    const ent = piloteRobot(r, e, cible, v, k / 60, 1 / 60, hasard);
    vire ||= ent.gauche || ent.droite;
    alt ||= ent.monte || ent.frein;
    tire ||= ent.arme;
  }
  assert.ok(vire && alt && tire);
});
