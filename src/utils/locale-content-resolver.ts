import type { SiteConfig } from "@/types/siteConfig";
import {
	contentLocalesMatch,
	effectiveUiLocale,
	getPostContentLocale,
	getTranslationGroupKey,
	type PostIdentityFields,
	siteLangToContentLocale,
} from "@/utils/post-translation-identity";

export type PostLike = {
	id: string;
	data: PostIdentityFields & { published: Date; draft?: boolean };
};

export type ResolvedPost<T extends PostLike> = {
	post: T;
	isContentFallback: boolean;
};

export function groupPostsByTranslation<T extends PostLike>(
	posts: T[],
): Map<string, T[]> {
	const map = new Map<string, T[]>();
	for (const post of posts) {
		const key = getTranslationGroupKey(post.id, post.data.translationKey);
		const list = map.get(key) ?? [];
		list.push(post);
		map.set(key, list);
	}
	return map;
}

export function pickPostForTranslationGroup<T extends PostLike>(
	variants: T[],
	uiLocale: string,
	defaultLang: SiteConfig["lang"],
): ResolvedPost<T> | null {
	const ui = effectiveUiLocale(uiLocale, defaultLang);
	const defaultContent = siteLangToContentLocale(defaultLang);

	let current: T | undefined;
	let fallback: T | undefined;
	for (const variant of variants) {
		if (variant.data.draft) continue;
		const loc = getPostContentLocale(
			variant.id,
			variant.data.lang,
			defaultLang,
		);
		if (contentLocalesMatch(loc, ui)) current = variant;
		if (contentLocalesMatch(loc, defaultContent)) fallback = variant;
	}
	if (current) return { post: current, isContentFallback: false };
	if (fallback) {
		const showingDefault = contentLocalesMatch(ui, defaultContent);
		return { post: fallback, isContentFallback: !showingDefault };
	}
	return null;
}

export function resolvePostsForUiLocale<T extends PostLike>(
	posts: T[],
	uiLocale: string,
	defaultLang: SiteConfig["lang"],
): ResolvedPost<T>[] {
	const groups = groupPostsByTranslation(posts);
	const resolved: ResolvedPost<T>[] = [];
	for (const variants of groups.values()) {
		const picked = pickPostForTranslationGroup(variants, uiLocale, defaultLang);
		if (picked) resolved.push(picked);
	}
	return resolved;
}

/** Feed / search indexing: only posts authored in the site default content language. */
export function filterPostsForDefaultContentLanguage<T extends PostLike>(
	posts: T[],
	defaultLang: SiteConfig["lang"],
): T[] {
	const defaultContent = siteLangToContentLocale(defaultLang);
	return posts.filter((post) =>
		contentLocalesMatch(
			getPostContentLocale(post.id, post.data.lang, defaultLang),
			defaultContent,
		),
	);
}
