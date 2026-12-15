// Les quêtes : paliers automatiques, quêtes libres et chantiers SCI.
//
// Une quête n'est jamais validée par une action dans le jeu : elle l'est quand
// mes vraies données atteignent l'objectif. La réussite est alors inscrite dans
// l'état du village (avec sa prime) et reste acquise, même si la valeur
// redescend ensuite. Le nombre de réussites fait monter la mairie.

import { DOMAINES, PALIERS, PRIMES, QUETES_LIBRES_MAX } from "./reglages.js";

// Valeur actuelle d'une cible (« epargne », « livret »…) dans l'instantané.
export function mesure(instantane, domaine, cible) {
  const s = instantane;
  let v;
  if (domaine === "epargne") v = cible === "total" ? s.finance?.total : s.finance?.parEnveloppe?.[cible];
  else if (domaine === "bourse") v = s.bourse?.valeur;
  else if (domaine === "series") v = s.series?.vues;
  else if (domaine === "lieux") v = cible === "total" ? s.lieux?.total : s.lieux?.parCategorie?.[cible];
  return Number(v) || 0;
}

export function cibleValide(domaine, cible) {
  return !!DOMAINES[domaine]?.cibles?.[cible];
}

const arrondir = (x, pas) => Math.floor(x / pas) * pas;

export function primePalier(monnaie, objectif) {
  const p = PRIMES[monnaie];
  return Math.min(p.max, Math.max(p.min, arrondir(objectif * p.palier, p.arrondi)));
}

export function primeLibre(monnaie, ecart) {
  const p = PRIMES[monnaie];
  return Math.min(p.max, Math.max(0, arrondir(ecart * p.libre, p.arrondi)));
}

// Valeurs retenues à l'ouverture pour savoir quels paliers restent à franchir.
export function mesuresDeDepart(instantane) {
  return Object.fromEntries(
    Object.keys(PALIERS).map((cle) => {
      const [domaine, cible] = cle.split(":");
      return [cle, mesure(instantane, domaine, cible)];
    }),
  );
}

// Un village ouvert avant l'arrivée des quêtes n'a pas ces valeurs : on les
// prend aujourd'hui (les paliers déjà atteints ne rapportent rien).
export function completerEtat(etat, instantane) {
  if (etat.depart?.paliers) return { etat, change: false };
  return { etat: { ...etat, depart: { ...etat.depart, paliers: mesuresDeDepart(instantane) } }, change: true };
}

const reussies = (etat) => (etat?.quetes ?? []).filter((q) => q.reussie);
const sciConstruits = (etat) => (etat?.sci ?? []).filter((p) => p.construite);

export function nombreReussies(etat) {
  return reussies(etat).length + sciConstruits(etat).length;
}

export function primesDe(etat) {
  const total = { pieces: 0, tickets: 0 };
  for (const q of reussies(etat)) if (q.monnaie in total) total[q.monnaie] += Number(q.prime) || 0;
  for (const p of sciConstruits(etat)) total.pieces += Number(p.prime) || 0;
  return total;
}

function avancement(valeur, objectif) {
  return { valeur, ratio: objectif > 0 ? Math.min(1, Math.max(0, valeur / objectif)) : 1, manque: Math.max(0, objectif - valeur) };
}

// Paliers encore ouverts pour une cible : au-dessus de la valeur de départ et pas encore réussis.
function paliersOuverts(etat, cle) {
  const depart = etat?.depart?.paliers?.[cle];
  if (!Number.isFinite(depart)) return [];
  const faits = new Set(reussies(etat).map((q) => q.id));
  return PALIERS[cle].filter((o) => o > depart && !faits.has(`auto:${cle}:${o}`));
}

// --------------------------------------------------------- objectifs datés --
// Une quête libre peut avoir une échéance (« AAAA-MM » : fin de ce mois-là).
// On en déduit le rythme à tenir et si l'on est en avance ou en retard sur une
// progression régulière depuis la création de la quête.

const MOIS_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const indexMois = (aaaaMm) => {
  const [a, m] = aaaaMm.split("-").map(Number);
  return a * 12 + (m - 1);
};
const jourUtc = (iso) => Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`);

export function echeanceValide(echeance, dateIso) {
  if (!MOIS_RE.test(echeance ?? "")) return false;
  const ecart = indexMois(echeance) - indexMois(dateIso.slice(0, 7));
  return ecart >= 0 && ecart <= 600;
}

/** Fin de l'échéance : le 1er du mois suivant, en millisecondes UTC. */
function finEcheance(echeance) {
  const i = indexMois(echeance) + 1;
  return Date.UTC(Math.floor(i / 12), i % 12, 1);
}

export function aTemps(q) {
  return !!(q.echeance && q.reussie) && jourUtc(q.reussie) < finEcheance(q.echeance);
}

// q : quête libre avec valeur actuelle (voir quetesEnCours). null sans échéance.
export function rythme(q, dateIso) {
  if (!q?.echeance || !MOIS_RE.test(q.echeance) || !dateIso) return null;
  const restants = indexMois(q.echeance) - indexMois(dateIso.slice(0, 7));
  const maintenant = jourUtc(dateIso);
  const fin = finEcheance(q.echeance);
  const debut = Number.isFinite(jourUtc(q.creee)) ? jourUtc(q.creee) : maintenant;
  const depassee = maintenant >= fin;
  const part = fin > debut ? Math.min(1, Math.max(0, (maintenant - debut) / (fin - debut))) : 1;
  const depart = Number.isFinite(q.depart) ? q.depart : 0;
  const attendu = depart + (q.objectif - depart) * part;
  const manque = Math.max(0, q.objectif - q.valeur);
  // Mois où l'on peut encore épargner, celui-ci compris.
  const mois = Math.max(1, restants + 1);
  return {
    echeance: q.echeance,
    moisRestants: Math.max(0, restants),
    depassee,
    parMois: depassee ? manque : manque / mois,
    attendu,
    ratioAttendu: q.objectif > 0 ? Math.min(1, Math.max(0, attendu / q.objectif)) : 1,
    ecart: q.valeur - attendu,
  };
}

// Ce qui est en cours : le prochain palier de chaque cible, puis les quêtes libres.
// Avec `date`, les quêtes à échéance reçoivent leur rythme.
export function quetesEnCours(instantane, etat, date = null) {
  const liste = [];
  for (const cle of Object.keys(PALIERS)) {
    const objectif = paliersOuverts(etat, cle)[0];
    if (objectif === undefined) continue;
    const [domaine, cible] = cle.split(":");
    const monnaie = DOMAINES[domaine].monnaie;
    liste.push({
      id: `auto:${cle}:${objectif}`, type: "auto", domaine, cible, objectif, monnaie,
      prime: primePalier(monnaie, objectif),
      ...avancement(mesure(instantane, domaine, cible), objectif),
    });
  }
  for (const q of etat?.quetes ?? []) {
    if (q.type !== "libre" || q.reussie) continue;
    const enCours = { ...q, ...avancement(mesure(instantane, q.domaine, q.cible), q.objectif) };
    liste.push(date && q.echeance ? { ...enCours, rythme: rythme(enCours, date) } : enCours);
  }
  return liste;
}

// Les réussites, la plus récente d'abord (chantiers SCI compris).
export function historique(etat) {
  const sci = sciConstruits(etat).map((p) => ({
    id: `sci:${p.parcelle}`, type: "sci", nom: p.nom, reussie: p.construite, prime: p.prime, monnaie: "pieces",
  }));
  // À date égale, la dernière inscrite d'abord (le plus haut palier franchi).
  return [...reussies(etat), ...sci]
    .map((q, i) => ({ q, i }))
    .sort((a, b) => String(b.q.reussie).localeCompare(String(a.q.reussie)) || b.i - a.i)
    .map(({ q }) => q);
}

// Crée une quête libre. L'objectif doit être au-dessus de la valeur actuelle.
export function nouvelleQuete(etat, instantane, { nom, domaine, cible, objectif, echeance, date, id }) {
  if (!cibleValide(domaine, cible)) throw new Error("Choisis ce que la quête doit suivre.");
  const o = Math.round(Number(objectif));
  if (!Number.isFinite(o) || o <= 0) throw new Error("Indique un objectif (un nombre positif).");
  const depart = mesure(instantane, domaine, cible);
  if (o <= depart) throw new Error("Cet objectif est déjà atteint : vise plus haut !");
  const ouvertes = (etat.quetes ?? []).filter((q) => q.type === "libre" && !q.reussie).length;
  if (ouvertes >= QUETES_LIBRES_MAX) throw new Error(`${QUETES_LIBRES_MAX} quêtes en cours au maximum.`);
  const ech = String(echeance ?? "").trim();
  if (ech && !echeanceValide(ech, date)) throw new Error("Choisis une échéance à partir de ce mois-ci.");
  const monnaie = DOMAINES[domaine].monnaie;
  const quete = {
    id: id ?? `libre:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    type: "libre",
    nom: String(nom ?? "").trim().slice(0, 60) || DOMAINES[domaine].cibles[cible],
    domaine, cible, objectif: o, depart, monnaie,
    prime: primeLibre(monnaie, o - depart),
    creee: date,
    ...(ech ? { echeance: ech } : {}),
    reussie: null,
  };
  return { etat: { ...etat, quetes: [...(etat.quetes ?? []), quete] }, quete };
}

// Seule une quête libre en cours peut être abandonnée.
export function supprimerQuete(etat, id) {
  const q = (etat.quetes ?? []).find((x) => x.id === id);
  if (!q || q.type !== "libre" || q.reussie) throw new Error("Cette quête ne peut pas être supprimée.");
  return { ...etat, quetes: etat.quetes.filter((x) => x.id !== id) };
}

// Inscrit tout ce que les données viennent de valider. Renvoie l'état (le même
// objet si rien n'a changé) et la liste des nouvelles réussites.
export function detecterReussites(instantane, etat, date) {
  const nouvelles = [];
  let quetes = etat.quetes ?? [];
  let sci = etat.sci ?? [];

  for (const cle of Object.keys(PALIERS)) {
    const [domaine, cible] = cle.split(":");
    const valeur = mesure(instantane, domaine, cible);
    const monnaie = DOMAINES[domaine].monnaie;
    for (const objectif of paliersOuverts(etat, cle)) {
      if (valeur < objectif) break;
      const q = { id: `auto:${cle}:${objectif}`, type: "auto", domaine, cible, objectif, monnaie, prime: primePalier(monnaie, objectif), reussie: date };
      quetes = [...quetes, q];
      nouvelles.push(q);
    }
  }

  quetes = quetes.map((q) => {
    if (q.type !== "libre" || q.reussie || mesure(instantane, q.domaine, q.cible) < q.objectif) return q;
    const fait = { ...q, reussie: date };
    nouvelles.push(fait);
    return fait;
  });

  sci = sci.map((p) => {
    if (p.construite || mesure(instantane, "epargne", p.enveloppe) < p.apport) return p;
    const fait = { ...p, construite: date };
    nouvelles.push({ id: `sci:${p.parcelle}`, type: "sci", nom: p.nom, prime: p.prime, monnaie: "pieces", reussie: date });
    return fait;
  });

  if (!nouvelles.length) return { etat, nouvelles };
  return { etat: { ...etat, quetes, sci }, nouvelles };
}
