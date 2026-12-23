/// <reference path="../../src/env.d.ts" />
import { handleGhcRequest } from "../../src/ghc/handler";

export const onRequest: PagesFunction = (context) =>
	handleGhcRequest(context.request, context.env, {
		waitUntil: (promise) => context.waitUntil(promise),
	});