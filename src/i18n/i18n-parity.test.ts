import { describe, expect, it } from "vitest";
import type I18nKey from "./i18nKey";
import Key from "./i18nKey";
import { en } from "./languages/en";
import { es } from "./languages/es";
import { ja } from "./languages/ja";
import { ko } from "./languages/ko";
import { ru } from "./languages/ru";
import { zh_CN } from "./languages/zh_CN";
import { zh_TW } from "./languages/zh_TW";
import type { Translation } from "./translation";

const locales: Record<string, Translation> = {
	en,
	es,
	ja,
	ko,
	ru,
	zh_CN,
	zh_TW,
};

const keys = Object.values(Key) as I18nKey[];

describe("i18n dictionary parity", () => {
	for (const [locale, translation] of Object.entries(locales)) {
		it(`${locale} defines every i18n key with a non-empty string`, () => {
			for (const key of keys) {
				const value = translation[key];
				expect(value, `${locale}.${key}`).toBeTruthy();
				expect(typeof value, `${locale}.${key}`).toBe("string");
			}
		});
	}

	it("has no extra keys beyond the enum", () => {
		const allowed = new Set(keys);
		for (const translation of Object.values(locales)) {
			for (const key of Object.keys(translation)) {
				expect(allowed.has(key as I18nKey), key).toBe(true);
			}
		}
	});
});
