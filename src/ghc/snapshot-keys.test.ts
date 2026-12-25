import { describe, expect, it } from "vitest";
import { fileSnapshotKey } from "./snapshot-keys";

describe("fileSnapshotKey", () => {
	it("includes line range in the key", () => {
		expect(fileSnapshotKey("O/R", "path.txt", "main", 2, 5)).toBe(
			"o/r|path.txt|main|2|5",
		);
	});

	it("uses end 0 for full-file references", () => {
		expect(fileSnapshotKey("O/R", "path.txt", "main")).toBe(
			"o/r|path.txt|main|1|0",
		);
	});
});
