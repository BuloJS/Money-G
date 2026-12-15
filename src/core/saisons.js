// Les saisons de l'île suivent la date : la vraie, ou celle du curseur en démo.
// ?saison=hiver|printemps|ete|automne|noel force l'apparence (pour la voir).

export const SAISONS = ["hiver", "printemps", "ete", "automne"];

export function saisonDe(dateIso, forcee = null) {
  if (forcee === "noel") return { saison: "hiver", noel: true };
  if (SAISONS.includes(forcee)) return { saison: forcee, noel: false };
  const m = Number(String(dateIso).slice(5, 7));
  const saison = m === 12 || m <= 2 ? "hiver" : m <= 5 ? "printemps" : m <= 8 ? "ete" : "automne";
  return { saison, noel: m === 12 };
}
