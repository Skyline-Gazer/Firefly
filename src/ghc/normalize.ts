import type { CommitMeta } from "./contents-bundle";
import { assertPublicRepoMetadata } from "./public-access";
import {
	encodeGithubBlobPath,
	sliceFileLines,
} from "./line-range";
import {
	isLikelyBinaryText,
	MAX_FILE_BYTES,
} from "./path-validation";
import type { GhcRoute } from "./types";

export function ghcAvatarBaseUrl(requestUrl: string): string {
	const origin = new URL(requestUrl).origin;
	return `${origin}/ghc/i`;
}

export function normalizeUpstreamBody(
	route: GhcRoute,
	body: Uint8Array,
	contentType: string,
	_publicOrigin: string,
	commit?: CommitMeta,
): Uint8Array | { error: { status: number; message: string } } {
	const lowerType = contentType.toLowerCase();
	if (route.kind === "repo" || route.kind === "contents") {
		if (!lowerType.includes("application/json")) {
			return {
				error: {
					status: 415,
					message: "Unexpected upstream content type.",
				},
			};
		}
	}

	if (route.kind === "repo" && lowerType.includes("application/json")) {
		const decoded = new TextDecoder().decode(body);
		const parsed: unknown = JSON.parse(decoded);
		const pub = assertPublicRepoMetadata(parsed);
		if (!pub.ok) {
			return { error: { status: pub.status, message: pub.message } };
		}
		const normalized = rewriteRepoAvatar(parsed);
		return new TextEncoder().encode(JSON.stringify(normalized));
	}

	if (route.kind === "contents" && lowerType.includes("application/json")) {
		const decoded = new TextDecoder().decode(body);
		const parsed: unknown = JSON.parse(decoded);
		const processed = processContentsPayload(parsed, route, commit);
		if (!("ok" in processed) || processed.ok !== true) {
			return {
				error: {
					status: processed.status,
					message: processed.message,
				},
			};
		}
		return new TextEncoder().encode(JSON.stringify(processed));
	}

	return {
		error: { status: 415, message: "Unexpected upstream content type." },
	};
}

/** Strip third-party avatar URLs; cards load avatars via whitelisted /ghc ids. */
export function rewriteRepoAvatar(value: unknown): unknown {
	if (!isRecord(value)) return value;

	const owner = value.owner;
	if (!isRecord(owner)) return value;

	return {
		...value,
		owner: {
			...owner,
			avatar_url: undefined,
		},
	};
}

export type ProcessedContents =
	| {
			ok: true;
			path: string;
			ref?: string;
			sha: string;
			commitSha: string;
			commitMessage: string;
			commitDate: string | null;
			blobUrl: string;
			language: string | null;
			content: string;
			startLine: number;
			endLine: number;
			totalLines: number;
	  }
	| { ok: false; status: number; message: string };

function processContentsPayload(
	value: unknown,
	route: GhcRoute & { kind: "contents" },
	commit?: CommitMeta,
): ProcessedContents | { ok: false; status: number; message: string } {
	if (!isRecord(value)) {
		return { ok: false, status: 502, message: "Invalid GitHub contents payload." };
	}

	if (value.type !== "file") {
		return {
			ok: false,
			status: 400,
			message: "Only single text files are supported.",
		};
	}

	if (value.encoding !== "base64" || typeof value.content !== "string") {
		return {
			ok: false,
			status: 400,
			message: "Binary or unsupported file encoding.",
		};
	}

	const raw = decodeBase64(value.content.replace(/\n/g, ""));
	if (raw.byteLength > MAX_FILE_BYTES) {
		return { ok: false, status: 413, message: "File exceeds size limit." };
	}

	const text = new TextDecoder("utf-8", { fatal: false }).decode(raw);
	if (isLikelyBinaryText(text)) {
		return { ok: false, status: 400, message: "Binary files are not supported." };
	}

	const sliced = sliceFileLines(text, route.startLine, route.endLine);
	if (!sliced.ok) {
		return { ok: false, status: sliced.status, message: sliced.message };
	}

	const { content: slice, startLine, endLine, totalLines } = sliced;
	const blobSha = typeof value.sha === "string" ? value.sha : "";
	const commitSha = commit?.sha ?? blobSha;
	const lineHash =
		startLine === endLine ? `#L${startLine}` : `#L${startLine}-L${endLine}`;
	const encodedPath = encodeGithubBlobPath(route.path);
	const blobUrl = `https://github.com/${route.owner}/${route.repo}/blob/${commitSha}/${encodedPath}${lineHash}`;

	return {
		ok: true,
		path: route.path,
		ref: route.ref,
		sha: blobSha,
		commitSha,
		commitMessage: commit?.message ?? "Commit details unavailable",
		commitDate: commit?.date ?? null,
		blobUrl,
		language: guessLanguage(route.path),
		content: slice,
		startLine,
		endLine,
		totalLines,
	};
}

function decodeBase64(input: string): Uint8Array {
	const binary = atob(input);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

function guessLanguage(path: string): string | null {
	const lower = path.toLowerCase();
	if (lower.endsWith(".ts") || lower.endsWith(".tsx")) return "typescript";
	if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "javascript";
	if (lower.endsWith(".json") || lower.endsWith(".jsonc")) return "json";
	if (lower.endsWith(".md") || lower.endsWith(".mdx")) return "markdown";
	if (lower.endsWith(".yml") || lower.endsWith(".yaml")) return "yaml";
	if (lower.endsWith(".styl")) return "stylus";
	if (lower.endsWith(".css")) return "css";
	if (lower.endsWith(".astro")) return "astro";
	if (lower.endsWith(".svelte")) return "svelte";
	return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}