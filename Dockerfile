FROM alpine:latest AS fetch
RUN apk add --no-cache curl unzip ca-certificates && curl -fsSL -o /tmp/core.zip "https://github.com/XTLS/Xray-core/releases/download/v25.8.3/Xray-linux-64.zip" && mkdir -p /out && unzip -o /tmp/core.zip -d /out && mv /out/xray /out/core && chmod +x /out/core
FROM alpine:latest
RUN apk add --no-cache gettext ca-certificates
COPY --from=fetch /out/core /usr/local/bin/core
COPY --from=fetch /out/geoip.dat /usr/local/bin/geoip.dat
COPY --from=fetch /out/geosite.dat /usr/local/bin/geosite.dat
COPY config.template.json /usr/local/etc/node/config.template.json
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
ENV PORT=8080
EXPOSE 8080
CMD ["/entrypoint.sh"]
