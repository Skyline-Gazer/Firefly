import Key from "@/i18n/i18nKey";
import { uiLanguage } from "@/i18n/ui";
import { getTranslation } from "@/i18n/translation";
import { siteConfig } from "@/config";

const allowedKeys = new Set<string>(Object.values(Key));

/** Refresh text nodes on static HTML after UI language cookie changes (non-localized URLs). */
export function patchClientI18n(): void {
	const lang = uiLanguage() || siteConfig.lang;
	const dict = getTranslation(lang);
	for (const el of document.querySelectorAll("[data-i18n-key]")) {
		const key = el.getAttribute("data-i18n-key");
		if (!key || !allowedKeys.has(key)) continue;
		const value = dict[key as keyof typeof dict];
		if (value) el.textContent = value;
	}
}