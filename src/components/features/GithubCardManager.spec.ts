import { expect, test } from "@playwright/test";

const article = "/posts/markdown-extended/";

test("shows revoked state when /ghc denies access", async ({ page }) => {
	await page.route("**/ghc/i/**", async (route) => {
		await route.fulfill({
			status: 403,
			contentType: "application/json",
			body: JSON.stringify({ message: "denied" }),
		});
	});

	await page.goto(article);
	const card = page.locator(".card-github[data-ghc-repo]").first();
	await expect(card).toHaveClass(/fetch-revoked/);
	await expect(card.locator(".gc-description")).toContainText("unavailable");
	await expect(card.locator(".gc-stars")).toHaveText("—");
});

test("keeps build-time static text when /ghc runtime is missing", async ({
	page,
}) => {
	await page.route("**/ghc/i/**", async (route) => {
		await route.fulfill({
			status: 404,
			contentType: "text/html",
			body: "<!DOCTYPE html><html><body>not found</body></html>",
		});
	});

	await page.goto(article);
	const card = page.locator(".card-github[data-ghc-repo]").first();
	await expect(card).not.toHaveClass(/fetch-revoked/, { timeout: 15_000 });
	await expect(card.locator(".gc-description")).not.toContainText(
		"unavailable",
	);
});
