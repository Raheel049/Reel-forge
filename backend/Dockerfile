FROM node:24-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
# Create the uploads folder and give it to the non-root user,
# so generated videos can be written inside the container.
RUN mkdir -p uploads/videos && chown -R node:node /app
ENV APP_PORT=3000
USER node
EXPOSE 3000
CMD ["node", "app.js"]
