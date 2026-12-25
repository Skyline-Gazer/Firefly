import { siteConfig } from "@/config";
import { resolveBangumiApiBase, resolveMalApiBase } from "./anime-gateway-url";

type BootstrapResult<T> = { data: T; source: "gateway" | "upstream" };

/** Fetch JSON with gateway-first bootstrap when anime gateway is enabled. */
export async function fetchJsonWithGatewayBootstrap<T>(
	gatewayUrl: string,
	upstreamUrl: string,
	gatewayInit?: RequestInit,
	upstreamInit?: RequestInit,
): Promise<BootstrapResult<T>> {
	const upInit = upstreamInit ?? gatewayInit;
	if (!siteConfig.animeGateway?.enabled) {
		const response = await fetch(upstreamUrl, upInit);
		if (!response.ok) {
			throw new Error(`Upstream ${response.status}: ${upstreamUrl}`);
		}
		return { data: (await response.json()) as T, source: "upstream" };
	}

	try {
		const response = await fetch(gatewayUrl, gatewayInit);
		if (response.ok) {
			return { data: (await response.json()) as T, source: "gateway" };
		}
		if (response.status === 503 || response.status === 502) {
			console.warn(
				`[AGW] Gateway unavailable (${response.status}), bootstrap via upstream`,
			);
			const fallback = await fetch(upstreamUrl, upInit);
			if (!fallback.ok) {
				throw new Error(`Bootstrap upstream ${fallback.status}: ${upstreamUrl}`);
			}
			return { data: (await fallback.json()) as T, source: "upstream" };
		}
		throw new Error(`Gateway ${response.status}: ${gatewayUrl}`);
	} catch (err) {
		if (!siteConfig.animeGateway?.enabled) throw err;
		console.warn("[AGW] Gateway fetch failed, bootstrap via upstream", err);
		const fallback = await fetch(upstreamUrl, upInit);
		if (!fallback.ok) {
			throw new Error(`Bootstrap upstream ${fallback.status}: ${upstreamUrl}`);
		}
		return { data: (await fallback.json()) as T, source: "upstream" };
	}
}

export function bangumiCollectionsUrls(
	username: string,
	subjectType: number,
	limit: number,
	offset: number,
	mode: "static" | "dynamic",
): { gateway: string; upstream: string } {
	const base = resolveBangumiApiBase(mode);
	const path = `/v0/users/${encodeURIComponent(username)}/collections?subject_type=${subjectType}&limit=${limit}&offset=${offset}`;
	const upstreamBase =
		siteConfig.bangumi?.apiUrl?.replace(/\/$/, "") || "https://api.bgm.tv";
	return {
		gateway: `${base}${path}`,
		upstream: `${upstreamBase}${path}`,
	};
}

export function malListUrls(
	username: string,
	endpoint: "animelist" | "mangalist",
	query: string,
): { gateway: string; upstream: string } {
	const gatewayBase = resolveMalApiBase();
	const upstreamBase =
		siteConfig.mal?.apiUrl?.replace(/\/$/, "") ||
		"https://api.myanimelist.net/v2";
	const path = `/users/${encodeURIComponent(username)}/${endpoint}?${query}`;
	return {
		gateway: `${gatewayBase}${path}`,
		upstream: `${upstreamBase}${path}`,
	};
}