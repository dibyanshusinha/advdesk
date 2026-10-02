FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/backend ./backend
COPY --from=build /app/database ./database
COPY --from=build /app/build/frontend ./build/frontend
RUN mkdir -p /app/database/data && chown -R node:node /app/database/data
USER node
ENV HOST=0.0.0.0 PORT=3001 DATA_DIR=/app/database/data
EXPOSE 3001
CMD ["npm", "start"]
