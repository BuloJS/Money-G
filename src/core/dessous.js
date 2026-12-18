// La caverne du circuit souterrain, vue d'en dessous des îles : la mer est
// son plafond, et les îles y pendent, agrandies K fois. Ce repère est figé
// (le bout de l'ancien canal du jet ski) : il ne bouge plus quand la piste
// s'allonge. Le volcan de l'île secrète y est donc toujours au même endroit,
// et la manche en avion finit juste dessous. Règles pures, sans Three.js.

import { SECRET, TROU, ileSecrete } from "./geographie.js";

// La surface de la mer, vue d'en dessous (en m au-dessus de la piste).
export const SURFACE = 200;
const K = 4;
const ROT = Math.PI / 4;
export const ORIGINE_DESSOUS = { x: 147.352, z: 2725.226 };

// Un point du monde (île) → au-dessus de la caverne.
export function versDessous(x, z) {
  const dx = x - TROU.x;
  const dz = z - TROU.z;
  return {
    x: ORIGINE_DESSOUS.x + K * (dx * Math.cos(ROT) - dz * Math.sin(ROT)),
    z: ORIGINE_DESSOUS.z + K * (dx * Math.sin(ROT) + dz * Math.cos(ROT)),
  };
}

// Le volcan de l'île secrète : son cratère sur l'île, et sa cheminée sous la
// caverne. `bas` : où la roche de l'île commence (on en ressort avant).
export function volcan() {
  const s = ileSecrete();
  const v = SECRET.volcan;
  const ile = s.depuis(v.u, v.w);
  return { ile, cap: s.cap, ...versDessous(ile.x, ile.z), bas: SURFACE - 62 };
}

// Sorti de la cheminée : l'avion jaillit du cratère, déjà en vol et en
// pleine montée, le nez vers le village (au-dessus du bord du volcan).
export function sortieCratere() {
  const v = volcan();
  return { x: v.ile.x, z: v.ile.z, cap: Math.atan2(-v.ile.x, -v.ile.z), vol: true, haut: 6, envol: 2.5 };
}
