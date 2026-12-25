import { describe, expect, it } from "vitest";
import { parseColor, readableLinkAccent } from "./theme-color";

function relativeLuminance(rgb: [number, number, number]): number {
	const channel = (value: number) => {
		const c = value / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	};
	return (
		0.2126 * channel(rgb[0]) +
		0.7152 * channel(rgb[1]) +
		0.0722 * channel(rgb[2])
	);
}

describe("readableLinkAccent", () => {
	function contrast(
		fg: ReturnType<typeof parseColor>,
		bg: [number, number, number],
	) {
		if (!fg) throw new Error("bad color");
		const channel = (value: number) => {
			const c = value / 255;
			return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
		};
		const lum = (rgb: [number, number, number]) =>
			0.2126 * channel(rgb[0]) +
			0.7152 * channel(rgb[1]) +
			0.0722 * channel(rgb[2]);
		const fgL = lum(fg);
		const bgL = lum(bg);
		return (Math.max(fgL, bgL) + 0.05) / (Math.min(fgL, bgL) + 0.05);
	}

	it("keeps saturated accents that already contrast on light background", () => {
		const accent = parseColor("#2563EB");
		expect(accent).toBeTruthy();
		const link = readableLinkAccent(accent!, false);
		expect(contrast(link, [255, 255, 255])).toBeGreaterThanOrEqual(4.5);
	});

	it("lightens near-white picks for link text on light background", () => {
		const accent = parseColor("#FFFFFF");
		expect(accent).toBeTruthy();
		const link = readableLinkAccent(accent!, false);
		expect(relativeLuminance(link)).toBeLessThan(relativeLuminance(accent!));
		expect(contrast(link, [255, 255, 255])).toBeGreaterThanOrEqual(4.5);
	});

	it("brightens near-black picks for link text on dark background", () => {
		const accent = parseColor("#000000");
		expect(accent).toBeTruthy();
		const link = readableLinkAccent(accent!, true);
		expect(relativeLuminance(link)).toBeGreaterThan(relativeLuminance(accent!));
		expect(contrast(link, [23, 23, 23])).toBeGreaterThanOrEqual(4.5);
	});
});
