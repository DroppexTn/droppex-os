# Nginx avec les deux sites statiques (DAT §16). Contexte de construction : la racine du dépôt.
FROM node:26.14.0-alpine AS build
RUN npm install -g pnpm@12.26.0
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/portal/package.json apps/portal/
COPY apps/backoffice/package.json apps/backoffice/
COPY packages/ui/package.json packages/ui/
COPY packages/i18n/package.json packages/i18n/
COPY packages/api-client/package.json packages/api-client/
RUN pnpm install --frozen-lockfile --filter "@droppex/portal..." --filter "@droppex/backoffice..."
COPY packages/ui packages/ui
COPY packages/i18n packages/i18n
COPY packages/api-client packages/api-client
COPY apps/portal apps/portal
COPY apps/backoffice apps/backoffice
# Adresse publique de l'API, figée dans les sites à la construction
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL
# Adresse publique du portail, citée dans les accès copiés d'un compte client (back-office)
ARG VITE_PORTAL_URL
ENV VITE_PORTAL_URL=$VITE_PORTAL_URL
# Client de l'API généré par Orval depuis openapi.json (packages/api-client), ignoré par git
RUN pnpm --filter @droppex/api-client generate
RUN pnpm --filter @droppex/portal build && pnpm --filter @droppex/backoffice build

FROM nginx:1.30-alpine
COPY --from=build /repo/apps/portal/dist /usr/share/nginx/portal
COPY --from=build /repo/apps/backoffice/dist /usr/share/nginx/backoffice
COPY infra/docker/nginx/default.conf.template /etc/nginx/templates/
