# Use Trivy image as base to have trivy binary available
FROM aquasec/trivy:0.48.1

# Install Node.js 18 LTS
RUN apk add --no-cache nodejs npm

# Create app directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy source code
COPY . .

# Build TypeScript
RUN npm run build

# Create non-root user
RUN addgroup -g 1001 -S trivy && \
    adduser -S trivy -u 1001

# Create required directories and set permissions
RUN mkdir -p /tmp/trivy/scans /tmp/trivy/cache && \
    chown -R trivy:trivy /tmp/trivy /app

# Switch to non-root user
USER trivy

# Expose health check port (if we add one later)
EXPOSE 8080

# Start the scanner service
CMD ["node", "dist/index.js"]