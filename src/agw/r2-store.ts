import type { SnapshotPointer, SyncCursor } from "./types";

export const META_PREFIX = "meta/";
export const BGM_SNAPSHOT_PREFIX = "bgm/snapshots/";
export const MAL_SNAPSHOT_PREFIX = "mal/snapshots/";
export const BGM_IMAGE_PREFIX = "bgm/images/";
export const MAL_IMAGE_PREFIX = "mal/images/";

export async function r2GetText(
	bucket: R2Bucket | undefined,
	key: string,
): Promise<string | null> {
	if (!bucket) return null;
	const obj = await bucket.get(key);
	if (!obj) return null;
	return obj.text();
}

export async function r2GetJson<T>(
	bucket: R2Bucket | undefined,
	key: string,
): Promise<T | null> {
	const text = await r2GetText(bucket, key);
	if (!text) return null;
	try {
		return JSON.parse(text) as T;
	} catch {
		return null;
	}
}

export async function r2PutJson(
	bucket: R2Bucket,
	key: string,
	value: unknown,
	options?: R2PutOptions,
): Promise<void> {
	await bucket.put(key, JSON.stringify(value), {
		httpMetadata: { contentType: "application/json; charset=utf-8" },
		...options,
	});
}

export function bgmActivePointerKey(userId: string, subjectType: number): string {
	return `${META_PREFIX}bgm/users/${encodeURIComponent(userId)}/subject_${subjectType}/active.json`;
}

export function malActivePointerKey(
	username: string,
	kind: "anime" | "manga",
): string {
	return `${META_PREFIX}mal/users/${encodeURIComponent(username)}/${kind}/active.json`;
}

export function syncCursorKey(): string {
	return `${META_PREFIX}sync/cursor.json`;
}

export async function readActiveSnapshot<T>(
	bucket: R2Bucket | undefined,
	pointerKey: string,
): Promise<{ pointer: SnapshotPointer; data: T } | null> {
	const pointer = await r2GetJson<SnapshotPointer>(bucket, pointerKey);
	if (!pointer?.complete || pointer.inProgress || !pointer.objectKey) {
		return null;
	}
	const data = await r2GetJson<T>(bucket, pointer.objectKey);
	if (!data) return null;
	return { pointer, data };
}

export async function publishSnapshot<T>(
	bucket: R2Bucket,
	pointerKey: string,
	_latestStem: string,
	data: T,
	itemCount: number,
): Promise<SnapshotPointer | null> {
	const version = new Date().toISOString().replace(/[:.]/g, "-");
	const draftKey = `${pointerKey.replace(/\/active\.json$/, "")}/versions/${version}.json`;
	await r2PutJson(bucket, draftKey, data);

	const pointer: SnapshotPointer = {
		version,
		objectKey: draftKey,
		complete: true,
		updatedAt: new Date().toISOString(),
		itemCount,
		inProgress: false,
	};

	const head = await bucket.head(pointerKey);
	const cond: R2PutOptions = head?.etag
		? { onlyIfMatch: head.etag }
		: { onlyIfNoneMatch: "*" };

	try {
		await r2PutJson(bucket, pointerKey, pointer, cond);
		return pointer;
	} catch {
		return null;
	}
}

export async function readSyncCursor(
	bucket: R2Bucket | undefined,
): Promise<SyncCursor | null> {
	return r2GetJson<SyncCursor>(bucket, syncCursorKey());
}

export async function writeSyncCursor(
	bucket: R2Bucket,
	cursor: SyncCursor | null,
): Promise<void> {
	if (!cursor) {
		await bucket.delete(syncCursorKey());
		return;
	}
	await r2PutJson(bucket, syncCursorKey(), cursor);
}

const CLEANUP_LIMIT = 3;

export async function cleanupOldSnapshotVersions(
	bucket: R2Bucket,
	pointerKey: string,
	activeObjectKey: string,
): Promise<void> {
	const versionsPrefix = `${pointerKey.replace(/\/active\.json$/, "")}/versions/`;
	// R2 list is not in minimal types — skip listing; delete known inactive via manifest in future.
	void versionsPrefix;
	void activeObjectKey;
	void bucket;
	void CLEANUP_LIMIT;
}