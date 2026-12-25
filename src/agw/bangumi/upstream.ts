import type { UserSubjectCollection } from "../../types/bangumi";

const DEFAULT_BGM = "https://api.bgm.tv";

export async function fetchBangumiCollectionsPage(
	upstreamBase: string,
	username: string,
	subjectType: number,
	limit: number,
	offset: number,
	token?: string,
): Promise<UserSubjectCollection[]> {
	const base = upstreamBase.replace(/\/$/, "") || DEFAULT_BGM;
	const url = `${base}/v0/users/${encodeURIComponent(username)}/collections?subject_type=${subjectType}&limit=${limit}&offset=${offset}`;
	const headers: Record<string, string> = {
		Accept: "application/json",
		"User-Agent": "Shigure-AnimeGateway/1.0",
	};
	if (token) headers.Authorization = `Bearer ${token}`;
	const resp = await fetch(url, { headers });
	if (!resp.ok) {
		throw new Error(`Bangumi upstream ${resp.status}`);
	}
	const payload = (await resp.json()) as { data?: UserSubjectCollection[] };
	return payload.data ?? [];
}

/** Full pagination until upstream returns a short page. */
export async function fetchBangumiCollectionsAll(
	upstreamBase: string,
	username: string,
	subjectType: number,
	token?: string,
): Promise<UserSubjectCollection[]> {
	const limit = 50;
	let offset = 0;
	const all: UserSubjectCollection[] = [];
	for (;;) {
		const batch = await fetchBangumiCollectionsPage(
			upstreamBase,
			username,
			subjectType,
			limit,
			offset,
			token,
		);
		if (batch.length === 0) break;
		all.push(...batch);
		offset += limit;
		if (batch.length < limit) break;
		await sleep(50);
	}
	return all;
}

function sleep(ms: number): Promise<void> {
	return new Promise((r) => setTimeout(r, ms));
}