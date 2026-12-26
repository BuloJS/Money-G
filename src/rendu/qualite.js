// La qualité d'image. Sur ordinateur (souris, grand écran), on pousse :
// l'image est calculée plus fine que l'écran (1,5× sur un écran ordinaire,
// 2× au plus), les ombres sont plus fines et adoucies, les textures restent
// nettes vues de biais (filtrage anisotrope au maximum), et les bolides du
// circuit souterrain portent leur ombre sur la piste. Si les images par
// seconde chutent, la finesse redescend toute seule. Sur téléphone, rien ne
// change (la jouabilité d'abord).
//
// `?qualite=haute` ou `?qualite=normale` dans l'adresse force l'un ou l'autre.

import * as THREE from "three";

const choix = new URLSearchParams(location.search).get("qualite");
const ordinateur =
  (window.matchMedia?.("(hover: hover) and (pointer: fine)").matches ?? false) && Math.min(window.innerWidth, window.innerHeight) >= 600;
export const HAUTE = choix ? choix === "haute" : ordinateur;

// Les effets d'image (postprod.js) : avec la haute qualité, sauf
// `?effets=non` dans l'adresse.
export const EFFETS = HAUTE && new URLSearchParams(location.search).get("effets") !== "non";

const CARTES = ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "alphaMap", "bumpMap"];

export function reglerQualite(moteur) {
  const base = Math.min(window.devicePixelRatio || 1, 2);
  let finesse = HAUTE ? Math.min(2, Math.max(base, (window.devicePixelRatio || 1) * 1.5)) : base;
  moteur.setPixelRatio(finesse);
  const maxAniso = moteur.capabilities.getMaxAnisotropy();
  const vues = new WeakSet();

  // Les textures nettes de biais : on passe sur la scène affichée de temps
  // en temps (les bâtiments et les engins se reconstruisent en cours de route).
  function affiner(scene) {
    if (!HAUTE) return;
    scene.traverse((o) => {
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) {
        for (const c of CARTES) {
          const t = m[c];
          if (!t || vues.has(t)) continue;
          vues.add(t);
          if (t.anisotropy < maxAniso) {
            t.anisotropy = maxAniso;
            t.needsUpdate = true;
          }
        }
      }
    });
  }

  // La finesse suit les images par seconde : sous ~40 images/s pendant 2 s,
  // on la baisse d'un cran (jamais sous celle de l'écran). Si ça ne suffit
  // pas, deux mesures lentes de suite retirent un effet d'image. On laisse
  // passer les premières secondes (chargement), et `?qualite=haute` garde tout.
  let cumul = 0;
  let n = 0;
  let prochain = 0;
  let alleger = null;
  let lentes = 0;
  let age = 0;
  function surImage(dt, scene) {
    if (!HAUTE) return;
    cumul += dt;
    n++;
    age += dt;
    if (cumul >= 2) {
      const moyenne = cumul / n;
      if (moyenne > 1 / 40 && finesse > base) {
        finesse = Math.max(base, finesse - 0.25);
        moteur.setPixelRatio(finesse);
      } else if (moyenne > 1 / 40 && age > 10 && choix !== "haute") {
        if (++lentes >= 2) {
          alleger?.();
          lentes = 0;
        }
      } else {
        lentes = 0;
      }
      cumul = 0;
      n = 0;
    }
    prochain -= dt;
    if (prochain <= 0 && scene) {
      affiner(scene);
      prochain = 2;
    }
  }

  return { affiner, surImage, surLenteur: (f) => (alleger = f), finesse: () => finesse, tailleOmbres: (petitEcran) => (HAUTE ? 4096 : petitEcran ? 1024 : 2048) };
}
