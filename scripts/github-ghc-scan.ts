import fs from "node:fs/promises";
import path from "node:path";
import { glob } from "glob";
import matter from "gray-matter";
import { extractGithubDirectives } from "../src/ghc/markdown-directives";
import { resourceIdForRoute } from "../src/ghc/ids";
import { isValidRef, validateRepoPath } from "../src/ghc/path-validation";
import type { GhcManifest, GhcRoute } from "../src/ghc/types";
import { isValidGithubRepository } from "../src/utils/github-card-utils";

const CONTENT_GLOB = "src/content/**/*.{md,mdx}";

type ParsedContentFile =
	| { ok: true; data: Record<string, unknown>; body: string }
	| { ok: false };

/** Same rule as production `getCollection` filters: `data.draft !== true`. */
export function isDraftContent(raw: string): boolean {
	const parsed = parseContentFile(raw);
	if (!parsed.ok) return false;
	return parsed.data.draft === true;
}

/** Skip draft posts and any file whose frontmatter cannot be parsed safely. */
export function shouldScanContentFile(raw: string): boolean {
	const parsed = parseContentFile(raw);
	if (!parsed.ok) return false;
	return parsed.data.draft !== true;
}

export function parseContentFile(raw: string): ParsedContentFile {
	try {
		const { data, content } = matter(raw);
		if (data === null || typeof data !== "object" || Array.isArray(data)) {
			return { ok: false };
		}
		return { ok: true, data: data as Record<string, unknown>, body: content };
	} catch {
		return { ok: false };
	}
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
		const parsed = parseContentFile(raw);
		if (!parsed.ok || parsed.data.draft === true) continue;
		const directives = extractGithubDirectives(parsed.body);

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