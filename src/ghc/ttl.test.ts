import { describe, expect, it } from "vitest";
import { getTtlPolicy } from "./ttl";

const repoRoute = { kind: "repo" as const, owner: "o", repo: "r" };

describe("getTtlPolicy", () => {
	it("uses six hour repo freshness", () => {
		expect(getTtlPolicy(repoRoute, 200).freshSeconds).toBe(21_600);
	});

	it("does not cache rate limits", () => {
		expect(getTtlPolicy(repoRoute, 429).cacheable).toBe(false);
	});
});