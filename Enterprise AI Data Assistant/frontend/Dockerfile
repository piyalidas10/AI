
# =======================================
# Stage 1: Angular Production Build
# =======================================
FROM node:22.22.3-alpine AS build

WORKDIR /app

# Copy dependency definitions
COPY package*.json ./

# Install the specified npm version
RUN npm install -g npm@12.2.3

# Install dependencies
RUN npm ci

# Copy Angular source code
COPY . .

# Generate production build
RUN npm run build


# =======================================
# Stage 2: NGINX Production Server
# =======================================
FROM nginx:1.28-alpine

# Remove default NGINX configuration
RUN rm /etc/nginx/conf.d/default.conf

# Copy Angular browser production files
COPY --from=build /app/dist/frontend/browser/ /usr/share/nginx/html/

# Copy frontend NGINX configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
