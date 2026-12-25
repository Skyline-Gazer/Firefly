export function jsonError(status: number, message: string): Response {
	return new Response(JSON.stringify({ error: message }), {
		status,
		headers: { "Content-Type": "application/json; charset=utf-8" },
	});
}

export function jsonOk(body: unknown, headers?: HeadersInit): Response {
	const h = new Headers(headers);
	if (!h.has("Content-Type")) {
		h.set("Content-Type", "application/json; charset=utf-8");
	}
	return new Response(JSON.stringify(body), { status: 200, headers: h });
}

export function headFromResponse(response: Response): Response {
	return new Response(null, {
		status: response.status,
		headers: response.headers,
	});
}