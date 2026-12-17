// « Mes musiques » : le joueur ajoute des fichiers audio de son appareil ou
// des liens YouTube, le jeu les lit pendant qu'il joue. La liste reste sur
// l'appareil (IndexedDB) : rien n'est envoyé au serveur du jeu, et aucune
// musique n'est livrée avec le jeu. YouTube n'est contacté que pour lire un
// lien YouTube, avec son lecteur officiel, visible.

import { ajouter, basculerMelange, choisir, enCours, lienYoutube, nouvelleListe, precedent, retirer, suivant, titreDepuisFichier } from "../core/playlist.js";
import { creerYoutube } from "./youtube.js";

const BASE = "money-g-musique";
const CLE_VOLUME = "money-g:musique-volume";
const CLE_MELANGE = "money-g:musique-melange";

// ---------------------------------------------------- stockage local --
function ouvrirBase() {
  return new Promise((ok, ko) => {
    if (!("indexedDB" in window)) return ko(new Error("pas d'IndexedDB"));
    const r = indexedDB.open(BASE, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("morceaux", { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}
async function transaction(mode, faire) {
  const db = await ouvrirBase();
  return new Promise((ok, ko) => {
    const tx = db.transaction("morceaux", mode);
    const resultat = faire(tx.objectStore("morceaux"));
    tx.oncomplete = () => ok(resultat?.result ?? resultat);
    tx.onerror = () => ko(tx.error);
    tx.onabort = () => ko(tx.error);
  });
}

// `hoteVideo` : l'élément où mettre la vidéo YouTube.
export function creerMusique({ surChangement = () => {}, hoteVideo = null } = {}) {
  const audio = new Audio();
  audio.preload = "auto";
  let volume = 0.6;
  try {
    volume = Math.max(0, Math.min(1, Number(localStorage.getItem(CLE_VOLUME) ?? 0.6)));
  } catch {
    // pas de préférence
  }
  audio.volume = volume;
  const morceaux = new Map(); // id → { id, titre, blob } ou { id, titre, yt: { video, liste } }
  let erreurs = 0;
  let liste = nouvelleListe([]);
  let url = null;
  let charge = null; // le chargement depuis l'appareil (une fois)
  let enMemoireSeulement = false; // plus de place sur l'appareil : gardés le temps de la visite
  let video = false; // le morceau en cours est un lien YouTube
  let souci = null; // « YouTube ne répond pas »…
  const yt = hoteVideo
    ? creerYoutube(hoteVideo, {
        surFin: () => passer(1),
        surEtat: () => prevenir(),
        surTitre: (titre) => nommer(enCours(liste), titre),
        surErreur: (quoi) => {
          souci = quoi === "api" ? "YouTube ne répond pas (connexion ?)." : "Cette vidéo ne se lit pas hors de YouTube : on passe.";
          if (quoi === "video" && ++erreurs <= liste.ids.length) passer(1);
          else prevenir();
        },
      })
    : null;
  yt?.regler(volume);

  const etat = () => ({
    morceaux: liste.ids.map((id) => ({ id, titre: morceaux.get(id)?.titre ?? "?" })),
    courant: enCours(liste),
    titre: morceaux.get(enCours(liste))?.titre ?? null,
    joue: video ? !!yt?.joue : !audio.paused && !!url,
    video,
    souci,
    melange: liste.melange,
    volume: audio.volume,
    enMemoireSeulement,
  });
  const prevenir = () => surChangement(etat());

  function charger() {
    charge ??= (async () => {
      try {
        const tous = await transaction("readonly", (s) => s.getAll());
        tous.sort((a, b) => a.ajout - b.ajout);
        for (const m of tous) morceaux.set(m.id, m);
        let melange = false;
        try {
          melange = localStorage.getItem(CLE_MELANGE) === "1";
        } catch {
          // non
        }
        liste = nouvelleListe(tous.map((m) => m.id), { melange });
      } catch {
        enMemoireSeulement = true;
      }
      prevenir();
    })();
    return charge;
  }

  // Le vrai titre d'une vidéo YouTube, appris en la lisant : retenu.
  function nommer(id, titre) {
    const m = morceaux.get(id);
    if (!m?.yt || m.titre === titre) return;
    m.titre = titre.slice(0, 80);
    if (!enMemoireSeulement) transaction("readwrite", (s) => s.put(m)).catch(() => {});
    prevenir();
  }

  // Lire le morceau en cours (depuis le début).
  function lireCourant() {
    const m = morceaux.get(enCours(liste));
    if (url) URL.revokeObjectURL(url);
    url = null;
    souci = null;
    if (!m) {
      audio.removeAttribute("src");
      if (video) yt?.arreter();
      video = false;
      prevenir();
      return;
    }
    if (m.yt) {
      audio.pause();
      audio.removeAttribute("src");
      video = true;
      yt?.lire(m.yt);
      prevenir();
      return;
    }
    if (video) yt?.arreter();
    video = false;
    url = URL.createObjectURL(m.blob);
    audio.src = url;
    audio.play().catch(() => {}).finally(prevenir);
    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: m.titre, artist: "Mes musiques", album: "Money-G" });
    }
  }

  audio.addEventListener("ended", () => {
    liste = suivant(liste);
    lireCourant();
  });
  audio.addEventListener("play", prevenir);
  audio.addEventListener("pause", prevenir);
  // Un fichier illisible : on passe au suivant (sans boucler à l'infini).
  audio.addEventListener("error", () => {
    if (!url || ++erreurs > liste.ids.length) return;
    liste = suivant(liste);
    lireCourant();
  });
  audio.addEventListener("playing", () => {
    erreurs = 0;
  });

  // Les touches du téléphone (écran verrouillé, casque).
  if ("mediaSession" in navigator) {
    const ms = navigator.mediaSession;
    try {
      ms.setActionHandler("play", () => basculer());
      ms.setActionHandler("pause", () => basculer());
      ms.setActionHandler("nexttrack", () => passer(1));
      ms.setActionHandler("previoustrack", () => passer(-1));
    } catch {
      // pas toutes les actions : tant pis
    }
  }

  async function ajouterFichiers(fichiers) {
    await charger();
    const neufs = [];
    for (const f of fichiers) {
      if (!f.type.startsWith("audio/") && !/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i.test(f.name)) continue;
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const m = { id, titre: titreDepuisFichier(f.name), blob: f, ajout: Date.now() + neufs.length };
      morceaux.set(id, m);
      neufs.push(m);
    }
    if (!neufs.length) return 0;
    if (!enMemoireSeulement) {
      try {
        await transaction("readwrite", (s) => {
          for (const m of neufs) s.put(m);
        });
      } catch {
        enMemoireSeulement = true; // plus de place : on les garde pour cette visite
      }
    }
    const vide = !liste.ids.length;
    liste = ajouter(liste, neufs.map((m) => m.id));
    if (vide || !etat().joue) {
      liste = choisir(liste, neufs[0].id);
      lireCourant();
    }
    prevenir();
    return neufs.length;
  }

  // Un lien YouTube collé : ajouté à la liste (false s'il n'est pas reconnu).
  async function ajouterLien(texte) {
    const src = lienYoutube(texte);
    if (!src) return false;
    await charger();
    const deja = [...morceaux.values()].find((m) => m.yt && m.yt.video === src.video && m.yt.liste === src.liste);
    if (deja) {
      jouer(deja.id);
      return true;
    }
    const id = `yt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const m = { id, titre: src.liste ? "Playlist YouTube" : "Vidéo YouTube", yt: src, ajout: Date.now() };
    morceaux.set(id, m);
    if (!enMemoireSeulement) {
      try {
        await transaction("readwrite", (s) => s.put(m));
      } catch {
        enMemoireSeulement = true;
      }
    }
    liste = choisir(ajouter(liste, [id]), id);
    lireCourant();
    return true;
  }

  async function enlever(id) {
    const courant = enCours(liste) === id;
    liste = retirer(liste, id);
    morceaux.delete(id);
    try {
      await transaction("readwrite", (s) => s.delete(id));
    } catch {
      // déjà parti
    }
    if (courant) {
      if (liste.ids.length && etat().joue) lireCourant();
      else {
        if (video) yt?.arreter();
        video = false;
        audio.pause();
        if (url) URL.revokeObjectURL(url);
        url = null;
      }
    }
    prevenir();
  }

  function basculer() {
    if (!liste.ids.length) return;
    if (video) yt?.basculer();
    else if (!url) lireCourant();
    else if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  }

  function passer(sens) {
    if (!liste.ids.length) return;
    if (video && yt?.sauter(sens)) return; // dans une playlist YouTube
    liste = sens > 0 ? suivant(liste) : precedent(liste);
    lireCourant();
  }

  function jouer(id) {
    liste = choisir(liste, id);
    lireCourant();
  }

  function melanger() {
    liste = basculerMelange(liste);
    try {
      localStorage.setItem(CLE_MELANGE, liste.melange ? "1" : "0");
    } catch {
      // non retenu
    }
    prevenir();
  }

  function regler(v) {
    audio.volume = Math.max(0, Math.min(1, v));
    yt?.regler(audio.volume);
    try {
      localStorage.setItem(CLE_VOLUME, String(audio.volume));
    } catch {
      // non retenu
    }
    prevenir();
  }

  // Tout arrêter (la croix de la petite fenêtre vidéo).
  function arreter() {
    audio.pause();
    if (video) yt?.arreter();
    video = false;
    prevenir();
  }

  return { charger, ajouterFichiers, ajouterLien, enlever, basculer, passer, jouer, melanger, regler, arreter, etat };
}
