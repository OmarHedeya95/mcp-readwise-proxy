FROM node:20-slim

WORKDIR /app

# Install dependencies
COPY package.json ./
RUN npm install

# Copy source code
COPY src/ ./src/

# Expose port
EXPOSE 8080

# Start server
CMD ["npm", "start"]
