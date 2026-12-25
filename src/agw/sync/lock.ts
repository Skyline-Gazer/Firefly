import { r2PutJson } from "../r2-store";

const LOCK_KEY = "meta/sync/lock.json";
const LOCK_TTL_MS = 4 * 60 * 1000;

type SyncLock = {
	owner: string;
	expiresAt: string;
};

export async function tryAcquireSyncLock(
	bucket: R2Bucket,
	owner: string,
): Promise<boolean> {
	const now = Date.now();
	const existing = await bucket.get(LOCK_KEY);
	if (existing) {
		try {
			const lock = JSON.parse(await existing.text()) as SyncLock;
			if (new Date(lock.expiresAt).getTime() > now) {
				return false;
			}
			await bucket.delete(LOCK_KEY);
		} catch {
			await bucket.delete(LOCK_KEY);
		}
	}
	const lock: SyncLock = {
		owner,
		expiresAt: new Date(now + LOCK_TTL_MS).toISOString(),
	};
	try {
		await r2PutJson(bucket, LOCK_KEY, lock, { onlyIfNoneMatch: "*" });
		return true;
	} catch {
		return false;
	}
}

export async function releaseSyncLock(bucket: R2Bucket): Promise<void> {
	await bucket.delete(LOCK_KEY);
}

export function backfillLockKey(
	provider: "bgm" | "mal",
	user: string,
	scope: string,
): string {
	return `meta/locks/backfill/${provider}/${encodeURIComponent(user)}/${scope}.json`;
}

export async function tryAcquireBackfillLock(
	bucket: R2Bucket,
	lockKey: string,
): Promise<boolean> {
	const now = Date.now();
	const existing = await bucket.get(lockKey);
	if (existing) {
		try {
			const lock = JSON.parse(await existing.text()) as SyncLock;
			if (new Date(lock.expiresAt).getTime() > now) return false;
		} catch {
			/* empty */
		}
	}
	try {
		await r2PutJson(
			bucket,
			lockKey,
			{
				owner: "backfill",
				expiresAt: new Date(now + 2 * 60 * 1000).toISOString(),
			} satisfies SyncLock,
			{ onlyIfNoneMatch: "*" },
		);
		return true;
	} catch {
		return false;
	}
}

export async function releaseBackfillLock(
	bucket: R2Bucket,
	lockKey: string,
): Promise<void> {
	await bucket.delete(lockKey);
}