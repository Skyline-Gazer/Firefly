import { siteConfig } from "@/config";
import type { SiteConfig } from "@/types/siteConfig";

/** Site UI routes that may carry a `/[locale]/` prefix (not content detail pages). */
export const UI_ROUTE_SEGMENTS = [
	"archive",
	"search",
	"about",
	"friends",
	"bangumi",
	"myanimelist",
	"rss",
	"sponsor",
	"categories",
	"tags",
	"series",
	"projects",
] as const;

/** URL segment → `siteConfig.pages` key (undefined = always on). */
export const UI_SEGMENT_PAGE_KEY: Partial<
	Record<(typeof UI_ROUTE_SEGMENTS)[number], keyof SiteConfig["pages"]>
> = {
	friends: "friends",
	bangumi: "bangumi",
	myanimelist: "mal",
	projects: "projects",
	sponsor: "sponsor",
};

export function isUiRouteSegmentEnabled(
	segment: (typeof UI_ROUTE_SEGMENTS)[number],
): boolean {
	const key = UI_SEGMENT_PAGE_KEY[segment];
	if (!key) return true;
	return siteConfig.pages[key] !== false;
}

export function enabledUiRouteSegments(): (typeof UI_ROUTE_SEGMENTS)[number][] {
	return UI_ROUTE_SEGMENTS.filter((segment) =>
		isUiRouteSegmentEnabled(segment),
	);
}

export function stripRoutePathSuffix(path: string): string {
	const q = path.indexOf("?");
	const h = path.indexOf("#");
	let end = path.length;
	if (q >= 0) end = Math.min(end, q);
	if (h >= 0) end = Math.min(end, h);
	const slice = path.slice(0, end);
	return slice.endsWith("/") ? slice : `${slice}/`;
}

/** UI route segment from a locale-neutral path (`/bangumi/`, `/2/`, `/`). */
export function uiSegmentFromPath(path: string): string | null {
	const local = stripRoutePathSuffix(path);
	if (/^\/(?:([2-9]|[1-9]\d+)\/)?$/.test(local)) return null;
	if (/^\/\{page\}\/$/.test(local)) return null;
	const segment = local.slice(1, -1);
	if (!(UI_ROUTE_SEGMENTS as readonly string[]).includes(segment)) return null;
	return segment;
}
