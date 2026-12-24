import { assertPublicRepoMetadata } from "../src/ghc/public-access";

const API_VERSION = "2022-11-28";

export function githubHeaders(): Record<string, string> {
	const headers: Record<string, string> = {
		Accept: "application/vnd.github+json",
		"X-GitHub-Api-Version": API_VERSION,
		"User-Agent": "Firefly-Build-GHC",
	};
	const token = process.env.GITHUB_TOKEN?.trim();
	if (token) headers.Authorization = `Bearer ${token}`;
	return headers;
}

export function isBuildAccessFailure(status: number): boolean {
	return status === 403 || status === 404;
}

export async function fetchPublicRepoJson(
	owner: string,
	repo: string,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; status: number }> {
	const response = await fetch(
		`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
		{ headers: githubHeaders(), signal: AbortSignal.timeout(8000) },
	);
	if (!response.ok) {
		return { ok: false, status: response.status };
	}
	const data = (await response.json()) as Record<string, unknown>;
	const pub = assertPublicRepoMetadata(data);
	if (!pub.ok) {
		return { ok: false, status: pub.status };
	}
	return { ok: true, data };
}