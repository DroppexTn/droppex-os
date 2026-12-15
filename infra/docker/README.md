# infra/docker

| Fichier | Rôle |
| --- | --- |
| `docker-compose.dev.yml` | Services du poste de développement (`pnpm infra:up`) |
| `docker-compose.staging.yml` | Pré-production complète sur un serveur (DAT §16) |
| `../../apps/api/Dockerfile` | Image du serveur (API, worker, migrations) |
| `web.Dockerfile`, `nginx/` | Nginx et les deux sites (corps des requêtes de l’API : 1 Mo, sauf `POST /api/v1/accounts/files` : 26 Mo, juste au-dessus du plafond technique de l’API, qui contrôle elle-même les 20 Mo de `accounts.document_max_bytes`, décision n° 89) |

## Déployer la pré-production

Sur le serveur (Linux, Docker et Compose, dépôt cloné, Node.js et pnpm) :

1. `pnpm staging:env`, puis renseigner les trois noms de domaine dans `infra/docker/staging/.env`.
2. Déposer le certificat HTTPS des trois domaines dans `infra/docker/staging/certs/` : `fullchain.pem` et `privkey.pem`.
3. Facultatif, notifications FCM : déposer la clé du compte de service Firebase dans `infra/docker/staging/secrets/firebase.json` et mettre `FIREBASE_CREDENTIALS_FILE=1` dans `staging/.env`.
4. `pnpm staging:up` : construit les images, applique les migrations, puis démarre l'API, les deux workers et Nginx.

Deux workers, même image (DAT §3, §9), séparés par `WORKER_QUEUES` : `worker-critical` (`events`, `driver-push`, `scheduled` : événements, messages au livreur, tâches programmées) et `worker-heavy` (`documents`, `imports-exports`, `webhooks`, `notifications`), pour qu'un pic de PDF ne retarde jamais un événement.

`pnpm staging:down` arrête les conteneurs et garde les données.

Essai local sans certificat officiel (certificat auto-signé, à ne jamais utiliser sur le serveur) :

```bash
openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=preprod.test" \
  -keyout infra/docker/staging/certs/privkey.pem -out infra/docker/staging/certs/fullchain.pem
```

## Pas encore en place

- Déploiement automatique par GitHub Actions et registre d'images (DAT §16) : les images sont construites sur le serveur.
- Obtention et renouvellement du certificat : dépendent des domaines et de l'hébergeur (AV-13).
- Sauvegardes PostgreSQL et test de restauration trimestriel (DAT §16, AV-24).
- Surveillance (Prometheus, Grafana) : retirée de la pré-production.
- Vrai fournisseur d'e-mails : la pré-production envoie les codes de connexion (décision n° 48) à un Mailpit interne, lisible sur le serveur seulement (`http://127.0.0.1:8025`, par tunnel SSH). Pour un vrai fournisseur : `SMTP_URL` et `MAIL_FROM` dans `staging/.env`.
- Chromium dans le worker, mesures applicatives, Sentry, journaux JSON (pino).
- `docker-compose.prod.yml`.
