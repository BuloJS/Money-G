// Stockage dans le navigateur, pour la démo. Jamais d'exception vers
// l'appelant : un navigateur en navigation privée peut refuser localStorage,
// et le jeu doit continuer à tourner (sans sauvegarde).

export function lire(cle) {
  try {
    const brut = localStorage.getItem(cle);
    return brut ? JSON.parse(brut) : null;
  } catch {
    return null;
  }
}

export function ecrire(cle, valeur) {
  try {
    localStorage.setItem(cle, JSON.stringify(valeur));
    return true;
  } catch {
    return false;
  }
}

export function effacer(cle) {
  try {
    localStorage.removeItem(cle);
  } catch {
    // rien à faire
  }
}
