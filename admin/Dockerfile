FROM node:20-alpine AS build
WORKDIR /app
COPY front/package*.json ./front/
RUN npm ci --prefix front
COPY front ./front
RUN npm run build --prefix front

FROM nginx:1.27-alpine
RUN apk add --no-cache gettext
ENV API_UPSTREAM=http://api:8081
COPY admin/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/front/dist /usr/share/nginx/html
EXPOSE 80
CMD ["/bin/sh", "-c", "envsubst '$API_UPSTREAM' < /etc/nginx/templates/default.conf.template > /etc/nginx/conf.d/default.conf && exec nginx -g 'daemon off;'"]