import { siteConfig } from "@/config";

/** Bangumi API base without `/v0` — append `/v0/users/...` when fetching. */
export function resolveBangumiApiBase(mode: "static" | "dynamic"): string {
	const upstream =
		siteConfig.bangumi?.apiUrl?.replace(/\/$/, "") || "https://api.bgm.tv";
	if (!siteConfig.animeGateway?.enabled) {
		return upstream;
	}
	if (mode === "dynamic") {
		return "/agw/bgm";
	}
	return upstream;
}

/** MAL API base used at build time (gateway is server-side only). */
export function resolveMalApiBase(): string {
	return (
		siteConfig.mal?.apiUrl?.replace(/\/$/, "") ||
		"https://api.myanimelist.net/v2"
	);
}