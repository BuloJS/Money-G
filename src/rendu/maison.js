// 🏠 Maison — niveau 0 : fondations et cabane. 1 : maison. 2 : deux étages. 3 : villa.

import * as THREE from "three";
import { materiaux, couleurs, bloc, corps, toit } from "./blocs.js";

export function construireMaison(niveau, materiau) {
  const m = materiaux(materiau);
  const g = new THREE.Group();

  if (niveau <= 0) {
    g.add(bloc(5, 0.25, 4.2, m.socle));
    const cabane = corps(2, 2, 1, 1.6, m.mur, { fenetresParFace: 0 });
    cabane.position.set(-1, 0.25, 0.2);
    g.add(cabane);
    g.add(toit(2, 2, 0.9, m.toit, m.mur, 1.85).translateX(-1).translateZ(0.2));
    for (let i = 0; i < 3; i++) {
      const p = bloc(1.8, 0.12, 0.3, m.planche, 1.3, 0.25 + i * 0.12, 0.6 - i * 0.05);
      p.rotation.y = 0.2 * i;
      g.add(p);
    }
    return g;
  }

  if (niveau === 1) {
    g.add(bloc(4.8, 0.2, 4.2, m.socle));
    const c = corps(4, 3.4, 1, 2.2, m.mur, { fenetresParFace: 3 });
    c.position.y = 0.2;
    g.add(c, toit(4, 3.4, 1.4, m.toit, m.mur, 2.4));
    return g;
  }

  const w = niveau >= 3 ? 4.6 : 4.4;
  const d = niveau >= 3 ? 3.8 : 3.6;
  g.add(bloc(w + 0.8, 0.2, d + 0.8, m.socle));
  const c = corps(w, d, 2, 2, m.mur, { fenetresParFace: 3 });
  c.position.y = 0.2;
  g.add(c, toit(w, d, 1.6, m.toit, m.mur, 4.2));
  g.add(bloc(0.5, 1.6, 0.5, m.mur, w / 2 - 0.8, 4.4, -d / 4)); // cheminée
  g.add(bloc(w + 0.08, 0.1, d + 0.08, couleurs.cadre, 0, 2.15, 0)); // bandeau

  if (niveau >= 3) {
    // Annexe à toit-terrasse, garde-corps, auvent et haie.
    const annexe = corps(2.6, 3.2, 1, 2.3, m.mur, { fenetresParFace: 1, porteDevant: false });
    annexe.position.set(w / 2 + 1.3, 0.2, 0.2);
    g.add(annexe);
    g.add(bloc(2.8, 0.15, 3.4, m.socle, w / 2 + 1.3, 2.5, 0.2));
    for (const [x, z, lx, lz] of [
      [w / 2 + 1.3, 1.85, 2.8, 0.06],
      [w / 2 + 1.3, -1.45, 2.8, 0.06],
      [w / 2 + 2.67, 0.2, 0.06, 3.4],
    ]) {
      g.add(bloc(lx, 0.45, lz, couleurs.metal, x, 2.65, z));
    }
    g.add(bloc(1.6, 0.1, 0.9, m.toit, 0, 1.75, d / 2 + 0.45));
    for (const x of [-0.7, 0.7]) g.add(bloc(0.1, 1.55, 0.1, couleurs.cadre, x, 0.2, d / 2 + 0.85));
    g.add(bloc(0.4, 0.7, 0.4, couleurs.haie, -3.6, 0, 2.6));
    g.add(bloc(0.5, 0.7, 4.6, couleurs.haie, -3.6, 0, 0.2));
  }
  return g;
}
