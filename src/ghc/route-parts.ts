import type { GhcRoute } from "./types";

export function routeToCacheParts(route: GhcRoute): string[] {
	if (route.kind === "repo") {
		return [route.kind, route.owner, route.repo];
	}
	if (route.kind === "contents") {
		return [
			route.kind,
			route.owner,
			route.repo,
			route.path,
			route.ref ?? "",
			String(route.startLine ?? ""),
			String(route.endLine ?? ""),
		];
	}
	if (route.kind === "commits") {
		return [route.kind, route.owner, route.repo, route.path, route.sha ?? ""];
	}
	return [route.kind, route.owner, String(route.size)];
}
