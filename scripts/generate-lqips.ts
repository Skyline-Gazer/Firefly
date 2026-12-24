// LQIP 方案来源: https://blog.cosine.ren/post/astro-lqip-implementation

import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { glob } from "glob";
import sharp from "sharp";

const SRC_DIR = "src";
const PUBLIC_DIR = "public";
const OUTPUT_FILE = "src/constants/lqips.json";
// 需要忽略的目录（相对于项目根目录）
const IGNORE_DIRS = [
	"public/favicon/**",
	"public/assets/images/effects/**",
];

interface RgbColor {
	r: number;
	g: number;
	b: number;
}

type LqipMap = Record<string, string>;

function rgbToHex(color: RgbColor): string {
	const hex = (n: number) => n.toString(16).padStart(2, "0");
	return `#${hex(color.r)}${hex(color.g)}${hex(color.b)}`;
}

async function processImage(imagePath: string, input: Buffer): Promise<string | null> {
	try {
		const { data, info } = await sharp(input)
			.resize(2, 2, { fit: "fill" })
			.raw()
			.toBuffer({ resolveWithObject: true });

		const channels = info.channels;
		const colors: RgbColor[] = [];

		for (let i = 0; i < 4; i++) {
			const offset = i * channels;
			colors.push({
				r: data[offset],
				g: data[offset + 1],
				b: data[offset + 2],
			});
		}

		// 使用 corners[0], [1], [3] 生成 135deg 斜向渐变
		const compact = `${rgbToHex(colors[0]).slice(1)}${rgbToHex(colors[1]).slice(1)}${rgbToHex(colors[3]).slice(1)}`;
		return compact;
	} catch (error) {
		console.error(`Error processing ${imagePath}:`, error);
		return null;
	}
}

function filePathToKey(filePath: string): string {
	if (filePath.startsWith(PUBLIC_DIR)) {
		return `public:${path.relative(PUBLIC_DIR, filePath).replace(/\\/g, "/")}`;
	}
	return `src:${path.relative(SRC_DIR, filePath).replace(/\\/g, "/")}`;
}

// 缓存按内容寻址，前端仍只读取路径到渐变色的映射。
const CACHE_FILE = "node_modules/.cache/shigure/lqip-v1.json";

async function main() {
	let previous: LqipMap = {};
	try {
		previous = JSON.parse(await fs.readFile(CACHE_FILE, "utf-8")) ?? {};
	} catch {
		// 首次运行或缓存损坏时重建。
	}

	const files = await glob("{src,public}/**/*.{png,jpg,jpeg,webp,avif}", {
		ignore: IGNORE_DIRS,
		nodir: true,
	});
	const current: LqipMap = {};
	const lqips: LqipMap = {};
	let processed = 0;

	for (const file of files.sort()) {
		const input = await fs.readFile(file);
		const digest = createHash("sha256").update(input).digest("hex");
		let compact = current[digest] ?? previous[digest];
		if (typeof compact !== "string" || !/^[0-9a-f]{18}$/.test(compact)) {
			const result = await processImage(file, input);
			if (!result) continue;
			compact = result;
			processed++;
		}
		current[digest] = compact;
		lqips[filePathToKey(file)] = compact;
	}

	// 从当前文件清单生成两份映射，最后一张图片删除时也要清空。
	await fs.mkdir(path.dirname(OUTPUT_FILE), { recursive: true });
	await fs.writeFile(OUTPUT_FILE, JSON.stringify(lqips, null, 2), "utf-8");
	await fs.mkdir(path.dirname(CACHE_FILE), { recursive: true });
	await fs.writeFile(CACHE_FILE, JSON.stringify(current), "utf-8");
	console.log(`LQIP: processed ${processed}, total ${Object.keys(lqips).length}`);
}

main();
