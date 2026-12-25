import { siteConfig } from "@/config";
import Key from "@/i18n/i18nKey";
import { getTranslation } from "@/i18n/translation";
import { routeInfo, uiLanguage, uiPath } from "@/i18n/ui";

const allowedKeys = new Set<string>(Object.values(Key));

/** Refresh text nodes on static HTML after UI language cookie changes (content URLs only). */
export function patchClientI18n(): void {
	const { path } = routeInfo(location.pathname);
	if (uiPath(path)) return;
	const lang = uiLanguage() || siteConfig.lang;
	const dict = getTranslation(lang);
	for (const el of document.querySelectorAll("[data-i18n-key]")) {
		const key = el.getAttribute("data-i18n-key");
		if (!key || !allowedKeys.has(key)) continue;
		const value = dict[key as keyof typeof dict];
		if (value) el.textContent = value;
	}
}
