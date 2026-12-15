// Ce que disent les habitants : des phrases tirées de mes vraies données.
// Pur : reçoit tout ce qu'il faut, renvoie une liste de phrases (au moins une).

import { BATIMENTS, DOMAINES, MONNAIES } from "./reglages.js";
import { modeleVoiture, voitureDe } from "./possessions.js";
import { statutDe, suiviProjet } from "./sci.js";
import { cartesTriees, valeurLigne } from "./cartes.js";

const nombreFr = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const nb = (v) => nombreFr.format(v);
const eur = (v) => `${nb(v)} €`;
const pct = (v) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1).replace(".", ",")} %`;
const unite = (q, v) => (DOMAINES[q.domaine].unite === "€" ? eur(v) : `${nb(v)} ${DOMAINES[q.domaine].unite}`);

// Choix stable d'un élément d'une liste à partir d'une graine.
const piocher = (liste, graine) => liste[Math.abs(Math.floor(graine)) % liste.length];

// ctx : { instantane, etat, niveaux, soldes, quetes (en cours), heure, graine, saison }
export function phrasesHabitants(ctx) {
  const { instantane: s, etat, niveaux, soldes, quetes = [], heure = 12, graine = 0 } = ctx;
  const p = [];

  // Séries
  const notees = s.series.liste.filter((x) => x.note !== null);
  const top = [...notees].sort((a, b) => b.note - a.note || Number(b.favori) - Number(a.favori)).slice(0, 5);
  if (top.length) {
    const serie = piocher(top, graine);
    p.push(`Tu as vu « ${serie.titre} » ? Tu lui as mis ${String(serie.note).replace(".", ",")} étoile${serie.note >= 2 ? "s" : ""} !`);
  }
  const enCours = s.series.liste.filter((x) => x.statut === "en-cours");
  if (enCours.length) p.push(`Alors, « ${piocher(enCours, graine + 1).titre} », ça avance ?`);
  const aVoir = s.series.liste.filter((x) => x.statut === "a-voir");
  if (aVoir.length) p.push(`Il paraît que « ${piocher(aVoir, graine + 2).titre} » est la prochaine sur ta liste.`);

  // Lieux
  if (s.lieux.liste.length) {
    const lieu = piocher(s.lieux.liste, graine + 3);
    p.push(`On retourne au « ${lieu.nom} »${lieu.ville ? ` à ${lieu.ville}` : ""} un de ces jours ?`);
  }
  if (s.lieux.parCategorie?.bar) p.push(`${nb(s.lieux.parCategorie.bar)} bars dans ton carnet… tu m'en conseilles un ?`);

  // Bourse
  const cotees = s.bourse.positions.filter((x) => !x.manquant);
  if (cotees.length) {
    const meilleure = [...cotees].sort((a, b) => b.jour - a.jour)[0];
    if (meilleure.jour > 0.05) p.push(`${meilleure.nom} prend ${pct(meilleure.jour)} aujourd'hui, la Bourse sourit !`);
    if (s.bourse.plusValue > 0) p.push(`Ton portefeuille est en plus-value de ${eur(s.bourse.plusValue)}. Joli !`);
  }

  // Quêtes et chantiers
  const proche = [...quetes].sort((a, b) => b.ratio - a.ratio)[0];
  if (proche && proche.manque > 0) {
    const nom = proche.type === "auto" ? `le palier ${unite(proche, proche.objectif)}` : `« ${proche.nom} »`;
    p.push(`Plus que ${unite(proche, proche.manque)} pour ${nom} !`);
  }
  for (const projet of etat?.sci ?? []) {
    const st = statutDe(projet);
    if (st === "chantier") p.push(`Plus que ${eur(suiviProjet(s, projet).manque)} pour le chantier « ${projet.nom} » !`);
    if (st === "construite") p.push(`« ${projet.nom} » est prête. Tu signes quand ?`);
    if (st === "acquise") p.push(`Les locataires de « ${projet.nom} » ont l'air ravis.`);
  }

  // Bâtiments et matériaux
  if (niveaux) {
    const prochain = Object.entries(niveaux)
      .filter(([id, n]) => n.prochainSeuil !== null && id !== "mairie" && BATIMENTS[id].unite === "€")
      .sort((a, b) => b[1].ratio - a[1].ratio)[0];
    if (prochain) {
      const [id, n] = prochain;
      p.push(`${BATIMENTS[id].nom === "Maison" ? "Ta maison" : `La ${BATIMENTS[id].nom}`} pourrait grandir : encore ${eur(n.manque)}.`);
    }
  }
  if (soldes?.pieces >= 1000) p.push(`${nb(soldes.pieces)} ${MONNAIES.pieces.icone} en poche… la pierre ne te tente pas ?`);
  if (soldes?.tickets >= 200) p.push(`Avec ${nb(soldes.tickets)} ${MONNAIES.tickets.icone}, on pourrait faire la fête sur la place !`);

  const voiture = voitureDe(etat);
  if (voiture) p.push(`Belle ${modeleVoiture(voiture.valeur).nom.toLowerCase()} devant ta maison !`);

  // Cartes
  const cartes = cartesTriees(etat);
  if (cartes.length) {
    const top = cartes[0];
    p.push(`Ta carte « ${top.nom} » vaut ${eur(Math.round(valeurLigne(top)))} : range-la bien !`);
    if (cartes.length >= 3) p.push(`${nb(cartes.length)} cartes dans ta collection… et toutes ces petites bêtes dans l'enclos !`);
  }

  // La saison
  const PHRASES_SAISON = {
    hiver: "Brr… couvre-toi, il neige sur l'île !",
    printemps: "Les arbres sont en fleurs, c'est le printemps !",
    ete: "Quel soleil ! Un petit tour au ponton ?",
    automne: "Les feuilles tombent… c'est la saison des séries au chaud.",
  };
  if (ctx.saison?.noel) p.push("Joyeux Noël ! Tu as vu le sapin à côté de la mairie ?");
  else if (PHRASES_SAISON[ctx.saison?.saison]) p.push(PHRASES_SAISON[ctx.saison.saison]);

  // L'heure
  if (heure >= 21 || heure < 6) p.push("Il se fait tard… les lumières de l'île sont jolies, non ?");
  else if (heure < 10) p.push("Bonjour ! Belle journée pour épargner un peu.");

  if (!p.length) p.push("Quelle belle île !");
  return p;
}

// Le maire, lui, parle de la suite : la quête la plus proche ou un conseil.
export function phraseDuMaire(ctx) {
  // D'abord l'objectif daté le plus pressant.
  const datee = (ctx.quetes ?? []).filter((q) => q.rythme && q.manque > 0)
    .sort((a, b) => a.rythme.echeance.localeCompare(b.rythme.echeance))[0];
  if (datee) {
    const r = datee.rythme;
    const nom = `« ${datee.nom} »`;
    if (r.depassee) return `Monsieur le maire : « L'échéance de ${nom} est passée… il manque ${unite(datee, datee.manque)}. On s'y remet ? »`;
    if (r.ecart >= 0) return `Monsieur le maire : « ${nom} a ${unite(datee, Math.round(r.ecart))} d'avance sur le calendrier. Bravo ! »`;
    return `Monsieur le maire : « Pour ${nom} d'ici ${moisLong(r.echeance)}, il faudrait ${unite(datee, Math.ceil(r.parMois))} par mois. »`;
  }
  const proche = [...(ctx.quetes ?? [])].sort((a, b) => b.ratio - a.ratio)[0];
  if (proche) {
    const nom = proche.type === "auto" ? `du palier ${unite(proche, proche.objectif)}` : `de la quête « ${proche.nom} »`;
    return `Monsieur le maire : « Vous êtes à ${Math.floor(proche.ratio * 100)} % ${nom}. Courage ! »`;
  }
  return "Monsieur le maire : « Passez à la mairie, on vous trouvera une quête à votre mesure ! »";
}

const MOIS_LONG = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
function moisLong(aaaaMm) {
  return MOIS_LONG.format(new Date(`${aaaaMm}-01T00:00:00Z`));
}
