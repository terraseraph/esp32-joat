# de-esp32 Manager (manager/) packaged for Docker on nxs-titan-ub-docker-1.
# Build context is the repo root: manager depends on file:../nodered/node-red-contrib-de-esp32.
FROM node:22-bookworm-slim AS build
ENV ELECTRON_SKIP_BINARY_DOWNLOAD=1
WORKDIR /src
COPY nodered/node-red-contrib-de-esp32 ./nodered/node-red-contrib-de-esp32
COPY manager/package.json manager/package-lock.json ./manager/
# npm install, not ci: the committed lock file predates the file:../nodered dependency entry.
RUN cd manager && npm install --no-audit --no-fund
COPY manager ./manager
RUN cd manager && npm run build \
 && npx esbuild server/fake/cli.ts --bundle --platform=node --format=cjs --outfile=dist/fake.cjs --log-level=warning

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /src/manager/dist/server.cjs /src/manager/dist/fake.cjs ./
COPY --from=build /src/manager/dist/public ./public
COPY deploy/entrypoint.mjs ./entrypoint.mjs
EXPOSE 5180
CMD ["node", "entrypoint.mjs"]
