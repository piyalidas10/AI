FROM node:22-alpine

WORKDIR /app

# 1. Set production environment
ENV NODE_ENV=production

# 2. Copy dependency definitions first
# Copies dependency files before application source code to improve caching.
COPY package.json package-lock.json ./

# 3. Install only production dependencies
RUN npm ci --omit=dev \
    && npm cache clean --force

# 4. Copy application source code
COPY --chown=node:node src ./src

# 5. Expose application port
EXPOSE 3000

# 6. Run as non-root user
USER node

# 7. Start application directly
CMD ["npm", "start"]
