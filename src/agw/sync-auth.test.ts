import { describe, expect, it } from "vitest";
import { verifyAgwSyncRequest } from "./sync-auth";

describe("verifyAgwSyncRequest", () => {
	it("rejects when secret unset", () => {
		const req = new Request("https://x/agw/internal/sync");
		expect(verifyAgwSyncRequest(req, {})).toBe(false);
	});

	it("accepts Bearer secret", () => {
		const req = new Request("https://x/agw/internal/sync", {
			headers: { Authorization: "Bearer top-secret" },
		});
		expect(verifyAgwSyncRequest(req, { AGW_SYNC_SECRET: "top-secret" })).toBe(
			true,
		);
	});
});