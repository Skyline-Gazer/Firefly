export type BangumiCollectionsRoute = {
	provider: "bgm";
	kind: "collections";
	username: string;
	subjectType?: number;
	type?: number;
	limit: number;
	offset: number;
};

export type MalListRoute = {
	provider: "mal";
	kind: "animelist" | "mangalist";
	username: string;
	limit: number;
	offset: number;
	fields: string;
};

export type CdnRoute = {
	provider: "cdn";
	providerKey: "bgm" | "mal";
	imageId: string;
};

export type AgwRoute =
	| BangumiCollectionsRoute
	| MalListRoute
	| CdnRoute
	| { provider: "internal"; kind: "sync" };

export type ParseResult =
	| { ok: true; route: AgwRoute }
	| { ok: false; status: number; message: string };

export function parseAgwRequest(url: URL): ParseResult {
	const parts = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
	if (parts[0] !== "agw") {
		return { ok: false, status: 404, message: "Not found." };
	}

	if (parts[1] === "cdn" && parts.length >= 4) {
		const providerKey = parts[2];
		if (providerKey !== "bgm" && providerKey !== "mal") {
			return { ok: false, status: 404, message: "Unknown CDN provider." };
		}
		return {
			ok: true,
			route: {
				provider: "cdn",
				providerKey,
				imageId: parts.slice(3).join("/"),
			},
		};
	}

	if (parts[1] === "internal" && parts[2] === "sync") {
		return { ok: true, route: { provider: "internal", kind: "sync" } };
	}

	if (parts[1] === "bgm" && parts[2] === "v0") {
		// /agw/bgm/v0/users/{username}/collections
		if (
			parts[3] === "users" &&
			parts[5] === "collections" &&
			parts.length === 6
		) {
			const username = parts[4];
			const limit = clampInt(url.searchParams.get("limit"), 1, 50, 30);
			const offset = clampInt(url.searchParams.get("offset"), 0, 1_000_000, 0);
			const subjectType = optionalInt(url.searchParams.get("subject_type"));
			const type = optionalInt(url.searchParams.get("type"));
			return {
				ok: true,
				route: {
					provider: "bgm",
					kind: "collections",
					username,
					subjectType,
					type,
					limit,
					offset,
				},
			};
		}
	}

	if (parts[1] === "mal" && parts[2] === "v2") {
		// /agw/mal/v2/users/{username}/animelist|mangalist
		if (parts[3] === "users" && parts.length === 6) {
			const username = parts[4];
			const endpoint = parts[5];
			if (endpoint !== "animelist" && endpoint !== "mangalist") {
				return { ok: false, status: 404, message: "Not found." };
			}
			const limit = clampInt(url.searchParams.get("limit"), 1, 1000, 100);
			const offset = clampInt(url.searchParams.get("offset"), 0, 1_000_000, 0);
			const fields =
				url.searchParams.get("fields")?.trim() ||
				"id,title,main_picture,list_status";
			return {
				ok: true,
				route: {
					provider: "mal",
					kind: endpoint,
					username,
					limit,
					offset,
					fields,
				},
			};
		}
	}

	return { ok: false, status: 404, message: "Not found." };
}

function clampInt(
	raw: string | null,
	min: number,
	max: number,
	fallback: number,
): number {
	if (!raw) return fallback;
	const n = Number.parseInt(raw, 10);
	if (Number.isNaN(n)) return fallback;
	return Math.min(max, Math.max(min, n));
}

function optionalInt(raw: string | null): number | undefined {
	if (!raw) return undefined;
	const n = Number.parseInt(raw, 10);
	return Number.isNaN(n) ? undefined : n;
}