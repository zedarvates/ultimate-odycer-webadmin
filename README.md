# Ultimate Odycer WebAdmin

Console d’administration Web pour le serveur Zig Ultimate Odycer. Ce dépôt contient le cœur public. Le cœur se compile avec Node.js 22 et npm.

```sh
npm ci
npm test
npm run build -- --mode zig
```

Le build utilise `/api` et le WebSocket de la même origine. Installez le contenu de `dist` sur l’instance Zig associée. La stable `0.1.0` cible la r8 Zig `dev-20261205.1` corrigée et le schéma PostgreSQL 109. L’archive Linux x86-64 de la release associe les deux composants.

## Canaux de la console

Le script `scripts/webadmin_channel.py` nécessite Python 3.11+ et le paquet `cryptography`. Lancez-le côté exploitant avec la version de console installée, la version et le commit de Zig retournés par `/api/server/version`, et le numéro de schéma PostgreSQL relevé sur l’instance. Les trois modes vérifient le manifeste Ed25519 avant de lire les métadonnées de release. Une clé de canal contient 32 octets représentés en hexadécimal. Récupérez-la via une source authentifiée distincte du miroir que vous évaluez.

| Mode | Source de publication |
| --- | --- |
| `stable` | Dernière release stable du dépôt GitHub officiel. Le script refuse les release candidates. |
| `fixed --pin 0.1.0` | Tag GitHub exact, avec correspondance obligatoire de la version signée. |
| `custom --channel https://updates.example.org/webadmin` | Répertoire HTTPS contrôlé par l’exploitant, avec sa propre clé publique si nécessaire. |

```sh
python scripts/webadmin_channel.py stable \
  --public-key webadmin-signing.pub --current 0.1.0-rc.1 \
  --server dev-20261205.1 --server-commit 8fdaa7688f84b811a93dd2f4d57468ec680451e7 \
  --schema 109 --stage ./candidats
```

Sans `--stage`, la commande vérifie l’éligibilité. Avec `--stage`, elle contrôle aussi la taille et l’empreinte SHA-256 de l’archive, puis extrait la console dans un répertoire neuf. L’exploitant fait ensuite la bascule de son répertoire statique après validation. Les mises à jour du serveur Zig et de PostgreSQL suivent leur propre procédure.

Un canal expose `manifest.json`, sa signature binaire `manifest.sig`, et l’archive de la console (ZIP). Le manifeste contient la version de console, `server_versions`, `schema_min`, ainsi que `artifact.url`, `artifact.bytes` et `artifact.sha256`. Le format `ultimate-odycer.webadmin-release/v2` exige aussi un commit parmi `server_commits` et peut signer les métadonnées d’une archive Linux associée. Le script lit aussi les manifestes v1 de la préversion et des miroirs existants. La signature porte sur les octets exacts du manifeste.

## Licence

Le code du cœur WebAdmin est sous Apache-2.0. Les dépendances et ressources tiers conservent leurs licences, reproduites dans les notices de compilation. Les noms et marques du projet suivent leur régime propre.
