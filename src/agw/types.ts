export type AgwManifestBangumi = {
	userId: string;
	subjectTypes: number[];
};

export type AgwManifestMal = {
	username: string;
	kinds: Array<"anime" | "manga">;
};

export type AgwManifest = {
	version: 1;
	syncIntervalHours: number;
	bangumi?: AgwManifestBangumi;
	mal?: AgwManifestMal;
};

export type AgwBindings = {
	ANIME_CACHE?: R2Bucket;
	MAL_CLIENT_ID?: string;
	BANGUMI_ACCESS_TOKEN?: string;
	AGW_UPSTREAM_BGM?: string;
	AGW_UPSTREAM_MAL?: string;
};

export type SnapshotPointer = {
	version: string;
	objectKey: string;
	complete: boolean;
	updatedAt: string;
	itemCount: number;
};

export type SyncCursor = {
	provider: "bgm" | "mal";
	phase: string;
	offset?: number;
	subjectType?: number;
	kind?: "anime" | "manga";
	budgetRemaining?: number;
};

export type AgwExecutionContext = {
	waitUntil: (promise: Promise<unknown>) => void;
};