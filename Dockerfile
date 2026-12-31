FROM node:22-bookworm-slim

# ffmpeg lets the upload check sample frames from videos. Without it, videos are still accepted
# but skip the frame scan.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg libheif-examples \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev
COPY . .
RUN npx next build

ENV NODE_ENV=production
# Hugging Face Spaces sends traffic to port 7860 (see app_port in README.md).
ENV PORT=7860
ENV HOSTNAME=0.0.0.0
ENV HOME=/home/node
ENV NEXT_TELEMETRY_DISABLED=1

# Hugging Face Spaces runs the container as uid 1000, so make the app writable for that user.
RUN mkdir -p /home/node /app/.next/cache \
  && chown -R 1000:1000 /app /home/node
USER 1000

EXPOSE 7860
CMD ["sh", "-c", "node scripts/migrate.mjs && npm start"]
