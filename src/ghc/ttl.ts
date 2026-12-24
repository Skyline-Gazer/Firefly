import type { GhcRoute } from "./types";

export const BROWSER_MAX_AGE_SECONDS: number = 30 * 60;

/** Immutable Git object id (commit SHA), not a branch or tag name. */
export function isPinnedCommitRef(ref: string | undefined): boolean {
	if (!ref) return false;
	return /^[0-9a-f]{7,40}$/i.test(ref);
}

export function getTtlPolicy(
	route: GhcRoute,
	status: number,
): { freshSeconds: number; staleSeconds: number; cacheable: boolean } {
	if (status === 404) {
		return { freshSeconds: 600, staleSeconds: 86_400, cacheable: true };
	}

	if (status !== 200) {
		return { freshSeconds: 0, staleSeconds: 0, cacheable: false };
	}

	if (route.kind === "repo") {
		return { freshSeconds: 21_600, staleSeconds: 604_800, cacheable: true };
	}

	if (route.kind === "contents") {
		if (isPinnedCommitRef(route.ref)) {
			return { freshSeconds: 86_400, staleSeconds: 1_209_600, cacheable: true };
		}
		return { freshSeconds: 3_600, staleSeconds: 604_800, cacheable: true };
	}

	if (route.kind === "commits") {
		return { freshSeconds: 3_600, staleSeconds: 604_800, cacheable: true };
	}

	return { freshSeconds: 604_800, staleSeconds: 2_592_000, cacheable: true };
}