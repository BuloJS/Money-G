# Money-G — design

Une petite île en 3D, jouable dans le navigateur, qui reflète ma vraie vie :
mon épargne, mes investissements, mes séries et mes sorties. Chaque bâtiment
grandit avec mes données réelles ; j'améliore ensuite ses matériaux et je
décore l'île avec deux monnaies gagnées dans la vraie vie.

C'est un jeu **à long terme**, **très facile à jouer**, sur ordinateur comme sur
téléphone. Pas immense : une île, des emplacements fixes, rien à placer.

Ce document fixe les décisions prises avant le développement. Les chiffres
(seuils, prix, gains) vivent dans un seul fichier de réglages
(`src/core/reglages.js`) et se modifient sans toucher au reste.

---

## 1. Principe : l'hybride

- **Le niveau** d'un bâtiment (sa taille : étages, annexes) suit **automatiquement**
  mes données réelles. On ne l'achète pas.
- **Les matériaux et la déco** s'achètent avec les monnaies du jeu. C'est la couche
  de choix.
- Ainsi la taille du village reste **honnête** (on ne peut pas « jouer » à la place
  d'épargner), et les choix restent amusants.

## 2. L'île

Une île vue en entier sur un écran de téléphone, avec des **emplacements fixes** :

| Bâtiment | Données (repo d'origine) | Mesure du niveau | Niv. 1 / 2 / 3 |
|---|---|---|---|
| 🏠 Maison | Finance | Total épargné (toutes enveloppes) | 5 / 10 / 20 k€ |
| 📈 Bourse | Bourse | Valeur du portefeuille (cours du jour) | 5 / 10 / 25 k€ |
| 🎬 Cinéma | Series | Séries vues | 50 / 75 / 100 |
| 🍺 Bar | Menu | Lieux enregistrés | 150 / 175 / 200 |
| 🏛️ Mairie | Village | Quêtes réussies | 1 / 3 / 10 |
| 🏗️ 3 parcelles SCI | Village | Statut du projet | chantier → construite → acquise |

- En dessous du premier seuil : **niveau 0** (fondations, cabane, stand, guichet).
- Les seuils sont une **liste extensible** : ajouter un niveau 4 ou 5 plus tard, c'est
  ajouter un seuil et ses blocs.
- Je peux ajuster les seuils dans **Réglages** (à la mairie, jalon M3).

### Ce que montre chaque bâtiment (panneau HTML au tap)

- **Maison** : épargne par enveloppe (Livret, PEA, PEL, CTO), progression vers le
  niveau suivant, achats de matériaux.
  **Garage** (dès le niveau 1, accolé à droite ; toit-terrasse au niveau 3) : je
  déclare à la main si j'ai une voiture et sa valeur estimée. Elle est gardée dans
  l'état du village (`possessions.voiture`), s'ajoute au **patrimoine** affiché
  (bilan à la mairie), mais ne compte ni dans le niveau de la Maison ni dans les 🪙.
  Le modèle garé devant suit la valeur : citadine (< 10 k€), berline (< 30 k€),
  sportive.
- **Bourse** : positions, cours, plus-value. Ne rapporte **aucune monnaie** : elle sert
  à suivre ses investissements et à franchir des paliers.
- **Cinéma** : podium 🥇🥈🥉, affiches TVmaze, liste « à voir » en « prochainement ».
  (Les films ne sont pas dans les données : hors périmètre.)
- **Bar** : ma carte MapLibre des lieux, chargée seulement à l'ouverture du panneau.
  Les stations de ski ⛷ et les stades ⚽ deviennent des **trophées sur l'étagère** du
  bar, sans objet 3D supplémentaire.
- **Mairie** : point d'entrée. Panneau des quêtes, réglages, liens vers mes applications.

### Les chantiers SCI

Simu-SCI ne stocke pas de biens : les projets se déclarent **dans le village**.

1. Sur une parcelle vide, je déclare un projet : nom, prix, apport nécessaire, loyer
   prévu, enveloppe suivie (**Livret** par défaut).
2. La parcelle devient un **chantier** avec sa mission :
   « Apport nécessaire 10 000 € — de côté 2 000 € — il te manque 8 000 € ».
   La progression suit l'épargne réelle de l'enveloppe choisie.
3. Objectif atteint → la maison est **construite** (projet prêt).
4. Achat réel → je la marque **acquise** : fenêtres allumées, loyer affiché.

- L'apparence suit **uniquement le statut** (pas de matériaux à acheter).
- Un projet reste modifiable et supprimable tant qu'il n'est pas acquis.
- **3 parcelles** maximum : pas de 4ᵉ chantier tant qu'aucun n'est fini.

## 3. L'économie : deux monnaies

L'argent réel et la culture ne se mélangent jamais.

| | 🪙 Pièces (argent) | 🎟️ Tickets (culture) |
|---|---|---|
| Source | 1 € entré dans Finance (Livret, PEA, PEL, CTO) = 1 🪙 | +10 🎟️ par série notée, +10 🎟️ par lieu ajouté |
| Quêtes | Épargne, chantiers SCI : prime de 250 à 2 500 🪙 | 50 séries, 20 bars… : prime de 50 à 300 🎟️ |
| Dotation de départ | 1 500 🪙 par défaut | 200 🎟️ par défaut |
| Améliore | Maison, Bourse, Mairie | Cinéma, Bar |
| Matériaux | Pierre 1 000 🪙 · Brique 2 500 🪙 | Pierre 200 🎟️ · Brique 500 🎟️ |
| Déco | « Port et nature » : 50 à 500 🪙 | « Fête » : 20 à 150 🎟️ |

Règles :

- **Seul ce qui arrive après l'ouverture du village compte.** À la première ouverture,
  le village enregistre un **instantané de départ** (somme des versements, nombre de
  séries notées, nombre de lieux). Les gains sont l'écart entre aujourd'hui et cet
  instantané.
- Est compté comme « entré dans Finance » : les versements saisis **et** les rentrées
  affectées à une enveloppe (ce qui est réellement parti dans les enveloppes). Les
  soldes d'ouverture et les intérêts ne comptent pas.
- **Dotation de départ** : au premier lancement, le maire me demande avec combien je
  démarre, dans chaque monnaie. Ce nombre est **fixé une fois pour toutes**.
- **La Bourse ne rapporte rien** : l'argent investi est déjà compté comme versement
  PEA ou CTO dans Finance, il ne doit pas compter deux fois.
- **Les retraits et les corrections retirent** des monnaies (un versement négatif, une
  série supprimée…). Ce qui est acheté reste acquis. Le solde affiché ne descend
  jamais sous 0.
- Le solde n'est **jamais stocké** : il est recalculé à chaque fois
  (dotation + gains + primes de quêtes − journal des achats). Aucune triche possible.
- **Les matériaux sont plafonnés par le niveau** : 🪵 bois au départ, 🪨 pierre à partir
  du niveau 2, 🧱 brique et ardoise au niveau 3. Une baisse de niveau ne retire jamais
  un matériau déjà acheté.
- Rythme visé : environ **3 ans** pour tout maximiser côté argent (avec ~500 €/mois),
  environ **2 ans et demi** côté culture.

## 4. Les quêtes

- **Paliers automatiques** générés sans configuration : 1 k, 5 k, 10 k… d'épargne ;
  10, 25, 50… séries ; etc.
- **Quêtes libres** que je crée : « Matelas de sécurité : 10 000 € sur le Livret »,
  « 20 bars visités »…
- Chaque quête d'épargne suit **une enveloppe choisie** (Livret par défaut) ou le total.
- Une quête est toujours **validée par mes vraies données**, jamais par une action dans
  le jeu. Elle rapporte une prime dans la monnaie de son domaine.
- Le panneau des quêtes est à la **mairie**. Le nombre de quêtes réussies fait monter
  la mairie.

Précisions (M3) :

- Paliers automatiques sur l'épargne totale, les séries vues et les lieux. Ceux déjà
  atteints à l'ouverture du village ne sont pas proposés (un village ouvert avant M3
  prend ce point de départ à sa première visite après la mise à jour).
- Une réussite est inscrite dans l'état du village avec sa prime et **reste acquise**,
  même si la valeur redescend ensuite.
- Prime d'un palier : 5 % de l'objectif en 🪙 (250 à 2 500), ou l'objectif en 🎟️ (50 à
  300). Prime d'une quête libre ou d'un chantier : selon le **chemin restant à la
  création** (10 % de l'écart en 🪙, ×5 en 🎟️, plafonnés) : un objectif presque atteint
  ne rapporte rien.
- 6 quêtes libres en cours au maximum ; une quête libre en cours peut être abandonnée.
- Une quête libre peut suivre le portefeuille Bourse ; sa prime est en 🪙.
- Les chantiers SCI construits comptent comme des quêtes réussies.
- Réglages : 3 seuils par bâtiment (un par niveau dessiné), croissants ; « revenir aux
  valeurs d'origine » efface les surcharges.

## 5. La vie sur l'île

- **Jour et nuit à l'heure réelle** : la lumière change, les fenêtres s'allument le soir.
- **3 ou 4 habitants** low-poly qui marchent sur des chemins fixes (simple balancement,
  pas de squelette).
- **Des habitants qui parlent** de mes données : « Tu as vu *X* ? Tu lui as mis 5
  étoiles ! », « Plus que 3 000 € pour le chantier du port ! ».
- **Le maire** m'accueille au premier lancement : il explique les bâtiments, les deux
  monnaies et les quêtes, et me demande ma dotation de départ.
- **La mer ondule.** Pas de météo.
- **Récap « depuis ta dernière visite »** à l'ouverture : « +2 séries notées,
  +1 versement → +520 🪙 +20 🎟️ · Quête *Matelas 10k* : 68 % · Le Bar passe niveau 2 ! ».
- **Son** léger généré par le code (vagues, clic d'achat, jingle de niveau), **coupé
  par défaut**, bouton 🔊.

## 6. Interface

- **Vue isométrique** : glisser pour se déplacer, pincer (ou molette) pour zoomer,
  tap sur un bâtiment pour ouvrir son panneau, **rotation par pas de 90°** (⟲ ⟳).
- **Panneaux HTML** par-dessus la 3D (bas de l'écran sur téléphone, côté droit sur
  ordinateur). Pas d'intérieurs en 3D.
- Le village **ne modifie jamais** mes données : pour les changer, chaque panneau ouvre
  l'application concernée (Finance, Bourse, Series, Menu).
- Interface en français.

## 7. Technique

### Hébergement et accès

- Fichiers statiques sur **GitHub Pages**, sous `/Money-G/`. Aucun framework, aucun build.
- **Version réelle** derrière la garde de Home : même projet Supabase
  (`pyduueytagmzsdwtzltu`), double authentification exigée (`aal2`), retour vers
  `/Home/` sans session valide. `guard.js` et `config.js` sont **copiés** depuis les
  autres sites, comme le font Finance, Bourse et Menu.
- **Démo publique** avec `?demo` : données fictives, état gardé dans le navigateur
  (localStorage), bouton « Réinitialiser » et **curseur du temps** pour voir l'île
  évoluer sur plusieurs années en quelques secondes.
- Budget : **moins de 3 Mo** au total, chargement de quelques secondes en 4G.

### Rendu

- **Three.js** (r187) minifié en un seul module ES et **copié dans le repo**
  (`vendor/three/`), chargé par un `importmap`. Ni CDN, ni build.
- **Bâtiments construits par le code à partir de blocs** (murs, toits, étages,
  fenêtres) : le matériau est un changement de texture (textures générées par le code),
  le niveau ajoute des blocs. Presque aucun fichier à télécharger.
- Décor (arbres, rochers, ponton) en low-poly. Prévu au départ en modèles Kenney
  (CC0) ; généré par le code tant que le site de Kenney n'est pas accessible depuis
  l'environnement de développement, ce qui allège encore la page.
- Ombres et nombre de polygones calibrés pour le téléphone.

### Découpe du code

```
index.html              page unique, importmap
vendor/three/           Three.js minifié (licence MIT)
src/core/               cœur de règles PUR : ni Three.js, ni DOM, ni réseau
  reglages.js           tous les chiffres (seuils, prix, gains, matériaux)
  niveaux.js            niveau d'un bâtiment, progression vers le suivant
  economie.js           gains, soldes 🪙 / 🎟️, instantané de départ
  achats.js             matériaux disponibles, achat, journal
  possessions.js        voiture du garage, bilan du patrimoine
  voiture.js            conduite (voiture, moto, scooter, kart), circuit, chrono
  souterrain.js         circuit souterrain : tracé, course, loopings, sauts, fantôme
  salle.js              course entre amis : code, joueurs, hôte, messages vérifiés
  cartes.js             collection de cartes Pokémon (ajout, modification, valeur)
  quetes.js             paliers, quêtes libres (échéance, rythme), réussites et primes
  saisons.js            saison et Noël selon la date
  sci.js                chantiers SCI : déclaration, statut, acquisition
  phrases.js            ce que disent les habitants et le maire
  recap.js              « depuis ta dernière visite »
  village.js            état du village : création, lecture, validation
src/sources/            renvoient un INSTANTANÉ normalisé de mes données
  demo.js               données fictives + curseur du temps
  normaliser.js         calculs copiés (Finance, Bourse) et résumés Series / Menu
  supabase.js           lecture Supabase : user_data + series + cours
src/reseau/course.js    le fil entre amis : diffusion Supabase Realtime (ou onglets, `?course=local`)
src/etat/               où l'état du village est gardé
  local.js              localStorage (démo)
  supabase.js           user_data, app = 'village'
src/rendu/              Three.js : scène, île, caméra, bâtiments, déco, habitants, ciel, saisons
src/ui/                 HUD, panneaux, carte, son, pièce dessinée (icones.js)
tests/                  node --test, sur src/core et les calculs copiés
```

- **L'instantané** (forme commune aux sources réelle et démo) :

```js
{
  date: "2026-12-15",
  finance: {
    parEnveloppe: { livret, pea, pel, cto },   // soldes, intérêts compris
    total,                                     // somme des soldes
    entreesCumulees,                           // tout ce qui est entré dans les enveloppes
  },
  bourse: { positions: [{ ticker, nom, qte, pru, prix, veille }], valeur, investi },
  series: { vues, notees, liste: [...] },
  lieux: { total, parCategorie: { restaurant, bar, boite, ski, stade }, liste: [...] },
}
```

- **Le cœur de règles** prend l'instantané et l'état du village, et calcule niveaux,
  soldes, quêtes, récap et phrases des habitants. Le rendu ne fait qu'afficher.
- **Calculs copiés** : la formule de Finance (`computeYear` : intérêts mensuels ou
  crédités une fois l'an, rentrées affectées) et la valorisation de Bourse
  (quantité × cours, en euros) sont recopiées dans le village, avec un test sur un jeu
  d'exemple. **Aucun autre repo n'est modifié.**

### État du village (`user_data`, `app = 'village'`)

```js
{
  version: 1,
  depart: {                 // instantané de départ, fixé à la première ouverture
    date, entreesCumulees, seriesNotees, lieux,
  },
  dotation: { pieces: 1500, tickets: 200 },   // fixée une fois pour toutes
  journal: [                // tous les achats, jamais réécrits
    { quoi: "materiau", batiment: "maison", valeur: "pierre", prix: 1000, monnaie: "pieces", date },
  ],
  sci: [ /* projets (M3) */ ],
  quetes: [ /* quêtes libres (M3) */ ],
  seuils: { /* surcharges des réglages (M3) */ },
  derniereVisite: { /* instantané pour le récap (M4) */ },
  jeux: {                                          // records des mini-jeux
    jetski: { record: 1.3, sauts: 42, figures: 2 },
    circuit: { tour: 23.7, tours: 9, piste: 3 },   // meilleur tour (s), tours bouclés, version du tracé
    secret: { decouverte: true, tunnel: true },    // l'île secrète trouvée, le tunnel pris
    avion: { poses: 4, plusLong: 71.5 },           // atterrissages réussis, plus long vol posé (s)
  },
}
```

Le matériau actuel d'un bâtiment et la déco posée se **déduisent du journal**.

## 8. Jalons

1. **M1 — L'île de démo** : Three.js, l'île et ses emplacements, la caméra, le cœur de
   règles et ses tests, la source démo et le curseur du temps, **la Maison** (niveaux,
   matériaux, achats). Les autres emplacements affichent un panneau « bientôt ».
2. **M2 — Mes vraies données** : la garde Home, la source Supabase (Finance avec le
   calcul copié, Bourse, Series, Menu), l'état dans `user_data`, les quatre autres
   bâtiments et leurs panneaux.
   *Fait.* Notes : les cours viennent de la fonction `cours` de Bourse, sinon de
   `/Bourse/data/cours.json` ; un jeton expiré à l'ouverture renvoie vers Home (comme
   Finance), un jeton qui expire en cours de partie est renouvelé sur place ; si deux
   appareils enregistrent au même moment, le dernier l'emporte.
3. **M3 — Quêtes et SCI** : panneau de la mairie, paliers automatiques, quêtes libres,
   chantiers, réglages des seuils.
   *Fait.* Les parcelles SCI ont été déplacées au nord-est : derrière la mairie, la
   grande mairie du niveau 3 les cachait.
4. **M4 — La vie** : jour et nuit, habitants qui parlent, le maire, le récap, la déco,
   le son.
   *Fait.* Notes :
   - Jour et nuit à l'heure du téléphone ; `?heure=21` force une heure (pour voir la nuit).
   - 4 habitants + le maire devant la mairie ; la nuit, deux habitants rentrent chez eux.
     Toucher un habitant le fait parler ; de temps en temps, l'un d'eux parle tout seul.
   - Le maire fait la visite en 4 étapes puis demande la dotation ; « Revoir la visite du
     maire » depuis la mairie.
   - Récap à chaque ouverture (fenêtre), et en petit message quand on revient sur l'onglet.
     L'état garde un résumé de la visite précédente (`derniereVisite`).
   - Déco (bouton 🌸) : Port et nature en 🪙 (fleurs 50, bancs 100, lampadaires 150, voilier
     300, fontaine 400, phare 500) ; Fête en 🎟️ (fanions 20, lampions 50, feu de camp 80,
     kiosque 150). Chacune s'achète une fois, à un endroit fixe ; elle est inscrite au journal.
   - Son : vagues, clic, jingle (niveau, quête, déco). Coupé par défaut, bouton 🔇 / 🔊,
     choix retenu dans le navigateur.
   - Les enregistrements de l'état partent l'un après l'autre (aucun ancien état ne peut
     écraser un plus récent).

5. **Après M4** :
   - **Bilan du patrimoine** (mairie) : Livret + PEL (Finance), PEA + CTO à leur valeur de
     marché (Bourse ; une ligne sans cours compte pour son prix d'achat ; les versements de
     Finance seulement si Bourse est vide), voiture, biens SCI **acquis** à leur prix (crédit
     non déduit). Le même argent n'est jamais compté deux fois.
   - **Objectifs datés** : une quête libre peut avoir une échéance (`echeance: "AAAA-MM"`,
     fin de ce mois). La mairie montre le rythme à tenir par mois (mois en cours compris),
     l'avance ou le retard sur une progression régulière depuis la création, et un repère
     sur la jauge. Le maire en parle en priorité. Réussie avant la fin du mois : « dans les
     temps ».
   - **Saisons** selon la date (celle du curseur en démo) : printemps fleuri, été, automne
     roux avec feuilles au sol, hiver enneigé avec flocons ; **sapin de Noël** illuminé à
     côté de la mairie en décembre. `?saison=hiver|printemps|ete|automne|noel` force l'apparence.
   - **Cinéma** : la série la mieux notée passe sur l'écran en plein air ; le podium défile
     sur la marquise et fait les affiches. **Bar** : une ardoise devant annonce le dernier
     lieu ajouté dans Menu (le dernier de sa liste).
   - **Espace cartes Pokémon** (enclos à l'ouest de la Maison, emplacement `cartes`) : je
     saisis mes cartes (nom, numéro, valeur moyenne relevée à la main, quantité, type).
     Elles vivent dans l'état du village (`etat.cartes`, 500 au plus). Chacune des 12 plus
     précieuses fait venir dans l'enclos une **petite créature originale** (inventée pour le
     village, aucun personnage de la licence n'est dessiné), colorée selon son type et un
     peu plus grande si la carte vaut cher ; la toucher montre sa carte. La valeur de la
     collection est une ligne du bilan du patrimoine ; elle ne rapporte pas de 🪙.

6. **Intérieurs** — on entre dans les bâtiments, vue en maison de poupée.
   - **Lesquels** : Maison, Bourse, Cinéma, Bar, Mairie (la SCI plus tard). La cabane de la
     Maison a déjà son intérieur au niveau 0 ; les autres sont en plein air au niveau 0 et
     affichent « 🔒 Intérieur au niveau 1 ».
   - **Entrer** : bouton « 🚪 Entrer » en tête du panneau, ou **deux taps** sur le bâtiment.
     Une astuce l'explique dans le panneau jusqu'à la première visite ; le maire le dit dans
     sa visite. La caméra plonge vers la porte, court fondu au noir, la pièce apparaît.
   - **Vue** : plein écran, caméra plus basse ; glisser (ou ⟲ ⟳) fait tourner tout autour.
     Les murs du côté de la caméra se cachent tout seuls (normale du mur · direction de la
     caméra > 0,25).
   - **Sortir** : bouton « 🚪 Sortir », bouton retour du téléphone (une entrée d'historique
     est poussée en entrant) ou Échap. 📋 rouvre le panneau complet du bâtiment ; 🌸 est
     caché à l'intérieur ; en démo, le curseur du temps reste et la pièce suit en direct.
   - **Contenu** : les données deviennent des objets ; toucher un objet ouvre une petite
     **fiche**. Les **occupants** parlent quand on les touche (toi et le chat à la Maison,
     le courtier, le projectionniste, le barman, le maire).
   - **Grandit avec le niveau** ; les murs suivent le matériau acheté.
   - **Jour et nuit** : les vitres prennent la couleur du ciel, les lampes s'allument le
     soir. En décembre, un petit sapin à la Maison et une guirlande au Bar.
   - **Maison** : une **tirelire cochon** par enveloppe (Livret, PEA, PEL, CTO), de la couleur
     de l'enveloppe, plus grosse si elle est remplie (√ du solde rapporté à la plus pleine),
     grise si vide ; le cadre **Patrimoine** (total et barre des parts du bilan). Niveau 1 :
     salon et **garage** avec la voiture déclarée. Niveau 2 : **chambre** en mezzanine,
     escalier (le cadre monte au mur de la chambre). Niveau 3 : salon plus grand.
   - **Bourse** : un écran par ligne (vert en plus-value, rouge en moins-value, plus grand
     si la ligne pèse lourd ; 6, 9 puis 12 écrans selon le niveau, les plus grosses lignes
     d'abord), bandeau des cours qui défile, horloge à l'heure, bureau du courtier dont la
     façade affiche la valeur du portefeuille. **Cinéma** : fauteuils rouges en gradins (2 rangs de 4, puis 3 de 5,
     puis 4 de 6), l'écran passe la série la mieux notée, le podium en trois affiches au mur,
     le projecteur et son faisceau, le projectionniste. **Bar** : comptoir, tabourets et
     barman, carte de mes sorties avec une punaise par ville (8, 12 puis 16 villes, placées
     selon leurs coordonnées), une coupe par catégorie de lieu, ardoise du dernier lieu,
     tables (2, 3 puis 4). **Mairie** : tableau en liège des
     quêtes en cours avec leurs jauges (4, 6 puis 8 fiches), mur des médailles (une par
     réussite : or pour une quête libre, argent pour un palier, cuivre pour un chantier SCI),
     maquettes des trois parcelles SCI sur la table (libre, chantier, construite, acquise).
   - **Mobilier** (🛋️, boutique dans la pièce) : acheté une fois, posé à une place fixe,
     purement décoratif (journal, aucun effet sur les niveaux ni le patrimoine).
     Maison 🪙 : plante 200, tapis 300, canapé 600, bibliothèque 900, cheminée 1 500 (feu la
     nuit). Bourse 🪙 : plante 200, fontaine à eau 300, fauteuil cuir 600, aquarium 1 000,
     grand tableau 1 800. Mairie 🪙 : drapeaux 200, globe 400, portrait officiel 600, horloge
     comtoise 900, lustre 1 500. Cinéma 🎟️ : pop-corn 60, bonbons 80, fauteuils VIP 150,
     projecteur ancien 200, rideau rouge 300. Bar 🎟️ : plantes suspendues 50, fléchettes 60,
     juke-box 80, néon 120, billard 250.
   - **Son** (s'il est activé) : une ambiance par lieu ; les vagues se taisent à l'intérieur.
   - **Livraison par étapes** : 1. Maison et tout le système ✅ · 2. Bourse et Mairie ✅ ·
     3. Cinéma et Bar ✅ · 4. Mobilier et son.
   - **Code** : `core/interieurs.js` (accès, contenu de la Maison, phrases des occupants,
     pur et testé), `rendu/interieur.js` (scène à part, murs qui se cachent, lumière),
     `rendu/interieurs/commun.js` (pièce, fenêtres, lampes, tirelire, chat),
     `rendu/interieurs/maison.js`, `bourse.js`, `mairie.js`, `cinema.js`, `bar.js`.
   - **Double tap** : le premier tap ouvre le panneau, qui peut recouvrir le bâtiment ; un
     second tap au même endroit dans la foulée entre quand même.

7. **Jet ski** — balade libre autour de l'île, avec des petits sauts.
   - **Achat** : déco « Port et nature » 🚤 à 800 🪙, une fois. Il attend au bout du
     ponton, nez vers le large ; le toucher ouvre son panneau (« 🌊 Piloter », commandes,
     records), et la boutique 🌸 propose aussi « 🌊 Piloter » une fois qu'il est posé.
   - **Vue** : caméra en perspective derrière l'engin, qui suit les virages et monte un peu
     avec les sauts ; brume à la couleur de l'horizon ; un anneau d'eau prolonge la mer et
     quelques îlots à palmier meublent l'horizon. Le reste de l'interface est caché.
   - **Commandes** : comme la voiture, on accélère soi-même (**↑ ou Z** tenu au clavier) ;
     gaz lâchés, l'eau le freine (2,6 m/s²) jusqu'à l'arrêt. Au doigt, il avance seul.
     ↑ et Z ne font jamais sauter (avant, ils lançaient un saut puis une vrille qui faisait
     rater les tremplins). Téléphone : tenir le côté gauche ou droit de l'écran pour tourner,
     les deux à la fois pour freiner, bouton ⤴ pour sauter, bouton 🚀 à tenir pour le boost.
     Clavier : ← → (ou Q D), ↓ pour freiner, Espace pour sauter, Maj pour le boost, Échap
     pour rentrer.
   - **Boost** (commun avec la voiture, `gererBoost` dans `core/figures.js`) : tant qu'on
     le tient et que la jauge a de la réserve, +7 m/s et une accélération vive. La jauge se
     vide en 2,5 s et se recharge en 6 s ; vidée, il faut 15 % pour repartir. Le bouton 🚀
     se remplit comme une jauge ; au boost, gerbe d'eau en queue de coq et caméra plus large.
   - **Sauts** : petit saut au bouton (≈ 0,7 s) ; **bosses** orange flottantes (une droit
     devant le ponton, six à 27 m, trois à 36 m) qui font décoller d'autant plus haut qu'on
     va vite, si on les prend dans l'axe (par le côté, ce sont des obstacles). En l'air, ⤴
     lance une **vrille** : finie avant de toucher l'eau, « 🌀 Vrille ! » ; pas finie, plouf
     et on repart doucement.
   - **Limites** : on glisse le long de la plage, du ponton, de la barque et du voilier ; un
     mur invisible à 52 m ramène vers l'île ; la grande île du circuit et les piles du pont
     arrêtent aussi l'engin.
   - **Effets** : écume en V derrière, gerbe à pleine vitesse, éclaboussures à l'atterrissage,
     ombre ronde sous l'engin qui dit la hauteur, phare avant la nuit ; moteur dont la note
     suit la vitesse et plouf (si le son est activé).
   - **Prise en main** : le guidon se tourne et se redresse progressivement (pas de coups
     de guidon). Guidon lâché, si un tremplin est droit devant dans son axe (à moins de
     18 m), un **aimant** cale doucement l'engin sur son milieu. Des **flèches** sur les
     pentes montrent par où monter ; les tremplins sont plus larges (3,2 m, 5 m pour les
     grands). La caméra s'élargit avec la vitesse ; gerbe d'eau à l'arrière.
   - **Modèle** : coque arrondie au nez effilé et au fond en V, pont coloré, capot,
     pare-brise fumé, selle, guidon chromé, large bande de couleur et liseré blanc sur les
     flancs, bourrelet sombre, tapis noirs, tuyère et poignée arrière, rétroviseurs. Le
     **pilote** est fait pour l'engin : assis, penché sur le guidon, les mains sur les
     poignées, gilet de sauvetage orange, casque blanc à bandeau et visière fumée ; il se
     penche encore plus dans les virages.
   - **Méga-tremplins** : trois grands tremplins violets au large (à 37 m, drapeaux
     jaunes) envoient bien plus haut (près de 2 s en l'air). En l'air : ⤴ ajoute une
     **vrille** (une de plus à chaque appui), tenir un côté fait un **tonneau**, tenir les
     deux (ou ↓) un **salto**. Une figure commencée finit son tour ; si elle n'est pas finie
     en touchant l'eau, plouf. Le message dit les figures (« 🌀 Vrille + 🔄 Tonneau »).
   - **Records** : plus long saut, nombre de sauts et le plus de figures d'un coup, dans `etat.jeux.jetski`, enregistrés au
     retour au ponton. Ils ne rapportent **jamais** de 🪙 ni de 🎟️.
   - **Sortir** : « ⚓ Ponton », bouton retour du téléphone ou Échap (fondu au noir).
   - **Code** : `core/jetski.js` (pilotage pur et testé : vitesse, virage, houle, plage,
     obstacles, bosses, sauts, vrille, records), `rendu/jetski.js` (modèle, bosses, îlots,
     sillage, caméra), l'engin amarré dans `rendu/deco.js`.

8. **Monter une créature** — galoper dans le village, comme à cheval.
   - **Monter** : toucher une créature de l'enclos (sa carte s'affiche, « 🏇 touche-la
     encore pour monter »), puis la toucher encore pendant que la bulle est là ; ou le
     bouton « 🏇 Monter » d'une carte dans le panneau de l'enclos.
   - **Vue et commandes** : les mêmes que le jet ski (caméra derrière, brume, horizon).
     Elle prend le galop toute seule ; tenir un côté de l'écran pour tourner, les deux pour
     s'arrêter (à l'arrêt, elle tourne sur place), ⤴ pour sauter. Clavier : ← → ↓ Espace.
   - **Monture** : la créature de la carte, à taille de monture (les plus précieuses un peu
     plus grandes) ; toi assis sur son dos ; galop qui balance, poussière, lanterne le soir.
     Pendant la balade, elle n'est plus dans l'enclos.
   - **Obstacles** : chaque bâtiment par son **emprise mesurée** (boîte tournée comme lui,
     un peu rognée) ; arbres ; fontaine, kiosque, phare s'ils sont posés. Les bancs, le feu
     de camp et une parcelle vide se **sautent**. On reste sur l'île (la plage comprise).
     Si un mur est dans le dos, la caméra s'approche et monte pour voir par-dessus.
   - **Descendre** : « 🏠 Enclos », bouton retour ou Échap ; un petit mot dit la distance
     parcourue. Rien n'est enregistré : ni record, ni pièces.
   - **Code** : `core/monture.js` (galop, virages, sol, obstacles ronds et boîtes, recul de
     la caméra, pur et testé), `rendu/monture.js`, `construireHorizon` partagé avec le jet ski.

9. **Circuit et voiture** — conduire sa voiture du garage jusqu'à une seconde île.
   - **Accès** : depuis le garage (panneau de la Maison) ou le panneau 🏁 au bout du pont,
     « Rouler jusqu'au circuit » : **ma voiture** si elle est déclarée
     (`possessions.voiture`), et toujours la **moto**, le **scooter** et le **kart**,
     gratuits (rien à acheter, aucun 🪙). La voiture déclarée reste alors garée devant le
     garage (elle fait obstacle) et l'engin part 2,6 m plus loin sur la route. Le panneau
     🏁 dit les records (communs à tous les engins).
   - **Engins** (`ENGINS` dans `core/voiture.js`, testé dans `tests/engins.test.js`) : même
     conduite et mêmes commandes que la voiture, chacun avec son caractère, en
     multiplicateurs de la voiture :

     | Engin | Pointe | Virage | Accroche | Coût du drift | Sauts |
     |---|---|---|---|---|---|
     | Voiture | 132 km/h | ×1 | ×1 | ×1 | ×1 |
     | Moto | 148 km/h | ×1,05 | ×1,2 | ×1 | ×1,05 |
     | Scooter | 106 km/h | ×1,3 | ×1,35 | ×1 | ×0,9 |
     | Kart | 125 km/h | ×1,4 | ×0,6 (drifte tôt) | ×0,45 | ×0,72 |

     Les **deux-roues** se **penchent** dans les virages (jusqu'à 0,6 rad à fond, d'autant
     plus qu'on va vite, droits à l'arrêt et en l'air) et, au **boost** (Maj ou 🚀), lèvent
     la **roue avant** (`cabre`, de 0 à 1) ; ils sautent et font les figures comme la
     voiture. Le tremplin secret et la sortie rouge lancent tout le monde pareil (il faut
     pouvoir passer). Plouf ou parachute dans l'eau : on repart du garage avec le même
     engin. Chaque moteur a sa voix (`regimeVoiture`) : la moto aiguë, le scooter qui
     bourdonne, le kart sec.
   - **Modèles** (`rendu/engins.js`, même interface que la voiture) : une **moto sportive**
     orange n° 27, carénée (nez, bulle fumée, réservoir à bandeau blanc, selle biplace,
     coque arrière effilée), fourche inversée dorée qui braque, disques de frein, bras
     oscillant, amortisseur jaune, échappement relevé en titane, pilote couché sur le
     réservoir ; un **scooter rétro** vert d'eau et crème (tablier, plancher strié, coque
     arrière ronde, phare rond sur le guidon, rétroviseurs ronds, selle matelassée,
     porte-bagages chromé, écusson « MG »), pilote assise droite ; un **kart** jaune n° 8
     (châssis tubulaire rouge, nez, pontons, pare-chocs bleu, siège baquet, moteur à
     ailettes et échappement, gros pneus arrière, volant qui tourne avec les mains),
     pilote assis bas. Les pilotes sont posés par leurs articulations (combinaison, gants,
     bottes, casque verni avec visière et bande de couleur). Pas de marque réelle.
     Peinture **vernie** (`peintureVernie` : un vernis net qui reflète le ciel) sur tous
     les engins du garage, voiture comprise, qui gagne aussi des disques de frein. Le nez
     de la moto et sa coque arrière s'effilent vue de dessus ; le tablier du scooter est
     galbé, plus large en bas, bordé d'un jonc chromé.
   - **Pilotes vivants** : chaque pilote a un haut du corps qui pivote aux hanches et une
     tête qui pivote au cou. À deux-roues, il se couche plus que l'engin dans le virage,
     se ramasse à grande vitesse, se redresse en roue arrière et en l'air, et garde la tête
     droite ; en voiture et en kart, la force du virage le pousse vers l'extérieur. Partout,
     la tête regarde où l'on tourne. La voiture a désormais un **habitacle en bulle de verre
     fumé** (toit et montants couleur caisse, tableau de bord, volant) avec son pilote au
     casque blanc.
   - **Flou des roues** : de chaque côté de chaque roue, un disque aux cercles fondus
     (pneu, jante, moyeu) apparaît à partir de 40 km/h et masque presque la roue à fond.
   - **Géographie** (`core/geographie.js`, pure et testée) : les chemins du village sont
     **élargis** ; une **route goudronnée** part du garage vers un **pont en arc** de 26 m
     (trois paires de piles dans l'eau, garde-corps, lampadaires). Son arc est une cloche
     (`64·p³`, p = u(1−u), 2,1 m au milieu) : pente et courbure partent de zéro à chaque
     bout, donc ni marche, ni cassure, ni à-coup en arrivant de la route ; la voiture reste
     collée au tablier, même au boost. Près des bouts, trop bas pour passer dessous, le
     tablier arrête le jet ski. Il mène à la **longue
     île du circuit**, un ovale de 240 × 120 m couché le long de la diagonale nord-ouest.
     Une route d'accès tout droit rejoint la ligne droite du départ, 8 m avant la ligne.
   - **Piste** : un **ovale rapide de 510 m** et 8 m de large (points de passage lissés en
     courbe de Catmull-Rom, rééchantillonnés tous les 0,8 m) : une ligne droite de 120 m
     face au pont, de larges courbes à chaque bout (rayon 19 m au plus serré) et un retour
     par le bas à peine ondulé. Peu de virages : on reste à fond presque tout le tour.
     Goudron grainé, lignes blanches de bord, vibreurs rouge et blanc dans les virages,
     damier et grille de départ. Testé : jamais deux portions trop proches, aucun virage
     sous 4,5 m de rayon, la piste toujours à distance de la plage.
   - **Décor** (`core/decorCircuit.js`, pur et testé : rien sur la piste ni la route) :
     portique à feux « MONEY-G GRAND PRIX », tribune de 5 rangs pleine de spectateurs, tour
     de contrôle vitrée au drapeau à damier, panneaux, lampadaires, piles de pneus à
     l'extérieur des courbes serrées, environ 170 arbres, 44 fanions sur la plage. Tout ce qui a du
     volume est un obstacle.
   - **Conduite** : une **petite voiture de course** d'après le modèle du garage (citadine
     verte n° 3, berline bleue n° 5, sportive rouge n° 7 à aileron, les autres à becquet),
     façon jouet (`rendu/bolide.js`) : basse et large, **caisse aux courbes douces** (profils
     lissés, bords très arrondis), **habitacle couleur caisse avec de vraies vitres**
     (pare-brise, lunette, vitres latérales, montant central), **ailes évasées** au-dessus de
     grosses roues qui débordent (**pneus au flanc arrondi, jantes argent à cinq branches,
     étriers rouges**), bas de caisse, lame avant et diffuseur à ailettes noirs, bandes de
     course qui épousent le capot et le toit, numéro, lignes de portes, poignées, prise d'air,
     rétroviseurs sur pied, **calandre en nid d'abeille** cerclée de chrome, plaques
     « MONEY·G », phares ronds cerclés de chrome avec feux de jour, feux stop en bandeau dans
     un cadre noir, antenne, **deux échappements** d'où sortent les flammes du turbo.
     Retouche de décembre 2026 : caisse plus sombre vers le bas (couleurs de sommets, sans
     lumière en plus), **vitres teintées**, bandeau « MONEY · G » en haut du pare-brise et de
     la lunette, **jantes à la couleur du modèle** (blanches, anthracite, dorées) avec un
     rebord poli, deux ouïes sur le capot, une flèche blanche et un liseré de couleur sur les
     flancs, des sourcils lumineux au-dessus des phares, des **feux arrière à trois
     segments** avec feu de recul, reliés par un bandeau qui s'allume au freinage.
     Le **jet ski** : une vague de couleur et le logo « MG·JET » sur les flancs, un liston
     tout autour du pont, un pare-brise fumé galbé, un tableau de bord à deux cadrans qui
     s'éclairent la nuit, deux ouïes sur le capot, une selle bicolore à passepoil, des tapis
     antidérapants, des rétroviseurs sur tige et des ailerons arrière. L'**avion** (pas un
     modèle réel) : un fuselage lisse avec une bande bleu nuit et l'immatriculation
     « MG-01 », des **ailes profilées et effilées** à bouts rouges, un empennage effilé, une
     dérive arrondie frappée d'une étoile, une **hélice à pales vrillées** à bouts jaunes, un
     capot chromé avec ses échappements, une verrière cerclée de chrome. Peinture, vitres,
     chromes (et ceux du jet ski et de l'avion) **reflètent un petit ciel** préfiltré une
     seule fois (`rendu/reflets.js`, éteint la nuit) : du relief sans ombres ni effets
     coûteux. `tools/apercu-vehicules.html` montre les engins (outil de dev),
     caméra derrière qui suit en douceur (en l'air, elle monte moins vite : on voit la
     voiture s'envoler).
     **Décor léger partout** (aucune ombre portée ni post-traitement) : **écume** blanche
     qui respire autour de chaque île et îlot (`rendu/ecume.js`, un ruban par rivage qui suit
     les vagues), **nuages** low-poly instanciés qui dérivent au-dessus de l'archipel et
     prennent la couleur du soleil (`rendu/nuages.js`, 90 boules en un seul appel de dessin),
     **touffes et plaques d'herbe** sur le village et le circuit (`rendu/touffes.js`, même
     matériau que l'herbe, donc elles suivent les saisons), **secousse de caméra** brève à
     l'atterrissage d'un saut, au choc contre un talus (voiture) et au retour sur l'eau (jet ski),
     proportionnelle au temps passé en l'air.
     **Mer vivante** (`eauVivante` dans `rendu/ile.js`, tout dans le shader) : plus claire et
     turquoise près des plages des deux îles, plus profonde au large, reflet du ciel, et des
     **paillettes de soleil** qui scintillent et dérivent (éteintes la nuit). **Plage du
     village** (`rendu/plage.js`) : une dizaine de **palmiers** au tronc courbe penchés vers le
     large, des **parasols rayés** avec serviette (et parfois un ballon), un château de sable,
     des étoiles de mer, jamais sur le ponton, la route du pont, les rochers ou les décos ;
     des **mouettes** tournent au-dessus de l'île, battent des ailes puis planent (elles dorment
     la nuit). **Crête des talus du circuit** : une rangée de **drapeaux** de chaque côté,
     visibles depuis la piste, et du **public** debout sur les talus de la grande droite
     (instanciés : quelques appels de dessin).
   - **Conduite « fun », comme le jet ski** : on accélère soi-même, **↑ ou Z** au clavier ;
     au doigt (dernier geste tactile, ou écran tactile par défaut) elle avance toute seule,
     les deux moitiés de l'écran servant déjà à tourner. Accélérateur lâché : roue libre
     (−3 m/s²), accélération douce en approchant la pointe. Vitesse du sol : piste, route et
     **herbe** 22 m/s, soit 130 km/h (l'herbe ne ralentit plus) ; sable 17.
     **Boost 🚀** (Maj, ou bouton à tenir) : +8 m/s, soit 180 km/h. Sa jauge tient plus que
     celle du jet ski : **5 s pleine, recharge en 4 s**, vidée il faut 10 % pour repartir ; elle
     **ne se vide pas en l'air** (elle s'y recharge, gardée pour l'arrivée) ; une figure
     réussie la remplit de 35 % par figure. Flammes. Le boost (ou le turbo) fini, accélérateur
     tenu, **l'élan retombe lentement** (20 % de l'excès par seconde, 60 % lâché, 120 % dans
     le sable) : on garde longtemps la vitesse gagnée.
     Tenir un côté pour tourner : le volant suit le doigt **progressivement**, et elle
     tourne aussi vif à fond qu'à mi-vitesse (1,9 rad/s, comme le guidon du jet ski), sans
     aide qui recentre. Les deux côtés (ou ↓/S) freinent puis reculent.
   - **Drift** : le nez suit le volant (`cap`), la voiture va où elle va (`dir`) ; à vive
     allure la direction rattrape le nez avec retard (adhérence 5/s sur le goudron, moins
     dans l'herbe et le sable) : elle glisse dans les courbes, sans élargir la trajectoire,
     en perdant un peu de vitesse. Fumée blanche des pneus.
   - **Sauts et figures** : ⤴ (Espace) fait un petit saut (0,65 s) ; deux **tremplins** à
     deux pentes sur la longue ligne droite du départ (d'un côté de la piste : on peut passer à
     côté), dont le grand, violet, et la colline du fond ; chacun a assez de ligne
     droite derrière lui pour retomber sur la piste. Volant lâché face à un tremplin,
     l'aimant y cale la voiture. En l'air, les mêmes figures que le jet ski (règles
     communes dans `core/figures.js`) : ⤴ vrille, un côté tonneau, les deux salto ; braquer
     en montant ne lance rien. **Une figure réussie donne un turbo 🚀** (+6 m/s, 1,8 s par
     figure, 3,6 s au plus). Retomber, c'est **garder sa vitesse** : une figure pas finie
     (tolérance 0,3 tour) ne ralentit pas, elle ne donne simplement pas de turbo.
   - **Tremplins qu'on monte** (voiture et jet ski, `surTremplin` dans `core/figures.js`) :
     dans l'axe et lancé, on **roule sur la pente** et l'on **décolle de la crête**, de
     toute la hauteur du tremplin (plus au pied, comme avant) ; le nez suit la pente. Au
     pas, on passe la bosse sans décoller ; déjà dessus, on suit sa pente ; par le côté,
     c'est un mur. En l'air aussi, les tremplins sont **solides** (`tremplinEnLair`) : on
     retombe sur leur pente ou leur plateau, leur pente soulève, et arrivé par le côté bien
     plus bas qu'eux (un petit saut juste avant), ils font mur : on ne les traverse jamais.
     **Jamais de téléportation** : on ne monte que par le pied (entré par un côté, même
     près d'un coin, c'est un mur) ; quitter un tremplin par son bord, c'est **tomber**
     (`tomber`, évènement `chute`), pas se retrouver d'un coup au sol ; le tremplin de
     sortie pris à contresens se monte comme un autre ; le dos à pic du tremplin secret
     repousse en arrière. **Réception dans une pente qui descend** (`gainPente`) : comme en
     skate, la chute se change en vitesse (jusqu'à +5 m/s) et la bulle dit « 🎯 Pile dans
     la pente » (+50 points). La physique avance en **petits pas fixes** (`enSousPas`, au
     plus 1/120 s) : un saut a la même hauteur à 20, 60 ou 144 images par seconde, et un
     appui (saut) ne compte qu'une fois. Vérifié par `tests/rampes.test.js` et des essais
     au hasard (6 000 approches : aucune traversée, aucune marche brusque sur un tremplin,
     sauf un cas rare au pied du talus pour le tremplin de sortie).
     Trois tremplins sur la grande droite du départ (un petit après la ligne, de quoi
     enchaîner un combo).
     Habillage : flancs de couleur bordés de rails blancs, piste antidérapante sombre aux
     chevrons jaunes, bande de danger jaune et noire et barre chromée à la lèvre.
   - **Points** : chaque saut réussi avec figure rapporte des points (vrille 100, tonneau
     150, salto 200 par tour, plus 60 par seconde en l'air), multipliés par le combo (×1,5
     au deuxième, ×2 au troisième…). Ils jaillissent en grand au milieu de l'écran
     (« +390 », le combo, « 🏆 Record » de la balade) ; ce ne sont que des points de jeu,
     jamais des 🪙 ni des 🎟️.
   - **Combos** : des figures réussies enchaînées sans rester plus de 3,5 s au sol
     (« 🔥 Combo ×3 ») ; chaque figure du combo allonge le turbo (+25 %, jusqu'à ×2) ; une
     figure ratée remet à zéro, un saut sans figure ne casse rien. Une **réception propre**
     après 0,7 s en l'air remplit la jauge de boost de 15 %. Le jet ski, retombé proprement,
     garde presque toute sa vitesse (toute, avec une figure).
   - **Sensations** : au décollage, le champ de la caméra s'ouvre d'un coup puis revient ;
     en l'air, elle recule jusqu'à 1,6 m pour montrer tout le saut. La caisse est sur des
     **ressorts** : elle s'écrase à la réception (d'autant plus que le saut était long),
     rebondit, et se secoue aux changements de pente ; en l'air, les roues **pendent** sous
     la caisse. **Traces de pneus** sur le goudron en dérapage et au freinage fort
     (`rendu/vitesse.js`, 260 bandes réutilisées). **Lignes de vent** autour de l'écran à
     fond, au boost et au turbo (voiture, jet ski, avion). Sons (si activés) : moteur de la
     voiture qui monte dans les tours et s'emballe en l'air, souffle au décollage, « boum »
     sourd à la réception, deux notes de plus en plus aiguës à chaque combo, **vent** qui
     souffle en l'air (et en parachute, en avion), **crissement** des pneus en dérapage.
     En l'air, des **traînées** (rouges aux feux de la voiture, d'embruns à la tuyère du jet
     ski) dessinent la figure ; le pilote du jet ski se soulève de la selle et se tend en
     arrière pendant une figure. **Réception ratée** : la voiture tangue et roule un
     instant, gerbe d'étincelles, secousse plus forte (elle garde sa vitesse). Flammes
     **bleues au boost**, orange au turbo.
   - **Arène de talus** (`BERME` dans `core/geographie.js`) : des deux côtés, 0,6 m après
     le bord, un talus de 3,4 m : une face de 2,6 m qui se redresse (béton clair qui
     s'éclaircit en montant, frise de panneaux turquoise et crème), une crête de 0,4 m rouge et blanche, un dos d'herbe de 1,2 m ; effacé
     à la jonction de la route d'accès. Le sol monte vraiment (`hauteurSol`) : la pesanteur
     tire vers le bas de la pente (vitesse et direction, pas le nez), grimper coûte de la
     vitesse. Volant lâché ou tourné vers la piste, le nez se remet le long du talus : on
     **glisse** dessus et la pente ramène sur la piste ; étincelles quand on frotte haut et
     vite. La **crête retient comme un mur** : on perd la vitesse vers l'extérieur, on garde
     celle le long du talus. **Quarter-pipe** : monté vite (un coup de volant vers le talus,
     puis lâcher), tout en haut de la face on **s'envole à la verticale** au-dessus de la
     crête (jusqu'à 11,5 m/s vers le haut : environ 7 m au-dessus de la piste, 0,6 à 0,8 s
     en l'air ; avec le boost, 10 m et 1,4 s) : 55 % de la vitesse vers l'extérieur part en
     hauteur, on garde celle le long du talus, on peut placer une figure et l'on retombe sur
     la face. En l'air contre la crête, on garde sa vitesse vers le haut : on monte le long
     du mur. Foncer droit dessus à fond, ou avec le boost, reste l'éjection.
     **Du milieu de l'ovale**, on remonte le dos et l'on redescend
     sur la piste (pas d'envol en plongeant vers la piste).
   - **Relief** (`RELIEF` dans `core/geographie.js`) : les **deux grandes courbes sont
     relevées** (bord extérieur à 1,7 m, un peu en cuvette, entrée progressive sur 16
     points) : la pente tire vers l'intérieur et aide à tenir la courbe à fond. Une
     **colline** de 1,5 m sur la ligne droite du fond, avant le tremplin rouge, fait
     décoller à fond (≈ 0,8 s en l'air, une vrille passe : turbo). Le relief est continu le
     long de la piste (abscisse interpolée, pas de marches) ; la voiture décolle quand le
     sol se dérobe plus vite que la pesanteur, pas sur les ondulations. La caisse se couche
     avec le dévers. Elle remplace le petit tremplin de cette ligne droite.
   - **Siège éjectable 🪂** (bouton à gauche du saut, ou **E**) : à tout moment, au sol
     comme en l'air, on s'éjecte et l'on plane où l'on veut, pour aller là où aucun saut ne
     mène. Grisé une fois sous la voile.
   - **Éjection en parachute** (`core/parachute.js`) : franchir la crête vers l'extérieur
     éjecte aussi le pilote, mais seulement en fonçant dessus à plus de **120 km/h vers
     l'extérieur** (presque de face à fond, ou avec le boost) : un simple coup de volant
     vers le talus donne un envol, pas une éjection (longer le talus n'éjecte jamais) ;
     ailleurs la crête retient. Le **tremplin rouge
     de sortie**, au bord de la piste au bout de la ligne droite du fond (le milieu reste
     libre) : pris dans le sens de la course, il dévie de 0,35 rad vers la mer et envoie toujours par-dessus la crête, très haut. Le pilote monte à environ
     45 m (on voit les trois îles), la voile s'ouvre au sommet, puis on descend à 2,8 m/s en
     avançant à 7 m/s : gauche/droite pour tourner, les deux (ou ↓) pour planer (1,4 m/s),
     ⤴ replie la voile 1,5 s pour piquer. La voiture vide continue sa course en tonneaux.
     **Posé sur une île**, la voiture réapparaît à côté ; **dans l'eau**, plouf et retour en
     voiture devant le garage. Le tour en cours est perdu, le meilleur reste. Caméra
     derrière et au-dessus du pilote, le regard plongeant.
   - **Limites** : elle ne va pas dans l'eau et longe les talus, les obstacles **et le
     rivage** au lieu d'y rester collée (face à la mer, le nez pivote vers la terre la plus
     proche). Presque arrêtée, accélérateur tenu, elle pivote un peu sur place : jamais
     bloquée face à un talus. En l'air, un sol qui monte plus vite qu'elle (un talus de
     virage relevé) la soulève : jamais à travers ; on se pose en retombant.
     Phares la nuit, poussière hors de la route. Le soleil suit l'engin pendant une balade :
     les ombres restent nettes loin du village.
   - **Chrono** : la piste est coupée en 6 portes ; un tour compte en repassant la ligne
     après toutes les portes dans l'ordre, dans un sens ou dans l'autre. Couper ne compte
     pas. L'écran dit la vitesse, le tour en cours et le meilleur. Un tour prend environ 24 s. Pendant la conduite le brouillard est repoussé (80 à 240 m)
     pour voir loin devant.
   - **Île secrète** (`SECRET` et `ileSecrete()` dans `core/geographie.js`, rendu
     `rendu/ileSecrete.js`) : une petite île ovale (92 × 60 m) derrière l'île du circuit,
     côté large, **visible mais sans pont** ; le jet ski n'y va pas.
     - **L'aller**, depuis le circuit, à pleine vitesse : juste après la colline, le talus
       extérieur de la ligne droite du fond s'ouvre en **entonnoir** (de l'indice 248 à la
       brèche, 262 ; une pile de pneus rouges en marque le début). On quitte la piste en
       douceur sans lâcher l'accélérateur ; la terre (sol `terre`, aussi rapide que
       l'herbe) converge vers le **tremplin secret** en planches, au bord de l'eau :
       **6 m de large, 3,6 m de haut**. On le **monte** (la voiture suit sa pente, il
       accepte une arrivée jusqu'à 60° de biais et remet dans l'axe) et l'on **décolle de
       la lèvre**, de toute sa hauteur, d'autant plus loin qu'on va vite (vitesse verticale
       0,46 × la vitesse). **À fond (120 km/h), on atteint l'île** ; avec le boost, loin
       dedans ; vers 110 km/h, la plage ; plus lent, plouf. En l'air on survole la mer ;
       **retomber dans l'eau** : plouf, retour au garage (records, jauge, meilleur tour et
       secrets gardés).
     - **Sur l'île** : on roule librement. Un **aérodrome** (piste goudronnée de 66 m,
       hangar à voûte rouge, tour de contrôle, manche à air), un **volcan éteint** (11 m,
       cratère ; ses pentes freinent et font redescendre) et, à son pied, une **falaise et
       sa cascade** (eau qui défile, bassin) ; des palmiers.
     - **Le retour** : derrière la cascade, un **tunnel sous la mer**. On y entre en roulant
       dedans ; instantané (fondu au noir), on ressort lancé (≥ 9 m/s) dans l'entonnoir,
       tourné vers la piste. Il ressort par une **porte dans un rocher** côté aval du
       tremplin, près de la plage, fermée
       (planches et ferrures) tant qu'on n'a pas pris le tunnel depuis la cascade ; ensuite
       elle est ouverte et marche dans les deux sens.
     - **Découverte** : poser les roues sur l'herbe de l'île (par le saut, le tunnel, ou en
       parachute : la voiture réapparaît à côté) annonce « 🗺️ Île secrète découverte ! ».
       Elle est enregistrée au retour, avec le tunnel, dans `etat.jeux.secret`
       (`{ decouverte, tunnel }`, jamais oubliés) ; le journal le dit. Le panneau du
       circuit donne un indice tant qu'on ne l'a pas trouvée.
     - **Le hangar** est ouvert vers la piste (seuls ses trois murs arrêtent) : y entrer en
       voiture range la voiture et fait prendre l'**avion** (s'il est acheté ; sinon, un
       message dit où l'acheter).
   - **Records** : meilleur tour et tours bouclés, dans `etat.jeux.circuit`, enregistrés au
     retour au garage, avec la version du tracé (`piste`) : un meilleur tour fait sur un
     ancien tracé est oublié, les tours bouclés restent. Jamais de 🪙 ni de 🎟️.
   - **Code** : `core/geographie.js`, `core/decorCircuit.js` (décor et tremplins),
     `core/figures.js` (sauts, figures, aimant, communs au jet ski), `core/voiture.js`
     (conduite, drift, talus, boost, sauts, obstacles, chrono), `core/parachute.js` (vol), `rendu/circuit.js` (île, piste, décor, pont),
     `rendu/voiture.js` (conduite de tous les engins, caméra, effets), `rendu/bolide.js` (la voiture), `rendu/engins.js` (moto, scooter, kart), `rendu/parachute.js` (parachutiste).

10. **Avion** — voler au-dessus des îles depuis l'aérodrome de l'île secrète.
   - **Achat** : à la boutique de déco (Port et nature), **3 000 🪙**, une fois. Il
     n'apparaît qu'une fois l'île secrète découverte (`requis: "secret"` dans `DECOS` ;
     `offreDeco(…, ouvert)` le cache sinon, et l'achat est refusé). Garé dans le hangar, le
     nez vers la piste ; le toucher ouvre sa fiche (records, commandes, ✈️ Piloter).
   - **Partir** : « ✈️ Piloter » (boutique ou fiche) met au **seuil de la piste** après un
     fondu ; ou bien entrer **en voiture dans le hangar**.
   - **Look** : petit monoplan à hélice rouge et blanc, aile basse, verrière, **pilote
     casqué**, train fixe ; **feux de navigation** la nuit (rouge à gauche, vert à droite,
     blanc à la queue, flash qui clignote). Pas un modèle réel.
   - **Commandes d'arcade** (mêmes zones que les autres engins) : il **avance tout seul** ;
     un côté = virer (il s'incline tout seul) ; **⤴ tenu = monter** ; les deux côtés =
     descendre ; 🚀/Maj = boost ; lâché, il se remet à plat. Clavier ← → ↑ (ou Espace) ↓ Maj.
   - **Décollage** : il accélère seul sur la piste ; ⤴ le lève dès 90 km/h, sinon il se lève
     tout seul au bout de la piste, puis monte 1,5 s quoi qu'il arrive.
   - **Atterrissage** libre, sur la piste ou de l'herbe plate (pente < 15 %), en douceur
     (moins de 4,5 m/s vers le bas, pas trop penché). Arrivé **bas, avant le seuil et dans
     l'axe** (±10 m, ±30°, sous 14 m), une **aide** l'aligne, règle la descente pour toucher
     au premier tiers et arrondit près du sol. Posé : il ralentit et s'arrête (au bord de
     l'eau il s'arrête sur la plage, le nez tourné vers la terre) ; ⤴ pour repartir.
   - **Crash** : le relief (le volcan, les talus), un **bâtiment** (boîtes, ou ronds assez
     gros : phare, fontaine, kiosque ; les **arbres ne comptent pas**), l'**eau**, ou un
     toucher trop dur → **éjection en parachute** (le même que la voiture), puis fin du
     vol : l'avion retourne au hangar, on revient au village. **Siège éjectable 🪂** (ou
     **E**) en vol : même fin, mais l'avion vide plane en piquant jusqu'au sol (ou coule
     dans la mer) pendant qu'on descend sous la voile.
   - **Limites** : au-delà de **60 m** des îles, il fait demi-tour tout seul ; **plafond
     60 m**. Brouillard repoussé (140 à 420 m).
   - **Records** : atterrissages réussis et plus long vol posé, dans `etat.jeux.avion`,
     enregistrés au retour. Jamais de 🪙 ni de 🎟️. Son : un ronronnement grave battu par
     l'hélice, qui suit la vitesse.
   - **Code** : `core/avion.js` (vol pur et testé), `core/geographie.js` (`hangarSecret`,
     `departAvion`, `versPisteAvion`, `distanceTerre`), `rendu/avion.js` (modèle, caméra,
     fumée, traînées), `ui/son.js` (`moteurAvion`).

11. **Circuit souterrain** — une course sous l'île du circuit.
   - **Entrée** : un **trou** au milieu de l'ovale, un vrai puits (parois sombres cerclées
     de néon), dans une clairière, entouré d'une **clôture néon** (obstacle pour tous les
     engins) et signalé de loin par un **faisceau cyan**. On n'y entre **que du ciel** :
     éjecté 🪂 au-dessus, la voile est **aspirée** à moins de 15 m (sous 30 m), descend
     dans le puits et l'on arrive en bas **avec l'engin qu'on conduisait**.
   - **Tracé** : celui du prototype du joueur, **réduit à 44 %** : un sprint de **2,3 km**
     (environ 1 min 15 à fond), piste de 22 m bordée de vibreurs, au-dessus du vide, et
     **de hauts murs relevés tout le long** (8 m de pente qui monte à 3,5 m, puis 4 m de mur
     droit coiffé de néon) : on y glisse (frôlé, il ne freine presque pas ; pris de face,
     si), on ne passe jamais par-dessus et on n'en décolle pas. **On ne tombe qu'en ratant
     un saut** ; arrivé un peu à côté de la piste au bout d'un saut, le mur rattrape. **Deux loopings** (dans la ligne droite du départ et juste avant l'arrivée), sur
     rails : on entre côté gauche, on ressort décalé à droite, on ne tombe jamais.
     **Quatre sauts** au-dessus du vide : un tremplin rayé de 66 m catapulte la voiture
     pour qu'elle se pose 10 m après le vide à 90 km/h. Un tremplin n'est **jamais un
     trou** : arrivé de travers ou trop lent, la lèvre renvoie dans l'axe de la piste (un
     peu de biais gardé) à 86 km/h au moins ; en l'air, on se pose sur la rampe dès qu'on
     la croise par au-dessus. Au-dessus du vide, volant lâché, le nez suit doucement la
     piste (pour retomber dessus). Au sommet du 1er et du 3e saut, un **cerceau rose**
     remplit le boost. Le 2e et le 4e passent dans un **tube géant** translucide (comme
     dans le prototype) : son fond suit la trajectoire du saut, on y roule sur la paroi,
     sur rails ; un côté tenu fait **tourner autour du tube** (lâché, on redescend au
     fond), un tour complet recharge le boost comme un salto ; sur la fin, le tube remet à
     l'endroit et l'on ressort dans l'axe. Puis un **pont**, des **bosses** douces (on n'en décolle
     pas, finies bien avant le premier tremplin), une **route ondulée** après le 2e saut
     (quatre longues vagues de 60 m, 1,1 m de creux à crête : on les sent, on n'en décolle
     jamais),
     **accélérateurs** à chevrons, flèches au sol, portiques, feux de départ, arche à damier.
   - **Décor des coins vides** (léger : pas de lumière en plus, des matériaux qui brillent
     seuls) : après le 1er saut, un **tunnel d'arches néon** où court une vague de lumière,
     et des **panneaux holographiques** qui grésillent ; sur la route ondulée, une barre
     violette au sommet de chaque vague et des **drones** qui balaient la piste de leur
     projecteur ; dans la grande ligne droite, des **flèches qui courent sur les murs**
     (pour inviter à y monter) et des **cascades de lumière** qui tombent dans le vide ;
     au loin, une **grosse planète à anneau** et sa lune, toujours à la même place dans le
     ciel (`rendu/decorSouterrain.js`).
   - **Le plafond : sous la mer.** À 200 m au-dessus de la piste, la **surface de la mer
     vue d'en dessous** (claire, plus vive juste au-dessus de soi, des reflets qui
     ondulent), une coupole bleutée qui plonge dans le noir du vide à l'horizon, des
     **rayons de soleil** qui descendent. On y voit **le dessous de nos îles**, à leur
     vraie place et agrandies ×4 : masses de roche moussue qui pendent, stalactites,
     liseré de sable ; l'île du circuit est juste au-dessus du départ, le village droit
     devant, l'île secrète à côté. Du dessous de l'île du circuit descend **le puits**
     (un tube de lumière, des anneaux qui tombent) par où l'on est arrivé. Des bancs de
     poissons tournent sous la surface ; les piliers de roche montent du vide jusqu'à
     elle ; la planète se lève sur l'horizon néon (`rendu/plafondSouterrain.js`).
   - **Conduite** : la même pour tous les engins (108 km/h, 140 au boost, 148 sur un
     accélérateur) ; ↑/Z accélère, un côté tourne, les deux freinent (et font déraper à
     haute vitesse) ; 🚀 marche aussi en l'air. **En l'air**, les côtés ne tournent qu'à
     peine (viser la réception) et **⤴ = un salto** par appui (rien sur Z ou ↑) ; **au sol, ⤴
     (ou Espace) fait un saut** (3,2 m de haut, 1,4 s en l'air, sans salto possible pour ne
     pas donner de boost gratuit ; un saut sur la lèvre d'un tremplin n'empêche pas la
     catapulte, et un saut bas au pied d'un looping y entre quand même) : posé
     roues en bas, il **recharge le boost** et donne un petit coup d'accélérateur ; posé
     au milieu, on perd de l'élan (sans casse). Tombé dans le vide (un saut raté de côté) : on **repart du dernier point de passage** (chaque plateforme, tous
     les 100 m, toujours avant l'élan d'un saut).
   - **Seul** : en arrivant en bas, on choisit l'engin et le mode. **⏱ Contre-la-montre** :
     contre le **fantôme** de son meilleur temps (une pose tous les 1/10 s), gardé dans le
     navigateur (`localStorage`, `money-g:souterrain`). **💥 Bagarre** : contre **3 robots**
     (Gaston, Ginette, Bobby, chacun son engin), armes en jeu. Les robots changent de voie,
     vont chercher les caisses, tirent après un petit temps et restent dans la course
     (ils lèvent le pied loin devant, poussent le boost loin derrière). Rien dans l'état du
     village, jamais de 🪙 ni de 🎟️.
   - **Armes** (Bagarre, et entre amis si l'hôte les laisse) : des **caisses militaires**
     kaki en rangées de 4 sur toute la largeur, à 7 endroits (départ, après chaque
     réception, après le pont). Chaque voiture a les siennes : une caisse prise disparaît
     3 s de l'écran de qui l'a prise, et un robot devant ne nous la vole pas. Une arme à la
     fois, tirée au sort selon la place (devant : surtout blindage et nitro ; derrière :
     surtout bazooka et sniper ; le premier n'a jamais le sniper, le dernier jamais le
     blindage). Bouton rouge à gauche du saut, **E / F** ou **clic gauche** sur ordinateur.
     À la souris, cliquer ne fait plus tourner (et les flèches ◀ ▶ disparaissent) : on
     tourne au clavier.
     - 💥 **Bazooka** : une roquette file le long de la piste (60 m/s de plus que soi,
       3 s) et glisse un peu vers la voiture juste devant.
     - 🎯 **Sniper** (mis de côté pour l'instant : trop dur, il ne sort plus des caisses ;
       son code reste) : un 1er appui ouvre la **lunette** (vue zoomée depuis le capot,
       tout noir autour) pour **2,5 s** ; la voiture passe en **pilote auto** (plein gaz,
       au milieu de la piste). La **souris**, ←/→ (ou ◀ ▶) tournent la mire ; elle devient **rouge** et
       nomme la voiture quand il y en a une dedans (à 220 m au plus, 2,4 m de marge ; sortie
       de la mire depuis moins de 0,3 s, elle compte encore). Un 2e appui tire ; le temps
       écoulé tire tout seul ; mire dans le vide : raté. Touché pendant la visée : elle
       s'arrête, on garde le sniper. Un trait blanc montre le coup. Les robots, eux,
       tirent aussitôt sur la voiture juste devant (en tête : juste derrière).
     - 💣 **Grenade** : lancée en cloche devant ; le souffle (8 m) touche et **pousse sur le
       côté**, jusque dans le vide parfois.
     - 🧨 **Dynamite** : posée derrière, s'arme en 0,6 s, reste 25 s.
     - 🛡️ **Blindage** : une coque d'acier bleutée, 8 s ; elle arrête tout (clignote avant
       de s'éteindre).
     - 🔥 **Nitro ×3** : trois coups d'accélérateur.
     **Touché** : la voiture part en **vrille 1,2 s**, plus de commandes, perd sa vitesse et
     repart sur place. Rien ne touche dans un looping, un tube ou une fois arrivé.
   - **Fin de course** : on peut **rejouer**, **changer d'engin** et passer à l'autre mode
     (en Bagarre, le classement se complète à mesure que les robots arrivent). Entre amis,
     « Engin pour la revanche ».
   - **Entre amis** (démo seulement) : le drapeau 🏁 de la barre du haut (à côté des
     soldes) ou « 🏁 Course entre amis », en tête du panneau du circuit, descend directement en bas. En salle d'attente, **🔗 Partager** donne le lien
     `?demo&salle=CODE` : il mène droit à la course, code rempli (le maire accueille au
     retour si c'est la première visite). Pseudo (12 signes), engin, puis **créer** (un code de
     **4 lettres**) ou **rejoindre**. **6 joueurs** au plus ; le premier arrivé est l'hôte
     et donne le départ (3, 2, 1) ; s'il part, le suivant prend la main. Places sur la
     grille et couleurs (cyan, rose, vert, orange) dans l'ordre d'arrivée. **On se
     cogne** (chocs de billard, on peut pousser l'autre dans le vide) : chacun règle son
     propre bolide contre la position des autres, prolongée à leur vitesse. Classement en
     direct (🏁 2/6), résultats à l'arrivée, **revanche** par l'hôte. Armes **en jeu par
     défaut** : en salle d'attente, l'hôte peut les couper (« 💥 Armes : oui » / « 🕊️ Armes :
     non »).
   - **Réseau** : de simples messages diffusés (`broadcast` de **Supabase Realtime**, clé
     publique) sur le canal `money-g-course-CODE` ; **rien n'est écrit en base**. On ne
     partage que le **pseudo, l'engin et la position** (8 fois par seconde en course, 2 en
     salle d'attente), et les **tirs** : chaque client rejoue le tir reçu (« tir ») ; seul le
     touché décide qu'il est touché (il ne règle que sa voiture et ses robots) et efface le
     tir partout (« boum »). Tout message reçu est vérifié (`lireMessage`). Pour essayer sur une
     machine : `?demo&course=local` relie les onglets (BroadcastChannel).
   - **Code** : `core/souterrain.js` (tracé, physique, chocs, classement, fantôme ; testé),
     `core/armes.js` (caisses, armes, tirs, robots ; testé), `rendu/combat.js` (caisses,
     tirs, explosions), `core/salle.js` (salle ; testé), `reseau/course.js`, `rendu/souterrain.js` (caverne,
     bolides, adversaires, caméra), le puits dans `rendu/circuit.js`.

## Le relais jet ski

La course souterraine se court en deux manches. La ligne d'arrivée de la voiture
(2,3 km) devient le **portail du relais** : un grand arc d'eau lumineuse « 🌊 RELAIS
JET SKI ». En le traversant, chaque bolide se transforme en jet ski, dans une bulle
d'eau et une gerbe d'embruns. Le chrono continue, et la jauge de boost se remplit.
Suit le **canal** (973 m, une trentaine de secondes) : une eau bleu néon qui coule,
des rives d'écume, une **cascade** au-dessus du vide (rampe de toboggan, cerceau),
des **vagues qui roulent**, un **tube d'eau** géant, des **geysers**, le **méga-saut**
final, puis la vraie ligne d'arrivée. Sur l'eau, ça
glisse un peu plus (adhérence 5,5 au lieu de 8). Le jet ski danse sur les vaguelettes
et lève le nez à fond.

Tout le monde enchaîne : robots, fantôme, amis en ligne. C'est la même piste,
prolongée (le premier point ajouté est celui que la courbe prolongeait déjà : la
partie voiture n'a pas bougé). Chacun passe en jet ski quand il atteint le relais.
Deux rangées de caisses d'armes flottent dans le canal. Les records repartent de zéro
(nouvelle clé `money-g:souterrain-2`). L'arrivée, le relais et le tube de sortie
comptent désormais sur toute la largeur, murs relevés compris : avant, passer la
ligne sur un mur ne comptait pas. Code : `PISTE.relais`, les sauts
`eau: true` (`core/souterrain.js`) ; jet ski, éclat et embruns dans
`rendu/souterrain.js`.

### Le canal vivant

Tout ce qui bouge dans le canal suit le **chrono de la course** (`e.temps`) : tous les
joueurs partent ensemble, donc chacun voit les mêmes vagues et les mêmes geysers, sans
rien envoyer de plus sur le réseau.

- **Vagues qui roulent** (104 m, entre la cascade et le tube d'eau) : des crêtes de
  1,9 m tous les 34 m, qui avancent à 8 m/s et s'effacent vers les rives
  (`vague(s, lat, t)`). `hauteurPiste(s, lat, t)` les ajoute au sol ; sans `t`, la
  piste reste plate (le décor). Passer une crête au-dessus de 15 m/s lance en l'air
  (7,5 m/s à pleine hauteur, environ 1 s de vol, assez pour un salto) et rend 12 % de
  boost. À l'écran, une nappe maillée soulevée à chaque image par la même formule,
  dont les crêtes s'éclaircissent.
- **Geysers** (3, après le tube d'eau) : 3 s de cycle, 1,1 s de jet, décalés d'une
  seconde (`jet(g, t)`). Pendant le jet, passer dessus lance à 15 m/s (8 m de haut,
  2 s de vol : un double salto) et rend 20 % de boost. Pendant ce vol, une vitre
  invisible retient au-dessus des murs : on ne sort pas du canal en braquant. Le
  disque bouillonne plus fort 0,6 s avant le jet.
- **Méga-saut** final : rampe de 14 m, vide de 72 m, sommet à 26 m, plus de 3 s de
  vol, cerceau doré. La caméra prend du recul et passe sur le côté. Seul ou contre les
  robots, un léger ralenti (×0,5) au sommet ; le chrono compte le temps de jeu, il n'y
  gagne rien. Entre amis, pas de ralenti. Le filet du bout de saut est plus large. La
  piste est prolongée d'un point (celui que la courbe prolongeait) pour avoir la
  place : les records repartent de zéro (`money-g:souterrain-3`).
- **Passage secret** de la cascade : à droite de la rampe, deux piliers de roche et un
  rideau d'eau, avec une lueur dorée derrière. Passer entre les piliers (voie 5,6 à
  10) donne, à la lèvre, 15 m/s de montée et 41 m/s d'élan qui dure un peu une fois
  posé : environ 1 s de gagnée. Toucher un pilier fait vriller (0,8 s).

Au passage, la position sur la piste (`surPiste`) est devenue continue entre deux
échantillons. Avant, décalé sur un tremplin dans un virage, le sol faisait de
petites marches, et l'on « décollait » sans vol tous les 5 m.

## Trois manches : voiture, jet ski, avion

La course souterraine s'allonge : la piste fait 4,8 km, et ses points ajoutés
prolongent la courbe sans toucher aux anciens segments.

- **Jet ski, 45 s.** Le canal gagne une seconde série de vagues, puis un **slalom** :
  5 portes de deux bouées, en alternance à gauche et à droite. Passer une porte rend
  8 % de boost. Une bouée fait rebondir et coûte 20 % de vitesse, une fois par bouée.
- **Saut de transformation.** Une rampe de 16 m au-dessus du vide (on ne retombe
  plus), avec au sommet un **anneau de feu** : en le passant, le jet ski devient
  avion, boost plein (`transformer`).
- **Vol guidé** (`piloter`). L'avion avance seul à 40 m/s (52 m/s avec le boost)
  dans un couloir invisible qui suit la courbe de la piste : 16 m de chaque côté,
  9 m au-dessus et au-dessous d'un axe (`hauteurVol(s)`). Cet axe plonge au ras de la
  grille du fond, remonte, puis monte vers le volcan. Les commandes :
  - un côté pour virer ; lâché, le nez suit le couloir ;
  - ⤴ ou Espace tenu pour monter, ↓ pour descendre ; lâché, l'avion revient dans l'axe.

  Les parois font rebondir : on ne tombe jamais. 10 **anneaux dorés** donnent le
  boost plein et un élan. À l'écran, des coins néon tous les 60 m dessinent le couloir.
- **La cheminée verticale** (repère figé des îles vues d'en dessous,
  `core/dessous.js`). Au bout du couloir (`PISTE.entree`), l'avion se cabre et monte
  seul, nez en l'air, le long d'une colonne de lave de 5 m de rayon (`grimper`), en
  8 s environ. ← → le font tourner autour du puits pour éviter 6 corniches de roche :
  en toucher une fait vriller et ralentit. 3 anneaux dorés donnent un élan. La caméra
  regarde vers le haut, le disque du jour grandit.
- **L'arrivée : la sortie du cratère.** Le temps s'arrête en haut de la cheminée.
  Sans carte de fin ni coupure : un éclair de soleil (`relayer(…, { eclair: true })`,
  140 ms) et l'avion **jaillit du cratère** de l'île secrète, déjà en vol
  (`sortieCratere`, `nouvelAvion({ vol: true })`). On garde les commandes. Les records
  repartent de zéro (`money-g:souterrain-4`).
- **Le vol libre après la course.** On vole tant qu'on veut au-dessus des îles.
  - Entre amis, chacun voit les avions des autres sortis du volcan, à leur couleur,
    avec leur nom, sans collision (positions « pos » avec `ile`, 8 par seconde).
  - Les tirs restent actifs (`core/combatVol.js`) : un missile toutes les 5 s (F, clic
    gauche ou bouton rouge), et les mitrailleuses qui tirent seules sur l'avion dans
    le nez (90 m, cône de 8°). Un missile à 4 m, ou 0,7 s dans la ligne de tir,
    **abat** : on s'éjecte, l'avion vide pique. Messages `tirvol` et `boumvol`.
  - Crash, éjection ou atterrissage en parachute : on **repart de la piste de
    décollage** (`relancerVol`), sans quitter la partie. Seul « 🏠 Village » la quitte.
  - Un petit classement repliable, en haut à droite, se complète à mesure que les
    autres sortent. En Bagarre, les robots pas encore arrivés reçoivent un temps
    estimé (`tempsRestant`) et disparaissent. On y choisit l'engin de la revanche.
  - **Revanche** : seul l'hôte a le bouton. Il annonce « Revanche dans 5… » à tous
    (message `revanche`), puis tout le monde redescend au départ (le seul fondu) et le
    compte à rebours démarre. Les autres peuvent continuer de voler jusque-là. Seul,
    on est son propre hôte : « Rejouer » ou changer de mode.
  - Venu par un lien de course (sans village), on vole aussi au-dessus de l'île de
    démo.
- **Armes de l'avion** (Bagarre, ou entre amis avec armes ; `armerAvions`). Les armes
  du sol restent au sol.
  - Un **missile non guidé** à l'infini : le premier 2 s après la transformation,
    puis un toutes les 5 s. Il est tiré au bouton rouge, avec E ou au clic gauche. Il
    file à +55 m/s dans le couloir et touche à 3,5 m.
  - Des **mitrailleuses** qui tirent seules sur l'avion juste devant, dans l'axe
    (90 m, ±4 m). Rester 0,7 s dans la ligne de tir fait vriller. Elles tirent 3 s de
    rafale au plus, puis refroidissent 5 s.

  Chacun ne compte que les coups reçus par ses propres avions ; le drapeau `tire`
  part avec la position. Les robots changent d'altitude et tirent aussi.

## Qualité d'image

Sur **ordinateur** (souris et grand écran) : l'image est calculée plus fine que l'écran
(1,5× sur un écran ordinaire, 2× au plus), les ombres sont deux fois plus fines et
adoucies, les textures restent nettes vues de biais (filtrage anisotrope au maximum),
et au circuit souterrain les bolides portent leur ombre sur la piste. Si les images par
seconde passent sous ~40, la finesse redescend toute seule, d'un cran à la fois (jamais
sous celle de l'écran). Sur **téléphone**, rien ne change. `?qualite=haute` ou
`?qualite=normale` force l'un ou l'autre (`rendu/qualite.js`).

## Lumière, ciel et mer (graphismes généraux)

- **Tone mapping « Neutral »** (Khronos PBR Neutral, exposition 1,08) : les hautes
  lumières se tassent au lieu de brûler, les couleurs restent franches. La nuit,
  l'exposition monte (jusqu'à 1,4) et l'herbe se grise un peu : clair de lune bleuté
  plutôt que vert fluo.
- **Dôme de ciel** en balade (`rendu/dome.js`) : dégradé zénith → horizon, halo et
  disque du soleil, 420 étoiles la nuit. Son horizon donne la couleur du brouillard :
  plus de ligne entre la mer et le ciel.
- **Mer** : au loin (vue rasante), elle reflète le ciel ; les paillettes se rassemblent
  en un chemin de lumière vers le soleil.
- **Herbe nuancée** (`rendu/nuances.js`) : de grandes taches plus claires, plus sombres
  ou dorées, calculées dans le shader (ni texture ni maillage en plus).
- **Nuages** lisses et plus ronds (7 boules au lieu de 5).
Tout reste léger : pas d'ombres en plus, pas de post-traitement.

## Mes musiques

Le bouton **🎵** ouvre « Mes musiques ». On y colle un **lien YouTube** (vidéo ou
playlist : youtu.be, youtube.com, music.youtube.com) ou on choisit des **fichiers audio**
de l'appareil. La liste (liens, fichiers, titres) reste **sur l'appareil**, dans le
navigateur (IndexedDB) : rien ne part vers Supabase, et le jeu ne livre aucune musique.
YouTube n'est contacté qu'au premier lien lancé, avec son **lecteur officiel**
(youtube-nocookie). Sa vidéo reste **visible** dans une petite fenêtre de 220 × 200 px
(règle de YouTube : pas de son sans lecteur visible) : ↔ la change de coin, ✕ arrête la
musique. Lecture enchaînée, ⏮ ⏯ ⏭, 🔀 mélange, volume. En conduisant : **🎵 ⏭** en haut
à droite, et au clavier **N** (suivante) et **M** (pause). Les fichiers ont aussi les
touches de l'écran verrouillé (Media Session). Les mix YouTube automatiques (`list=RD…`)
ne se lisent pas hors de YouTube : seule la vidéo est gardée. Code : `core/playlist.js`
(liste, liens ; testé), `ui/musique.js`, `ui/youtube.js`.

## 9. Hors v1

La colonne « Achats » de Finance, les films, un avatar en 3ᵉ personne, la météo, une version en fichier unique pour un artefact Claude, le placement
libre des bâtiments.
