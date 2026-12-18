# 🏝️ Money-G

Une petite île en 3D, jouable dans le navigateur, qui grandit avec ma vraie vie :
mon épargne fait pousser la maison, mes séries le cinéma, mes sorties le bar.
J'améliore ensuite les matériaux avec deux monnaies gagnées dans la vraie vie :
**🪙 pièces** (1 € épargné = 1 pièce) et **🎟️ tickets** (séries notées, lieux ajoutés).

Le design complet est dans [`docs/DESIGN.md`](docs/DESIGN.md).

![Le village en démo, cinq ans plus tard](docs/apercu.jpg)

![Le même village la nuit](docs/apercu-nuit.jpg)

## Jouer

Site statique, sans build : il suffit de servir le dossier.

```bash
python3 -m http.server 8000   # puis http://localhost:8000/?demo
```

Deux modes :

- **`?demo`** : données fictives, tout reste dans le navigateur. Rien à configurer.
- **Sans paramètre** : mes vraies données. La page n'est visible qu'avec la
  session ouverte sur Home (même garde que Finance, 2FA exigée) ; sinon elle
  renvoie vers `/Home/?next=…`. Il faut donc que le site soit servi sur la même
  origine que Home (`bulojs.github.io/Money-G/`) pour partager la session.
  Le village **lit** Finance, Bourse, Series et Menu et n'écrit que sa propre
  ligne `user_data` (`app = 'village'`).

- **Glisser** pour se déplacer, **pincer** ou **molette** pour zoomer.
- **Toucher un bâtiment** pour ouvrir son panneau. La **mairie** tient les quêtes et
  les réglages ; une **parcelle** accueille un chantier SCI.
- **⟲ ⟳** pour tourner l'île d'un quart de tour, **🌸** pour la déco, **🔇** pour le son.
- **Toucher un habitant** pour qu'il te donne des nouvelles de tes données, ou une
  **créature** de l'enclos (à côté de la Maison) pour voir sa carte.
- L'île suit l'heure réelle ; ajoute `&heure=21` à l'adresse pour voir la nuit.
- Elle suit aussi les saisons (neige et sapin de Noël en décembre) ; `&saison=printemps`,
  `ete`, `automne`, `hiver` ou `noel` pour les voir.
- **🎵 Mes musiques** : colle un lien YouTube (vidéo ou playlist) ou choisis des fichiers audio ;
  ils jouent pendant que tu conduis (**N** suivante, **M** pause, ou **🎵 ⏭** en haut).
  La vidéo YouTube reste visible dans un coin (↔ pour la déplacer). La liste reste sur l'appareil.
- En démo, le curseur **« Le temps passe »** fait défiler cinq ans de vie fictive.
- En démo, **« 🏁 Course entre amis »** (le drapeau 🏁 à côté des pièces, ou en haut du panneau du circuit) : une course à 4
  sous l'île, avec un code. **🔗 Partager** donne le lien `?demo&salle=CODE`, qui ouvre
  directement la course avec le code rempli. Ajoute `&course=local` pour la tester entre deux onglets sans réseau.
  En ligne, elle passe par Supabase Realtime : il doit être activé sur le projet.
  Armes en jeu par défaut (l'hôte peut les couper en salle d'attente).
- Seul en bas : **⏱ Contre-la-montre** contre ton fantôme, ou **💥 Bagarre** contre 3 robots,
  avec des caisses d'armes (bazooka, grenade, dynamite, blindage, nitro) : bouton
  rouge, **E** ou **clic gauche** (au sniper : 2,5 s pour viser à la souris, la voiture roule seule). À l'arrivée : rejouer, changer d'engin ou de mode.
  La course a trois manches. Au **portail 🌊 du relais**, tout le monde passe en jet ski pour 45 s de
  canal : cascade (avec un passage secret entre deux piliers), deux séries de vagues qui roulent, tube d'eau, geysers, méga-saut, slalom de bouées.
  Puis un énorme saut, et l'**anneau de feu 🔥** change chacun en **avion** : vol guidé dans la caverne (un côté pour virer, ⤴ ou Espace monte, ↓ descend), anneaux dorés.
  En bagarre, l'avion a un missile toutes les 5 s et des mitrailleuses qui tirent seules sur l'avion juste devant.
  L'arrivée : en haut de la **cheminée du volcan**, qu'on monte à la verticale en évitant les rochers. On jaillit du cratère sans coupure, en vol libre au-dessus des îles : les amis s'y croisent et peuvent s'abattre (éjection, retour à la piste), et l'hôte peut lancer la revanche.

## Avancement

| Jalon | Contenu | État |
|---|---|---|
| M1 | Île de démo, caméra, cœur de règles, Maison (niveaux, matériaux, achats) | ✅ |
| M2 | Vraies données (Supabase, garde Home), Bourse, Cinéma, Bar, Mairie | ✅ |
| M3 | Quêtes, chantiers SCI, réglages des seuils | ✅ |
| M4 | Jour et nuit, habitants, maire, récap, déco, son | ✅ |
| + | Bilan du patrimoine, objectifs datés, saisons, affiches du Cinéma, ardoise du Bar | ✅ |
| + | Espace cartes Pokémon : collection, créatures dans l'enclos, ligne du bilan | ✅ |
| + | Intérieurs, étape 1 : entrer dans la Maison (tirelires, cadre du patrimoine, garage, chambre, toi et le chat) | ✅ |
| + | Intérieurs, étape 2 : Bourse (écrans des lignes, bandeau, courtier) et Mairie (quêtes, médailles, maquettes SCI, maire) | ✅ |
| + | Intérieurs, étape 3 : Cinéma (écran, affiches, fauteuils, projectionniste) et Bar (comptoir, carte des villes, trophées, ardoise, barman) | ✅ |
| + | Jet ski au ponton (🌸, 800 🪙) : balade libre, bosses, sauts et vrilles, records | ✅ |
| + | Méga-tremplins et figures en jet ski (vrille, tonneau, salto) | ✅ |
| + | Monter une créature de l'enclos et galoper dans le village | ✅ |
| + | Île du circuit : routes élargies, pont, conduite de sa voiture, tours chronométrés | ✅ |
| + | Grand circuit de 240 m, petite voiture de course facile à conduire, jet ski plus maniable et plus beau | ✅ |
| + | Île du circuit en ovale de 240 × 120 m, piste rapide de 510 m (longues lignes droites, larges courbes, 130 km/h) | ✅ |
| + | Voiture conduite comme le jet ski : virages vifs, ⤴ saut, figures, cinq tremplins sur la piste, turbo gagné par les figures | ✅ |
| + | Accélérateur ↑/Z, drift, piste en arène fermée de murs, éjection en parachute par-dessus le mur (retour au garage si on tombe à l'eau) | ✅ |
| + | Talus en pente à la place des murs (on glisse dessus, la crête retient sauf à fond), herbe aussi rapide que le goudron, sortie facile du milieu de l'ovale, boost 🚀 sur Maj pour la voiture et le jet ski | ✅ |
| + | Relief du circuit : deux grandes courbes relevées, une colline qui fait décoller sur la ligne droite du fond | ✅ |
| + | Île secrète : brèche cachée, tremplin à prendre avec le boost, aérodrome, volcan, cascade et tunnel sous la mer | ✅ |
| + | Talus de 3,4 m qui font quarter-pipe (on s'envole au-dessus de la crête) ; passage secret en entonnoir pris à pleine vitesse, tremplin de 6 × 3,6 m que l'on monte, île atteinte à 120 km/h | ✅ |
| + | Siège éjectable 🪂 (bouton ou E) en voiture et en avion ; éjection par le talus réservée aux grosses vitesses, envols plus hauts en haut des talus ; corrections (voiture qui traversait un talus en l'air, voiture et avion bloqués face à la mer ou à un talus) ; nouvelle voiture façon jouet, reflets de ciel sur les engins, talus turquoise et crème | ✅ |
| + | Décor plus vivant sans rien alourdir : écume autour des îles, nuages qui dérivent, touffes d'herbe qui suivent les saisons, secousse de caméra à l'atterrissage | ✅ |
| + | Sauts plus fun : on monte les tremplins et on décolle de la crête, combos de figures, suspension, traces de pneus, lignes de vent, sons de saut, tremplins et pilote du jet ski redessinés | ✅ |
| + | Tremplins solides même en sautant (le jet ski ne les traverse plus), pont lissé ; points de figures et combos en grand, traînées en l'air, réception ratée qui tangue, flammes bleues au boost, vent et crissements, un troisième tremplin sur la grande droite | ✅ |
| + | Jet ski piloté comme la voiture : ↑ ou Z accélère (il ne saute plus ni ne vrille), gaz lâchés il glisse puis s'arrête, Espace saute | ✅ |
| + | Tremplins sans téléportation (on ne monte que par le pied, on tombe de leurs bords), réception dans une pente qui relance, physique en petits pas fixes (mêmes sauts à toute fréquence d'image) | ✅ |
| + | Véhicules plus beaux : voiture aux courbes douces avec vraies vitres, jantes à cinq branches et calandre ; jet ski décoré (vague, logo, liston, tableau de bord) ; avion aux ailes profilées et à l'hélice vrillée | ✅ |
| + | Décor plus vivant : mer turquoise près des plages avec des paillettes de soleil, plage du village (palmiers, parasols, château de sable, étoiles de mer), mouettes, drapeaux et public sur les talus du circuit | ✅ |
| + | Moto, scooter et kart gratuits au garage : même conduite que la voiture, chacun son caractère (moto rapide, scooter agile, kart ras du sol qui drifte) ; les deux-roues se penchent et lèvent la roue avant au boost ; peinture vernie sur tous les engins | ✅ |
| + | Engins à 9 : pilotes vivants (ils se couchent dans les virages, regardent où l'on tourne, se redressent en roue arrière), pilote visible dans la voiture sous une bulle vitrée, nez de moto effilé, tablier de scooter galbé, roues floues à grande vitesse | ✅ |
| + | Circuit souterrain : un trou au milieu de l'île du circuit (on y tombe en parachute), une course néon de 2,3 km avec deux loopings, deux tubes, quatre sauts au-dessus du vide, saltos et fantôme du meilleur temps ; mode Bagarre contre 3 robots avec des armes ; en démo, courses entre amis à 6 avec un code | ✅ |
| + | Avion (3 000 🪙, après la découverte de l'île secrète) : décollage de l'aérodrome, vol d'arcade au-dessus des îles, aide à l'atterrissage, crash en parachute | ✅ |
| + | Intérieurs, étape 4 : mobilier et ambiances sonores | à venir |

## Code

```
index.html, style.css   la page
src/core/               règles du jeu, pures (ni Three.js, ni DOM, ni réseau)
src/acces/              config Supabase (clé publique), garde Home, session
src/sources/            instantané de mes données : démo ou Supabase
src/etat/               où l'état du village est gardé (navigateur ou Supabase)
src/reseau/             courses entre amis (diffusion Supabase Realtime, rien en base)
src/rendu/              Three.js : île, caméra, un fichier par bâtiment
src/ui/                 panneaux, carte des lieux (MapLibre, chargée à la demande)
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
