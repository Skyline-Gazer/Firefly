import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const OUT = path.join(
	path.dirname(fileURLToPath(import.meta.url)),
	"../src/constants/anime-gateway-manifest.json",
);

async function main() {
	const configUrl = pathToFileURL(
		path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/config/siteConfig.ts"),
	).href;
	const { siteConfig } = await import(configUrl);

	const subjectTypes: number[] = [];
	const categories = siteConfig.bangumi?.categories ?? {};
	const subjectMap: Record<string, number> = {
		book: 1,
		anime: 2,
		music: 3,
		game: 4,
		real: 6,
	};
	for (const [key, type] of Object.entries(subjectMap)) {
		const enabled =
			categories[key as keyof typeof categories] ??
			(key !== "real");
		if (enabled) subjectTypes.push(type);
	}

	const gatewayEnabled = siteConfig.animeGateway?.enabled === true;
	const manifest: Record<string, unknown> = {
		version: 1,
		gatewayEnabled,
		syncIntervalHours: siteConfig.animeGateway?.syncIntervalHours ?? 6,
	};

	const userId = siteConfig.bangumi?.userId?.trim();
	if (siteConfig.pages.bangumi && userId) {
		manifest.bangumi = { userId, subjectTypes };
	}

	const username = siteConfig.mal?.username?.trim();
	if (siteConfig.pages.mal && username) {
		manifest.mal = { username, kinds: ["anime", "manga"] as const };
	}

	manifest.gatewayEnabled =
		gatewayEnabled && (manifest.bangumi !== undefined || manifest.mal !== undefined);

	await fs.writeFile(OUT, `${JSON.stringify(manifest, null, "\t")}\n`);
	console.log(`[AGW] Wrote ${OUT}`);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});