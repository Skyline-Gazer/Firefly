import { fetchGithub } from "./github";
import { normalizeUpstreamBody } from "./normalize";
import { applyBrowserCache, jsonError } from "./response";
import { routeToCacheParts } from "./route-parts";
import { BROWSER_MAX_AGE_SECONDS, getTtlPolicy } from "./ttl";
import type { GhcBindings, GhcRoute } from "./types";

export type CacheStatus = "HIT-L1" | "HIT-KV" | "MISS" | "STALE";

export type CacheEnvelope = {
	status: number;
	headers: Record<string, string>;
	body: string;
	bodyEncoding: "utf-8" | "base64";
	cachedAt: number;
	freshUntil: number;
	staleUntil: number;
};

const INTERNAL_CACHE_ORIGIN = "https://firefly-ghc.internal";
const MAX_JSON_BYTES = 1_000_000;
const MAX_AVATAR_BYTES = 512_000;

export function buildCacheKey(route: GhcRoute): string {
	return ["ghc", "v1", ...routeToCacheParts(route)]
		.map((part) => encodeURIComponent(part))
		.join(":");
}

export async function handleCachedRoute(
	request: Request,
	env: GhcBindings,
	ctx: { waitUntil: (p: Promise<unknown>) => void },
	route: GhcRoute,
): Promise<Response> {
	const cacheKey = buildCacheKey(route);
	const l1Request = new Request(
		`${INTERNAL_CACHE_ORIGIN}/${encodeURIComponent(cacheKey)}`,
	);
	const cached = await caches.default.match(l1Request);
	if (cached) {
		return cached;
	}

	const now = Date.now();
	const kv = env.GITHUB_CACHE;
	let envelope: CacheEnvelope | null = null;
	if (kv) {
		const raw = await kv.get(cacheKey, "json");
		if (isCacheEnvelope(raw)) envelope = raw;
	}

	if (envelope && envelope.freshUntil > now) {
		const response = envelopeToResponse(envelope, "HIT-KV", cacheKey);
		ctx.waitUntil(putL1(l1Request, envelope, cacheKey));
		return response;
	}

	if (envelope && envelope.staleUntil > now) {
		ctx.waitUntil(
			refreshCache(request, env, route, cacheKey, l1Request, envelope),
		);
		return envelopeToResponse(envelope, "STALE", cacheKey);
	}

	return refreshCache(
		request,
		env,
		route,
		cacheKey,
		l1Request,
		envelope ?? undefined,
	);
}

async function refreshCache(
	request: Request,
	env: GhcBindings,
	route: GhcRoute,
	cacheKey: string,
	l1Request: Request,
	fallback?: CacheEnvelope,
): Promise<Response> {
	try {
		const upstream = await fetchGithub(route, env);
		const ttl = getTtlPolicy(route, upstream.status);

		if (!ttl.cacheable) {
			if (fallback) {
				return envelopeToResponse(fallback, "STALE", cacheKey);
			}
			return upstreamErrorResponse(upstream.status);
		}

		const envelope = await upstreamToEnvelope(
			upstream,
			route,
			request,
			ttl,
		);
		if (!envelope) {
			if (fallback) return envelopeToResponse(fallback, "STALE", cacheKey);
			return jsonError(502, "Failed to normalize upstream response.");
		}

		const kv = env.GITHUB_CACHE;
		if (kv) {
			await kv.put(cacheKey, JSON.stringify(envelope), {
				expirationTtl: ttl.freshSeconds + ttl.staleSeconds,
			});
		}
		await putL1(l1Request, envelope, cacheKey);
		return envelopeToResponse(envelope, "MISS", cacheKey);
	} catch {
		if (fallback) {
			return envelopeToResponse(fallback, "STALE", cacheKey);
		}
		return jsonError(
			504,
			"GitHub upstream did not respond and no stale cache is available.",
		);
	}
}

async function upstreamToEnvelope(
	upstream: Response,
	route: GhcRoute,
	request: Request,
	ttl: { freshSeconds: number; staleSeconds: number },
): Promise<CacheEnvelope | null> {
	const maxBytes = route.kind === "avatar" ? MAX_AVATAR_BYTES : MAX_JSON_BYTES;
	const body = await readBoundedBody(upstream, maxBytes);
	const contentType =
		upstream.headers.get("Content-Type") ??
		(route.kind === "avatar"
			? "image/png"
			: "application/json; charset=utf-8");

	const normalized = normalizeUpstreamBody(
		route,
		body,
		contentType,
		new URL(request.url).origin,
	);

	if ("error" in normalized) {
		return null;
	}

	const now = Date.now();
	const encoding: CacheEnvelope["bodyEncoding"] =
		route.kind === "avatar" ? "base64" : "utf-8";

	const envelope: CacheEnvelope = {
		status: upstream.status,
		headers: {
			"Content-Type":
				route.kind === "contents"
					? "application/json; charset=utf-8"
					: contentType,
		},
		body: encodeBody(normalized, encoding),
		bodyEncoding: encoding,
		cachedAt: now,
		freshUntil: now + ttl.freshSeconds * 1000,
		staleUntil: now + (ttl.freshSeconds + ttl.staleSeconds) * 1000,
	};

	return envelope;
}

async function readBoundedBody(
	response: Response,
	maxBytes: number,
): Promise<Uint8Array> {
	const contentLength = response.headers.get("Content-Length");
	if (contentLength !== null && Number(contentLength) > maxBytes) {
		throw new Error("Upstream response is too large to cache.");
	}
	const body = new Uint8Array(await response.arrayBuffer());
	if (body.byteLength > maxBytes) {
		throw new Error("Upstream response is too large to cache.");
	}
	return body;
}

function envelopeToResponse(
	envelope: CacheEnvelope,
	cacheStatus: CacheStatus,
	cacheKey: string,
): Response {
	const ttl = Math.max(
		0,
		Math.floor((envelope.freshUntil - Date.now()) / 1000),
	);
	const stale = Math.max(
		0,
		Math.floor(
			(envelope.staleUntil - Math.max(Date.now(), envelope.freshUntil)) / 1000,
		),
	);
	const headers = applyBrowserCache(
		new Headers(envelope.headers),
		ttl || BROWSER_MAX_AGE_SECONDS,
		stale,
		cacheStatus,
		cacheKey,
	);

	const body = decodeBody(envelope);
	return new Response(body as BodyInit, {
		status: envelope.status,
		headers,
	});
}

async function putL1(
	request: Request,
	envelope: CacheEnvelope,
	cacheKey: string,
): Promise<void> {
	await caches.default.put(
		request,
		envelopeToResponse(envelope, "HIT-L1", cacheKey),
	);
}

function upstreamErrorResponse(status: number): Response {
	if (status === 403 || status === 429) {
		return jsonError(status, "GitHub rate limit or access restriction.");
	}
	if (status >= 500) {
		return jsonError(502, "GitHub upstream temporary error.");
	}
	return jsonError(status, "GitHub upstream returned an uncached response.");
}

function encodeBody(
	body: Uint8Array,
	encoding: CacheEnvelope["bodyEncoding"],
): string {
	if (encoding === "utf-8") {
		return new TextDecoder().decode(body);
	}
	let binary = "";
	for (const byte of body) {
		binary += String.fromCharCode(byte);
	}
	return btoa(binary);
}

function decodeBody(envelope: CacheEnvelope): Uint8Array | string {
	if (envelope.bodyEncoding === "utf-8") {
		return envelope.body;
	}
	const binary = atob(envelope.body);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

function isCacheEnvelope(value: unknown): value is CacheEnvelope {
	if (typeof value !== "object" || value === null) return false;
	const envelope = value as Partial<CacheEnvelope>;
	return (
		typeof envelope.status === "number" &&
		typeof envelope.body === "string" &&
		(envelope.bodyEncoding === "utf-8" ||
			envelope.bodyEncoding === "base64") &&
		typeof envelope.cachedAt === "number" &&
		typeof envelope.freshUntil === "number" &&
		typeof envelope.staleUntil === "number" &&
		typeof envelope.headers === "object" &&
		envelope.headers !== null
	);
}