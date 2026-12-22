FROM node:22-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
COPY migrations ./migrations

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4000 \
    DB_POOL_MAX=10 \
    CHAIN_ID=11142220 \
    REQUIRE_SCOPED_SIGNATURE=true \
    REQUIRE_CHAIN_PROOF=true

USER node
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
