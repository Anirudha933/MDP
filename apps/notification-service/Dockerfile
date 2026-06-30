# =========================================================
# OrderFlow Cloud - Notification Service Dockerfile (Multi-stage Build)
# =========================================================

# Stage 1: Build stage
FROM node:20-alpine AS builder

WORKDIR /usr/src/app

# Copy root configurations and workspace lockfiles
COPY package*.json tsconfig.json ./

# Copy package configurations
COPY packages/common/package*.json ./packages/common/
COPY apps/notification-service/package*.json ./apps/notification-service/

# Install dependencies (workspaces will link local dependencies)
RUN npm ci

# Copy source code
COPY packages/common ./packages/common
COPY apps/notification-service ./apps/notification-service

# Build shared package and then the target service
RUN npm run build --workspace=packages/common
RUN npm run build --workspace=apps/notification-service

# Prune dev dependencies for production
RUN npm prune --omit=dev

# Stage 2: Production runtime stage
FROM node:20-alpine AS runner

WORKDIR /usr/src/app

ENV NODE_ENV=production

# Copy built code and dependencies from builder stage
COPY --from=builder /usr/src/app ./

# Expose Notification Service port
EXPOSE 3006

# Start command
CMD ["npm", "run", "start", "--workspace=apps/notification-service"]
