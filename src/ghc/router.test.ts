import { describe, expect, it } from "vitest";
import { parseGhcRequest, resolveWhitelistedRoute } from "./router";
import type { GhcManifest } from "./types";

describe("parseGhcRequest", () => {
	it("parses resource id paths", () => {
		const parsed = parseGhcRequest(
			new URL("https://site.test/ghc/i/r0123456789abcdef"),
		);
		expect(parsed).toEqual({ ok: true, resourceId: "r0123456789abcdef" });
	});

	it("rejects query parameters", () => {
		const parsed = parseGhcRequest(
			new URL("https://site.test/ghc/i/r0123456789abcdef?ref=main"),
		);
		expect(parsed.ok).toBe(false);
	});

	it("rejects path-style github URLs", () => {
		const parsed = parseGhcRequest(
			new URL("https://site.test/ghc/repos/o/r/contents/x"),
		);
		expect(parsed.ok).toBe(false);
	});

	it("rejects invalid ids", () => {
		const parsed = parseGhcRequest(
			new URL("https://site.test/ghc/i/not-valid"),
		);
		expect(parsed.ok).toBe(false);
	});
});

describe("resolveWhitelistedRoute", () => {
	const manifest: GhcManifest = {
		version: 1,
		resources: {
			r0123456789abcdef: {
				route: { kind: "repo", owner: "o", repo: "r" },
			},
		},
	};

	it("resolves registered ids", () => {
		const resolved = resolveWhitelistedRoute(manifest, "r0123456789abcdef");
		expect(resolved.ok).toBe(true);
		if (resolved.ok) {
			expect(resolved.route.kind).toBe("repo");
		}
	});

	it("rejects unknown ids", () => {
		const resolved = resolveWhitelistedRoute(manifest, "rffffffffffffffff");
		expect(resolved.ok).toBe(false);
	});
});
