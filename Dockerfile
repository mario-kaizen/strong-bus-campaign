FROM node:22-alpine
WORKDIR /app
COPY server.mjs stats.mjs ./
COPY public ./public
ENV PORT=3000 STATIC_ROOT=/app/public
RUN mkdir -p /app/data && chown node:node /app/data
EXPOSE 3000
USER node
CMD ["node", "server.mjs"]
