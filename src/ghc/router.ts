import { isValidResourceId } from "./ids";
import { decodePathSegment } from "./path-validation";
import type { GhcManifest } from "./types";

export const GHC_PREFIX = "/ghc";

export type ParsedGhcRequest =
	| { ok: true; resourceId: string }
	| { ok: false; status: number; message: string };

export function parseGhcRequest(url: URL): ParsedGhcRequest {
	if (url.search && url.searchParams.toString().length > 0) {
		return {
			ok: false,
			status: 400,
			message: "Query parameters are not allowed on /ghc endpoints.",
		};
	}

	if (!url.pathname.startsWith(`${GHC_PREFIX}/`)) {
		return { ok: false, status: 404, message: "Not found." };
	}

	const rest = url.pathname.slice(GHC_PREFIX.length + 1);
	const segments = rest.split("/").map((segment) => decodePathSegment(segment));

	if (segments.some((segment) => segment === null)) {
		return {
			ok: false,
			status: 400,
			message: "Invalid percent encoding in path.",
		};
	}

	const safe = segments as string[];
	if (safe.length !== 2 || safe[0] !== "i") {
		return {
			ok: false,
			status: 404,
			message: "Unsupported GitHub cache endpoint.",
		};
	}

	const resourceId = safe[1];
	if (!isValidResourceId(resourceId)) {
		return { ok: false, status: 400, message: "Invalid resource id." };
	}

	return { ok: true, resourceId };
}

export type WhitelistResult =
	| { ok: false; status: number; message: string }
	| {
			ok: true;
			resourceId: string;
			route: GhcManifest["resources"][string]["route"];
	  };

export function resolveWhitelistedRoute(
	manifest: GhcManifest,
	resourceId: string,
): WhitelistResult {
	const entry = manifest.resources[resourceId];
	if (!entry) {
		return {
			ok: false,
			status: 404,
			message: "Resource is not published on this site.",
		};
	}
	return { ok: true, resourceId, route: entry.route };
}
