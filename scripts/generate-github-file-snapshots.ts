import fs from "node:fs/promises";
import path from "node:path";
import { fileSnapshotKey } from "../src/ghc/snapshot-keys";
import { isLikelyBinaryText, MAX_FILE_BYTES } from "../src/ghc/path-validation";
import type { GhcRoute } from "../src/ghc/types";
import { collectGhcRoutes } from "./github-ghc-scan";
import {
	fetchPublicRepoJson,
	githubHeaders,
	isBuildAccessFailure,
} from "./github-build-api";

const OUTPUT = "src/constants/github-file-snapshots.json";

type FileSnapshot = {
	repo: string;
	path: string;
	ref?: string;
	startLine: number;
	endLine: number;
	commitSha: string;
	content: string;
	language: string | null;
	commitMessage: string | null;
	commitDate: string | null;
	blobUrl: string;
};

type SnapshotCache = Record<string, FileSnapshot>;

function sliceLines(
	content: string,
	startLine: number,
	endLine: number,
): string {
	const lines = content.split("\n");
	return lines.slice(startLine - 1, endLine).join("\n");
}

type BundleFetchResult =
	| { status: "ok"; snapshot: FileSnapshot }
	| { status: "gone" }
	| { status: "transient" };

async function fetchBundleSnapshot(
	route: GhcRoute & { kind: "contents" },
): Promise<BundleFetchResult> {
	const pub = await fetchPublicRepoJson(route.owner, route.repo);
	if (!pub.ok) {
		return isBuildAccessFailure(pub.status)
			? { status: "gone" }
			: { status: "transient" };
	}

	const headers = githubHeaders();
	const commitsUrl = new URL(
		`https://api.github.com/repos/${encodeURIComponent(route.owner)}/${encodeURIComponent(route.repo)}/commits`,
	);
	commitsUrl.searchParams.set("path", route.path);
	commitsUrl.searchParams.set("per_page", "1");
	if (route.ref) commitsUrl.searchParams.set("sha", route.ref);

	const commitsRes = await fetch(commitsUrl, {
		headers,
		signal: AbortSignal.timeout(8000),
	});
	if (!commitsRes.ok) {
		if (isBuildAccessFailure(commitsRes.status)) return { status: "gone" };
		return { status: "transient" };
	}

	const commits = await commitsRes.json();
	const latest = Array.isArray(commits) ? commits[0] : null;
	const commitSha =
		latest && typeof latest.sha === "string" ? latest.sha : "";
	if (!commitSha) return { status: "gone" };

	const contentsUrl = new URL(
		`https://api.github.com/repos/${encodeURIComponent(route.owner)}/${encodeURIComponent(route.repo)}/contents/${route.path.split("/").map(encodeURIComponent).join("/")}`,
	);
	contentsUrl.searchParams.set("ref", commitSha);

	const contentsRes = await fetch(contentsUrl, {
		headers,
		signal: AbortSignal.timeout(8000),
	});
	if (!contentsRes.ok) {
		if (isBuildAccessFailure(contentsRes.status)) return { status: "gone" };
		return { status: "transient" };
	}

	const payload = await contentsRes.json();
	if (
		payload.type !== "file" ||
		payload.encoding !== "base64" ||
		typeof payload.content !== "string"
	) {
		return { status: "gone" };
	}

	const raw = Buffer.from(payload.content.replace(/\n/g, ""), "base64");
	if (raw.byteLength > MAX_FILE_BYTES) return { status: "gone" };

	const fullText = raw.toString("utf-8");
	if (isLikelyBinaryText(fullText)) return { status: "gone" };

	const startLine = route.startLine ?? 1;
	const totalLines = fullText.split("\n").length;
	const hasRange =
		route.startLine !== undefined || route.endLine !== undefined;
	const endLine = hasRange
		? (route.endLine ?? route.startLine ?? startLine)
		: totalLines;
	const content = sliceLines(fullText, startLine, endLine);

	const message =
		typeof latest.commit?.message === "string"
			? latest.commit.message.split("\n")[0]
			: null;
	const commitDate =
		typeof latest.commit?.author?.date === "string"
			? latest.commit.author.date
			: null;

	const lineHash =
		startLine === endLine ? `#L${startLine}` : `#L${startLine}-L${endLine}`;

	return {
		status: "ok",
		snapshot: {
			repo: `${route.owner}/${route.repo}`,
			path: route.path,
			ref: route.ref,
			startLine,
			endLine,
			commitSha,
			content,
			language: null,
			commitMessage: message,
			commitDate,
			blobUrl: `https://github.com/${route.owner}/${route.repo}/blob/${commitSha}/${route.path}${lineHash}`,
		},
	};
}

async function readCache(): Promise<SnapshotCache> {
	try {
		return JSON.parse(await fs.readFile(OUTPUT, "utf-8"));
	} catch {
		return {};
	}
}

async function main() {
	const existing = await readCache();
	const routes = await collectGhcRoutes();
	const next: SnapshotCache = {};

	for (const route of routes) {
		if (route.kind !== "contents") continue;

		const key = fileSnapshotKey(
			`${route.owner}/${route.repo}`,
			route.path,
			route.ref,
			route.startLine,
			route.endLine,
		);

		try {
			const result = await fetchBundleSnapshot(route);
			if (result.status === "ok") {
				next[key] = result.snapshot;
			} else if (result.status === "gone") {
				console.warn(`[GHC-FILE] Dropping snapshot for ${key} (resource gone).`);
			} else if (existing[key]) {
				const pub = await fetchPublicRepoJson(route.owner, route.repo);
				if (pub.ok) {
					next[key] = existing[key];
					console.warn(`[GHC-FILE] Keeping prior snapshot for ${key}`);
				} else if (isBuildAccessFailure(pub.status)) {
					console.warn(
						`[GHC-FILE] Dropping snapshot for ${key} after access failure (${pub.status}).`,
					);
				}
			}
		} catch (error) {
			if (existing[key]) {
				const pub = await fetchPublicRepoJson(route.owner, route.repo);
				if (pub.ok) {
					next[key] = existing[key];
					console.warn(`[GHC-FILE] Refresh failed for ${key}`, error);
				} else if (isBuildAccessFailure(pub.status)) {
					console.warn(
						`[GHC-FILE] Dropping snapshot for ${key} after access failure.`,
					);
				}
			}
		}
	}

	await fs.mkdir(path.dirname(OUTPUT), { recursive: true });
	await fs.writeFile(OUTPUT, `${JSON.stringify(next, null, "\t")}\n`);
	console.log(`[GHC-FILE] Cached ${Object.keys(next).length} file snapshots.`);
}

main();