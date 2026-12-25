import { siteConfig } from "@/config";

/** Site UI routes that may carry a `/[locale]/` prefix (not content detail pages). */
export const UI_ROUTE_SEGMENTS = [
	"archive",
	"search",
	"about",
	"friends",
	"bangumi",
	"myanimelist",
	"rss",
	"sponsor",
	"categories",
	"tags",
	"series",
	"projects",
] as const;

export const UI_LANGUAGE_STORAGE_KEY = "shigure.uiLanguage";
export const UI_LANGUAGE_COOKIE_KEY = "shigure.uiLanguage";
const UI_LANGUAGE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const languages = {
	"zh-cn": "简体中文", "zh-tw": "繁體中文", en: "English",
	ja: "日本語", ko: "한국어", es: "Español", ru: "Русский",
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

function stripRouteSuffix(path: string): string {
	const q = path.indexOf("?");
	const h = path.indexOf("#");
	let end = path.length;
	if (q >= 0) end = Math.min(end, q);
	if (h >= 0) end = Math.min(end, h);
	const slice = path.slice(0, end);
	return slice.endsWith("/") ? slice : `${slice}/`;
}

export function uiPath(path: string): boolean {
	const local = stripRouteSuffix(path);
	if (/^\/(?:([2-9]|[1-9]\d+)\/)?$/.test(local)) return true;
	const segment = local.slice(1, -1);
	return (UI_ROUTE_SEGMENTS as readonly string[]).includes(segment);
}

export function routeInfo(pathname: string): { prefix: string; path: string } {
	const base = import.meta.env.BASE_URL.replace(/\/$/, "");
	const local = base && pathname.startsWith(base + "/") ? pathname.slice(base.length) : pathname;
	const first = local.split("/")[1];
	const rest = local.slice(first.length + 1) || "/";
	return Object.hasOwn(languages, first) && uiPath(rest)
		? { prefix: first, path: rest } : { prefix: "", path: local };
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

/** Locale used for UI strings and prefixed static routes: URL wins, else cookie. */
export function uiLanguage(): string {
	if (typeof document !== "undefined") {
		const fromUrl = routeInfo(location.pathname).prefix;
		if (fromUrl) return fromUrl;
		return uiPrefixFromCookie(document.cookie);
	}
	return readUiLocaleContext().language;
}
