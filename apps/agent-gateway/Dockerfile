# syntax=docker/dockerfile:1
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json ./
COPY packages/contracts/package.json packages/contracts/
COPY packages/logging/package.json packages/logging/
COPY apps/agent-gateway/package.json apps/agent-gateway/
RUN npm install
COPY packages/contracts packages/contracts
COPY packages/logging packages/logging
COPY apps/agent-gateway apps/agent-gateway
RUN npm run build -w @recommendation-generator/contracts \
  && npm run build -w @recommendation-generator/logging \
  && npm run build -w @recommendation-generator/agent-gateway

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache wget
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/contracts/dist ./packages/contracts/dist
COPY --from=build /app/packages/contracts/package.json ./packages/contracts/
COPY --from=build /app/packages/logging/dist ./packages/logging/dist
COPY --from=build /app/packages/logging/package.json ./packages/logging/
COPY --from=build /app/apps/agent-gateway/dist ./apps/agent-gateway/dist
COPY --from=build /app/apps/agent-gateway/config ./apps/agent-gateway/config
COPY --from=build /app/apps/agent-gateway/dist/__fixtures__ ./apps/agent-gateway/dist/__fixtures__
COPY --from=build /app/apps/agent-gateway/package.json ./apps/agent-gateway/
ENV NODE_CONFIG_DIR=/app/apps/agent-gateway/config
EXPOSE 3401
CMD ["node", "apps/agent-gateway/dist/index.js"]