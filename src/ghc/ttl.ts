import type { GhcRoute } from "./types";

export const BROWSER_MAX_AGE_SECONDS: number = 30 * 60;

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
		return { freshSeconds: 86_400, staleSeconds: 1_209_600, cacheable: true };
	}

	if (route.kind === "commits") {
		return { freshSeconds: 3_600, staleSeconds: 604_800, cacheable: true };
	}

	return { freshSeconds: 604_800, staleSeconds: 2_592_000, cacheable: true };
}