import {
	BGM_IMAGE_PREFIX,
	MAL_IMAGE_PREFIX,
	r2GetJson,
	r2PutJson,
} from "./r2-store";

const BGM_HOSTS = new Set([
	"lain.bgm.tv",
	"bgm.tv",
	"api.bgm.tv",
	"api.bangumi.one",
	"api.bangumi.pro",
]);
const MAL_HOSTS = new Set(["cdn.myanimelist.net", "myanimelist.net"]);

type ImageIndexEntry = {
	sourceUrl: string;
	contentType: string;
	etag?: string;
};

export function cdnImageUrl(provider: "bgm" | "mal", imageId: string): string {
	return `/agw/cdn/${provider}/${imageId}`;
}

export function isAllowedImageUrl(url: string): boolean {
	try {
		const u = new URL(url);
		if (u.protocol !== "https:") return false;
		if (BGM_HOSTS.has(u.hostname) || MAL_HOSTS.has(u.hostname)) return true;
		return false;
	} catch {
		return false;
	}
}

export function imageIdFromUrl(url: string): string {
	const digest = stableHash(url);
	return digest;
}

function stableHash(input: string): string {
	let h = 2166136261;
	for (let i = 0; i < input.length; i++) {
		h ^= input.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return (h >>> 0).toString(16).padStart(8, "0");
}

export function imageObjectKey(
	provider: "bgm" | "mal",
	imageId: string,
	ext: string,
): string {
	const prefix = provider === "bgm" ? BGM_IMAGE_PREFIX : MAL_IMAGE_PREFIX;
	return `${prefix}${imageId}.${ext}`;
}

export function imageIndexKey(
	provider: "bgm" | "mal",
	imageId: string,
): string {
	return `meta/${provider}/images/${imageId}.json`;
}

export async function ensureImageCached(
	bucket: R2Bucket,
	provider: "bgm" | "mal",
	sourceUrl: string,
): Promise<string | null> {
	if (!isAllowedImageUrl(sourceUrl)) return null;
	const imageId = imageIdFromUrl(sourceUrl);
	const indexKey = imageIndexKey(provider, imageId);
	const existing = await r2GetJson<ImageIndexEntry>(bucket, indexKey);
	if (existing) {
		return cdnImageUrl(provider, imageId);
	}

	const resp = await fetch(sourceUrl, {
		redirect: "follow",
		headers: { Accept: "image/*" },
	});
	if (!resp.ok || !resp.body) return null;
	const finalUrl = resp.url;
	if (!isAllowedImageUrl(finalUrl)) return null;

	const contentType = resp.headers.get("Content-Type") || "image/jpeg";
	const ext = extFromContentType(contentType);
	const objectKey = imageObjectKey(provider, imageId, ext);
	await bucket.put(objectKey, resp.body, {
		httpMetadata: { contentType },
	});
	await r2PutJson(bucket, indexKey, {
		sourceUrl,
		contentType,
		etag: resp.headers.get("etag") || undefined,
	} satisfies ImageIndexEntry);
	return cdnImageUrl(provider, imageId);
}

export function rewriteImageUrlsInJson(
	value: unknown,
	rewrite: (url: string) => string | null,
): unknown {
	if (typeof value === "string") {
		if (value.startsWith("https://") && rewrite(value)) {
			return rewrite(value) ?? value;
		}
		return value;
	}
	if (Array.isArray(value)) {
		return value.map((v) => rewriteImageUrlsInJson(v, rewrite));
	}
	if (value && typeof value === "object") {
		const out: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(value)) {
			out[k] = rewriteImageUrlsInJson(v, rewrite);
		}
		return out;
	}
	return value;
}

function extFromContentType(ct: string): string {
	if (ct.includes("png")) return "png";
	if (ct.includes("webp")) return "webp";
	if (ct.includes("gif")) return "gif";
	return "jpg";
}

export async function serveCdnImage(
	bucket: R2Bucket | undefined,
	provider: "bgm" | "mal",
	imageId: string,
): Promise<Response> {
	if (!bucket) {
		return new Response("Service unavailable", { status: 503 });
	}
	const index = await r2GetJson<ImageIndexEntry>(
		bucket,
		imageIndexKey(provider, imageId),
	);
	if (!index) {
		return new Response("Not found", { status: 404 });
	}
	for (const ext of ["jpg", "png", "webp", "gif"]) {
		const key = imageObjectKey(provider, imageId, ext);
		const obj = await bucket.get(key);
		if (obj) {
			const headers = new Headers();
			headers.set(
				"Content-Type",
				obj.httpMetadata?.contentType ||
					index.contentType ||
					"application/octet-stream",
			);
			headers.set("Cache-Control", "public, max-age=86400, s-maxage=604800");
			headers.set("X-Cache", "HIT-R2");
			return new Response(obj.body, { status: 200, headers });
		}
	}
	return new Response("Not found", { status: 404 });
}