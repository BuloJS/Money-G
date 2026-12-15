// Contenu HTML des panneaux qui s'ouvrent au tap sur un bâtiment.
// Fonctions pures : elles reçoivent ce qu'il faut afficher et renvoient du HTML.

import { BATIMENTS, MATERIAUX, MONNAIES, VOITURES } from "../core/reglages.js";
import { euros, mesure, nombre, texte } from "./format.js";

const ENVELOPPES = [
  ["livret", "Livret"],
  ["pea", "PEA"],
  ["pel", "PEL"],
  ["cto", "CTO"],
];

const APPLIS = [
  ["/Home/", "🏠 Home"],
  ["/Finance/", "💶 Finance"],
  ["/Bourse/", "📈 Bourse"],
  ["/Series/", "📺 Séries"],
  ["/Menu/", "🍽️ Menu"],
];

export function titreDe(id) {
  if (id.startsWith("sci")) return "🏗️ Parcelle SCI";
  const b = BATIMENTS[id];
  return `${b.icone} ${b.nom}`;
}

const signe = (v) => (v >= 0 ? "+" : "−");
const pourcent = (v) => `${signe(v)}${Math.abs(v).toFixed(1).replace(".", ",")} %`;
const eurosSignes = (v) => `${signe(v)}${euros(Math.abs(v))}`;
const ton = (v) => (v >= 0 ? "hausse" : "baisse");

function lien(ctx, href, libelle) {
  return ctx.liens ? `<a class="bouton lien" href="${href}">${libelle} →</a>` : "";
}

function blocNiveau(id, p) {
  const b = BATIMENTS[id];
  const suite = p.prochainSeuil === null
    ? `<p class="discret">Niveau maximum atteint.</p>`
    : `<p class="discret">Niveau ${p.niveau + 1} à ${mesure(p.prochainSeuil, b.unite)} — encore ${mesure(p.manque, b.unite)}.</p>`;
  return `
    <p class="niveau">Niveau ${p.niveau}<small> / ${p.max}</small></p>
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

function blocMateriaux(id, materiauId, offre) {
  const actuel = MATERIAUX.findIndex((m) => m.id === materiauId);
  const etapes = MATERIAUX.map((m, i) => {
    const classe = i === actuel ? "actuel" : i < actuel ? "fait" : "";
    return `<li class="${classe}">${m.icone} ${m.nom}<small>niv. ${m.niveauMin}+</small></li>`;
  }).join("");
  let action;
  if (!offre) {
    action = `<p class="discret">Le meilleur matériau est posé.</p>`;
  } else {
    const prix = `${nombre(offre.prix)} ${MONNAIES[offre.monnaie].icone}`;
    action = `
      <button class="bouton principal" data-action="acheter" data-batiment="${id}" ${offre.possible ? "" : "disabled"}>
        Passer en ${offre.materiau.icone} ${offre.materiau.nom} · ${prix}
      </button>
      ${offre.raison ? `<p class="raison">${texte(offre.raison)}</p>` : ""}`;
  }
  const monnaie = MONNAIES[BATIMENTS[id].monnaie];
  return `
    <section>
      <h3>Matériaux <small>· en ${monnaie.icone} ${monnaie.nom}</small></h3>
      <ol class="etapes">${etapes}</ol>
      ${action}
    </section>`;
}

// ------------------------------------------------------------ par bâtiment --

function sectionMaison(ctx) {
  const f = ctx.instantane.finance;
  const lignes = ENVELOPPES.map(
    ([cle, nom]) => `<div class="ligne"><span>${nom}</span><span>${euros(f.parEnveloppe[cle] || 0)}</span></div>`,
  ).join("");
  return `
    <section>
      <h3>Épargne par enveloppe</h3>
      ${lignes}
    </section>
    ${sectionGarage(ctx)}
    ${lien(ctx, "/Finance/", "Ouvrir Finance")}`;
}

// Le garage : la voiture se déclare ici (oui / non, valeur estimée).
function sectionGarage(ctx) {
  const v = ctx.voiture;
  const p = ctx.patrimoine;
  const modele = v ? VOITURES.find((m) => v.valeur < m.jusqua) ?? VOITURES.at(-1) : null;
  const resume = v
    ? `<div class="ligne"><span>🚗 ${modele.nom}</span><span>${euros(v.valeur)}</span></div>`
    : `<p class="discret">Garage vide.</p>`;
  const total = p && v
    ? `<div class="ligne total"><span>Patrimoine (épargne + voiture)</span><strong>${euros(p.total)}</strong></div>`
    : "";
  return `
    <section>
      <h3>Garage</h3>
      ${resume}
      ${total}
      <form id="form-garage" class="formulaire">
        <label class="case"><input type="checkbox" id="voiture-oui" ${v ? "checked" : ""}> J'ai une voiture</label>
        <label id="voiture-valeur-champ" class="champ" ${v ? "" : "hidden"}>
          Valeur estimée (€)
          <input id="voiture-valeur" type="number" inputmode="numeric" min="0" step="500" value="${v ? v.valeur : ""}" placeholder="ex. 12 000">
        </label>
        <button class="bouton" type="submit">Enregistrer</button>
      </form>
      <p class="discret">La voiture compte dans ton patrimoine, pas dans le niveau de la maison (qui suit ton épargne) ni dans tes 🪙.</p>
    </section>`;
}

function sectionBourse(ctx) {
  const b = ctx.instantane.bourse;
  if (!b.positions.length) {
    return `<section><p class="discret">Aucune position pour l'instant.</p>${lien(ctx, "/Bourse/", "Ouvrir Bourse")}</section>`;
  }
  const lignes = b.positions.map((p) => p.manquant
    ? `<tr><td>${texte(p.nom)}</td><td colspan="3" class="discret">pas de cours</td></tr>`
    : `<tr>
        <td><b>${texte(p.ticker)}</b><small>${texte(p.nom)}</small></td>
        <td>${euros(p.valo)}</td>
        <td class="${ton(p.pv)}">${pourcent(p.pvPct)}</td>
        <td class="${ton(p.jour)}">${pourcent(p.jour)}</td>
      </tr>`).join("");
  return `
    <section>
      <div class="ligne"><span>Investi</span><span>${euros(b.investi)}</span></div>
      <div class="ligne"><span>Plus-value</span><strong class="${ton(b.plusValue)}">${eurosSignes(b.plusValue)}</strong></div>
    </section>
    <section>
      <h3>Positions</h3>
      <table class="tableau">
        <thead><tr><th>Titre</th><th>Valeur</th><th>Total</th><th>Jour</th></tr></thead>
        <tbody>${lignes}</tbody>
      </table>
      <p class="discret">La Bourse ne rapporte pas de 🪙 : ton argent investi est déjà compté dans Finance.</p>
    </section>
    ${lien(ctx, "/Bourse/", "Ouvrir Bourse")}`;
}

function affiche(s, rang) {
  const img = s.affiche
    ? `<img src="${texte(s.affiche)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : `<span class="sans-affiche">🎬</span>`;
  return `
    <li class="rang-${rang}">
      <div class="affiche">${img}<span class="medaille">${["🥇", "🥈", "🥉"][rang - 1]}</span></div>
      <b>${texte(s.titre)}</b>
      <small>${s.note ? `${String(s.note).replace(".", ",")} ★` : ""}</small>
    </li>`;
}

function sectionCinema(ctx) {
  const liste = ctx.instantane.series.liste;
  const podium = liste
    .filter((s) => s.note !== null)
    .sort((a, b) => b.note - a.note || Number(b.favori) - Number(a.favori))
    .slice(0, 3);
  const enCours = liste.filter((s) => s.statut === "en-cours").slice(0, 4);
  const prochainement = liste
    .filter((s) => s.statut === "a-voir")
    .sort((a, b) => a.priorite - b.priorite)
    .slice(0, 5);
  const puces = (l) => l.map((s) => `<li>${texte(s.titre)}${s.annee ? ` <small>${s.annee}</small>` : ""}</li>`).join("");
  return `
    ${podium.length ? `<section><h3>À l'affiche</h3><ol class="podium">${podium.map((s, i) => affiche(s, i + 1)).join("")}</ol></section>` : ""}
    ${enCours.length ? `<section><h3>En cours</h3><ul class="puces">${puces(enCours)}</ul></section>` : ""}
    ${prochainement.length ? `<section><h3>Prochainement</h3><ul class="puces">${puces(prochainement)}</ul></section>` : ""}
    ${lien(ctx, "/Series/", "Ouvrir Séries")}`;
}

const CATEGORIES = [
  ["restaurant", "🍽️ Restaurants"],
  ["bar", "🍺 Bars"],
  ["boite", "🪩 Boîtes"],
];

function sectionBar(ctx) {
  const l = ctx.instantane.lieux;
  const c = l.parCategorie;
  const puces = CATEGORIES.map(([k, nom]) => `<span class="puce">${nom} <b>${nombre(c[k] || 0)}</b></span>`).join("");
  return `
    <section>
      <div class="puces-ligne">${puces}</div>
    </section>
    <section>
      <h3>Trophées sur l'étagère</h3>
      <div class="ligne"><span>⛷️ Stations de ski</span><b>${nombre(c.ski || 0)}</b></div>
      <div class="ligne"><span>⚽ Stades</span><b>${nombre(c.stade || 0)}</b></div>
    </section>
    <section>
      <h3>La carte</h3>
      <div id="carte-bar" class="carte"><p class="discret">Chargement de la carte…</p></div>
    </section>
    ${lien(ctx, "/Menu/", "Ouvrir Menu")}`;
}

function sectionMairie(ctx) {
  const liens = ctx.liens
    ? `<section><h3>Mes applications</h3><div class="grille-liens">${APPLIS.map(([h, n]) => `<a class="bouton" href="${h}">${n}</a>`).join("")}</div></section>`
    : `<p class="discret">Dans ta version, la mairie mène à toutes tes applications.</p>`;
  return `
    <section>
      <p class="discret">Les quêtes arrivent avec le jalon M3 : paliers automatiques, quêtes libres et chantiers SCI.
      Chaque quête réussie fera grandir la mairie.</p>
    </section>
    ${liens}`;
}

const SECTIONS = {
  maison: sectionMaison,
  bourse: sectionBourse,
  cinema: sectionCinema,
  bar: sectionBar,
  mairie: sectionMairie,
};

// ctx : { progression, materiau, offre, instantane, liens }
export function panneauBatiment(id, ctx) {
  return `
    ${blocNiveau(id, ctx.progression)}
    ${blocMateriaux(id, ctx.materiau, ctx.offre)}
    ${SECTIONS[id](ctx)}`;
}

export function panneauParcelle() {
  return `
    <p>Une parcelle libre pour un futur projet de ta SCI.</p>
    <p class="discret">Les chantiers arrivent avec le jalon M3 : tu y déclares un bien (prix, apport, loyer),
    et la parcelle devient un chantier qui suit ton épargne réelle jusqu'à la maison construite.</p>`;
}
