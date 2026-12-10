# L'École des agents

**Ton prof particulier IA t'attend. Il te fait chercher, corrige en expliquant pourquoi, et se souvient de ce que tu as raté.**

L'École des agents, c'est une classe en pixel art avec un prof par matière : maths, NSI et anglais, pour le lycée. Tu choisis la matière,
le prof entre dans la salle, fait le point sur ton niveau, te pose des questions, te laisse chercher, puis fait un bilan. À la séance
suivante, il revient de lui-même sur tes erreurs. Chaque prof est un vrai appel à Claude Code, sur ton ordinateur, avec ton abonnement.

![Une séance de maths : Mme Aubry trace la courbe au tableau et demande pourquoi la dérivée s'annule au minimum](docs/ecole-seance.jpg)

Gratuit et open source. Aucune clé API, aucun service payant en plus de ton abonnement Claude.

---

## L'installer en 2 minutes (sans savoir coder)

1. Il te faut [Claude Code](https://claude.com/claude-code), installé et connecté à ton compte.
2. Ouvre Claude Code et colle cette phrase :

   ```
   Installe et lance l'École des agents : https://github.com/Baudrouil/ecole-des-agents
   ```

3. Claude Code télécharge l'école, l'installe et la lance. Elle s'ouvre dans ton navigateur, sur http://localhost:4850.

Les fois suivantes, dis simplement à Claude Code « Relance l'École des agents ».

> **Pour Claude Code** (si on t'a donné ce lien) :
> 1. Vérifie que Node.js 22.18 ou plus récent est installé (`node -v`). Sinon, propose à la personne de l'installer depuis https://nodejs.org (version LTS).
> 2. `git clone https://github.com/Baudrouil/ecole-des-agents.git` dans le dossier de son choix (par défaut : son dossier personnel), puis `cd ecole-des-agents` et `npm install`.
> 3. Lance `npm start` **en arrière-plan** : c'est un petit serveur qui doit rester allumé. Il ouvre le navigateur tout seul sur http://localhost:4850.
> 4. Dis à la personne que l'école est prête, qu'elle tourne tant que la commande tourne, et propose-lui de remplir son profil d'élève (voir « Présente-toi aux profs »).

### À la main, si tu préfères

```bash
git clone https://github.com/Baudrouil/ecole-des-agents.git
cd ecole-des-agents
npm install
npm start
```

Il te faut [Node.js](https://nodejs.org) 22.18 ou plus récent. Pour arrêter l'école : `Ctrl + C` dans le terminal.

## Présente-toi aux profs

Copie le modèle [teachers/_eleve.md](teachers/_eleve.md) en `teachers/_eleve.local.md`, et remplis-le : ton prénom (ligne `PRÉNOM : …`),
ton projet, ce que tu sais déjà faire, tes points faibles. Les profs le lisent avant chaque séance. Ce fichier reste sur ton ordinateur :
il n'est jamais publié.

Pour voir à quoi ressemble une séance sans rien dépenser, clique sur **« Voir un exemple de tableau »** sur la page d'accueil.

![La classe : choisis ta matière, le prof arrive](docs/ecole-accueil.jpg)

## Les trois profs

| Prof | Matière | Personnalité |
|---|---|---|
| **Mme Aubry** | Maths, Terminale spécialité | Socratique et exigeante. Ne te laisse pas avancer sans avoir compris. Utilise Python pour rendre les maths concrètes. |
| **M. Kessler** | NSI, Terminale spécialité | Rigoureux, façon École 42. Lit ton code, ne donne pas la solution, te fait tracer l'exécution. Entraînement à l'épreuve pratique. |
| **Ms. Harlow** | Anglais tech et business | Ne parle qu'en anglais, à ton niveau. Pitches, entretiens, emails. Reformule tes fautes. |

Leur personnalité est dans [teachers/](teachers/) (un fichier texte par prof, que tu peux modifier), les programmes dans [content/](content/).

## Comment se passe une séance

`Accueil → Diagnostic → Explication → Pratique → Retour sur erreurs → Bilan`

C'est **le serveur** qui mène la séance (étapes autorisées, temps, carnet d'erreurs), pas le modèle : le prof choisit le contenu, mais il
ne peut ni sauter une étape ni faire un cours magistral. Une séance dure environ 30 minutes (`ECOLE_SEANCE_MIN`).

- **Aucun point gratuit** : le diagnostic teste ton vrai niveau, 2 questions par chapitre, et s'arrête après 2 échecs. Un chapitre n'est
  « solide » qu'après au moins 3 réponses.
- **Tu cherches d'abord** : un indice, puis un indice plus précis, puis seulement la réponse, avec le pourquoi.
- **⚑ « Je pense que c'est faux »** : le prof refait son raisonnement de zéro, sans se défendre.

## Le tableau

Le prof écrit au tableau, à côté de la discussion : formules, courbes de fonctions, tableaux de variations, arbres (probabilités, arbres
binaires), graphes, piles, files et tris pas à pas, tables, vocabulaire, cartes de révision, chronomètre, et **du code Python et SQL
que tu peux modifier et exécuter**.

![Le tableau : du code Python à modifier et exécuter, et un tri par sélection pas à pas](docs/ecole-tableau.jpg)

Le code s'exécute sur ton ordinateur seulement quand tu cliques sur « Exécuter » : Python isolé (`-I`), dans un dossier temporaire,
8 secondes maximum. Sur macOS, un bac à sable interdit en plus le réseau et l'écriture hors du dossier temporaire.

## La mémoire

Tout est gardé dans le dossier `data/<matière>/`, sur ton ordinateur :

- `profile.json` : ton niveau par chapitre, ton taux de réussite par notion, tes XP, ta série de jours.
- `errors.json` : le carnet d'erreurs, rappelées à **1, 3, 7, 14 puis 30 jours** (répétition espacée). Une erreur revue avec succès
  monte d'un palier, une erreur ratée repart au début.
- `cards.json` : les cartes de révision (boîtes de Leitner), proposées par les profs au tableau.
- `sessions/` : une séance = un fichier (échanges, événements, bilan). Une séance non finie se reprend.

L'onglet **Suivi** montre tout : niveau par chapitre, erreurs à revoir, séances par semaine, notions, historique, défis du jour.

## Tes vrais cours

Dépose tes PDF (avec du texte sélectionnable), tes notes `.md` ou `.txt` et tes annales dans `cours/<matière>/`, ou dans l'onglet
« Mes cours ». À chaque question, le serveur retrouve les passages les plus utiles (classement BM25) et les donne au prof, qui doit les
citer (« cours : fichier, p. N »). Seuls ces quelques passages sont envoyés à Claude, jamais tout le dossier. Sans cours, le prof
s'appuie sur le programme officiel de Terminale.

## Niveaux, défis, voix

- Des XP pour les bonnes réponses, les erreurs revues avec succès et les séances terminées. Des niveaux (de Recrue à Légende), une série
  de jours, 3 défis par jour.
- **Voix** (bouton « Voix ») : le prof lit ses réponses avec la synthèse vocale gratuite du navigateur (en anglais pour Ms. Harlow).
- **Dictée** (bouton micro) : selon le navigateur, l'audio peut passer par les serveurs du navigateur.

## Ce qui se passe sur ton ordinateur

- **Tout reste chez toi.** L'école n'écoute que sur ton ordinateur (`127.0.0.1`) et refuse toute page qui ne vient pas d'elle : un site
  web ne peut ni lancer une séance, ni exécuter du code, ni déposer un fichier.
- **Chaque prof est un appel à Claude Code sans aucun outil** (`claude -p --restricted --tools ""`) : il ne voit que ce que le serveur
  lui donne.
- **Ça consomme ton abonnement Claude.** Par défaut, les maths utilisent le modèle `opus` (pour la fiabilité des calculs), les autres
  matières `sonnet`.

## Limites connues

- Une IA peut se tromper en maths : le prof vérifie ses calculs et tu as le bouton ⚑, mais reste critique.
- Les PDF scannés (des images sans texte) ne sont pas lisibles.
- La dictée dépend du navigateur (Chrome ou Safari).
- Testé sur Mac seulement pour l'instant.

## Sous le capot

- **`server/session.ts`** : la séance, étape par étape, et la construction de ce que le prof lit à chaque tour.
- **`server/index.ts`** : HTTP et WebSocket, uniquement sur 127.0.0.1, origine vérifiée.
- **`src/engine/`** : la classe en pixel art, dessinée en code. **`src/ui/`** : l'interface (React) et les blocs du tableau.

Variables : `PORT` (4850), `ECOLE_MODEL` (le modèle de tous les profs), `ECOLE_MODEL_MATHS`, `ECOLE_MODEL_NSI`, `ECOLE_MODEL_ANGLAIS`,
`ECOLE_SEANCE_MIN` (30), `ECOLE_DATA` et `ECOLE_COURS` (les dossiers).

```bash
npm run dev      # serveur (4850) + Vite (5176) avec rechargement à chaud
npm run check    # types
npm test         # moteur : mémoire, rappels espacés, cours, exécution, notation maths
node scripts/essai.ts maths "ma réponse"   # une vraie séance en ligne de commande, dans un dossier de données temporaire
```

## Merci

Le même univers que le [Bureau des agents](https://github.com/Baudrouil/bureau-des-agents) et le
[Tribunal des agents](https://github.com/Baudrouil/tribunal-des-agents).

## Licence

Licence MIT (voir [LICENSE](LICENSE)). Un projet de [Baudrouil](https://github.com/Baudrouil).

---

## In English

**The Agents' School** is a pixel-art classroom with AI private tutors for high school: maths, computer science (NSI) and English.
Each teacher is a real Claude Code call, running locally with your own subscription. The server leads each 30-minute session
(diagnosis, explanation, practice, error review, summary), keeps a spaced-repetition error log, and the teacher draws on a live board
(formulas, plots, trees, runnable Python and SQL). Requirements: Node.js 22.18+ and Claude Code.
Install: `git clone`, `npm install`, `npm start`, then open http://localhost:4850. The interface is in French for now.
