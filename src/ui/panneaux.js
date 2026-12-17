// Contenu HTML des panneaux qui s'ouvrent au tap sur un bâtiment.
// Fonctions pures : elles reçoivent ce qu'il faut afficher et renvoient du HTML.

import { BATIMENTS, COLLECTIONS, DECOS, DOMAINES, MATERIAUX, MONNAIES, QUETES_LIBRES_MAX, VOITURES } from "../core/reglages.js";
import { euros, eurosPrecis, jour, mesure, mois, nombre, texte } from "./format.js";
import { TYPES_CARTE, valeurLigne } from "../core/cartes.js";
import { aTemps } from "../core/quetes.js";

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
  ["/Simu-SCI/", "🏢 Simu-SCI"],
];

const ICONES_SCI = { libre: "🏗️", chantier: "🏗️", construite: "🏡", acquise: "🔑" };

export function titreDe(id, projet = null) {
  if (id === "deco") return "🌸 Déco de l'île";
  if (id === "cartes") return "🃏 Cartes Pokémon";
  if (id === "jetski") return "🚤 Jet ski";
  if (id === "circuit") return "🏁 Circuit";
  if (id === "avion") return "✈️ Avion";
  if (id.startsWith("sci")) {
    if (!projet) return "🏗️ Parcelle SCI";
    const statut = projet.acquise ? "acquise" : projet.construite ? "construite" : "chantier";
    return `${ICONES_SCI[statut]} ${projet.nom}`;
  }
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

// Rouler jusqu'au circuit : la voiture (si elle est déclarée), et la moto,
// le scooter, le kart, gratuits, toujours là.
function boutonsRouler(voiture) {
  const b = (engin, texte, principal = false) =>
    `<button class="bouton${principal ? " principal" : ""}" data-action="conduire" data-engin="${engin}">${texte}</button>`;
  return `<p class="discret">Rouler jusqu'au circuit :</p>
    <div class="rouler">
      ${voiture ? b("voiture", "🏎️ Ma voiture", true) : ""}
      ${b("moto", "🏍️ Moto")}${b("scooter", "🛵 Scooter")}${b("kart", "🏁 Kart")}
    </div>`;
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
    ? `<div class="ligne total"><span>Patrimoine total<small>détail à la Mairie</small></span><strong>${euros(p.total)}</strong></div>`
    : "";
  const conduire = boutonsRouler(v);
  return `
    <section>
      <h3>Garage</h3>
      ${resume}
      ${conduire}
      ${total}
      <form id="form-garage" class="formulaire">
        <label class="case"><input type="checkbox" id="voiture-oui" ${v ? "checked" : ""}> J'ai une voiture</label>
        <label id="voiture-valeur-champ" class="champ" ${v ? "" : "hidden"}>
          Valeur estimée (€)
          <input id="voiture-valeur" type="number" inputmode="numeric" min="0" step="500" value="${v ? v.valeur : ""}" placeholder="ex. 12 000">
        </label>
        <button class="bouton" type="submit">Enregistrer</button>
      </form>
      <p class="discret">La voiture compte dans ton patrimoine (bilan à la Mairie), pas dans le niveau de la maison (qui suit ton épargne) ni dans tes 🪙.</p>
    </section>`;
}

function sectionBourse(ctx) {
  const b = ctx.instantane.bourse;
  if (!b.positions.length) {
    return `<section><p class="discret">Aucune position pour l'instant.</p>${lien(ctx, "/Bourse/", "Ouvrir Bourse")}</section>`;
  }
  // De la plus grosse ligne à la plus petite ; celles sans cours à la fin.
  const triees = [...b.positions].sort((x, y) => Number(x.manquant) - Number(y.manquant) || y.valo - x.valo);
  const lignes = triees.map((p) => p.manquant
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
  const dernier = l.liste.at(-1);
  const icone = { restaurant: "🍽️", bar: "🍺", boite: "🪩", ski: "⛷️", stade: "⚽" };
  return `
    <section>
      <div class="puces-ligne">${puces}</div>
    </section>
    ${dernier ? `<section class="dernier-lieu">
      <h3>Sur l'ardoise : dernier lieu ajouté</h3>
      <div class="ligne"><span>${icone[dernier.cat] ?? "📍"} <strong>${texte(dernier.nom)}</strong>${dernier.ville ? `<small>${texte(dernier.ville)}</small>` : ""}</span>
        ${dernier.note ? `<span>★ ${String(dernier.note).replace(".", ",")}</span>` : ""}</div>
    </section>` : ""}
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

// ----------------------------------------------------------------- mairie --

const prime = (q) => (q.prime > 0 ? `<span class="prime">+${nombre(q.prime)} ${MONNAIES[q.monnaie].icone}</span>` : "");
const uniteDe = (q) => DOMAINES[q.domaine]?.unite ?? "";
const nomCible = (q) => DOMAINES[q.domaine]?.cibles?.[q.cible] ?? q.cible;

function titreQuete(q) {
  if (q.type === "auto") return `${nomCible(q)} : ${mesure(q.objectif, uniteDe(q))}`;
  if (q.type === "sci") return `Chantier « ${texte(q.nom)} »`;
  return texte(q.nom);
}

// Rythme à tenir : « ≈ 420 €/mois », ou « 1 série tous les 3 mois ».
function parMois(q, v) {
  const u = uniteDe(q);
  if (u === "€") return `≈ ${euros(Math.ceil(v))}/mois`;
  if (v >= 1) return `≈ ${mesure(Math.ceil(v), u)}/mois`;
  return `${mesure(1, u)} tous les ${Math.max(2, Math.floor(1 / v))} mois`;
}

function blocEcheance(q) {
  const r = q.rythme;
  if (!r) return "";
  const u = uniteDe(q);
  const quand = `📅 d'ici ${mois(`${r.echeance}-01`)}`;
  let etat;
  if (r.depassee) etat = `<span class="retard">Échéance passée</span>`;
  else if (Math.abs(r.ecart) < Math.max(1, q.objectif * 0.005)) etat = `<span class="avance">Pile dans les temps</span>`;
  else if (r.ecart > 0) etat = `<span class="avance">En avance de ${mesure(Math.round(r.ecart), u)}</span>`;
  else etat = `<span class="retard">En retard de ${mesure(Math.round(-r.ecart), u)}</span>`;
  const rythmeTexte = r.depassee ? `il manque ${mesure(q.manque, u)}` : parMois(q, r.parMois);
  return `<div class="ligne echeance"><span>${quand} · ${rythmeTexte}</span>${etat}</div>`;
}

function carteQuete(q) {
  const sous = q.type === "auto" ? "Palier" : nomCible(q);
  const abandon = q.type === "libre"
    ? `<button class="lien-discret" data-action="supprimer-quete" data-id="${texte(q.id)}">Abandonner</button>`
    : "";
  // Repère sur la jauge : où il faudrait être aujourd'hui pour tenir l'échéance.
  const repere = q.rythme && !q.rythme.depassee
    ? `<i class="repere" style="left:${(q.rythme.ratioAttendu * 100).toFixed(1)}%" title="Où il faudrait être aujourd'hui"></i>`
    : "";
  return `
    <li class="quete">
      <div class="ligne"><span><strong>${titreQuete(q)}</strong><small>${texte(sous)}</small></span>${prime(q)}</div>
      <div class="jauge"><span style="width:${(q.ratio * 100).toFixed(1)}%"></span>${repere}</div>
      <div class="ligne discret"><span>${mesure(q.valeur, uniteDe(q))} / ${mesure(q.objectif, uniteDe(q))}</span><span>encore ${mesure(q.manque, uniteDe(q))}</span></div>
      ${blocEcheance(q)}
      ${abandon}
    </li>`;
}

function optionsCibles(choix = "epargne:livret") {
  return Object.entries(DOMAINES).map(([d, dom]) => `
    <optgroup label="${dom.nom} · prime en ${MONNAIES[dom.monnaie].nom}">
      ${Object.entries(dom.cibles).map(([c, nom]) => `<option value="${d}:${c}" ${`${d}:${c}` === choix ? "selected" : ""}>${nom}</option>`).join("")}
    </optgroup>`).join("");
}

function sectionMairie(ctx) {
  const { enCours, historique: faites, libresOuvertes } = ctx.quetes;
  const liste = enCours.length
    ? `<ul class="quetes">${enCours.map(carteQuete).join("")}</ul>`
    : `<p class="discret">Aucune quête en cours : crée la tienne ci-dessous.</p>`;
  const plein = libresOuvertes >= QUETES_LIBRES_MAX;
  const formulaire = `
    <details id="det-quete">
      <summary>➕ Nouvelle quête</summary>
      ${plein ? `<p class="discret">${QUETES_LIBRES_MAX} quêtes libres en cours au maximum : termine ou abandonne-en une.</p>` : `
      <form id="form-quete" class="formulaire">
        <label class="champ">Nom<input name="nom" maxlength="60" placeholder="ex. Matelas de sécurité"></label>
        <label class="champ">Ce qu'elle suit<select name="cible">${optionsCibles()}</select></label>
        <label class="champ">Objectif<input name="objectif" type="number" inputmode="numeric" min="1" required placeholder="ex. 10 000"></label>
        <label class="champ">Échéance <small>(facultatif)</small><input name="echeance" type="month" min="${(ctx.date ?? "").slice(0, 7)}" placeholder="AAAA-MM"></label>
        <button class="bouton principal" type="submit">Créer la quête</button>
      </form>
      <p class="discret">La prime dépend du chemin qu'il reste à parcourir : un objectif lointain rapporte plus.
      Elle est versée quand tes vraies données atteignent l'objectif.
      Avec une échéance, la mairie te dit combien mettre de côté chaque mois et si tu es en avance.</p>`}
    </details>`;
  const histo = faites.length
    ? `<details id="det-histo">
        <summary>🏅 Réussies (${faites.length})</summary>
        <ul class="historique">${faites.slice(0, 20).map((q) => `
          <li><span>${titreQuete(q)}<small>${jour(q.reussie)}${q.echeance ? (aTemps(q) ? " · ⏱️ dans les temps" : " · après l'échéance") : ""}</small></span>${prime(q)}</li>`).join("")}
        </ul>
      </details>`
    : "";
  const liens = ctx.liens
    ? `<section><h3>Mes applications</h3><div class="grille-liens">${APPLIS.map(([h, n]) => `<a class="bouton" href="${h}">${n}</a>`).join("")}</div></section>`
    : "";
  return `
    ${sectionBilan(ctx.patrimoine)}
    <section>
      <h3>Quêtes en cours</h3>
      ${liste}
      ${formulaire}
      ${histo}
    </section>
    ${sectionReglages(ctx)}
    <section><button class="bouton" data-action="revoir-maire">🎩 Revoir la visite du maire</button></section>
    ${liens}`;
}

// Bilan du patrimoine : une barre répartie, le détail, et d'où viennent les chiffres.
const SOURCES = {
  livret: "Finance",
  pel: "Finance",
  voiture: "Garage",
  cartes: "Espace cartes · valeur saisie",
  sci: "Parcelles SCI · prix d'achat",
};

function sectionBilan(b) {
  if (!b) return "";
  const visibles = b.lignes.filter((l) => l.valeur > 0);
  if (!visibles.length) {
    return `<section><h3>📊 Bilan du patrimoine</h3><p class="discret">Rien à additionner pour l'instant.</p></section>`;
  }
  const part = (v) => (b.total > 0 ? (v / b.total) * 100 : 0);
  const source = (l) => {
    if (l.id !== "placements") return SOURCES[l.id];
    return b.placements.source === "bourse" ? "Bourse · valeur de marché" : "Finance · versements";
  };
  const barre = visibles.map((l) => `<span class="part-${l.id}" style="width:${part(l.valeur).toFixed(2)}%"></span>`).join("");
  const lignes = visibles.map((l) => `
      <div class="ligne"><span><i class="puce-bilan part-${l.id}"></i>${l.nom}<small>${source(l)}</small></span>
        <span>${euros(l.valeur)}<small>${Math.round(part(l.valeur))} %</small></span></div>`).join("");
  const notes = [];
  if (b.placements.source === "bourse") {
    notes.push(`PEA et CTO comptent à leur valeur dans Bourse, pas à ce que tu as versé dans Finance : le même argent n'est pas compté deux fois.${
      b.placements.plusValue ? ` Plus-value latente : ${b.placements.plusValue > 0 ? "+" : "−"}${euros(Math.abs(b.placements.plusValue))}.` : ""}`);
    if (b.placements.sansCours) notes.push(`${euros(b.placements.sansCours)} de lignes sans cours, comptées à leur prix d'achat.`);
  }
  if (b.biens) notes.push("Les biens SCI comptent pour leur prix d'achat, sans déduire le crédit.");
  return `
    <section class="bilan">
      <h3>📊 Bilan du patrimoine</h3>
      <div class="ligne total"><span>Total</span><strong>${euros(b.total)}</strong></div>
      <div class="barre-bilan" role="img" aria-label="Répartition du patrimoine">${barre}</div>
      ${lignes}
      ${notes.map((n) => `<p class="discret">${n}</p>`).join("")}
    </section>`;
}

function sectionReglages(ctx) {
  const lignes = Object.values(BATIMENTS).map((b) => `
    <div class="reglage">
      <span>${b.icone} ${b.nom}<small>${b.unite}</small></span>
      ${ctx.seuils[b.id].map((v, i) => `<input name="${b.id}" type="number" inputmode="numeric" min="1" value="${v}" aria-label="${b.nom}, niveau ${i + 1}">`).join("")}
    </div>`).join("");
  return `
    <section>
      <details id="det-seuils">
        <summary>⚙️ Réglages des seuils${ctx.seuilsModifies ? " · modifiés" : ""}</summary>
        <form id="form-seuils" class="formulaire">
          <div class="reglage entete"><span></span><small>Niv. 1</small><small>Niv. 2</small><small>Niv. 3</small></div>
          ${lignes}
          <button class="bouton principal" type="submit">Enregistrer les seuils</button>
          <button class="bouton" type="button" data-action="retablir-seuils" ${ctx.seuilsModifies ? "" : "disabled"}>Revenir aux valeurs d'origine</button>
        </form>
        <p class="discret">Le niveau suit toujours tes vraies données : changer un seuil change seulement la marche à franchir.
        Un matériau acheté reste acquis.</p>
      </details>
    </section>`;
}

const SECTIONS = {
  maison: sectionMaison,
  bourse: sectionBourse,
  cinema: sectionCinema,
  bar: sectionBar,
  mairie: sectionMairie,
};

// Porte de l'intérieur : bouton « Entrer », ou pourquoi c'est encore fermé.
function blocEntrer(id, acces, astuce) {
  if (!acces) return "";
  if (acces.ouvert) {
    return `<button class="bouton principal entrer" data-action="entrer" data-batiment="${id}">🚪 Entrer</button>
      ${astuce ? `<p class="astuce">💡 Astuce : touche deux fois un bâtiment pour entrer directement.</p>` : ""}`;
  }
  const raison = acces.raison === "niveau" ? "🔒 Intérieur au niveau 1" : "🚧 Intérieur en construction";
  return `<p class="discret entrer-ferme">${raison}</p>`;
}

// ctx : { progression, materiau, offre, instantane, liens, acces }
export function panneauBatiment(id, ctx) {
  return `
    ${blocEntrer(id, ctx.acces, ctx.astuce)}
    ${blocNiveau(id, ctx.progression)}
    ${blocMateriaux(id, ctx.materiau, ctx.offre)}
    ${SECTIONS[id](ctx)}`;
}

// ------------------------------------------------------------ parcelles SCI --

const ENVELOPPES_SCI = [["livret", "Livret"], ["pea", "PEA"], ["pel", "PEL"], ["cto", "CTO"], ["total", "Épargne totale"]];

function formulaireSci(p) {
  const v = (cle) => (p ? texte(p[cle]) : "");
  const env = p?.enveloppe ?? "livret";
  return `
    <form id="form-sci" class="formulaire">
      <label class="champ">Nom du projet<input name="nom" maxlength="40" required value="${v("nom")}" placeholder="ex. Studio du port"></label>
      <div class="deux">
        <label class="champ">Prix du bien (€)<input name="prix" type="number" inputmode="numeric" min="1" required value="${v("prix")}"></label>
        <label class="champ">Apport nécessaire (€)<input name="apport" type="number" inputmode="numeric" min="1" required value="${v("apport")}"></label>
      </div>
      <div class="deux">
        <label class="champ">Loyer prévu (€/mois)<input name="loyer" type="number" inputmode="numeric" min="0" value="${v("loyer")}"></label>
        <label class="champ">Épargne suivie<select name="enveloppe">${ENVELOPPES_SCI.map(([k, n]) => `<option value="${k}" ${k === env ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      </div>
      <button class="bouton principal" type="submit">${p ? "Enregistrer" : "Lancer le chantier"}</button>
    </form>`;
}

function infosBien(p, s) {
  return `
    <div class="ligne"><span>Prix du bien</span><span>${euros(p.prix)}</span></div>
    <div class="ligne"><span>Loyer prévu</span><span>${euros(p.loyer)} / mois</span></div>
    <div class="ligne"><span>Rendement brut</span><span>${(s.rendement * 100).toFixed(1).replace(".", ",")} %</span></div>`;
}

// ctx : { projet, suivi, liens }
export function panneauParcelle(ctx) {
  const p = ctx.projet;
  const simu = ctx.liens ? `<a class="bouton lien" href="/Simu-SCI/">Simuler dans Simu-SCI →</a>` : "";
  if (!p) {
    return `
      <p>Une parcelle libre pour un projet de ta SCI.</p>
      <p class="discret">Déclare le bien visé : la parcelle devient un chantier qui avance avec ton épargne réelle,
      jusqu'à ce que l'apport soit réuni. Une prime en 🪙 t'attend au bout.</p>
      <section>${formulaireSci(null)}</section>
      ${simu}`;
  }
  const s = ctx.suivi;
  const env = ENVELOPPES_SCI.find(([k]) => k === p.enveloppe)?.[1] ?? p.enveloppe;
  const edition = `
    <details id="det-sci">
      <summary>✏️ Modifier le projet</summary>
      ${formulaireSci(p)}
      <button class="bouton danger" type="button" data-action="supprimer-sci">Supprimer le projet</button>
    </details>`;

  if (s.statut === "acquise") {
    return `
      <p class="niveau">Acquise 🔑</p>
      <p class="discret">Achetée le ${jour(p.acquise)}, apport réuni le ${jour(p.construite)}.</p>
      <section>
        ${infosBien(p, s)}
        <div class="ligne total"><span>Loyers sur un an</span><strong>${euros(p.loyer * 12)}</strong></div>
      </section>`;
  }
  if (s.statut === "construite") {
    return `
      <p class="niveau">Prête à acheter 🏡</p>
      <p class="discret">Apport de ${euros(p.apport)} réuni le ${jour(p.construite)}${p.prime ? ` · prime de ${nombre(p.prime)} 🪙 versée` : ""}.</p>
      <section>${infosBien(p, s)}</section>
      <section>
        <button class="bouton principal" data-action="acquerir-sci">🔑 Je l'ai achetée</button>
        <p class="discret">À cocher une fois l'achat réel signé : les fenêtres s'allument et le loyer s'affiche.</p>
      </section>
      ${edition}`;
  }
  return `
    <p class="niveau">Chantier<small> · ${Math.floor(s.ratio * 100)} %</small></p>
    <section>
      <div class="ligne"><span>Apport nécessaire</span><strong>${euros(p.apport)}</strong></div>
      <div class="ligne"><span>De côté (${env})</span><span>${euros(s.valeur)}</span></div>
      <div class="jauge"><span style="width:${(s.ratio * 100).toFixed(1)}%"></span></div>
      <p class="discret">Il te manque <strong>${euros(s.manque)}</strong>.${p.prime ? ` À la clé : +${nombre(p.prime)} 🪙.` : ""}</p>
    </section>
    <section>${infosBien(p, s)}</section>
    ${edition}
    ${simu}`;
}

// ------------------------------------------------------------------- déco --

// ctx : { offres: [offreDeco…], soldes }
export function panneauDeco(ctx) {
  const blocs = Object.entries(COLLECTIONS).map(([cle, col]) => {
    const m = MONNAIES[col.monnaie];
    const items = ctx.offres.filter((o) => o.deco.collection === cle && !o.cachee).map((o) => {
      const d = o.deco;
      const action = o.posee && d.id === "jetski"
        ? `<button class="bouton principal" data-action="piloter">🌊 Piloter</button>`
        : o.posee && d.id === "avion"
        ? `<button class="bouton principal" data-action="voler">✈️ Piloter</button>`
        : o.posee
        ? `<span class="pose">✓ Posée</span>`
        : `<button class="bouton ${o.possible ? "principal" : ""}" data-action="acheter-deco" data-id="${d.id}" ${o.possible ? "" : "disabled"}>${nombre(d.prix)} ${m.icone}</button>`;
      return `
        <li class="deco ${o.posee ? "posee" : ""}">
          <span class="deco-icone" aria-hidden="true">${d.icone}</span>
          <span class="deco-nom">${d.nom}${d.detail ? `<small>${d.detail}</small>` : ""}</span>
          ${action}
        </li>`;
    }).join("");
    return `
      <section>
        <h3>${col.nom} <small>· en ${m.icone} ${m.nom}</small></h3>
        <ul class="decos">${items}</ul>
      </section>`;
  }).join("");
  const posees = ctx.offres.filter((o) => o.posee).length;
  const visibles = ctx.offres.filter((o) => !o.cachee).length;
  return `
    <p class="discret">Chaque objet s'achète une fois et prend sa place sur l'île. ${posees} sur ${visibles} posés.</p>
    ${blocs}`;
}

// ----------------------------------------------------------------- jet ski --
// ctx : { record (secondes), sauts }

export function panneauJetski(ctx) {
  const record = ctx.record > 0 ? `${String(ctx.record).replace(".", ",")} s` : "—";
  return `
    <p>Balade libre autour de l'île. Des tremplins orange flottent au large, et
      trois grands violets plus loin : suis les flèches pour décoller. Lâche les
      commandes face à un tremplin, le jet ski s'y cale tout seul.</p>
    <p><button class="bouton principal large" data-action="piloter">🌊 Piloter</button></p>
    <ul class="commandes">
      <li><b>Tourner</b> : maintiens le côté gauche ou droit de l'écran (← → au clavier)</li>
      <li><b>Freiner</b> : les deux côtés à la fois (↓)</li>
      <li><b>Sauter</b> : bouton ⤴ (Espace). Les grands tremplins violets envoient très haut.</li>
      <li><b>Boost</b> : tiens 🚀 (Maj) ; la jauge tient 2,5 s et se recharge toute seule.</li>
      <li><b>Figures en l'air</b> : ⤴ = vrille 🌀 · tenir un côté = tonneau 🔄 · les deux côtés = salto 🤸. Finis-les avant de toucher l'eau !</li>
    </ul>
    <h3>Records</h3>
    <dl class="records">
      <div><dt>Plus long saut</dt><dd>${record}</dd></div>
      <div><dt>Sauts réussis</dt><dd>${nombre(ctx.sauts)}</dd></div>
      <div><dt>Figures d'un coup</dt><dd>${nombre(ctx.figures ?? 0)}</dd></div>
    </dl>
    <p class="discret">Pour le plaisir : le jet ski ne rapporte ni pièces ni tickets.</p>`;
}

// ----------------------------------------------------------------- circuit --
// ctx : { voiture (déclarée ou null), tour (meilleur, secondes, 0 = aucun), tours, chrono (fn) }

export function panneauCircuit(ctx) {
  const action = `${boutonsRouler(ctx.voiture)}
    <p class="discret">La moto, le scooter et le kart attendent au garage, gratuits.${ctx.voiture ? "" : " Ta voiture viendra s'y garer si tu la déclares (panneau de la Maison 🏠)."}</p>`;
  const amis = ctx.demo
    ? `<div class="rouler"><button class="bouton principal" data-action="course-amis">🏁 Course entre amis</button></div>
    <p class="discret">Jusqu'à 4 joueurs dans le circuit souterrain, avec un code de 4 lettres. On ne partage que le pseudo et la position.</p>`
    : "";
  return `
    ${amis}
    <p>Un grand circuit de 510 m sur la longue île d'à côté, par le pont : une arène
      bordée de talus en pente, avec deux longues lignes droites, de larges courbes et des
      tremplins. Elle se conduit comme le jet ski : vive, avec drift, sauts et figures.
      Pars du garage, traverse le pont et boucle des tours : chacun est chronométré.</p>
    ${action}
    <ul class="commandes">
      <li><b>Accélérer</b> : ↑ ou Z au clavier ; au doigt, elle avance toute seule. Lâché, elle roule en roue libre.</li>
      <li><b>Tourner</b> : maintiens le côté gauche ou droit de l'écran (← →)</li>
      <li><b>Freiner, reculer</b> : les deux côtés à la fois (↓)</li>
      <li><b>Sauter</b> : bouton ⤴ (Espace), ou les tremplins de la piste. Volant lâché face à un tremplin, tu y vas tout droit.</li>
      <li><b>Figures</b> en l'air : ⤴ vrille, un côté tonneau, les deux salto. Retombe bien et c'est un turbo 🚀 ; pas finie, pas de turbo, mais tu gardes ta vitesse.</li>
      <li><b>Boost</b> : tiens 🚀 (Maj) pour filer à 180 km/h ; la jauge tient 5 s, ne se vide pas en l'air, se recharge vite, et une figure réussie la remplit. Après, garde l'accélérateur : l'élan retombe lentement.</li>
      <li><b>Talus</b> (3,4 m) : monte dessus en biais, tu glisses le long et la pente te ramène sur la piste. Un coup de volant vers le talus, puis lâche : tout en haut, tu t'envoles au-dessus de la crête (place une figure !). Avec le boost, c'est encore plus haut. La crête retient comme un mur… sauf si tu fonces droit dessus à fond (ou en l'air, avec le tremplin rouge qui t'envoie vers la mer) : éjection en parachute 🪂.</li>
      <li><b>Siège éjectable</b> : 🪂 (ou E), quand tu veux, au sol comme en l'air. Tourne pour viser où te poser, les deux côtés pour planer, ⤴ pour piquer. Posé sur une île, la voiture te rejoint ; dans l'eau, retour à la maison.</li>
      <li><b>Relief</b> : les deux grandes courbes sont relevées, tiens-les à fond ; la colline du fond fait décoller : place une figure.</li>
      <li><b>Au milieu de l'ovale</b> ? Fonce vers la piste : tu remontes le talus et tu redescends dessus.</li>
      <li>L'herbe ne ralentit pas ; seul le sable freine un peu.</li>
    </ul>
    <h3>🕳️ Le circuit souterrain</h3>
    <p>Au milieu de l'île, un trou clôturé de néon : on n'y entre que par le ciel. Éjecte-toi 🪂
      au-dessus et laisse-toi tomber dedans : en bas, une course de 2,3 km dans une caverne,
      bordée de hauts murs relevés, avec loopings, sauts au-dessus du vide et deux tubes
      géants où l'on roule sur la paroi. Bats le fantôme de ton meilleur temps.</p>
    <h3>Records</h3>
    <dl class="records">
      <div><dt>Meilleur tour</dt><dd>${ctx.tour > 0 ? ctx.chrono(ctx.tour) : "—"}</dd></div>
      <div><dt>Tours bouclés</dt><dd>${nombre(ctx.tours)}</dd></div>
    </dl>
    ${ligneSecret(ctx.secret)}
    <p class="discret">Pour le plaisir : le circuit ne rapporte ni pièces ni tickets.</p>`;
}

// ------------------------------------------------------------------- avion --
// ctx : { posee (acheté), poses, plusLong (s), chrono (fn) }

export function panneauAvion(ctx) {
  if (!ctx.posee) {
    return `
      <p>Un hangar vide, au bord de la piste de l'île secrète… Un petit avion
        à hélice t'attend à la boutique 🌸 (collection Port et nature, 3 000 🪙).</p>
      <p class="discret">Pour le plaisir : l'avion ne rapporte ni pièces ni tickets.</p>`;
  }
  return `
    <p>Un petit monoplan à hélice, garé dans le hangar de l'île secrète. Décolle
      de la piste, survole les trois îles, et pose-toi où tu veux : sur la piste
      ou sur de l'herbe bien plate. Entre dans le hangar en voiture pour le prendre.</p>
    <p><button class="bouton principal large" data-action="voler">✈️ Piloter</button></p>
    <ul class="commandes">
      <li><b>Décoller</b> : il roule tout seul ; tiens ⤴ (↑, Espace) dès qu'il va assez vite, sinon il se lève au bout de la piste.</li>
      <li><b>Virer</b> : maintiens le côté gauche ou droit de l'écran (← →) ; il s'incline tout seul.</li>
      <li><b>Monter</b> : tiens ⤴ (↑) · <b>descendre</b> : les deux côtés à la fois (↓) · lâché, il se remet à plat.</li>
      <li><b>Boost</b> : tiens 🚀 (Maj).</li>
      <li><b>Se poser</b> : arrive bas, dans l'axe de la piste ; une aide te guide jusqu'au sol. Posé, il s'arrête ; ⤴ pour repartir.</li>
      <li><b>Crash</b> : le volcan, un bâtiment ou l'eau (les arbres, ça passe) : tu t'éjectes en parachute 🪂 et le vol s'arrête là. 🪂 (ou E) en vol : tu t'éjectes quand tu veux, l'avion pique tout seul.</li>
      <li>Trop loin des îles, il fait demi-tour tout seul ; au-dessus de 60 m, il ne monte plus.</li>
    </ul>
    <h3>Records</h3>
    <dl class="records">
      <div><dt>Atterrissages réussis</dt><dd>${nombre(ctx.poses)}</dd></div>
      <div><dt>Plus long vol</dt><dd>${ctx.plusLong > 0 ? ctx.chrono(ctx.plusLong) : "—"}</dd></div>
    </dl>
    <p class="discret">Pour le plaisir : l'avion ne rapporte ni pièces ni tickets.</p>`;
}

// L'île secrète : un indice tant qu'on ne l'a pas trouvée, puis ce qu'on sait.
function ligneSecret(secret = {}) {
  if (!secret.decouverte) return `<p class="discret">🤫 On raconte qu'une île se cache derrière le circuit… Après la colline du fond, guette les pneus rouges : le talus s'ouvre. Reste à fond !</p>`;
  return `<p>🗺️ <b>Île secrète découverte</b> · ${secret.tunnel ? "🕳️ tunnel ouvert : la porte près de la brèche y mène" : "la cascade cache peut-être quelque chose…"} · ✈️ un aérodrome t'y attend</p>`;
}

// ----------------------------------------------------------- espace cartes --
// ctx : { cartes (triées, la plus précieuse d'abord), total, max (créatures) }

const TYPES = Object.fromEntries(TYPES_CARTE.map((t) => [t.id, t]));

function ligneCarte(c, i, max) {
  const t = TYPES[c.type] ?? TYPES.incolore;
  const details = [c.numero ? `n° ${texte(c.numero)}` : "", t.nom, c.quantite > 1 ? `×${c.quantite}` : ""].filter(Boolean).join(" · ");
  return `
    <li class="carte-ligne">
      <i class="puce-type" style="background:${t.couleur}" title="${t.nom}"></i>
      <span class="carte-nom"><strong>${texte(c.nom)}</strong><small>${details}${i < max ? " · sur l'île" : ""}</small></span>
      <span class="carte-valeur">${eurosPrecis(valeurLigne(c))}${c.quantite > 1 ? `<small>${eurosPrecis(c.valeur)} l'une</small>` : ""}</span>
      <span class="carte-actions">
        ${i < max ? `<button class="lien-discret" data-action="monter" data-id="${texte(c.id)}">🏇 Monter</button>` : ""}
        <button class="lien-discret" data-action="modifier-carte" data-id="${texte(c.id)}">Modifier</button>
        <button class="lien-discret" data-action="supprimer-carte" data-id="${texte(c.id)}">Retirer</button>
      </span>
    </li>`;
}

export function panneauCartes(ctx) {
  const { cartes, total, max } = ctx;
  const nb = cartes.reduce((t, c) => t + c.quantite, 0);
  const types = TYPES_CARTE.map((t) => `<option value="${t.id}">${t.nom}</option>`).join("");
  return `
    <section class="collection">
      <div class="ligne total"><span>Valeur de la collection<small>${nb} carte${nb > 1 ? "s" : ""}</small></span><strong>${eurosPrecis(total)}</strong></div>
      <p class="discret">Chaque carte fait venir une petite créature de sa couleur dans l'enclos (les ${max} plus précieuses).
      Touche-en une deux fois (ou « 🏇 Monter ») pour galoper dans le village.
      La collection compte dans le bilan du patrimoine à la Mairie, pas dans tes 🪙.</p>
    </section>
    <section>
      <details id="det-carte" ${cartes.length ? "" : "open"}>
        <summary>➕ Ajouter une carte</summary>
        <form id="form-carte" class="formulaire">
          <input type="hidden" name="carte" value="">
          <label class="champ">Nom<input name="nom" maxlength="40" required placeholder="le nom sur la carte"></label>
          <div class="deux">
            <label class="champ">Numéro<input name="numero" maxlength="20" placeholder="ex. 4/102"></label>
            <label class="champ">Quantité<input name="quantite" type="number" inputmode="numeric" min="1" max="99" value="1"></label>
          </div>
          <div class="deux">
            <label class="champ">Valeur moyenne (€)<input name="valeur" inputmode="decimal" required placeholder="ex. 12,50"></label>
            <label class="champ">Type<select name="type">${types}</select></label>
          </div>
          <button class="bouton principal" type="submit">Ajouter la carte</button>
          <button class="bouton" type="button" data-action="annuler-carte" hidden>Annuler la modification</button>
        </form>
        <p class="discret">La valeur moyenne est celle que tu relèves (ta cote habituelle) ; tu peux la mettre à jour quand tu veux avec « Modifier ».</p>
      </details>
    </section>
    ${cartes.length ? `<section>
      <h3>Ma collection</h3>
      <ul class="cartes">${cartes.map((c, i) => ligneCarte(c, i, max)).join("")}</ul>
    </section>` : ""}`;
}
