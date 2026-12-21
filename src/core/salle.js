// La salle d'une course entre amis (démo) : un code de 4 lettres, au plus 4
// joueurs. Pas de serveur de jeu : chacun annonce sa présence ; le plus
// ancien arrivé est l'hôte (il lance la course), l'ordre d'arrivée donne la
// place sur la grille et la couleur. On ne partage que le pseudo, l'engin et
// la position. Règles pures, testées.

import { LISTE_ARMES } from "./armes.js";

export const MAX_JOUEURS = 6;
export const ABSENT_APRES = 6000; // ms sans nouvelles : parti
const LETTRES = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // ni I ni O
export const ENGINS_COURSE = ["voiture", "moto", "scooter", "kart"];
// Les carrosseries de la voiture (le look seulement : mêmes performances).
export const MODELES_COURSE = ["citadine", "berline", "sportive"];

export function nouveauCode(hasard = Math.random) {
  let c = "";
  for (let k = 0; k < 4; k++) c += LETTRES[Math.floor(hasard() * LETTRES.length) % LETTRES.length];
  return c;
}
export const lireCode = (texte) => String(texte ?? "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
export const codeValide = (c) => typeof c === "string" && c.length === 4 && [...c].every((l) => LETTRES.includes(l));

// Un pseudo affichable : sans caractères de contrôle, 12 signes au plus.
export function nettoyerPseudo(p) {
  const propre = [...String(p ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, "").trim()].slice(0, 12).join("");
  return propre || "Pilote";
}

const PHASES_VOL = ["sol", "vol", "parachute", "fini"];
const nombre = (x, defaut = 0, borne = 1e5) => (Number.isFinite(x) && Math.abs(x) < borne ? x : defaut);
const identifiant = (x) => (typeof x === "string" && /^[a-z0-9]{6,16}$/.test(x) ? x : null);

// Ce qu'on reçoit des autres, vérifié (un message mal formé est ignoré).
export function lireMessage(evenement, m) {
  if (!m || typeof m !== "object") return null;
  const id = identifiant(m.id);
  if (!id) return null;
  if (evenement === "salut") {
    return {
      id, nom: nettoyerPseudo(m.nom), engin: ENGINS_COURSE.includes(m.engin) ? m.engin : "voiture",
      modele: MODELES_COURSE.includes(m.modele) ? m.modele : "sportive",
      depuis: nombre(m.depuis, Date.now(), 1e14), partie: nombre(m.partie, 0, 1e6),
    };
  }
  if (evenement === "pos") {
    return {
      id, x: nombre(m.x), y: nombre(m.y), z: nombre(m.z), cap: nombre(m.cap, 0, 100), tangage: nombre(m.tangage, 0, 100),
      salto: nombre(m.salto, 0, 100), volant: Math.max(-1, Math.min(1, nombre(m.volant))), v: nombre(m.v, 0, 200),
      vx: nombre(m.vx, 0, 200), vz: nombre(m.vz, 0, 200), enLair: !!m.enLair, boucle: !!m.boucle, s: nombre(m.s),
      lat: nombre(m.lat, 0, 1000), roulis: nombre(m.roulis, 0, 100), vrille: nombre(m.vrille, 0, 1000), bouclier: m.bouclier ? 1 : 0, fini: m.fini === null || m.fini === undefined ? null : nombre(m.fini, null), partie: nombre(m.partie, 0, 1e6),
      // Sorti du volcan : en vol libre au-dessus des îles.
      ile: !!m.ile, phase: PHASES_VOL.includes(m.phase) ? m.phase : "vol", tire: !!m.tire,
      // Dans l'arène du volcan : la vie et le KO.
      arene: !!m.arene, vie: Math.max(0, Math.min(200, nombre(m.vie, 200, 1000))), ko: !!m.ko,
      para: m.para && typeof m.para === "object"
        ? { x: nombre(m.para.x), y: nombre(m.para.y), z: nombre(m.para.z), cap: nombre(m.para.cap, 0, 100), ouvert: !!m.para.ouvert }
        : null,
    };
  }
  if (evenement === "go") {
    return {
      id, partie: nombre(m.partie, 0, 1e6), armes: m.armes !== false, mode: m.mode === "arene" ? "arene" : "course",
      joueurs: Array.isArray(m.joueurs) ? m.joueurs.map(identifiant).filter(Boolean).slice(0, MAX_JOUEURS) : [],
    };
  }
  // Un tir (une arme) et la fin d'un tir (il a touché quelqu'un).
  const pid = typeof m.pid === "string" && /^[a-z0-9]{6,16}-[0-9]{1,6}$/.test(m.pid) && m.pid.startsWith(`${id}-`) ? m.pid : null;
  if (evenement === "tir") {
    if (!pid || !LISTE_ARMES.includes(m.arme)) return null;
    return {
      id, partie: nombre(m.partie, 0, 1e6), pid, arme: m.arme, s: nombre(m.s), lat: nombre(m.lat, 0, 1000), y: nombre(m.y),
      vs: nombre(m.vs, 0, 300), vy: nombre(m.vy, 0, 300), cible: identifiant(m.cible),
    };
  }
  if (evenement === "boum") {
    const cle = typeof m.pid === "string" && /^[a-z0-9]{6,16}-[0-9]{1,6}$/.test(m.pid) ? m.pid : null;
    return cle ? { id, partie: nombre(m.partie, 0, 1e6), pid: cle } : null;
  }
  // En vol libre : un missile tiré, un avion abattu (par qui, quel missile),
  // la revanche annoncée par l'hôte.
  if (evenement === "tirvol") {
    if (!pid) return null;
    return {
      id, partie: nombre(m.partie, 0, 1e6), pid, x: nombre(m.x), y: nombre(m.y), z: nombre(m.z),
      vx: nombre(m.vx, 0, 300), vy: nombre(m.vy, 0, 300), vz: nombre(m.vz, 0, 300),
    };
  }
  if (evenement === "boumvol") {
    const cle = typeof m.pid === "string" && /^[a-z0-9]{6,16}-[0-9]{1,6}$/.test(m.pid) ? m.pid : null;
    return { id, partie: nombre(m.partie, 0, 1e6), pid: cle, par: identifiant(m.par) };
  }
  // L'arène : l'hôte fait tourner les toupies et les grilles.
  if (evenement === "arene") {
    const t = Array.isArray(m.t) ? m.t.slice(0, 6).map((q) => (Array.isArray(q) ? q.slice(0, 4).map((x) => nombre(x, 0, 500)) : [0, 0, 0, 0])) : [];
    const g = Array.isArray(m.g) && m.g.length === 16
      ? m.g.map((q) => (Array.isArray(q) ? [Math.max(0, Math.min(4, Math.round(nombre(q[0])))), Math.max(0, Math.min(10, nombre(q[1])))] : [0, 0]))
      : null;
    return { id, partie: nombre(m.partie, 0, 1e6), t, g, temps: nombre(m.temps, 0, 1e5) };
  }
  if (evenement === "revanche") return { id, partie: nombre(m.partie, 0, 1e6), dans: Math.max(0, Math.min(10, nombre(m.dans, 5))) };
  if (evenement === "bye") return { id };
  return null;
}

// La salle vue d'ici : les présents (nouvelles depuis moins de 6 s), dans
// l'ordre d'arrivée ; les 4 premiers courent, le premier est l'hôte.
export function salle(presents, maintenant = Date.now()) {
  const vivants = [...presents.values()]
    .filter((j) => maintenant - j.vu < ABSENT_APRES)
    .sort((a, b) => a.depuis - b.depuis || (a.id < b.id ? -1 : 1));
  const joueurs = vivants.slice(0, MAX_JOUEURS).map((j, rang) => ({ ...j, rang }));
  return { joueurs, hote: joueurs[0]?.id ?? null, refuses: vivants.slice(MAX_JOUEURS).map((j) => j.id) };
}

export const nouvelId = (hasard = Math.random) => Array.from({ length: 10 }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(hasard() * 36) % 36]).join("");
