// Le post-traitement (ordinateur seulement) : la scène est d'abord dessinée
// dans une image de travail en haute dynamique, puis on y ajoute, dans l'ordre :
//   - les ombres de contact (coins, dessous des voitures, pied des murs) ;
//   - le halo des lumières (lave, néons, phares, fenêtres la nuit) ;
//   - l'étalonnage : contraste, saturation, teintes des ombres et des clairs,
//     léger assombrissement des bords, une ambiance par lieu.
// Tout finit dans une seule passe vers l'écran. Le canvas garde sa
// transparence : au village, le ciel est le dégradé de la page.
//
// `?effets=non` dans l'adresse coupe tout, pour comparer.

import * as THREE from "three";
import { GTAOPass } from "../../vendor/three/addons/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "../../vendor/three/addons/postprocessing/UnrealBloomPass.js";
import { FullScreenQuad } from "../../vendor/three/addons/postprocessing/Pass.js";

// halo : force ; etendue : 0 = serré contre la lumière, 1 = large (un voile) ; seuil : luminosité à partir de laquelle ça rayonne ;
// vif : de combien une couleur franche (lave, néon) passe avant un blanc.
// ao : force des ombres de contact ; rayon : leur portée en mètres ;
// loin : distance à laquelle elles s'effacent ;
// contraste : 0 = tel quel, 1 = courbe en S complète.
const AMBIANCES = {
  village: { halo: 0.25, seuil: 1.5, vif: 0.12, ao: 1, rayon: 1.1, loin: 1000, contraste: 0.2, saturation: 1.04, ombres: [0.97, 1.0, 1.05], clairs: [1.02, 1.0, 0.985], vignette: 0.05 },
  balade: { halo: 0.3, seuil: 1.25, vif: 0.3, ao: 1, rayon: 1.0, loin: 110, contraste: 0.24, saturation: 1.12, ombres: [0.96, 1.0, 1.06], clairs: [1.03, 1.015, 1.01], vignette: 0.08 },
  souterrain: { halo: 0.45, seuil: 0.85, vif: 0.35, ao: 1, rayon: 1.8, loin: 140, contraste: 0.2, saturation: 1.1, ombres: [0.95, 1.0, 1.08], clairs: [1.02, 1.02, 1.02], vignette: 0.2 },
  arene: { halo: 0.17, etendue: 0.1, seuil: 1.35, vif: 0.25, ao: 1, rayon: 2.6, loin: 260, contraste: 0.26, saturation: 1.1, ombres: [1.0, 0.985, 1.02], clairs: [1.04, 1.01, 0.97], vignette: 0.16 },
  interieur: { halo: 0.22, seuil: 1.3, vif: 0.2, ao: 1, rayon: 0.7, loin: 1000, contraste: 0.16, saturation: 1.06, ombres: [1.0, 0.99, 1.01], clairs: [1.03, 1.015, 1.0], vignette: 0.06 },
};

// Le tri des lumières qui rayonnent. On borne la valeur : un éclat de soleil
// sur un chrome peut dépasser ce que l'image sait stocker, et le flou en
// ferait un carré noir.
const TRI = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform float luminosityThreshold, uVif;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    c = clamp(c, 0.0, 60.0);
    float haut = max(c.r, max(c.g, c.b));
    if (haut > 2.0) { c *= 2.0 / haut; haut = 2.0; }
    float bas = min(c.r, min(c.g, c.b));
    float franc = haut > 0.0 ? (haut - bas) / haut : 0.0;
    float force = haut + franc * uVif;
    gl_FragColor = vec4(c * smoothstep(luminosityThreshold, luminosityThreshold + 0.35, force), 1.0);
  }`;

const FINALE = /* glsl */ `
  uniform sampler2D tScene, tHalo, tOmbre, tProfondeur;
  uniform float uAo, uHalo, uLoin, uPres, uPortee, uPerspective;
  uniform float uContraste, uSaturation, uVignette, uEclat;
  uniform vec3 uOmbres, uClairs;
  varying vec2 vUv;

  float distanceVue(float z) {
    if (uPerspective < 0.5) return uPres + z * (uPortee - uPres);
    return uPres * uPortee / (uPortee - z * (uPortee - uPres));
  }

  void main() {
    vec4 s = texture2D(tScene, vUv);
    vec3 c = clamp(s.rgb, 0.0, 60.0);
    float clair = max(c.r, max(c.g, c.b));
    if (uAo > 0.0) {
      float d = distanceVue(texture2D(tProfondeur, vUv).r);
      // Pas d'ombre de contact au loin (la brume) ni sur ce qui éclaire.
      float force = uAo * (1.0 - smoothstep(uLoin * 0.5, uLoin, d)) * (1.0 - smoothstep(0.9, 1.7, clair));
      c *= mix(1.0, texture2D(tOmbre, vUv).r, force);
    }
    if (uHalo > 0.0) c += texture2D(tHalo, vUv).rgb;

    gl_FragColor = vec4(c * uEclat, s.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>

    // L'étalonnage, sur les couleurs de l'écran. Les parties transparentes
    // (le ciel de la page) sont prémultipliées : on dose avec l'alpha.
    vec3 g = gl_FragColor.rgb;
    float gris = dot(g, vec3(0.2126, 0.7152, 0.0722));
    g = mix(vec3(gris), g, uSaturation);
    g = clamp(g * mix(uOmbres, uClairs, smoothstep(0.15, 0.75, gris)), 0.0, 1.0);
    g = mix(g, g * g * (3.0 - 2.0 * g), uContraste * s.a);
    vec2 v = vUv - 0.5;
    float bord = smoothstep(0.25, 0.85, length(v) * 1.2);
    g *= 1.0 - uVignette * bord;
    // Un grain invisible qui casse les bandes dans les dégradés sombres.
    g += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0 * s.a;
    gl_FragColor = vec4(max(g, 0.0), s.a);
  }`;

export function creerPostprod(moteur) {
  const taille = new THREE.Vector2();
  let cible = null;
  let largeur = 0;
  let hauteur = 0;
  // 2 = tout ; 1 = sans les ombres de contact ; 0 = rendu direct.
  let niveau = 2;

  const halo = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.55, 1);
  halo.highPassUniforms.uVif = { value: 0.3 };
  halo.materialHighPassFilter.fragmentShader = TRI;
  // La passe ajoute son halo à l'image qu'on lui donne ; on préfère le lire
  // nous-mêmes à la fin (sans toucher à la transparence).
  halo.blendMaterial.colorWrite = false;

  const cameraDepart = new THREE.PerspectiveCamera();
  const ombre = new GTAOPass(new THREE.Scene(), cameraDepart, 256, 256, { depthTexture: new THREE.DepthTexture(1, 1) }, {
    radius: 1, distanceExponent: 1, thickness: 1, scale: 1.6, samples: 12, distanceFallOff: 1, screenSpaceRadius: false,
  }, { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1, rings: 2, samples: 12 });
  ombre.output = GTAOPass.OUTPUT.Off;

  const finale = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: null }, tHalo: { value: null }, tOmbre: { value: null }, tProfondeur: { value: null },
      uAo: { value: 0 }, uHalo: { value: 0 }, uLoin: { value: 100 }, uPres: { value: 0.1 }, uPortee: { value: 100 }, uPerspective: { value: 1 },
      uContraste: { value: 0 }, uEclat: { value: 1 }, uSaturation: { value: 1 }, uVignette: { value: 0 },
      uOmbres: { value: new THREE.Vector3(1, 1, 1) }, uClairs: { value: new THREE.Vector3(1, 1, 1) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: FINALE,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  });
  const ecran = new FullScreenQuad(finale);

  // L'image de travail suit la taille du canvas (et la finesse, qui baisse
  // toute seule quand les images par seconde chutent).
  function ajuster() {
    moteur.getDrawingBufferSize(taille);
    const l = Math.max(1, taille.x);
    const h = Math.max(1, taille.y);
    if (cible && l === largeur && h === hauteur) return;
    largeur = l;
    hauteur = h;
    cible?.depthTexture.dispose();
    cible?.dispose();
    const profondeur = new THREE.DepthTexture(l, h, THREE.FloatType);
    cible = new THREE.WebGLRenderTarget(l, h, {
      type: THREE.HalfFloatType,
      depthTexture: profondeur,
      // Déjà calculée plus fine que l'écran, l'image a moins besoin de lissage.
      samples: moteur.getPixelRatio() > 1.3 ? 2 : 4,
    });
    ombre.setGBuffer(profondeur);
    ombre.setSize(Math.ceil(l / 2), Math.ceil(h / 2));
    halo.setSize(Math.ceil(l / 2), Math.ceil(h / 2));
    finale.uniforms.tScene.value = cible.texture;
    finale.uniforms.tProfondeur.value = profondeur;
    finale.uniforms.tOmbre.value = ombre.gtaoMap;
    finale.uniforms.tHalo.value = halo.renderTargetsHorizontal[0].texture;
  }

  function projection(camera) {
    const p = camera.isPerspectiveCamera ? 1 : 0;
    const m = ombre.gtaoMaterial;
    if (m.defines.PERSPECTIVE_CAMERA !== p) {
      m.defines.PERSPECTIVE_CAMERA = p;
      m.needsUpdate = true;
    }
    ombre.camera = camera;
    finale.uniforms.uPerspective.value = p;
    finale.uniforms.uPres.value = camera.near;
    finale.uniforms.uPortee.value = camera.far;
  }

  function rendre(scene, camera, lieu, nuit = 0) {
    if (niveau === 0) return moteur.render(scene, camera);
    ajuster();
    const a = AMBIANCES[lieu];
    const u = finale.uniforms;
    moteur.setRenderTarget(cible);
    moteur.render(scene, camera);

    projection(camera);
    u.uAo.value = niveau >= 2 ? a.ao : 0;
    if (niveau >= 2) {
      ombre.gtaoMaterial.uniforms.radius.value = a.rayon;
      ombre.gtaoMaterial.uniforms.thickness.value = a.rayon;
      ombre.render(moteur, null, cible);
    }
    // La nuit, les fenêtres et les lampes rayonnent plus tôt et plus fort.
    halo.threshold = a.seuil - 0.5 * nuit;
    halo.strength = a.halo * (1 + (lieu === "village" ? 0.8 : 0.15) * nuit);
    halo.radius = a.etendue ?? 0.55;
    halo.highPassUniforms.uVif.value = a.vif;
    halo.render(moteur, null, cible);
    u.uHalo.value = 1;

    u.uLoin.value = a.loin;
    // La nuit est déjà sombre : pas de contraste en plus, et un peu de jour.
    u.uContraste.value = a.contraste * (1 - nuit);
    u.uEclat.value = 1 + 0.25 * nuit;
    u.uSaturation.value = a.saturation;
    u.uVignette.value = a.vignette;
    u.uOmbres.value.fromArray(a.ombres);
    u.uClairs.value.fromArray(a.clairs);
    moteur.setRenderTarget(null);
    ecran.render(moteur);
  }

  // Les matériaux d'une scène, préparés pour l'image de travail (ils ne sont
  // pas les mêmes que pour l'écran).
  function preparer(scene, camera) {
    if (niveau === 0) return moteur.compile(scene, camera);
    ajuster();
    moteur.setRenderTarget(cible);
    moteur.compile(scene, camera);
    moteur.setRenderTarget(null);
  }

  return {
    rendre,
    preparer,
    niveau: () => niveau,
    // Un cran de moins quand l'ordinateur peine. Rend faux s'il n'y en a plus.
    alleger() {
      if (niveau === 0) return false;
      niveau--;
      return true;
    },
    AMBIANCES,
  };
}
