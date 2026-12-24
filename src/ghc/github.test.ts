import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchGithub } from "./github";

describe("fetchGithub coalescing", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("dedupes concurrent requests to the same upstream URL", async () => {
		let calls = 0;
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				calls++;
				await new Promise((r) => setTimeout(r, 10));
				return new Response(JSON.stringify({ private: false }), {
					status: 200,
					headers: { "Content-Type": "application/json" },
				});
			}),
		);

		const route = { kind: "repo" as const, owner: "o", repo: "r" };
		await Promise.all([
			fetchGithub(route, {}),
			fetchGithub(route, {}),
			fetchGithub(route, {}),
		]);

		expect(calls).toBe(1);
	});
});