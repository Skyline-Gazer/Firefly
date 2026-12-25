import type { GhcClientResult } from "./ghc-fetch";

export type ContentsPayload = {
	ok: true;
	content: string;
	sha: string;
	commitSha: string;
	commitMessage: string;
	commitDate: string | null;
	blobUrl: string;
	language: string | null;
	startLine: number;
	endLine: number;
};

export type FileCardTextSnapshot = {
	content: string;
	message: string;
	date: string;
	href: string;
};

export const REVOKED_FILE_TEXT: FileCardTextSnapshot = {
	content: "File unavailable",
	message: "Access revoked",
	date: "",
	href: "",
};

export type FileCardRefreshPlan =
	| { action: "apply"; data: ContentsPayload }
	| { action: "revoked" }
	| { action: "static" }
	| { action: "noop" };

export function planFileCardRefresh(
	result: GhcClientResult<ContentsPayload>,
): FileCardRefreshPlan {
	if (result.outcome === "ok" && result.data.ok) {
		return { action: "apply", data: result.data };
	}
	if (result.outcome === "denied") {
		return { action: "revoked" };
	}
	if (result.outcome === "no-runtime" || result.outcome === "network") {
		return { action: "static" };
	}
	if (result.outcome === "ok" && !result.data.ok) {
		return { action: "revoked" };
	}
	return { action: "noop" };
}
