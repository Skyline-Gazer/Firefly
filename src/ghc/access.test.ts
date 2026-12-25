import { describe, expect, it } from "vitest";
import { evaluateSameOriginAccess } from "./access";

describe("evaluateSameOriginAccess", () => {
	it("allows same-origin fetch", () => {
		const request = new Request("https://blog.example/ghc/i/rabc", {
			headers: {
				Origin: "https://blog.example",
				"Sec-Fetch-Site": "same-origin",
			},
		});
		expect(evaluateSameOriginAccess(request)).toEqual({ allowed: true });
	});

	it("rejects foreign Origin", () => {
		const request = new Request("https://blog.example/ghc/i/rabc", {
			headers: { Origin: "https://evil.example" },
		});
		expect(evaluateSameOriginAccess(request).allowed).toBe(false);
	});

	it("rejects cross-site Sec-Fetch-Site", () => {
		const request = new Request("https://blog.example/ghc/i/rabc", {
			headers: { "Sec-Fetch-Site": "cross-site" },
		});
		expect(evaluateSameOriginAccess(request).allowed).toBe(false);
	});
});
