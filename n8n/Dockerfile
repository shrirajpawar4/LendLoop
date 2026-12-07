# LendLoop n8n image for Railway (or any Docker host). Build context = this folder (n8n/).
# On every start the entrypoint imports the credential + workflows from the image and publishes them
# (idempotent: matched by fixed ids), then starts n8n. No secrets are baked in; everything comes from env.
# Do NOT declare VOLUME here: Railway bans it. Attach a Railway volume at /home/node/.n8n instead.
FROM n8nio/n8n:3.4.4

USER root
COPY workflows /opt/lendloop/workflows
COPY credentials /opt/lendloop/credentials
COPY docker-entrypoint-lendloop.sh /opt/lendloop/docker-entrypoint-lendloop.sh
RUN chmod +x /opt/lendloop/docker-entrypoint-lendloop.sh \
    && chown -R node:node /opt/lendloop
USER node

ENV N8N_USER_FOLDER=/home/node
EXPOSE 5678
ENTRYPOINT ["tini", "--", "/opt/lendloop/docker-entrypoint-lendloop.sh"]
