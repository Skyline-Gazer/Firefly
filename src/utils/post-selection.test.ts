import { describe, expect, it } from "vitest";
import { selectPosts } from "./post-selection";

function post(id: string, lang: string, day: number, key = "guide", draft = false) {
	return { id, data: { lang, translationKey: key, published: new Date(2026, 0, day), draft } };
}

describe("translation selection before pagination", () => {
	const posts = [
		post("ja", "ja", 5, "guide", true),
		post("en", "en-US", 4),
		post("other", "fr", 3, ""),
		post("zh", "", 2),
		post("old", "es", 1),
	];
	const ids = (lang: string) => selectPosts(posts, lang, "zh_CN").map((p) => p.id);
	it("uses the matching translation and preserves ungrouped posts", () => {
		expect(ids("en")).toEqual(["en", "other"]);
		expect(ids("zh-cn")).toEqual(["other", "zh"]);
	});
	it("falls back to site language ahead of earliest and skips drafts", () => {
		expect(ids("ja")).toEqual(["other", "zh"]);
		expect(ids("ko")).toEqual(["other", "zh"]);
	});
	it("uses oldest publication when neither language exists", () => {
		expect(selectPosts(posts.filter(p => p.id !== "zh"), "ru", "zh_CN").map(p => p.id))
			.toEqual(["other", "old"]);
	});
	it("keeps Chinese variants distinct and exact matches ahead of aliases", () => {
		const variants = [post("tw", "zh_TW", 1), post("cn", "zh-CN", 2)];
		expect(selectPosts(variants, "zh-cn", "en")[0].id).toBe("cn");
		expect(selectPosts(variants, "zh-Hant", "en")[0].id).toBe("tw");
		expect(selectPosts([post("us", "en-US", 1), post("en", "en", 2)], "en", "zh")[0].id).toBe("en");
	});
});
