import { describe, expect, it } from "vitest";
import { authorizeRoute } from "./authorize";
import type { AgwManifest } from "./types";

const manifest: AgwManifest = {
	version: 1,
	gatewayEnabled: true,
	syncIntervalHours: 6,
	bangumi: { userId: "1143164", subjectTypes: [1, 2, 3, 4] },
	mal: { username: "cuteleaf", kinds: ["anime", "manga"] },
};

describe("authorizeRoute", () => {
	it("allows whitelisted Bangumi user and subject type", () => {
		const auth = authorizeRoute(manifest, {
			provider: "bgm",
			kind: "collections",
			username: "1143164",
			subjectType: 2,
			limit: 30,
			offset: 0,
		});
		expect(auth).toEqual({ ok: true });
	});

	it("blocks other Bangumi users", () => {
		const auth = authorizeRoute(manifest, {
			provider: "bgm",
			kind: "collections",
			username: "other",
			limit: 30,
			offset: 0,
		});
		expect(auth.ok).toBe(false);
		if (auth.ok) return;
		expect(auth.status).toBe(403);
	});

	it("blocks disabled subject types", () => {
		const auth = authorizeRoute(manifest, {
			provider: "bgm",
			kind: "collections",
			username: "1143164",
			subjectType: 6,
			limit: 30,
			offset: 0,
		});
		expect(auth.ok).toBe(false);
	});

	it("allows MAL manga list for configured user", () => {
		const auth = authorizeRoute(manifest, {
			provider: "mal",
			kind: "mangalist",
			username: "cuteleaf",
			limit: 100,
			offset: 0,
			fields: "id,title",
		});
		expect(auth).toEqual({ ok: true });
	});
});