const DEFAULT_BROWSER_TTL = 300;
const DEFAULT_EDGE_TTL = 3600;

export async function cachedJsonResponse(
	_request: Request,
	cacheKey: string,
	loader: () => Promise<Response>,
): Promise<Response> {
	const cache = caches.default;
	const cacheUrl = `https://agw-cache.internal/${encodeURIComponent(cacheKey)}`;
	const cacheRequest = new Request(cacheUrl, { method: "GET" });

	const hit = await cache.match(cacheRequest);
	if (hit) {
		const headers = new Headers(hit.headers);
		headers.set("X-Cache", "HIT-L1");
		return new Response(hit.body, { status: hit.status, headers });
	}

	const response = await loader();
	if (response.status !== 200) {
		return response;
	}

	const headers = new Headers(response.headers);
	headers.set(
		"Cache-Control",
		`public, max-age=${DEFAULT_BROWSER_TTL}, s-maxage=${DEFAULT_EDGE_TTL}`,
	);
	headers.set("X-Cache", "MISS-L1");
	const toStore = new Response(await response.clone().arrayBuffer(), {
		status: 200,
		headers,
	});
	await cache.put(cacheRequest, toStore);
	return toStore;
}

export async function cachedImageResponse(
	request: Request,
	cacheKey: string,
	loader: () => Promise<Response>,
): Promise<Response> {
	return cachedJsonResponse(request, `img:${cacheKey}`, loader);
}