import { siteConfig } from "@/config";
import type { SiteConfig } from "@/types/siteConfig";
import { otherLanguages } from "./ui";

export function getLocaleStaticPaths(
	pageKey?: keyof SiteConfig["pages"],
): { params: { locale: string } }[] {
	if (pageKey && siteConfig.pages[pageKey] === false) {
		return [];
	}
	return otherLanguages(siteConfig.lang).map((locale) => ({
		params: { locale },
	}));
}
