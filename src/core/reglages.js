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
