import type { SiteConfig } from "@/types/siteConfig";
import {
	getPostContentLocale,
	getTranslationGroupKey,
} from "@/utils/post-translation-identity";

type Post = {
	id: string;
	data: { lang?: string; translationKey?: string; draft?: boolean };
};

type Translation = { id: string; locale: string; label: string };

export function groupTranslations(
	posts: Post[],
	defaultLang: SiteConfig["lang"],
): Map<string, Translation[]> {
	const groups = new Map<string, Map<string, string>>();
	for (const { id, data } of posts) {
		const key = getTranslationGroupKey(id, data.translationKey);
		if (data.draft) continue;
		const locale = getPostContentLocale(id, data.lang, defaultLang);
		const group = groups.get(key) ?? new Map<string, string>();
		if (group.has(locale)) {
			throw new Error(
				`Duplicate translation ${key} (${locale}): ${group.get(locale)}, ${id}`,
			);
		}
		group.set(locale, id);
		groups.set(key, group);
	}

	const byId = new Map<string, Translation[]>();
	for (const group of groups.values()) {
		if (group.size < 2) continue;
		const links = Array.from(group, ([locale, id]) => {
			const hrefLang = new Intl.Locale(locale.replaceAll("_", "-")).baseName;
			return {
				id,
				locale: hrefLang,
				label:
					new Intl.DisplayNames([hrefLang], { type: "language" }).of(
						hrefLang,
					) || locale,
			};
		});
		for (const id of group.values()) byId.set(id, links);
	}
	return byId;
}
