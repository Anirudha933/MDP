# =========================================================
# OrderFlow Cloud - Catalog Service Dockerfile (Multi-stage Build)
# =========================================================

# Stage 1: Build stage
FROM node:20-alpine AS builder

WORKDIR /usr/src/app

# Copy root configurations and workspace lockfiles
COPY package*.json tsconfig.json ./

# Copy package configurations
COPY packages/common/package*.json ./packages/common/
COPY apps/catalog-service/package*.json ./apps/catalog-service/

# Install dependencies (workspaces will link local dependencies)
RUN npm ci

# Copy source code
COPY packages/common ./packages/common
COPY apps/catalog-service ./apps/catalog-service

# Build shared package and then the target service
RUN npm run build --workspace=packages/common
RUN npm run build --workspace=apps/catalog-service

# Prune dev dependencies for production
RUN npm prune --omit=dev

# Stage 2: Production runtime stage
FROM node:20-alpine AS runner

WORKDIR /usr/src/app

ENV NODE_ENV=production

# Copy built code and dependencies from builder stage
COPY --from=builder /usr/src/app ./

# Expose Catalog Service port
EXPOSE 3002

# Start command
CMD ["npm", "run", "start", "--workspace=apps/catalog-service"]
