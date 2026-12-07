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

# Memory budget: Railway free plan = ~512 MB for the whole container (n8n main + task runner + OS).
# Measured under `docker run --memory=512m`: peak 487 MiB. Heap 240 MB OOMs the JS heap, 340 MB gets the
# container OOM-killed, so 300 it is. Load only the node types our workflows use, and disable unused modules.
# Keep NODES_INCLUDE in sync with n8n/workflows/*.json (enforced by n8n/dockerfile.test.ts).
ENV NODE_OPTIONS="--max-old-space-size=300 --max-semi-space-size=4" \
    N8N_RUNNERS_MAX_OLD_SPACE_SIZE=64 \
    N8N_COMMUNITY_PACKAGES_ENABLED=false \
    NODES_INCLUDE='["n8n-nodes-base.code","n8n-nodes-base.emailSend","n8n-nodes-base.errorTrigger","n8n-nodes-base.httpRequest","n8n-nodes-base.if","n8n-nodes-base.manualTrigger","n8n-nodes-base.respondToWebhook","n8n-nodes-base.scheduleTrigger","n8n-nodes-base.switch","n8n-nodes-base.webhook"]' \
    N8N_DISABLED_MODULES=insights,external-secrets,community-packages,data-table,oauth-server,mcp,mcp-discovery,provisioning,breaking-changes,source-control,dynamic-credentials,sso-oidc,sso-saml,log-streaming,ldap,quick-connect,workflow-builder,favorites,redaction,instance-registry,otel,token-exchange,instance-version-history,n8n-packages,mcp-registry,workflow-reviews,inbox,promotions,skills,instance-ai,knowledge,agents,agent-evals,scim
EXPOSE 5678
ENTRYPOINT ["tini", "--", "/opt/lendloop/docker-entrypoint-lendloop.sh"]
