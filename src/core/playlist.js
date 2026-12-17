// La liste de lecture de « Mes musiques » : l'ordre (normal ou mélangé), le
// morceau en cours, suivant et précédent (on boucle). Pur : les morceaux
// eux-mêmes (fichiers) sont gardés ailleurs, sur l'appareil.

// Un titre lisible depuis un nom de fichier : sans extension ni tirets bas.
export function titreDepuisFichier(nom) {
  const t = String(nom ?? "").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  return (t || "Sans titre").slice(0, 80);
}

// `ids` : les morceaux dans l'ordre d'ajout.
export function nouvelleListe(ids = [], { melange = false, hasard = Math.random } = {}) {
  return { ids: [...ids], ordre: ordonner(ids, melange, hasard), melange, pos: 0 };
}

function ordonner(ids, melange, hasard) {
  const o = [...ids];
  if (!melange) return o;
  for (let i = o.length - 1; i > 0; i--) {
    const j = Math.floor(hasard() * (i + 1));
    [o[i], o[j]] = [o[j], o[i]];
  }
  return o;
}

export const enCours = (l) => l.ordre[l.pos] ?? null;

export function suivant(l) {
  if (!l.ordre.length) return { ...l, pos: 0 };
  return { ...l, pos: (l.pos + 1) % l.ordre.length };
}

export function precedent(l) {
  if (!l.ordre.length) return { ...l, pos: 0 };
  return { ...l, pos: (l.pos - 1 + l.ordre.length) % l.ordre.length };
}

// Jouer un morceau précis (on le retrouve dans l'ordre).
export function choisir(l, id) {
  const pos = l.ordre.indexOf(id);
  return pos < 0 ? l : { ...l, pos };
}

// Mélanger ou remettre dans l'ordre : le morceau en cours reste en cours.
export function basculerMelange(l, hasard = Math.random) {
  const courant = enCours(l);
  const melange = !l.melange;
  let ordre = ordonner(l.ids, melange, hasard);
  if (courant && melange) ordre = [courant, ...ordre.filter((x) => x !== courant)];
  return { ...l, melange, ordre, pos: courant ? ordre.indexOf(courant) : 0 };
}

// Ajouter des morceaux (à la fin) ; en retirer un (le suivant prend la place).
export function ajouter(l, nouveaux, hasard = Math.random) {
  const neufs = nouveaux.filter((id) => !l.ids.includes(id));
  const ids = [...l.ids, ...neufs];
  const ordre = [...l.ordre, ...ordonner(neufs, l.melange, hasard)];
  return { ...l, ids, ordre };
}

export function retirer(l, id) {
  const ids = l.ids.filter((x) => x !== id);
  const i = l.ordre.indexOf(id);
  const ordre = l.ordre.filter((x) => x !== id);
  let pos = l.pos;
  if (i >= 0 && i < pos) pos--;
  if (pos >= ordre.length) pos = 0;
  return { ...l, ids, ordre, pos };
}

// Un lien YouTube collé par le joueur → { video, liste } (l'un ou l'autre ou
// les deux), ou null. Accepte youtu.be, youtube.com (watch, shorts, embed,
// live, playlist), music.youtube.com, et un identifiant de vidéo seul.
const ID_VIDEO = /^[A-Za-z0-9_-]{11}$/;
const ID_LISTE = /^[A-Za-z0-9_-]{10,64}$/;
export function lienYoutube(texte) {
  const t = String(texte ?? "").trim();
  if (ID_VIDEO.test(t)) return { video: t, liste: null };
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    return null;
  }
  const hote = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  let video = null;
  if (hote === "youtu.be") video = u.pathname.split("/")[1] ?? null;
  else if (hote === "youtube.com" || hote === "youtube-nocookie.com") {
    const [, genre, id] = u.pathname.split("/");
    if (genre === "watch") video = u.searchParams.get("v");
    else if (["shorts", "embed", "live", "v"].includes(genre)) video = id ?? null;
  } else return null;
  if (video && !ID_VIDEO.test(video)) video = null;
  let liste = u.searchParams.get("list");
  if (liste && !ID_LISTE.test(liste)) liste = null;
  // Les « mix » automatiques (RD…) ne se lisent pas hors de YouTube : la vidéo seule.
  if (liste?.startsWith("RD") && video) liste = null;
  return video || liste ? { video, liste } : null;
}
