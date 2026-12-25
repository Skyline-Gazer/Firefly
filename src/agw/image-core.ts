const BGM_HOSTS = new Set([
	"lain.bgm.tv",
	"bgm.tv",
	"api.bgm.tv",
	"api.bangumi.one",
	"api.bangumi.pro",
]);
const MAL_HOSTS = new Set(["cdn.myanimelist.net", "myanimelist.net"]);

export const MAX_IMAGE_BYTES: number = 8 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = new Set([
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/gif",
]);

export type ImageProvider = "bgm" | "mal";

export function cdnImageUrl(provider: ImageProvider, imageId: string): string {
	return `/agw/cdn/${provider}/${imageId}`;
}

export function isAllowedImageUrl(url: string): boolean {
	try {
		const u = new URL(url);
		if (u.protocol !== "https:") return false;
		return BGM_HOSTS.has(u.hostname) || MAL_HOSTS.has(u.hostname);
	} catch {
		return false;
	}
}

export async function imageIdFromUrl(url: string): Promise<string> {
	const digest = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(url),
	);
	return [...new Uint8Array(digest)]
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
}

export function isAllowedImageMime(contentType: string): boolean {
	const base = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
	return ALLOWED_IMAGE_MIME.has(base);
}

export function extFromContentType(ct: string): string {
	const base = ct.split(";")[0]?.trim().toLowerCase() ?? "";
	if (base === "image/png") return "png";
	if (base === "image/webp") return "webp";
	if (base === "image/gif") return "gif";
	return "jpg";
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

/** Map allowlisted upstream URLs to same-origin CDN paths; others unchanged. */
export async function rewriteToGatewayCdnUrls<T>(
	value: T,
	provider: ImageProvider,
): Promise<T> {
	const idCache = new Map<string, string>();
	for (const url of collectHttpsUrls(value)) {
		if (!isAllowedImageUrl(url)) continue;
		idCache.set(url, await imageIdFromUrl(url));
	}
	return rewriteImageUrlsInJson(value, (url) => {
		if (!isAllowedImageUrl(url)) return null;
		const id = idCache.get(url);
		return id ? cdnImageUrl(provider, id) : null;
	}) as T;
}

function collectHttpsUrls(value: unknown, out: Set<string> = new Set()): Set<string> {
	if (typeof value === "string") {
		if (value.startsWith("https://")) out.add(value);
		return out;
	}
	if (Array.isArray(value)) {
		for (const v of value) collectHttpsUrls(v, out);
		return out;
	}
	if (value && typeof value === "object") {
		for (const v of Object.values(value)) collectHttpsUrls(v, out);
	}
	return out;
}