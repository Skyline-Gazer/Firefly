type Post = {
	id: string;
	data: { lang?: string; translationKey?: string; draft?: boolean };
};

type Translation = { id: string; locale: string; label: string };

export function groupTranslations(posts: Post[], defaultLang: string): Map<string, Translation[]> {
	const groups = new Map<string, Map<string, string>>();
	for (const { id, data } of posts) {
		const key = data.translationKey?.trim();
		if (!key || data.draft) continue;
		const raw = data.lang?.trim() || defaultLang;
		const locale = new Intl.Locale(raw.replaceAll("_", "-")).baseName;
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
		const links = Array.from(group, ([locale, id]) => ({
			id,
			locale,
			label: new Intl.DisplayNames([locale], { type: "language" }).of(locale) || locale,
		}));
		for (const id of group.values()) byId.set(id, links);
	}
	return byId;
}
