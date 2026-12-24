# T31 acceptance evidence (2026-12-23, PR #44)

> **Issue #43** design is **implemented** on `dev` (native `/ghc`, file cards, build snapshots). The issue body still shows the original checklist; use this file and [Firefly-Docs/en/github-ghc-deploy.md](../../Firefly-Docs/en/github-ghc-deploy.md) for current status. Open gaps: [Audit #48](https://github.com/Skyline-Gazer/Shigure/issues/48).

Branch: `feat/t31-native-github-card-cache` · commit series through Owner re-review fixes.

## Automated tests

| Command | Result |
|---------|--------|
| `pnpm test:ghc` | **45** tests — incl. mock-KV `handleCachedRoute` (sync revalidate, 403 purge, 502 STALE, expired stale window), contents TTL 1h vs pinned SHA 24h |
| `pnpm check` | pass (this round) |
| `pnpm type-check` | pass (this round) |
| `pnpm build` | pass (this round) |

### Issue #43 negative coverage (unit)

| Case | Covered by |
|------|------------|
| Cross-origin / forged origin | `access.test.ts` |
| Unknown / revoked whitelist id | `router.test.ts` (`rffffffffffffffff`) — handler never reads cache for unlisted ids |
| Path traversal / extra query | `path-validation.test.ts`, `router.test.ts` |
| Private repo | `public-access.test.ts`, `normalize.test.ts` |
| 403/404 → no stale fallback | `public-access.test.ts` |
| Binary / oversize file | `normalize.test.ts`, `path-validation.test.ts` |
| Commit SHA refresh | `contents-bundle.test.ts` (successive upstream commits) |

## Cloudflare Pages — local (`pnpm pages:dev` → http://127.0.0.1:8788)

| Case | Result |
|------|--------|
| Pages Functions compile | ✓ |
| `dist/_routes.json` includes `/ghc/*` | ✓ |
| Same-origin `/ghc` avatar | 200, `X-Cache: HIT-L1` after warm (~12–16ms local) |
| File bundle `/ghc` | 403 when GitHub API rate-limits — **no** stale fallback |
| Cross-origin fetch | 403 + `Cross-Origin-Resource-Policy: same-origin` |
| Static post `/posts/markdown-extended/` | 200; file card uses **build snapshot** when `/ghc` fails |

### Cache timings (local Pages dev, sample)

| Resource | Cold (s) | Hot (s) | Upstream | Notes |
|----------|----------|---------|----------|-------|
| Avatar whitelisted id | ~0.016 | ~0.012 | 1 on cold | `HIT-L1` on hot |
| File contents bundle id | ~0.25 | ~0.10 | 403 on unauthenticated build host | Matches rate-limit path |

## Vercel / pure static

- Production build embeds `github-card-data.json` + `github-file-snapshots.json` (sliced content only; keys include line range `start|end`, `end=0` = full file).
- No browser calls to `api.github.com` or `avatars.githubusercontent.com` for cards (managers use `/ghc/i/{id}` or snapshot placeholders).

## Cloudflare remote

| Environment | Status |
|-------------|--------|
| **Workers** PR preview build | CI **SUCCESS** (not a substitute for Pages) |
| **Pages** preview URL | **Not verified remotely** — `wrangler pages project list` shows no Firefly Pages project on this account; Owner deploys Pages separately |
| **`GITHUB_CACHE` KV** | **Not verified** (binding absent); KV read/write path covered by types + handler wiring; unit tests only |

## Screenshots (delivery)

- `pages-desktop-markdown-extended.png`
- `pages-mobile-markdown-extended.png`

## Build resilience

- `generate-github-card-data.ts` / `generate-github-file-snapshots.ts`: GitHub 403/404 on **public** check does not retain stale card/snapshot rows (`github-build-api.ts`).
- Snapshot regen without `GITHUB_TOKEN` may write 0 entries; committed snapshot migrated for `wrangler.jsonc` demo post.

## KV stale + contents TTL (`59388f04` follow-up)

- Past KV **fresh**: **synchronous** `refreshCache` (no background-only STALE).
- **403/404 / access denied**: purge L1 + KV, no stale body.
- **502/504/429** within **staleUntil**: STALE fallback, KV retained.
- After **staleUntil**: no STALE fallback.
- **Contents** mutable ref (`dev`, `main`, omitted ref): **1h** fresh TTL; **pinned commit SHA** (7–40 hex): **24h** fresh + long stale.

## Post–Composer review fixes (same PR)

- **Full-file snapshot key:** `rehype-component-github-file.mjs` uses `fileSnapshotKey(..., lineRange.startLine, lineRange.endLine)` so build snapshots (`…|1|0`) match static HTML.
- **Client revalidation:** `GithubCardManager` / `GithubFileCardManager` always re-fetch `/ghc`; on error clear `localStorage` and show `fetch-error` (repo cards reset placeholders).
- **Build snapshots on deleted files:** `generate-github-file-snapshots.ts` drops stale rows when file/commits return 404/403 (`gone`); retains prior only on transient upstream failure while repo stays public.

## Sign-off

- PR #44 CI: track after each push (Vercel + Workers Builds).
- **Do not merge** without Owner approval.