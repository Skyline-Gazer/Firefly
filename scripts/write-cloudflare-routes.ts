import fs from "node:fs/promises";
import path from "node:path";

const DIST = "dist";
const ROUTES = {
	version: 1,
	include: ["/ghc/*", "/agw/*"],
	exclude: [],
};

async function writeIfDir(dir: string): Promise<boolean> {
	try {
		await fs.access(dir);
	} catch {
		return false;
	}
	const target = path.join(dir, "_routes.json");
	await fs.writeFile(target, `${JSON.stringify(ROUTES, null, "\t")}\n`);
	console.log(`[routes] Wrote ${target}`);
	return true;
}

async function main() {
	const wroteRoot = await writeIfDir(DIST);
	const wroteClient = await writeIfDir(path.join(DIST, "client"));
	if (!wroteRoot && !wroteClient) {
		console.warn("[routes] dist/ not found; skipping _routes.json");
	}
}

main();