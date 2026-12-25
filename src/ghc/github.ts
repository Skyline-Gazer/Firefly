import type { GhcBindings, GhcRoute } from "./types";

const GITHUB_API_BASE = "https://api.github.com";
const GITHUB_AVATAR_BASE = "https://github.com";
const API_VERSION = "2022-11-28";
const USER_AGENT = "Shigure-GHC/1.0";
type CachedGithubResponse = {
	status: number;
	statusText: string;
	headers: Headers;
	body: ArrayBuffer;
};

const inflightGithub = new Map<string, Promise<CachedGithubResponse>>();

export function buildGithubUrl(route: GhcRoute): URL {
	if (route.kind === "avatar") {
		const url = new URL(
			`/${encodeURIComponent(route.owner)}.png`,
			GITHUB_AVATAR_BASE,
		);
		url.searchParams.set("size", String(route.size));
		return url;
	}

	const base = `/repos/${encodeURIComponent(route.owner)}/${encodeURIComponent(route.repo)}`;
	if (route.kind === "repo") {
		return new URL(base, GITHUB_API_BASE);
	}

	if (route.kind === "contents") {
		const url = new URL(
			`${base}/contents/${encodePath(route.path)}`,
			GITHUB_API_BASE,
		);
		if (route.ref) {
			url.searchParams.set("ref", route.ref);
		}
		return url;
	}

	const url = new URL(`${base}/commits`, GITHUB_API_BASE);
	url.searchParams.set("path", route.path);
	url.searchParams.set("per_page", "1");
	if (route.sha) {
		url.searchParams.set("sha", route.sha);
	}
	return url;
}

export async function fetchGithub(
	route: GhcRoute,
	env: GhcBindings,
): Promise<Response> {
	const url = buildGithubUrl(route);
	const headers = new Headers();
	headers.set("User-Agent", USER_AGENT);

	if (route.kind === "avatar") {
		headers.set("Accept", "image/png,image/*;q=0.8,*/*;q=0.5");
	} else {
		headers.set("Accept", "application/vnd.github+json");
		headers.set("X-GitHub-Api-Version", API_VERSION);
		const token = env.GITHUB_TOKEN?.trim();
		if (token) headers.set("Authorization", `Bearer ${token}`);
	}

	const requestKey = url.toString();
	let shared = inflightGithub.get(requestKey);
	if (!shared) {
		shared = fetch(url, {
			method: "GET",
			headers,
			signal: AbortSignal.timeout(8000),
		})
			.then(async (response) => {
				const body = await response.arrayBuffer();
				return {
					status: response.status,
					statusText: response.statusText,
					headers: response.headers,
					body,
				};
			})
			.finally(() => {
				inflightGithub.delete(requestKey);
			});
		inflightGithub.set(requestKey, shared);
	}

	const cached = await shared;
	return new Response(cached.body.slice(0), {
		status: cached.status,
		statusText: cached.statusText,
		headers: cached.headers,
	});
}

function encodePath(path: string): string {
	return path.split("/").map(encodeURIComponent).join("/");
}
