# T31 acceptance evidence (2026-12-23)

## Automated tests

- `pnpm test:ghc` — 25 tests (public access, bundle SHA, snapshots, router, cache key v2)
- `pnpm check` / `pnpm type-check` / `pnpm build`

## Cloudflare Pages (`pnpm pages:dev` → http://127.0.0.1:8788)

| Case | Result |
|------|--------|
| Pages Functions compile | ✓ |
| `/_routes.json` | ✓ (`/ghc/*`) |
| Same-origin `/ghc` avatar | 200, `X-Cache: HIT-L1` after warm (~12–16ms local) |
| File bundle `/ghc` | 403 when GitHub API rate-limits (no stale private fallback) |
| Cross-origin | 403 + `Cross-Origin-Resource-Policy: same-origin` |
| Static post `/posts/markdown-extended/` | 200; file card uses **build snapshot** when `/ghc` unavailable |

## Cache timings (local Pages dev)

| Resource | Cold (s) | Hot (s) | Notes |
|----------|----------|---------|-------|
| Avatar `a67f46bb69a78eac0` | 0.016 | 0.012 | `HIT-L1`, 1 upstream on cold |
| File bundle `f5f74d588fc7cbe2b` | 0.253 | 0.097 | Upstream 403 (rate limit) on this run |

## Screenshots

- `pages-desktop-markdown-extended.png`
- `pages-mobile-markdown-extended.png`

## Not verified this round

- Real Cloudflare **`GITHUB_CACHE` KV** binding (mocked via unit tests only)
- Remote **Cloudflare Pages** preview URL (Owner dashboard); Workers preview ≠ Pages