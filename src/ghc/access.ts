export type SameOriginDecision =
	| { allowed: true }
	| { allowed: false; reason: string };

/** Same-origin only — no CORS allowances. */
export function evaluateSameOriginAccess(request: Request): SameOriginDecision {
	const url = new URL(request.url);
	const origin = request.headers.get("Origin");
	if (origin && origin !== url.origin) {
		return { allowed: false, reason: "origin_not_same_site" };
	}

	const secFetchSite = request.headers.get("Sec-Fetch-Site");
	if (
		secFetchSite &&
		secFetchSite !== "same-origin" &&
		secFetchSite !== "none"
	) {
		return { allowed: false, reason: "sec_fetch_site_not_allowed" };
	}

	return { allowed: true };
}

export function sameOriginResponseHeaders(): Headers {
	const headers = new Headers();
	headers.set("Cross-Origin-Resource-Policy", "same-origin");
	headers.set("X-Content-Type-Options", "nosniff");
	return headers;
}

export function withSameOriginHeaders(response: Response): Response {
	const headers = new Headers(response.headers);
	for (const [key, value] of sameOriginResponseHeaders()) {
		headers.set(key, value);
	}
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
}
