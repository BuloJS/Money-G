// Le lecteur YouTube officiel (API IFrame), pour « Mes musiques ». Chargé
// seulement quand le joueur lance un lien YouTube, en mode
// youtube-nocookie. La vidéo reste visible dans une petite fenêtre (règle de
// YouTube : pas de son sans le lecteur).

let api = null;
function chargerApi() {
  api ??= new Promise((ok, ko) => {
    if (window.YT?.Player) return ok(window.YT);
    const avant = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      avant?.();
      ok(window.YT);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    s.onerror = () => {
      api = null;
      s.remove();
      ko(new Error("YouTube injoignable"));
    };
    document.head.append(s);
  });
  return api;
}

// `hote` : l'élément qui reçoit la vidéo (remplacé par l'iframe).
export function creerYoutube(hote, { surFin = () => {}, surEtat = () => {}, surTitre = () => {}, surErreur = () => {} } = {}) {
  let joueur = null;
  let pret = null;
  let source = null; // { video, liste } en cours
  let joue = false;
  let volume = 60;

  function assurer() {
    pret ??= chargerApi().then(
      (YT) =>
        new Promise((ok) => {
          joueur = new YT.Player(hote, {
            width: "100%",
            height: "100%",
            host: "https://www.youtube-nocookie.com",
            playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
            events: {
              onReady: () => {
                joueur.setVolume(volume);
                ok(joueur);
              },
              onStateChange: (e) => {
                if (e.data === 1) {
                  joue = true;
                  const titre = joueur.getVideoData?.()?.title;
                  if (titre) surTitre(titre);
                } else if (e.data === 2 || e.data === 0) joue = false;
                if (e.data === 0 && !resteDansListe()) surFin();
                surEtat();
              },
              onError: () => {
                joue = false;
                surErreur("video");
              },
            },
          });
        }),
    );
    pret.catch(() => {
      pret = null;
      surErreur("api");
    });
    return pret;
  }

  // Une playlist YouTube : encore des vidéos après celle-ci ?
  function resteDansListe() {
    if (!source?.liste || !joueur?.getPlaylist) return false;
    const n = joueur.getPlaylist()?.length ?? 0;
    return joueur.getPlaylistIndex() < n - 1;
  }

  async function lire(src) {
    source = src;
    const j = await assurer();
    if (source !== src) return; // un autre choix entre-temps
    if (src.liste) j.loadPlaylist({ list: src.liste, listType: "playlist", index: 0 });
    else j.loadVideoById(src.video);
  }

  return {
    lire,
    basculer() {
      if (!joueur) return;
      if (joue) joueur.pauseVideo();
      else joueur.playVideo();
    },
    arreter() {
      source = null;
      joue = false;
      joueur?.stopVideo?.();
    },
    // ⏭ / ⏮ dans une playlist YouTube ; faux s'il faut changer de morceau.
    sauter(sens) {
      if (!source?.liste || !joueur?.getPlaylist) return false;
      const i = joueur.getPlaylistIndex();
      const n = joueur.getPlaylist()?.length ?? 0;
      if (sens > 0 && i < n - 1) joueur.nextVideo();
      else if (sens < 0 && i > 0) joueur.previousVideo();
      else return false;
      return true;
    },
    regler(v) {
      volume = Math.round(Math.max(0, Math.min(1, v)) * 100);
      joueur?.setVolume?.(volume);
    },
    get joue() {
      return joue;
    },
  };
}
