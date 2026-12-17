// Sauts et figures, communs au jet ski et à la voiture : règles pures.
//
// Un engin a { x, z, cap, v, y, vy, enLair, tAir, figures }. Le cap est
// l'angle de la direction (sin cap, cos cap) dans le plan (x, z).

// Figures en l'air, en tours : la vrille (bouton ⤴, autour de la verticale),
// le tonneau (tenir à gauche ou à droite, autour de l'axe de l'engin) et le
// salto (tenir les deux côtés, ou ↓ : la tête en bas). Une figure lancée va
// jusqu'au bout de son tour ; retomber au milieu d'un tour, c'est raté.
export const FIGURES = {
  vrille: { nom: "Vrille", icone: "🌀", vitesse: 1.7 },
  tonneau: { nom: "Tonneau", icone: "🔄", vitesse: 1.4 },
  salto: { nom: "Salto", icone: "🤸", vitesse: 1.15 },
};
const TOLERANCE = 0.22; // fraction de tour pardonnée à l'arrivée
export const sansFigure = () => ({ vrille: 0, tonneau: 0, salto: 0, cibleVrille: 0, sensTonneau: 1 });

// Le boost (Maj, ou le bouton 🚀) : tenu, il pousse tant que la jauge
// (`reserve`, de 0 à 1) n'est pas vide ; lâché, elle se remplit. Commun à la
// voiture et au jet ski. Renvoie l'état du boost à cette image.
export const BOOST = { vidage: 1 / 2.5, recharge: 1 / 6, reprise: 0.15 };
// `reglage` : la jauge de l'engin (celle du jet ski par défaut).
export function gererBoost(e, tient, dt, evenements, reglage = BOOST) {
  const avant = !!e.booste;
  const reserve = e.reserve ?? 1;
  // Une jauge vidée doit se remplir un peu avant de repartir.
  const peut = reserve > (avant ? 0 : reglage.reprise);
  e.booste = !!tient && peut;
  e.reserve = e.booste ? Math.max(0, reserve - reglage.vidage * dt) : Math.min(1, reserve + reglage.recharge * dt);
  if (e.booste && !avant) evenements.push({ type: "boost" });
  return e.booste;
}

// Le volant ou le guidon suit le doigt en douceur : `reglage` = { tourner, redresser }.
export function suivreDoigt(actuel, sens, dt, reglage) {
  const vitesse = sens === 0 || Math.sign(sens) !== Math.sign(actuel) ? reglage.redresser : reglage.tourner;
  return actuel + Math.max(-vitesse * dt, Math.min(vitesse * dt, sens - actuel));
}

// Les combos : des figures réussies enchaînées sans rester plus de
// `fenetre` secondes au sol. Une figure ratée remet le compte à zéro ; un saut
// sans figure ne le casse pas.
export const COMBO = { fenetre: 3.5, max: 9 };
export function compterCombo(e, total, rate) {
  e.tCombo = 0;
  if (rate) e.combo = 0;
  else if (total > 0) e.combo = Math.min(COMBO.max, (e.combo ?? 0) + 1);
  return e.combo ?? 0;
}
// Les points d'un saut réussi : chaque tour de figure, plus le temps passé
// en l'air, multipliés par le combo (×1,5 au deuxième, ×2 au troisième…).
export const POINTS = { vrille: 100, tonneau: 150, salto: 200, seconde: 60, pente: 50 };
// `pente` : posé pile dans une pente qui descend (un petit bonus, même sans figure).
export function pointsSaut(tours, duree, combo = 1, pente = false) {
  const figures = Object.keys(FIGURES).reduce((n, k) => n + (tours?.[k] ?? 0) * POINTS[k], 0);
  if (figures === 0) return pente ? POINTS.pente : 0;
  const base = figures + duree * POINTS.seconde + (pente ? POINTS.pente : 0);
  return Math.round((base * (1 + 0.5 * Math.max(0, combo - 1))) / 10) * 10;
}

// Au sol, le temps file : passé la fenêtre, le combo retombe.
export function tempsCombo(e, dt) {
  if (e.enLair || !e.combo) return;
  e.tCombo = (e.tCombo ?? 0) + dt;
  if (e.tCombo > COMBO.fenetre) e.combo = 0;
}

export function decoller(e, vy, evenements, type) {
  e.enLair = true;
  e.vy = vy;
  e.tAir = 0;
  e.figures = sansFigure();
  evenements.push({ type, vy });
}

// En l'air : ⤴ ajoute une vrille (une de plus à chaque appui) ; tenir un côté
// fait un tonneau, les deux (ou ↓) un salto. Lâché, on finit le tour commencé.
export function tournerFigures(f, entrees, dt) {
  const { vrille, tonneau, salto } = FIGURES;
  const sens = (entrees.droite ? 1 : 0) - (entrees.gauche ? 1 : 0);
  if (f.vrille < f.cibleVrille) f.vrille = Math.min(f.cibleVrille, f.vrille + vrille.vitesse * dt);
  const tenir = (cle, tient, vitesse) => {
    const fin = Math.ceil(f[cle] - 1e-6);
    if (tient) f[cle] += vitesse * dt;
    else if (f[cle] < fin) f[cle] = Math.min(fin, f[cle] + vitesse * dt);
  };
  const salto0 = entrees.frein || (entrees.gauche && entrees.droite);
  if (sens !== 0 && !salto0 && f.tonneau === Math.floor(f.tonneau)) f.sensTonneau = sens;
  tenir("tonneau", sens !== 0 && !salto0, tonneau.vitesse);
  tenir("salto", salto0, salto.vitesse);
}

// Tours entiers réussis d'une figure, ou null si l'on retombe au milieu d'un tour.
function toursReussis(valeur, tolerance) {
  const reste = valeur - Math.floor(valeur);
  if (reste > tolerance && reste < 1 - tolerance) return null;
  return Math.round(valeur);
}

// À l'arrivée : la durée du saut, les tours réussis de chaque figure, et si
// l'on est retombé de travers (`tolerance` : la fraction de tour pardonnée). Remet l'engin au sol (sans toucher à y).
export function bilanAtterrissage(e, tolerance = TOLERANCE) {
  const duree = Math.round(e.tAir * 10) / 10;
  const tours = Object.fromEntries(Object.keys(FIGURES).map((k) => [k, toursReussis(e.figures[k], tolerance)]));
  const rate = Object.values(tours).some((n) => n === null);
  const total = rate ? 0 : tours.vrille + tours.tonneau + tours.salto;
  e.enLair = false;
  e.vy = 0;
  e.figures = sansFigure();
  return { duree, tours, rate, total };
}

// Un tremplin : { x, z, rot, longueur, largeur } ; `rot` donne son axe.
// Dans le repère du tremplin : u le long de l'axe, w en travers.
function repere(e, b) {
  const ax = Math.sin(b.rot);
  const az = Math.cos(b.rot);
  const dx = e.x - b.x;
  const dz = e.z - b.z;
  return { ax, az, u: dx * ax + dz * az, w: dx * az - dz * ax };
}

// L'aimant : volant lâché, si un tremplin est droit devant, dans son axe et à
// portée, on se cale doucement sur son milieu.
export function viserTremplin(e, dt, tremplins, { portee, force }) {
  const fx = Math.sin(e.cap);
  const fz = Math.cos(e.cap);
  for (const b of tremplins) {
    const dx = b.x - e.x;
    const dz = b.z - e.z;
    const devant = dx * fx + dz * fz;
    if (devant < b.longueur / 2 + 1 || devant > portee) continue;
    const travers = dx * fz - dz * fx;
    const dansLAxe = Math.abs(Math.sin(b.rot) * fx + Math.cos(b.rot) * fz);
    if (dansLAxe < 0.85 || Math.abs(travers) > b.largeur * 1.5) continue;
    const vise = Math.atan2(dx, dz);
    const ecart = Math.atan2(Math.sin(vise - e.cap), Math.cos(vise - e.cap));
    e.cap += ecart * Math.min(1, force * dt);
    return;
  }
}

// Le profil d'un tremplin : sa hauteur à `u` de son milieu, le long de son
// axe. Deux pentes dos à dos et un plateau (le méga a un plateau plus long) ;
// le tremplin secret n'a qu'une pente, sa lèvre au bout (u = +longueur/2).
export const plateauTremplin = (b) => (b.mega ? 0.9 : 0.35);
export function profilTremplin(b, u) {
  const L = b.longueur / 2;
  if (b.secret) return b.hauteur * Math.max(0, Math.min(1, (u + L) / (2 * L)));
  const a = Math.abs(u);
  if (a >= L) return 0;
  const p = plateauTremplin(b);
  return a <= p ? b.hauteur : (b.hauteur * (L - a)) / (L - p);
}

// La hauteur des tremplins en (x, z) : 0 hors des tremplins.
export function hauteurTremplins(x, z, tremplins) {
  for (const b of tremplins) {
    const r = repere({ x, z }, b);
    if (Math.abs(r.u) <= b.longueur / 2 && Math.abs(r.w) <= b.largeur / 2) return profilTremplin(b, r.u);
  }
  return 0;
}

// Monter un tremplin (deux pentes) : dans l'axe et lancé, on roule sur la
// pente et l'on décolle de la crête, de toute sa hauteur. Déjà dessus (on
// redescend, ou on l'a pris doucement), on suit sa pente. Sinon (par le côté,
// au pied), c'est un mur. `hauteur` : la hauteur de l'engin au-dessus de son
// sol (eau ou terre) ; `vMin` : la vitesse pour décoller. Renvoie
// { decolle } (à placer à la crête), { rampe } (la hauteur du tremplin ici) ou null.
export function surTremplin(e, sous, hauteur, dt, vMin) {
  const { tremplin: b, dansLAxe, u, w, ax, az } = sous;
  const h = profilTremplin(b, u);
  const fx = Math.sin(e.dir ?? e.cap);
  const fz = Math.cos(e.dir ?? e.cap);
  const avance = fx * ax + fz * az; // le long de l'axe
  const monte = -Math.sign(u || 1) * avance; // vers le sommet
  // Pour monter, il faut la prendre par son pied : arrivé de biais à mi-pente
  // (bien plus bas que sa surface ici), c'est un mur, pas un ascenseur. La
  // marge suit la pente et le pas fait à cette image.
  const pente = b.hauteur / Math.max(0.5, b.longueur / 2 - plateauTremplin(b));
  // Entré à cette image par un côté (même près d'un coin) : pas de marge.
  const parLeCote = Math.abs(w - (fx * az - fz * ax) * e.v * dt) > b.largeur / 2;
  const marche = parLeCote ? 0.25 : 0.15 + pente * e.v * dt * 1.2;
  if (dansLAxe > 0.35 && e.v > vMin && monte > 0.3 && Math.abs(u) > plateauTremplin(b) - 0.05 && hauteur >= h - marche) {
    const suivant = u + avance * e.v * dt;
    if (Math.abs(suivant) <= plateauTremplin(b) || Math.sign(suivant) !== Math.sign(u)) return { decolle: true, rampe: b.hauteur };
    return { rampe: h };
  }
  if (hauteur >= h - 0.25) return { rampe: h };
  return null;
}

// En l'air, au-dessus d'un tremplin : `base` est la hauteur de son pied,
// `avant` la position à l'image d'avant. Sa surface est le sol où l'on se pose
// (et sa pente soulève) ; arrivé par le côté bien plus bas que lui, il fait mur.
// Renvoie { dessus }, { mur: sous } ou null hors des tremplins.
export const MARGE_TREMPLIN = 0.35;
export function tremplinEnLair(e, tremplins, base, avant) {
  const sous = tremplinSous(e, tremplins);
  if (!sous) return null;
  const b = sous.tremplin;
  const dessus = base + profilTremplin(b, sous.u);
  const ra = repere(avant, b);
  // Par un côté, ou par le dos à pic du tremplin secret.
  const parLeCote = Math.abs(ra.w) > b.largeur / 2 || (b.secret && ra.u > b.longueur / 2);
  return e.y < dessus - MARGE_TREMPLIN && parLeCote ? { mur: sous } : { dessus };
}

// Le tremplin sous l'engin, s'il y en a un : { tremplin, dansLAxe, w, ax, az, u }.
// Arriver par une pente (assez dans l'axe) fait décoller ; par le côté, c'est un obstacle.
export function tremplinSous(e, tremplins) {
  for (const b of tremplins) {
    const r = repere(e, b);
    if (Math.abs(r.u) > b.longueur / 2 || Math.abs(r.w) > b.largeur / 2) continue;
    const dansLAxe = Math.abs(Math.sin(e.cap) * r.ax + Math.cos(e.cap) * r.az);
    return { tremplin: b, dansLAxe, ...r };
  }
  return null;
}

// Le sol se dérobe (le bord d'un tremplin quitté par le côté, ou sa crête
// passée doucement) : on tombe, sans élan ni message de saut.
export function tomber(e, evenements) {
  e.enLair = true;
  e.vy = Math.min(0, e.vy ?? 0);
  e.tAir = 0;
  e.figures = sansFigure();
  evenements.push({ type: "chute" });
}

// Réception dans une pente qui descend dans le sens de la marche (le dos
// d'un tremplin, une colline) : comme en skate, la chute se change en vitesse.
// `solA(x, z)` : la hauteur du sol ; `vy` : la vitesse verticale à l'impact
// (négative). Renvoie le gain de vitesse (0 sur du plat ou une montée).
export const PENTE_RECEPTION = { min: 0.12, part: 0.6, max: 5 };
export function gainPente(e, vy, solA) {
  const fx = Math.sin(e.dir ?? e.cap);
  const fz = Math.cos(e.dir ?? e.cap);
  const pente = (solA(e.x + fx * 0.6, e.z + fz * 0.6) - solA(e.x - fx * 0.6, e.z - fz * 0.6)) / 1.2;
  if (!(pente < -PENTE_RECEPTION.min) || !(vy < 0)) return 0;
  const sinus = -pente / Math.hypot(1, pente);
  return Math.min(PENTE_RECEPTION.max, -vy * sinus * PENTE_RECEPTION.part);
}

// Avancer d'une image en petits pas fixes (au plus `max` secondes) : un saut
// a la même hauteur à 30 ou à 144 images par seconde, et rien ne passe entre
// deux images. Les appuis (saut, éjection) ne comptent qu'au premier pas.
export function enSousPas(pasFn, s, entrees, dt, t, reste = [], max = 1 / 120) {
  const n = Math.max(1, Math.ceil(dt / max - 1e-6));
  const h = dt / n;
  const evenements = [];
  let etat = s;
  for (let i = 0; i < n; i++) {
    const e = i === 0 ? entrees : { ...entrees, saut: false, ejecter: false };
    const r = pasFn(etat, e, h, t - dt + h * (i + 1), ...reste);
    etat = r.etat;
    evenements.push(...r.evenements);
  }
  return { etat, evenements };
}

// Les mots d'un saut (affichés quelques secondes à l'écran). `rate` : le
// message quand on retombe au milieu d'une figure.
export function messageSaut(ev, rate = "💦 Plouf ! Figure pas finie") {
  const s = `${String(ev.duree).replace(".", ",")} s`;
  if (ev.type === "plouf" || ev.type === "rate") return rate;
  const faites = Object.entries(FIGURES)
    .filter(([k]) => ev.tours?.[k] > 0)
    .map(([k, f]) => `${f.icone} ${f.nom}${ev.tours[k] > 1 ? ` ×${ev.tours[k]}` : ""}`);
  if (faites.length) {
    const fin = ev.recordFigures ? " · 🏆 record" : ev.record ? ` · 🏆 ${s}` : ` · ${s}`;
    return `${faites.join(" + ")}${fin}`;
  }
  if (ev.record && ev.duree >= 0.8) return `🏆 Record : ${s} en l'air`;
  if (ev.duree >= 1.2) return `🤩 Beau saut ! ${s}`;
  return null;
}

// La bulle des points, en grand au milieu de l'écran : « +340 », le combo et
// le record de la balade. Null sans points.
export function bullePoints(ev) {
  if (!ev.points) return null;
  return {
    points: `+${ev.points}`,
    detail: [ev.pente ? "🎯 Pile dans la pente" : "", ev.combo >= 2 ? `🔥 Combo ×${ev.combo}` : "", ev.recordPoints ? "🏆 Record" : ""].filter(Boolean).join(" · "),
  };
}
