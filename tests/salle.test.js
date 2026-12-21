import { test } from "node:test";
import assert from "node:assert/strict";
import { ABSENT_APRES, MAX_JOUEURS, codeValide, lireCode, lireMessage, nettoyerPseudo, nouveauCode, nouvelId, salle } from "../src/core/salle.js";

test("le code : 4 lettres sans I ni O, lu en majuscules", () => {
  for (let k = 0; k < 50; k++) assert.ok(codeValide(nouveauCode()));
  assert.equal(lireCode(" ab-c d9e"), "ABCD");
  assert.equal(codeValide("ABIO"), false);
  assert.equal(codeValide("ABC"), false);
});

test("le pseudo : 12 signes, sans caractères de contrôle, « Pilote » par défaut", () => {
  assert.equal(nettoyerPseudo("  Bulo  "), "Bulo");
  assert.equal(nettoyerPseudo("abcdefghijklmnop"), "abcdefghijkl");
  assert.equal(nettoyerPseudo("a\u0000b\u202ec"), "abc");
  assert.equal(nettoyerPseudo(""), "Pilote");
  assert.equal(nettoyerPseudo(null), "Pilote");
});

test("un message mal formé est ignoré, les nombres fous sont remis à zéro", () => {
  assert.equal(lireMessage("pos", null), null);
  assert.equal(lireMessage("pos", { id: "<script>" }), null);
  assert.equal(lireMessage("inconnu", { id: nouvelId() }), null);
  const p = lireMessage("pos", { id: "abcdef1234", x: "12", y: Infinity, z: 3, volant: 9, fini: null });
  assert.equal(p.x, 0);
  assert.equal(p.y, 0);
  assert.equal(p.z, 3);
  assert.equal(p.volant, 1);
  assert.equal(p.fini, null);
  const s = lireMessage("salut", { id: "abcdef1234", nom: "x".repeat(40), engin: "fusée", depuis: 5 });
  assert.equal(s.nom.length, 12);
  assert.equal(s.engin, "voiture");
  assert.equal(s.modele, "sportive");
  assert.equal(lireMessage("salut", { id: "abcdef1234", nom: "a", engin: "voiture", modele: "berline" }).modele, "berline");
});

test("la salle : l'ordre d'arrivée donne l'hôte et les places ; 6 au plus ; les absents partent", () => {
  const presents = new Map();
  const t = 1_000_000;
  ["c", "a", "g", "e", "b", "f", "d"].forEach((n, k) => presents.set(`joueur${n}`, { id: `joueur${n}`, depuis: [3, 1, 7, 5, 2, 6, 4][k], vu: t }));
  const s = salle(presents, t);
  assert.equal(s.joueurs.length, MAX_JOUEURS);
  assert.equal(s.hote, "joueura");
  assert.deepEqual(s.joueurs.map((j) => j.id), ["joueura", "joueurb", "joueurc", "joueurd", "joueure", "joueurf"]);
  assert.deepEqual(s.joueurs.map((j) => j.rang), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(s.refuses, ["joueurg"]);
  // L'hôte s'en va : le suivant prend la main, et le septième entre.
  presents.get("joueura").vu = t - ABSENT_APRES - 1;
  const s2 = salle(presents, t);
  assert.equal(s2.hote, "joueurb");
  assert.ok(s2.joueurs.some((j) => j.id === "joueurg"));
});

test("les messages des armes : un tir vérifié, signé par son auteur", async () => {
  const { lireMessage } = await import("../src/core/salle.js");
  const ok = lireMessage("tir", { id: "abcdef12", pid: "abcdef12-3", arme: "bazooka", s: 100, lat: 2, y: 1, vs: 70, vy: 0, partie: 1 });
  assert.equal(ok.arme, "bazooka");
  assert.equal(lireMessage("tir", { id: "abcdef12", pid: "zzzzzz99-3", arme: "bazooka" }), null);
  assert.equal(lireMessage("tir", { id: "abcdef12", pid: "abcdef12-3", arme: "laser" }), null);
  assert.equal(lireMessage("boum", { id: "abcdef12", pid: "zzzzzz99-3" }).pid, "zzzzzz99-3");
  assert.equal(lireMessage("go", { id: "abcdef12", partie: 2, joueurs: [] }).armes, true);
  assert.equal(lireMessage("go", { id: "abcdef12", partie: 2, joueurs: [], armes: false }).armes, false);
});

test("les messages du vol libre : position sur l'île, missile signé, avion abattu, revanche", () => {
  const pos = lireMessage("pos", { id: "abcdef1234", x: 10, y: 40, z: -5, ile: 1, phase: "parachute", tire: 1, para: { x: 1, y: 2, z: 3, cap: 0.5, ouvert: 1, autre: "x" } });
  assert.equal(pos.ile, true);
  assert.equal(pos.phase, "parachute");
  assert.deepEqual(pos.para, { x: 1, y: 2, z: 3, cap: 0.5, ouvert: true });
  assert.equal(lireMessage("pos", { id: "abcdef1234", phase: "<script>" }).phase, "vol");
  assert.equal(lireMessage("pos", { id: "abcdef1234" }).ile, false);
  const tir = lireMessage("tirvol", { id: "abcdef1234", pid: "abcdef1234-3", x: 1, y: 2, z: 3, vx: 70, vy: 1e9, vz: 0 });
  assert.equal(tir.pid, "abcdef1234-3");
  assert.equal(tir.vy, 0);
  assert.equal(lireMessage("tirvol", { id: "abcdef1234", pid: "zzzzzz9999-3" }), null, "signé par son auteur");
  assert.deepEqual(lireMessage("boumvol", { id: "abcdef1234", pid: "zzzzzz9999-3", par: "zzzzzz9999", partie: 2 }), { id: "abcdef1234", partie: 2, pid: "zzzzzz9999-3", par: "zzzzzz9999" });
  assert.equal(lireMessage("boumvol", { id: "abcdef1234", par: "??" }).par, null);
  assert.equal(lireMessage("revanche", { id: "abcdef1234", dans: 99 }).dans, 10);
});
