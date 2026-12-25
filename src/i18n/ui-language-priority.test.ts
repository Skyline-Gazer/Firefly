import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/config", () => ({
	siteConfig: { lang: "zh_CN", pages: {} },
}));

describe("uiLanguage priority", () => {
	beforeEach(() => {
		vi.stubGlobal("document", undefined);
	});

	it("uses cookie only on content paths in middleware-shaped context", async () => {
		const { resolveRequestUiLanguage, uiPrefixFromCookie } = await import(
			"./ui"
		);
		const cookie = uiPrefixFromCookie("shigure.uiLanguage=en");
		expect(cookie).toBe("en");
		expect(uiPrefixFromCookie("shigure.uiLanguage=not-real")).toBe("");
		expect(uiPrefixFromCookie("shigure.uiLanguage=")).toBe("");

		expect(
			resolveRequestUiLanguage("/posts/foo/", "shigure.uiLanguage=en"),
		).toBe("en");
		expect(resolveRequestUiLanguage("/archive/", "shigure.uiLanguage=en")).toBe(
			"",
		);
		expect(
			resolveRequestUiLanguage("/en/archive/", "shigure.uiLanguage=ja"),
		).toBe("en");
		expect(resolveRequestUiLanguage("/archive/", "broken")).toBe("");
	});
});
