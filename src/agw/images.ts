import {
	BGM_IMAGE_PREFIX,
	MAL_IMAGE_PREFIX,
	r2GetJson,
	r2PutJson,
} from "./r2-store";
import {
	cdnImageUrl,
	extFromContentType,
	imageIdFromUrl,
	isAllowedImageMime,
	isAllowedImageUrl,
	MAX_IMAGE_BYTES,
	rewriteImageUrlsInJson,
	type ImageProvider,
} from "./image-core";
import { cachedImageResponse } from "./cache-layer";

export type ImageIndexEntry = {
	sourceUrl: string;
	objectKey: string;
	contentType: string;
	etag?: string;
	bytes?: number;
};

export {
	cdnImageUrl,
	imageIdFromUrl,
	isAllowedImageUrl,
	rewriteImageUrlsInJson,
	rewriteToGatewayCdnUrls,
} from "./image-core";

export function imageObjectKey(
	provider: ImageProvider,
	imageId: string,
	ext: string,
): string {
	const prefix = provider === "bgm" ? BGM_IMAGE_PREFIX : MAL_IMAGE_PREFIX;
	return `${prefix}${imageId}.${ext}`;
}

export function imageIndexKey(provider: ImageProvider, imageId: string): string {
	return `meta/${provider}/images/${imageId}.json`;
}

/** Rewrite JSON image fields to same-origin CDN paths (no upstream prefetch). */
export async function rewriteLazyCdnUrls<T>(
	value: T,
	provider: ImageProvider,
): Promise<T> {
	const ids = new Map<string, string>();
	for (const url of collectUrls(value)) {
		if (!isAllowedImageUrl(url)) continue;
		ids.set(url, await imageIdFromUrl(url));
	}
	return rewriteImageUrlsInJson(value, (url) => {
		const id = ids.get(url);
		return id ? cdnImageUrl(provider, id) : null;
	}) as T;
}

function collectUrls(value: unknown, out: Set<string> = new Set()): Set<string> {
	if (typeof value === "string") {
		if (value.startsWith("https://")) out.add(value);
		return out;
	}
	if (Array.isArray(value)) {
		for (const v of value) collectUrls(v, out);
		return out;
	}
	if (value && typeof value === "object") {
		for (const v of Object.values(value)) collectUrls(v, out);
	}
	return out;
}

export async function fetchImageWithRedirects(
	sourceUrl: string,
	maxRedirects = 3,
): Promise<Response> {
	let current = sourceUrl;
	for (let i = 0; i <= maxRedirects; i++) {
		if (!isAllowedImageUrl(current)) {
			throw new Error("Image URL not allowlisted");
		}
		const resp = await fetch(current, {
			redirect: "manual",
			headers: { Accept: "image/*" },
		});
		if (resp.status >= 300 && resp.status < 400) {
			const location = resp.headers.get("Location");
			if (!location) throw new Error("Redirect without Location");
			current = new URL(location, current).href;
			continue;
		}
		return resp;
	}
	throw new Error("Too many redirects");
}

export async function storeImageFromUpstream(
	bucket: R2Bucket,
	provider: ImageProvider,
	sourceUrl: string,
): Promise<ImageIndexEntry | null> {
	if (!isAllowedImageUrl(sourceUrl)) return null;
	const imageId = await imageIdFromUrl(sourceUrl);
	const indexKey = imageIndexKey(provider, imageId);
	const existing = await r2GetJson<ImageIndexEntry>(bucket, indexKey);
	if (existing?.objectKey) {
		const head = await bucket.head(existing.objectKey);
		if (head) return existing;
	}

	try {
		const resp = await fetchImageWithRedirects(sourceUrl);
		if (!resp.ok || !resp.body) return existing ?? null;
		const finalUrl = resp.url;
		if (!isAllowedImageUrl(finalUrl)) return existing ?? null;

		const contentLength = Number(resp.headers.get("Content-Length") || "0");
		if (contentLength > MAX_IMAGE_BYTES) return existing ?? null;

		const contentType =
			resp.headers.get("Content-Type")?.split(";")[0]?.trim() ||
			"image/jpeg";
		if (!isAllowedImageMime(contentType)) return existing ?? null;

		const buffer = await resp.arrayBuffer();
		if (buffer.byteLength > MAX_IMAGE_BYTES) return existing ?? null;

		const ext = extFromContentType(contentType);
		const objectKey = imageObjectKey(provider, imageId, ext);
		await bucket.put(objectKey, buffer, {
			httpMetadata: { contentType },
		});
		const entry: ImageIndexEntry = {
			sourceUrl,
			objectKey,
			contentType,
			etag: resp.headers.get("etag") || undefined,
			bytes: buffer.byteLength,
		};
		await r2PutJson(bucket, indexKey, entry);
		return entry;
	} catch {
		return existing ?? null;
	}
}

export async function ensureImageCached(
	bucket: R2Bucket,
	provider: ImageProvider,
	sourceUrl: string,
): Promise<string | null> {
	const entry = await storeImageFromUpstream(bucket, provider, sourceUrl);
	if (entry) {
		const id = await imageIdFromUrl(sourceUrl);
		return cdnImageUrl(provider, id);
	}
	if (!isAllowedImageUrl(sourceUrl)) return null;
	return null;
}

export async function serveCdnImage(
	request: Request,
	bucket: R2Bucket | undefined,
	provider: ImageProvider,
	imageId: string,
): Promise<Response> {
	if (!bucket) {
		return new Response("Service unavailable", { status: 503 });
	}
	if (!/^[0-9a-f]{64}$/.test(imageId)) {
		return new Response("Bad request", { status: 400 });
	}

	return cachedImageResponse(request, `${provider}:${imageId}`, async () => {
		const index = await r2GetJson<ImageIndexEntry>(
			bucket,
			imageIndexKey(provider, imageId),
		);
		if (!index) {
			return new Response("Not found", { status: 404 });
		}

		let obj = index.objectKey
			? await bucket.get(index.objectKey)
			: null;
		if (!obj?.body && index.sourceUrl) {
			await storeImageFromUpstream(bucket, provider, index.sourceUrl);
			const refreshed = await r2GetJson<ImageIndexEntry>(
				bucket,
				imageIndexKey(provider, imageId),
			);
			if (refreshed?.objectKey) {
				obj = await bucket.get(refreshed.objectKey);
			}
		}

		if (!obj?.body) {
			if (isAllowedImageUrl(index.sourceUrl)) {
				return Response.redirect(index.sourceUrl, 302);
			}
			return new Response("Not found", { status: 404 });
		}

		const headers = new Headers();
		headers.set(
			"Content-Type",
			obj.httpMetadata?.contentType || index.contentType || "image/jpeg",
		);
		headers.set("Cache-Control", "public, max-age=86400, s-maxage=604800");
		headers.set("X-Cache", "MISS-R2");
		return new Response(obj.body, { status: 200, headers });
	});
}