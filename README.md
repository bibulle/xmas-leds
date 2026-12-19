# Xmas-leds

## Concepts

Tous les geeks ont reve un jour de pouvoir faire es propres animations dans le sapin...
Donc, cette annes, je me suis lancé...

Voici donc le projet **Xmas-leds**

https://user-images.githubusercontent.com/716982/206690681-7c58886b-e611-4532-bd42-6a083b223973.mp4

J'ai mis la guirlande dans le sapin, puis grace a la caméra, j'ai calculé la position de chacune des leds.
On obtiens donc un fichier CSV avec l'ensemble des positions de celle-ci.

Ensuite, on peut generer un fichier permettant d'animer ces leds comme on le souhaite.

Le truc fun, c'est que le code est là et donc, vous pouvez ajouter vos propres animations :

- soit en faisant une pull request
- soit en uploadant votre propre fichier que vous avez fait de votre coté

## Exemple de fichier

### Fichier de positions de led

```csv
id,x,y,z
0,-0.54,-0.971,0.156
1,-0.37,-0.846,0.067
2,-0.123,0,0.161
3,0.17,-0.578,0.351
4,0.23,-0.751,0.644
5,0.421,-0.801,0.687
6,0.559,-0.338,0.652
7,0.555,0.005,0.536
```

- Id : le nuero de la led (de 0 à 99) pour l'instant
- x, y et z : Les coordonné dans l'espace de la led (x et y sont normalisé entre -1 et 1 et z en 0 et la hauteur)

### Fichier d'animation

```
200, 0 0 255 0, 1 0 255 0, 2 0 255 0, ...
200, 3 0 255 0, 13 0 255 0, 14 0 255 0, ...
200, 7 0 255 0, 8 0 255 0, 10 0 255 0, ...
200, 4 0 255 0, 5 0 255 0, 6 0 255 0, ...
200, 11 0 255 0, 19 0 255 0, 21 0 255 0, ...
200, 20 0 255 0, 28 0 255 0, 88 0 255 0, 11 ...
```

- durée : oendant combien de temps cette ligne sera "affiché"
- liste de led a modifier (index r g b)

La premier ligne se lit :
Pendant 200 milisecondes, mettre la led 0 plein vert, la led 1 pareil, ...

## Générateurs d'animations (Studio)

Le Studio calcule les animations à partir des positions 3D des LEDs :

- **Vertical** : des traînées qui montent en tournant autour du sapin.
- **Étincelles** : des étincelles sur un fond de couleurs.
- **Image** : une image animée projetée sur le sapin.
- **Neige** : des flocons qui tombent à travers le sapin (taille, nombre, vent, neige au sol, couleurs de la neige et du ciel).
- **Feu de cheminée** : des flammes qui montent du pied du sapin, avec des escarbilles (hauteur des flammes, turbulence, vitesse, couleurs des braises, des flammes et du cœur).

Neige et Feu de cheminée bouclent sans saut (on peut les jouer en boucle depuis la télécommande) et chaque « Calculer » tire une nouvelle variante. Les lignes du fichier ne contiennent que les LEDs qui changent.

## Télécommande

La page d'accueil de l'interface (`/remote`) est une télécommande pensée pour un téléphone : allumer / éteindre, « Surprise ! » (une animation au hasard), retour au programme automatique, luminosité, couleurs, effets et animations en gros boutons. Les réglages du créateur restent dans le menu (et le lien « Réglages » en bas de page).

Elle demande un firmware avec le mode live (voir plus bas) et passe par l'API :

| Route | Corps JSON |
|---|---|
| `GET /api/remote/state` | |
| `POST /api/remote/anim` | `{"name":"Neige"}` (en boucle) |
| `POST /api/remote/random` | |
| `POST /api/remote/effect` | `{"name":"twinkle","color":"FFD080","color2":"000020","speed":40}` (tout est optionnel) |
| `POST /api/remote/brightness` | `{"value":128}` |
| `POST /api/remote/mode` | `{"mode":"program"}` ou `{"mode":"effect"}` |
| `POST /api/remote/power` | `{"on":true}` |
| `GET /api/remote/schedule` | (le planning enregistré : `{"schedule":{...}}`) |
| `POST /api/remote/schedule` | `{"enabled":true,"slots":[{"start":"17:00","end":"23:30","brightness":80}]}` |

Chaque route renvoie le nouvel état du sapin (`{"status":{...}}`), aussi envoyé à toutes les pages ouvertes par le WebSocket.

- **Aperçus** : les tuiles d'animations montrent un aperçu animé, dessiné aux positions des LEDs (`GET /api/remote/preview/<nom>`, calculé depuis le CSV de l'animation côté serveur ; sans ce fichier, la tuile garde un dégradé).
- **Sur l'écran d'accueil** : la télécommande s'installe comme une application (menu du navigateur → « Ajouter à l'écran d'accueil »).
- **QR code** : la page Réglages affiche le QR code de la télécommande, à imprimer et coller près du sapin (mettre l'adresse du serveur sur le réseau, pas `localhost`).
- **Planning** (page Programme) : les plages horaires où le sapin s'allume tout seul, avec une luminosité par plage (au plus 8, une plage peut passer minuit). Il est enregistré par le serveur (`data/schedule.json`) et donné au sapin, qui le suit seul, même serveur éteint : il prend l'heure sur internet (NTP, heure de Paris). Le sapin n'agit qu'au début et à la fin d'une plage, donc un allumage ou une extinction à la main reste en place jusqu'au prochain changement. Si le sapin perd le planning (mémoire effacée, autre carte), le serveur le lui renvoie.
- **Journal des événements** (Réglages › Avancé) : ce qui s'est passé ces dernières 24 h. Le serveur le tient à partir de la vérification d'état toutes les 5 s : sapin en ligne ou injoignable (après 3 vérifications ratées de suite), redémarrage (le temps d'allumage repart à zéro), allumage, extinction et changement de mode, quelle qu'en soit l'origine (interface, page du sapin, planning). S'y ajoutent l'envoi du programme et la restauration d'une sauvegarde, réussis ou non. Il est gardé dans `data/events.json` (300 événements au plus) et lu par `GET /api/admin/events`.
- **Télécommande de secours** : l'ESP32 sert lui-même une version simple de la télécommande sur `http://xmas-leds.local/` (ou son adresse IP), qui marche même quand le serveur est éteint. Elle est dans le firmware, donc mise à jour par OTA (pas besoin de `uploadfs`). Quand le serveur répond, elle propose un lien vers la télécommande complète : l'interface donne son adresse au serveur (`POST /api/remote/server`, celle du navigateur, sauf `localhost`), qui la transmet au sapin (`POST /server?url=...`, gardée après un redémarrage, renvoyée dans le champ `server` de l'état).

## Firmware ESP32

Le firmware est dans `xmas-leds-esp32` (PlatformIO, carte ESP32-S3 16 Mo).

### Mise à jour sans fil (OTA)

Une fois un firmware avec OTA flashé **une première fois en USB**, les mises à jour suivantes passent par le WiFi.

1. Choisir un mot de passe OTA et le mettre dans une variable d'environnement, avant de lancer VS Code ou le terminal (par exemple dans `~/.zshrc`) :

   ```bash
   export XMAS_LEDS_OTA_PASSWORD='un-mot-de-passe'
   ```

   Il est compilé dans le firmware (pour tous les environnements, y compris le flash USB) et sert à l'upload. Il n'est jamais écrit dans le dépôt.

2. Premier flash en USB (environnement `esp32s3_4d_gen4`), comme d'habitude.

3. Ensuite, sans câble :

   ```bash
   pio run -e ota -t upload
   ```

   ou dans VS Code : barre PlatformIO → environnement `env:ota` → **Upload**.

Pendant la mise à jour, l'animation s'arrête et la guirlande se remplit en bleu (progression), devient verte puis l'ESP32 redémarre. En rouge : erreur, l'ancien firmware reste en place.

- L'arbre est annoncé en mDNS sous `xmas-leds.local`. Si ce nom n'est pas trouvé, remplacer `upload_port` par l'adresse IP de l'arbre dans `platformio.ini` (ou `pio run -e ota -t upload --upload-port 192.168.x.y`).
- Ne pas lancer `uploadfs` en OTA : cela remplace toute la partition LittleFS (animations, programme et configuration WiFi perdus).

### Agrandir l'espace des animations (table de partitions)

La flash de 16 Mo est découpée par `xmas-leds-esp32/partitions.csv` : deux emplacements de 2,5 Mo pour le firmware (OTA : l'un tourne, l'autre reçoit la mise à jour ; le firmware fait environ 1 Mo) et **~10,9 Mo pour LittleFS** (animations, programme). Avant, la table par défaut de la carte laissait 6,25 Mo à chaque firmware et seulement ~3,4 Mo aux animations.

⚠️ **Changer de table efface LittleFS** (les animations et le programme du sapin), et la table ne s'écrit **qu'en USB** (un upload OTA garde l'ancienne table : rien ne casse, mais on ne gagne pas de place). Une fois pour toutes :

1. Vérifier que les animations et le programme sont bien sur le serveur (ils y sont générés) ; par sécurité : page Admin → « Télécharger tout ».
2. Brancher l'ESP32 en USB et flasher avec l'environnement `esp32s3_4d_gen4` (VS Code : `env:esp32s3_4d_gen4` → **Upload**, ou `pio run -e esp32s3_4d_gen4 -t upload`). Ne pas faire d'« Erase Flash » : la configuration WiFi gardée par l'ESP32 (NVS) est conservée, le sapin doit se reconnecter tout seul.
3. Au démarrage, LittleFS est vide et se formate automatiquement (quelques secondes). Si le sapin ne retrouve pas le WiFi, il ouvre son portail de configuration (nom et mot de passe affichés sur le moniteur série).
4. Depuis l'interface, renvoyer les animations et le programme au sapin.
5. Vérifier la place : `curl http://xmas-leds.local/getStatus` → `totalBytes` doit être autour de 11 400 000 (au lieu d'environ 3 500 000).

Les mises à jour suivantes repassent en OTA comme avant. À la compilation, PlatformIO affiche la taille du firmware par rapport à l'emplacement (`Flash: [==   ]  xx% (used ... bytes from 2621440 bytes)`) : il reste beaucoup de marge.

### Mode live (couleurs et effets sans upload)

Le firmware sait jouer, en plus du programme, une animation en boucle ou un effet calculé directement sur l'ESP32. Toutes les routes répondent avec l'état courant en JSON (`{"mode":"effect","on":true,"effect":"rainbow","color":"FF0000",...}`), qui est aussi ajouté à `/getStatus`.

| Route | Rôle |
|---|---|
| `GET /mode` | état courant |
| `POST /mode?m=program` | le programme (`program.csv`), comme avant |
| `POST /mode?m=file&name=Sparkle` | une animation en boucle |
| `POST /mode?m=effect` | le dernier effet choisi |
| `POST /effect?name=..&color=RRGGBB&color2=RRGGBB&speed=1-100` | choisit un effet (et passe en mode effet) ; chaque paramètre est optionnel |
| `POST /brightness?v=0-255` | luminosité globale (255 = couleurs inchangées), appliquée à tout : programme, effets, analyse |
| `POST /server?url=http://192.168.1.20:4200` | adresse de l'interface, pour le lien de la page du sapin (vide : l'oublier) |
| `POST /restart` | redémarre le sapin (bouton « Redémarrer » des Réglages, via `POST /api/admin/restart`) |
| `POST /anim/pause[?on=1\|0]` | pause : les LED gardent l'image actuelle, animation ou ambiance (sans paramètre : bascule) ; refusé (409) quand le sapin est éteint |
| `POST /anim/next`, `POST /anim/prev` | animation suivante / précédente du programme, en mode programme seulement (409 sinon) |
| `POST /schedule?on=1&slots=1700-2330-204;0700-0830-102` | planning : plages `HHMM-HHMM-luminosité 0-255`, `on=0` pour l'arrêter (gardé après un redémarrage) ; `/getStatus` renvoie `schedule`, `scheduleOn`, `timeOk` (heure réglée) et `time` |

`/getStatus` donne aussi la force du WiFi (`rssi`, en dBm), l'adresse IP (`ip`), la version du firmware (`fw`, constante `FIRMWARE_VERSION` de `lib/serverWeb/deviceInfo.h`, alignée sur la version de l'application dans `package.json` et montée par release-please, voir [Livraison](#livraison)) et la date de compilation (`fwBuild`), affichées dans les Réglages.

L'état contient aussi `paused`, l'avancement dans l'animation en cours (`progress`, 0-100) et, en mode programme, le passage en cours sur le nombre demandé par la ligne du programme (`pass` / `passes`, « 2e passage sur 3 » sur la télécommande).

Effets : `solid` (couleur unie), `breathing` (respiration), `twinkle` (scintillement de `color` sur un fond `color2`), `rainbow` (arc-en-ciel), `chase` (chenillard `color` / `color2`).

- Les couleurs des effets se choisissent de `00` à `FF` et sont divisées par 7 avant d'être envoyées (comme le « divisor » des animations), pour ne pas dépasser l'alimentation.
- `/anim/stop` et `/anim/start` éteignent et rallument, quel que soit le mode. `/anim/exec` joue une animation tout de suite puis repasse au programme.
- Le mode, l'animation en boucle, l'effet et la luminosité sont gardés après un redémarrage.

Par exemple :

```bash
curl -X POST 'http://xmas-leds.local/effect?name=twinkle&color=FFD080&color2=000020&speed=40'
```

## Livraison

Les versions sont gérées par [release-please](https://github.com/googleapis/release-please), à partir des messages de commit au format [Conventional Commits](https://www.conventionalcommits.org/fr/) (`feat: …` → version mineure, `fix: …` → correctif, `feat!: …` ou `BREAKING CHANGE:` → version majeure ; `chore:`, `docs:`, `ci:`… ne déclenchent pas de version).

1. Une PR (en brouillon) vers `main` : la CI lance le lint et les tests, et construit l'image Docker sans la publier.
2. Après le merge sur `main`, release-please ouvre ou met à jour la **Release PR** : version de `package.json` / `package-lock.json`, `FIRMWARE_VERSION` du firmware, version du simulateur et `CHANGELOG.md`.
3. Après test sur le sapin, on merge la Release PR : la CI crée la release `vX.Y.Z`, publie l'image `bibulle/xmasleds:VX.Y.Z` (et `latest`) sur Docker Hub, puis met à jour `xmas-leds/templates/30-deployment-local.yaml` dans myKubernetesConfig ; ArgoCD déploie.
4. Le firmware n'est pas déployé automatiquement : il se flashe à la main (USB ou OTA, voir [Firmware ESP32](#firmware-esp32)).

Secrets GitHub nécessaires : `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `ACTIONS_TOKEN` (écriture sur myKubernetesConfig). Dans les réglages du dépôt, *Actions → General → Workflow permissions*, il faut cocher « Allow GitHub Actions to create and approve pull requests » pour que release-please puisse ouvrir la Release PR.
