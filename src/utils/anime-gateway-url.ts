import { siteConfig } from "@/config";

function trimBase(url: string | undefined, fallback: string): string {
	return (url?.trim().replace(/\/$/, "") || fallback);
}

/** Same-origin or configured public origin for static build fetches. */
export function resolveBuildGatewayBase(): string {
	const fromEnv =
		typeof process !== "undefined"
			? process.env.AGW_BUILD_BASE_URL?.trim()
			: undefined;
	const fromConfig = siteConfig.animeGateway?.buildBaseUrl?.trim();
	const base = fromEnv || fromConfig || "";
	return base.replace(/\/$/, "");
}

export function isAnimeGatewayEnabled(): boolean {
	return siteConfig.animeGateway?.enabled === true;
}

/** Bangumi API base without `/v0` — append `/v0/users/...` when fetching. */
export function resolveBangumiApiBase(mode: "static" | "dynamic"): string {
	const upstream = trimBase(siteConfig.bangumi?.apiUrl, "https://api.bgm.tv");
	if (!isAnimeGatewayEnabled()) {
		return upstream;
	}
	if (mode === "dynamic") {
		return "/agw/bgm";
	}
	const buildBase = resolveBuildGatewayBase();
	return buildBase ? `${buildBase}/agw/bgm` : "/agw/bgm";
}

/** MAL API base (v2 prefix included in path segments as `/agw/mal/v2`). */
export function resolveMalApiBase(): string {
	const upstream = trimBase(
		siteConfig.mal?.apiUrl,
		"https://api.myanimelist.net/v2",
	);
	if (!isAnimeGatewayEnabled()) {
		return upstream;
	}
	const buildBase = resolveBuildGatewayBase();
	return buildBase ? `${buildBase}/agw/mal/v2` : "/agw/mal/v2";
}

export function resolveBangumiUpstreamBase(): string {
	return trimBase(siteConfig.bangumi?.apiUrl, "https://api.bgm.tv");
}

export function resolveMalUpstreamBase(): string {
	return trimBase(siteConfig.mal?.apiUrl, "https://api.myanimelist.net/v2");
}