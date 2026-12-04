# syntax=docker/dockerfile:1
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json ./
COPY packages/contracts/package.json packages/contracts/
COPY packages/logging/package.json packages/logging/
COPY apps/recommendation-service/package.json apps/recommendation-service/
RUN npm install
COPY packages/contracts packages/contracts
COPY packages/logging packages/logging
COPY apps/recommendation-service apps/recommendation-service
COPY manifests manifests
RUN npm run build -w @recommendation-generator/contracts \
  && npm run build -w @recommendation-generator/logging \
  && npm run build -w @recommendation-generator/recommendation-service

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache wget
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/recommendation-service/dist ./apps/recommendation-service/dist
COPY --from=build /app/apps/recommendation-service/config ./apps/recommendation-service/config
COPY --from=build /app/apps/recommendation-service/scripts ./apps/recommendation-service/scripts
COPY --from=build /app/apps/recommendation-service/package.json ./apps/recommendation-service/
ENV NODE_CONFIG_DIR=/app/apps/recommendation-service/config
COPY --from=build /app/packages/contracts/dist ./packages/contracts/dist
COPY --from=build /app/packages/contracts/package.json ./packages/contracts/
COPY --from=build /app/packages/logging/dist ./packages/logging/dist
COPY --from=build /app/packages/logging/package.json ./packages/logging/
COPY --from=build /app/manifests ./manifests
EXPOSE 3600
CMD ["node", "apps/recommendation-service/dist/index.js"]