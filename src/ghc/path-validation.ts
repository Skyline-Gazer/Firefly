const NAME_PATTERN = /^[A-Za-z0-9_.-]{1,100}$/;
export const MAX_PATH_LENGTH: number = 512;
export const MAX_REF_LENGTH: number = 100;
export const MAX_FILE_BYTES: number = 256 * 1024;

export function isValidGithubName(value: unknown): value is string {
	return typeof value === "string" && NAME_PATTERN.test(value);
}

function hasAsciiControl(value: string): boolean {
	for (const ch of value) {
		const code = ch.charCodeAt(0);
		if (code <= 0x1f || code === 0x7f) return true;
	}
	return false;
}

export function isValidRef(value: string): boolean {
	return (
		value.length > 0 &&
		value.length <= MAX_REF_LENGTH &&
		!hasAsciiControl(value)
	);
}

export function validateRepoPath(
	path: string,
): { ok: true } | { ok: false; message: string } {
	if (
		!path ||
		path.length > MAX_PATH_LENGTH ||
		path.includes("\\") ||
		hasAsciiControl(path) ||
		/%2f|%2F|%5c|%5C|%2e%2e/i.test(path)
	) {
		return { ok: false, message: "Invalid GitHub file path." };
	}

	try {
		const decoded = decodeURIComponent(path);
		if (decoded !== path && validateRepoPath(decoded).ok === false) {
			return { ok: false, message: "Invalid GitHub file path." };
		}
	} catch {
		return { ok: false, message: "Invalid GitHub file path." };
	}

	const parts = path.split("/");
	if (parts.some((part) => part === "" || part === "." || part === "..")) {
		return {
			ok: false,
			message:
				"GitHub file path cannot contain empty, current, or parent segments.",
		};
	}

	return { ok: true };
}

export function decodePathSegment(segment: string): string | null {
	try {
		const once = decodeURIComponent(segment);
		return once.includes("%") ? decodeURIComponent(once) : once;
	} catch {
		return null;
	}
}

export function isLikelyBinaryText(text: string): boolean {
	if (text.includes("\u0000")) return true;
	let control = 0;
	const sample = text.slice(0, 4096);
	for (const char of sample) {
		const code = char.charCodeAt(0);
		if (code < 9 || (code > 13 && code < 32)) control++;
	}
	return control > sample.length * 0.1;
}
