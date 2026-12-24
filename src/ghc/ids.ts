import { createHash } from "node:crypto";
import type { GhcRoute } from "./types";

function canonicalRoute(route: GhcRoute): string {
	if (route.kind === "repo") {
		return `repo|${route.owner}|${route.repo}`;
	}
	if (route.kind === "avatar") {
		return `avatar|${route.owner}|${route.size}`;
	}
	if (route.kind === "contents") {
		return [
			"contents",
			route.owner,
			route.repo,
			route.path,
			route.ref ?? "",
			route.startLine ?? "",
			route.endLine ?? "",
		].join("|");
	}
	return [
		"commits",
		route.owner,
		route.repo,
		route.path,
		route.sha ?? "",
	].join("|");
}

/** Stable resource id for whitelist + URLs (`/ghc/i/{id}`). */
export function resourceIdForRoute(route: GhcRoute): string {
	const digest = createHash("sha256").update(canonicalRoute(route)).digest("hex");
	const prefix =
		route.kind === "repo"
			? "r"
			: route.kind === "avatar"
				? "a"
				: route.kind === "contents"
					? "f"
					: "c";
	return `${prefix}${digest.slice(0, 16)}`;
}

const ID_PATTERN = /^[raf][0-9a-f]{16}$/;

export function isValidResourceId(value: string): boolean {
	return ID_PATTERN.test(value);
}