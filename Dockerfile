FROM node:24-alpine AS builder

WORKDIR /workspace
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

RUN corepack enable && corepack prepare pnpm@11.5.2 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/studio/package.json ./apps/studio/package.json
COPY apps/docs/package.json ./apps/docs/package.json
COPY packages/cli/package.json ./packages/cli/package.json
COPY packages/core/package.json ./packages/core/package.json
COPY packages/image-redactor-core/package.json ./packages/image-redactor-core/package.json
COPY packages/local-files/package.json ./packages/local-files/package.json
COPY packages/mcp/package.json ./packages/mcp/package.json
COPY packages/pdf-redactor-core/package.json ./packages/pdf-redactor-core/package.json
COPY packages/rules/package.json ./packages/rules/package.json

RUN pnpm install --frozen-lockfile --filter @maskrail/mcp... --filter .

COPY packages/core ./packages/core
COPY packages/rules ./packages/rules
COPY packages/local-files ./packages/local-files
COPY packages/mcp ./packages/mcp

RUN pnpm exec tsc -b packages/core packages/rules \
  && pnpm --filter @maskrail/mcp --legacy deploy --prod /app/mcp-dist

FROM node:24-alpine AS runtime

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder --chown=node:node /app/mcp-dist ./

USER node
ENTRYPOINT ["node", "src/index.js"]
