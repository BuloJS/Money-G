// Transforme les données brutes de mes applications en l'instantané commun
// (voir docs/DESIGN.md). Fonctions pures : aucun réseau, aucun DOM, donc
// testables avec node --test.
//
// Les calculs de Finance et de Bourse sont RECOPIÉS de ces applications, pour
// que le village affiche les mêmes chiffres sans modifier leurs repos. Les
// tests (tests/normaliser.test.js) comparent le résultat à des valeurs
// obtenues avec le code d'origine : si une formule change là-bas, mets à jour
// la copie et le jeu d'exemple ensemble.

// --------------------------------------------------------------- Finance --
// Copie de `computeYear` et `carryInFor` (Finance, index.html).

const ENVELOPPES = [
  { cle: "livret", taux: "tLivret", annuel: true },
  { cle: "pea", taux: "tPea", annuel: false },
  { cle: "pel", taux: "tPel", annuel: true },
  { cle: "cto", taux: "tCto", annuel: false },
];
const CLES = ENVELOPPES.map((e) => e.cle);
const LIGNE_TAUX = 11; // le taux de l'année se saisit sur la ligne de décembre
const CLE_LOCALE_FINANCE = "compta.epargne.v1";

function parEnveloppe(valeur) {
  return Object.fromEntries(CLES.map((k) => [k, valeur]));
}

// Ce que stocke Finance : l'état lui-même (`years`), ou une copie brute du
// localStorage `{ "compta.epargne.v1": "{…}" }` laissée par une reprise.
function deballerFinance(data) {
  if (!data || typeof data !== "object") return null;
  if (data.years) return data;
  const emballe = data[CLE_LOCALE_FINANCE];
  if (typeof emballe === "string") {
    try {
      const e = JSON.parse(emballe);
      return e?.years ? e : null;
    } catch {
      return null;
    }
  }
  return emballe?.years ? emballe : null;
}

function nombreOuNul(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// Part de la Rentrée affectée à chaque enveloppe (row.details.rentree[].dest).
function affectations(ligne) {
  const out = parEnveloppe(0);
  const items = ligne?.details?.rentree;
  if (Array.isArray(items)) {
    for (const it of items) {
      if (it && CLES.includes(it.dest)) out[it.dest] += Number(it.amount) || 0;
    }
  }
  return out;
}

function calculerAnnee(lignes, report) {
  const solde = {};
  for (const e of ENVELOPPES) solde[e.cle] = report[e.cle] || 0;
  const herites = report.taux || {};
  const taux = {};
  for (const e of ENVELOPPES) {
    const saisi = nombreOuNul(lignes[LIGNE_TAUX]?.[e.taux]);
    taux[e.cle] = saisi !== null ? saisi : herites[e.cle] || 0;
  }
  const acquis = parEnveloppe(0);
  const mois = [];
  for (let m = 0; m < 12; m++) {
    const r = lignes[m] || {};
    const alloc = affectations(r);
    let entrees = 0;
    const cumuls = {};
    for (const e of ENVELOPPES) {
      const t = taux[e.cle];
      const dep = nombreOuNul(r[e.cle]) || 0;
      if (e.annuel) {
        // Intérêts acquis chaque mois, versés en décembre.
        acquis[e.cle] += solde[e.cle] * (t / 1200);
        solde[e.cle] += dep + alloc[e.cle];
        if (m === 11) solde[e.cle] += acquis[e.cle];
      } else {
        solde[e.cle] = solde[e.cle] * (1 + t / 1200) + dep + alloc[e.cle];
      }
      cumuls[e.cle] = solde[e.cle];
      entrees += dep + alloc[e.cle];
    }
    mois.push({ cumuls, entrees });
  }
  return { mois, fin: { ...solde }, taux };
}

// Soldes à la date donnée et total de ce qui est entré dans les enveloppes
// (versements + rentrées affectées) jusqu'à ce mois inclus.
export function resumeFinance(data, dateIso) {
  const etat = deballerFinance(data);
  const vide = { parEnveloppe: parEnveloppe(0), total: 0, entreesCumulees: 0 };
  if (!etat) return vide;

  const annee = Number(dateIso.slice(0, 4));
  const moisCourant = Number(dateIso.slice(5, 7)) - 1;
  const ouverture = etat.opening || {};

  let report = { taux: parEnveloppe(0) };
  for (const k of CLES) report[k] = Number(ouverture[k]) || 0;
  let soldes = Object.fromEntries(CLES.map((k) => [k, report[k]]));
  let entrees = 0;

  for (const a of Object.keys(etat.years || {}).sort()) {
    if (Number(a) > annee) break;
    const lignes = etat.years[a]?.rows || [];
    const c = calculerAnnee(lignes, report);
    const dernier = Number(a) < annee ? 11 : moisCourant;
    soldes = c.mois[dernier].cumuls;
    for (let m = 0; m <= dernier; m++) entrees += c.mois[m].entrees;
    report = { taux: c.taux, ...c.fin };
  }

  const arrondis = Object.fromEntries(CLES.map((k) => [k, arrondi(soldes[k])]));
  return {
    parEnveloppe: arrondis,
    total: arrondi(CLES.reduce((t, k) => t + soldes[k], 0)),
    entreesCumulees: arrondi(entrees),
  };
}

// ---------------------------------------------------------------- Bourse --
// Copie de `enEuros` et `calculer` (Bourse, assets/app.js).

export function valoriserBourse(positions, cours) {
  const taux = cours?.taux || {};
  const enEuros = (montant, devise) => {
    if (!devise || devise === "EUR") return montant;
    if (devise === "USD" && taux.EURUSD) return montant / taux.EURUSD;
    return montant; // devise inconnue : Bourse n'invente pas de taux non plus
  };
  const lignes = (Array.isArray(positions) ? positions : [])
    .filter((p) => p && typeof p.ticker === "string" && Number(p.qte) > 0)
    .map((p) => {
      const qte = Number(p.qte);
      const pru = Number(p.pru) || 0;
      // Un cours saisi à la main prime sur le cours récupéré.
      const manuel = Number(p.cours) > 0;
      const v = manuel
        ? { prix: Number(p.cours), veille: Number(p.veille) || Number(p.cours), devise: "EUR" }
        : cours?.valeurs?.[p.ticker];
      const base = { ticker: p.ticker, nom: p.nom || v?.nom || p.ticker, qte, pru };
      if (!v || !Number.isFinite(Number(v.prix))) {
        return { ...base, manquant: true, prix: null, devise: null, valo: 0, investi: pru * qte, pv: 0, pvPct: 0, jour: 0 };
      }
      const prix = Number(v.prix);
      const valo = enEuros(prix * qte, v.devise);
      const investi = pru * qte;
      return {
        ...base,
        manquant: false,
        prix,
        devise: v.devise || "EUR",
        valo: arrondi(valo),
        investi: arrondi(investi),
        pv: arrondi(valo - investi),
        pvPct: investi ? ((valo - investi) / investi) * 100 : 0,
        jour: v.veille ? ((prix - v.veille) / v.veille) * 100 : 0,
      };
    });
  const cotees = lignes.filter((l) => !l.manquant);
  const valeur = cotees.reduce((t, l) => t + l.valo, 0);
  const investi = cotees.reduce((t, l) => t + l.investi, 0);
  return { positions: lignes, valeur: arrondi(valeur), investi: arrondi(investi), plusValue: arrondi(valeur - investi) };
}

// ---------------------------------------------------------------- Series --

const STATUTS = { watched: "vue", watching: "en-cours", watchlist: "a-voir" };

export function resumeSeries(lignes) {
  const liste = (Array.isArray(lignes) ? lignes : [])
    .filter((s) => s && typeof s.title === "string")
    .map((s) => ({
      titre: s.title,
      annee: Number(s.year) || null,
      note: Number(s.rating) > 0 ? Number(s.rating) : null,
      statut: STATUTS[s.status] ?? "vue",
      affiche: typeof s.poster === "string" && /^https:\/\//.test(s.poster) ? s.poster : null,
      favori: !!s.favorite,
      priorite: Number(s.priority) || 2,
    }));
  return {
    vues: liste.filter((s) => s.statut === "vue").length,
    notees: liste.filter((s) => s.note !== null).length,
    liste,
  };
}

// ------------------------------------------------------------------ Menu --

const CATEGORIES = ["restaurant", "bar", "boite", "ski", "stade"];

export function resumeLieux(data) {
  const lieux = (Array.isArray(data?.places) ? data.places : [])
    .filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && CATEGORIES.includes(p.cat))
    .map((p) => ({
      nom: String(p.name || "Sans nom"),
      ville: String(p.city || ""),
      cat: p.cat,
      lat: p.lat,
      lon: p.lon,
      note: Number(p.rating) || 0,
    }));
  const parCategorie = Object.fromEntries(CATEGORIES.map((c) => [c, lieux.filter((l) => l.cat === c).length]));
  return { total: lieux.length, parCategorie, liste: lieux };
}

// ------------------------------------------------------------ assemblage --

export function construireInstantane({ finance, positions, cours, series, menu }, dateIso) {
  return {
    date: dateIso,
    finance: resumeFinance(finance, dateIso),
    bourse: valoriserBourse(positions, cours),
    series: resumeSeries(series),
    lieux: resumeLieux(menu),
  };
}

function arrondi(x) {
  return Math.round(x * 100) / 100;
}
