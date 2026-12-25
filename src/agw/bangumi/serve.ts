import type { UserSubjectCollection } from "../../types/bangumi";
import type { AgwBindings } from "../types";
import {
	bgmActivePointerKey,
	publishSnapshot,
	readActiveSnapshot,
} from "../r2-store";
import type { BangumiCollectionsRoute } from "../router";
import { jsonOk } from "../response";
import { ensureImageCached, rewriteImageUrlsInJson } from "../images";
import { fetchBangumiCollectionsAll } from "./upstream";
import { cachedJsonResponse } from "../cache-layer";

const BGM_SNAPSHOT_PREFIX = "bgm/snapshots/";

export async function handleBangumiCollections(
	request: Request,
	env: AgwBindings,
	route: BangumiCollectionsRoute,
): Promise<Response> {
	const subjectType = route.subjectType ?? 2;
	const cacheKey = `bgm:${route.username}:${subjectType}:${route.limit}:${route.offset}:${route.type ?? "all"}`;

	return cachedJsonResponse(request, cacheKey, async () => {
		const bucket = env.ANIME_CACHE;
		const pointerKey = bgmActivePointerKey(route.username, subjectType);
		let snapshot = await readActiveSnapshot<UserSubjectCollection[]>(
			bucket,
			pointerKey,
		);

		if (!snapshot && bucket) {
			const upstream =
				env.AGW_UPSTREAM_BGM?.replace(/\/$/, "") || "https://api.bgm.tv";
			const data = await fetchBangumiCollectionsAll(
				upstream,
				route.username,
				subjectType,
				env.BANGUMI_ACCESS_TOKEN,
			);
			const objectKey = `${BGM_SNAPSHOT_PREFIX}${encodeURIComponent(route.username)}/subject_${subjectType}/latest.json`;
			await publishSnapshot(
				bucket,
				pointerKey,
				objectKey,
				data,
				data.length,
			);
			snapshot = await readActiveSnapshot<UserSubjectCollection[]>(
				bucket,
				pointerKey,
			);
		}

		if (!snapshot) {
			return new Response(
				JSON.stringify({ error: "Anime cache binding not configured." }),
				{ status: 503, headers: { "Content-Type": "application/json" } },
			);
		}

		let items = snapshot.data;
		if (route.type !== undefined) {
			items = items.filter((item) => item.type === route.type);
		}

		const total = items.length;
		const page = items.slice(route.offset, route.offset + route.limit);
		const rewritten = await rewriteBangumiImages(bucket, page);

		const body = {
			data: rewritten,
			total,
			limit: route.limit,
			offset: route.offset,
		};
		return jsonOk(body);
	});
}

async function rewriteBangumiImages(
	bucket: R2Bucket | undefined,
	items: UserSubjectCollection[],
): Promise<UserSubjectCollection[]> {
	if (!bucket) return items;
	const urlMap = new Map<string, string>();

	for (const item of items) {
		const imgs = item.subject?.images;
		if (!imgs) continue;
		for (const url of [imgs.large, imgs.common, imgs.medium, imgs.small, imgs.grid]) {
			if (!url || urlMap.has(url)) continue;
			const cdn = await ensureImageCached(bucket, "bgm", url);
			if (cdn) urlMap.set(url, cdn);
		}
	}

	const mappedRewrite = (url: string) => urlMap.get(url) ?? null;
	return rewriteImageUrlsInJson(items, mappedRewrite) as UserSubjectCollection[];
}