/// <reference path="../src/env.d.ts" />
import { handleGhcRequest } from "../src/ghc/handler";

interface WorkerEnv {
	ASSETS: { fetch: (request: Request) => Promise<Response> };
	GITHUB_CACHE?: KVNamespace;
	GITHUB_TOKEN?: string;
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
		return env.ASSETS.fetch(request);
	},
};