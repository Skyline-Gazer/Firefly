import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
	collectGhcRoutesFromContent,
	isDraftContent,
	shouldScanContentFile,
} from "../../scripts/github-ghc-scan";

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

const draftGithubBody = `::github{repo="Skyline-Gazer/DraftOnly"}
::githubfile{repo="Skyline-Gazer/DraftOnly" path="README.md" ref="main"}
`;

describe("draft frontmatter (YAML)", () => {
	const skipCases = [
		{ name: "draft: true", fm: "draft: true" },
		{ name: "draft: true # comment on first line", fm: "draft: true # hidden" },
		{ name: "draft: True", fm: "draft: True" },
		{ name: '"draft": true', fm: '"draft": true' },
	] as const;

	for (const { name, fm } of skipCases) {
		it(`skips published scan when ${name}`, () => {
			const raw = `---\n${fm}\n---\n${draftGithubBody}`;
			expect(isDraftContent(raw)).toBe(true);
			expect(shouldScanContentFile(raw)).toBe(false);
		});
	}

	const includeCases = [
		{ name: "draft: false", fm: "draft: false" },
		{ name: "no draft field", fm: "title: Demo" },
	] as const;

	for (const { name, fm } of includeCases) {
		it(`scans when ${name}`, () => {
			const raw = `---\n${fm}\npublished: 2026-01-01\n---\n::github{repo="Skyline-Gazer/Published"}`;
			expect(isDraftContent(raw)).toBe(false);
			expect(shouldScanContentFile(raw)).toBe(true);
		});
	}

	it("does not whitelist when frontmatter YAML is invalid", () => {
		const raw = `---\ndraft: [unclosed\n---\n::github{repo="Skyline-Gazer/BrokenYaml"}`;
		expect(shouldScanContentFile(raw)).toBe(false);
	});

	for (const ext of ["md", "mdx"] as const) {
		it(`excludes draft-only repo, avatar, and file routes for .${ext}`, async () => {
			const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "ghc-draft-"));
			try {
				const file = path.join(tmpDir, `draft.${ext}`);
				await fs.writeFile(
					file,
					`---\ndraft: true # hidden\n---\n${draftGithubBody}`,
				);
				const routes = await collectGhcRoutesFromContent([file]);
				expect(routes).toEqual([]);
			} finally {
				await fs.rm(tmpDir, { recursive: true, force: true });
			}
		});
	}
});
