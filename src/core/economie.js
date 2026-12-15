// Les deux monnaies. Le solde n'est jamais stocké : il est recalculé à chaque
// fois à partir des données réelles et du journal des achats.
//
//   solde = dotation + gains depuis l'ouverture + primes de quêtes − achats
//
// Les gains sont l'écart entre l'instantané du jour et l'instantané de départ,
// pris à la première ouverture du village. Un retrait ou une correction à la
// baisse diminue donc les gains ; ce qui est acheté reste acquis, et le solde
// affiché ne descend jamais sous 0.

import { GAINS } from "./reglages.js";
import { mesuresDeDepart, primesDe } from "./quetes.js";

// Ce que l'on retient des données au moment où le village est ouvert.
export function instantaneDeDepart(instantane, date) {
  return {
    date,
    entreesCumulees: instantane.finance.entreesCumulees,
    seriesNotees: instantane.series.notees,
    lieux: instantane.lieux.total,
    paliers: mesuresDeDepart(instantane), // pour les paliers de quêtes
  };
}

export function gains(instantane, depart) {
  const euros = instantane.finance.entreesCumulees - depart.entreesCumulees;
  const series = instantane.series.notees - depart.seriesNotees;
  const lieux = instantane.lieux.total - depart.lieux;
  return {
    pieces: euros * GAINS.piecesParEuro,
    tickets: series * GAINS.ticketsParSerieNotee + lieux * GAINS.ticketsParLieu,
  };
}

export function depenses(journal) {
  const total = { pieces: 0, tickets: 0 };
  for (const achat of journal) {
    if (achat.monnaie in total) total[achat.monnaie] += achat.prix;
  }
  return total;
}

export function soldes(instantane, etat, primes = primesDe(etat)) {
  const g = gains(instantane, etat.depart);
  const d = depenses(etat.journal);
  const brut = (m) => etat.dotation[m] + g[m] + (primes[m] || 0) - d[m];
  return {
    pieces: Math.max(0, Math.floor(brut("pieces"))),
    tickets: Math.max(0, Math.floor(brut("tickets"))),
    detail: { dotation: etat.dotation, gains: g, primes, depenses: d },
  };
}
