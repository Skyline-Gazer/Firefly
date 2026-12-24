import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		environment: "node",
		include: [
			"src/ghc/**/*.test.ts",
			"src/utils/**/*.test.ts",
			"scripts/**/*.test.ts",
		],
	},
});