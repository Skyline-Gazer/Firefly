import { getSortedPosts } from "@utils/content-utils";
import { renderFeedEntries } from "@utils/feed-utils";
import { url } from "@utils/url-utils";
import type { APIRoute } from "astro";
import { fromHtml } from "hast-util-from-html";
import { siteConfig } from "@/config";

export const prerender = true;

// Use rendered articles so MDX imports, frontmatter and author comments stay out.
type Node = ReturnType<typeof fromHtml>["children"][number];

function markdown(node: Node, base: URL, pre = false): string {
	if (node.type === "text") return pre ? node.value : node.value.replace(/\s+/g, " ");
	if (node.type !== "element") return "";
	const tag = node.tagName;
	const text = node.children.map((child) => markdown(child, base, pre || tag === "pre")).join("");
	if (tag === "br") return "\n";
	if (pre) return text;
	if (tag === "pre") {
		const fence = "~".repeat(Math.max(3, ...Array.from(text.matchAll(/~+/g), m => m[0].length + 1)));
		return "\n\n" + fence + "\n" + text.trimEnd() + "\n" + fence + "\n\n";
	}
	if (tag === "a" || tag === "img") {
		const target = tag === "a" ? node.properties.href : node.properties.src;
		const label = tag === "a" ? text : String(node.properties.alt ?? "");
		if (typeof target !== "string" || !URL.canParse(target, base)) return label;
		return (tag === "img" ? "!" : "") + "[" + label + "](" + new URL(target, base).href + ")";
	}
	if (/^h[1-6]$/.test(tag)) return "\n\n" + "#".repeat(Math.min(6, Number(tag[1]) + 2)) + " " + text.trim() + "\n\n";
	if (tag === "li") return "- " + text.trim() + "\n";
	if (tag === "td" || tag === "th") return text + " | ";
	if (tag === "tr") return text + "\n";
	if (["p", "div", "ul", "ol", "blockquote", "table", "section"].includes(tag)) return "\n\n" + text.trim() + "\n\n";
	return text;
}

export const GET: APIRoute = async ({ site }) => {
	const base = site ?? new URL(siteConfig.site_url);
	const now = Date.now();
	const posts = (await getSortedPosts()).filter(({ data }) =>
		!data.draft && data.published.getTime() <= now
	);
	const entries = await renderFeedEntries(posts, { includeContent: true });
	const sections = [
		"# " + siteConfig.title,
		"> " + (siteConfig.description || siteConfig.subtitle || siteConfig.title),
		"[Index](" + new URL(url("/llms.txt"), base).href + ")",
	];
	for (const entry of entries) {
		const source = new URL(entry.link, base);
		const root = fromHtml(entry.content, { fragment: true });
		const body = root.children.map((node) => markdown(node, source)).join("").trim();
		sections.push("## [" + entry.title + "](" + source.href + ")",
			"Published: " + entry.published.toISOString() + " · Updated: " + entry.updated.toISOString(),
			body || entry.description);
	}
	return new Response(sections.join("\n\n") + "\n", {
		headers: { "Content-Type": "text/plain; charset=utf-8" },
	});
};
