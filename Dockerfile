FROM node:22-alpine
WORKDIR /app
COPY server.mjs ./
COPY public ./public
ENV PORT=3000 STATIC_ROOT=/app/public
EXPOSE 3000
USER node
CMD ["node", "server.mjs"]
