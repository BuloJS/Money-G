// « Depuis ta dernière visite » : ce qui a changé entre deux ouvertures.
// On garde dans l'état un petit résumé de la visite précédente.

import { BATIMENTS, DOMAINES, GAINS, MONNAIES } from "./reglages.js";
import { historique, nombreReussies, quetesEnCours } from "./quetes.js";

const nombreFr = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const signe = (v) => `${v > 0 ? "+" : "−"}${nombreFr.format(Math.abs(v))}`;

export function resumeVisite(instantane, etat, niveaux, date) {
  return {
    date,
    entrees: instantane.finance.entreesCumulees,
    notees: instantane.series.notees,
    lieux: instantane.lieux.total,
    niveaux: Object.fromEntries(Object.entries(niveaux).map(([id, n]) => [id, n.niveau])),
    reussies: nombreReussies(etat),
    quetes: Object.fromEntries(quetesEnCours(instantane, etat).map((q) => [q.id, Math.floor(q.ratio * 100)])),
  };
}

// Lignes du récap (vide si rien n'a bougé, ou s'il n'y a pas de visite précédente).
export function recapVisite(ancien, instantane, etat, niveaux) {
  if (!ancien || typeof ancien.date !== "string") return [];
  const actuel = resumeVisite(instantane, etat, niveaux, ancien.date);
  const lignes = [];

  const euros = Math.round(actuel.entrees - (ancien.entrees ?? actuel.entrees));
  if (euros) {
    lignes.push(`${euros > 0 ? "💶" : "↩️"} ${signe(euros)} € ${euros > 0 ? "épargnés" : "retirés"} → ${signe(euros * GAINS.piecesParEuro)} ${MONNAIES.pieces.icone}`);
  }
  const series = actuel.notees - (ancien.notees ?? actuel.notees);
  if (series) lignes.push(`🎬 ${signe(series)} série${Math.abs(series) > 1 ? "s" : ""} notée${Math.abs(series) > 1 ? "s" : ""} → ${signe(series * GAINS.ticketsParSerieNotee)} ${MONNAIES.tickets.icone}`);
  const lieux = actuel.lieux - (ancien.lieux ?? actuel.lieux);
  if (lieux) lignes.push(`🍽️ ${signe(lieux)} lieu${Math.abs(lieux) > 1 ? "x" : ""} ${lieux > 0 ? "ajouté" : "retiré"}${Math.abs(lieux) > 1 ? "s" : ""} → ${signe(lieux * GAINS.ticketsParLieu)} ${MONNAIES.tickets.icone}`);

  for (const [id, n] of Object.entries(actuel.niveaux)) {
    const avant = ancien.niveaux?.[id];
    if (!Number.isFinite(avant) || avant === n) continue;
    const b = BATIMENTS[id];
    lignes.push(`${b.icone} ${b.nom === "Maison" ? "La Maison" : `${b.nom === "Bar" || b.nom === "Cinéma" ? "Le" : "La"} ${b.nom}`} ${n > avant ? "passe" : "redescend"} au niveau ${n}${n > avant ? " !" : "."}`);
  }

  const nouvelles = actuel.reussies - (ancien.reussies ?? actuel.reussies);
  if (nouvelles > 0) {
    const noms = historique(etat).slice(0, Math.min(nouvelles, 3)).map(nomQuete);
    lignes.push(`🏅 ${nouvelles} quête${nouvelles > 1 ? "s" : ""} réussie${nouvelles > 1 ? "s" : ""}${noms.length ? ` : ${noms.join(", ")}` : ""}`);
  }

  const encours = quetesEnCours(instantane, etat);
  const avances = encours
    .map((q) => ({ q, avant: ancien.quetes?.[q.id], maintenant: actuel.quetes[q.id] }))
    .filter((x) => Number.isFinite(x.avant) && x.maintenant > x.avant)
    .sort((a, b) => b.maintenant - b.avant - (a.maintenant - a.avant))
    .slice(0, 3);
  for (const { q, avant, maintenant } of avances) {
    lignes.push(`📜 ${nomQuete(q)} : ${maintenant} % (+${maintenant - avant})`);
  }
  return lignes;
}

function nomQuete(q) {
  if (q.type !== "auto") return q.nom;
  const u = DOMAINES[q.domaine]?.unite;
  return `palier ${nombreFr.format(q.objectif)}${u === "€" ? " €" : ` ${u}`}`;
}

// « il y a 3 jours », à partir de deux dates AAAA-MM-JJ.
export function depuis(dateAvant, dateMaintenant) {
  const j = Math.round((Date.parse(dateMaintenant) - Date.parse(dateAvant)) / 86_400_000);
  if (!Number.isFinite(j) || j <= 0) return "aujourd'hui";
  if (j === 1) return "hier";
  if (j < 30) return `il y a ${j} jours`;
  const m = Math.round(j / 30);
  return m < 12 ? `il y a ${m} mois` : `il y a ${Math.round(m / 12)} an${m >= 18 ? "s" : ""}`;
}
