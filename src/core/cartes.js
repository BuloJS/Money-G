// Ma collection de cartes Pokémon. Aucune autre appli ne la connaît : elle vit
// dans l'état du village (`etat.cartes`). Chaque carte a un nom, un numéro, sa
// valeur moyenne (que je saisis, ex. ma cote Cardmarket), une quantité et un
// type, qui donne sa couleur à la créature qui se promène sur l'île.
// Sa valeur compte dans le bilan du patrimoine, pas dans les pièces.

// La couleur sert à la pastille du panneau et à la créature sur l'île.
export const TYPES_CARTE = [
  { id: "feu", nom: "Feu", couleur: "#e8582c" },
  { id: "eau", nom: "Eau", couleur: "#3f8fe0" },
  { id: "plante", nom: "Plante", couleur: "#5bb04a" },
  { id: "electrique", nom: "Électrique", couleur: "#f2c230" },
  { id: "psy", nom: "Psy", couleur: "#b06cc8" },
  { id: "combat", nom: "Combat", couleur: "#b5651d" },
  { id: "obscurite", nom: "Obscurité", couleur: "#4a4458" },
  { id: "metal", nom: "Métal", couleur: "#9aa5ae" },
  { id: "dragon", nom: "Dragon", couleur: "#c9a227" },
  { id: "incolore", nom: "Incolore", couleur: "#e9e2d0" },
];
const IDS_TYPES = TYPES_CARTE.map((t) => t.id);

export const CARTES_MAX = 500;
export const VALEUR_CARTE_MAX = 1_000_000;
export const QUANTITE_MAX = 99;

export function cartesDe(etat) {
  return etat?.cartes ?? [];
}

// Valeur d'une ligne (valeur moyenne × quantité).
export const valeurLigne = (c) => c.valeur * c.quantite;

export function valeurCollection(etat) {
  return Math.round(cartesDe(etat).reduce((t, c) => t + valeurLigne(c), 0) * 100) / 100;
}

// Les cartes, la plus précieuse d'abord.
export function cartesTriees(etat) {
  return [...cartesDe(etat)].sort((a, b) => valeurLigne(b) - valeurLigne(a) || a.nom.localeCompare(b.nom, "fr"));
}

function lireChamps(champs) {
  const nom = String(champs.nom ?? "").trim().slice(0, 40);
  if (!nom) throw new Error("Indique le nom de la carte.");
  const numero = String(champs.numero ?? "").trim().slice(0, 20);
  const brut = String(champs.valeur ?? "").replace(",", ".").replace(/\s/g, "");
  const valeur = Math.round(Number(brut) * 100) / 100;
  if (brut === "" || !Number.isFinite(valeur) || valeur < 0) throw new Error("Indique la valeur moyenne en euros (0 ou plus).");
  if (valeur > VALEUR_CARTE_MAX) throw new Error("Cette valeur paraît bien grande pour une carte.");
  const q = champs.quantite === undefined || champs.quantite === "" ? 1 : Math.floor(Number(champs.quantite));
  if (!Number.isFinite(q) || q < 1 || q > QUANTITE_MAX) throw new Error(`Quantité entre 1 et ${QUANTITE_MAX}.`);
  const type = IDS_TYPES.includes(champs.type) ? champs.type : "incolore";
  return { nom, numero, valeur, quantite: q, type };
}

export function ajouterCarte(etat, champs, { date, id } = {}) {
  const liste = cartesDe(etat);
  if (liste.length >= CARTES_MAX) throw new Error(`${CARTES_MAX} cartes au maximum.`);
  const carte = {
    id: id ?? `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    ...lireChamps(champs),
    ajoutee: date ?? null,
  };
  return { etat: { ...etat, cartes: [...liste, carte] }, carte };
}

export function modifierCarte(etat, id, champs) {
  const liste = cartesDe(etat);
  const ancienne = liste.find((c) => c.id === id);
  if (!ancienne) throw new Error("Carte introuvable.");
  const carte = { ...ancienne, ...lireChamps(champs) };
  return { etat: { ...etat, cartes: liste.map((c) => (c.id === id ? carte : c)) }, carte };
}

export function supprimerCarte(etat, id) {
  const liste = cartesDe(etat);
  if (!liste.some((c) => c.id === id)) throw new Error("Carte introuvable.");
  return { ...etat, cartes: liste.filter((c) => c.id !== id) };
}

// Lecture tolérante depuis le stockage : une carte abîmée est ignorée.
export function validerCartes(brut) {
  if (!Array.isArray(brut)) return [];
  return brut
    .filter((c) => c && typeof c.id === "string" && typeof c.nom === "string" && Number.isFinite(c.valeur) && c.valeur >= 0)
    .slice(0, CARTES_MAX)
    .map((c) => ({
      id: c.id,
      nom: c.nom.slice(0, 40),
      numero: typeof c.numero === "string" ? c.numero.slice(0, 20) : "",
      valeur: Math.min(c.valeur, VALEUR_CARTE_MAX),
      quantite: Number.isInteger(c.quantite) && c.quantite >= 1 ? Math.min(c.quantite, QUANTITE_MAX) : 1,
      type: IDS_TYPES.includes(c.type) ? c.type : "incolore",
      ajoutee: typeof c.ajoutee === "string" ? c.ajoutee : null,
    }));
}
