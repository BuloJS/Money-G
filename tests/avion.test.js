import { test } from "node:test";
import assert from "node:assert/strict";
import { AVION, noterVol, nouvelAvion, pasAvion } from "../src/core/avion.js";
import {
  SECRET, departAvion, distanceTerre, hangarSecret, hauteurSol, ileSecrete, surface, versPisteAvion,
} from "../src/core/geographie.js";
import { decorCircuit } from "../src/core/decorCircuit.js";
import { acheterDeco, offreDeco } from "../src/core/achats.js";
import { nouvelleVoiture, pasVoiture } from "../src/core/voiture.js";
import { validerJeux } from "../src/core/jetski.js";
import { sortieCratere } from "../src/core/dessous.js";

const DT = 1 / 60;
const rien = { gauche: false, droite: false, frein: false, monte: false, boost: false };
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const obstacles = decorCircuit().obstacles;

// Fait voler `s` avec le pilote `pilote(s, t)` jusqu'à `fin(s)` ; renvoie
// l'état et les événements.
function voler(s, pilote, { duree = 60, fin = () => false } = {}) {
  const evenements = [];
  let t = 0;
  for (let k = 0; k < duree / DT; k++) {
    t += DT;
    const r = pasAvion(s, { ...rien, ...pilote(s, t) }, DT, obstacles);
    s = r.etat;
    evenements.push(...r.evenements);
    if (fin(s, r.evenements)) break;
  }
  return { s, evenements, types: evenements.map((e) => e.type) };
}

test("aérodrome : la piste est de la route, le départ dessus, le hangar ouvert vers elle", () => {
  const d = departAvion();
  assert.equal(surface(d.x, d.z), "route");
  const { u, w } = versPisteAvion(d.x, d.z);
  assert.ok(Math.abs(w) < 0.01 && u < SECRET.aerodrome.u0 + 5);
  const h = hangarSecret();
  assert.equal(h.murs.length, 3);
  assert.ok(h.dedans(h.x, h.z));
  // Les murs ne ferment pas le côté de la piste : on y entre en voiture.
  const S = ileSecrete();
  const devant = S.depuis(SECRET.hangar.u, SECRET.hangar.w + SECRET.hangar.large / 2 + 2);
  assert.ok(!h.dedans(devant.x, devant.z));
  assert.ok(distanceTerre(d.x, d.z) < 0);
  assert.ok(distanceTerre(0, 0) < 0);
  assert.ok(distanceTerre(200, 200) > 100);
});

test("décollage : il roule tout seul ; ⤴ le lève une fois assez vite, sinon il se lève au bout de la piste", () => {
  // Sans rien toucher : au bout de la piste, tout seul.
  const seul = voler(nouvelAvion(), () => ({}), { duree: 15, fin: (s) => s.phase === "vol" });
  assert.equal(seul.s.phase, "vol");
  assert.ok(seul.evenements.find((e) => e.type === "decollage").auto);
  assert.ok(versPisteAvion(seul.s.x, seul.s.z).u > SECRET.aerodrome.u1 - 7);
  // ⤴ tenu dès le début : il attend d'avoir la vitesse.
  const tenu = voler(nouvelAvion(), () => ({ monte: true }), { duree: 15, fin: (s) => s.phase === "vol" });
  assert.ok(tenu.s.v >= AVION.decollage);
  assert.ok(versPisteAvion(tenu.s.x, tenu.s.z).u < versPisteAvion(seul.s.x, seul.s.z).u - 10);
  // Puis il monte, sans se reposer aussitôt.
  const apres = voler(tenu.s, () => ({}), { duree: 3 });
  assert.ok(apres.s.y - hauteurSol(apres.s.x, apres.s.z) > 4);
  assert.ok(!apres.types.includes("pose"));
});

test("en vol : un côté le fait virer en penchant, ⤴ monte, les deux côtés descendent, lâché il se remet à plat", () => {
  const { s: enVol } = voler(nouvelAvion(), (s) => ({ monte: s.y < 20 }), { duree: 20, fin: (s) => s.y >= 20 });
  const cap0 = enVol.cap;
  const { s: vire } = voler(enVol, () => ({ droite: true }), { duree: 1 });
  assert.ok(vire.roulis > 0.3);
  assert.ok(angle(vire.cap - cap0) < -0.3); // à droite : le cap diminue
  const { s: plat } = voler(vire, () => ({}), { duree: 2 });
  assert.ok(Math.abs(plat.roulis) < 0.05);
  const { s: monte } = voler(plat, () => ({ monte: true }), { duree: 1.5 });
  assert.ok(monte.y > plat.y + 3);
  const { s: descend } = voler(monte, () => ({ gauche: true, droite: true }), { duree: 1.5 });
  assert.ok(descend.y < monte.y - 3);
  // Le plafond.
  const { s: haut } = voler(descend, () => ({ monte: true }), { duree: 25 });
  assert.ok(haut.y < AVION.plafond + 2);
  // Le boost : plus vite.
  const { s: vite } = voler(haut, () => ({ boost: true }), { duree: 2 });
  assert.ok(vite.v > AVION.croisiere + 3);
});

test("atterrissage : revenir dans l'axe, bas, et l'aide pose l'avion sur la piste", () => {
  const capPiste = ileSecrete().cap;
  let etape = "monte";
  const { evenements, s } = voler(nouvelAvion(), (s) => {
    const { u, w } = versPisteAvion(s.x, s.z);
    if (s.phase === "sol") return { monte: true };
    if (etape === "monte") {
      if (u > 95) etape = "virage";
      return { monte: s.y < 25 };
    }
    if (etape === "virage") {
      if (Math.abs(angle(s.cap - (capPiste + Math.PI))) < 0.25) etape = "retour";
      return { gauche: true };
    }
    // Dans l'axe, en sens inverse, en descendant vers 7 m.
    const tourne = angle(capPiste + Math.PI - s.cap) - Math.atan2(-w, 25);
    return { gauche: tourne > 0.08, droite: tourne < -0.08, frein: s.y - hauteurSol(s.x, s.z) > 7 };
  }, { duree: 60, fin: (s, ev) => ev.some((e) => e.type === "pose" || e.type === "crash") });
  const types = evenements.map((e) => e.type);
  assert.ok(types.includes("aide"), "l'aide s'est déclenchée");
  const pose = evenements.find((e) => e.type === "pose");
  assert.ok(pose, `posé (et pas ${types.at(-1)})`);
  assert.ok(pose.surPiste);
  assert.ok(pose.duree > 10);
  assert.equal(s.poses, 1);
  assert.equal(s.plusLong, pose.duree);
  // Puis il ralentit et s'arrête ; ⤴ relance la course.
  const { s: arret } = voler(s, () => ({}), { duree: 8, fin: (x) => x.v === 0 });
  assert.equal(arret.v, 0);
  assert.equal(arret.phase, "sol");
  const relance = voler(arret, () => ({ monte: true }), { duree: 0.5 });
  assert.ok(relance.types.includes("relance"));
  assert.ok(relance.s.v > 0);
});

test("crash : le volcan, l'eau ou trop dur → parachute, puis fin du vol", () => {
  // Droit sur le volcan, bas.
  const S = ileSecrete();
  const v = SECRET.volcan;
  const depart = S.depuis(v.u, v.w + v.rayon + 14); // par le côté (pas par la falaise de la cascade)
  const vise = S.depuis(v.u, v.w);
  const cap = Math.atan2(vise.x - depart.x, vise.z - depart.z);
  const base = { ...nouvelAvion(), x: depart.x, z: depart.z, y: 4, cap, v: 20, phase: "vol" };
  const volcan = voler(base, () => ({}), { duree: 5, fin: (s) => s.phase !== "vol" });
  assert.equal(volcan.evenements.find((e) => e.type === "crash")?.raison, "relief");
  assert.ok(volcan.s.parachute);
  // Au-dessus de la mer, en piqué.
  const mer = voler({ ...nouvelAvion(), x: 150, z: 150, y: 10, cap: 0, v: 20, phase: "vol" }, () => ({ frein: true }), { duree: 6, fin: (s) => s.phase !== "vol" });
  assert.equal(mer.evenements.find((e) => e.type === "crash")?.raison, "eau");
  // Sur la piste, mais en piqué : trop dur.
  // (au milieu de la piste : l'aide, qui s'enclenche avant le seuil, n'y est pas)
  const d = { ...S.depuis(-30, SECRET.aerodrome.w), cap: S.cap };
  const dur = voler({ ...nouvelAvion(), x: d.x, z: d.z, y: 8, cap: d.cap, v: 25, phase: "vol" }, () => ({ frein: true }), { duree: 6, fin: (s) => s.phase !== "vol" });
  assert.equal(dur.evenements.find((e) => e.type === "crash")?.raison, "dur");
  // Le parachute se pose : le vol est fini.
  const fin = voler(volcan.s, () => ({}), { duree: 40, fin: (s) => s.phase === "fini" });
  assert.equal(fin.s.phase, "fini");
  assert.ok(fin.types.includes("voile"));
  assert.ok(fin.evenements.some((e) => e.type === "fin"));
});

test("au bout de la course souterraine : l'avion jaillit du cratère, déjà en vol, et monte sans toucher le volcan", () => {
  const d = sortieCratere();
  const s0 = nouvelAvion(d);
  assert.equal(s0.phase, "vol");
  assert.ok(s0.y > hauteurSol(d.x, d.z) + 4);
  // Lâché : il monte, puis file vers le village sans s'écraser.
  const r = voler(s0, () => ({}), { duree: 6 });
  assert.ok(!r.types.includes("crash"), r.types.join(","));
  assert.ok(r.s.y > s0.y + 3);
  assert.equal(r.s.phase, "vol");
});

test("crash : un bâtiment arrête l'avion, pas un arbre", () => {
  const tour = { x: 0, z: 30, rot: 0, hx: 2, hz: 2, h: 10 };
  const arbre = { x: 0, z: 30, r: 0.6, h: 99 };
  const base = { ...nouvelAvion(), x: 0, z: 0, y: 5, cap: 0, v: 20, phase: "vol" };
  const contre = (o) => {
    let s = base;
    for (let k = 0; k < 120 && s.phase === "vol"; k++) s = pasAvion(s, { ...rien, monte: false }, DT, [o]).etat;
    return s.phase;
  };
  assert.equal(contre(tour), "parachute");
  assert.equal(contre(arbre), "vol");
  // Au-dessus du toit : on passe.
  assert.equal(contre({ ...tour, h: 3 }), "vol");
});

test("limite : trop loin des îles, il fait demi-tour tout seul", () => {
  const S = ileSecrete();
  const loin = S.depuis(-40, -110);
  const cap = Math.atan2(loin.x - S.centre.x, loin.z - S.centre.z); // vers le large
  const r = voler({ ...nouvelAvion(), x: loin.x, z: loin.z, y: 20, cap, v: 22, phase: "vol" }, () => ({}), { duree: 20 });
  assert.ok(r.types.includes("limite"));
  assert.ok(distanceTerre(r.s.x, r.s.z) < AVION.horsZone + 5);
});

test("boutique : l'avion n'apparaît qu'après la découverte, 3 000 pièces, une fois", () => {
  const etat = { journal: [] };
  const riche = { pieces: 5000, tickets: 0 };
  const cache = offreDeco("avion", etat.journal, riche);
  assert.ok(cache.cachee);
  assert.throws(() => acheterDeco(etat, "avion", riche, "2026-12-16"), /île secrète/);
  const offre = offreDeco("avion", etat.journal, riche, { secret: true });
  assert.equal(offre.deco.prix, 3000);
  assert.ok(offre.possible && !offre.cachee);
  assert.match(offreDeco("avion", etat.journal, { pieces: 1000, tickets: 0 }, { secret: true }).raison, /manque 2000/);
  const { etat: apres } = acheterDeco(etat, "avion", riche, "2026-12-16", { secret: true });
  assert.ok(offreDeco("avion", apres.journal, riche, { secret: true }).posee);
  assert.throws(() => acheterDeco(apres, "avion", riche, "2026-12-16", { secret: true }), /Déjà/);
});

test("voiture : entrer dans le hangar le signale (une fois par passage)", () => {
  const h = hangarSecret();
  const S = ileSecrete();
  const depart = S.depuis(SECRET.hangar.u, SECRET.hangar.w + 9);
  const cap = Math.atan2(h.x - depart.x, h.z - depart.z);
  let s = { ...nouvelleVoiture({ ...depart, cap }), v: 6 };
  const types = [];
  for (let k = 0; k < 150; k++) {
    const r = pasVoiture(s, { gauche: false, droite: false, frein: false, saut: false, gaz: true }, DT, k * DT, obstacles);
    s = r.etat;
    types.push(...r.evenements.map((e) => e.type));
  }
  assert.equal(types.filter((t) => t === "hangar").length, 1);
});

test("records : atterrissages et plus long vol, gardés et validés", () => {
  assert.deepEqual(validerJeux({}).avion, { poses: 0, plusLong: 0 });
  assert.deepEqual(validerJeux({ avion: { poses: -3, plusLong: "x" } }).avion, { poses: 0, plusLong: 0 });
  const un = noterVol({ jeux: {} }, { poses: 2, plusLong: 31.24 }, validerJeux);
  assert.deepEqual(un.jeux.avion, { poses: 2, plusLong: 31.2 });
  const deux = noterVol(un, { poses: 1, plusLong: 12 }, validerJeux);
  assert.deepEqual(deux.jeux.avion, { poses: 3, plusLong: 31.2 });
  assert.equal(noterVol(deux, { poses: 0, plusLong: 5 }, validerJeux), null);
});

test("avion : siège éjectable en vol, l'avion vide pique jusqu'au sol", () => {
  let s = { ...nouvelAvion(), phase: "vol", y: 40, v: 25 };
  const r = pasAvion(s, { ejecter: true }, 1 / 60);
  assert.equal(r.etat.phase, "parachute");
  assert.ok(r.evenements.some((e) => e.type === "crash" && e.raison === "ejection"));
  assert.equal(r.etat.epave.pose, false);
  s = r.etat;
  for (let k = 0; k < 60 * 8 && !s.epave.pose; k++) s = pasAvion(s, {}, 1 / 60).etat;
  assert.ok(s.epave.pose, "posé ou à l'eau");
});

test("avion : au sol face à la mer, il se tourne vers la terre et repart", () => {
  const S = ileSecrete();
  const p = S.depuis(SECRET.aerodrome.u0 + 6, 0);
  // On roule vers le large jusqu'au bord.
  let cap = Math.atan2(p.x - S.centre.x, p.z - S.centre.z);
  let { x, z } = p;
  while (surface(x + Math.sin(cap), z + Math.cos(cap)) !== null) {
    x += Math.sin(cap) * 0.5;
    z += Math.cos(cap) * 0.5;
  }
  let s = { ...nouvelAvion(), x, z, cap, v: 0, roule: false };
  for (let k = 0; k < 180; k++) s = pasAvion(s, { monte: true }, 1 / 60).etat;
  assert.ok(Math.hypot(s.x - x, s.z - z) > 3, `il repart (${Math.hypot(s.x - x, s.z - z).toFixed(1)} m)`);
});
