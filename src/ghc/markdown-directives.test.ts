import { describe, expect, it } from "vitest";
import { extractGithubDirectives } from "./markdown-directives";

describe("extractGithubDirectives", () => {
	it("collects published leaf directives", () => {
		const body = `
::github{repo="Skyline-Gazer/Real"}

::github{repo="Skyline-Gazer/Also"}

::githubfile{repo="Skyline-Gazer/FileRepo" path="README.md" ref="main"}
`;
		const directives = extractGithubDirectives(body);
		const repos = directives
			.filter((d) => d.kind === "github")
			.map((d) => d.repo);

		expect(repos).toEqual(["Skyline-Gazer/Real", "Skyline-Gazer/Also"]);
		expect(directives.find((d) => d.kind === "githubfile")?.attrs.repo).toBe(
			"Skyline-Gazer/FileRepo",
		);
	});

	it("does not treat prose text as directives", () => {
		const body = `
::github{repo="Skyline-Gazer/Real"}

Paragraph mentioning ::github{repo="Skyline-Gazer/NotADirective"} inline.
`;
		const directives = extractGithubDirectives(body);
		const repos = directives
			.filter((d) => d.kind === "github")
			.map((d) => d.repo);

		expect(repos).toEqual(["Skyline-Gazer/Real"]);
	});

	it("ignores directives inside fenced code blocks", () => {
		const body = `
::github{repo="Skyline-Gazer/Real"}

\`\`\`md
::githubfile{repo="Skyline-Gazer/Fake" path="secret.txt" ref="main"}
\`\`\`
`;
		const directives = extractGithubDirectives(body);
		const repos = directives
			.filter((d) => d.kind === "github")
			.map((d) => d.repo);

		expect(repos).toEqual(["Skyline-Gazer/Real"]);
		expect(
			directives.some(
				(d) => d.kind === "githubfile" && d.attrs.repo === "Skyline-Gazer/Fake",
			),
		).toBe(false);
	});

	it("ignores tilde fences and indented triple backticks", () => {
		const body = `
::github{repo="Skyline-Gazer/Real"}

~~~ts
::github{repo="Skyline-Gazer/Tilde"}
~~~

    \`\`\`
    ::github{repo="Skyline-Gazer/Indented"}
    \`\`\`
`;
		const directives = extractGithubDirectives(body);
		const repos = directives
			.filter((d) => d.kind === "github")
			.map((d) => d.repo);

		expect(repos).toEqual(["Skyline-Gazer/Real"]);
	});

	it("ignores inline code spans", () => {
		const body = `
::github{repo="Skyline-Gazer/Real"}

Inline \`::github{repo="Skyline-Gazer/Inline"}\` example.
`;
		const directives = extractGithubDirectives(body);
		const repos = directives
			.filter((d) => d.kind === "github")
			.map((d) => d.repo);

		expect(repos).toEqual(["Skyline-Gazer/Real"]);
	});
});
