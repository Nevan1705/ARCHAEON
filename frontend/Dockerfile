FROM node:20-alpine AS builder

WORKDIR /app

# Copy lock files and packages
COPY package*.json ./
RUN npm install

# Copy codebase
COPY . .

# Build standard Nextjs bundle
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Install production dependencies only
COPY package*.json ./
RUN npm install --only=production

COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public

EXPOSE 3000

# Execute next standard build start
CMD ["npm", "run", "start"]
