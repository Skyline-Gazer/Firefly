import type { GhcClientResult } from "./ghc-fetch";

export interface GithubRepoPayload {
	description: string | null;
	language: string | null;
	forks: number;
	stargazers_count: number;
	license?: { spdx_id?: string } | null;
	owner?: { login?: string };
}

export type RepoCardTextSnapshot = {
	stars: string;
	forks: string;
	description: string;
	language: string;
	license: string;
};

export const REVOKED_REPO_TEXT: RepoCardTextSnapshot = {
	stars: "—",
	forks: "—",
	description: "Repository unavailable",
	language: "Unavailable",
	license: "no-license",
};

export type RepoCardRefreshPlan =
	| { action: "apply"; data: GithubRepoPayload }
	| { action: "revoked" }
	| { action: "static" }
	| { action: "noop" };

export function planRepoCardRefresh(
	result: GhcClientResult<GithubRepoPayload>,
): RepoCardRefreshPlan {
	if (result.outcome === "ok") {
		return { action: "apply", data: result.data };
	}
	if (result.outcome === "denied") {
		return { action: "revoked" };
	}
	if (result.outcome === "no-runtime" || result.outcome === "network") {
		return { action: "static" };
	}
	return { action: "noop" };
}

export function repoPayloadToText(
	data: GithubRepoPayload,
): RepoCardTextSnapshot {
	return {
		stars: String(data.stargazers_count),
		forks: String(data.forks),
		description: data.description?.replace(/:[a-zA-Z0-9_]+:/g, "") ?? "",
		language: data.language ?? "Unavailable",
		license: data.license?.spdx_id || "no-license",
	};
}
