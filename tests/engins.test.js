// La moto, le scooter et le kart : la conduite de la voiture, avec leur
// caractère (vitesse, virage, drift, sauts), le penché et la roue arrière.
import { test } from "node:test";
import assert from "node:assert/strict";
import { capPiste, hauteurSol, piste } from "../src/core/geographie.js";
import { CABRE, DEPART_ENGIN, DEPART_GARAGE, ENGINS, nouvelleVoiture, pasVoiture, penche } from "../src/core/voiture.js";

const DT = 1 / 60;
const plancher = { gauche: false, droite: false, frein: false, saut: false, gaz: true, boost: false };

// Sur la ligne droite du départ, lancé à v, sans tremplin devant.
function surLaDroite(type, v = 0) {
  const p = piste()[5];
  return { ...nouvelleVoiture({ x: p.x, z: p.z, cap: capPiste(5) }, {}, type), v, sol: "piste" };
}

function rouler(s, entrees, secondes, garder = false) {
  const evenements = [];
  const x = s.x;
  const z = s.z;
  for (let i = 0; i < Math.round(secondes / DT); i++) {
    const r = pasVoiture(s, typeof entrees === "function" ? entrees(i, s) : entrees, DT, i * DT, []);
    s = r.etat;
    evenements.push(...r.evenements);
    // Sur place (même sol plat) : on ne mesure que la vitesse.
    if (garder) Object.assign(s, { x, z, y: hauteurSol(x, z), dir: s.cap });
  }
  return { s, evenements };
}

test("chaque engin naît avec son type ; inconnu, c'est la voiture", () => {
  for (const type of Object.keys(ENGINS)) assert.equal(nouvelleVoiture(DEPART_GARAGE, {}, type).engin, type);
  assert.equal(nouvelleVoiture(DEPART_GARAGE, {}, "tracteur").engin, "voiture");
  assert.equal(nouvelleVoiture().engin, "voiture");
});

test("vitesse de pointe : moto > voiture > kart > scooter", () => {
  const pointe = (type) => rouler(surLaDroite(type), plancher, 8, true).s.v;
  const v = Object.fromEntries(Object.keys(ENGINS).map((t) => [t, pointe(t)]));
  assert.ok(v.moto > v.voiture + 1, JSON.stringify(v));
  assert.ok(v.voiture > v.kart, JSON.stringify(v));
  assert.ok(v.kart > v.scooter + 1, JSON.stringify(v));
  assert.ok(v.scooter > 15, "le scooter reste amusant");
});

test("le kart et le scooter tournent plus court que la voiture", () => {
  const tour = (type) => {
    const s0 = surLaDroite(type, 12);
    const { s } = rouler(s0, { ...plancher, droite: true }, 0.8);
    return Math.abs(Math.atan2(Math.sin(s.cap - s0.cap), Math.cos(s.cap - s0.cap)));
  };
  const voiture = tour("voiture");
  assert.ok(tour("kart") > voiture * 1.2);
  assert.ok(tour("scooter") > voiture * 1.15);
});

test("le kart drifte plus que la voiture, et le drift lui coûte moins de vitesse", () => {
  const virage = (type) => {
    let glisse = 0;
    const { s } = rouler(surLaDroite(type, 20), (i, e) => {
      glisse = Math.max(glisse, Math.abs(e.glisse ?? 0));
      return { ...plancher, droite: true };
    }, 0.6);
    return { glisse, v: s.v };
  };
  const voiture = virage("voiture");
  const kart = virage("kart");
  assert.ok(kart.glisse > voiture.glisse * 1.3, `${kart.glisse} vs ${voiture.glisse}`);
  assert.ok(kart.v > 17, `le kart garde son élan : ${kart.v}`);
});

test("au boost, un deux-roues lève la roue avant, et la repose en lâchant", () => {
  for (const type of ["moto", "scooter"]) {
    let { s } = rouler(surLaDroite(type, 10), { ...plancher, boost: true }, 1, true);
    assert.ok(s.cabre > 0.9, `${type} cabre ${s.cabre}`);
    s = rouler(s, plancher, 1, true).s;
    assert.ok(s.cabre < 0.05, `${type} repose ${s.cabre}`);
  }
  assert.equal(rouler(surLaDroite("voiture", 10), { ...plancher, boost: true }, 1, true).s.cabre, 0);
  assert.equal(rouler(surLaDroite("kart", 10), { ...plancher, boost: true }, 1, true).s.cabre, 0);
  assert.ok(CABRE.monte > 1);
});

test("un deux-roues se penche dans le virage, d'autant plus qu'il va vite", () => {
  const moto = { ...surLaDroite("moto", 20), volant: 1 };
  assert.ok(penche(moto) > 0.4 && penche(moto) <= 0.6);
  assert.ok(penche({ ...moto, volant: -1 }) < -0.4);
  assert.ok(Math.abs(penche({ ...moto, v: 4 })) < Math.abs(penche(moto)));
  assert.equal(penche({ ...moto, v: 0 }), 0);
  assert.equal(penche({ ...moto, enLair: true }), 0);
  assert.equal(penche({ ...surLaDroite("voiture", 20), volant: 1 }), 0);
  assert.equal(penche({ ...surLaDroite("kart", 20), volant: 1 }), 0);
});

test("le kart saute moins haut que la voiture ; la moto un peu plus", () => {
  const apex = (type) => {
    let haut = 0;
    const sol = surLaDroite(type, 10);
    rouler(sol, (i, e) => {
      haut = Math.max(haut, e.y - hauteurSol(e.x, e.z));
      return { ...plancher, saut: i === 0 };
    }, 1.2);
    return haut;
  };
  const voiture = apex("voiture");
  assert.ok(apex("kart") < voiture * 0.7);
  assert.ok(apex("moto") > voiture);
});

test("plouf : on repart avec le même engin, sur la route, pas dans la voiture garée", () => {
  // Lancé en l'air au-dessus de l'eau, à côté du pont.
  for (const [type, depart] of [["scooter", DEPART_ENGIN], ["voiture", DEPART_GARAGE]]) {
    const s0 = { ...nouvelleVoiture(DEPART_GARAGE, {}, type), x: 40, z: 60, y: 3, vy: 0, enLair: true, v: 5 };
    let s = s0;
    let plouf = false;
    for (let i = 0; i < 120 && !plouf; i++) {
      const r = pasVoiture(s, plancher, DT, i * DT, []);
      s = r.etat;
      plouf = r.evenements.some((e) => e.type === "plouf");
    }
    assert.ok(plouf, type);
    assert.equal(s.engin, type);
    assert.equal(s.x, depart.x);
    assert.equal(s.z, depart.z);
  }
});
