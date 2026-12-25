import { siteConfig } from "@/config";
import { otherLanguages } from "./ui";

export function getLocaleStaticPaths(): {
	params: { locale: string };
}[] {
	return otherLanguages(siteConfig.lang).map((locale) => ({
		params: { locale },
	}));
}