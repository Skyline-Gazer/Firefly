import { describe, expect, it } from "vitest";
import { getTtlPolicy, isPinnedCommitRef } from "./ttl";

const repoRoute = { kind: "repo" as const, owner: "o", repo: "r" };

describe("isPinnedCommitRef", () => {
	it("detects full commit shas", () => {
		expect(isPinnedCommitRef("87e6637afc0cd0ed7e2958bf6ee6a11cef83fe3d")).toBe(
			true,
		);
	});

	it("treats branch names as mutable refs", () => {
		expect(isPinnedCommitRef("dev")).toBe(false);
		expect(isPinnedCommitRef("main")).toBe(false);
		expect(isPinnedCommitRef("deadbeef")).toBe(false);
	});
});

describe("getTtlPolicy", () => {
	it("uses six hour repo freshness", () => {
		expect(getTtlPolicy(repoRoute, 200).freshSeconds).toBe(21_600);
	});

	it("does not cache rate limits", () => {
		expect(getTtlPolicy(repoRoute, 429).cacheable).toBe(false);
	});

	it("uses one hour freshness for mutable file refs", () => {
		const route = {
			kind: "contents" as const,
			owner: "o",
			repo: "r",
			path: "f.txt",
			ref: "dev",
		};
		expect(getTtlPolicy(route, 200).freshSeconds).toBe(3_600);
	});

	it("uses long cache for pinned commit file refs", () => {
		const route = {
			kind: "contents" as const,
			owner: "o",
			repo: "r",
			path: "f.txt",
			ref: "87e6637afc0cd0ed7e2958bf6ee6a11cef83fe3d",
		};
		expect(getTtlPolicy(route, 200).freshSeconds).toBe(86_400);
	});

	it("uses one hour freshness when file ref is omitted", () => {
		const route = {
			kind: "contents" as const,
			owner: "o",
			repo: "r",
			path: "f.txt",
		};
		expect(getTtlPolicy(route, 200).freshSeconds).toBe(3_600);
	});
});
