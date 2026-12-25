export type LineSliceResult =
	| {
			ok: true;
			content: string;
			startLine: number;
			endLine: number;
			totalLines: number;
	  }
	| { ok: false; status: number; message: string };

export function sliceFileLines(
	fullText: string,
	startLine: number | undefined,
	endLine: number | undefined,
): LineSliceResult {
	const lines = fullText.split("\n");
	const totalLines = lines.length;
	const start = Math.max(1, startLine ?? 1);
	const requestedEnd = endLine ?? totalLines;
	const end = Math.min(totalLines, requestedEnd);

	if (start > totalLines || start > end) {
		return { ok: false, status: 400, message: "Invalid line range." };
	}

	return {
		ok: true,
		content: lines.slice(start - 1, end).join("\n"),
		startLine: start,
		endLine: end,
		totalLines,
	};
}

export function encodeGithubBlobPath(path: string): string {
	return path.split("/").map(encodeURIComponent).join("/");
}
