import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildCacheKey, type CacheEnvelope, handleCachedRoute } from "./cache";
import { fetchContentsBundle } from "./contents-bundle";
import { fetchGithub } from "./github";
import type { GhcBindings, GhcRoute } from "./types";

vi.mock("./github", () => ({ fetchGithub: vi.fn() }));
vi.mock("./contents-bundle", () => ({ fetchContentsBundle: vi.fn() }));

const repoRoute: GhcRoute = { kind: "repo", owner: "o", repo: "r" };
const avatarRoute: GhcRoute = { kind: "avatar", owner: "octocat", size: 32 };

const publicRepoJson = {
	private: false,
	description: "cached",
	language: "TypeScript",
	forks: 1,
	stargazers_count: 9,
	owner: { login: "o" },
};

function repoEnvelope(overrides: Partial<CacheEnvelope> = {}): CacheEnvelope {
	const now = Date.now();
	return {
		status: 200,
		headers: { "Content-Type": "application/json; charset=utf-8" },
		body: JSON.stringify(publicRepoJson),
		bodyEncoding: "utf-8",
		cachedAt: now - 60_000,
		freshUntil: now - 1_000,
		staleUntil: now + 3_600_000,
		...overrides,
	};
}

class MockKv {
	store = new Map<string, string>();
	get = vi.fn(async (key: string, type?: string) => {
		const raw = this.store.get(key);
		if (!raw) return null;
		return type === "json" ? JSON.parse(raw) : raw;
	});
	put = vi.fn(async (key: string, value: string) => {
		this.store.set(key, value);
	});
	delete = vi.fn(async (key: string) => {
		this.store.delete(key);
	});
}

const l1 = new Map<string, Response>();

describe("handleCachedRoute (mock KV)", () => {
	let kv: MockKv;
	let env: GhcBindings;
	const ctx = { waitUntil: vi.fn() };
	let l1Delete: ReturnType<typeof vi.fn>;

	beforeEach(() => {
		kv = new MockKv();
		env = { GITHUB_CACHE: kv as unknown as KVNamespace };
		l1.clear();
		l1Delete = vi.fn(async (req: Request) => {
			l1.delete(req.url);
		});
		vi.stubGlobal("caches", {
			default: {
				match: async (req: Request) => l1.get(req.url) ?? undefined,
				put: async (req: Request, res: Response) => {
					l1.set(req.url, res.clone());
				},
				delete: l1Delete,
			},
		});
	});

	afterEach(() => {
		vi.clearAllMocks();
		vi.unstubAllGlobals();
	});

	it("returns HIT-KV when KV entry is still fresh", async () => {
		const key = buildCacheKey(repoRoute);
		const envFresh = repoEnvelope({
			freshUntil: Date.now() + 60_000,
			staleUntil: Date.now() + 120_000,
		});
		await kv.put(key, JSON.stringify(envFresh));

		const res = await handleCachedRoute(
			new Request("https://site.test/ghc/i/id"),
			env,
			ctx,
			repoRoute,
		);

		expect(res.headers.get("X-Cache")).toBe("HIT-KV");
		expect(fetchGithub).not.toHaveBeenCalled();
	});

	it("revalidates synchronously when KV is past fresh", async () => {
		const key = buildCacheKey(repoRoute);
		await kv.put(key, JSON.stringify(repoEnvelope()));

		vi.mocked(fetchGithub).mockResolvedValue(
			new Response(
				JSON.stringify({ ...publicRepoJson, stargazers_count: 42 }),
				{
					status: 200,
					headers: { "Content-Type": "application/json" },
				},
			),
		);

		const res = await handleCachedRoute(
			new Request("https://site.test/ghc/i/id"),
			env,
			ctx,
			repoRoute,
		);

		expect(fetchGithub).toHaveBeenCalledOnce();
		expect(res.headers.get("X-Cache")).toBe("MISS");
		const body = await res.json();
		expect(body.stargazers_count).toBe(42);
	});

	it("purges KV and does not serve stale on upstream 403", async () => {
		const key = buildCacheKey(repoRoute);
		await kv.put(key, JSON.stringify(repoEnvelope()));

		vi.mocked(fetchGithub).mockResolvedValue(new Response("", { status: 403 }));

		const res = await handleCachedRoute(
			new Request("https://site.test/ghc/i/id"),
			env,
			ctx,
			repoRoute,
		);

		expect(res.status).toBe(403);
		expect(kv.delete).toHaveBeenCalledWith(key);
		expect(res.headers.get("X-Cache")).not.toBe("STALE");
	});

	it("serves STALE only for temporary upstream failure within stale window", async () => {
		const key = buildCacheKey(repoRoute);
		await kv.put(key, JSON.stringify(repoEnvelope()));

		vi.mocked(fetchGithub).mockResolvedValue(new Response("", { status: 502 }));

		const res = await handleCachedRoute(
			new Request("https://site.test/ghc/i/id"),
			env,
			ctx,
			repoRoute,
		);

		expect(res.status).toBe(200);
		expect(res.headers.get("X-Cache")).toBe("STALE");
		const body = await res.json();
		expect(body.stargazers_count).toBe(9);
		expect(kv.delete).not.toHaveBeenCalled();
	});

	it("does not serve STALE after staleUntil expires", async () => {
		const key = buildCacheKey(repoRoute);
		const expired = repoEnvelope({
			freshUntil: Date.now() - 10_000,
			staleUntil: Date.now() - 1_000,
		});
		await kv.put(key, JSON.stringify(expired));

		vi.mocked(fetchGithub).mockResolvedValue(new Response("", { status: 502 }));

		const res = await handleCachedRoute(
			new Request("https://site.test/ghc/i/id"),
			env,
			ctx,
			repoRoute,
		);

		expect(res.status).toBe(502);
		expect(res.headers.get("X-Cache")).not.toBe("STALE");
	});

	it("purges KV when contents bundle reports access denied", async () => {
		const contentsRoute: GhcRoute = {
			kind: "contents",
			owner: "o",
			repo: "r",
			path: "f.txt",
			ref: "main",
		};
		const key = buildCacheKey(contentsRoute);
		await kv.put(
			key,
			JSON.stringify(
				repoEnvelope({
					body: JSON.stringify({
						ok: true,
						content: "old",
						commitSha: "abc",
						commitMessage: "m",
						blobUrl: "https://github.com/o/r/blob/abc/f.txt",
					}),
				}),
			),
		);

		vi.mocked(fetchContentsBundle).mockResolvedValue({
			ok: false,
			status: 404,
		});

		const res = await handleCachedRoute(
			new Request("https://site.test/ghc/i/id"),
			env,
			ctx,
			contentsRoute,
		);

		expect(res.status).toBe(404);
		expect(kv.delete).toHaveBeenCalledWith(key);
		expect(res.headers.get("X-Cache")).not.toBe("STALE");
	});

	it("returns 403 without STALE when KV delete fails during purge", async () => {
		const key = buildCacheKey(repoRoute);
		await kv.put(key, JSON.stringify(repoEnvelope()));
		kv.delete = vi.fn(async () => {
			throw new Error("kv unavailable");
		});

		vi.mocked(fetchGithub).mockResolvedValue(new Response("", { status: 403 }));

		const res = await handleCachedRoute(
			new Request("https://site.test/ghc/i/id"),
			env,
			ctx,
			repoRoute,
		);

		expect(res.status).toBe(403);
		expect(res.headers.get("X-Cache")).not.toBe("STALE");
		const body = await res.json().catch(() => null);
		expect(body?.stargazers_count).toBeUndefined();
	});

	it("attempts L1 purge when upstream returns 403 during revalidation", async () => {
		const key = buildCacheKey(repoRoute);
		await kv.put(key, JSON.stringify(repoEnvelope()));

		vi.mocked(fetchGithub).mockResolvedValue(new Response("", { status: 403 }));

		const res = await handleCachedRoute(
			new Request("https://site.test/ghc/i/id"),
			env,
			ctx,
			repoRoute,
		);

		expect(l1Delete).toHaveBeenCalled();
		expect(res.status).toBe(403);
		expect(res.headers.get("X-Cache")).not.toBe("STALE");
	});

	it("does not serve STALE when normalize fails and upstream is not a server error", async () => {
		const key = buildCacheKey(repoRoute);
		await kv.put(key, JSON.stringify(repoEnvelope()));

		vi.mocked(fetchGithub).mockResolvedValue(
			new Response("not-json", {
				status: 200,
				headers: { "Content-Type": "text/html" },
			}),
		);

		const res = await handleCachedRoute(
			new Request("https://site.test/ghc/i/id"),
			env,
			ctx,
			repoRoute,
		);

		expect(res.headers.get("X-Cache")).not.toBe("STALE");
		expect(kv.delete).toHaveBeenCalledWith(key);
		const body = await res.json().catch(() => null);
		expect(body?.stargazers_count).toBeUndefined();
	});

	it("purges KV and does not serve stale on avatar upstream 404", async () => {
		const key = buildCacheKey(avatarRoute);
		await kv.put(
			key,
			JSON.stringify(
				repoEnvelope({
					headers: { "Content-Type": "image/png" },
					body: btoa("old-png-bytes"),
					bodyEncoding: "base64",
				}),
			),
		);

		vi.mocked(fetchGithub).mockResolvedValue(
			new Response("", {
				status: 404,
				headers: { "Content-Type": "image/png" },
			}),
		);

		const res = await handleCachedRoute(
			new Request("https://site.test/ghc/i/id"),
			env,
			ctx,
			avatarRoute,
		);

		expect(res.status).toBe(404);
		expect(res.headers.get("X-Cache")).not.toBe("STALE");
		expect(kv.delete).not.toHaveBeenCalled();
	});

	it("returns 403 without STALE when L1 delete fails during purge", async () => {
		const key = buildCacheKey(repoRoute);
		await kv.put(key, JSON.stringify(repoEnvelope()));

		vi.stubGlobal("caches", {
			default: {
				match: async () => undefined,
				put: async () => {},
				delete: async () => {
					throw new Error("l1 delete failed");
				},
			},
		});

		vi.mocked(fetchGithub).mockResolvedValue(new Response("", { status: 403 }));

		const res = await handleCachedRoute(
			new Request("https://site.test/ghc/i/id"),
			env,
			ctx,
			repoRoute,
		);

		expect(res.status).toBe(403);
		expect(res.headers.get("X-Cache")).not.toBe("STALE");
	});
});
