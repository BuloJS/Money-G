# 🏝️ Money-G

Une petite île en 3D, jouable dans le navigateur, qui grandit avec ma vraie vie :
mon épargne fait pousser la maison, mes séries le cinéma, mes sorties le bar.
J'améliore ensuite les matériaux avec deux monnaies gagnées dans la vraie vie :
**🪙 pièces** (1 € épargné = 1 pièce) et **🎟️ tickets** (séries notées, lieux ajoutés).

Le design complet est dans [`docs/DESIGN.md`](docs/DESIGN.md).

![La Maison au niveau 3, en brique et ardoise](docs/apercu.jpg)

## Jouer

Site statique, sans build ni dépendance réseau : il suffit de servir le dossier.

```bash
python3 -m http.server 8000   # puis http://localhost:8000
```

- **Glisser** pour se déplacer, **pincer** ou **molette** pour zoomer.
- **Toucher un bâtiment** pour ouvrir son panneau.
- **⟲ ⟳** pour tourner l'île d'un quart de tour.
- En démo, le curseur **« Le temps passe »** fait défiler cinq ans de vie fictive.

## Avancement

| Jalon | Contenu | État |
|---|---|---|
| M1 | Île de démo, caméra, cœur de règles, Maison (niveaux, matériaux, achats) | ✅ |
| M2 | Vraies données (Supabase, garde Home), Bourse, Cinéma, Bar, Mairie | à faire |
| M3 | Quêtes, chantiers SCI, réglages des seuils | à faire |
| M4 | Jour et nuit, habitants, maire, récap, déco, son | à faire |

## Code

```
index.html, style.css   la page
src/core/               règles du jeu, pures (ni Three.js, ni DOM, ni réseau)
src/sources/            instantané de mes données (démo pour l'instant)
src/etat/               où l'état du village est gardé
src/rendu/              Three.js : île, caméra, bâtiments
src/ui/                 panneaux et mise en forme
vendor/three/           Three.js r187 minifié (MIT), voir tools/vendor-three.sh
tests/                  node --test
```

Tous les chiffres du jeu (seuils, prix, gains) sont dans
[`src/core/reglages.js`](src/core/reglages.js).

## Tests

```bash
npm test
```

Aucune installation : les tests utilisent `node --test` (Node 20 ou plus).
