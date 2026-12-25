import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchContentsBundle } from "./contents-bundle";

describe("fetchContentsBundle", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("reads file at resolved commit sha", async () => {
		const calls: string[] = [];
		vi.stubGlobal(
			"fetch",
			vi.fn(async (input: RequestInfo | URL) => {
				const url = String(input);
				calls.push(url);
				if (url.includes("/commits?")) {
					return new Response(
						JSON.stringify([
							{
								sha: "ccc111",
								commit: { message: "sync", author: { date: "2026-01-02" } },
							},
						]),
						{ status: 200 },
					);
				}
				if (
					url.includes("/repos/o/r") &&
					!url.includes("/contents") &&
					!url.includes("/commits")
				) {
					return new Response(JSON.stringify({ private: false }), {
						status: 200,
					});
				}
				if (url.includes("/contents/") && url.includes("ref=ccc111")) {
					return new Response(
						JSON.stringify({
							type: "file",
							encoding: "base64",
							content: Buffer.from("a\nb\n").toString("base64"),
							sha: "blob1",
						}),
						{ status: 200 },
					);
				}
				return new Response("not found", { status: 404 });
			}),
		);

		const result = await fetchContentsBundle(
			{
				kind: "contents",
				owner: "o",
				repo: "r",
				path: "f.txt",
				ref: "main",
				startLine: 1,
				endLine: 1,
			},
			{},
		);

		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(result.commit.sha).toBe("ccc111");
			expect(calls.some((u) => u.includes("ref=ccc111"))).toBe(true);
		}
	});

	it("uses newly resolved commit when history advances", async () => {
		let pass = 0;
		vi.stubGlobal(
			"fetch",
			vi.fn(async (input: RequestInfo | URL) => {
				const url = String(input);
				if (url.includes("/commits?")) {
					pass++;
					const sha = pass === 1 ? "oldsha" : "newsha";
					return new Response(
						JSON.stringify([
							{
								sha,
								commit: { message: `m${pass}`, author: { date: "2026-01-02" } },
							},
						]),
						{ status: 200 },
					);
				}
				if (
					url.includes("/repos/o/r") &&
					!url.includes("/contents") &&
					!url.includes("/commits")
				) {
					return new Response(JSON.stringify({ private: false }), {
						status: 200,
					});
				}
				if (url.includes("/contents/")) {
					const ref = url.includes("ref=newsha") ? "newsha" : "oldsha";
					return new Response(
						JSON.stringify({
							type: "file",
							encoding: "base64",
							content: Buffer.from(`content-${ref}\n`).toString("base64"),
							sha: "blob1",
						}),
						{ status: 200 },
					);
				}
				return new Response("not found", { status: 404 });
			}),
		);

		const route = {
			kind: "contents" as const,
			owner: "o",
			repo: "r",
			path: "f.txt",
			ref: "main",
		};
		const first = await fetchContentsBundle(route, {});
		const second = await fetchContentsBundle(route, {});
		expect(first.ok && second.ok).toBe(true);
		if (first.ok && second.ok) {
			expect(first.commit.sha).toBe("oldsha");
			expect(second.commit.sha).toBe("newsha");
		}
	});
});
