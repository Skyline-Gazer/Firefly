import manifest from "@/constants/github-ghc-manifest.json" with { type: "json" };
import { resourceIdForRoute } from "@/ghc/ids";
import type { GhcManifest, GhcRoute } from "@/ghc/types";

const whitelist = manifest as GhcManifest;

export function ghcResourceId(route: GhcRoute): string {
	return resourceIdForRoute(route);
}

export function ghcUrlForRoute(route: GhcRoute): string {
	const id = resourceIdForRoute(route);
	if (!whitelist.resources[id]) return "";
	return `/ghc/i/${id}`;
}

export function repoRouteIds(repo: string): {
	repoId: string;
	avatarId: string;
} | null {
	const [owner, name] = repo.split("/");
	if (!owner || !name) return null;
	const repoId = resourceIdForRoute({ kind: "repo", owner, repo: name });
	const avatarId = resourceIdForRoute({ kind: "avatar", owner, size: 32 });
	if (!whitelist.resources[repoId]) return null;
	return { repoId, avatarId };
}

export function fileRouteIds(
	repo: string,
	filePath: string,
	ref?: string,
	startLine?: number,
	endLine?: number,
): { contentsId: string; commitsId: string } | null {
	const [owner, name] = repo.split("/");
	if (!owner || !name) return null;
	const contentsId = resourceIdForRoute({
		kind: "contents",
		owner,
		repo: name,
		path: filePath,
		ref,
		startLine,
		endLine,
	});
	const commitsId = resourceIdForRoute({
		kind: "commits",
		owner,
		repo: name,
		path: filePath,
		sha: ref,
	});
	if (!whitelist.resources[contentsId] || !whitelist.resources[commitsId]) {
		return null;
	}
	return { contentsId, commitsId };
}