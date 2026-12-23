/// <reference types="mdast" />
import { h } from "hastscript";
import fileSnapshots from "../constants/github-file-snapshots.json" with {
	type: "json",
};
import { isValidGithubRepository } from "../utils/github-card-utils.ts";
import { fileRouteIds } from "../utils/github-ghc-lookup.ts";
import { isValidRef, validateRepoPath } from "../ghc/path-validation.ts";

function parseLineRange(lines) {
	if (!lines?.trim()) return {};
	const parts = String(lines)
		.split("-")
		.map((p) => p.trim());
	if (parts.length === 1) {
		const n = Number(parts[0]);
		if (!Number.isInteger(n) || n < 1) return null;
		return { startLine: n, endLine: n };
	}
	if (parts.length === 2) {
		const start = Number(parts[0]);
		const end = Number(parts[1]);
		if (
			!Number.isInteger(start) ||
			!Number.isInteger(end) ||
			start < 1 ||
			end < start
		) {
			return null;
		}
		return { startLine: start, endLine: end };
	}
	return null;
}

function snapshotKey(repo, filePath, ref) {
	return `${repo.toLowerCase()}|${filePath}|${ref ?? ""}`;
}

function sliceLines(content, startLine, endLine) {
	const lines = content.split("\n");
	const start = Math.max(1, startLine ?? 1);
	const end = Math.min(lines.length, endLine ?? lines.length);
	return lines.slice(start - 1, end).join("\n");
}

function escapeHtml(text) {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;");
}

/**
 * GitHub file card (`::githubfile{repo path ref lines?}`).
 */
export function GithubFileCardComponent(properties, children) {
	if (Array.isArray(children) && children.length !== 0) {
		return h("div", { class: "hidden" }, [
			'Invalid directive. ("githubfile" must be leaf type)',
		]);
	}

	const repo = properties.repo;
	const filePath = properties.path;
	const ref = properties.ref?.trim() || undefined;
	const lineRange = parseLineRange(properties.lines);

	if (!isValidGithubRepository(repo)) {
		return h("div", { class: "hidden" }, ["Invalid repository."]);
	}
	if (!filePath || validateRepoPath(filePath).ok !== true) {
		return h("div", { class: "hidden" }, ["Invalid file path."]);
	}
	if (ref && !isValidRef(ref)) {
		return h("div", { class: "hidden" }, ["Invalid ref."]);
	}
	if (lineRange === null) {
		return h("div", { class: "hidden" }, ["Invalid line range."]);
	}

	const ids = fileRouteIds(
		repo,
		filePath,
		ref,
		lineRange.startLine,
		lineRange.endLine,
	);
	const cardId = `GF${Math.random().toString(36).slice(-6)}`;
	const [owner, name] = repo.split("/");
	const githubUrl = `https://github.com/${owner}/${name}/blob/${ref ?? "HEAD"}/${filePath}`;

	const snap =
		fileSnapshots[snapshotKey(repo, filePath, ref)] ?? null;
	const codeText =
		snap?.content != null
			? sliceLines(
					snap.content,
					lineRange.startLine,
					lineRange.endLine,
				)
			: "File preview unavailable";

	const metaCommit =
		snap?.commitMessage != null
			? snap.commitMessage
			: "Commit details unavailable";

	return h(
		`figure#${cardId}`,
		{
			class: `card-github-file${snap ? "" : " fetch-error"}`,
			"data-repo": repo,
			"data-path": filePath,
			...(ref ? { "data-ref": ref } : {}),
			...(ids
				? {
						"data-ghc-contents": ids.contentsId,
						"data-ghc-commits": ids.commitsId,
					}
				: {}),
			"data-github-url": githubUrl,
			...(lineRange.startLine
				? {
						"data-start-line": String(lineRange.startLine),
						"data-end-line": String(lineRange.endLine ?? lineRange.startLine),
					}
				: {}),
		},
		[
			h("div", { class: "gfc-header" }, [
				h("a", { class: "gfc-path", href: githubUrl, target: "_blank" }, [
					`${name}/${filePath}`,
				]),
				h("span", { class: "gfc-ref" }, ref ?? "default branch"),
			]),
			h("div", { class: "gfc-meta" }, [
				h("span", { class: "gfc-commit-msg" }, metaCommit),
			]),
			h("pre", { class: "gfc-pre" }, [
				h(
					"code",
					{
						class: "gfc-code",
						"data-language": snap?.language ?? "text",
					},
					escapeHtml(codeText),
				),
			]),
		],
	);
}