import { expect, test } from "@playwright/test";

const article = "/posts/markdown-extended/";

test("revokes file card content on JSON 404", async ({ page }) => {
	await page.route("**/ghc/i/**", async (route) => {
		await route.fulfill({
			status: 404,
			contentType: "application/json",
			body: JSON.stringify({ message: "gone" }),
		});
	});

	await page.goto(article);
	const card = page.locator(".card-github-file[data-ghc-contents]").first();
	await expect(card).toHaveClass(/fetch-revoked/);
	await expect(
		card.locator(".expressive-code code, .gfc-code").first(),
	).toContainText("unavailable");
	await expect(card.locator(".gfc-commit-msg")).toContainText("revoked");
});
