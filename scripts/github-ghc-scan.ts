import fs from "node:fs/promises";
import path from "node:path";
import { glob } from "glob";
import { extractGithubDirectives } from "../src/ghc/markdown-directives";
import { resourceIdForRoute } from "../src/ghc/ids";
import { isValidRef, validateRepoPath } from "../src/ghc/path-validation";
import type { GhcManifest, GhcRoute } from "../src/ghc/types";
import { isValidGithubRepository } from "../src/utils/github-card-utils";

const CONTENT_GLOB = "src/content/**/*.{md,mdx}";

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---/;

function markdownBody(raw: string): string {
	const match = raw.match(FRONTMATTER);
	return match ? raw.slice(match[0].length) : raw;
}

function isDraftContent(raw: string): boolean {
	const match = raw.match(FRONTMATTER);
	if (!match) return false;
	const fm = match[1];
	return /^draft:\s*true\s*$/m.test(fm) || /\ndraft:\s*true\b/.test(fm);
}

function parseLineRange(
	lines: string | undefined,
): { startLine?: number; endLine?: number } | null {
	if (!lines?.trim()) return {};
	const parts = lines.split("-").map((p) => p.trim());
	if (parts.length === 1) {
		const n = Number(parts[0]);
		if (!Number.isInteger(n) || n < 1) return null;
		return { startLine: n, endLine: n };
	}
	if (parts.length === 2) {
		const start = Number(parts[0]);
		const end = Number(parts[1]);
		if (
			!Number.isInteger(start) ||
			!Number.isInteger(end) ||
			start < 1 ||
			end < start
		) {
			return null;
		}
		return { startLine: start, endLine: end };
	}
	return null;
}

export async function collectGhcRoutesFromContent(
	files: string[],
): Promise<GhcRoute[]> {
	const routes: GhcRoute[] = [];
	const seen = new Set<string>();

	const addRoute = (route: GhcRoute) => {
		const id = resourceIdForRoute(route);
		if (seen.has(id)) return;
		seen.add(id);
		routes.push(route);
	};

	for (const file of files) {
		const raw = await fs.readFile(file, "utf-8");
		if (isDraftContent(raw)) continue;
		const directives = extractGithubDirectives(markdownBody(raw));

		for (const directive of directives) {
			if (directive.kind === "github") {
				const repo = directive.repo;
				if (!isValidGithubRepository(repo)) continue;
				const [owner, name] = repo.split("/");
				addRoute({ kind: "repo", owner, repo: name });
				addRoute({ kind: "avatar", owner, size: 32 });
				continue;
			}

			const attrs = directive.attrs;
			const repo = attrs.repo;
			const filePath = attrs.path;
			const ref = attrs.ref?.trim() || undefined;
			const lineRange = parseLineRange(attrs.lines);

			if (!isValidGithubRepository(repo)) continue;
			if (!filePath || validateRepoPath(filePath).ok !== true) continue;
			if (ref && !isValidRef(ref)) continue;
			if (lineRange === null) continue;

			const [owner, name] = repo.split("/");
			const contentsRoute: GhcRoute = {
				kind: "contents",
				owner,
				repo: name,
				path: filePath,
				ref,
				...(lineRange.startLine
					? {
							startLine: lineRange.startLine,
							endLine: lineRange.endLine ?? lineRange.startLine,
						}
					: {}),
			};
			addRoute(contentsRoute);
		}
	}

	return routes;
}

export async function collectGhcRoutes(): Promise<GhcRoute[]> {
	const files = await glob(CONTENT_GLOB);
	return collectGhcRoutesFromContent(files);
}

export function routesToManifest(routes: GhcRoute[]): GhcManifest {
	const resources: GhcManifest["resources"] = {};
	for (const route of routes) {
		const id = resourceIdForRoute(route);
		resources[id] = { route };
	}
	return { version: 1, resources };
}

export async function writeGhcManifest(outputPath: string): Promise<number> {
	const routes = await collectGhcRoutes();
	const manifest = routesToManifest(routes);
	await fs.mkdir(path.dirname(outputPath), { recursive: true });
	await fs.writeFile(
		outputPath,
		`${JSON.stringify(manifest, null, "\t")}\n`,
	);
	return Object.keys(manifest.resources).length;
}