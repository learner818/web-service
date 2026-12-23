FROM node:22-alpine AS build
WORKDIR /app
COPY package.json server.js ./
FROM gcr.io/distroless/nodejs22-debian12
WORKDIR /app
COPY --from=build /app ./
ENV PORT=3000
EXPOSE 3000
CMD ["server.js"]









