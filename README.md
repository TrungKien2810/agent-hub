# agent-hub

Phone page for the game agent pipeline: **chat** with the agent (each chat = an issue labelled
`agent-chat` in the game repo; the game's `.github/workflows/agent.yml` answers) and **review** each
game's `review.html` from any branch. Static site (GitHub Pages); all game data is fetched at runtime
with your own GitHub token, so this public repo holds no game content.

- `index.html` + `app.js` — UI, login, chat, branch picker.
- `sw.js` — service worker: `view/<owner>/<repo>/<sha>/<path>` → GitHub contents API with your token,
  so `review.html` and every relative image/script it loads work for a private repo. Cached per commit.
- `worker/` — Cloudflare Worker that swaps the login code for a token (holds `client_secret`).
- `config.js` — public values + the list of game repos.

## Handoff — setup status (2026-11-29)

- ✅ 1 Repo created (public). ✅ 2 Pages live at `https://trungkien2810.github.io/agent-hub/`
  (serves branch `claude/cool-mendel-2l3oxs`; verified HTTP 200). ✅ 3 GitHub App created + installed
  on Sect-Master (user). ✅ 4 Cloudflare Worker deployed with `CLIENT_ID`/`CLIENT_SECRET`/`ALLOWED_ORIGIN` (user).
- **NEXT 5**: user sends Client ID + Worker URL (both public) → fill `config.js` → push → user logs in on
  the phone and opens Review. Never put the client secret in chat or in this repo.
- Then: (a) check a Git LFS image renders through `sw.js` (unverified); (b) Sect-Master needs secrets
  `CLAUDE_CODE_OAUTH_TOKEN` + `CODEX_AUTH_JSON` before chat gets replies; first test = one small asset issue.
- Open: Pages serves the dev branch, not `main` — merge via PR when the user wants.
- Plan/decisions: OptimizedTokenProject `docs/project-state/IDEAS.md` §AB; game side: Sect-Master
  `Docs/project-state/HANDOFF.md`.

## Setup (once)

1. **Pages**: repo Settings → Pages → Deploy from branch `main`, folder `/`.
   URL: `https://trungkien2810.github.io/agent-hub/`.
2. **GitHub App**: Settings → Developer settings → GitHub Apps → New.
   - Homepage + Callback URL: `https://trungkien2810.github.io/agent-hub/`
   - Keep "Expire user authorization tokens" on. Webhook: untick Active.
   - Repository permissions: Contents **Read**, Issues **Read and write** (Metadata Read is automatic).
   - Install only on your account, then **Install App** → select the game repos only.
   - Copy the Client ID; generate a client secret.
3. **Worker** (free Cloudflare account):
   ```sh
   cd worker
   npx wrangler deploy
   npx wrangler secret put CLIENT_ID
   npx wrangler secret put CLIENT_SECRET
   ```
4. Put the Client ID and Worker URL into `config.js`, push.

## Add a game

The game repo needs the agent workflow (see Sect-Master `.github/workflows/agent.yml` + `.agent/`),
the GitHub App installed on it, then one line in `config.js` → `games`.

## Known limits

- Files in Git LFS: the service worker redirects to GitHub's `download_url`; not yet verified that a
  private-repo LFS image loads this way.
- Token lives in the phone browser (IndexedDB), expires after 8h and is refreshed via the Worker.
- First open of a big `review.html` fetches every file once (~700 API calls for Sect-Master; limit
  5,000/h); later opens of the same commit come from the cache.
