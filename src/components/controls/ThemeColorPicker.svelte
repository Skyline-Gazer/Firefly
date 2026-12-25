<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import { onMount } from "svelte";
import Icon from "@/components/common/Icon.svelte";
import { getDefaultHue, getHue, setHue } from "@/utils/setting-utils";
import {
	fromHSV,
	paletteHue,
	parseColor,
	type RGB,
	readableLinkAccent,
	toHex,
	toHSV,
} from "@/utils/theme-color";

let { label }: { label: string } = $props();
let hsv = $state({ h: 0, s: 0, v: 1 });
let rgb = $derived(fromHSV(hsv.h, hsv.s, hsv.v));
let hex = $derived(toHex(rgb));
let custom = $state(false);
const key = "shigure-theme-hex";

function readTheme() {
	const saved = parseColor(localStorage.getItem(key) ?? "");
	custom = !!saved || getHue() !== getDefaultHue();
	if (saved) {
		hsv = toHSV(saved, hsv.h);
		return;
	}
	// Sample the actual light/dark CSS default without overriding it.
	const ctx = document.createElement("canvas").getContext("2d");
	if (!ctx) return;
	const lightness = document.documentElement.classList.contains("dark")
		? 0.75
		: 0.7;
	ctx.fillStyle = `oklch(${lightness} 0.14 ${getHue()})`;
	ctx.fillRect(0, 0, 1, 1);
	const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
	hsv = toHSV([r, g, b], hsv.h);
}

onMount(() => {
	readTheme();
	const observer = new MutationObserver(() => {
		const saved = parseColor(localStorage.getItem(key) ?? "");
		if (saved) {
			const dark = document.documentElement.classList.contains("dark");
			document.documentElement.style.setProperty(
				"--link-accent",
				toHex(readableLinkAccent(saved, dark)),
			);
			return;
		}
		readTheme();
	});
	observer.observe(document.documentElement, {
		attributes: true,
		attributeFilter: ["class"],
	});
	return () => observer.disconnect();
});

function apply(next: typeof hsv) {
	hsv = next;
	const color = fromHSV(next.h, next.s, next.v);
	const value = toHex(color);
	const dark = document.documentElement.classList.contains("dark");
	document.documentElement.style.setProperty("--primary", value);
	document.documentElement.style.setProperty(
		"--link-accent",
		toHex(readableLinkAccent(color, dark)),
	);
	setHue(paletteHue(color, getHue()));
	localStorage.setItem(key, value);
	custom = true;
}

function reset() {
	localStorage.removeItem(key);
	document.documentElement.style.removeProperty("--primary");
	document.documentElement.style.removeProperty("--link-accent");
	setHue(getDefaultHue());
	readTheme();
}

function pick(event: PointerEvent & { currentTarget: HTMLElement }) {
	const el = event.currentTarget;
	if (!event.isPrimary) return;
	if (event.type === "pointerdown" && event.button === 0)
		el.setPointerCapture(event.pointerId);
	if (!el.hasPointerCapture(event.pointerId)) return;
	const box = el.getBoundingClientRect();
	const clamp = (x: number) => Math.min(1, Math.max(0, x));
	apply({
		h: hsv.h,
		s: clamp((event.clientX - box.left) / box.width),
		v: clamp(1 - (event.clientY - box.top) / box.height),
	});
}

function editChannel(index: number, value: string) {
	if (!/^\d{1,3}$/.test(value) || Number(value) > 255) return;
	const next: RGB = [...rgb];
	next[index] = Number(value);
	apply(toHSV(next, hsv.h));
}
</script>

<div class="section-title">
	{label}
	<button type="button" aria-label={i18n(I18nKey.settingsResetToDefault)} class="btn-regular rounded-md active:scale-90"
		class:opacity-0={!custom} disabled={!custom} onclick={reset}>
		<Icon icon="fa7-solid:arrow-rotate-left" class="text-[0.75rem]" />
	</button>
	<span class="sample" style:background-color={hex}></span>
</div>
<div class="picker">
	<div class="surface" role="presentation" style:background-color={'hsl(' + hsv.h + ' 100% 50%)'}
		onpointerdown={pick} onpointermove={pick}>
		<span class="marker" style:left={hsv.s * 100 + "%"} style:top={(1 - hsv.v) * 100 + "%"}></span>
	</div>
	<div class="hue-slider-shell rounded-md px-1">
		<input id="colorSlider" class="slider" type="range" min="0" max="360" step="1"
			aria-label={label} value={Math.round(hsv.h)}
			oninput={(e) => apply({ ...hsv, h: e.currentTarget.valueAsNumber })} />
	</div>
	<div class="values">
		<label>HEX
			<input value={hex} maxlength="7" spellcheck="false" autocomplete="off"
				oninput={(e) => {
					const next = parseColor(e.currentTarget.value);
					if (next) apply(toHSV(next, hsv.h));
				}}
				onblur={(e) => { e.currentTarget.value = hex; }} />
		</label>
		{#each ["R", "G", "B"] as channel, i}
			<label>{channel}
				<input value={rgb[i]} inputmode="numeric" maxlength="3" autocomplete="off"
					oninput={(e) => editChannel(i, e.currentTarget.value)}
					onblur={(e) => { e.currentTarget.value = String(rgb[i]); }} />
			</label>
		{/each}
	</div>
</div>

<style>
	.sample { margin-left: auto; width: 2.25rem; height: 1.4rem; border-radius: .45rem; box-shadow: inset 0 0 0 1px #8886; }
	.picker { display: grid; gap: .7rem; }
	.surface {
		position: relative;
		height: clamp(6rem, 19vh, 9rem);
		border-radius: .65rem;
		background-image: linear-gradient(transparent, black), linear-gradient(to right, white, transparent);
		box-shadow: inset 0 0 0 1px #8883;
		touch-action: none;
		cursor: crosshair;
	}
	.marker {
		position: absolute;
		width: .85rem; height: .85rem;
		border-radius: 50%; border: 2px solid white;
		box-shadow: 0 0 0 1px #0006, 0 1px 4px #0006;
		transform: translate(-50%, -50%);
		pointer-events: none;
	}
	.hue-slider-shell { background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00); }
	.picker #colorSlider { display: block; width: 100%; height: 1.25rem; background: transparent !important; }
	.values { display: grid; grid-template-columns: 1.8fr repeat(3, 1fr); gap: .4rem; }
	label { font-size: .7rem; font-weight: 600; color: var(--btn-content); min-width: 0; }
	.values input {
		display: block; width: 100%; min-width: 0;
		border-radius: .45rem; background: var(--btn-regular-bg); color: inherit;
		font: 500 .82rem/2rem ui-monospace, monospace;
		text-align: center; margin-top: .15rem;
	}
	.values input:focus-visible { outline: 2px solid var(--btn-content); }
</style>
