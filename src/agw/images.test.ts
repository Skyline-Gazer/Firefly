import { describe, expect, it } from "vitest";
import {
	cdnImageUrl,
	imageIdFromUrl,
	isAllowedImageUrl,
	rewriteImageUrlsInJson,
} from "./image-core";

describe("isAllowedImageUrl", () => {
	it("allows Bangumi and MAL CDN hosts", () => {
		expect(isAllowedImageUrl("https://lain.bgm.tv/pic/cover/l/xx.jpg")).toBe(
			true,
		);
		expect(
			isAllowedImageUrl("https://cdn.myanimelist.net/images/anime/1.jpg"),
		).toBe(true);
	});

	it("rejects arbitrary hosts (SSRF guard)", () => {
		expect(isAllowedImageUrl("https://evil.example/x")).toBe(false);
		expect(isAllowedImageUrl("http://lain.bgm.tv/x")).toBe(false);
	});
});

describe("rewriteImageUrlsInJson", () => {
	it("rewrites https strings via callback", () => {
		const input = { cover: "https://lain.bgm.tv/a.jpg", n: 1 };
		const out = rewriteImageUrlsInJson(input, (url) =>
			url.includes("bgm.tv") ? "/agw/cdn/bgm/abc" : null,
		);
		expect(out).toEqual({ cover: "/agw/cdn/bgm/abc", n: 1 });
	});
});

describe("cdn helpers", () => {
	it("builds sha256 image ids and CDN paths", async () => {
		const url = "https://cdn.myanimelist.net/images/anime/1/1.jpg";
		const id = await imageIdFromUrl(url);
		expect(id).toMatch(/^[0-9a-f]{64}$/);
		expect(cdnImageUrl("mal", id)).toBe(`/agw/cdn/mal/${id}`);
	});
});