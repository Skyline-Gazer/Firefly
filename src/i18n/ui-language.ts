import { siteConfig } from "@/config";
import {
	clearUiLanguageCookie,
	languageKey,
	routeInfo,
	UI_LANGUAGE_STORAGE_KEY,
	uiPath,
	writeUiLanguageCookie,
} from "./ui";

export function writeStoredUiLanguage(key: string): void {
	try {
		localStorage.setItem(UI_LANGUAGE_STORAGE_KEY, key);
	} catch {
		/* navigation must not depend on storage */
	}
	const standard = standardUiLanguageKey();
	if (key === standard) {
		clearUiLanguageCookie();
	} else {
		writeUiLanguageCookie(key);
	}
}

export function standardUiLanguageKey(): string {
	return languageKey(siteConfig.lang);
}

/** Client-side UI locale: URL prefix wins, then stored preference on non-prefixed pages. */
export type UiLanguageNavigation =
	| { kind: "assign"; href: string }
	| { kind: "reload" };

export function resolveUiLanguageNavigation(
	targetKey: string,
	location: Pick<Location, "pathname" | "search" | "hash">,
	baseUrl: string,
): UiLanguageNavigation {
	writeStoredUiLanguage(targetKey);
	const standard = standardUiLanguageKey();
	const { path } = routeInfo(location.pathname);
	const base = baseUrl.replace(/\/$/, "");

	if (uiPath(path)) {
		const prefix = targetKey === standard ? "" : `/${targetKey}`;
		return {
			kind: "assign",
			href: `${base}${prefix}${path}${location.search}${location.hash}`,
		};
	}

	return { kind: "reload" };
}
