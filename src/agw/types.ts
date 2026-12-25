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
	gatewayEnabled: boolean;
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
	AGW_SYNC_SECRET?: string;
};

export type SnapshotPointer = {
	version: string;
	objectKey: string;
	complete: boolean;
	updatedAt: string;
	itemCount: number;
	inProgress?: boolean;
};

export type SyncCursor = {
	provider: "bgm" | "mal";
	phase: "fetch" | "images" | "publish";
	offset?: number;
	subjectType?: number;
	kind?: "anime" | "manga";
	partialObjectKey?: string;
	imageOffset?: number;
	budgetRemaining?: number;
};

export type AgwExecutionContext = {
	waitUntil: (promise: Promise<unknown>) => void;
};