import { describe, expect, it } from "vitest";
import {
	getPostContentLocale,
	getTranslationGroupKey,
	parseFilenameLocale,
} from "./post-translation-identity";

describe("parseFilenameLocale", () => {
	it("parses locale suffix on basename", () => {
		expect(parseFilenameLocale("hello.en.md")).toEqual({
			baseId: "hello",
			fileLocale: "en",
		});
	});

	it("keeps nested paths without a locale suffix", () => {
		expect(parseFilenameLocale("guide/firefly-layout.md")).toEqual({
			baseId: "guide/firefly-layout",
			fileLocale: null,
		});
	});

	it("parses nested translated posts", () => {
		expect(parseFilenameLocale("guide/topic.en.md")).toEqual({
			baseId: "guide/topic",
			fileLocale: "en",
		});
	});
});

describe("getTranslationGroupKey", () => {
	it("prefers translationKey from frontmatter", () => {
		expect(getTranslationGroupKey("other-name.md", "hello")).toBe("hello");
	});

	it("derives group from filename stem when translationKey is absent", () => {
		expect(getTranslationGroupKey("hello.ja.md")).toBe("hello");
	});
});

describe("getPostContentLocale", () => {
	const defaultLang = "zh_CN" as const;

	it("uses frontmatter lang when provided", () => {
		expect(getPostContentLocale("post.md", "ja_JP", defaultLang)).toBe("ja");
	});

	it("infers locale from filename suffix", () => {
		expect(getPostContentLocale("post.en.md", undefined, defaultLang)).toBe(
			"en",
		);
	});

	it("falls back to site default for base filename", () => {
		expect(getPostContentLocale("post.md", undefined, defaultLang)).toBe(
			"zh-cn",
		);
	});
});
