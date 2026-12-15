// Matériaux des bâtiments. Tout se déduit du journal des achats : il n'y a pas
// de champ « matériau actuel » à tenir à jour.

import { BATIMENTS, MATERIAUX, PRIX_MATERIAUX, MONNAIES } from "./reglages.js";

export function materiauActuel(journal, batiment) {
  let actuel = MATERIAUX[0].id;
  for (const achat of journal) {
    if (achat.quoi === "materiau" && achat.batiment === batiment) actuel = achat.valeur;
  }
  return actuel;
}

// La prochaine amélioration possible d'un bâtiment, avec ce qui la bloque.
// Renvoie null quand le dernier matériau est déjà posé.
export function prochainMateriau(batiment, niveau, journal, soldes) {
  const regle = BATIMENTS[batiment];
  const index = MATERIAUX.findIndex((m) => m.id === materiauActuel(journal, batiment));
  const suivant = MATERIAUX[index + 1];
  if (!suivant) return null;

  const monnaie = regle.monnaie;
  const prix = PRIX_MATERIAUX[monnaie][suivant.id];
  let raison = null;
  if (niveau < suivant.niveauMin) {
    raison = `Disponible au niveau ${suivant.niveauMin}`;
  } else if (soldes[monnaie] < prix) {
    raison = `Il te manque ${prix - soldes[monnaie]} ${MONNAIES[monnaie].icone}`;
  }
  return { materiau: suivant, prix, monnaie, possible: raison === null, raison };
}

// Renvoie un NOUVEL état avec l'achat ajouté au journal.
// Lève une erreur lisible si l'achat n'est pas permis.
export function acheterMateriau(etat, batiment, niveau, soldes, date) {
  const offre = prochainMateriau(batiment, niveau, etat.journal, soldes);
  if (!offre) throw new Error("Ce bâtiment a déjà le meilleur matériau.");
  if (!offre.possible) throw new Error(offre.raison);
  const achat = {
    quoi: "materiau",
    batiment,
    valeur: offre.materiau.id,
    prix: offre.prix,
    monnaie: offre.monnaie,
    date,
  };
  return { etat: { ...etat, journal: [...etat.journal, achat] }, achat };
}
