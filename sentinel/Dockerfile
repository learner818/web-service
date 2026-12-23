FROM node:22-alpine
WORKDIR /app
COPY package.json server.js ./
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
ENV PORT=3000
EXPOSE 3000
CMD ["node", "server.js"]







