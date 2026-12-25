import type { AgwBindings, AgwExecutionContext, AgwManifest } from "../types";
import {
	bgmActivePointerKey,
	malActivePointerKey,
	publishSnapshot,
	readSyncCursor,
	writeSyncCursor,
} from "../r2-store";
import { fetchBangumiCollectionsAll } from "../bangumi/upstream";
import { fetchMalListAll } from "../mal/upstream";
import { ensureImageCached } from "../images";
import type { UserSubjectCollection } from "../../types/bangumi";
import type { MalListItem } from "../../types/mal";

const BGM_SNAPSHOT_PREFIX = "bgm/snapshots/";
const MAL_SNAPSHOT_PREFIX = "mal/snapshots/";
const DEFAULT_BUDGET = 40;

export async function runAgwSync(
	env: AgwBindings,
	manifest: AgwManifest,
	ctx?: AgwExecutionContext,
): Promise<{ ok: boolean; message: string }> {
	const bucket = env.ANIME_CACHE;
	if (!bucket) {
		return { ok: false, message: "ANIME_CACHE binding missing." };
	}

	const work = runSyncInner(bucket, env, manifest);
	if (ctx) {
		ctx.waitUntil(work);
		return { ok: true, message: "Sync scheduled." };
	}
	await work;
	return { ok: true, message: "Sync completed." };
}

async function runSyncInner(
	bucket: R2Bucket,
	env: AgwBindings,
	manifest: AgwManifest,
): Promise<void> {
	let budget = DEFAULT_BUDGET;
	let cursor = (await readSyncCursor(bucket)) ?? undefined;

	try {
		if (manifest.bangumi && (!cursor || cursor.provider === "bgm")) {
			budget = await syncBangumi(bucket, env, manifest, budget, cursor);
			cursor = undefined;
		}
		if (budget > 0 && manifest.mal && (!cursor || cursor.provider === "mal")) {
			budget = await syncMal(bucket, env, manifest, budget, cursor);
		}
		await writeSyncCursor(bucket, null);
	} catch (err) {
		await writeSyncCursor(bucket, cursor ?? null);
		throw err;
	}
}

async function syncBangumi(
	bucket: R2Bucket,
	env: AgwBindings,
	manifest: AgwManifest,
	budget: number,
	cursor?: { subjectType?: number },
): Promise<number> {
	const cfg = manifest.bangumi!;
	const upstream =
		env.AGW_UPSTREAM_BGM?.replace(/\/$/, "") || "https://api.bgm.tv";
	const types = cfg.subjectTypes;
	let startIdx = 0;
	if (cursor?.subjectType) {
		startIdx = types.indexOf(cursor.subjectType);
		if (startIdx < 0) startIdx = 0;
	}

	for (let i = startIdx; i < types.length && budget > 0; i++) {
		const subjectType = types[i]!;
		const data = await fetchBangumiCollectionsAll(
			upstream,
			cfg.userId,
			subjectType,
			env.BANGUMI_ACCESS_TOKEN,
		);
		void syncBangumiImages(bucket, data).catch(() => {});
		const objectKey = `${BGM_SNAPSHOT_PREFIX}${encodeURIComponent(cfg.userId)}/subject_${subjectType}/latest.json`;
		await publishSnapshot(
			bucket,
			bgmActivePointerKey(cfg.userId, subjectType),
			objectKey,
			data,
			data.length,
		);
		budget -= 1;
		await writeSyncCursor(bucket, {
			provider: "bgm",
			phase: "subject",
			subjectType,
			budgetRemaining: budget,
		});
	}
	return budget;
}

async function syncBangumiImages(
	bucket: R2Bucket,
	items: UserSubjectCollection[],
): Promise<void> {
	for (const item of items) {
		const imgs = item.subject?.images;
		if (!imgs) continue;
		for (const url of [imgs.medium, imgs.common, imgs.small]) {
			if (url) await ensureImageCached(bucket, "bgm", url);
		}
	}
}

async function syncMal(
	bucket: R2Bucket,
	env: AgwBindings,
	manifest: AgwManifest,
	budget: number,
	cursor?: { kind?: "anime" | "manga" },
): Promise<number> {
	const cfg = manifest.mal!;
	const clientId = env.MAL_CLIENT_ID?.trim();
	if (!clientId) return budget;
	const upstream =
		env.AGW_UPSTREAM_MAL?.replace(/\/$/, "") || "https://api.myanimelist.net/v2";

	const kinds = cfg.kinds;
	let start = 0;
	if (cursor?.kind) {
		start = kinds.indexOf(cursor.kind);
		if (start < 0) start = 0;
	}

	for (let i = start; i < kinds.length && budget > 0; i++) {
		const kind = kinds[i]!;
		const data = await fetchMalListAll(
			upstream,
			cfg.username,
			kind,
			clientId,
		);
		void syncMalImages(bucket, data).catch(() => {});
		const objectKey = `${MAL_SNAPSHOT_PREFIX}${encodeURIComponent(cfg.username)}/${kind}/latest.json`;
		await publishSnapshot(
			bucket,
			malActivePointerKey(cfg.username, kind),
			objectKey,
			data,
			data.length,
		);
		budget -= 1;
		await writeSyncCursor(bucket, {
			provider: "mal",
			phase: "list",
			kind,
			budgetRemaining: budget,
		});
	}
	return budget;
}

async function syncMalImages(
	bucket: R2Bucket,
	items: MalListItem[],
): Promise<void> {
	for (const item of items) {
		const pics = item.node?.main_picture;
		if (!pics) continue;
		for (const url of [pics.medium, pics.large]) {
			if (url) await ensureImageCached(bucket, "mal", url);
		}
	}
}