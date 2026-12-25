import { describe, expect, it } from "vitest";
import type { GhcClientResult } from "./ghc-fetch";
import {
	type GithubRepoPayload,
	planRepoCardRefresh,
	REVOKED_REPO_TEXT,
} from "./github-repo-card-client";

describe("planRepoCardRefresh", () => {
	const payload: GithubRepoPayload = {
		description: "demo",
		language: "TS",
		forks: 1,
		stargazers_count: 9,
		license: { spdx_id: "MIT" },
	};

	it("applies fresh upstream data", () => {
		const result: GhcClientResult<GithubRepoPayload> = {
			outcome: "ok",
			data: payload,
		};
		expect(planRepoCardRefresh(result)).toEqual({
			action: "apply",
			data: payload,
		});
	});

	it("revokes on explicit denial", () => {
		expect(planRepoCardRefresh({ outcome: "denied", status: 403 })).toEqual({
			action: "revoked",
		});
		expect(planRepoCardRefresh({ outcome: "denied", status: 404 })).toEqual({
			action: "revoked",
		});
	});

	it("keeps static HTML when runtime is missing", () => {
		expect(planRepoCardRefresh({ outcome: "no-runtime" })).toEqual({
			action: "static",
		});
	});

	it("falls back to static HTML on network errors", () => {
		expect(planRepoCardRefresh({ outcome: "network" })).toEqual({
			action: "static",
		});
	});

	it("does not reuse stale text on revoked plan", () => {
		expect(REVOKED_REPO_TEXT.stars).toBe("—");
		expect(REVOKED_REPO_TEXT.description).toContain("unavailable");
	});
});
