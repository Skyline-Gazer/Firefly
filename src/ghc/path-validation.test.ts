import { describe, expect, it } from "vitest";
import { validateRepoPath } from "./path-validation";

describe("validateRepoPath", () => {
	it("accepts normal paths", () => {
		expect(validateRepoPath("src/index.ts").ok).toBe(true);
	});

	it("rejects parent segments", () => {
		expect(validateRepoPath("../secret").ok).toBe(false);
	});

	it("rejects encoded traversal", () => {
		expect(validateRepoPath("..%2fetc/passwd").ok).toBe(false);
	});
});