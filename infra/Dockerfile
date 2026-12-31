FROM node:24.22.3-bookworm-slim AS deps
WORKDIR /app
RUN npm install -g pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY packages/db/package.json packages/db/
COPY packages/domain/package.json packages/domain/
COPY packages/contracts/package.json packages/contracts/
RUN pnpm install --frozen-lockfile

FROM deps AS services
COPY packages packages
COPY apps/api apps/api
COPY apps/worker apps/worker
USER node
ENV NODE_ENV=production
CMD ["node","--import","tsx","apps/api/src/main.ts"]

FROM deps AS build
COPY packages/domain/src/stadium.ts packages/domain/src/stadium.ts
COPY packages/contracts packages/contracts
COPY apps/web apps/web
RUN pnpm build

FROM node:24.22.3-bookworm-slim AS web
WORKDIR /app
COPY --from=build /app/apps/web/.farm/.output ./
USER node
ENV HOST=0.0.0.0 PORT=3000 NODE_ENV=production
CMD ["node","server/index.mjs"]
