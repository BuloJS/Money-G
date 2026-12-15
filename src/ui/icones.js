// La pièce du jeu est dessinée par nous (voir .piece dans style.css) :
// l'emoji 🪙 change d'allure d'un téléphone à l'autre (planète à anneau chez certains).
// Le cœur du jeu continue d'écrire 🪙 dans ses textes ; on le remplace au moment d'afficher.

const PIECE = '<i class="piece" role="img" aria-label="pièces"></i>';

const ECHAPPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const echapper = (texte) => String(texte).replace(/[&<>"']/g, (c) => ECHAPPES[c]);

/** HTML déjà construit (pas d'emoji dans les attributs) → pièces dessinées. */
export const avecPieces = (html) => html.replaceAll("🪙", PIECE);

/** Pose un texte brut dans un élément, avec la pièce dessinée. Renvoie l'élément. */
export function poserTexte(element, texte) {
  element.innerHTML = avecPieces(echapper(texte));
  return element;
}
