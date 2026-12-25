import { describe, expect, it } from "vitest";
import { isLikelyBinaryText, validateRepoPath } from "./path-validation";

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

describe("isLikelyBinaryText", () => {
	it("detects null bytes", () => {
		expect(isLikelyBinaryText("hello\u0000world")).toBe(true);
	});

	it("allows normal source text", () => {
		expect(isLikelyBinaryText('export const x = "ok";\n')).toBe(false);
	});
});
