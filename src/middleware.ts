import { AsyncLocalStorage } from "node:async_hooks";
import { defineMiddleware } from "astro:middleware";
import { routeInfo } from "./i18n/ui";

// Keep the request context available across separate SSR bundles.
const scope = new AsyncLocalStorage<string>();
Object.assign(globalThis, { shigureLocale: scope });

export const onRequest: ReturnType<typeof defineMiddleware> = defineMiddleware(
	({ url }, next) => scope.run(routeInfo(url.pathname).prefix, () => next()),
);
