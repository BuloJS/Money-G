import { test } from "node:test";
import assert from "node:assert/strict";
import { avecPieces, echapper, poserTexte } from "../src/ui/icones.js";

test("la pièce dessinée remplace l'emoji, le texte reste échappé", () => {
  assert.match(avecPieces("+10 🪙"), /^\+10 <i class="piece"/);
  assert.equal(echapper('<b>"x"</b>'), "&lt;b&gt;&quot;x&quot;&lt;/b&gt;");
});

test("poserTexte renvoie l'élément (utilisé pour remplir une liste)", () => {
  const el = { innerHTML: "" };
  assert.equal(poserTexte(el, "+5 🪙 <script>"), el);
  assert.match(el.innerHTML, /class="piece".*&lt;script&gt;/);
});
