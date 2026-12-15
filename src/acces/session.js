// Requêtes vers Supabase avec la session partagée de Home.
//
// Écrit avec `fetch`, comme Finance et Bourse : pas de librairie à charger.
// La session vit dans le localStorage sous la clé de la librairie officielle ;
// quand le jeton expire (au bout d'une heure), on le renouvelle comme le fait
// Series et on réécrit la session au même endroit, pour que Home et les autres
// sites profitent du nouveau jeton.

import { PROJECT_REF, SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

const CLE_SESSION = `sb-${PROJECT_REF}-auth-token`;
const MARGE_MS = 60_000;

export function lireSession() {
  try {
    const brut = localStorage.getItem(CLE_SESSION);
    if (!brut) return null;
    const s = JSON.parse(brut);
    return s?.currentSession ?? s ?? null;
  } catch {
    return null;
  }
}

function ecrireSession(s) {
  try {
    localStorage.setItem(CLE_SESSION, JSON.stringify(s));
  } catch {
    // stockage refusé : le jeton renouvelé ne vaudra que pour cette page
  }
}

let renouvellement = null;

// Renvoie une session au jeton valide, en la renouvelant si besoin.
async function sessionFraiche(forcer = false) {
  const s = lireSession();
  if (!s?.access_token) throw new ErreurSession("Aucune session : connecte-toi sur Home.");
  const valide = !s.expires_at || s.expires_at * 1000 - MARGE_MS > Date.now();
  if (valide && !forcer) return s;
  if (!s.refresh_token) throw new ErreurSession("Session expirée : reconnecte-toi sur Home.");
  renouvellement ??= (async () => {
    try {
      const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: s.refresh_token }),
      });
      if (!r.ok) throw new ErreurSession("Session expirée : reconnecte-toi sur Home.");
      const p = await r.json();
      const nouvelle = {
        ...s,
        access_token: p.access_token,
        refresh_token: p.refresh_token ?? s.refresh_token,
        token_type: p.token_type || "bearer",
        expires_in: p.expires_in ?? 3600,
        expires_at: Math.floor(Date.now() / 1000) + (p.expires_in ?? 3600),
        user: p.user ?? s.user,
      };
      ecrireSession(nouvelle);
      return nouvelle;
    } finally {
      renouvellement = null;
    }
  })();
  return renouvellement;
}

export class ErreurSession extends Error {}

// Requête REST authentifiée. Un 401 provoque un renouvellement et un seul essai de plus.
export async function requete(chemin, { methode = "GET", corps, entetes = {}, signal } = {}) {
  for (let essai = 0; essai < 2; essai++) {
    const s = await sessionFraiche(essai > 0);
    const r = await fetch(`${SUPABASE_URL}${chemin}`, {
      method: methode,
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${s.access_token}`,
        "Content-Type": "application/json",
        ...entetes,
      },
      body: corps === undefined ? undefined : JSON.stringify(corps),
      signal,
    });
    if (r.status === 401 && essai === 0) continue;
    if (!r.ok) throw new Error(`${chemin.split("?")[0]} : HTTP ${r.status}`);
    const texte = await r.text();
    return texte ? JSON.parse(texte) : null;
  }
  throw new ErreurSession("Session refusée : reconnecte-toi sur Home.");
}

export function utilisateur() {
  return lireSession()?.user ?? null;
}
