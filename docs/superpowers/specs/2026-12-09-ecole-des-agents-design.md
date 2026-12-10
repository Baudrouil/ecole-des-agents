# L'École des agents : conception

Date : 2026-12-09. Auteur : Baudrouil (cahier des charges) + Claude (conception). Statut : **à valider avant tout code**.

## 1. Intention

L'élève (Terminale, spécialités NSI et maths) veut l'impression d'avoir un vrai prof particulier devant lui, pas un chat avec un prompt de prof. Il choisit une matière au départ, le prof de cette matière arrive, et chaque prof est différent (personnalité, méthode, façon de parler).

Priorités, dans l'ordre : 1) apprendre vraiment, 2) tenir dans la durée, 3) le décor. Ce qui lui manque le plus avec Claude aujourd'hui : être suivi et poussé dans la durée. La mémoire et le suivi passent donc avant le décor.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Une séance de maths de 30 minutes où le prof mène : diagnostic, explication courte, pratique, retour sur les erreurs, bilan.
- Ensuite : mémoire (erreurs, niveau par chapitre, rappels espacés), puis ses vrais cours, puis tableau, autres profs, décor et voix.
- Objectifs mesurables plutôt que conseils vagues.

**Non-objectifs (maintenant)**
- Pixel art, niveaux, défis, voix, 3D, exécution de Python, autres matières que les maths. Tout ça vient après l'étape 1.
- Hébergement en ligne, iPhone, comptes utilisateurs.

**Anti-objectifs (ce qui serait un échec même si ça marche)**
- Un prof qui valide pour faire plaisir ou qui donne la réponse tout de suite.
- Une semaine perdue sur le décor pendant que le bac blanc approche.
- Un prof qui se trompe en maths sans qu'on puisse le signaler.
- Sur-ingénierie : une chose qui marche vaut mieux que dix à moitié faites.

## 3. Contraintes

- Budget zéro : abonnement Claude Code uniquement, aucune clé API (on la retire de l'environnement, comme le Tribunal).
- Tourne sur le Mac de l'élève seulement (serveur en `127.0.0.1`).
- Délai : épreuves de spécialité probablement en mars 2027 (à confirmer), donc environ 3 mois. L'étape 1 doit marcher en quelques jours.
- Un appel `claude -p` sans outil ne peut ni lire un PDF ni exécuter du code (reporté aux étapes 3 et 4-5).
- Node 22.18+, Claude Code installé et connecté.

## 4. Approches envisagées

| | Description | Compromis |
|---|---|---|
| A | Univers complet dès le départ : classe en pixel art, plusieurs profs, tableau | Le plus beau, mais risque de décor avant efficacité |
| B | Appli web sobre (chat + tableau), sans pixel art | Simple, mais l'impression « j'ai un prof » est faible |
| **C (choisie)** | Même stack que le Tribunal et le Bureau, **un seul prof (maths) d'abord**, décor en dernier | Valide la méthode avant d'investir ; cohérent avec ses autres projets |

Choix retenu : C. Raison : un prof bien fait vaut mieux que dix moyens.

## 5. Décisions prises par l'élève

- Stack : Node, Vite, React, zustand, WebSocket, un appel `claude -p` par tour (repris du Tribunal).
- Ordre : 1) le prof mène la séance, 2) mémoire, 3) vrais cours, 4) tableau, 5) autres profs (NSI, anglais), 6) décor et voix.
- Voix : synthèse vocale gratuite du navigateur, en dernier.
- Ton des profs : honnêtes, ils ne valident jamais pour faire plaisir.
- Maths : diagnostic chapitre par chapitre, sans points gratuits, programme officiel de Terminale spécialité.
- Plateforme : Mac seulement.
- Il a répondu « comme tu veux » ou « choisis toi » aux autres questions (voir §6).

## 6. Décisions prises par Claude (à corriger si besoin)

- **Dossier** : `~/ecole-des-agents`, dépôt Git, branche `feat/etape-1-seance-maths`.
- **Modèle** : le plus puissant disponible pour les maths (fiabilité), configurable par la variable `ECOLE_MODEL` ; Sonnet par défaut pour les autres matières plus tard.
- **Saisie des maths** : clavier avec notation simple (`x^2`, `sqrt(x)`, `a/b`), aperçu en direct rendu en formules (KaTeX) ; le prof privilégie les questions à réponse courte quand c'est possible.
- **Formules (KaTeX) dans l'étape 1**, pas à l'étape 4 : sans elles, une séance de maths est illisible.
- **Rythme** : séances d'environ 30 minutes ; rappels espacés à 1, 3, 7 puis 14 jours, ajustables.
- **Programme** : récupéré depuis Eduscol (programme officiel) pour fixer la liste des chapitres.
- **Profs inventés** : Mme Aubry (maths, socratique et exigeante), M. Kessler (NSI, rigoureux façon École 42), Ms. Harlow (anglais, ne parle qu'en anglais). Seule Mme Aubry est construite à l'étape 1.
- **Dates des bacs blancs inconnues** : on suppose maths en premier ; si le bac blanc NSI arrive avant que le prof de maths serve vraiment, on avance NSI.
- Sur le 20/20 au bac blanc NSI : réponse honnête donnée quand on construira ce prof, avec le format réel de l'épreuve.

## 7. Architecture de l'étape 1

**Base** : copie allégée du Tribunal des agents (`server/claude.ts`, sécurité du serveur : 127.0.0.1, vérification de l'origine, WebSocket, CSP). On enlève tout le procès.

**Principe central** : le serveur mène la séance, pas le modèle. Chaque message de l'élève déclenche un appel `claude -p` sans mémoire (`--no-session-persistence`, `--tools ""`). Le serveur reconstruit à chaque fois le prompt : personnalité du prof, règles de méthode, étape de séance, historique récent, message de l'élève. L'étape est une machine à états :

```
accueil → diagnostic → explication courte → pratique → retour sur erreurs → bilan
```

Le prof choisit le contenu mais ne peut ni sauter une étape ni parler longtemps sans poser une question ou donner un exercice.

```
ecole-des-agents/
├─ teachers/maths.md           personnalité + règles de méthode de Mme Aubry
├─ content/maths-terminale.md  chapitres officiels (étape 3 : ses cours)
├─ server/
│  ├─ claude.ts                repris du Tribunal
│  ├─ session.ts               machine à états + construction du prompt
│  └─ index.ts                 HTTP + WebSocket sécurisés
├─ shared/protocol.ts          messages navigateur ↔ serveur
├─ src/                        choix de matière, chat + formules (KaTeX), minuteur, « terminer la séance »
└─ data/maths/sessions/        un fichier par séance (prêt pour l'étape 2)
```

**Diagnostic** : 2 questions par chapitre, à la volée, sur les 2-3 premières séances (pas de test géant). Arrêt sur un chapitre après deux échecs, marqué fragile. Premier chapitre choisi selon le poids au bac.

**Fin de séance** : un dernier appel produit un récap lisible et un fichier de séance avec les erreurs brutes ; l'étape 2 s'y branchera sans rien refaire.

**Vérification des maths** : consigne au prof de vérifier ses calculs, et un bouton « je pense que c'est faux » qui relance une vérification. Plus tard, sympy pour vérifier automatiquement.

**Réponse en continu (streaming)** : à tester au prototype pour réduire l'attente perçue (un processus `claude` par tour = quelques secondes).

## 8. Plan par étapes et critères de réussite

1. **Séance de maths qui marche** (cible : première semaine). Réussite : une séance de 30 minutes, et l'élève peut dire ce qu'il a appris.
2. **Mémoire** : appel « secrétaire » au JSON strict après chaque séance ; carnet d'erreurs, profil par chapitre, rappels. Réussite : à la séance suivante, le prof revient de lui-même sur une erreur de la précédente.
3. **Ses cours** : extraction de texte des PDF côté serveur, injection des passages pertinents. Réussite : le prof cite ses cours.
4. **Tableau** : formules et courbes étape par étape ; Python exécuté dans le navigateur (Pyodide) pour tracer et vérifier.
5. **Autres profs** : NSI (à avancer si le bac blanc approche), puis anglais, avec leurs personnalités propres.
6. **Décor et voix** : pixel art « carré et futuriste » façon École 42, niveaux, défis, voix.

## 9. Laissé au builder

- Le détail du format des messages du protocole et des fichiers de séance.
- Le nombre exact de tours d'historique gardés dans le prompt (résumé au-delà).
- L'interface précise de l'écran de séance (sobre, lisible).
- Le choix de la bibliothèque KaTeX et la gestion de la notation simple vers LaTeX.
