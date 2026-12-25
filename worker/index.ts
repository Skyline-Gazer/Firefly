/// <reference path="../src/env.d.ts" />
import { handleAgwRequest, handleAgwScheduled } from "../src/agw/handler";
import { handleGhcRequest } from "../src/ghc/handler";

interface WorkerEnv {
	ASSETS: { fetch: (request: Request) => Promise<Response> };
	GITHUB_CACHE?: KVNamespace;
	GITHUB_TOKEN?: string;
	ANIME_CACHE?: R2Bucket;
	MAL_CLIENT_ID?: string;
	BANGUMI_ACCESS_TOKEN?: string;
	AGW_UPSTREAM_BGM?: string;
	AGW_UPSTREAM_MAL?: string;
	AGW_SYNC_SECRET?: string;
}

export default {
	async fetch(
		request: Request,
		env: WorkerEnv,
		ctx: ExecutionContext,
	): Promise<Response> {
		const url = new URL(request.url);
		if (url.pathname.startsWith("/ghc/")) {
			return handleGhcRequest(request, env, ctx);
		}
		if (url.pathname.startsWith("/agw/")) {
			return handleAgwRequest(request, env, ctx);
		}
		return env.ASSETS.fetch(request);
	},
	async scheduled(
		_controller: ScheduledController,
		env: WorkerEnv,
		ctx: ExecutionContext,
	): Promise<void> {
		await handleAgwScheduled(env, ctx);
	},
};