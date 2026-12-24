import { spawn } from "node:child_process";
import { resolveSiteRoot } from "./site-root";

const root = resolveSiteRoot();
const port = process.env.PAGES_DEV_PORT ?? "8788";

const child = spawn(
	"wrangler",
	["pages", "dev", root, "--port", port],
	{ stdio: "inherit", shell: false },
);

child.on("exit", (code) => process.exit(code ?? 0));