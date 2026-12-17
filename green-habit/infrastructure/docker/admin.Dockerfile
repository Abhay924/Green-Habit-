FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json ./
COPY packages/shared-types ./packages/shared-types
COPY apps/admin ./apps/admin
RUN npm install --workspace=@green-habit/shared-types --workspace=@green-habit/admin
RUN npm run build --workspace=@green-habit/shared-types
RUN npm run build --workspace=@green-habit/admin

FROM nginx:1.27-alpine
COPY --from=builder /app/apps/admin/dist /usr/share/nginx/html
RUN printf 'server { listen 80; root /usr/share/nginx/html; index index.html; location / { try_files $uri $uri/ /index.html; } }' > /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
