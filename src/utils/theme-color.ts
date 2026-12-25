export type RGB = [number, number, number];

export function toHex(rgb: RGB): string {
	return (
		"#" +
		rgb
			.map((n) => n.toString(16).padStart(2, "0"))
			.join("")
			.toUpperCase()
	);
}

export function parseColor(value: string): RGB | null {
	const hex = value.trim().replace(/^#/, "");
	if (!/^[a-f0-9]{6}$/i.test(hex)) return null;
	return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as RGB;
}

export function toHSV(
	rgb: RGB,
	previousHue: number,
): { h: number; s: number; v: number } {
	const [r, g, b] = rgb;
	const max = Math.max(...rgb);
	const d = max - Math.min(...rgb);
	const sector = max === r ? g - b : max === g ? b - r + 2 * d : r - g + 4 * d;
	const h = d ? (sector * 60) / d + 360 : previousHue;
	const normalizedH = d ? ((h % 360) + 360) % 360 : previousHue;
	const s = max ? d / max : 0;
	const v = max / 255;
	return { h: normalizedH, s, v };
}

export function fromHSV(h: number, s: number, v: number): RGB {
	return [5, 3, 1].map((offset) => {
		const k = (offset + h / 60) % 6;
		return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))));
	}) as RGB;
}

// Project sRGB into OKLab for the existing OKLCH palette. Gray has no hue.
function relativeLuminance(rgb: RGB): number {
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

function contrastRatio(foreground: RGB, background: RGB): number {
	const fg = relativeLuminance(foreground);
	const bg = relativeLuminance(background);
	const lighter = Math.max(fg, bg);
	const darker = Math.min(fg, bg);
	return (lighter + 0.05) / (darker + 0.05);
}

/** Accent preserved for fills; link text nudged for ~4.5:1 on page background. */
export function readableLinkAccent(rgb: RGB, dark: boolean): RGB {
	const background: RGB = dark ? [23, 23, 23] : [255, 255, 255];
	if (contrastRatio(rgb, background) >= 4.5) return rgb;
	const hsv = toHSV(rgb, 0);
	return fromHSV(
		hsv.h,
		Math.min(hsv.s, 0.85),
		dark ? Math.max(hsv.v, 0.78) : Math.min(hsv.v, 0.42),
	);
}

export function paletteHue(rgb: RGB, fallback: number): number {
	if (rgb[0] === rgb[1] && rgb[1] === rgb[2]) return fallback;
	const [r, g, b] = rgb.map((n) => {
		const c = n / 255;
		return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	const l = Math.cbrt(0.41222147 * r + 0.53633254 * g + 0.05144599 * b);
	const m = Math.cbrt(0.2119035 * r + 0.68069955 * g + 0.10739696 * b);
	const s = Math.cbrt(0.08830246 * r + 0.28171884 * g + 0.6299787 * b);
	const a = 1.9779985 * l - 2.4285922 * m + 0.4505937 * s;
	const bAxis = 0.025904 * l + 0.7827718 * m - 0.8086758 * s;
	return Math.round((Math.atan2(bAxis, a) * 180) / Math.PI + 360) % 360;
}
