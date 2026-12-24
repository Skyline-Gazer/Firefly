import { fetchGithub } from "./github";
import { assertPublicRepoMetadata } from "./public-access";
import type { GhcBindings, GhcRoute } from "./types";

export type CommitMeta = {
	sha: string;
	message: string;
	date: string | null;
};

export type ContentsBundleResult =
	| {
			ok: true;
			contentsResponse: Response;
			commit: CommitMeta;
	  }
	| { ok: false; status: number };

export async function fetchContentsBundle(
	route: GhcRoute & { kind: "contents" },
	env: GhcBindings,
): Promise<ContentsBundleResult> {
	const repoMeta = await fetchGithub(
		{ kind: "repo", owner: route.owner, repo: route.repo },
		env,
	);
	if (!repoMeta.ok) {
		return { ok: false, status: repoMeta.status };
	}
	const repoJson: unknown = await repoMeta.json();
	const pub = assertPublicRepoMetadata(repoJson);
	if (!pub.ok) {
		return { ok: false, status: pub.status };
	}

	const commitsRes = await fetchGithub(
		{
			kind: "commits",
			owner: route.owner,
			repo: route.repo,
			path: route.path,
			sha: route.ref,
		},
		env,
	);
	if (!commitsRes.ok) {
		return { ok: false, status: commitsRes.status };
	}

	const commitsJson: unknown = await commitsRes.json();
	if (!Array.isArray(commitsJson) || commitsJson.length === 0) {
		return { ok: false, status: 404 };
	}

	const latest = commitsJson[0] as Record<string, unknown>;
	const commitSha =
		typeof latest.sha === "string" ? latest.sha : undefined;
	if (!commitSha) {
		return { ok: false, status: 502 };
	}

	const commitRecord =
		typeof latest.commit === "object" && latest.commit !== null
			? (latest.commit as Record<string, unknown>)
			: null;
	const messageRaw = commitRecord?.message;
	const message =
		typeof messageRaw === "string"
			? messageRaw.split("\n")[0]
			: "Commit details unavailable";
	const author =
		typeof commitRecord?.author === "object" && commitRecord.author !== null
			? (commitRecord.author as Record<string, unknown>)
			: null;
	const date =
		typeof author?.date === "string" ? author.date : null;

	const contentsRes = await fetchGithub(
		{
			kind: "contents",
			owner: route.owner,
			repo: route.repo,
			path: route.path,
			ref: commitSha,
			startLine: route.startLine,
			endLine: route.endLine,
		},
		env,
	);

	if (!contentsRes.ok) {
		return { ok: false, status: contentsRes.status };
	}

	return {
		ok: true,
		contentsResponse: contentsRes,
		commit: { sha: commitSha, message, date },
	};
}