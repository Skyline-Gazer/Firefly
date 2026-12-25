import { defineMiddleware } from "astro:middleware";
import { AsyncLocalStorage } from "node:async_hooks";
import { resolveRequestUiLanguage, routeInfo } from "./i18n/ui";

// Keep the request context available across separate SSR bundles.
const scope = new AsyncLocalStorage<{ urlPrefix: string; language: string }>();
Object.assign(globalThis, { shigureLocale: scope });

export const onRequest: ReturnType<typeof defineMiddleware> = defineMiddleware(
	({ url, request }, next) => {
		const { prefix: urlPrefix } = routeInfo(url.pathname);
		const language = resolveRequestUiLanguage(
			url.pathname,
			request.headers.get("cookie") ?? undefined,
		);
		return scope.run({ urlPrefix, language }, () => next());
	},
);
