import { getSortedPosts } from "@utils/content-utils";
import { renderFeedEntries } from "@utils/feed-utils";
import { hastToLlmsMarkdown } from "@utils/llms-full-markdown";
import { url } from "@utils/url-utils";
import type { APIRoute } from "astro";
import { fromHtml } from "hast-util-from-html";
import { siteConfig } from "@/config";

export const prerender = true;

export const GET: APIRoute = async ({ site }) => {
	const base = site ?? new URL(siteConfig.site_url);
	const now = Date.now();
	const posts = (await getSortedPosts({ mode: "feed" })).filter(
		({ data }) => !data.draft && data.published.getTime() <= now,
	);
	const entries = await renderFeedEntries(posts, { includeContent: true });
	const sections = [
		"# " + siteConfig.title,
		"> " + (siteConfig.description || siteConfig.subtitle || siteConfig.title),
		"[Index](" + new URL(url("/llms.txt"), base).href + ")",
	];
	for (const entry of entries) {
		let source: URL;
		try {
			source = new URL(entry.link, base);
		} catch {
			sections.push("## " + entry.title, entry.description);
			continue;
		}
		const root = fromHtml(entry.content, { fragment: true });
		const body = root.children
			.map((node) => hastToLlmsMarkdown(node, source))
			.join("")
			.trim();
		sections.push(
			"## [" + entry.title + "](" + source.href + ")",
			"Published: " +
				entry.published.toISOString() +
				" · Updated: " +
				entry.updated.toISOString(),
			body || entry.description,
		);
	}
	return new Response(sections.join("\n\n") + "\n", {
		headers: { "Content-Type": "text/plain; charset=utf-8" },
	});
};
