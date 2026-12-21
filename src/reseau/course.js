// Le fil entre amis pendant une course (démo) : de simples messages diffusés
// à tous ceux qui ont le même code. Rien n'est écrit dans la base : on passe
// par la diffusion (« broadcast ») de Supabase Realtime, avec la clé publique.
// Pour essayer sur une seule machine, `?course=local` relie les onglets du
// navigateur (BroadcastChannel) sans réseau.
//
// `surMessage(evenement, payload)` reçoit ce que les autres envoient ;
// `surEtat("ouvert" | "coupe" | "erreur")` dit où en est la connexion.

import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../acces/config.js";

export function ouvrirCanal(code, { local = false, surMessage, surEtat = () => {} }) {
  const nom = `money-g-course-${code}`;
  if (local || typeof WebSocket === "undefined") {
    const bc = new BroadcastChannel(nom);
    bc.onmessage = (e) => surMessage(e.data?.evenement, e.data?.payload);
    setTimeout(() => surEtat("ouvert"), 0);
    return {
      envoyer: (evenement, payload) => bc.postMessage({ evenement, payload }),
      fermer: () => bc.close(),
    };
  }

  // Supabase Realtime parle le protocole des canaux Phoenix (JSON, vsn 1.0.0).
  const url = `${SUPABASE_URL.replace(/^http/, "ws")}/realtime/v1/websocket?apikey=${encodeURIComponent(SUPABASE_ANON_KEY)}&vsn=1.0.0`;
  const sujet = `realtime:${nom}`;
  let ws = null;
  let ref = 0;
  let joint = false;
  let ferme = false;
  let battement = null;
  let essais = 0;
  let attente = null;
  let raison = null;
  const brancher = () => {
    ws = new WebSocket(url);
    // Pas de réponse du serveur en 10 s : on coupe et on réessaie.
    clearTimeout(attente);
    attente = setTimeout(() => {
      if (joint || ferme) return;
      raison = "le serveur ne répond pas";
      try {
        ws.close();
      } catch {}
    }, 10000);
    ws.onopen = () => {
      ws.send(JSON.stringify({
        topic: sujet, event: "phx_join", ref: String(++ref), join_ref: String(ref),
        payload: { config: { broadcast: { self: false, ack: false }, presence: { key: "" }, postgres_changes: [], private: false }, access_token: SUPABASE_ANON_KEY },
      }));
      clearInterval(battement);
      battement = setInterval(() => {
        if (ws?.readyState === 1) ws.send(JSON.stringify({ topic: "phoenix", event: "heartbeat", payload: {}, ref: String(++ref) }));
      }, 25000);
    };
    ws.onmessage = (e) => {
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (m.topic !== sujet) return;
      if (m.event === "phx_reply" && !joint) {
        if (m.payload?.status === "ok") {
          joint = true;
          essais = 0;
          raison = null;
          clearTimeout(attente);
          surEtat("ouvert");
        } else {
          raison = m.payload?.response?.reason ?? "refusé";
          surEtat("erreur", raison);
        }
      } else if (m.event === "broadcast" && m.payload?.type === "broadcast") {
        surMessage(m.payload.event, m.payload.payload);
      } else if (m.event === "phx_error") surEtat("coupe");
    };
    ws.onclose = () => {
      joint = false;
      clearInterval(battement);
      if (ferme) return;
      surEtat("coupe");
      // On réessaie un peu plus tard (5 fois au plus d'affilée).
      if (++essais <= 5) setTimeout(() => !ferme && brancher(), 1500 * essais);
      else surEtat("erreur", raison ?? "pas de connexion");
    };
  };
  brancher();
  return {
    envoyer(evenement, payload) {
      if (!joint || ws?.readyState !== 1) return;
      ws.send(JSON.stringify({ topic: sujet, event: "broadcast", ref: null, payload: { type: "broadcast", event: evenement, payload } }));
    },
    fermer() {
      ferme = true;
      clearTimeout(attente);
      clearInterval(battement);
      try {
        if (ws?.readyState === 1) ws.send(JSON.stringify({ topic: sujet, event: "phx_leave", payload: {}, ref: String(++ref) }));
        ws?.close();
      } catch {
        // déjà fermé
      }
    },
  };
}
