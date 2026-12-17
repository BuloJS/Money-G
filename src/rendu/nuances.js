// Des nuances sur l'herbe : de grandes taches plus claires, plus sombres ou
// un peu dorées (le soleil a séché l'herbe), selon l'endroit du monde. Le sol
// n'est plus d'un vert uniforme, sans texture ni maillage en plus : un bruit
// calculé dans le shader. Les saisons changent toujours la couleur de base.

const BRUIT = /* glsl */ `
varying vec3 vNuance;
uniform float uNuitHerbe;
float hachage(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bruitValeur(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hachage(i), hachage(i + vec2(1.0, 0.0)), f.x), mix(hachage(i + vec2(0.0, 1.0)), hachage(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

// 0 le jour, 1 la nuit (réglé par le monde) : la nuit, l'herbe se grise un peu.
export const NUANCE_NUIT = { value: 0 };

export function nuancer(materiau, { force = 1 } = {}) {
  materiau.onBeforeCompile = (shader) => {
    shader.uniforms.uNuitHerbe = NUANCE_NUIT;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vNuance;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvNuance = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${BRUIT}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{
  float n1 = bruitValeur(vNuance.xz * 0.055);
  float n2 = bruitValeur(vNuance.xz * 0.23 + 7.3);
  float n = n1 * 0.65 + n2 * 0.35;
  float k = ${force.toFixed(2)};
  diffuseColor.rgb *= mix(1.0 - 0.15 * k, 1.0 + 0.1 * k, n);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.14, 1.05, 0.72), smoothstep(0.62, 0.88, n1) * 0.55 * k);
  float gris = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(gris * 0.9, gris, gris * 1.05), uNuitHerbe * 0.55);
}`);
  };
  materiau.customProgramCacheKey = () => `nuance-${force}`;
  return materiau;
}
