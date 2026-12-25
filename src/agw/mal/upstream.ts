import type { MalListItem } from "../../types/mal";
import {
	MAL_ANIME_FIELDS,
	MAL_MANGA_FIELDS,
} from "../../utils/mal-utils";

const DEFAULT_MAL = "https://api.myanimelist.net/v2";

export async function fetchMalListPage(
	upstreamBase: string,
	username: string,
	kind: "anime" | "manga",
	clientId: string,
	limit: number,
	offset: number,
): Promise<{ items: MalListItem[]; next: string | null }> {
	const base = upstreamBase.replace(/\/$/, "") || DEFAULT_MAL;
	const endpoint = kind === "manga" ? "mangalist" : "animelist";
	const fields = kind === "manga" ? MAL_MANGA_FIELDS : MAL_ANIME_FIELDS;
	const params = new URLSearchParams({
		fields,
		limit: String(limit),
		offset: String(offset),
	});
	const resp = await fetch(
		`${base}/users/${encodeURIComponent(username)}/${endpoint}?${params}`,
		{
			headers: {
				"X-MAL-CLIENT-ID": clientId,
				Accept: "application/json",
			},
		},
	);
	if (!resp.ok) {
		throw new Error(`MAL upstream ${resp.status}`);
	}
	const data = (await resp.json()) as {
		data?: MalListItem[];
		paging?: { next?: string | null };
	};
	return {
		items: data.data ?? [],
		next: data.paging?.next ?? null,
	};
}

export async function fetchMalListAll(
	upstreamBase: string,
	username: string,
	kind: "anime" | "manga",
	clientId: string,
	maxTotal = 1000,
): Promise<MalListItem[]> {
	const limit = 100;
	let offset = 0;
	const all: MalListItem[] = [];
	while (all.length < maxTotal) {
		const { items } = await fetchMalListPage(
			upstreamBase,
			username,
			kind,
			clientId,
			limit,
			offset,
		);
		if (items.length === 0) break;
		all.push(...items);
		offset += limit;
		if (items.length < limit) break;
		await sleep(100);
	}
	return all.slice(0, maxTotal);
}

function sleep(ms: number): Promise<void> {
	return new Promise((r) => setTimeout(r, ms));
}