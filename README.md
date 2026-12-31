---
title: Someplace
emoji: 🌈
colorFrom: pink
colorTo: purple
sdk: docker
app_port: 7860
pinned: false
---

# Someplace

Someplace is a customizable social app. Rename it by changing `APP_NAME` in `src/lib/brand.ts`.

## Local

```bash
npm install
npm run dev
```

The dev server uses a local PGlite database in `.pglite/`. Sample profiles are for looking around. Create your own account to post.

## Checks

Uploads are reviewed before they are published. The safety model runs on the server with NSFWJS. If the check fails or is unsure, the upload is allowed and flagged. Possible copyrighted characters are only flagged for admin review.

Tenor's GIF API was discontinued on June 30, 2026. Live GIF search uses `KLIPY_API_KEY`, or `GIPHY_API_KEY` if that is the key you add. Without a key, the picker shows sample GIFs.

## Hosting

See [DEPLOY.md](DEPLOY.md) for free public hosting on Render + Neon.
