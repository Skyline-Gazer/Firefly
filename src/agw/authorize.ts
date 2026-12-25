import type { AgwManifest } from "./types";
import type { AgwRoute } from "./router";

export function authorizeRoute(
	manifest: AgwManifest,
	route: AgwRoute,
): { ok: true } | { ok: false; status: number; message: string } {
	if (route.provider === "internal") {
		return { ok: true };
	}
	if (route.provider === "cdn") {
		return { ok: true };
	}
	if (route.provider === "bgm") {
		if (!manifest.bangumi) {
			return { ok: false, status: 403, message: "Bangumi gateway disabled." };
		}
		if (route.username !== manifest.bangumi.userId) {
			return { ok: false, status: 403, message: "User not allowed." };
		}
		if (
			route.subjectType !== undefined &&
			!manifest.bangumi.subjectTypes.includes(route.subjectType)
		) {
			return { ok: false, status: 403, message: "Subject type not allowed." };
		}
		return { ok: true };
	}
	if (route.provider === "mal") {
		if (!manifest.mal) {
			return { ok: false, status: 403, message: "MAL gateway disabled." };
		}
		if (route.username !== manifest.mal.username) {
			return { ok: false, status: 403, message: "User not allowed." };
		}
		const kind = route.kind === "animelist" ? "anime" : "manga";
		if (!manifest.mal.kinds.includes(kind)) {
			return { ok: false, status: 403, message: "List kind not allowed." };
		}
		return { ok: true };
	}
	return { ok: false, status: 404, message: "Not found." };
}