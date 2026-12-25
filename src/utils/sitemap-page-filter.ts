import { siteConfig } from "@/config";
import { routeInfo, uiPath } from "@/i18n/ui";
import {
	isUiRouteSegmentEnabled,
	type UI_ROUTE_SEGMENTS,
	uiSegmentFromPath,
} from "@/utils/ui-route-pages";

/**
 * Sitemap inclusion for static routes. Strips locale prefix via `routeInfo`,
 * then applies the same page toggles as non-localized routes.
 */
export function shouldIncludePageInSitemap(pageUrl: string): boolean {
	let pathname: string;
	try {
		pathname = new URL(pageUrl).pathname;
	} catch {
		return true;
	}

	const { path } = routeInfo(pathname);
	const segment = uiSegmentFromPath(path);
	if (
		segment &&
		!isUiRouteSegmentEnabled(segment as (typeof UI_ROUTE_SEGMENTS)[number])
	) {
		return false;
	}
	if (!uiPath(path)) {
		if (
			siteConfig.pages.projects === false &&
			(path === "/projects/" || path.startsWith("/projects/"))
		) {
			return false;
		}
		return true;
	}
	return true;
}
