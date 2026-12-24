import type { SiteConfig } from "@/types/siteConfig";

// 站点语言的环境变量覆盖工具
// 把「读取 PUBLIC_SITE_LANG 环境变量并规整为合法语言」的逻辑收敛在这里，
// 让 siteConfig.ts 保持纯配置，不掺杂判断代码

// 读取站点语言环境变量（Vite/Astro 走 import.meta.env，构建脚本回退 process.env）
function readSiteLangEnv(): string | undefined {
	try {
		const raw = (import.meta.env as Record<string, unknown>).PUBLIC_SITE_LANG;
		return typeof raw === "string" && raw.trim() ? raw.trim() : undefined;
	} catch {
		return typeof process === "undefined"
			? undefined
			: process.env.PUBLIC_SITE_LANG;
	}
}

// 规整成 SiteConfig.lang 的合法取值，无法识别时返回 undefined（回退到默认值）
function normalizeSiteLang(
	value: string | undefined,
): SiteConfig["lang"] | undefined {
	if (!value) return undefined;
	const v = value.trim().toLowerCase();
	if (v === "zh_cn" || v === "zh-cn") return "zh_CN";
	if (v === "zh_tw" || v === "zh-tw") return "zh_TW";
	if (v === "ja" || v === "ja_jp" || v === "ja-jp") return "ja";
	if (v === "ru" || v === "ru_ru" || v === "ru-ru") return "ru";
	if (v === "ko" || v === "ko_kr" || v === "ko-kr") return "ko";
	if (v === "es" || v === "es_es" || v === "es-es") return "es";
	if (
		v === "en" ||
		v === "en_us" ||
		v === "en_gb" ||
		v === "en-us" ||
		v === "en-gb" ||
		v === "en_au" ||
		v === "en-au"
	) {
		return "en";
	}
	return undefined;
}

function readSiteUrlEnv(): string | undefined {
	const fromProcess =
		typeof process !== "undefined" ? process.env.SITE_URL : undefined;
	if (fromProcess?.trim()) return fromProcess.trim();
	try {
		const raw = (import.meta.env as Record<string, unknown>).SITE_URL;
		if (typeof raw === "string" && raw.trim()) return raw.trim();
		const pub = (import.meta.env as Record<string, unknown>).PUBLIC_SITE_URL;
		if (typeof pub === "string" && pub.trim()) return pub.trim();
	} catch {
		/* astro.config / Node script context */
	}
	return undefined;
}

/** Canonical site origin for RSS, sitemap, OG. Set SITE_URL when deploying. */
export function resolveSiteUrl(placeholder: string): string {
	const env = typeof process !== "undefined" ? process.env : undefined;
	const raw =
		readSiteUrlEnv()?.trim() ||
		env?.PUBLIC_SITE_URL?.trim() ||
		(env?.VERCEL_ENV === "preview" ? env.VERCEL_URL : undefined);
	if (!raw) return placeholder;
	try {
		const url = new URL(raw.includes("://") ? raw : `https://${raw}`);
		if (url.protocol !== "https:" && url.protocol !== "http:") {
			return placeholder;
		}
		return url.origin;
	} catch {
		return placeholder;
	}
}

// 站点语言，环境变量 PUBLIC_SITE_LANG 优先，未设置或无法识别时使用默认值
// 例如在部署平台设置 PUBLIC_SITE_LANG=en 即可让站点以英文构建，无需修改配置文件
export function resolveSiteLang(
	defaultLang: SiteConfig["lang"],
): SiteConfig["lang"] {
	return normalizeSiteLang(readSiteLangEnv()) ?? defaultLang;
}

// 由语言代码生成 OpenGraph og:locale（language_TERRITORY 格式）。
// 站点语言已是下划线形式（zh_CN/zh_TW/en/ja/ko/ru/es），仅需为无地区的语言补全区号。
export function getOgLocale(lang: string): string {
	switch (lang.trim().toLowerCase().replace("-", "_")) {
		case "zh_cn":
			return "zh_CN";
		case "zh_tw":
			return "zh_TW";
		case "ja":
		case "ja_jp":
			return "ja_JP";
		case "ko":
		case "ko_kr":
			return "ko_KR";
		case "ru":
		case "ru_ru":
			return "ru_RU";
		case "es":
		case "es_es":
			return "es_ES";
		case "en_gb":
			return "en_GB";
		case "en_au":
			return "en_AU";
		default:
			return "en_US";
	}
}
