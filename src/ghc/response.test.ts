import { describe, expect, it } from "vitest";
import { applyBrowserCache } from "./response";

describe("applyBrowserCache", () => {
	it("does not extend browser max-age when fresh TTL is zero (STALE)", () => {
		const headers = applyBrowserCache(new Headers(), 0, 42, "STALE", "k");
		const cc = headers.get("Cache-Control") ?? "";
		expect(cc).toContain("max-age=0");
		expect(cc).not.toContain("max-age=1800");
		expect(cc).toContain("stale-while-revalidate=42");
	});
});
