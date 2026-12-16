// Tous les chiffres du jeu, au même endroit.
//
// Modifier un seuil, un prix ou un gain se fait ici, sans toucher au reste.
// Les seuils pourront aussi être surchargés depuis la mairie (jalon M3) :
// voir `seuilsDe` dans niveaux.js.

export const MONNAIES = {
  pieces: { id: "pieces", nom: "pièces", icone: "🪙" },
  tickets: { id: "tickets", nom: "tickets", icone: "🎟️" },
};

// Un bâtiment = une mesure tirée de l'instantané, une liste de seuils
// (extensible : ajouter un seuil ajoute un niveau) et la monnaie qui paie ses
// matériaux. En dessous du premier seuil, le bâtiment est au niveau 0.
export const BATIMENTS = {
  maison: {
    id: "maison",
    nom: "Maison",
    icone: "🏠",
    source: "Finance",
    mesure: "Total épargné",
    unite: "€",
    seuils: [5000, 10000, 20000],
    monnaie: "pieces",
  },
  bourse: {
    id: "bourse",
    nom: "Bourse",
    icone: "📈",
    source: "Bourse",
    mesure: "Valeur du portefeuille",
    unite: "€",
    seuils: [5000, 10000, 25000],
    monnaie: "pieces",
  },
  cinema: {
    id: "cinema",
    nom: "Cinéma",
    icone: "🎬",
    source: "Series",
    mesure: "Séries vues",
    unite: "séries",
    seuils: [50, 75, 100],
    monnaie: "tickets",
  },
  bar: {
    id: "bar",
    nom: "Bar",
    icone: "🍺",
    source: "Menu",
    mesure: "Lieux enregistrés",
    unite: "lieux",
    seuils: [150, 175, 200],
    monnaie: "tickets",
  },
  mairie: {
    id: "mairie",
    nom: "Mairie",
    icone: "🏛️",
    source: "Village",
    mesure: "Quêtes réussies",
    unite: "quêtes",
    seuils: [1, 3, 10],
    monnaie: "pieces",
  },
};

// Dans l'ordre de progression. `niveauMin` plafonne le matériau par le niveau
// du bâtiment : impossible d'acheter la brique avant le niveau 3.
export const MATERIAUX = [
  { id: "bois", nom: "Bois", icone: "🪵", niveauMin: 0 },
  { id: "pierre", nom: "Pierre", icone: "🪨", niveauMin: 2 },
  { id: "brique", nom: "Brique et ardoise", icone: "🧱", niveauMin: 3 },
];

export const PRIX_MATERIAUX = {
  pieces: { pierre: 1000, brique: 2500 },
  tickets: { pierre: 200, brique: 500 },
};

export const GAINS = {
  // 1 € entré dans une enveloppe Finance (versement ou rentrée affectée).
  piecesParEuro: 1,
  ticketsParSerieNotee: 10,
  ticketsParLieu: 10,
};

export const DOTATION_PAR_DEFAUT = { pieces: 1500, tickets: 200 };

// 🚗 Garage de la Maison : la voiture se déclare à la main (oui / non et sa
// valeur estimée). Elle compte dans le patrimoine affiché, pas dans le niveau
// de la Maison (qui suit l'épargne) ni dans les pièces (ce n'est pas de
// l'argent qui entre). Le modèle garé devant dépend de la valeur.
export const VOITURES = [
  { id: "citadine", nom: "Citadine", jusqua: 10000 },
  { id: "berline", nom: "Berline", jusqua: 30000 },
  { id: "sportive", nom: "Sportive", jusqua: Infinity },
];
export const VOITURE_VALEUR_MAX = 10_000_000;

// ------------------------------------------------------------------ quêtes --
// Ce qu'une quête peut suivre : un domaine (et sa monnaie de prime) et une
// cible précise dans ce domaine. Toujours validé par les vraies données.
export const DOMAINES = {
  epargne: {
    nom: "Épargne",
    monnaie: "pieces",
    unite: "€",
    cibles: { total: "Épargne totale", livret: "Livret", pea: "PEA", pel: "PEL", cto: "CTO" },
  },
  bourse: { nom: "Bourse", monnaie: "pieces", unite: "€", cibles: { valeur: "Portefeuille Bourse" } },
  series: { nom: "Séries", monnaie: "tickets", unite: "séries", cibles: { vues: "Séries vues" } },
  lieux: {
    nom: "Lieux",
    monnaie: "tickets",
    unite: "lieux",
    cibles: { total: "Lieux enregistrés", restaurant: "Restaurants", bar: "Bars", boite: "Boîtes", ski: "Stations de ski", stade: "Stades" },
  },
};

// Paliers automatiques, sans configuration. Seuls ceux qui n'étaient pas
// encore atteints à l'ouverture du village sont proposés.
export const PALIERS = {
  "epargne:total": [1000, 2500, 5000, 7500, 10000, 15000, 20000, 30000, 40000, 50000, 75000, 100000, 150000, 200000],
  "series:vues": [10, 25, 50, 75, 100, 150, 200, 300, 400, 500],
  "lieux:total": [25, 50, 100, 150, 200, 250, 300, 400, 500],
};

// Primes. Palier : proportionnelle à l'objectif. Quête libre et chantier SCI :
// proportionnelle au chemin restant à la création (rien à gagner à se fixer un
// objectif déjà presque atteint).
export const PRIMES = {
  pieces: { palier: 0.05, libre: 0.1, min: 250, max: 2500, arrondi: 50 },
  tickets: { palier: 1, libre: 5, min: 50, max: 300, arrondi: 10 },
};

export const QUETES_LIBRES_MAX = 6;

// --------------------------------------------------------------------- SCI --
export const PARCELLES = ["sci1", "sci2", "sci3"];

// -------------------------------------------------------------------- déco --
// Achetée une fois, posée à un endroit fixe de l'île (rien à placer).
export const COLLECTIONS = {
  port: { nom: "Port et nature", monnaie: "pieces" },
  fete: { nom: "Fête", monnaie: "tickets" },
};

export const DECOS = [
  { id: "fleurs", nom: "Massifs de fleurs", icone: "🌷", collection: "port", prix: 50 },
  { id: "bancs", nom: "Bancs sur la place", icone: "🪑", collection: "port", prix: 100 },
  { id: "lampadaires", nom: "Lampadaires", icone: "💡", collection: "port", prix: 150, detail: "s'allument le soir" },
  { id: "voilier", nom: "Voilier au ponton", icone: "⛵", collection: "port", prix: 300 },
  { id: "fontaine", nom: "Fontaine", icone: "⛲", collection: "port", prix: 400 },
  { id: "phare", nom: "Phare", icone: "🗼", collection: "port", prix: 500, detail: "tourne la nuit" },
  { id: "jetski", nom: "Jet ski au ponton", icone: "🚤", collection: "port", prix: 800, detail: "pilote autour de l'île, avec des sauts" },
  // N'apparaît qu'une fois l'île secrète découverte (`requis`).
  { id: "avion", nom: "Avion de l'aérodrome", icone: "✈️", collection: "port", prix: 3000, detail: "dans le hangar de l'île secrète : vole au-dessus des îles", requis: "secret" },
  { id: "fanions", nom: "Fanions", icone: "🎏", collection: "fete", prix: 20 },
  { id: "lampions", nom: "Lampions", icone: "🏮", collection: "fete", prix: 50, detail: "brillent le soir" },
  { id: "feu", nom: "Feu de camp sur la plage", icone: "🔥", collection: "fete", prix: 80 },
  { id: "kiosque", nom: "Kiosque à musique", icone: "🎺", collection: "fete", prix: 150 },
];
