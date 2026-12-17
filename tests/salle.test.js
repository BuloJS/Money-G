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
});

test("la salle : l'ordre d'arrivée donne l'hôte et les places ; 4 au plus ; les absents partent", () => {
  const presents = new Map();
  const t = 1_000_000;
  ["c", "a", "e", "b", "d"].forEach((n, k) => presents.set(`joueur${n}`, { id: `joueur${n}`, depuis: [3, 1, 5, 2, 4][k], vu: t }));
  const s = salle(presents, t);
  assert.equal(s.joueurs.length, MAX_JOUEURS);
  assert.equal(s.hote, "joueura");
  assert.deepEqual(s.joueurs.map((j) => j.id), ["joueura", "joueurb", "joueurc", "joueurd"]);
  assert.deepEqual(s.joueurs.map((j) => j.rang), [0, 1, 2, 3]);
  assert.deepEqual(s.refuses, ["joueure"]);
  // L'hôte s'en va : le suivant prend la main, et le cinquième entre.
  presents.get("joueura").vu = t - ABSENT_APRES - 1;
  const s2 = salle(presents, t);
  assert.equal(s2.hote, "joueurb");
  assert.ok(s2.joueurs.some((j) => j.id === "joueure"));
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
