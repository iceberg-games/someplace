# Planned host: Hugging Face Spaces (Docker Space) - blocked, needs PRO

Planned address: https://bluestarsomeplace-someplace.hf.space (Space: `bluestarsomeplace/someplace`). As of Dec 30, 2026 this is NOT deployed: Hugging Face refused to create the Docker Space on the free account (402, Docker Spaces now need PRO).
Render's free plan asked for a credit card, so a free Hugging Face Docker Space was tried instead, but Hugging Face now requires a paid PRO plan to create Docker Spaces.
The database is still the free Neon Postgres project.

- `README.md` starts with the Space settings (`sdk: docker`, `app_port: 7860`).
- The `Dockerfile` listens on port 7860 and runs as uid 1000, which is how Spaces run containers.
- Space secrets: `DATABASE_URL` (Neon) and `SOMEPLACE_ADMIN_CLAIM`. Space variable: `NODE_ENV=production`.
- To redeploy after a change: commit and push to GitHub `iceberg-games/someplace` `main`, then upload the
  same files to the Space (from a checkout, with `HF_TOKEN` set to the Space's write token):

  ```bash
  hf upload bluestarsomeplace/someplace . . --type space \
    --exclude "node_modules/*" ".next/*" ".git/*" ".pglite/*" ".env*" "*.tsbuildinfo" \
    --commit-message "Update Someplace"
  ```

  The Space rebuilds on its own (a few minutes). Check progress with `hf spaces info bluestarsomeplace/someplace`.
- Free Spaces can go to sleep after a long time without visitors; the next visit wakes them.

The older Render notes below are kept for reference.

# Deploy Someplace for free (public, no Grok account needed)

Someplace is a Next.js 15 app with its own username/password accounts. It stores everything,
including uploaded photos, videos, audio and 3D models, inside Postgres (the `media.bytes`
column), so nothing is lost when the web server restarts or redeploys.

Recommended free combo (neither asks for a credit card):

| Piece | Service | Free plan |
| --- | --- | --- |
| Website / server | Render free web service | 750 instance hours/month, sleeps after 15 min idle, ~1 min to wake |
| Database | Neon free Postgres | 1 GB storage, never expires, sleeps when idle and wakes on the next query |

Do not use Render's own free Postgres for this: it expires 30 days after it is created.
Koyeb has a free instance but requires a credit card, so it is not used.

## 1. Create the database (Neon)

1. Go to https://neon.com and sign up (Continue with GitHub as `iceberg-games`, or with email).
2. Create a project, e.g. name `someplace`, any region (US East or US West is fine).
3. On the project dashboard click **Connect** and copy the connection string. It looks like
   `postgresql://USER:PASSWORD@ep-xxxx.aws.neon.tech/neondb?sslmode=require`.
   Keep it private; it is the database password.

## 2. Create the web service (Render)

1. Go to https://render.com and sign up with GitHub as `iceberg-games` (this gives Render access to the repo).
2. Click **New +** -> **Blueprint**.
3. Pick the repository `iceberg-games/someplace` (branch `main`). Render reads `render.yaml`.
4. When asked for `DATABASE_URL`, paste the Neon connection string from step 1.
   Leave `KLIPY_API_KEY`, `GIPHY_API_KEY` and `OPENAI_API_KEY` empty for now.
5. Make sure the instance type is **Free**, then click **Apply** / **Deploy Blueprint**.
6. Wait for the build and deploy to finish (a few minutes). The site is then at
   `https://someplace.onrender.com` (or a similar name if that one is taken).

Manual alternative without Blueprint: **New +** -> **Web Service** -> connect `iceberg-games/someplace`,
Runtime **Node**, Build Command `npm ci --include=dev && npm run build`, Start Command `npm start`,
Instance Type **Free**, and add the environment variable `DATABASE_URL`.

The tables are created automatically on the first request, and the sample profiles plus the
`jojo_test` test account are added automatically.

## Environment variables

| Name | Required | What it does |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Neon Postgres connection string. |
| `SOMEPLACE_ADMIN_CLAIM` | Recommended | Secret code typed on the `/admin` page to make your signed-in account an admin (can remove posts for everyone and review reports). The Blueprint generates one; see it under the service's **Environment** tab. |
| `KLIPY_API_KEY` | No | Turns on live GIF search (Klipy). Without it the GIF picker shows sample GIFs. |
| `GIPHY_API_KEY` | No | Alternative GIF provider, used only if no Klipy key is set. |
| `OPENAI_API_KEY` | No | Optional second opinion for the upload safety check. Costs money, so leave empty unless wanted. |
| `DATABASE_SSL` | No | Set to `disable` only for a database that does not use TLS. |
| `DATABASE_SSL_VERIFY` | No | Set to `true` to verify the database server certificate. |

`PORT` is set by Render automatically.

## Notes

- Free Render sleeps after 15 minutes without visitors; the first visit afterwards takes about a minute.
- Neon free storage is 1 GB. Each user can upload up to 200 MB, so this is fine for testing and a small group.
- Updating the site: push to `main` on GitHub and Render redeploys automatically.
- Other hosts: the included `Dockerfile` builds the same app anywhere Docker runs.
