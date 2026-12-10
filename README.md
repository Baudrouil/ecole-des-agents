# L'École des agents

Une classe de profs particuliers IA, un prof par matière. Tu choisis la matière, le prof entre dans la salle (pixel art), fait le point sur ce que tu as raté, te pose des questions, te laisse chercher, corrige en expliquant pourquoi, puis fait un bilan. À la séance suivante, il revient de lui-même sur tes erreurs.

Même univers que le [Bureau des agents](../bureau-des-agents) et le [Tribunal des agents](../tribunal-des-agents) : chaque prof est un vrai appel à Claude Code, avec ton abonnement (aucune clé API, aucun service payant).

## Lancer

```bash
npm install
npm start      # construit, lance le serveur et ouvre http://localhost:4850
```

Il faut Node 22.18+ et Claude Code connecté. « Voir un exemple de tableau » (page d'accueil) montre tout le tableau gratuitement, sans appeler de prof.

## Les trois profs

| Prof | Matière | Personnalité |
|---|---|---|
| **Mme Aubry** | Maths, Terminale spécialité | Socratique et exigeante. Ne te laisse pas avancer sans avoir compris. Utilise Python pour rendre les maths concrètes. |
| **M. Kessler** | NSI, Terminale spécialité | Rigoureux, façon École 42. Lit ton code, ne donne pas la solution, te fait tracer l'exécution. Entraînement à l'épreuve pratique. |
| **Ms. Harlow** | Anglais tech et business | Ne parle qu'en anglais, à ton niveau. Pitches, entretiens, emails. Reformule tes fautes. |

Leur personnalité est dans [teachers/](teachers/) (un fichier texte par prof, modifiable), ton profil d'élève dans `teachers/_eleve.local.md` (à créer en copiant le modèle [teachers/_eleve.md](teachers/_eleve.md) : il reste sur ton ordinateur), les programmes dans [content/](content/).

## Comment se passe une séance

`accueil → diagnostic → explication → pratique → retour sur erreurs → bilan`

C'est **le serveur** qui mène la séance (phases autorisées, temps, carnet d'erreurs), pas le modèle : le prof choisit le contenu mais ne peut ni sauter une étape ni faire un cours magistral. Objectif : 30 minutes (`ECOLE_SEANCE_MIN`).

- **Aucun point gratuit** : le diagnostic teste ton vrai niveau, 2 questions par chapitre, et il s'arrête après 2 échecs. Un chapitre n'est « solide » qu'après au moins 3 réponses.
- **Tu cherches d'abord** : indice, indice plus précis, puis la réponse avec le pourquoi.
- **⚑ « Je pense que c'est faux »** : le prof refait son raisonnement de zéro sans se défendre.

## La mémoire (dossier `data/<matière>/`)

- `profile.json` : niveau par chapitre, taux de réussite par notion, XP, série de jours.
- `errors.json` : le carnet d'erreurs, rappelées à **1, 3, 7, 14 puis 30 jours** (répétition espacée). Une erreur revue avec succès monte d'un palier, une erreur ratée repart au début.
- `cards.json` : cartes de révision (boîtes de Leitner), proposées par les profs au tableau.
- `sessions/` : une séance = un fichier (échanges, événements, bilan). Une séance non finie se reprend.

L'onglet **Suivi** montre tout : niveau par chapitre, erreurs à revoir, séances par semaine, notions, historique, défis du jour.

## Tes vrais cours (dossier `cours/<matière>/` ou onglet « Mes cours »)

Dépose tes PDF (avec du texte sélectionnable), notes `.md`/`.txt` et annales. Le serveur en extrait le texte, retrouve à chaque question les passages les plus pertinents (classement BM25) et les donne au prof, qui doit les citer (« cours : fichier, p. N »). Seuls ces quelques passages sont envoyés à Claude, jamais tout le dossier. Sans cours, le prof s'appuie sur le programme officiel de Terminale.

## Le tableau

Le prof écrit au tableau des blocs que tu vois à côté de la discussion : formules (KaTeX), courbes de fonctions, tableaux de variations, arbres (probabilités, ABR), graphes, piles/files/tris pas à pas, tables, vocabulaire, cartes de révision, chronomètre, et **code Python et SQL que tu peux modifier et exécuter**.

Le code s'exécute sur ton Mac seulement quand tu cliques sur « Exécuter » : Python isolé (`-I`), dossier temporaire, 8 secondes maximum, et sur macOS un bac à sable qui interdit le réseau et l'écriture hors du dossier temporaire.

## Niveaux, défis, voix

- XP pour les bonnes réponses, les rappels d'erreurs réussis et les séances terminées ; niveaux (Recrue → Légende), série de jours, 3 défis par jour.
- **Voix** (bouton « Voix ») : le prof lit ses réponses avec la synthèse vocale gratuite du navigateur (en anglais pour Ms. Harlow). **Dictée** (bouton micro) : selon le navigateur, l'audio peut passer par les serveurs du navigateur.

## Variables

`PORT` (4850), `ECOLE_MODEL` (modèle de tous les profs), `ECOLE_MODEL_MATHS` / `ECOLE_MODEL_NSI` / `ECOLE_MODEL_ANGLAIS`, `ECOLE_SEANCE_MIN` (30), `ECOLE_DATA` et `ECOLE_COURS` (dossiers).
Par défaut : le modèle `opus` pour les maths (fiabilité des calculs), `sonnet` pour les autres.

## Sécurité

Le serveur n'écoute que sur `127.0.0.1` et refuse toute page qui ne vient pas de l'école (origine vérifiée pour le WebSocket et les routes POST) : un site web ne peut ni lancer une séance, ni exécuter du code, ni déposer un fichier. Chaque prof est un appel `claude -p --restricted --tools ""` : aucun outil, il ne voit que ce que le serveur lui donne.

## Limites connues

- Un LLM peut se tromper en maths : le prof vérifie ses calculs et tu as le bouton ⚑, mais reste critique. Une vérification automatique (sympy) est une piste.
- Les PDF scannés (images sans texte) ne sont pas lisibles.
- La dictée dépend du navigateur (Chrome ou Safari).
- Mac seulement pour l'instant (serveur local).

## Développer

```bash
npm run dev      # serveur (4850) + Vite (5176) avec rechargement à chaud
npm run check    # types
npm test         # moteur : mémoire, rappels espacés, cours, exécution, notation maths
node scripts/essai.ts maths "ma réponse"   # une vraie séance en ligne de commande, dans un dossier de données temporaire
```

## Licence

Licence MIT (voir [LICENSE](LICENSE)). Un projet de [Baudrouil](https://github.com/Baudrouil).
