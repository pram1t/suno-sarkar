# Suno Sarkar — one image, no secrets needed to start.
# The database (Postgres) is created + seeded when the container starts (see docker-compose.yml).
FROM node:22-alpine

# Prisma's query engine needs OpenSSL on Alpine
RUN apk add --no-cache openssl

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

COPY . .
RUN npx prisma generate && npx next build

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
EXPOSE 3000
# schema + seed are idempotent, so every start is safe
CMD ["sh", "-c", "npx prisma db push --skip-generate && npx prisma db seed && npx next start -p 3000 -H 0.0.0.0"]
