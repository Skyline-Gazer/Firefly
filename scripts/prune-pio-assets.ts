// Spine 关闭时，移除 Astro 从 public/pio 复制到构建产物的模型和运行时。
import { rm } from "node:fs/promises";
import path from "node:path";
import { spineModelConfig } from "../src/config";
import { resolveSiteRoot } from "./site-root";

if (!spineModelConfig.enable) {
	const target = path.join(resolveSiteRoot(), "pio");
	await rm(target, { recursive: true, force: true });
	console.log(`Pruned disabled Spine assets: ${target}`);
}
