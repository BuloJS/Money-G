// Les tremplins, vus comme des solides : jamais de téléportation (ni vers le
// haut par un côté, ni vers le bas en quittant un bord), une réception dans
// une pente qui descend relance, et les sauts ne dépendent pas de la fréquence
// d'image.
import { test } from "node:test";
import assert from "node:assert/strict";
import { capPiste, piste } from "../src/core/geographie.js";
import { decorCircuit } from "../src/core/decorCircuit.js";
import { nouvelleVoiture, pasVoiture } from "../src/core/voiture.js";
import { BOSSES, nouveauJetski, pas, tailleBosse } from "../src/core/jetski.js";
import { POINTS, bullePoints, enSousPas, gainPente, plateauTremplin, pointsSaut } from "../src/core/figures.js";

const DT = 1 / 60;
const gaz = { gauche: false, droite: false, frein: false, saut: false, gaz: true };

// Sur la ligne droite du départ (plate), un tremplin à nous, posé `d` m devant.
function banc(d = 16, forme = {}) {
  const i = 5;
  const p = piste()[i];
  const cap = capPiste(i);
  const b = { x: p.x + Math.sin(cap) * d, z: p.z + Math.cos(cap) * d, rot: cap, longueur: 4.2, largeur: 3.4, hauteur: 0.9, ...forme };
  return { p, cap, b };
}
const point = (b, u, w) => ({ x: b.x + u * Math.sin(b.rot) + w * Math.cos(b.rot), z: b.z + u * Math.cos(b.rot) - w * Math.sin(b.rot) });

// Le plus grand saut de hauteur d'une image à l'autre, roues au sol.
function sautsAuSol(s, n, faire) {
  let pire = 0;
  for (let k = 0; k < n; k++) {
    const r = faire(s, k);
    if (!s.enLair && !r.etat.enLair) pire = Math.max(pire, Math.abs(r.etat.y - s.y));
    s = r.etat;
  }
  return pire;
}

test("rampes : par le côté, à mi-pente, on ne monte pas d'un coup sur un tremplin (voiture)", () => {
  const { b } = banc(0, { longueur: 7, largeur: 4.2, hauteur: 1.7, mega: true });
  for (const u of [-2.4, -1.6, 1.6, 2.4]) {
    for (const angle of [0.6, 0.9, 1.2, Math.PI / 2]) {
      for (const cote of [-1, 1]) {
        // Arrivée de biais vers le point (u, 0), depuis le côté `cote`.
        const cible = point(b, u, 0);
        const depart = point(b, u + Math.sign(u) * Math.cos(angle) * 6, cote * Math.sin(angle) * 6);
        const s0 = { ...nouvelleVoiture({ ...depart, cap: Math.atan2(cible.x - depart.x, cible.z - depart.z) }), v: 22, sol: "piste" };
        const pire = sautsAuSol(s0, 90, (s, k) => pasVoiture(s, gaz, DT, k * DT, [], [b]));
        assert.ok(pire < 0.45, `u ${u}, angle ${angle.toFixed(2)}, côté ${cote} : marche de ${pire.toFixed(2)} m`);
      }
    }
  }
});

test("rampes : quitter un tremplin par son bord, c'est tomber, pas se retrouver d'un coup au sol", () => {
  const { b } = banc(0, { longueur: 7, largeur: 4.2, hauteur: 1.7, mega: true });
  const sol = 0; // la ligne droite est plate
  const depart = point(b, 0, 0);
  // Posée sur le plateau, elle part en travers.
  let s = { ...nouvelleVoiture({ ...depart, cap: b.rot + Math.PI / 2 }), v: 4, sol: "piste", y: sol + b.hauteur, rampe: b.hauteur };
  let tombee = false;
  let posee = false;
  let pire = 0;
  for (let k = 0; k < 75 && !posee; k++) {
    const r = pasVoiture(s, gaz, DT, k * DT, [], [b]);
    if (!s.enLair && !r.etat.enLair) pire = Math.max(pire, s.y - r.etat.y);
    if (r.evenements.some((e) => e.type === "chute")) tombee = true;
    posee = r.evenements.some((e) => e.type === "atterrissage");
    s = r.etat;
  }
  assert.ok(tombee, "elle tombe du bord");
  assert.ok(pire < 0.35, `pas de marche vers le bas (${pire.toFixed(2)} m)`);
  assert.ok(posee && s.y < sol + 0.6, "et se pose en bas");
});

test("rampes : le tremplin de sortie, pris à contresens, se monte comme un autre (pas de saut de côté)", () => {
  const { b, cap } = banc(16, { longueur: 4, largeur: 2, hauteur: 2.2, sortie: true });
  let s = { ...nouvelleVoiture({ ...point(b, 14, 0), cap: cap + Math.PI }), v: 18, sol: "piste" };
  const types = [];
  let ecart = 0;
  for (let k = 0; k < 90; k++) {
    const avant = s;
    const r = pasVoiture(s, gaz, DT, k * DT, [], [b]);
    s = r.etat;
    types.push(...r.evenements.map((e) => e.type));
    ecart = Math.max(ecart, Math.hypot(s.x - avant.x, s.z - avant.z));
  }
  assert.ok(!types.includes("sortie"), "pas d'éjection vers la mer à contresens");
  assert.ok(types.includes("bosse"), "il fait décoller comme un tremplin");
  assert.ok(ecart < 0.6, `aucun saut de côté (${ecart.toFixed(2)} m en une image)`);
});

test("rampes : posée pile dans une pente qui descend, la voiture repart plus vite (et le dit)", () => {
  // Un premier tremplin fait sauter ; un second, plus loin, offre son dos à la réception.
  const { b: a, cap } = banc(16);
  const seul = (() => {
    let s = { ...nouvelleVoiture({ ...point(a, -14, 0), cap }), v: 22, sol: "piste" };
    for (let k = 0; k < 240; k++) {
      const r = pasVoiture(s, gaz, DT, k * DT, [], [a]);
      s = r.etat;
      const at = r.evenements.find((e) => e.type === "atterrissage");
      if (at) return { s, at };
    }
    return null;
  })();
  assert.ok(seul, "le premier saut retombe");
  assert.equal(seul.at.pente, false, "sur du plat, pas de bonus");
  // Le dos du second tremplin là où elle se posait.
  const ici = { x: seul.s.x, z: seul.s.z };
  // Long et bas : la voiture passe au-dessus de sa montée et se pose sur son dos.
  const dos = { longueur: 8, largeur: 4, hauteur: 0.5 };
  const milieuDuDos = plateauTremplin(dos) + 2.2;
  const b = { ...dos, rot: cap, x: ici.x - Math.sin(cap) * milieuDuDos, z: ici.z - Math.cos(cap) * milieuDuDos };
  let s = { ...nouvelleVoiture({ ...point(a, -14, 0), cap }), v: 22, sol: "piste" };
  let at = null;
  let vAvant = 0;
  for (let k = 0; k < 240 && !at; k++) {
    vAvant = s.v;
    const r = pasVoiture(s, gaz, DT, k * DT, [], [a, b]);
    s = r.etat;
    at = r.evenements.find((e) => e.type === "atterrissage");
  }
  assert.ok(at, "elle se pose");
  assert.equal(at.pente, true, "posée dans la pente");
  assert.ok(s.v > vAvant + 0.5, `elle repart plus vite (${vAvant.toFixed(1)} → ${s.v.toFixed(1)})`);
  assert.ok(at.points >= POINTS.pente);
  assert.match(bullePoints(at).detail, /pente/);
});

test("rampes : la pente de réception ne compte que si elle descend dans le sens de la marche", () => {
  const e = { x: 0, z: 0, cap: 0 };
  const descend = (x, z) => -0.5 * z; // descend vers +z, le sens de la marche
  assert.ok(gainPente(e, -8, descend) > 1);
  assert.equal(gainPente(e, -8, (x, z) => 0.5 * z), 0, "une montée : rien");
  assert.equal(gainPente(e, -8, () => 0), 0, "du plat : rien");
  assert.equal(gainPente(e, 2, descend), 0, "en montant : rien");
  assert.ok(gainPente(e, -40, descend) <= 5, "plafonné");
  assert.equal(pointsSaut({ vrille: 0, tonneau: 0, salto: 0 }, 1, 1, true), POINTS.pente);
  assert.equal(pointsSaut({ vrille: 0, tonneau: 0, salto: 0 }, 1, 1, false), 0);
});

test("rampes : en petits pas fixes, un saut a la même hauteur à 30 ou à 144 images par seconde", () => {
  const { b, cap } = banc(16, { longueur: 7, largeur: 4.2, hauteur: 1.7, mega: true });
  const sommet = (fps) => {
    const dt = 1 / fps;
    let s = { ...nouvelleVoiture({ ...point(b, -14, 0), cap }), v: 24, sol: "piste" };
    let top = 0;
    for (let k = 0; k < 4 * fps; k++) {
      s = enSousPas(pasVoiture, s, gaz, dt, k * dt, [[], [b]]).etat;
      if (s.enLair) top = Math.max(top, s.y);
    }
    return top;
  };
  const ref = sommet(144);
  for (const fps of [20, 30, 60]) {
    const h = sommet(fps);
    assert.ok(Math.abs(h - ref) / ref < 0.03, `${fps} i/s : ${h.toFixed(2)} m contre ${ref.toFixed(2)} m`);
  }
  // Un appui (saut) ne compte qu'une fois, même découpé en plusieurs pas.
  let s = { ...nouvelleVoiture({ ...point(b, -40, 0), cap }), v: 10, sol: "piste" };
  const r = enSousPas(pasVoiture, s, { ...gaz, saut: true }, 1 / 20, 0, [[], [b]]);
  assert.equal(r.evenements.filter((e) => e.type === "saut").length, 1);
  assert.equal(r.evenements.filter((e) => e.type === "figure").length, 0, "pas de vrille lancée par le même appui");
});

test("rampes : le jet ski non plus ne monte pas d'un coup sur une bosse, ni n'en retombe d'un coup", () => {
  const T = BOSSES.map((b) => ({ ...b, ...tailleBosse(b) }));
  for (const b of T) {
    for (const angle of [0.5, 0.9, 1.3, Math.PI / 2, 2.2, Math.PI]) {
      for (const w0 of [-1.2, 0, 1.2]) {
        const cible = point(b, 0.6, w0);
        const cap = b.rot + angle;
        const depart = { x: cible.x - Math.sin(cap) * 9, z: cible.z - Math.cos(cap) * 9 };
        const s0 = { ...nouveauJetski(0), ...depart, cap, v: 13 };
        const pire = sautsAuSol(s0, 150, (s, k) => pas(s, gaz, DT, k * DT));
        assert.ok(pire < 0.45, `bosse ${b.x},${b.z} angle ${angle.toFixed(2)} w ${w0} : marche de ${pire.toFixed(2)} m`);
      }
    }
  }
});
