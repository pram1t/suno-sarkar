# Suno Sarkar — one image, no secrets needed to start.
# The SQLite database (schemes + rules) is created and seeded at build time.
FROM node:22-alpine

# Prisma's query engine needs OpenSSL on Alpine
RUN apk add --no-cache openssl

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    DATABASE_URL="file:./suno.db"

COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

COPY . .
# generate client, create + seed prisma/suno.db, build Next
RUN npx prisma generate \
 && npx prisma db push --skip-generate \
 && npx prisma db seed \
 && npx next build

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
EXPOSE 3000
CMD ["npx", "next", "start", "-p", "3000", "-H", "0.0.0.0"]
