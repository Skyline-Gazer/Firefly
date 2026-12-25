/** Build-time file snapshot key (includes authorized line range). */
/** `endLine` 0 = authorized full file (no `lines` attribute). */
export function fileSnapshotKey(
	repo: string,
	filePath: string,
	ref: string | undefined,
	startLine?: number,
	endLine?: number,
): string {
	const start = startLine ?? 1;
	const hasRange = startLine !== undefined || endLine !== undefined;
	const end = hasRange ? (endLine ?? startLine ?? start) : 0;
	return `${repo.toLowerCase()}|${filePath}|${ref ?? ""}|${start}|${end}`;
}
