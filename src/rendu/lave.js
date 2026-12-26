// La lave de l'arène : une croûte de basalte craquelée qui dérive lentement
// sur la matière en fusion. Une seule petite texture (la « chaleur »,
// calculée une fois), lue deux ou trois fois avec des décalages : assez léger
// pour un téléphone. Tout le mouvement se fait dans le shader.

import * as THREE from "three";

// La chaleur : 1 au creux des fissures, 0 au cœur des plaques. Des cellules
// de Voronoï qui se raccordent d'un bord à l'autre.
//   rouge = grandes plaques ; vert = petites craquelures ; bleu = nuage doux.
let texture = null;
function texChaleur() {
  if (texture) return texture;
  const L = 256;
  const hasard = (x, y, k) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const fissures = (u, v, n, k) => {
    const x = u * n, y = v * n, cx = Math.floor(x), cy = Math.floor(y);
    let d1 = 9, d2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = (((cx + i) % n) + n) % n, gy = (((cy + j) % n) + n) % n;
      const dx = cx + i + 0.15 + hasard(gx, gy, k) * 0.7 - x, dy = cy + j + 0.15 + hasard(gx, gy, k + 1) * 0.7 - y;
      const d = Math.hypot(dx, dy);
      if (d < d1) [d1, d2] = [d, d1];
      else if (d < d2) d2 = d;
    }
    return Math.max(0, 1 - (d2 - d1) * 1.7);
  };
  const nuage = (u, v, n, k) => {
    const x = u * n, y = v * n, cx = Math.floor(x), cy = Math.floor(y);
    const lisse = (t) => t * t * (3 - 2 * t);
    const fx = lisse(x - cx), fy = lisse(y - cy);
    const h = (i, j) => hasard((cx + i) % n, (cy + j) % n, k);
    return (h(0, 0) * (1 - fx) + h(1, 0) * fx) * (1 - fy) + (h(0, 1) * (1 - fx) + h(1, 1) * fx) * fy;
  };
  const donnees = new Uint8Array(L * L * 4);
  for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) {
    const u = i / L, v = j / L;
    donnees.set([fissures(u, v, 5, 3) * 255, fissures(u, v, 13, 11) * 255, (nuage(u, v, 4, 21) * 0.65 + nuage(u, v, 9, 31) * 0.35) * 255, 255], (j * L + i) * 4);
  }
  texture = new THREE.DataTexture(donnees, L, L);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

// `temps` : un uniforme partagé ({ value }). `flanc` : la tranche du bloc
// (roche plus froide, coulures verticales). `bord` : { r0, r1, n, marge }, la
// couronne découpée en n secteurs ; la croûte s'épaissit contre ses bords.
// Rend le matériau et ses réglages : `chaleur` (0..1, la croûte fond) et
// `alerte` (0..1, vire au rouge vif).
export function creerLave({ temps, flanc = false, bord = null }) {
  const reglages = { chaleur: { value: 0 }, alerte: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, emissive: 0xffffff, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      tChaleur: { value: texChaleur() }, uTemps: temps, uChaleur: reglages.chaleur, uAlerte: reglages.alerte,
      uBord: { value: bord ? new THREE.Vector4(bord.r0, bord.r1, bord.n, bord.marge) : new THREE.Vector4() },
    });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLave;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLave = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
        varying vec3 vLave;
        uniform sampler2D tChaleur;
        uniform float uTemps, uChaleur, uAlerte;
        uniform vec4 uBord;
        // De la roche froide au jaune en fusion.
        vec3 teinteLave(float h) {
          vec3 c = mix(vec3(0.0), vec3(0.55, 0.035, 0.004), smoothstep(0.3, 0.55, h));
          c = mix(c, vec3(1.25, 0.24, 0.02), smoothstep(0.5, 0.74, h));
          return mix(c, vec3(1.7, 0.85, 0.2), smoothstep(0.76, 1.0, h));
        }`)
      .replace("#include <map_fragment>", /* glsl */ `
        ${flanc
          ? "vec2 p = vec2(atan(vLave.z, vLave.x) * 60.0, vLave.y * 1.6 + uTemps * 0.5) / 20.0;"
          : "vec2 p = vLave.xz / 20.0;"}
        // Un courant lent et des remous : la croûte dérive et se tord.
        vec2 derive = vec2(uTemps * 0.012, uTemps * 0.007);
        vec3 remous = texture2D(tChaleur, p * 0.35 - derive * 0.8).rgb;
        vec2 tors = (vec2(remous.b, texture2D(tChaleur, p * 0.35 + vec2(0.43, 0.17) + derive * 0.5).b) - 0.5) * 0.3;
        vec3 ch = texture2D(tChaleur, p + tors + derive).rgb;
        float fin = texture2D(tChaleur, p * 1.6 + tors * 1.5 - derive).g;
        // Des zones plus ou moins ouvertes, qui respirent.
        float ouvert = remous.b + 0.09 * sin(uTemps * 1.1 + remous.b * 14.0);
        float chaud = ch.r * 0.72 + fin * 0.16 + (ouvert - 0.5) * 0.62 + ${flanc ? "0.0" : "0.1"};
        ${bord ? /* glsl */ `
        float rl = length(vLave.xz);
        float pas = 6.2831853 / uBord.z;
        float al = abs(mod(atan(vLave.z, vLave.x), pas) - pas * 0.5);
        float dBord = min(min(rl - uBord.x, uBord.y - rl), (pas * 0.5 - uBord.w - al) * rl);
        chaud -= (1.0 - smoothstep(0.0, 1.1 + remous.b * 1.6, dBord)) * 0.4;` : ""}
        chaud = clamp(chaud + uChaleur * ${flanc ? "0.02" : "0.16"}, 0.0, 1.0);
        vec3 fusion = teinteLave(chaud);
        fusion = mix(fusion, vec3(1.5, 0.05, 0.03) * (0.35 + chaud), uAlerte);
        // La croûte : un basalte sombre, un peu plus clair sur ses grains.
        diffuseColor.rgb = mix(vec3(0.05, 0.042, 0.04) * (0.6 + fin * 0.9), vec3(0.02, 0.004, 0.0), smoothstep(0.3, 0.6, chaud));`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance = fusion;");
  };
  m.customProgramCacheKey = () => `lave-${flanc}-${!!bord}`;
  return { materiau: m, reglages };
}
