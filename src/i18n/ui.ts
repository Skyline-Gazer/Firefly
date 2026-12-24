import { siteConfig } from "@/config";

export const UI_LANGUAGE_STORAGE_KEY = "shigure.uiLanguage";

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

export function uiPath(path: string): boolean {
	return /^\/(?:([2-9]|[1-9]\d+|archive|search|\{page\})\/?)?(?:[?#].*)?$/.test(path);
}

export function routeInfo(pathname: string): { prefix: string; path: string } {
	const base = import.meta.env.BASE_URL.replace(/\/$/, "");
	const local = base && pathname.startsWith(base + "/") ? pathname.slice(base.length) : pathname;
	const first = local.split("/")[1];
	const rest = local.slice(first.length + 1) || "/";
	return Object.hasOwn(languages, first) && uiPath(rest)
		? { prefix: first, path: rest } : { prefix: "", path: local };
}

function readStoredUiLanguage(): string | null {
	try {
		const raw = localStorage.getItem(UI_LANGUAGE_STORAGE_KEY)?.trim();
		if (!raw || !Object.hasOwn(languages, raw)) return null;
		return raw;
	} catch {
		return null;
	}
}

export function uiPrefix(): string {
	if (typeof document !== "undefined") {
		const fromUrl = routeInfo(location.pathname).prefix;
		if (fromUrl) return fromUrl;
		const stored = readStoredUiLanguage();
		const standard = languageKey(siteConfig.lang);
		if (stored && stored !== standard) return stored;
		return "";
	}
	return (globalThis as typeof globalThis & {
		shigureLocale?: { getStore(): string | undefined };
	}).shigureLocale?.getStore() ?? "";
}
