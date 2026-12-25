# Issue #48 audit remediation evidence

Delivered via PR #49 (merged) · baseline **`dev @ 4cc5851`** (post–Issue #69 i18n).

## Tests (TDD)

| Suite | Count | Notes |
|-------|------:|-------|
| `pnpm test` (vitest) | **135** | incl. i18n + ghc suites on current `dev` |
| `pnpm test:ghc` | **76** | ghc-only slice |
| `pnpm test:code-groups` (Playwright) | **34** | desktop + mobile; GitHub cards, audit regression, code-groups |
| `src/utils/theme-color.test.ts` | 3 | readable link accent |

## Verification commands

```bash
pnpm install --frozen-lockfile
pnpm test:ghc
pnpm check
pnpm type-check
pnpm build
```

## GHC whitelist scan — draft posts (#03)

`github-ghc-scan.ts` uses `gray-matter` (same family as `remark-wiki-link`) with production rule `data.draft !== true`. Invalid frontmatter is **not** scanned (no manifest / build snapshot routes). Vitest covers `draft: true`, inline comments, `True`, quoted keys, `.md` / `.mdx`.

## Not verified this round

- Real Cloudflare Pages preview / `GITHUB_CACHE` KV
- Desktop/mobile browser screenshots (local Pages dev optional)

## i18n key audit (#18)

Removed **24** enum entries from `I18nKey` and all locale maps (`en`, `es`, `ja`, `ko`, `ru`, `zh_CN`, `zh_TW`). Re-verified on PR #49 follow-up: `rg 'Key\\.(searchSummary|untitled|bangumiTitle|…)'` over `src/` is empty — no component imports the deleted keys. Bangumi/Sponsor/Pagination **remaining** keys still power `bangumi.astro`, `sponsor.astro`, `Pagination.astro`. Dead CSS `#hueValue` removed.