import { languageKey } from "@/i18n/ui";
import type { SiteConfig } from "@/types/siteConfig";
import { removeFileExtension } from "@/utils/url-utils";

/** Locale suffixes allowed in post filenames (e.g. `hello.en.md`). */
const FILENAME_LOCALE_SUFFIXES = new Set([
	"en",
	"ja",
	"ko",
	"es",
	"ru",
	"zh-cn",
	"zh-tw",
]);

export type PostIdentityFields = {
	lang?: string;
	translationKey?: string;
};

export function parseFilenameLocale(id: string): {
	baseId: string;
	fileLocale: string | null;
} {
	const withoutExt = removeFileExtension(id);
	const lastSlash = withoutExt.lastIndexOf("/");
	const dir = lastSlash >= 0 ? `${withoutExt.slice(0, lastSlash + 1)}` : "";
	const basename =
		lastSlash >= 0 ? withoutExt.slice(lastSlash + 1) : withoutExt;
	const dot = basename.lastIndexOf(".");
	if (dot < 0) {
		return { baseId: withoutExt, fileLocale: null };
	}
	const suffix = basename.slice(dot + 1).toLowerCase();
	if (!FILENAME_LOCALE_SUFFIXES.has(suffix)) {
		return { baseId: withoutExt, fileLocale: null };
	}
	const stem = basename.slice(0, dot);
	return { baseId: `${dir}${stem}`, fileLocale: suffix };
}

export function getTranslationGroupKey(
	id: string,
	translationKey?: string,
): string {
	const explicit = translationKey?.trim();
	if (explicit) return explicit;
	return parseFilenameLocale(id).baseId;
}

export function siteLangToContentLocale(lang: SiteConfig["lang"]): string {
	return languageKey(lang.replace("_", "-"));
}

export function normalizeContentLocale(raw: string): string {
	const trimmed = raw.trim();
	if (!trimmed) return "";
	try {
		const base = new Intl.Locale(trimmed.replaceAll("_", "-")).baseName;
		return languageKey(base);
	} catch {
		return languageKey(trimmed.replace("_", "-"));
	}
}

export function getPostContentLocale(
	id: string,
	langField: string | undefined,
	defaultLang: SiteConfig["lang"],
): string {
	if (langField?.trim()) {
		const normalized = normalizeContentLocale(langField);
		return normalized || siteLangToContentLocale(defaultLang);
	}
	const { fileLocale } = parseFilenameLocale(id);
	if (fileLocale) return fileLocale;
	return siteLangToContentLocale(defaultLang);
}

export function effectiveUiLocale(
	uiLang: string,
	defaultLang: SiteConfig["lang"],
): string {
	const trimmed = uiLang.trim();
	if (!trimmed) return siteLangToContentLocale(defaultLang);
	return languageKey(trimmed.replace("_", "-"));
}

export function contentLocalesMatch(a: string, b: string): boolean {
	return languageKey(a.replace("_", "-")) === languageKey(b.replace("_", "-"));
}

export function isContentFallbackForUi(
	id: string,
	langField: string | undefined,
	uiLocale: string,
	defaultLang: SiteConfig["lang"],
): boolean {
	const ui = effectiveUiLocale(uiLocale, defaultLang);
	const defaultContent = siteLangToContentLocale(defaultLang);
	if (contentLocalesMatch(ui, defaultContent)) return false;
	const postLocale = getPostContentLocale(id, langField, defaultLang);
	return !contentLocalesMatch(postLocale, ui);
}
