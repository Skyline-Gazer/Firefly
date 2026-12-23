import fs from "node:fs/promises";
import path from "node:path";
import { glob } from "glob";
import { isValidGithubRepository } from "../src/utils/github-card-utils";
import {
	fetchPublicRepoJson,
	isBuildAccessFailure,
} from "./github-build-api";

const OUTPUT_FILE = "src/constants/github-card-data.json";
const CONTENT_GLOB = "src/content/**/*.{md,mdx}";
const GITHUB_DIRECTIVE_PATTERN =
	/::github\s*\{[^}]*\brepo\s*=\s*["']([^"']+)["'][^}]*\}/g;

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

async function findRepositories(): Promise<Map<string, string>> {
	const repositories = new Map<string, string>();
	const contentFiles = await glob(CONTENT_GLOB);

	for (const file of contentFiles) {
		const content = await fs.readFile(file, "utf-8");
		for (const match of content.matchAll(GITHUB_DIRECTIVE_PATTERN)) {
			const repo = match[1];
			if (isValidGithubRepository(repo)) {
				repositories.set(repo.toLowerCase(), repo);
			}
		}
	}

	return repositories;
}

async function fetchRepositoryData(repo: string): Promise<GithubCardData> {
	const [owner, name] = repo.split("/");
	const response = await fetchPublicRepoJson(owner, name);
	if (!response.ok) {
		throw new Error(`GitHub API returned ${response.status}`);
	}

	const data = response.data;
	const ownerMeta =
		typeof data.owner === "object" && data.owner !== null
			? (data.owner as Record<string, unknown>)
			: null;
	const license =
		typeof data.license === "object" && data.license !== null
			? (data.license as Record<string, unknown>)
			: null;
	return {
		description:
			typeof data.description === "string"
				? data.description.replace(/:[a-zA-Z0-9_]+:/g, "")
				: null,
		language: typeof data.language === "string" ? data.language : null,
		avatarUrl:
			typeof ownerMeta?.avatar_url === "string"
				? ownerMeta.avatar_url
				: null,
		license:
			typeof license?.spdx_id === "string" ? license.spdx_id : null,
	};
}

async function main() {
	const existingCache = await readCache();
	const repositories = await findRepositories();
	const nextCache: GithubCardCache = {};
	let updated = 0;

	for (const [cacheKey, repo] of repositories) {
		try {
			nextCache[cacheKey] = await fetchRepositoryData(repo);
			updated++;
		} catch (error) {
			const status =
				error instanceof Error && /returned (\d+)/.test(error.message)
					? Number(/returned (\d+)/.exec(error.message)?.[1])
					: 0;
			if (
				existingCache[cacheKey] &&
				!isBuildAccessFailure(status)
			) {
				nextCache[cacheKey] = existingCache[cacheKey];
				console.warn(
					`[GITHUB-CARD] Failed to refresh ${repo}; keeping cached data.`,
					error,
				);
			} else {
				console.warn(
					`[GITHUB-CARD] Failed to load ${repo}; the card will use its fallback state.`,
					error,
				);
			}
		}
	}

	const sortedCache = Object.fromEntries(
		Object.entries(nextCache).sort(([a], [b]) => a.localeCompare(b)),
	);
	await fs.mkdir(path.dirname(OUTPUT_FILE), { recursive: true });
	await fs.writeFile(
		OUTPUT_FILE,
		`${JSON.stringify(sortedCache, null, "\t")}\n`,
	);
	console.log(
		`[GITHUB-CARD] Cached ${Object.keys(sortedCache).length} repositories (${updated} refreshed).`,
	);
}

main();
