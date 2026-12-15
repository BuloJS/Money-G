// Carte des lieux dans le panneau du Bar. MapLibre n'est chargé qu'à la
// première ouverture du panneau (même version que Menu), pour ne rien coûter
// au chargement de l'île.

const VERSION = "5.6.0";
const SCRIPT = `https://unpkg.com/maplibre-gl@${VERSION}/dist/maplibre-gl.js`;
const STYLE_CSS = `https://unpkg.com/maplibre-gl@${VERSION}/dist/maplibre-gl.css`;
const FOND = "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";
const COULEURS = ["match", ["get", "cat"], "restaurant", "#e0832f", "bar", "#c2410c", "boite", "#7c3aed", "ski", "#2563eb", "stade", "#16a34a", "#6b7280"];

let chargement = null;

function chargerMapLibre() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  chargement ??= new Promise((ok, echec) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = STYLE_CSS;
    document.head.append(css);
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.onload = () => ok(window.maplibregl);
    s.onerror = () => {
      chargement = null;
      echec(new Error("MapLibre injoignable"));
    };
    document.head.append(s);
  });
  return chargement;
}

let carte = null;

export async function afficherCarte(element, lieux) {
  if (!element) return;
  if (!lieux.length) {
    element.innerHTML = `<p class="discret">Aucun lieu enregistré pour l'instant.</p>`;
    return;
  }
  let maplibregl;
  try {
    maplibregl = await chargerMapLibre();
  } catch {
    element.innerHTML = `<p class="discret">La carte n'a pas pu se charger (pas de réseau ?).</p>`;
    return;
  }
  if (!element.isConnected) return; // le panneau a été fermé entre-temps
  element.innerHTML = "";
  carte?.remove();
  carte = new maplibregl.Map({ container: element, style: FOND, attributionControl: { compact: true } });
  const points = {
    type: "FeatureCollection",
    features: lieux.map((l) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [l.lon, l.lat] },
      properties: { cat: l.cat, nom: l.nom },
    })),
  };
  carte.on("load", () => {
    carte.addSource("lieux", { type: "geojson", data: points });
    carte.addLayer({
      id: "lieux",
      type: "circle",
      source: "lieux",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 3, 3.5, 12, 7],
        "circle-color": COULEURS,
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 1.2,
      },
    });
  });
  const lons = lieux.map((l) => l.lon);
  const lats = lieux.map((l) => l.lat);
  carte.fitBounds(
    [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]],
    { padding: 24, maxZoom: 12, duration: 0 },
  );
}

export function fermerCarte() {
  carte?.remove();
  carte = null;
}
