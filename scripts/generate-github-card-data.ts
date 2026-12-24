import fs from "node:fs/promises";
import {
	fetchPublicRepoJson,
	isBuildAccessFailure,
} from "./github-build-api";
import { collectGhcRoutes } from "./github-ghc-scan";

const OUTPUT_FILE = "src/constants/github-card-data.json";

interface GithubCardData {
	description: string | null;
	language: string | null;
	avatarUrl: string | null;
	license: string | null;
}

type GithubCardCache = Record<string, GithubCardData>;

async function readCache(): Promise<GithubCardCache> {
	try {
		return JSON.parse(await fs.readFile(OUTPUT_FILE, "utf-8"));
	} catch {
		return {};
	}
}

async function findRepositories(): Promise<Set<string>> {
	const routes = await collectGhcRoutes();
	const repos = new Set<string>();
	for (const route of routes) {
		if (route.kind === "repo") {
			repos.add(`${route.owner}/${route.repo}`);
		}
	}
	return repos;
}

async function fetchRepositoryData(repo: string): Promise<GithubCardData> {
	const [owner, name] = repo.split("/");
	const pub = await fetchPublicRepoJson(owner, name);
	if (!pub.ok) {
		throw new Error(`Repository access failed (${pub.status})`);
	}
	const data = pub.data;
	return {
		description:
			typeof data.description === "string" ? data.description : null,
		language: typeof data.language === "string" ? data.language : null,
		avatarUrl: null,
		license:
			typeof data.license === "object" && data.license !== null
				? ((data.license as { spdx_id?: string }).spdx_id ?? null)
				: null,
	};
}

async function main() {
	const existing = await readCache();
	const repositories = await findRepositories();
	const next: GithubCardCache = {};

	for (const repo of repositories) {
		const key = repo.toLowerCase();
		try {
			next[key] = await fetchRepositoryData(repo);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			if (message.includes("access failed (403)") || message.includes("(404)")) {
				console.warn(`[GHC-CARD] Dropping stale card data for ${repo}`);
				continue;
			}
			if (existing[key]) {
				next[key] = existing[key];
				console.warn(`[GHC-CARD] Keeping prior card data for ${repo}: ${message}`);
			}
		}
	}

	await fs.writeFile(OUTPUT_FILE, `${JSON.stringify(next, null, "\t")}\n`);
	console.log(`[GHC-CARD] Cached ${Object.keys(next).length} repositories.`);
}

main();