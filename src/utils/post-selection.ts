type Post = {
	id: string;
	data: {
		lang?: string;
		translationKey?: string;
		published: Date;
		draft?: boolean;
	};
};

function normalize(lang: string): string {
	return lang.trim().toLowerCase().replaceAll("_", "-");
}

function match(tag: string, target: string): number {
	if (tag === target) return 0;
	const primary = tag.split("-")[0];
	if (primary === "zh") {
		const script = (value: string) => /-(tw|hk|mo|hant)(-|$)/.test(value);
		if (script(tag) !== script(target)) return 2;
	}
	return primary === target.split("-")[0] ? 1 : 2;
}

/** Input is already sorted. Keep the chosen version's own date and pin position. */
export function selectPosts<T extends Post>(posts: T[], requested: string, fallback: string): T[] {
	const standard = normalize(fallback);
	const target = normalize(requested) || standard;
	const winners = new Map<string, { post: T; rank: number }>();
	for (const post of posts) {
		const key = post.data.translationKey?.trim();
		if (!key || post.data.draft) continue;
		const tag = normalize(post.data.lang || "") || standard;
		const rank = match(tag, target) * 3 + match(tag, standard);
		const best = winners.get(key);
		if (!best || rank < best.rank || (rank === best.rank && (
			post.data.published < best.post.data.published ||
			(+post.data.published === +best.post.data.published && post.id < best.post.id)
		))) winners.set(key, { post, rank });
	}
	return posts.filter((post) => {
		const key = post.data.translationKey?.trim();
		return !post.data.draft && (!key || winners.get(key)?.post === post);
	});
}
