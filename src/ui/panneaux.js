// Contenu HTML des panneaux qui s'ouvrent au tap sur un bâtiment.
// Fonctions pures : elles reçoivent ce qu'il faut afficher et renvoient du HTML.

import { BATIMENTS, MATERIAUX, MONNAIES } from "../core/reglages.js";
import { euros, mesure, nombre, texte } from "./format.js";

const ENVELOPPES = [
  ["livret", "Livret"],
  ["pea", "PEA"],
  ["pel", "PEL"],
  ["cto", "CTO"],
];

export function titreDe(id) {
  if (id.startsWith("sci")) return "🏗️ Parcelle SCI";
  const b = BATIMENTS[id];
  return `${b.icone} ${b.nom}`;
}

function blocNiveau(id, p) {
  const b = BATIMENTS[id];
  const suite = p.prochainSeuil === null
    ? `<p class="discret">Niveau maximum atteint.</p>`
    : `<p class="discret">Niveau ${p.niveau + 1} à ${mesure(p.prochainSeuil, b.unite)} — encore ${mesure(p.manque, b.unite)}.</p>`;
  return `
    <section>
      <div class="ligne">
        <span>${b.mesure}</span>
        <strong>${mesure(p.valeur, b.unite)}</strong>
      </div>
      <div class="jauge" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p.ratio * 100)}">
        <span style="width:${(p.ratio * 100).toFixed(1)}%"></span>
      </div>
      ${suite}
    </section>`;
}

function blocMateriaux(materiauId, offre) {
  const actuel = MATERIAUX.find((m) => m.id === materiauId);
  const etapes = MATERIAUX.map((m) => {
    const classe = m.id === materiauId ? "actuel" : MATERIAUX.indexOf(m) < MATERIAUX.indexOf(actuel) ? "fait" : "";
    return `<li class="${classe}">${m.icone} ${m.nom}<small>niv. ${m.niveauMin}+</small></li>`;
  }).join("");
  let action;
  if (!offre) {
    action = `<p class="discret">Le meilleur matériau est posé.</p>`;
  } else {
    const prix = `${nombre(offre.prix)} ${MONNAIES[offre.monnaie].icone}`;
    action = `
      <button class="bouton principal" data-action="acheter" ${offre.possible ? "" : "disabled"}>
        Passer en ${offre.materiau.icone} ${offre.materiau.nom} · ${prix}
      </button>
      ${offre.raison ? `<p class="raison">${texte(offre.raison)}</p>` : ""}`;
  }
  return `
    <section>
      <h3>Matériaux</h3>
      <ol class="etapes">${etapes}</ol>
      ${action}
    </section>`;
}

export function panneauMaison({ progression, finance, materiau, offre }) {
  const lignes = ENVELOPPES.map(
    ([cle, nom]) => `<div class="ligne"><span>${nom}</span><span>${euros(finance.parEnveloppe[cle] || 0)}</span></div>`,
  ).join("");
  return `
    <p class="niveau">Niveau ${progression.niveau}<small> / ${progression.max}</small></p>
    ${blocNiveau("maison", progression)}
    ${blocMateriaux(materiau, offre)}
    <section>
      <h3>Épargne par enveloppe</h3>
      ${lignes}
    </section>
    <p class="discret">La taille de la maison suit ton épargne réelle. Les matériaux s'achètent avec tes 🪙.</p>`;
}

// Bâtiments pas encore construits (jalon M2) : on montre déjà le niveau calculé.
export function panneauReserve(id, progression) {
  const b = BATIMENTS[id];
  return `
    <p class="niveau">Niveau ${progression.niveau}<small> / ${progression.max}</small></p>
    ${blocNiveau(id, progression)}
    <p class="discret">Le bâtiment et son panneau arrivent avec le jalon M2, branchés sur ${texte(b.source)}.
    Ses matériaux se paieront en ${MONNAIES[b.monnaie].icone} ${MONNAIES[b.monnaie].nom}.</p>`;
}

export function panneauParcelle() {
  return `
    <p>Une parcelle libre pour un futur projet de ta SCI.</p>
    <p class="discret">Les chantiers arrivent avec le jalon M3 : tu y déclares un bien (prix, apport, loyer),
    et la parcelle devient un chantier qui suit ton épargne réelle jusqu'à la maison construite.</p>`;
}
