import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		alias: {
			"@": path.resolve(import.meta.dirname, "./src"),
			"@components": path.resolve(import.meta.dirname, "./src/components"),
			"@assets": path.resolve(import.meta.dirname, "./src/assets"),
			"@constants": path.resolve(import.meta.dirname, "./src/constants"),
			"@utils": path.resolve(import.meta.dirname, "./src/utils"),
			"@i18n": path.resolve(import.meta.dirname, "./src/i18n"),
			"@layouts": path.resolve(import.meta.dirname, "./src/layouts"),
		},
	},
	test: {
		environment: "node",
		include: [
			"src/agw/**/*.test.ts",
			"src/ghc/**/*.test.ts",
			"src/i18n/**/*.test.ts",
			"src/utils/**/*.test.ts",
			"scripts/**/*.test.ts",
		],
	},
});