import { expect, test } from "@playwright/test";

test("mobile menu navigates to the lens catalogue", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /menu/i }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("link", { name: "Power Lenses" }).click();
  await expect(page).toHaveURL(/\/lenses$/);
  await expect(dialog).toBeHidden();
});

test("product page fits a phone screen and can add to cart", async ({ page }) => {
  await page.goto("/lenses/zeiss-single-vision");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.getByTestId("add-to-cart").click();
  await expect(page.getByRole("link", { name: "Cart, 1 item" })).toBeVisible();
});

test("the light/dark switch is in the mobile menu", async ({ page }) => {
  await page.goto("/");
  const html = page.locator("html");
  const wasDark = /(^|\s)dark(\s|$)/.test((await html.getAttribute("class")) ?? "");
  await page.getByRole("button", { name: /menu/i }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Switch between light and dark mode" }).click();
  await expect(html).toHaveClass(wasDark ? /^(?!.*(^|\s)dark(\s|$))/ : /(^|\s)dark(\s|$)/);
});

test("the header fits a 360px-wide phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto("/");
  const cart = await page.getByRole("link", { name: /^Cart, / }).boundingBox();
  expect(cart!.x + cart!.width).toBeLessThanOrEqual(360);
});
