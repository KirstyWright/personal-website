# kirsty-portfolio

> Kirsty Wright's personal website

## Build Setup

``` bash
# install dependencies
$ npm install # Or yarn install

# serve with hot reload at localhost:3000
$ npm run dev

# build for production and launch server
$ npm run build
$ npm start

# generate static project
$ npm run generate
```

For detailed explanation on how things work, checkout the [Nuxt.js docs](https://github.com/nuxt/nuxt.js).

## Cloudflare Workers (SNA-3473)

`kirsty.dev` can be served from the `kirsty-dev` Worker with static assets instead of the Nuxt server image on
Kubernetes. During the overlap **Kubernetes stays live and unchanged**: the Docker image still runs `nuxt build`
(node-server, with `server/`). The Worker is an extra deploy target reachable only on its `workers.dev` URL.

| File | Purpose |
| --- | --- |
| `nuxt.config.ts` (`$env.workers`) | `nuxt generate --envName workers` (`bun run generate:workers`): static preset, prerenders `/`, `/cv` and (by route rule, so it is not listed in the build manifest) the unlinked `/b5parking`, adds `workers/public`, no `.br`/`.gz` sidecars. `@nuxt/image` prerenders the sizes the pages use under `/_ipx`. Google Fonts are already downloaded at build time by `@nuxtjs/google-fonts`. |
| `wrangler.jsonc` | Static assets from `.output/public`, `not_found_handling: 404-page` (Nuxt's `404.html` with a 404 status), `html_handling: drop-trailing-slash` (`/cv`, not `/cv/`), observability on, `workers_dev: true`, **no `routes`**. |
| `workers/site.js` | Runs first for every path and reproduces `server/`: `/b5parking` (any case) gets `X-Robots-Tag` and a 403 for AI crawlers, case variants redirect to `/b5parking`, and HTML is `no-cache, no-store, must-revalidate`, including the 404 page for a missing `/_nuxt/` chunk. Keep its `AI_AGENTS` in step with `server/middleware/b5parking-guard.ts`. |
| `workers/public/_headers` | HSTS (sent today by the ingress), `nosniff`, `X-Frame-Options`, `Referrer-Policy`, and a one-year `immutable` cache on the hashed `/_nuxt/*` (not `builds/latest.json`). Only in the Worker build. |
| `workers/public/health` | Static `ok` probe target. |
| `scripts/smoke-workers.mjs` | Post-deploy check: `/`, `/health`, `/cv` 200 with headers, the `/b5parking` guard (tag, redirect, 403 for GPTBot), an `immutable` bundle, uncached 404s. Also runs against `wrangler dev`. |

Try it locally (no Cloudflare login needed):

```sh
bun run generate:workers
bunx wrangler dev --local --port 8797
node scripts/smoke-workers.mjs http://127.0.0.1:8797
```

The `worker` job in `.github/workflows/deploy.yml` generates the site, runs `wrangler deploy`, then the smoke check
against the reported `workers.dev` URL. It runs only on the default branch when the repository variable
`WORKERS_DEPLOY_ENABLED` is `true`, with the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

Attended order:

1. Create the `workers-deploy` API token and add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as secrets (SNA-3465).
2. Set the repository variable: `gh variable set WORKERS_DEPLOY_ENABLED --body true`.
3. Run the workflow (push to `master` or dispatch it) for the first deploy.
4. Open the `workers.dev` URL from the job log and check it; the smoke step has already checked the headers and the
   `/b5parking` guard.
5. Cutover, a separate attended PR (SNA-3476): add the `kirsty.dev/*` route, set `workers_dev: false` and point the
   smoke step at `https://kirsty.dev`. The `www.kirsty.dev` to apex redirect becomes a Redirect Rule then. Rollback is
   deleting the route. Removing the Kubernetes objects comes after that.
