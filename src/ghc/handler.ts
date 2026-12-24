import {
	evaluateSameOriginAccess,
	withSameOriginHeaders,
} from "./access";
import { handleCachedRoute } from "./cache";
import manifest from "../constants/github-ghc-manifest.json" with {
	type: "json",
};
import { headFromResponse, jsonError } from "./response";
import { parseGhcRequest, resolveWhitelistedRoute } from "./router";
import type { GhcBindings, GhcManifest } from "./types";

type ExecutionContext = {
	waitUntil: (promise: Promise<unknown>) => void;
};

export async function handleGhcRequest(
	request: Request,
	env: GhcBindings,
	ctx: ExecutionContext,
): Promise<Response> {
	const access = evaluateSameOriginAccess(request);
	if (!access.allowed) {
		return withSameOriginHeaders(
			jsonError(403, "Cross-origin access is not allowed."),
		);
	}

	if (request.method !== "GET" && request.method !== "HEAD") {
		return withSameOriginHeaders(jsonError(405, "Method not allowed."));
	}

	const url = new URL(request.url);
	const parsed = parseGhcRequest(url);
	if (!parsed.ok) {
		return withSameOriginHeaders(jsonError(parsed.status, parsed.message));
	}

	const whitelist = manifest as GhcManifest;
	const resolved = resolveWhitelistedRoute(whitelist, parsed.resourceId);
	if (!resolved.ok) {
		return withSameOriginHeaders(
			jsonError(resolved.status, resolved.message),
		);
	}
	const route = resolved.route;

	const response = await handleCachedRoute(request, env, ctx, route);
	const final =
		request.method === "HEAD" ? headFromResponse(response) : response;
	return withSameOriginHeaders(final);
}