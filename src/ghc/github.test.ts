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

	it("lets concurrent callers each read the full JSON body", async () => {
		const payload = JSON.stringify({ private: false, stars: 3 });
		let calls = 0;
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				calls++;
				return new Response(payload, {
					status: 200,
					headers: { "Content-Type": "application/json" },
				});
			}),
		);

		const route = { kind: "repo" as const, owner: "o", repo: "r" };
		const [a, b, c] = await Promise.all([
			fetchGithub(route, {}),
			fetchGithub(route, {}),
			fetchGithub(route, {}),
		]);

		expect(calls).toBe(1);
		const bodies = await Promise.all([a.json(), b.json(), c.json()]);
		for (const body of bodies) {
			expect(body).toEqual({ private: false, stars: 3 });
		}
	});

	it("lets concurrent callers each read the full binary body", async () => {
		const bytes = new Uint8Array([137, 80, 78, 71, 13]);
		let calls = 0;
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				calls++;
				return new Response(bytes, {
					status: 200,
					headers: { "Content-Type": "image/png" },
				});
			}),
		);

		const route = { kind: "avatar" as const, owner: "octocat", size: 32 };
		const responses = await Promise.all([
			fetchGithub(route, {}),
			fetchGithub(route, {}),
		]);

		expect(calls).toBe(1);
		const read = await Promise.all(responses.map((r) => r.arrayBuffer()));
		for (const buf of read) {
			expect(new Uint8Array(buf)).toEqual(bytes);
		}
	});

	it("clears inflight entry when upstream fetch throws", async () => {
		let calls = 0;
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				calls++;
				throw new Error("network down");
			}),
		);

		const route = { kind: "repo" as const, owner: "o", repo: "r" };
		await expect(fetchGithub(route, {})).rejects.toThrow("network down");
		await expect(fetchGithub(route, {})).rejects.toThrow("network down");
		expect(calls).toBe(2);
	});
});
