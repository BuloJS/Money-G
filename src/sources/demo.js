// Source de démo : une personne fictive dont la vie avance mois par mois.
//
// `instantaneDemo(mois)` renvoie l'instantané `mois` mois après le début de la
// démo. Même forme que la source réelle (voir docs/DESIGN.md) : le reste du
// jeu ne sait pas d'où viennent les données.
//
// Tout est déterministe : le même mois donne toujours le même instantané, ce
// qui permet de reculer et d'avancer le curseur du temps à volonté.

export const MOIS_MAX = 60;
const DEBUT = { annee: 2026, mois: 0 }; // janvier 2026

// Taux annuels, en %.
const TAUX = { livret: 3, pea: 6, pel: 2.25, cto: 5 };

// Ce qui est déjà dans les enveloppes au début de la démo.
const OUVERTURE = { livret: 2400, pea: 1200, pel: 0, cto: 0 };
const ENTREES_AVANT = 3600; // déjà versé avant la démo

// Versements du mois `m` (0 = premier mois de la démo).
function versementsDuMois(m) {
  const alea = hasard(m);
  const v = {
    livret: 250 + Math.round(alea * 4) * 25,
    pea: 200,
    pel: m >= 12 ? 50 : 0,
    cto: m >= 24 ? 75 : 0,
  };
  if (m % 11 === 7) v.livret = 0; // un mois sans épargne de temps en temps
  if (m === 20) v.livret = -1500; // un retrait : il retire des pièces
  return v;
}

export function instantaneDemo(mois) {
  const fin = Math.max(0, Math.min(MOIS_MAX, Math.floor(mois)));
  const soldes = { ...OUVERTURE };
  let entrees = ENTREES_AVANT;
  for (let m = 0; m < fin; m++) {
    const v = versementsDuMois(m);
    for (const e of Object.keys(soldes)) {
      soldes[e] = soldes[e] * (1 + TAUX[e] / 1200) + v[e];
      entrees += v[e];
    }
  }
  const parEnveloppe = Object.fromEntries(Object.entries(soldes).map(([k, x]) => [k, arrondi(x)]));
  const total = arrondi(Object.values(soldes).reduce((a, b) => a + b, 0));

  return {
    date: dateDuMois(fin),
    finance: { parEnveloppe, total, entreesCumulees: entrees },
    bourse: bourseDuMois(fin),
    series: seriesDuMois(fin),
    lieux: lieuxDuMois(fin),
  };
}

function bourseDuMois(m) {
  // Deux lignes achetées au fil de l'eau ; le cours ondule autour d'une hausse lente.
  const positions = [
    { ticker: "PHARE", nom: "Phares Réunis", qte: 20 + Math.floor(m * 0.8), pru: 62 },
    { ticker: "ALIZE", nom: "Alizé Énergie", qte: 10 + Math.floor(m * 0.5), pru: 118 },
  ].map((p, i) => {
    const prix = arrondi(p.pru * (1 + m * 0.006 + 0.07 * Math.sin(m / 3 + i)));
    const veille = arrondi(prix * (1 - 0.01 * Math.sin(m + i)));
    return { ...p, prix, veille };
  });
  const valeur = arrondi(positions.reduce((t, p) => t + p.qte * p.prix, 0));
  const investi = arrondi(positions.reduce((t, p) => t + p.qte * p.pru, 0));
  return { positions, valeur, investi };
}

const TITRES = [
  "Les Phares", "Marée Haute", "Le Cartographe", "Nuit Blanche", "Station Nord",
  "La Dernière Escale", "Les Pêcheurs d'Ys", "Code Corail", "Brise-Lames", "Le Sémaphore",
];

function seriesDuMois(m) {
  const vues = 42 + Math.floor(m * 1.6);
  const notees = vues - 2;
  const liste = TITRES.map((titre, i) => ({
    titre,
    note: 5 - (i % 5) * 0.5,
    statut: i < 8 ? "vue" : "a-voir",
  }));
  return { vues, notees, liste };
}

function lieuxDuMois(m) {
  const total = 138 + Math.floor(m * 1.4);
  const ski = 3 + Math.floor(m / 18);
  const stade = 4 + Math.floor(m / 24);
  const boite = 12 + Math.floor(m / 10);
  const bar = Math.round((total - ski - stade - boite) * 0.4);
  const restaurant = total - ski - stade - boite - bar;
  return { total, parCategorie: { restaurant, bar, boite, ski, stade }, liste: [] };
}

export function dateDuMois(m) {
  const t = DEBUT.mois + m;
  const annee = DEBUT.annee + Math.floor(t / 12);
  const mois = (t % 12) + 1;
  return `${annee}-${String(mois).padStart(2, "0")}-01`;
}

// Pseudo-hasard déterministe dans [0, 1[.
function hasard(n) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function arrondi(x) {
  return Math.round(x * 100) / 100;
}
