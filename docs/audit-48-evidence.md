# Issue #48 audit remediation evidence

Branch: `fix/audit-48-purge` · baseline `e41d0e6e`.

## Tests (TDD)

| Suite | Count | Notes |
|-------|------:|-------|
| `pnpm test:ghc` | 54 | +purge failure, response STALE headers, scan fixtures, github coalesce |
| `src/utils/theme-color.test.ts` | (existing) | readable link accent |

## Verification commands

```bash
pnpm install --frozen-lockfile
pnpm test:ghc
pnpm check
pnpm type-check
pnpm build
```

## Not verified this round

- Real Cloudflare Pages preview / `GITHUB_CACHE` KV
- Desktop/mobile browser screenshots (local Pages dev optional)

## i18n key audit (#18)

24 flagged keys include Bangumi/Sponsor/Pagination strings still referenced by **protected** pages (`bangumi.astro`, `sponsor.astro`, `Pagination.astro`, etc.) via `I18nKey.*` — **not removed**. Dead CSS `#hueValue` rule removed; `GithubCardManager` `done` set removed.