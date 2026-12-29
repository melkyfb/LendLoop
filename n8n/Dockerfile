FROM node:24.14.0-alpine AS transport
WORKDIR /opt/lendloop
RUN npm install --no-audit --no-fund --ignore-scripts nodemailer@11.4.1

FROM docker.n8n.io/n8nio/n8n:2.50.21
COPY --from=transport /opt/lendloop/node_modules /opt/lendloop/node_modules
COPY lendloop.cjs /opt/lendloop/lendloop.cjs
ENV NODE_PATH=/opt/lendloop
