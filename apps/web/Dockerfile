# syntax=docker/dockerfile:1
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json ./
COPY packages/contracts/package.json packages/contracts/
COPY apps/web/package.json apps/web/
RUN npm install
COPY packages/contracts packages/contracts
COPY apps/web apps/web
ARG VITE_API_URL=http://localhost:3600
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build -w @recommendation-generator/contracts \
  && npm run build -w @recommendation-generator/web

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/web/package.json ./apps/web/
COPY --from=build /app/apps/web/dist ./apps/web/dist
EXPOSE 5173
CMD ["npm", "run", "preview", "-w", "@recommendation-generator/web"]