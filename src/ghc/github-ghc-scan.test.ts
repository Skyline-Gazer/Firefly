import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { collectGhcRoutesFromContent } from "../../scripts/github-ghc-scan";

describe("collectGhcRoutesFromContent", () => {
	let tmpDir = "";

	afterEach(async () => {
		if (tmpDir) {
			await fs.rm(tmpDir, { recursive: true, force: true });
			tmpDir = "";
		}
	});

	async function writePost(name: string, body: string): Promise<string> {
		tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "ghc-scan-"));
		const file = path.join(tmpDir, name);
		await fs.writeFile(file, body);
		return file;
	}

	it("ignores tilde fences and four-backtick fences", async () => {
		const file = await writePost(
			"post.md",
			`---
draft: false
---
::github{repo="Skyline-Gazer/Real"}

~~~yaml
::github{repo="Skyline-Gazer/Tilde"}
~~~

\`\`\`\`md
::github{repo="Skyline-Gazer/FourTick"}
\`\`\`\`
`,
		);

		const routes = await collectGhcRoutesFromContent([file]);
		const repos = routes
			.filter((r) => r.kind === "repo")
			.map((r) => `${r.owner}/${r.repo}`);

		expect(repos).toEqual(["Skyline-Gazer/Real"]);
	});

	it("ignores directives inside fenced and inline code", async () => {
		const file = await writePost(
			"post.md",
			`---
draft: false
---
::github{repo="Skyline-Gazer/Real"}

\`\`\`md
::githubfile{repo="Skyline-Gazer/Fake" path="secret.txt" ref="main"}
\`\`\`

Inline \`::github{repo="Skyline-Gazer/Inline"}\` example.
`,
		);

		const routes = await collectGhcRoutesFromContent([file]);
		const repos = routes
			.filter((r) => r.kind === "repo")
			.map((r) => `${r.owner}/${r.repo}`);

		expect(repos).toContain("Skyline-Gazer/Real");
		expect(repos).not.toContain("Skyline-Gazer/Fake");
		expect(repos).not.toContain("Skyline-Gazer/Inline");
	});

	it("skips draft posts", async () => {
		const file = await writePost(
			"draft.md",
			`---
draft: true
---
::github{repo="Skyline-Gazer/DraftRepo"}
`,
		);

		const routes = await collectGhcRoutesFromContent([file]);
		expect(routes.length).toBe(0);
	});
});