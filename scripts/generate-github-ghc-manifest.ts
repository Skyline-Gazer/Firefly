import { writeGhcManifest } from "./github-ghc-scan";

const OUTPUT = "src/constants/github-ghc-manifest.json";

async function main() {
	const count = await writeGhcManifest(OUTPUT);
	console.log(`[GHC] Whitelisted ${count} GitHub cache resources.`);
}

main();