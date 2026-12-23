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
});