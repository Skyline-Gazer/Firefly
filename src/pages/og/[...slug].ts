import type { CollectionEntry } from "astro:content";
import { getCollection } from "astro:content";
import path from "node:path";
import sharp from "sharp";
import * as fs from "node:fs";
import type { APIContext, GetStaticPaths } from "astro";
import type { FontDetails } from "takumi-js";
import { ImageResponse } from "takumi-js/response";
import { profileConfig } from "@/config/profileConfig";
import { siteConfig } from "@/config/siteConfig";
import { removeFileExtension } from "@/utils/url-utils";

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () => {
	if (!siteConfig.post.generateOgImages) {
		return [];
	}

	const allPosts = await getCollection("posts");
	const publishedPosts = allPosts.filter((post) => !post.data.draft);

	const articles = publishedPosts.map((post) => {
		// 将 id 转换为 slug（移除扩展名）以匹配路由参数
		const slug = removeFileExtension(post.id);
		return {
			params: { slug: `${slug}.png` },
			props: { post },
		};
	});
	return [{ params: { slug: "_home.png" }, props: { post: null } }, ...articles];
};

// OG 图用的中文字体从 @fontsource 包本地读取，构建期不再请求 Google Fonts。
// 该包把 CJK 按 unicode-range 切成百余个分片，Takumi 用 subsetOf + subsetRank 把它们
// 组织成同一个逻辑家族（font-family: subsetOf 会展开到全部分片）。
const OG_FONT_FAMILY = "Noto Sans SC";
const OG_FONT_DIR = "node_modules/@fontsource-variable/noto-sans-sc";
let ogFonts: FontDetails[] | undefined;

const loadOgFonts = (): FontDetails[] => {
	if (ogFonts) return ogFonts;

	const unicodeRanges: Record<string, string> = JSON.parse(
		fs.readFileSync(`${OG_FONT_DIR}/unicode.json`, "utf-8"),
	);

	const fonts: FontDetails[] = Object.entries(unicodeRanges).map(
		([chunk, range]) => {
			// 键格式不统一：数字分片是 "[4]"，具名子集是裸的 "latin"，而文件名一律不带方括号
			const name = chunk.replace(/^\[|\]$/g, "");
			// rank 取该分片覆盖的最小码位，与 Takumi loadGoogleFonts 内部的取值方式一致
			const starts = range
				.split(",")
				.map((r) => Number.parseInt(r.trim().replace(/^U\+/i, ""), 16))
				.filter((n) => Number.isFinite(n));
			return {
				name,
				data: fs.readFileSync(
					`${OG_FONT_DIR}/files/noto-sans-sc-${name}-wght-normal.woff2`,
				),
				subsetOf: OG_FONT_FAMILY,
				subsetRank: starts.length > 0 ? Math.min(...starts) : 0,
			};
		},
	);

	ogFonts = fonts;
	return fonts;
};

type Post = CollectionEntry<"posts">;

let banner: Promise<Buffer> | undefined;

// Keep the illustration's focal point on the right of the title.
async function makeBanner() {
	const shade = Buffer.from(
		'<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg"><linearGradient id="g"><stop stop-color="#041044"/><stop offset=".34" stop-color="#041044" stop-opacity=".96"/><stop offset=".55" stop-color="#041044" stop-opacity=".76"/><stop offset=".78" stop-color="#041044" stop-opacity="0"/></linearGradient><rect width="1200" height="630" fill="url(#g)"/></svg>',
	);
	const art = await sharp("src/assets/og/banner.webp")
		.resize(1120, 630).png().toBuffer();
	return sharp({ create: { width: 1200, height: 630, channels: 3, background: "#041044" } })
		.composite([
			{ input: art, left: 360, top: 0 },
			{ input: shade },
		]).png().toBuffer();
}

async function coverFor(post: Post | null) {
	const src = post?.data.image?.trim();
	if (!post || !src || src === "api" || src.startsWith("//")) return null;
	try {
		let input: Buffer;
		if (/^https?:\/\//i.test(src)) {
			const response = await fetch(src, { signal: AbortSignal.timeout(5000), redirect: "error" });
			if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) return null;
			input = Buffer.from(await response.arrayBuffer());
		} else {
			const root = src.startsWith("/") ? "public" : "src";
			const file = src.startsWith("/")
				? path.resolve(root, src.slice(1))
				: path.resolve(path.dirname(post.filePath || "src/content/posts/index.md"), src);
			const real = fs.realpathSync(file);
			if (!real.startsWith(path.resolve(root) + path.sep) || !/\.(png|jpe?g|gif|avif|webp|svg)$/i.test(real)) return null;
			input = fs.readFileSync(real);
		}
		return await sharp(input).rotate().resize(560, 630).png().toBuffer();
	} catch {
		console.warn("OG cover unavailable, using banner:", post.id);
		return null;
	}
}

export async function GET({
	props,
}: APIContext<{ post: Post | null }>): Promise<Response> {
	const { post } = props;
	const cover = await coverFor(post);
	const image = cover ?? await (banner ??= makeBanner());
	const title = post?.data.title || siteConfig.title;
	const host = new URL(siteConfig.site_url).hostname;
	const brand = host.endsWith(".vercel.app") || host === "example.com" ? "" : host;
	const label = post ? [siteConfig.title, brand].filter(Boolean).join("   /   ") : brand;
	const date = post?.data.published.toLocaleDateString("sv-SE", {
		timeZone: siteConfig.timezone,
	}).replaceAll("-", ".");
	const footer = post
		? [post.data.author?.trim() || profileConfig.name, date].join("   ·   ")
		: siteConfig.subtitle || siteConfig.description;
	const units = Array.from(title).reduce((n, c) => n + (c.charCodeAt(0) < 128 ? 0.6 : 1), 0);
	const size = !post ? 106 : units > 28 ? 48 : units > 17 ? 60 : 76;
	const ink = cover ? "#071638" : "#ffffff";

	return new ImageResponse(
		{
			type: "div",
			props: {
				style: {
					width: 1200, height: 630, display: "flex", position: "relative",
					backgroundColor: cover ? "#fffdf8" : "#041044",
					fontFamily: OG_FONT_FAMILY, color: ink,
				},
				children: [
					{
						type: "img",
						props: {
							src: "og-art", width: cover ? 560 : 1200, height: 630,
							style: { position: "absolute", right: 0, top: 0 },
						},
					},
					{
						type: "div",
						props: {
							style: {
								position: "absolute", left: 0, top: 0, zIndex: 1,
								display: "flex", flexDirection: "column", justifyContent: "space-between",
								width: cover ? 640 : 724, height: 630, padding: "60px 54px",
							},
							children: [
								{
									type: "div",
									props: {
										style: { fontSize: 32, fontWeight: 800, color: cover ? "#164aff" : ink, height: 52, overflow: "hidden" },
										children: label,
									},
								},
								{
									type: "div",
									props: {
										style: { fontSize: size, fontWeight: 900, lineHeight: 1.2, lineClamp: 3, overflow: "hidden", wordBreak: "break-all" },
										children: title,
									},
								},
								{
									type: "div",
									props: {
										style: { fontSize: 26, fontWeight: 600, lineClamp: 2, overflow: "hidden" },
										children: footer,
									},
								},
							],
						},
					},
				],
			},
		},
		{
			width: 1200,
			height: 630,
			format: "png",
			images: { sources: [{ src: "og-art", data: async () => new Uint8Array(image).buffer }] },
			fonts: loadOgFonts(),
			headers: { "Content-Type": "image/png" },
		},
	);
}
