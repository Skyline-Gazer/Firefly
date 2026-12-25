import type { MalListItem } from "../../types/mal";
import type { AgwBindings } from "../types";
import {
	malActivePointerKey,
	publishSnapshot,
	readActiveSnapshot,
} from "../r2-store";
import type { MalListRoute } from "../router";
import { jsonOk } from "../response";
import { ensureImageCached, rewriteImageUrlsInJson } from "../images";
import { fetchMalListAll } from "./upstream";
import { cachedJsonResponse } from "../cache-layer";

const MAL_SNAPSHOT_PREFIX = "mal/snapshots/";

export async function handleMalList(
	request: Request,
	env: AgwBindings,
	route: MalListRoute,
	gatewayOrigin: string,
): Promise<Response> {
	const kind = route.kind === "mangalist" ? "manga" : "anime";
	const cacheKey = `mal:${route.username}:${kind}:${route.fields}:${route.limit}:${route.offset}`;

	return cachedJsonResponse(request, cacheKey, async () => {
		const bucket = env.ANIME_CACHE;
		const pointerKey = malActivePointerKey(route.username, kind);
		let snapshot = await readActiveSnapshot<MalListItem[]>(
			bucket,
			pointerKey,
		);

		const clientId = env.MAL_CLIENT_ID?.trim();
		if (!snapshot && bucket && clientId) {
			const upstream =
				env.AGW_UPSTREAM_MAL?.replace(/\/$/, "") ||
				"https://api.myanimelist.net/v2";
			const data = await fetchMalListAll(
				upstream,
				route.username,
				kind,
				clientId,
			);
			const objectKey = `${MAL_SNAPSHOT_PREFIX}${encodeURIComponent(route.username)}/${kind}/latest.json`;
			await publishSnapshot(bucket, pointerKey, objectKey, data, data.length);
			snapshot = await readActiveSnapshot<MalListItem[]>(bucket, pointerKey);
		}

		if (!snapshot) {
			return new Response(
				JSON.stringify({ error: "Anime cache not available." }),
				{ status: 503, headers: { "Content-Type": "application/json" } },
			);
		}

		const total = snapshot.data.length;
		const page = snapshot.data.slice(route.offset, route.offset + route.limit);
		const rewritten = await rewriteMalImages(bucket, page);

		const nextOffset = route.offset + route.limit;
		const previousOffset = route.offset - route.limit;
		const paging: { next?: string | null; previous?: string | null } = {};
		if (nextOffset < total) {
			paging.next = buildMalPageUrl(gatewayOrigin, route, nextOffset);
		}
		if (route.offset > 0) {
			paging.previous = buildMalPageUrl(
				gatewayOrigin,
				route,
				Math.max(0, previousOffset),
			);
		}

		return jsonOk({
			data: rewritten,
			paging,
		});
	});
}

function buildMalPageUrl(
	origin: string,
	route: MalListRoute,
	offset: number,
): string {
	const u = new URL(
		`/agw/mal/v2/users/${encodeURIComponent(route.username)}/${route.kind}`,
		origin,
	);
	u.searchParams.set("fields", route.fields);
	u.searchParams.set("limit", String(route.limit));
	u.searchParams.set("offset", String(offset));
	return u.href;
}

async function rewriteMalImages(
	bucket: R2Bucket | undefined,
	items: MalListItem[],
): Promise<MalListItem[]> {
	if (!bucket) return items;
	const urlMap = new Map<string, string>();
	for (const item of items) {
		const pics = item.node?.main_picture;
		if (!pics) continue;
		for (const url of [pics.large, pics.medium]) {
			if (!url || urlMap.has(url)) continue;
			const cdn = await ensureImageCached(bucket, "mal", url);
			if (cdn) urlMap.set(url, cdn);
		}
	}
	return rewriteImageUrlsInJson(
		items,
		(url) => urlMap.get(url) ?? null,
	) as MalListItem[];
}