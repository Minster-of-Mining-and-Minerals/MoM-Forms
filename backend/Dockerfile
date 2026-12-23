FROM node:20-alpine

WORKDIR /app

# Install dependencies first for better caching
COPY package*.json ./
RUN npm ci --omit=dev

# Install sequelize-cli for migrations if needed at runtime
RUN npm install -g sequelize-cli

# Copy the rest of the application
COPY . .
# Scripts must have Unix line endings even when built from a Windows copy
RUN sed -i 's/\r$//' docker-start.sh

# API port
EXPOSE 4000

# Waits for the database, creates / updates the tables and base data, then starts the API
CMD ["sh", "./docker-start.sh"]

