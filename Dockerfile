# syntax=docker/dockerfile:1
# Una sola imagen para los servicios `web` y `worker` y para todos los clientes.
# Nada propio de un cliente se fija al construir: todo se configura por variables de entorno.

FROM node:26-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci

FROM node:26-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# La app (salida standalone) y, aparte, el script de migración y la entrada del worker, que se
# empaquetan acá porque la imagen final no trae dependencias de desarrollo.
RUN npm run build && npm run build:scripts

FROM node:26-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
COPY --from=build --chown=app:app /app/dist ./dist
COPY --from=build --chown=app:app /app/drizzle ./drizzle
COPY --chown=app:app docker-entrypoint.sh ./
USER app
EXPOSE 3000
ENTRYPOINT ["sh", "docker-entrypoint.sh"]
# Comando de arranque por servicio: `web` (por defecto) o `worker`.
CMD ["web"]
