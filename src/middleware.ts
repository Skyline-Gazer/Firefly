import { AsyncLocalStorage } from "node:async_hooks";
import { defineMiddleware } from "astro:middleware";
import { routeInfo, uiPrefixFromCookie } from "./i18n/ui";

// Keep the request context available across separate SSR bundles.
const scope = new AsyncLocalStorage<{ urlPrefix: string; language: string }>();
Object.assign(globalThis, { shigureLocale: scope });

export const onRequest: ReturnType<typeof defineMiddleware> = defineMiddleware(
	({ url, request }, next) => {
		const urlPrefix = routeInfo(url.pathname).prefix;
		const cookiePrefix = urlPrefix
			? ""
			: uiPrefixFromCookie(request.headers.get("cookie") ?? undefined);
		return scope.run(
			{ urlPrefix, language: urlPrefix || cookiePrefix },
			() => next(),
		);
	},
);
