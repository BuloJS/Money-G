// Libère les géométries d'un objet retiré de la scène. Les matériaux sont
// partagés et gardés en cache, sauf ceux marqués « jetables » (texte propre à
// une construction : enseignes, panneaux, cadres).

import { DEFILANTS } from "./textures.js";

export function liberer(objet) {
  objet.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    for (const m of [o.material].flat()) {
      if (m?.userData?.jetable) {
        if (m.map) DEFILANTS.delete(m.map);
        m.map?.dispose();
        m.dispose();
      }
    }
  });
}
