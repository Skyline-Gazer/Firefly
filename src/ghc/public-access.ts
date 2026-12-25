import type { GhcRoute } from "./types";

/** GitHub repo metadata must be world-readable; token must not expose private repos. */
export function assertPublicRepoMetadata(
	value: unknown,
): { ok: true } | { ok: false; status: number; message: string } {
	if (typeof value !== "object" || value === null) {
		return {
			ok: false,
			status: 502,
			message: "Invalid GitHub repository payload.",
		};
	}
	const record = value as Record<string, unknown>;
	if (record.private === true) {
		return {
			ok: false,
			status: 403,
			message: "Only public repositories may be published.",
		};
	}
	if (typeof record.private !== "boolean") {
		return {
			ok: false,
			status: 502,
			message: "Invalid GitHub repository payload.",
		};
	}
	const visibility = record.visibility;
	if (visibility !== undefined && visibility !== "public") {
		return {
			ok: false,
			status: 403,
			message: "Only public repositories may be published.",
		};
	}
	return { ok: true };
}

/** Do not serve stale cache when access was denied or resource is gone. */
export function canServeStaleFallback(
	upstreamStatus: number,
	route: GhcRoute,
): boolean {
	if (upstreamStatus === 403) return false;
	if (
		upstreamStatus === 404 &&
		(route.kind === "repo" ||
			route.kind === "contents" ||
			route.kind === "commits")
	) {
		return false;
	}
	return upstreamStatus === 429 || upstreamStatus >= 500;
}

export function isAccessDeniedStatus(status: number, route: GhcRoute): boolean {
	if (status === 403) return true;
	if (
		status === 404 &&
		(route.kind === "repo" ||
			route.kind === "contents" ||
			route.kind === "commits")
	) {
		return true;
	}
	return false;
}
