import { describe, expect, it } from "vitest";
import { normalizeUpstreamBody } from "./normalize";

describe("normalizeUpstreamBody repo privacy", () => {
	it("rejects private repo JSON", () => {
		const body = new TextEncoder().encode(
			JSON.stringify({ private: true, owner: { login: "x" } }),
		);
		const result = normalizeUpstreamBody(
			{ kind: "repo", owner: "x", repo: "y" },
			body,
			"application/json",
			"https://site.test",
		);
		expect(result).toMatchObject({
			error: { status: 403 },
		});
	});
});

describe("normalizeUpstreamBody contents bundle", () => {
	it("embeds commit metadata in processed contents", () => {
		const payload = {
			type: "file",
			encoding: "base64",
			content: Buffer.from("line1\nline2\n").toString("base64"),
			sha: "blob123",
		};
		const body = new TextEncoder().encode(JSON.stringify(payload));
		const result = normalizeUpstreamBody(
			{
				kind: "contents",
				owner: "o",
				repo: "r",
				path: "f.txt",
				ref: "main",
				startLine: 1,
				endLine: 1,
			},
			body,
			"application/json",
			"https://site.test",
			{ sha: "commit999", message: "feat: demo", date: "2026-01-01T00:00:00Z" },
		);
		expect(result).toBeInstanceOf(Uint8Array);
		if (result instanceof Uint8Array) {
			const parsed = JSON.parse(new TextDecoder().decode(result));
			expect(parsed.commitSha).toBe("commit999");
			expect(parsed.content).toBe("line1");
			expect(parsed.blobUrl).toContain("commit999");
		}
	});
});