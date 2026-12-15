import { test } from "node:test";
import assert from "node:assert/strict";
import { mesure } from "../src/ui/format.js";

test("mesure accorde l'unité : singulier pour 0 et 1", () => {
  assert.equal(mesure(1, "quêtes"), "1 quête");
  assert.equal(mesure(0, "lieux"), "0 lieu");
  assert.equal(mesure(2, "séries"), "2 séries");
  assert.equal(mesure(150, "lieux").replace(/\s/g, " "), "150 lieux");
});
