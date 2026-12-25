import { describe, expect, it } from "vitest";
import type { GhcClientResult } from "./ghc-fetch";
import {
	type ContentsPayload,
	planFileCardRefresh,
	REVOKED_FILE_TEXT,
} from "./github-file-card-client";

const contents: ContentsPayload = {
	ok: true,
	content: "line",
	sha: "b",
	commitSha: "c",
	commitMessage: "feat: x",
	commitDate: "2026-01-01T00:00:00Z",
	blobUrl: "https://github.com/o/r/blob/c/f.txt",
	language: "typescript",
	startLine: 1,
	endLine: 1,
};

describe("planFileCardRefresh", () => {
	it("applies ok payloads", () => {
		const result: GhcClientResult<ContentsPayload> = {
			outcome: "ok",
			data: contents,
		};
		expect(planFileCardRefresh(result)).toEqual({
			action: "apply",
			data: contents,
		});
	});

	it("revokes on denial without static reuse", () => {
		expect(planFileCardRefresh({ outcome: "denied", status: 404 })).toEqual({
			action: "revoked",
		});
		expect(REVOKED_FILE_TEXT.content).toContain("unavailable");
	});

	it("uses static fallback when /ghc runtime is absent", () => {
		expect(planFileCardRefresh({ outcome: "no-runtime" })).toEqual({
			action: "static",
		});
	});
});
