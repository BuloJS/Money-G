// Source réelle : lit mes données dans le projet Supabase partagé avec Home.
//
//   user_data (app = finance, bourse, menu, village)  ← une seule requête
//   series                                            ← ma collection
//   cours de bourse : fonction « cours » de Bourse, sinon /Bourse/data/cours.json
//
// Lecture seule sur mes données : le village n'écrit que sa propre ligne
// (app = 'village'), voir src/etat/supabase.js.

import { requete } from "../acces/session.js";
import { construireInstantane } from "./normaliser.js";

export async function chargerTout(dateIso = aujourdhui()) {
  const [lignes, series] = await Promise.all([
    requete("/rest/v1/user_data?app=in.(finance,bourse,menu,village)&select=app,data"),
    requete("/rest/v1/series?select=title,year,rating,status,poster,favorite,priority&order=created_at.desc"),
  ]);
  const par = Object.fromEntries((lignes || []).map((l) => [l.app, l.data]));
  const positions = Array.isArray(par.bourse?.positions) ? par.bourse.positions : [];
  const cours = await chargerCours(positions);
  return {
    instantane: construireInstantane(
      { finance: par.finance, positions, cours, series: series || [], menu: par.menu },
      dateIso,
    ),
    etatBrut: par.village ?? null,
  };
}

// Même ordre que Bourse : la fonction en direct d'abord, le fichier du soir en
// secours (et pour compléter les symboles que la fonction n'a pas trouvés).
async function chargerCours(positions) {
  const symboles = [...new Set(positions.filter((p) => !(Number(p.cours) > 0)).map((p) => p.ticker))];
  const vide = { valeurs: {}, taux: {} };
  if (!symboles.length) return vide;

  let direct = null;
  try {
    direct = await requete(`/functions/v1/cours?symboles=${encodeURIComponent(symboles.join(","))}`, {
      signal: AbortSignal.timeout(6000),
    });
  } catch {
    direct = null;
  }
  const manquants = symboles.filter((s) => !direct?.valeurs?.[s]);
  if (!manquants.length) return direct;

  let depot = null;
  try {
    const r = await fetch("/Bourse/data/cours.json", { cache: "no-cache" });
    if (r.ok) depot = await r.json();
  } catch {
    depot = null;
  }
  return {
    valeurs: { ...(depot?.valeurs || {}), ...(direct?.valeurs || {}) },
    taux: { ...(depot?.taux || {}), ...(direct?.taux || {}) },
  };
}

export function aujourdhui() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
