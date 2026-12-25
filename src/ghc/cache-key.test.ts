import { describe, expect, it } from "vitest";
import { buildCacheKey } from "./cache";

describe("buildCacheKey", () => {
	it("versions cache namespace", () => {
		const key = buildCacheKey({ kind: "repo", owner: "a", repo: "b" });
		expect(key.startsWith("ghc:v2:")).toBe(true);
	});
});
