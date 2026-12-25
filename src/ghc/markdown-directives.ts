import type { Root } from "mdast";
import remarkDirective from "remark-directive";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";

export type GithubDirective =
	| { kind: "github"; repo: string; raw: string }
	| { kind: "githubfile"; attrs: Record<string, string>; raw: string };

function directiveAttributes(node: {
	attributes?: Record<string, string | null | undefined> | null;
}): Record<string, string> {
	const attrs = node.attributes ?? {};
	const normalized: Record<string, string> = {};
	for (const [key, value] of Object.entries(attrs)) {
		if (value != null && value !== "") {
			normalized[key] = String(value);
		}
	}
	return normalized;
}

/** Published markdown body only — no frontmatter. */
export function extractGithubDirectives(
	markdownBody: string,
): GithubDirective[] {
	const tree = unified()
		.use(remarkParse)
		.use(remarkDirective)
		.parse(markdownBody) as Root;

	const directives: GithubDirective[] = [];

	visit(tree, (node) => {
		if (node.type !== "leafDirective" && node.type !== "textDirective") {
			return;
		}
		const name = "name" in node && node.name ? node.name.toLowerCase() : "";
		if (name === "github") {
			const attrs = directiveAttributes(node);
			const repo = attrs.repo?.trim();
			if (!repo) return;
			directives.push({
				kind: "github",
				repo,
				raw: `::github{repo="${repo}"}`,
			});
			return;
		}
		if (name === "githubfile") {
			directives.push({
				kind: "githubfile",
				attrs: directiveAttributes(node),
				raw: "::githubfile",
			});
		}
	});

	return directives;
}
