import { test } from "node:test";
import assert from "node:assert/strict";
import { ajouter, basculerMelange, choisir, enCours, nouvelleListe, precedent, retirer, suivant, titreDepuisFichier } from "../src/core/playlist.js";

const hasard = (() => {
  let g = 3;
  return () => ((g = (g * 16807) % 2147483647) / 2147483647);
})();

test("le titre vient du nom du fichier, sans extension ni tirets bas", () => {
  assert.equal(titreDepuisFichier("Mon_son__prefere.mp3"), "Mon son prefere");
  assert.equal(titreDepuisFichier("titre.m4a"), "titre");
  assert.equal(titreDepuisFichier(""), "Sans titre");
});

test("suivant et précédent bouclent ; choisir saute à un morceau", () => {
  let l = nouvelleListe(["a", "b", "c"]);
  assert.equal(enCours(l), "a");
  l = suivant(suivant(l));
  assert.equal(enCours(l), "c");
  l = suivant(l);
  assert.equal(enCours(l), "a");
  l = precedent(l);
  assert.equal(enCours(l), "c");
  l = choisir(l, "b");
  assert.equal(enCours(l), "b");
  assert.equal(enCours(nouvelleListe([])), null);
});

test("mélanger garde le morceau en cours et tous les morceaux, une fois chacun", () => {
  let l = choisir(nouvelleListe(["a", "b", "c", "d", "e"]), "c");
  l = basculerMelange(l, hasard);
  assert.ok(l.melange);
  assert.equal(enCours(l), "c");
  assert.deepEqual([...l.ordre].sort(), ["a", "b", "c", "d", "e"]);
  l = basculerMelange(l, hasard);
  assert.deepEqual(l.ordre, ["a", "b", "c", "d", "e"]);
  assert.equal(enCours(l), "c");
});

test("ajouter à la fin (sans doublon) ; retirer garde le morceau en cours", () => {
  let l = nouvelleListe(["a", "b"]);
  l = ajouter(l, ["b", "c"]);
  assert.deepEqual(l.ordre, ["a", "b", "c"]);
  l = choisir(l, "c");
  l = retirer(l, "a");
  assert.equal(enCours(l), "c");
  l = retirer(l, "c");
  assert.equal(enCours(l), "b");
  l = retirer(l, "b");
  assert.equal(enCours(l), null);
});

test("lienYoutube : les formes courantes de liens", async () => {
  const { lienYoutube } = await import("../src/core/playlist.js");
  assert.deepEqual(lienYoutube("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), { video: "dQw4w9WgXcQ", liste: null });
  assert.deepEqual(lienYoutube("https://youtu.be/dQw4w9WgXcQ?si=abc"), { video: "dQw4w9WgXcQ", liste: null });
  assert.deepEqual(lienYoutube("youtube.com/shorts/dQw4w9WgXcQ"), { video: "dQw4w9WgXcQ", liste: null });
  assert.deepEqual(lienYoutube("https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabcdefghijkl"), { video: "dQw4w9WgXcQ", liste: "PLabcdefghijkl" });
  assert.deepEqual(lienYoutube("https://m.youtube.com/playlist?list=PLabcdefghijkl"), { video: null, liste: "PLabcdefghijkl" });
  assert.deepEqual(lienYoutube("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ"), { video: "dQw4w9WgXcQ", liste: null });
  assert.deepEqual(lienYoutube("dQw4w9WgXcQ"), { video: "dQw4w9WgXcQ", liste: null });
  assert.equal(lienYoutube("https://exemple.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(lienYoutube("bonjour"), null);
  assert.equal(lienYoutube(""), null);
});
