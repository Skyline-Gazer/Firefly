/// <reference path="../../src/env.d.ts" />
import { handleAgwRequest } from "../../src/agw/handler";

export const onRequest: PagesFunction = (context) =>
	handleAgwRequest(context.request, context.env, {
		waitUntil: (promise) => context.waitUntil(promise),
	});