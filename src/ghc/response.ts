import { BROWSER_MAX_AGE_SECONDS } from "./ttl";

export function jsonError(status: number, message: string): Response {
	return new Response(JSON.stringify({ error: message }), {
		status,
		headers: {
			"Content-Type": "application/json; charset=utf-8",
		},
	});
}

export function headFromResponse(response: Response): Response {
	return new Response(null, {
		status: response.status,
		headers: response.headers,
	});
}

export function applyBrowserCache(
	headers: Headers,
	ttlSeconds: number,
	staleSeconds: number,
	cacheStatus: string,
	cacheKey: string,
): Headers {
	const next = new Headers(headers);
	const maxAge = Math.min(BROWSER_MAX_AGE_SECONDS, Math.max(0, ttlSeconds));
	next.set(
		"Cache-Control",
		`public, max-age=${maxAge}, s-maxage=${ttlSeconds}, stale-while-revalidate=${staleSeconds}`,
	);
	next.set("X-Cache", cacheStatus);
	next.set("X-Cache-Key", cacheKey);
	return next;
}
