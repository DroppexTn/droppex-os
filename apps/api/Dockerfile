# Image du serveur : la même pour l'API et le worker (DAT §16). Contexte de construction : la racine du dépôt.
# Chromium (PDF des bordereaux, `core/documents`, DAT §4) est installé dans l'image d'exécution.
FROM node:26.14.0-alpine AS base
RUN npm install -g pnpm@12.26.0
WORKDIR /repo

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
# Traductions partagées (titres d'erreur, décision n° 45)
COPY packages/i18n/package.json packages/i18n/
RUN pnpm install --frozen-lockfile --filter "@droppex/api..."
COPY packages/i18n packages/i18n
COPY apps/api apps/api
RUN pnpm --filter @droppex/api build
RUN pnpm --filter @droppex/api deploy --prod --legacy /prod

# Conteneur dédié aux migrations : jamais au démarrage de l'API (DAT §16)
FROM build AS migrate
WORKDIR /repo/apps/api
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

FROM node:26.14.0-alpine AS runtime
ENV NODE_ENV=production
# Chromium du système pour le worker lourd (file `documents`) : playwright-core le pilote par
# CHROMIUM_PATH. Les polices des documents (Inter, JetBrains Mono, Noto Sans Arabic) sont incluses
# dans le HTML ; freefont ne sert que de secours. Bac à sable de Chromium coupé : il demande des
# droits que le conteneur n'a pas ; le rendu n'exécute aucun JavaScript et bloque tout accès réseau.
RUN apk add --no-cache chromium nss freetype harfbuzz ttf-freefont
ENV CHROMIUM_PATH=/usr/bin/chromium \
    CHROMIUM_NO_SANDBOX=true
WORKDIR /app
COPY --from=build /prod/node_modules ./node_modules
COPY --from=build /prod/package.json ./
COPY --from=build /repo/apps/api/dist ./dist
# Images des e-mails (logo, prix), lues par `core/mail/email-layout.ts` depuis `dist/../assets`
COPY --from=build /repo/apps/api/assets ./assets
USER node
EXPOSE 3000
CMD ["node", "dist/main.api.js"]
