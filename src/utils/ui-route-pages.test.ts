import { describe, expect, it, vi } from "vitest";
import { getLocaleStaticPaths } from "@/i18n/locale-paths";
import { routeInfo, uiPath } from "@/i18n/ui";
import { shouldIncludePageInSitemap } from "@/utils/sitemap-page-filter";
import { isUiRouteSegmentEnabled } from "@/utils/ui-route-pages";

vi.mock("@/config", () => ({
	siteConfig: {
		lang: "zh_CN",
		pages: {
			friends: true,
			projects: true,
			bangumi: false,
			mal: false,
			sponsor: true,
		},
	},
}));

describe("page toggles vs locale routes", () => {
	it("does not generate locale paths when bangumi is disabled", () => {
		expect(getLocaleStaticPaths("bangumi")).toEqual([]);
	});

	it("excludes disabled segments from uiPath", () => {
		expect(uiPath("/bangumi/")).toBe(false);
		expect(uiPath("/archive/")).toBe(true);
		expect(uiPath("/{page}/")).toBe(true);
	});

	it("filters localized URLs out of sitemap", () => {
		expect(shouldIncludePageInSitemap("https://example.com/en/bangumi/")).toBe(
			false,
		);
		expect(
			shouldIncludePageInSitemap("https://example.com/es/myanimelist/"),
		).toBe(false);
		expect(shouldIncludePageInSitemap("https://example.com/en/archive/")).toBe(
			true,
		);
	});

	it("respects mal page key on myanimelist segment", () => {
		expect(isUiRouteSegmentEnabled("myanimelist")).toBe(false);
	});
});

describe("pagination uiPath", () => {
	it("keeps locale prefix in url templates via routeInfo", () => {
		const info = routeInfo("/en/2/");
		expect(info.prefix).toBe("en");
		expect(info.path).toBe("/2/");
		expect(uiPath(info.path)).toBe(true);
	});

	it("strips locale even when the UI segment is disabled", () => {
		expect(routeInfo("/en/bangumi/")).toEqual({
			prefix: "en",
			path: "/bangumi/",
		});
	});
});
