import { fetchContentsBundle } from "./contents-bundle";
import { fetchGithub } from "./github";
import type { CommitMeta } from "./contents-bundle";
import { normalizeUpstreamBody } from "./normalize";
import {
	canServeStaleFallback,
	isAccessDeniedStatus,
} from "./public-access";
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
	commitSha?: string;
};

const INTERNAL_CACHE_ORIGIN = "https://shigure-ghc.internal";
const MAX_JSON_BYTES = 1_000_000;
const MAX_AVATAR_BYTES = 512_000;
const inflightRefresh = new Map<string, Promise<Response>>();

export function buildCacheKey(route: GhcRoute): string {
	const parts = routeToCacheParts(route);
	return ["ghc", "v2", ...parts]
		.map((part) => encodeURIComponent(part))
		.join(":");
}

function mayServeStaleFallback(
	upstreamStatus: number,
	route: GhcRoute,
	fallback: CacheEnvelope | undefined,
): fallback is CacheEnvelope {
	return (
		!!fallback &&
		canServeStaleFallback(upstreamStatus, route) &&
		!isAccessDeniedStatus(upstreamStatus, route)
	);
}

export async function handleCachedRoute(
	request: Request,
	env: GhcBindings,
	ctx: { waitUntil: (p: Promise<unknown>) => void },
	route: GhcRoute,
): Promise<Response> {
	const lookupKey = buildCacheKey(route);
	const l1Request = new Request(
		`${INTERNAL_CACHE_ORIGIN}/${encodeURIComponent(lookupKey)}`,
	);
	const cached = await caches.default.match(l1Request);
	if (cached) {
		return cached;
	}

	const now = Date.now();
	const kv = env.GITHUB_CACHE;
	let envelope: CacheEnvelope | null = null;
	if (kv) {
		try {
			const raw = await kv.get(lookupKey, "json");
			if (isCacheEnvelope(raw)) envelope = raw;
		} catch {
			envelope = null;
		}
	}

	if (envelope && envelope.freshUntil > now) {
		const response = envelopeToResponse(envelope, "HIT-KV", lookupKey);
		ctx.waitUntil(putL1(l1Request, envelope, lookupKey));
		return response;
	}

	const staleFallback =
		envelope && envelope.staleUntil > now ? envelope : undefined;

	let refresh = inflightRefresh.get(lookupKey);
	if (!refresh) {
		refresh = refreshCache(
			request,
			env,
			route,
			lookupKey,
			l1Request,
			staleFallback,
		).finally(() => {
			inflightRefresh.delete(lookupKey);
		});
		inflightRefresh.set(lookupKey, refresh);
	}
	return refresh;
}

async function refreshCache(
	request: Request,
	env: GhcBindings,
	route: GhcRoute,
	lookupKey: string,
	l1Request: Request,
	fallback?: CacheEnvelope,
): Promise<Response> {
	try {
		let upstream: Response;
		let commit: CommitMeta | undefined;

		if (route.kind === "contents") {
			const bundle = await fetchContentsBundle(route, env);
			if (!bundle.ok) {
				if (mayServeStaleFallback(bundle.status, route, fallback)) {
					return envelopeToResponse(fallback, "STALE", lookupKey);
				}
				return await denyAndPurge(env, lookupKey, l1Request, bundle.status);
			}
			commit = bundle.commit;
			upstream = bundle.contentsResponse;
		} else {
			upstream = await fetchGithub(route, env);
		}

		const ttl = getTtlPolicy(route, upstream.status);

		if (!ttl.cacheable || isAccessDeniedStatus(upstream.status, route)) {
			if (mayServeStaleFallback(upstream.status, route, fallback)) {
				return envelopeToResponse(fallback, "STALE", lookupKey);
			}
			return await denyAndPurge(env, lookupKey, l1Request, upstream.status);
		}

		const envelope = await upstreamToEnvelope(
			upstream,
			route,
			request,
			ttl,
			commit,
		);
		if (!envelope) {
			if (upstream.ok && route.kind === "repo") {
				await purgeStored(env, lookupKey, l1Request);
				return jsonError(403, "Only public repositories may be published.");
			}
			if (
				mayServeStaleFallback(upstream.status, route, fallback) &&
				!(upstream.ok && route.kind === "contents")
			) {
				return envelopeToResponse(fallback, "STALE", lookupKey);
			}
			await purgeStored(env, lookupKey, l1Request);
			return jsonError(502, "Failed to normalize upstream response.");
		}

		envelope.commitSha = commit?.sha;

		await storeEnvelope(env, lookupKey, l1Request, envelope, ttl);
		return envelopeToResponse(envelope, "MISS", lookupKey);
	} catch {
		if (fallback && canServeStaleFallback(504, route)) {
			return envelopeToResponse(fallback, "STALE", lookupKey);
		}
		return jsonError(
			504,
			"GitHub upstream did not respond and no stale cache is available.",
		);
	}
}

async function denyAndPurge(
	env: GhcBindings,
	key: string,
	l1Request: Request,
	status: number,
): Promise<Response> {
	await safePurgeStored(env, key, l1Request);
	return upstreamErrorResponse(status);
}

async function safePurgeStored(
	env: GhcBindings,
	key: string,
	l1Request: Request,
): Promise<void> {
	try {
		await caches.default.delete(l1Request);
	} catch {
		/* best-effort */
	}
	if (env.GITHUB_CACHE) {
		try {
			await env.GITHUB_CACHE.delete(key);
		} catch {
			/* best-effort */
		}
	}
}

async function purgeStored(
	env: GhcBindings,
	key: string,
	l1Request: Request,
): Promise<void> {
	await safePurgeStored(env, key, l1Request);
}

async function storeEnvelope(
	env: GhcBindings,
	lookupKey: string,
	l1Request: Request,
	envelope: CacheEnvelope,
	ttl: { freshSeconds: number; staleSeconds: number },
): Promise<void> {
	const kv = env.GITHUB_CACHE;
	if (kv) {
		try {
			await kv.put(lookupKey, JSON.stringify(envelope), {
				expirationTtl: ttl.freshSeconds + ttl.staleSeconds,
			});
		} catch {
			/* serve fresh response even when KV write fails */
		}
	}
	try {
		await putL1(l1Request, envelope, lookupKey);
	} catch {
		/* ignore L1 write failure */
	}
}

async function upstreamToEnvelope(
	upstream: Response,
	route: GhcRoute,
	request: Request,
	ttl: { freshSeconds: number; staleSeconds: number },
	commit?: CommitMeta,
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
		commit,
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
	const sMaxAge = cacheStatus === "STALE" ? stale : ttl;
	const headers = applyBrowserCache(
		new Headers(envelope.headers),
		ttl,
		sMaxAge,
		cacheStatus,
		cacheKey,
	);
	if (envelope.commitSha) {
		headers.set("X-GHC-Commit-Sha", envelope.commitSha);
	}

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