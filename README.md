# Ultimate Odycer WebAdmin

Console d’administration Web pour le serveur Zig Ultimate Odycer. Ce dépôt contient le cœur public. Le cœur se compile avec Node.js 22 et npm.

```sh
npm ci
npm test
npm run build -- --mode zig
```

Le build utilise `/api` et le WebSocket de la même origine. Installez le contenu de `dist` sur l’instance Zig associée. La candidate `0.1.0-rc.1` cible le serveur `dev-20261205.1` et le schéma PostgreSQL 109.

## Canaux de la console

Le script `scripts/webadmin_channel.py` nécessite Python 3.11+ et le paquet `cryptography`. Lancez-le côté exploitant avec la version de console installée, la version Zig et le numéro de schéma relevés sur l’instance. Les trois modes vérifient le manifeste Ed25519 avant de lire les métadonnées de release. Une clé de canal contient 32 octets représentés en hexadécimal. Récupérez-la via une source authentifiée distincte du miroir que vous évaluez.

| Mode | Source de publication |
| --- | --- |
| `stable` | Dernière release stable du dépôt GitHub officiel. Le script refuse les release candidates. |
| `fixed --pin 0.1.0-rc.1` | Tag GitHub exact, avec correspondance obligatoire de la version signée. |
| `custom --channel https://updates.example.org/webadmin` | Répertoire HTTPS contrôlé par l’exploitant, avec sa propre clé publique si nécessaire. |

```sh
python scripts/webadmin_channel.py fixed --pin 0.1.0-rc.1 \
  --public-key cle-candidate.pub --current 0.0.0 \
  --server dev-20261205.1 --schema 109 --stage ./candidats
```

Sans `--stage`, la commande vérifie l’éligibilité. Avec `--stage`, elle contrôle aussi la taille et l’empreinte SHA-256 de l’archive, puis extrait la console dans un répertoire neuf. L’exploitant fait ensuite la bascule de son répertoire statique après validation. Les mises à jour du serveur Zig et de PostgreSQL suivent leur propre procédure.

Un canal expose `manifest.json`, sa signature binaire `manifest.sig`, et l’archive désignée (ZIP). Le manifeste contient le type `ultimate-odycer.webadmin-release/v1`, la version de console, `server_versions`, `schema_min`, ainsi que `artifact.url`, `artifact.bytes` et `artifact.sha256`. L’archive contient directement `index.html`, `assets/` et les notices. La signature porte sur les octets exacts du manifeste.

## Licence

Le code du cœur WebAdmin est sous Apache-2.0. Les dépendances et ressources tiers conservent leurs licences, reproduites dans les notices de compilation. Les noms et marques du projet suivent leur régime propre.
