import { expect, test } from "@playwright/test";

test("home, nav, and footer render on desktop and mobile", async ({ page }) => {
	await page.goto("/");
	await expect(page.locator("#navbar-wrapper")).toBeVisible();
	await expect(page.locator("footer")).toBeVisible();
	await expect(page.locator("#navbar-wrapper a").first()).toBeVisible();
});

test("github cards render on extended markdown post", async ({ page }) => {
	await page.goto("/posts/markdown-extended/");
	await expect(page.locator(".card-github").first()).toBeVisible();
	await expect(page.locator(".card-github-file").first()).toBeVisible();
});

test("theme settings panel opens and shows color controls", async ({
	page,
}) => {
	await page.goto("/");
	const settings = page.locator("#display-settings-switch");
	if ((await settings.count()) === 0) {
		test.skip(true, "settings toggle not configured");
	}
	await settings.click({ force: true });
	const panel = page.locator("#display-setting");
	await expect(panel).toBeVisible();
	await expect(panel.getByText(/theme|主题|色彩/i).first()).toBeVisible();
});

test("rss feed responds with XML", async ({ request }) => {
	const res = await request.get("/rss.xml");
	expect(res.ok()).toBeTruthy();
	const body = await res.text();
	expect(body).toMatch(/<rss|<feed/i);
});

test("llms document route responds", async ({ request }) => {
	const res = await request.get("/llms.txt");
	expect(res.status()).toBeLessThan(500);
	const body = await res.text();
	expect(body.length).toBeGreaterThan(10);
});

test("wallpaper credit line is present when wallpaper enabled", async ({
	page,
}) => {
	await page.goto("/");
	const credit = page.locator(
		"#wallpaper-credit, .wallpaper-credit, [data-wallpaper-credit]",
	);
	if ((await credit.count()) === 0) {
		test.skip(true, "wallpaper credit not present in this config");
		return;
	}
	await expect(credit.first()).toBeVisible();
});
