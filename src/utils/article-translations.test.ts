import { describe, expect, it } from "vitest";
import { groupTranslations } from "./article-translations";

describe("groupTranslations", () => {
	it("groups filename-based translations without translationKey frontmatter", () => {
		const posts = [
			{ id: "hello.md", data: {} },
			{ id: "hello.en.md", data: {} },
		];
		const byId = groupTranslations(posts, "zh_CN");
		const locales = byId
			.get("hello.md")
			?.map((l) => l.locale)
			.sort();
		expect(locales).toContain("en");
		expect(locales?.some((l) => l.startsWith("zh"))).toBe(true);
	});
});
