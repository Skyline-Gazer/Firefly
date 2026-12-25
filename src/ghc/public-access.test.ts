import { describe, expect, it } from "vitest";
import {
	assertPublicRepoMetadata,
	canServeStaleFallback,
	isAccessDeniedStatus,
} from "./public-access";

describe("assertPublicRepoMetadata", () => {
	it("rejects private repositories", () => {
		expect(assertPublicRepoMetadata({ private: true }).ok).toBe(false);
	});

	it("accepts public repositories", () => {
		expect(assertPublicRepoMetadata({ private: false }).ok).toBe(true);
	});

	it("rejects internal visibility", () => {
		expect(
			assertPublicRepoMetadata({ private: false, visibility: "internal" }).ok,
		).toBe(false);
	});

	it("rejects empty metadata", () => {
		expect(assertPublicRepoMetadata({}).ok).toBe(false);
	});
});

describe("canServeStaleFallback", () => {
	const repo = { kind: "repo" as const, owner: "o", repo: "r" };

	it("never serves stale on 403", () => {
		expect(canServeStaleFallback(403, repo)).toBe(false);
	});

	it("never serves stale on 404 for repo routes", () => {
		expect(canServeStaleFallback(404, repo)).toBe(false);
	});

	it("allows stale on upstream 502", () => {
		expect(canServeStaleFallback(502, repo)).toBe(true);
	});

	it("does not treat normalize private-repo as stale-eligible 502 path", () => {
		expect(canServeStaleFallback(502, repo)).toBe(true);
		expect(canServeStaleFallback(403, repo)).toBe(false);
	});
});

describe("isAccessDeniedStatus", () => {
	it("treats 404 repo as access denied", () => {
		expect(
			isAccessDeniedStatus(404, { kind: "repo", owner: "o", repo: "r" }),
		).toBe(true);
	});

	it("treats 404 contents as access denied (no stale after delete)", () => {
		expect(
			isAccessDeniedStatus(404, {
				kind: "contents",
				owner: "o",
				repo: "r",
				path: "gone.txt",
				ref: "main",
			}),
		).toBe(true);
	});
});

describe("canServeStaleFallback contents", () => {
	const contents = {
		kind: "contents" as const,
		owner: "o",
		repo: "r",
		path: "f.txt",
		ref: "main",
	};

	it("never serves stale when repo turned private (403)", () => {
		expect(canServeStaleFallback(403, contents)).toBe(false);
	});
});
