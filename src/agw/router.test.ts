import { describe, expect, it } from "vitest";
import { parseAgwRequest } from "./router";

describe("parseAgwRequest", () => {
	it("parses Bangumi collections", () => {
		const parsed = parseAgwRequest(
			new URL(
				"https://site.test/agw/bgm/v0/users/alice/collections?subject_type=2&limit=30&offset=0",
			),
		);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.route).toMatchObject({
			provider: "bgm",
			username: "alice",
			subjectType: 2,
			limit: 30,
			offset: 0,
		});
	});

	it("parses MAL animelist with fields", () => {
		const parsed = parseAgwRequest(
			new URL(
				"https://site.test/agw/mal/v2/users/bob/animelist?fields=id,title&limit=50&offset=100",
			),
		);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.route).toMatchObject({
			provider: "mal",
			kind: "animelist",
			username: "bob",
			fields: "id,title",
			limit: 50,
			offset: 100,
		});
	});

	it("parses CDN image path", () => {
		const parsed = parseAgwRequest(
			new URL("https://site.test/agw/cdn/bgm/deadbeef"),
		);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.route).toEqual({
			provider: "cdn",
			providerKey: "bgm",
			imageId: "deadbeef",
		});
	});

	it("rejects unknown paths", () => {
		const parsed = parseAgwRequest(
			new URL("https://site.test/agw/bgm/v0/users/x/avatar"),
		);
		expect(parsed.ok).toBe(false);
	});
});