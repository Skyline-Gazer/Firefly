import { siteConfig } from "@/config";

export {
	enabledUiRouteSegments,
	isUiRouteSegmentEnabled,
	UI_ROUTE_SEGMENTS,
} from "@/utils/ui-route-pages";

export const UI_LANGUAGE_STORAGE_KEY = "shigure.uiLanguage";
export const UI_LANGUAGE_COOKIE_KEY = "shigure.uiLanguage";
const UI_LANGUAGE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const languages = {
	"zh-cn": "简体中文",
	"zh-tw": "繁體中文",
	en: "English",
	ja: "日本語",
	ko: "한국어",
	es: "Español",
	ru: "Русский",
};

export function languageKey(lang: string): string {
	const tag = lang.toLowerCase().replace("_", "-");
	if (Object.hasOwn(languages, tag)) return tag;
	const primary = tag.split("-")[0];
	return Object.hasOwn(languages, primary) ? primary : "en";
}

export function otherLanguages(lang: string): string[] {
	return Object.keys(languages).filter((key) => key !== languageKey(lang));
}

import {
	isUiRouteSegmentEnabled,
	stripRoutePathSuffix,
	type UI_ROUTE_SEGMENTS,
	uiSegmentFromPath,
} from "@/utils/ui-route-pages";

export function uiPath(path: string): boolean {
	const local = stripRoutePathSuffix(path);
	if (/^\/(?:([2-9]|[1-9]\d+)\/)?$/.test(local)) return true;
	if (/^\/\{page\}\/$/.test(local)) return true;
	const segment = uiSegmentFromPath(local);
	if (!segment) return false;
	return isUiRouteSegmentEnabled(segment as (typeof UI_ROUTE_SEGMENTS)[number]);
}

export function routeInfo(pathname: string): { prefix: string; path: string } {
	const base = import.meta.env.BASE_URL.replace(/\/$/, "");
	const local =
		base && pathname.startsWith(base + "/")
			? pathname.slice(base.length)
			: pathname;
	const first = local.split("/")[1];
	if (first && Object.hasOwn(languages, first)) {
		const rest = local.slice(first.length + 1) || "/";
		const path = rest.startsWith("/") ? rest : `/${rest}`;
		return { prefix: first, path };
	}
	return { prefix: "", path: local };
}

export function uiPrefixFromCookie(cookieHeader: string | undefined): string {
	if (!cookieHeader) return "";
	const parts = cookieHeader.split(";");
	for (const part of parts) {
		const [name, ...rest] = part.trim().split("=");
		if (name !== UI_LANGUAGE_COOKIE_KEY) continue;
		const raw = decodeURIComponent(rest.join("=")).trim();
		if (raw && Object.hasOwn(languages, raw)) return raw;
	}
	return "";
}

export function writeUiLanguageCookie(key: string): void {
	if (typeof document === "undefined") return;
	const standard = languageKey(siteConfig.lang);
	if (!key || key === standard) {
		clearUiLanguageCookie();
		return;
	}
	const base = import.meta.env.BASE_URL || "/";
	const secure =
		typeof location !== "undefined" && location.protocol === "https:"
			? "; Secure"
			: "";
	document.cookie = `${UI_LANGUAGE_COOKIE_KEY}=${encodeURIComponent(key)}; Path=${base}; Max-Age=${UI_LANGUAGE_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
}

export function clearUiLanguageCookie(): void {
	if (typeof document === "undefined") return;
	const base = import.meta.env.BASE_URL || "/";
	document.cookie = `${UI_LANGUAGE_COOKIE_KEY}=; Path=${base}; Max-Age=0; SameSite=Lax`;
}

type UiLocaleContext = { urlPrefix: string; language: string };

function readUiLocaleContext(): UiLocaleContext {
	const store = (
		globalThis as typeof globalThis & {
			shigureLocale?: { getStore(): UiLocaleContext | undefined };
		}
	).shigureLocale?.getStore();
	if (store) return store;
	return { urlPrefix: "", language: "" };
}

/** Locale prefix present in the URL only (hreflang, Swup prefix checks). */
export function uiPrefix(): string {
	if (typeof document !== "undefined") {
		return routeInfo(location.pathname).prefix;
	}
	return readUiLocaleContext().urlPrefix;
}

function resolveUiLanguage(pathname: string, cookieHeader?: string): string {
	const { prefix, path } = routeInfo(pathname);
	if (prefix) return prefix;
	// Default-language UI routes (no prefix): always site default, not cookie.
	if (uiPath(path)) return "";
	// Content routes: apply stored UI preference when valid.
	return uiPrefixFromCookie(
		cookieHeader ??
			(typeof document !== "undefined" ? document.cookie : undefined),
	);
}

/** Locale used for UI strings; see `resolveUiLanguage` for priority rules. */
export function uiLanguage(): string {
	if (typeof document !== "undefined") {
		return resolveUiLanguage(location.pathname);
	}
	const ctx = readUiLocaleContext();
	return ctx.language;
}

/** SSR middleware + tests: URL prefix on UI routes, else cookie on content routes only. */
export function resolveRequestUiLanguage(
	pathname: string,
	cookieHeader?: string,
): string {
	const { prefix: urlPrefix, path } = routeInfo(pathname);
	if (urlPrefix) return urlPrefix;
	return uiPath(path) ? "" : uiPrefixFromCookie(cookieHeader);
}
