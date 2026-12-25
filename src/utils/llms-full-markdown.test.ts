import { fromHtml } from "hast-util-from-html";
import { describe, expect, it } from "vitest";
import { hastToLlmsMarkdown } from "./llms-full-markdown";

const base = new URL("https://example.com/posts/demo/");

describe("hastToLlmsMarkdown", () => {
	it("keeps link text when href cannot be resolved", () => {
		const root = fromHtml('<p><a href="http://">Broken</a></p>', {
			fragment: true,
		});
		const out = root.children
			.map((node) => hastToLlmsMarkdown(node, base))
			.join("");
		expect(out).toContain("Broken");
		expect(out).not.toContain("http://");
	});

	it("resolves relative links safely", () => {
		const root = fromHtml('<p><a href="/about/">About</a></p>', {
			fragment: true,
		});
		const out = root.children
			.map((node) => hastToLlmsMarkdown(node, base))
			.join("");
		expect(out).toContain("[About](https://example.com/about/)");
	});

	it("numbers ordered list items", () => {
		const root = fromHtml("<ol><li>One</li><li>Two</li></ol>", {
			fragment: true,
		});
		const out = root.children
			.map((node) => hastToLlmsMarkdown(node, base))
			.join("");
		expect(out).toContain("1. One");
		expect(out).toContain("2. Two");
		expect(out).not.toMatch(/^- /m);
	});

	it("preserves fenced code blocks", () => {
		const root = fromHtml("<pre><code>const x = 1;</code></pre>", {
			fragment: true,
		});
		const out = root.children
			.map((node) => hastToLlmsMarkdown(node, base))
			.join("");
		expect(out).toContain("const x = 1;");
		expect(out).toMatch(/~~~+/);
	});
});
