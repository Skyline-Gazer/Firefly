import { describe, expect, it } from "vitest";
import {
	filterPostsForDefaultContentLanguage,
	pickPostForTranslationGroup,
	resolvePostsForUiLocale,
} from "./locale-content-resolver";

const defaultLang = "zh_CN" as const;

type MockPost = {
	id: string;
	data: {
		lang?: string;
		translationKey?: string;
		published: Date;
		draft?: boolean;
	};
};

function mock(id: string, lang?: string, translationKey?: string): MockPost {
	return {
		id,
		data: {
			lang,
			translationKey,
			published: new Date("2024-01-01"),
		},
	};
}

describe("resolvePostsForUiLocale", () => {
	const helloGroup = [
		mock("hello.md"),
		mock("hello.en.md"),
		mock("hello.ja.md"),
	];
	const astroGroup = [mock("astro-guide.md"), mock("astro-guide.en.md")];
	const zhOnly = [mock("personal-notes.md")];
	const enOnly = [mock("english-notes.en.md", "en")];

	it("prefers the current locale variant", () => {
		const resolved = resolvePostsForUiLocale(helloGroup, "en", defaultLang);
		const hello = resolved.find((r) => r.post.id.startsWith("hello"));
		expect(hello?.post.id).toBe("hello.en.md");
		expect(hello?.isContentFallback).toBe(false);
	});

	it("falls back to the default locale when the UI locale is missing", () => {
		const resolved = resolvePostsForUiLocale(astroGroup, "ja", defaultLang);
		const astro = resolved.find((r) => r.post.id.startsWith("astro-guide"));
		expect(astro?.post.id).toBe("astro-guide.md");
		expect(astro?.isContentFallback).toBe(true);
	});

	it("deduplicates translation groups to a single entry", () => {
		const resolved = resolvePostsForUiLocale(helloGroup, "zh-cn", defaultLang);
		expect(resolved.filter((r) => r.post.id.startsWith("hello"))).toHaveLength(
			1,
		);
	});

	it("shows default-language-only posts on non-default UI locales with fallback", () => {
		const resolved = resolvePostsForUiLocale(zhOnly, "en", defaultLang);
		expect(resolved).toHaveLength(1);
		expect(resolved[0]?.post.id).toBe("personal-notes.md");
		expect(resolved[0]?.isContentFallback).toBe(true);
	});

	it("hides articles that exist only in a non-default language on the default UI locale", () => {
		const resolved = resolvePostsForUiLocale(enOnly, "zh-cn", defaultLang);
		expect(resolved).toHaveLength(0);
	});

	it("shows non-default-only articles on matching UI locale", () => {
		const resolved = resolvePostsForUiLocale(enOnly, "en", defaultLang);
		expect(resolved).toHaveLength(1);
		expect(resolved[0]?.post.id).toBe("english-notes.en.md");
		expect(resolved[0]?.isContentFallback).toBe(false);
	});

	it("skips draft locale variants and falls back within the group", () => {
		const withDraft = [
			...helloGroup,
			{
				...mock("hello.ko.md"),
				data: { ...mock("hello.ko.md").data, draft: true },
			},
		];
		const picked = pickPostForTranslationGroup(withDraft, "ko", defaultLang);
		expect(picked?.post.id).toBe("hello.md");
		expect(picked?.isContentFallback).toBe(true);
	});

	it("uses translationKey over filename when set", () => {
		const group = [
			mock("alpha.md", undefined, "shared-key"),
			mock("beta.en.md", undefined, "shared-key"),
		];
		const resolved = resolvePostsForUiLocale(group, "en", defaultLang);
		expect(resolved).toHaveLength(1);
		expect(resolved[0]?.post.id).toBe("beta.en.md");
	});
});

describe("filterPostsForDefaultContentLanguage", () => {
	it("keeps default-language files and drops alternate-locale files", () => {
		const posts = [
			mock("hello.md"),
			mock("hello.en.md"),
			mock("english-notes.en.md", "en"),
		];
		const feed = filterPostsForDefaultContentLanguage(posts, defaultLang);
		expect(feed.map((p) => p.id)).toEqual(["hello.md"]);
	});
});
