# API image. Small Alpine base, production dependencies only, runs as the unprivileged "node" user.
FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app

# Dependencies first, so this layer is cached until package files change.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server.js worker.js ./
COPY src ./src
COPY data ./data

USER node
EXPOSE 3000

# The liveness probe never touches the database or the weather service, so a slow dependency cannot make Docker kill the container.
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
