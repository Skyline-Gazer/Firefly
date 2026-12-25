import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchGhcResource } from "./ghc-fetch";

describe("fetchGhcResource", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("classifies JSON 404 as denied", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async () =>
					new Response(JSON.stringify({ error: true }), {
						status: 404,
						headers: { "Content-Type": "application/json" },
					}),
			),
		);
		const result = await fetchGhcResource("/ghc/i/x");
		expect(result).toEqual({ outcome: "denied", status: 404 });
	});

	it("classifies HTML 404 as missing runtime", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async () =>
					new Response("<html></html>", {
						status: 404,
						headers: { "Content-Type": "text/html" },
					}),
			),
		);
		const result = await fetchGhcResource("/ghc/i/x");
		expect(result).toEqual({ outcome: "no-runtime" });
	});
});
