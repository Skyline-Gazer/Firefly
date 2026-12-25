import type { ElementContent, RootContent } from "hast";

export type HastChild = RootContent | ElementContent;

export type ListContext = {
	ordered: boolean;
	index: number;
};

function absoluteHref(target: string, base: URL): string | null {
	try {
		if (!URL.canParse(target, base)) return null;
		return new URL(target, base).href;
	} catch {
		return null;
	}
}

export function hastToLlmsMarkdown(
	node: HastChild,
	base: URL,
	pre = false,
	listCtx?: ListContext,
): string {
	if (node.type === "text")
		return pre ? node.value : node.value.replace(/\s+/g, " ");
	if (node.type !== "element") return "";
	const tag = node.tagName;
	const ordered = tag === "ol";
	const nextListCtx: ListContext | undefined = ordered
		? { ordered: true, index: 0 }
		: tag === "ul"
			? { ordered: false, index: 0 }
			: listCtx;
	const text = node.children
		.map((child: HastChild, i: number) => {
			const ctx =
				nextListCtx &&
				tag === "ol" &&
				child.type === "element" &&
				child.tagName === "li"
					? { ordered: true, index: i + 1 }
					: nextListCtx &&
							tag === "ul" &&
							child.type === "element" &&
							child.tagName === "li"
						? { ordered: false, index: i + 1 }
						: nextListCtx;
			return hastToLlmsMarkdown(child, base, pre || tag === "pre", ctx);
		})
		.join("");
	if (tag === "br") return "\n";
	if (pre) return text;
	if (tag === "pre") {
		const fence = "~".repeat(
			Math.max(
				3,
				...Array.from(
					text.matchAll(/~+/g),
					(m: RegExpMatchArray) => m[0].length + 1,
				),
			),
		);
		return "\n\n" + fence + "\n" + text.trimEnd() + "\n" + fence + "\n\n";
	}
	if (tag === "a" || tag === "img") {
		const rawTarget = tag === "a" ? node.properties.href : node.properties.src;
		const label = tag === "a" ? text : String(node.properties.alt ?? "");
		if (typeof rawTarget !== "string") return label;
		const href = absoluteHref(rawTarget, base);
		if (!href) return label;
		return (tag === "img" ? "!" : "") + "[" + label + "](" + href + ")";
	}
	if (/^h[1-6]$/.test(tag))
		return (
			"\n\n" +
			"#".repeat(Math.min(6, Number(tag[1]) + 2)) +
			" " +
			text.trim() +
			"\n\n"
		);
	if (tag === "li") {
		if (listCtx?.ordered) return `${listCtx.index}. ` + text.trim() + "\n";
		return "- " + text.trim() + "\n";
	}
	if (tag === "td" || tag === "th") return text + " | ";
	if (tag === "tr") return text + "\n";
	if (["p", "div", "ul", "ol", "blockquote", "table", "section"].includes(tag))
		return "\n\n" + text.trim() + "\n\n";
	return text;
}
