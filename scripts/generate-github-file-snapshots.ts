import fs from "node:fs/promises";
import path from "node:path";
import { collectGhcRoutes } from "./github-ghc-scan";

const OUTPUT = "src/constants/github-file-snapshots.json";
const MAX_BYTES = 256 * 1024;

type FileSnapshot = {
	repo: string;
	path: string;
	ref?: string;
	sha: string;
	content: string;
	language: string | null;
	commitMessage: string | null;
	commitDate: string | null;
};

type SnapshotCache = Record<string, FileSnapshot>;

function snapshotKey(
	repo: string,
	filePath: string,
	ref: string | undefined,
): string {
	return `${repo.toLowerCase()}|${filePath}|${ref ?? ""}`;
}

async function fetchFileSnapshot(
	owner: string,
	repo: string,
	filePath: string,
	ref?: string,
): Promise<FileSnapshot | null> {
	const headers: Record<string, string> = {
		Accept: "application/vnd.github+json",
		"X-GitHub-Api-Version": "2022-11-28",
	};
	const token = process.env.GITHUB_TOKEN?.trim();
	if (token) headers.Authorization = `Bearer ${token}`;

	const contentsUrl = new URL(
		`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${filePath.split("/").map(encodeURIComponent).join("/")}`,
	);
	if (ref) contentsUrl.searchParams.set("ref", ref);

	const contentsRes = await fetch(contentsUrl, {
		headers,
		signal: AbortSignal.timeout(8000),
	});
	if (!contentsRes.ok) return null;

	const payload = await contentsRes.json();
	if (
		payload.type !== "file" ||
		payload.encoding !== "base64" ||
		typeof payload.content !== "string"
	) {
		return null;
	}

	const raw = Buffer.from(payload.content.replace(/\n/g, ""), "base64");
	if (raw.byteLength > MAX_BYTES) return null;

	const content = raw.toString("utf-8");
	if (content.includes("\u0000")) return null;

	const commitsUrl = new URL(
		`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits`,
	);
	commitsUrl.searchParams.set("path", filePath);
	commitsUrl.searchParams.set("per_page", "1");
	if (ref) commitsUrl.searchParams.set("sha", ref);

	let commitMessage: string | null = null;
	let commitDate: string | null = null;
	try {
		const commitsRes = await fetch(commitsUrl, { headers, signal: AbortSignal.timeout(8000) });
		if (commitsRes.ok) {
			const commits = await commitsRes.json();
			const latest = Array.isArray(commits) ? commits[0] : null;
			if (latest?.commit?.message) {
				commitMessage = String(latest.commit.message).split("\n")[0];
			}
			if (latest?.commit?.author?.date) {
				commitDate = String(latest.commit.author.date);
			}
		}
	} catch {
		// non-fatal
	}

	return {
		repo: `${owner}/${repo}`,
		path: filePath,
		ref,
		sha: typeof payload.sha === "string" ? payload.sha : "",
		content,
		language: null,
		commitMessage,
		commitDate,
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
	const fileRoutes = new Map<string, { owner: string; repo: string; path: string; ref?: string }>();

	for (const route of routes) {
		if (route.kind !== "contents") continue;
		if (route.startLine || route.endLine) continue;
		const key = snapshotKey(
			`${route.owner}/${route.repo}`,
			route.path,
			route.ref,
		);
		if (!fileRoutes.has(key)) {
			fileRoutes.set(key, {
				owner: route.owner,
				repo: route.repo,
				path: route.path,
				ref: route.ref,
			});
		}
	}

	for (const [key, item] of fileRoutes) {
		try {
			const snapshot = await fetchFileSnapshot(
				item.owner,
				item.repo,
				item.path,
				item.ref,
			);
			if (snapshot) {
				next[key] = snapshot;
			} else if (existing[key]) {
				next[key] = existing[key];
				console.warn(`[GHC-FILE] Keeping stale snapshot for ${key}`);
			}
		} catch (error) {
			if (existing[key]) {
				next[key] = existing[key];
				console.warn(`[GHC-FILE] Refresh failed for ${key}`, error);
			}
		}
	}

	await fs.mkdir(path.dirname(OUTPUT), { recursive: true });
	await fs.writeFile(OUTPUT, `${JSON.stringify(next, null, "\t")}\n`);
	console.log(`[GHC-FILE] Cached ${Object.keys(next).length} file snapshots.`);
}

main();