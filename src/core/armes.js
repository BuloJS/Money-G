// Les armes du circuit souterrain (mode « Bagarre » en solo, contre trois
// robots, et entre amis si l'hôte les laisse) : des caisses d'armes en
// travers de la piste, une arme à la fois, tirée au sort selon la place (le
// dernier a plus souvent les fortes). Six armes, sans rien de futuriste :
// bazooka, sniper, grenade, dynamite, blindage, nitro.
//
// Touché, on part en vrille sur place (environ 2 s de perdues) ; la grenade
// pousse aussi sur le côté (près d'un vide, on peut y tomber). Règles pures :
// tout se passe dans le repère de la piste (s, lat, y). Chaque joueur ne
// règle que ses propres bolides (le sien, et ses robots) : les tirs des
// autres arrivent par le réseau et sont rejoués ici à l'identique.

import { COURSE, PISTE, hauteurPiste, hauteurVol, versMonde } from "./souterrain.js";

export const ARMES = {
  bazooka: { icone: "💥", nom: "Bazooka" },
  sniper: { icone: "🎯", nom: "Sniper" },
  grenade: { icone: "💣", nom: "Grenade" },
  dynamite: { icone: "🧨", nom: "Dynamite" },
  blindage: { icone: "🛡️", nom: "Blindage" },
  nitro: { icone: "🔥", nom: "Nitro ×3" },
  // En avion, à l'infini : un missile non guidé, rechargé en 5 s.
  missile: { icone: "🚀", nom: "Missile" },
};
export const LISTE_ARMES = Object.keys(ARMES);

export const REGLES = {
  vrille: 1.2, // s de tête-à-queue quand on est touché
  blindage: 8, // s
  nitro: 3, // coups
  caisse: { reapparait: 3, demiLong: 1.8, demiLarge: 2.6 },
  roquette: { vitesse: 60, vie: 3, rayon: 2.4, vise: 7, portee: 150 },
  grenade: { avance: 12, vy: 9, rayon: 8, pousse: 17, vie: 3 },
  dynamite: { vie: 25, arme: 0.6, rayon: 2.2 },
  // Le sniper du joueur : 2,5 s pour viser (←/→), la voiture en pilote auto ;
  // touché si la mire passe à moins de `marge` m d'une voiture.
  sniper: { portee: 220, visee: 2.5, pivot: 0.55, ouverture: 0.4, marge: 2.4, grace: 0.3 },
  // L'avion : un missile qui file droit dans le couloir (rechargé en 5 s),
  // et des mitrailleuses qui tirent seules sur l'avion juste devant, dans
  // l'axe : 3 s de rafale au plus, puis 5 s pour refroidir. Rester 0,7 s
  // dans la ligne de mire fait vriller.
  missile: { vitesse: 55, vie: 3, rayon: 3.5, recharge: 5, premier: 2 },
  canon: { portee: 90, large: 4, haut: 4, rafale: 3, refroidit: 5, touche: 0.7, oubli: 0.5 },
};

// Les rangées de caisses : après le départ, après chaque réception, après le pont.
// (Les deux dernières rangées flottent dans le canal du jet ski.)
export const CAISSES = [95, 420, 860, 1340, 1580, 1950, 2150, PISTE.relais + 60, PISTE.relais + 725, PISTE.relais + 1250].flatMap((s) => [-7.5, -2.5, 2.5, 7.5].map((lat) => ({ s, lat })));

// Le tirage, selon la place (0 = premier) sur `n` : en tête, de quoi se
// défendre ; derrière, de quoi attaquer.
const POIDS = {
  tete: { dynamite: 3, blindage: 3, grenade: 2, nitro: 1, bazooka: 1, sniper: 0 },
  milieu: { grenade: 2, bazooka: 2, dynamite: 2, nitro: 2, sniper: 1, blindage: 1 },
  queue: { sniper: 3, bazooka: 3, nitro: 3, grenade: 2, dynamite: 0, blindage: 0 },
};
// Les armes qu'on trouve dans les caisses. Le sniper est mis de côté pour
// l'instant (trop dur à viser) : son code reste, il ne sort plus.
export const ARMES_EN_JEU = LISTE_ARMES.filter((a) => a !== "sniper" && a !== "missile");

export function tirerArme(place, n, hasard = Math.random) {
  const f = n > 1 ? place / (n - 1) : 0.5;
  const poids = LISTE_ARMES.map((a) => {
    const p = f < 0.5
      ? POIDS.tete[a] + (POIDS.milieu[a] - POIDS.tete[a]) * f * 2
      : POIDS.milieu[a] + (POIDS.queue[a] - POIDS.milieu[a]) * (f - 0.5) * 2;
    return ARMES_EN_JEU.includes(a) ? Math.max(0, p) : 0;
  });
  let r = hasard() * poids.reduce((a, b) => a + b, 0);
  for (const [k, p] of poids.entries()) {
    r -= p;
    if (r < 0) return LISTE_ARMES[k];
  }
  return LISTE_ARMES[0];
}

export function nouveauCombat() {
  return { proj: [], caisses: {}, compteur: 0 };
}

// Touché : la vrille (sauf blindé, ou dans un looping ou un tube).
export function toucher(e, pousse = 0) {
  if (e.boucle || e.tube || e.fini !== null) return null;
  if (e.bouclier > 0) {
    e.bouclier = 0;
    return "bloque";
  }
  e.touche = REGLES.vrille;
  e.pousse = (e.pousse ?? 0) + pousse;
  return "touche";
}

const proche = (a, b, rs, rl, ry = 2.6) => Math.abs(a.s - b.s) < rs && Math.abs(a.lat - b.lat) < rl && Math.abs((a.y ?? 0) - (b.y ?? 0)) < ry;

// Les caisses : en passer une la casse ; on prend une arme si l'on n'en a pas.
// Chaque voiture a ses caisses : celle qu'un robot vient de prendre devant
// nous reste là pour nous (elle ne disparaît que de l'écran de qui l'a prise).
export const caisseLibre = (c, id, k, t) => (c.caisses[id]?.[k] ?? 0) <= t;

export function ramasser(c, voitures, t, hasard = Math.random) {
  const ev = [];
  for (const v of voitures) {
    const e = v.e;
    if (!v.local || !e || e.chute > 0) continue;
    for (const [k, q] of CAISSES.entries()) {
      if (!caisseLibre(c, v.id, k, t)) continue;
      if (!proche(e, { ...q, y: hauteurPiste(q.s, q.lat) ?? 0 }, REGLES.caisse.demiLong, REGLES.caisse.demiLarge)) continue;
      (c.caisses[v.id] ??= CAISSES.map(() => 0))[k] = t + REGLES.caisse.reapparait;
      if (!e.arme) {
        e.arme = tirerArme(v.place ?? 0, v.n ?? 1, hasard);
        if (e.arme === "nitro") e.nitro = REGLES.nitro;
        ev.push({ type: "arme", id: v.id, arme: e.arme });
      }
    }
  }
  return ev;
}

// Se servir de son arme. Renvoie le tir à envoyer aux autres (ou null).
// `visee` : le joueur vise lui-même au sniper (les robots tirent aussitôt).
export function utiliser(c, v, voitures, t, { visee = false } = {}) {
  const e = v.e;
  const a = e.arme;
  if (!a || e.touche > 0 || e.chute > 0) return { tir: null, ev: [] };
  if (a === "sniper" && visee && !e.viseur) {
    e.viseur = { reste: REGLES.sniper.visee, angle: 0, cible: null };
    return { tir: null, ev: [{ type: "visee", id: v.id }] };
  }
  const ev = [{ type: "tir", id: v.id, arme: a }];
  let tir = null;
  const pid = `${v.id}-${++c.compteur}`;
  if (a === "nitro") {
    e.pad = Math.max(e.pad, COURSE.pad.duree);
    e.nitro = (e.nitro ?? 1) - 1;
    if (e.nitro <= 0) e.arme = null;
    return { tir: null, ev };
  }
  e.arme = null;
  if (a === "missile") {
    e.recharge = REGLES.missile.recharge;
    const tir = { pid, arme: a, s: e.s + 3, lat: e.lat, dy: e.dy ?? 0, y: e.y, vs: Math.max(0, e.v) + REGLES.missile.vitesse, vy: 0 };
    ajouterTir(c, { ...tir, auteur: v.id }, t);
    return { tir, ev };
  }
  if (a === "blindage") {
    e.bouclier = REGLES.blindage;
    return { tir: null, ev };
  }
  const autres = voitures.filter((o) => o.id !== v.id && o.e && o.e.fini === null);
  const devant = (portee) => autres.filter((o) => o.e.s > e.s && o.e.s - e.s < portee).sort((x, y) => x.e.s - y.e.s)[0];
  // La roquette file droit devant et glisse un peu vers la voiture juste devant.
  if (a === "bazooka") tir = { pid, arme: a, s: e.s + 2, lat: e.lat, y: e.y + 0.9, vs: Math.max(0, e.v) + REGLES.roquette.vitesse, vy: 0, cible: devant(REGLES.roquette.portee)?.id ?? null };
  if (a === "grenade") tir = { pid, arme: a, s: e.s + 1, lat: e.lat, y: e.y + 1.2, vs: Math.max(0, e.v) + REGLES.grenade.avance, vy: REGLES.grenade.vy };
  if (a === "dynamite") tir = { pid, arme: a, s: e.s - 3, lat: e.lat, y: hauteurPiste(e.s - 3, e.lat) ?? e.y, vs: 0, vy: 0 };
  if (a === "sniper" && e.viseur) {
    // Le joueur a visé : la voiture dans la mire, ou rien (raté).
    // (Une voiture sortie de la mire il y a moins de 0,3 s compte encore.)
    const vu = e.viseur.vu;
    const cible = cibleVisee(e, voitures, v.id) ?? (vu && vu.reste > 0 ? vu.id : null);
    e.viseur = null;
    tir = { pid, arme: a, s: e.s, lat: e.lat, y: e.y, vs: 0, vy: 0, cible };
    if (!cible) ev.push({ type: "manque", id: v.id });
  } else if (a === "sniper") {
    // Un robot : la voiture juste devant ; en tête, celle juste derrière.
    const derriere = autres.filter((o) => o.e.s <= e.s && e.s - o.e.s < REGLES.sniper.portee).sort((x, y) => y.e.s - x.e.s)[0];
    const cible = devant(REGLES.sniper.portee) ?? derriere;
    tir = { pid, arme: a, s: e.s, lat: e.lat, y: e.y, vs: 0, vy: 0, cible: cible?.id ?? null };
  }
  ajouterTir(c, { ...tir, auteur: v.id }, t);
  return { tir, ev };
}

// La visée au sniper, à chaque pas : ←/→ tournent la mire, le temps file.
// Renvoie "feu" quand le temps est écoulé (le coup part tout seul).
// Touché, tombé ou arrivé : la visée s'arrête (on garde le sniper).
export function viser(e, entrees, voitures, dt, moi) {
  const v = e.viseur;
  if (!v) return null;
  if (e.touche > 0 || e.chute > 0 || e.fini !== null) {
    e.viseur = null;
    return null;
  }
  const r = REGLES.sniper;
  if (entrees.gauche) v.angle += r.pivot * dt;
  if (entrees.droite) v.angle -= r.pivot * dt;
  if (entrees.mire) v.angle -= entrees.mire; // la souris (vers la droite : la mire va à droite)
  v.angle = Math.max(-r.ouverture, Math.min(r.ouverture, v.angle));
  v.reste = Math.max(0, v.reste - dt);
  v.cible = cibleVisee(e, voitures, moi);
  if (v.cible) v.vu = { id: v.cible, reste: r.grace };
  else if (v.vu) v.vu.reste -= dt;
  return v.reste === 0 ? "feu" : null;
}

// La voiture dans la mire (la plus proche), ou null.
export function cibleVisee(e, voitures, moi) {
  if (!e.viseur) return null;
  const dir = e.cap + e.viseur.angle;
  let meilleure = null;
  let dMin = Infinity;
  for (const o of voitures) {
    if (o.id === moi || !o.e || o.e.fini !== null || o.e.chute > 0) continue;
    const dx = o.e.x - e.x;
    const dz = o.e.z - e.z;
    const d = Math.hypot(dx, dz);
    if (d < 3 || d > REGLES.sniper.portee) continue;
    const ecart = Math.abs(angle(Math.atan2(dx, dz) - dir));
    if (ecart < Math.atan(REGLES.sniper.marge / d) && d < dMin) {
      meilleure = o.id;
      dMin = d;
    }
  }
  return meilleure;
}

// Le pilote automatique pendant qu'on vise : plein gaz, au milieu de la piste.
export function pilotageAuto(e) {
  const lat = Math.max(-6, Math.min(6, e.lat)) * 0.7;
  const cible = versMonde(e.s + 12 + Math.max(0, e.v) * 0.4, lat);
  const d = angle(Math.atan2(cible.x - e.x, cible.z - e.z) - e.cap);
  const enLair = e.enLair || e.tube || e.boucle;
  return { gaz: true, frein: false, boost: false, saut: false, arme: false, gauche: !enLair && d > 0.04, droite: !enLair && d < -0.04 };
}

// Un tir (le nôtre, ou reçu d'un autre joueur) entre dans la course.
export function ajouterTir(c, tir, t) {
  if (c.proj.some((p) => p.pid === tir.pid)) return;
  c.proj.push({ ...tir, ne: t, age: 0 });
}

export function retirer(c, pid) {
  c.proj = c.proj.filter((p) => p.pid !== pid);
}

// Fait avancer les tirs et touche les bolides locaux. Renvoie les
// événements : { type: "boum", pid, s, lat, y, arme, touches: [{ id, effet }] }.
export function pasCombat(c, voitures, dt, t) {
  const ev = [];
  const G = COURSE.gravite;
  const locaux = voitures.filter((v) => v.local && v.e);
  const garde = [];
  for (const p of c.proj) {
    p.age += dt;
    let boum = false;
    const touches = [];
    const frapper = (v, pousse = 0) => {
      const effet = toucher(v.e, pousse);
      if (effet) touches.push({ id: v.id, effet });
    };
    if (p.arme === "sniper") {
      const v = locaux.find((x) => x.id === p.cible);
      if (v) frapper(v);
      ev.push({ type: "boum", pid: p.pid, arme: p.arme, s: p.s, lat: p.lat, y: p.y, cible: p.cible, auteur: p.auteur, touches });
      continue;
    }
    if (p.arme === "bazooka") {
      p.s += p.vs * dt;
      const vise = p.cible && voitures.find((x) => x.id === p.cible)?.e;
      if (vise && vise.s > p.s) p.lat += Math.max(-1, Math.min(1, vise.lat - p.lat)) * REGLES.roquette.vise * dt;
      const sol = hauteurPiste(p.s, p.lat);
      if (sol !== null) p.y += (sol + 0.9 - p.y) * Math.min(1, dt * 8);
      for (const v of locaux) {
        if (v.id === p.auteur && p.age < 0.4) continue;
        if (proche(v.e, p, REGLES.roquette.rayon, REGLES.roquette.rayon, 3)) {
          frapper(v);
          boum = true;
        }
      }
      if (p.age > REGLES.roquette.vie || p.s > PISTE.L) boum = boum || p.age > REGLES.roquette.vie;
      if (boum) ev.push({ type: "boum", pid: p.pid, arme: p.arme, s: p.s, lat: p.lat, y: p.y, auteur: p.auteur, touches });
      else if (p.s <= PISTE.L) garde.push(p);
      continue;
    }
    if (p.arme === "missile") {
      // Non guidé : droit devant, dans le couloir (à sa hauteur de départ).
      p.s += p.vs * dt;
      p.y = hauteurVol(p.s) + p.dy;
      for (const v of locaux) {
        if (v.id === p.auteur && p.age < 0.4) continue;
        if (proche(v.e, p, REGLES.missile.rayon, REGLES.missile.rayon, REGLES.missile.rayon)) {
          frapper(v);
          boum = true;
        }
      }
      if (boum || p.age > REGLES.missile.vie || p.s > PISTE.L) ev.push({ type: "boum", pid: p.pid, arme: p.arme, s: p.s, lat: p.lat, y: p.y, auteur: p.auteur, touches, eteinte: !boum });
      else garde.push(p);
      continue;
    }
    if (p.arme === "grenade") {
      p.s += p.vs * dt;
      p.vy -= G * dt;
      p.y += p.vy * dt;
      const sol = hauteurPiste(p.s, p.lat);
      if ((sol !== null && p.y <= sol && p.vy < 0) || p.age > REGLES.grenade.vie || p.y < COURSE.vide) {
        if (sol !== null && p.y <= sol) p.y = sol;
        // Le souffle : touche et pousse sur le côté, loin du point d'impact.
        for (const v of locaux) {
          const d = Math.hypot(v.e.s - p.s, v.e.lat - p.lat, (v.e.y - p.y) * 0.7);
          if (d < REGLES.grenade.rayon) {
            const sens = Math.sign(v.e.lat - p.lat) || (v.e.lat >= 0 ? 1 : -1);
            frapper(v, sens * REGLES.grenade.pousse * (1 - (d / REGLES.grenade.rayon) * 0.5));
          }
        }
        ev.push({ type: "boum", pid: p.pid, arme: p.arme, s: p.s, lat: p.lat, y: p.y, auteur: p.auteur, touches });
      } else garde.push(p);
      continue;
    }
    if (p.arme === "dynamite") {
      for (const v of locaux) {
        if (v.id === p.auteur && p.age < 1.5) continue;
        if (p.age > REGLES.dynamite.arme && proche(v.e, p, REGLES.dynamite.rayon, REGLES.dynamite.rayon)) {
          frapper(v);
          boum = true;
        }
      }
      if (boum || p.age > REGLES.dynamite.vie) ev.push({ type: "boum", pid: p.pid, arme: p.arme, s: p.s, lat: p.lat, y: p.y, auteur: p.auteur, touches, eteinte: !boum });
      else garde.push(p);
    }
  }
  c.proj = garde;
  return ev;
}

// L'armement des avions, à chaque pas : le missile qui se recharge (nos
// bolides), les mitrailleuses (chacun décide pour les siens s'ils tirent ;
// les tirs des autres, reçus avec leur position, touchent nos bolides).
// Renvoie les événements : { type: "arme" } quand un missile est prêt,
// { type: "boum", arme: "canon", touches } quand une rafale fait vriller.
// (Pas dans la cheminée : on y grimpe, on ne s'y bat pas.)
export const enAvion = (e) => !!e?.avion && !e.cheminee && e.fini === null;
export function dansLaMire(tireur, cible) {
  const C = REGLES.canon;
  const d = cible.s - tireur.s;
  // (La hauteur se compare dans le couloir, qui monte et descend.)
  return d > 2 && d < C.portee && Math.abs(cible.lat - tireur.lat) < C.large && Math.abs((cible.dy ?? 0) - (tireur.dy ?? 0)) < C.haut;
}
export function armerAvions(c, voitures, dt) {
  const ev = [];
  const C = REGLES.canon;
  for (const v of voitures) {
    const e = v.e;
    if (!v.local || !enAvion(e)) continue;
    // Le missile : à l'infini, un toutes les 5 s (et 2 s après la transformation).
    if (e.arme && e.arme !== "missile") e.arme = null; // les armes du sol restent au sol
    e.recharge = Math.max(0, (e.recharge ?? REGLES.missile.premier) - dt);
    if (e.recharge === 0 && !e.arme) {
      e.arme = "missile";
      ev.push({ type: "arme", id: v.id, arme: "missile" });
    }
    // Les mitrailleuses : seules, sur l'avion juste devant dans l'axe.
    if (e.canon === undefined) e.canon = 1;
    const vise = voitures.some((o) => o.id !== v.id && enAvion(o.e) && dansLaMire(e, o.e));
    e.tire = vise && !e.surchauffe && e.touche <= 0;
    if (e.tire) {
      e.canon = Math.max(0, e.canon - dt / C.rafale);
      if (e.canon === 0) {
        e.surchauffe = true;
        e.tire = false;
        ev.push({ type: "surchauffe", id: v.id });
      }
    } else {
      e.canon = Math.min(1, e.canon + dt / C.refroidit);
      if (e.surchauffe && e.canon === 1) e.surchauffe = false;
    }
  }
  // Les rafales (les nôtres et celles des autres) sur nos avions.
  for (const cible of voitures) {
    const e = cible.e;
    if (!cible.local || !enAvion(e)) continue;
    const tireur = voitures.find((o) => o.id !== cible.id && o.e?.tire && enAvion(o.e) && dansLaMire(o.e, e));
    if (!tireur) {
      e.impacts = Math.max(0, (e.impacts ?? 0) - dt * C.oubli);
      continue;
    }
    e.impacts = (e.impacts ?? 0) + dt;
    if (e.impacts >= C.touche) {
      e.impacts = 0;
      const effet = toucher(e);
      if (effet) ev.push({ type: "boum", arme: "canon", s: e.s, lat: e.lat, y: e.y, auteur: tireur.id, touches: [{ id: cible.id, effet }] });
    }
  }
  return ev;
}

// Le point du monde d'un tir (pour le dessiner).
export function placeTir(p) {
  const q = versMonde(p.s, p.lat);
  return { x: q.x, y: p.y, z: q.z, cap: q.cap };
}

// ---------------------------------------------------------------- robots --
// Un robot conduit comme un joueur moyen : il suit une voie qui change de
// temps en temps, va chercher les caisses, attend un peu avant de tirer, et
// ralentit s'il est trop loin devant le joueur (ou boost s'il est loin derrière).
export const NOMS_ROBOTS = ["Gaston", "Ginette", "Bobby"];
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function nouveauRobot(id, hasard = Math.random) {
  return { id, voie: (hasard() - 0.5) * 12, prochain: 0, tenue: 0, attente: 1 + hasard() * 3, adresse: 0.75 + hasard() * 0.2 };
}

// Les commandes d'un robot (et s'il tire). `joueur` : l'état du joueur.
export function piloteRobot(r, e, joueur, voitures, t, dt, hasard = Math.random) {
  // Dans la cheminée : il tourne autour du puits pour éviter le prochain rocher.
  if (e.cheminee) {
    const C = PISTE.cheminee;
    const a = e.cheminee.a;
    const r2 = C.rochers.find((o) => o.y > e.y && o.y < e.y + 14 && Math.abs(angle(a - o.a)) < o.large + 0.3);
    const d = r2 ? angle(a - r2.a) : 0;
    return { gaz: false, frein: false, monte: false, saut: false, arme: false, boost: e.boost > 0.3 && hasard() < 0.5, gauche: !!r2 && d < 0, droite: !!r2 && d >= 0 };
  }
  if (t > r.prochain) {
    r.voie = (hasard() - 0.5) * 16;
    r.prochain = t + 1.5 + hasard() * 3;
  }
  // Une rangée de caisses devant, sans arme : il vise la plus proche.
  if (!e.arme) {
    const q = CAISSES.find((c) => c.s > e.s + 8 && c.s < e.s + 60);
    if (q) r.voie = CAISSES.filter((c) => c.s === q.s).sort((a, b) => Math.abs(a.lat - e.lat) - Math.abs(b.lat - e.lat))[0].lat;
  }
  const cible = versMonde(e.s + 10 + Math.max(0, e.v) * (e.avion ? 0.8 : 0.4), r.voie);
  const d = angle(Math.atan2(cible.x - e.x, cible.z - e.z) - e.cap);
  const ecart = joueur ? e.s - joueur.s : 0;
  // (En avion, il vire et change d'altitude ; au sol, en l'air, il ne vire pas.)
  const enLair = (e.enLair || e.tube || e.boucle) && !e.avion;
  if (e.avion && t > (r.prochainVol ?? 0)) {
    r.altitude = (hasard() - 0.5) * 10;
    r.prochainVol = t + 1 + hasard() * 2.5;
  }
  const entrees = {
    gaz: ecart > 70 ? hasard() < 0.55 : hasard() < r.adresse + 0.2,
    frein: !!e.avion && (e.dy ?? 0) > (r.altitude ?? 0) + 1,
    monte: !!e.avion && (e.dy ?? 0) < (r.altitude ?? 0) - 1,
    boost: ecart < -60 || (e.boost > 0.7 && hasard() < 0.02),
    gauche: !enLair && d > 0.04,
    droite: !enLair && d < -0.04,
    saut: false,
    arme: false,
  };
  // Tirer : après un petit temps, quand ça vaut le coup.
  if (e.arme) {
    r.tenue += dt;
    if (r.tenue > r.attente) {
      const devant = voitures.filter((o) => o.id !== r.id && o.e && o.e.s > e.s);
      const derriere = voitures.filter((o) => o.id !== r.id && o.e && o.e.s < e.s);
      const a = e.arme;
      const pret =
        a === "blindage" || a === "nitro" || a === "sniper" ||
        (a === "bazooka" && devant.some((o) => o.e.s - e.s < 70 && Math.abs(o.e.lat - e.lat) < 3)) ||
        (a === "grenade" && devant.some((o) => o.e.s - e.s > 20 && o.e.s - e.s < 60)) ||
        (a === "dynamite" && derriere.some((o) => e.s - o.e.s < 40)) ||
        (a === "missile" && devant.some((o) => o.e.s - e.s < 120 && Math.abs(o.e.lat - e.lat) < 3 && Math.abs((o.e.dy ?? 0) - (e.dy ?? 0)) < 3)) ||
        r.tenue > r.attente + 6;
      if (pret && (!enLair || e.avion)) {
        entrees.arme = true;
        r.tenue = 0;
        r.attente = 0.5 + hasard() * 3;
      }
    }
  }
  return entrees;
}
