import type { AgwBindings, AgwExecutionContext, AgwManifest } from "../types";
import {
	bgmActivePointerKey,
	malActivePointerKey,
	publishSnapshot,
	readSyncCursor,
	r2GetJson,
	r2PutJson,
	writeSyncCursor,
} from "../r2-store";
import { fetchBangumiCollectionsPage } from "../bangumi/upstream";
import { fetchMalListPage } from "../mal/upstream";
import { storeImageFromUpstream } from "../images";
import type { UserSubjectCollection } from "../../types/bangumi";
import type { MalListItem } from "../../types/mal";
import {
	releaseSyncLock,
	tryAcquireSyncLock,
} from "./lock";

/** Conservative subrequest budget per cron / sync invocation (free tier). */
export const DEFAULT_SYNC_BUDGET = 18;

export function isAgwRuntimeEnabled(
	manifest: AgwManifest,
	env: AgwBindings,
): boolean {
	if (!manifest.gatewayEnabled) return false;
	if (!env.ANIME_CACHE) return false;
	return Boolean(manifest.bangumi || manifest.mal);
}

export async function runAgwSync(
	env: AgwBindings,
	manifest: AgwManifest,
	ctx?: AgwExecutionContext,
): Promise<{ ok: boolean; message: string }> {
	if (!isAgwRuntimeEnabled(manifest, env)) {
		return { ok: false, message: "Anime gateway disabled or not configured." };
	}
	const bucket = env.ANIME_CACHE!;

	const work = (async () => {
		const acquired = await tryAcquireSyncLock(bucket, "cron");
		if (!acquired) {
			return { ok: true, message: "Sync skipped (lock held)." };
		}
		try {
			await runSyncInner(bucket, env, manifest);
			return { ok: true, message: "Sync completed." };
		} finally {
			await releaseSyncLock(bucket);
		}
	})();

	if (ctx) {
		ctx.waitUntil(work);
		return { ok: true, message: "Sync scheduled." };
	}
	return work;
}

async function runSyncInner(
	bucket: R2Bucket,
	env: AgwBindings,
	manifest: AgwManifest,
): Promise<void> {
	let cursor = (await readSyncCursor(bucket)) ?? undefined;
	let budget =
		cursor?.budgetRemaining && cursor.budgetRemaining > 0
			? cursor.budgetRemaining
			: DEFAULT_SYNC_BUDGET;

	try {
		if (manifest.bangumi && (!cursor || cursor.provider === "bgm")) {
			const result = await syncBangumiIncremental(
				bucket,
				env,
				manifest,
				budget,
				cursor?.provider === "bgm" ? cursor : undefined,
			);
			budget = result.budget;
			cursor = result.cursor;
		}
		if (
			budget > 0 &&
			manifest.mal &&
			(!cursor || cursor.provider === "mal")
		) {
			const result = await syncMalIncremental(
				bucket,
				env,
				manifest,
				budget,
				cursor?.provider === "mal" ? cursor : undefined,
			);
			budget = result.budget;
			cursor = result.cursor;
		}
		if (budget > 0 && !cursor) {
			await writeSyncCursor(bucket, null);
		} else if (cursor) {
			await writeSyncCursor(bucket, { ...cursor, budgetRemaining: budget });
		}
	} catch (err) {
		if (cursor) {
			await writeSyncCursor(bucket, { ...cursor, budgetRemaining: budget });
		}
		throw err;
	}
}

function partialKeyBgm(userId: string, subjectType: number): string {
	return `bgm/snapshots/${encodeURIComponent(userId)}/subject_${subjectType}/partial.json`;
}

function partialKeyMal(username: string, kind: string): string {
	return `mal/snapshots/${encodeURIComponent(username)}/${kind}/partial.json`;
}

async function syncBangumiIncremental(
	bucket: R2Bucket,
	env: AgwBindings,
	manifest: AgwManifest,
	budget: number,
	cursor?: import("../types").SyncCursor,
): Promise<{ budget: number; cursor?: import("../types").SyncCursor }> {
	const cfg = manifest.bangumi!;
	const upstream =
		env.AGW_UPSTREAM_BGM?.replace(/\/$/, "") || "https://api.bgm.tv";
	const types = cfg.subjectTypes;
	let typeIdx = 0;
	if (cursor?.subjectType) {
		typeIdx = Math.max(0, types.indexOf(cursor.subjectType));
	}

	for (let i = typeIdx; i < types.length && budget > 0; i++) {
		const subjectType = types[i]!;
		const partialKey = partialKeyBgm(cfg.userId, subjectType);
		let offset = cursor?.offset ?? 0;
		let items =
			(await r2GetJson<UserSubjectCollection[]>(bucket, partialKey)) ?? [];

		while (budget > 0) {
			const batch = await fetchBangumiCollectionsPage(
				upstream,
				cfg.userId,
				subjectType,
				50,
				offset,
				env.BANGUMI_ACCESS_TOKEN,
			);
			budget -= 1;
			if (batch.length === 0 && items.length === 0) break;

			items = items.concat(batch);
			offset += 50;

			if (batch.length < 50) {
				const published = await publishSnapshot(
					bucket,
					bgmActivePointerKey(cfg.userId, subjectType),
					partialKey,
					items,
					items.length,
				);
				if (published) {
					await bucket.delete(partialKey);
					budget = await syncBangumiImagesBudgeted(
						bucket,
						items,
						budget,
						cfg.userId,
						subjectType,
					);
				}
				cursor = undefined;
				break;
			}

			await r2PutJson(bucket, partialKey, items);
			cursor = {
				provider: "bgm",
				phase: "fetch",
				subjectType,
				offset,
				partialObjectKey: partialKey,
				budgetRemaining: budget,
			};
			if (budget <= 0) return { budget, cursor };
		}
		if (cursor) return { budget, cursor };
	}
	return { budget, cursor: undefined };
}

async function syncBangumiImagesBudgeted(
	bucket: R2Bucket,
	items: UserSubjectCollection[],
	budget: number,
	userId: string,
	subjectType: number,
	startAt = 0,
): Promise<number> {
	for (let i = startAt; i < items.length && budget > 0; i++) {
		const imgs = items[i]?.subject?.images;
		if (!imgs) continue;
		for (const url of [imgs.medium, imgs.common, imgs.small]) {
			if (!url || budget <= 0) break;
			await storeImageFromUpstream(bucket, "bgm", url);
			budget -= 1;
		}
	}
	void userId;
	void subjectType;
	return budget;
}

async function syncMalIncremental(
	bucket: R2Bucket,
	env: AgwBindings,
	manifest: AgwManifest,
	budget: number,
	cursor?: import("../types").SyncCursor,
): Promise<{ budget: number; cursor?: import("../types").SyncCursor }> {
	const cfg = manifest.mal!;
	const clientId = env.MAL_CLIENT_ID?.trim();
	if (!clientId) return { budget, cursor: undefined };

	const upstream =
		env.AGW_UPSTREAM_MAL?.replace(/\/$/, "") || "https://api.myanimelist.net/v2";
	const kinds = cfg.kinds;
	let kindIdx = 0;
	if (cursor?.kind) {
		kindIdx = Math.max(0, kinds.indexOf(cursor.kind));
	}

	for (let i = kindIdx; i < kinds.length && budget > 0; i++) {
		const kind = kinds[i]!;
		const partialKey = partialKeyMal(cfg.username, kind);
		let offset = cursor?.offset ?? 0;
		let items = (await r2GetJson<MalListItem[]>(bucket, partialKey)) ?? [];

		while (budget > 0) {
			const { items: batch } = await fetchMalListPage(
				upstream,
				cfg.username,
				kind,
				clientId,
				100,
				offset,
			);
			budget -= 1;
			if (batch.length === 0 && items.length === 0) break;

			items = items.concat(batch);
			offset += 100;

			if (batch.length < 100) {
				const published = await publishSnapshot(
					bucket,
					malActivePointerKey(cfg.username, kind),
					partialKey,
					items,
					items.length,
				);
				if (published) {
					await bucket.delete(partialKey);
					budget = await syncMalImagesBudgeted(bucket, items, budget);
				}
				cursor = undefined;
				break;
			}

			await r2PutJson(bucket, partialKey, items);
			cursor = {
				provider: "mal",
				phase: "fetch",
				kind,
				offset,
				partialObjectKey: partialKey,
				budgetRemaining: budget,
			};
			if (budget <= 0) return { budget, cursor };
		}
		if (cursor) return { budget, cursor };
	}
	return { budget, cursor: undefined };
}

async function syncMalImagesBudgeted(
	bucket: R2Bucket,
	items: MalListItem[],
	budget: number,
): Promise<number> {
	for (const item of items) {
		if (budget <= 0) break;
		const pics = item.node?.main_picture;
		if (!pics) continue;
		for (const url of [pics.medium, pics.large]) {
			if (!url || budget <= 0) break;
			await storeImageFromUpstream(bucket, "mal", url);
			budget -= 1;
		}
	}
	return budget;
}