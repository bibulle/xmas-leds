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

Chaque route renvoie le nouvel état du sapin (`{"status":{...}}`), aussi envoyé à toutes les pages ouvertes par le WebSocket.

- **Aperçus** : les tuiles d'animations montrent un aperçu animé, dessiné aux positions des LEDs (`GET /api/remote/preview/<nom>`, calculé depuis le CSV de l'animation côté serveur ; sans ce fichier, la tuile garde un dégradé).
- **Sur l'écran d'accueil** : la télécommande s'installe comme une application (menu du navigateur → « Ajouter à l'écran d'accueil »).
- **QR code** : la page Admin affiche le QR code de la télécommande, à imprimer et coller près du sapin (mettre l'adresse du serveur sur le réseau, pas `localhost`).
- **Télécommande de secours** : l'ESP32 sert lui-même une version simple de la télécommande sur `http://xmas-leds.local/` (ou son adresse IP), qui marche même quand le serveur est éteint. Elle est dans le firmware, donc mise à jour par OTA (pas besoin de `uploadfs`).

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

Effets : `solid` (couleur unie), `breathing` (respiration), `twinkle` (scintillement de `color` sur un fond `color2`), `rainbow` (arc-en-ciel), `chase` (chenillard `color` / `color2`).

- Les couleurs des effets se choisissent de `00` à `FF` et sont divisées par 7 avant d'être envoyées (comme le « divisor » des animations), pour ne pas dépasser l'alimentation.
- `/anim/stop` et `/anim/start` éteignent et rallument, quel que soit le mode. `/anim/exec` joue une animation tout de suite puis repasse au programme.
- Le mode, l'animation en boucle, l'effet et la luminosité sont gardés après un redémarrage.

Par exemple :

```bash
curl -X POST 'http://xmas-leds.local/effect?name=twinkle&color=FFD080&color2=000020&speed=40'
```
