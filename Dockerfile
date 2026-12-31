FROM node:22-bookworm-slim

# ffmpeg lets the upload check sample frames from videos. Without it, videos are still accepted
# but skip the frame scan.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev
COPY . .
RUN npx next build

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000
CMD ["sh", "-c", "node scripts/migrate.mjs && npm start"]
