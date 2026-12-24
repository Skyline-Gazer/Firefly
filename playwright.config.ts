import { defineConfig, devices } from "@playwright/test";

const port = 4336;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
	testDir: "src/components/features",
	testMatch: ["**/*.spec.ts"],
	timeout: 60000,
	expect: { timeout: 10000 },
	workers: 1,
	retries: process.env.CI ? 1 : 0,
	projects: [
		{ name: "desktop-chrome", use: { ...devices["Desktop Chrome"] } },
		{ name: "mobile-chrome", use: { ...devices["Pixel 7"] } },
	],
	use: { baseURL, trace: "retain-on-failure" },
	webServer: {
		command: `pnpm preview --host 127.0.0.1 --port ${port}`,
		url: baseURL,
		reuseExistingServer: !process.env.CI,
		timeout: 120000,
		// Run Astro in this process when an agent environment is detected.
		env: { ASTRO_PREVIEW_BACKGROUND: "1" },
	},
});
