import { expect, test } from "@playwright/test";
import { rupees } from "./helpers";

test.describe("storefront (guest)", () => {
  test("homepage renders the header, hero and footer without errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const nav = page.getByRole("navigation").first();
    await expect(nav.getByRole("link", { name: "Power Lenses" })).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();
    await expect(page.getByRole("link", { name: /^Cart, \d+ items?$/ })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("catalogue filters by brand and keeps the filter in the URL", async ({ page }) => {
    await page.goto("/lenses");
    const filters = page.getByRole("complementary", { name: "Filters" });
    const zeiss = filters.getByRole("checkbox", { name: /ZEISS/ });
    await zeiss.check(); // checks immediately (optimistic) while the results load
    await expect(page).toHaveURL(/brand=zeiss/);
    await expect(zeiss).toBeChecked();
    const cards = page.getByRole("main").getByRole("link", { name: /Lens$/ });
    await expect(cards.first()).toBeVisible();
    for (const name of await cards.allInnerTexts()) expect(name).toContain("ZEISS");
  });

  test("search finds matching lenses", async ({ page }) => {
    await page.goto("/lenses?q=progressive");
    const cards = page.getByRole("main").getByRole("link", { name: /Progressive Lens$/ });
    await expect(cards.first()).toBeVisible();
    expect(await cards.count()).toBeGreaterThanOrEqual(2);
  });

  test("configurator updates the price live and adds to the cart", async ({ page }) => {
    await page.goto("/lenses/clearview-single-vision");
    await expect(page.getByRole("heading", { level: 1, name: "ClearView Single Vision Lens" })).toBeVisible();
    const price = page.getByTestId("unit-price");
    const before = rupees(await price.textContent());
    expect(before).toBeGreaterThan(0);

    await page.getByRole("radio", { name: /^1\.67/ }).check({ force: true });
    await expect.poll(async () => rupees(await price.textContent())).toBeGreaterThan(before);
    await expect(page).toHaveURL(/index=1\.67/);

    await page.getByTestId("add-to-cart").click();
    const cartLink = page.getByRole("link", { name: "Cart, 1 item" });
    await expect(cartLink).toBeVisible();
    await cartLink.click();
    await expect(page).toHaveURL(/\/cart$/);
    await expect(page.getByTestId("cart-line")).toHaveCount(1);
    await expect(page.getByTestId("cart-line")).toContainText("1.67");
  });

  test("guests are sent to sign in at checkout", async ({ page }) => {
    await page.goto("/checkout");
    await expect(page).toHaveURL(/\/login\?next=%2Fcheckout/);
  });

  test("unknown products show a not-found page that is not indexed", async ({ page }) => {
    await page.goto("/lenses/does-not-exist");
    await expect(page.getByRole("heading", { name: "This page is out of focus" })).toBeVisible();
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  });
});

test.describe("SEO and privacy", () => {
  test("robots.txt keeps private areas out of search", async ({ request }) => {
    const body = await (await request.get("/robots.txt")).text();
    for (const path of ["/admin", "/account", "/checkout", "/api/"]) expect(body).toContain(`Disallow: ${path}`);
    expect(body).toMatch(/Sitemap: .*\/sitemap\.xml/);
  });

  test("sitemap lists products, and product pages carry structured data", async ({ page, request }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("/lenses/clearview-single-vision");
    expect(sitemap).not.toContain("/admin");

    await page.goto("/lenses/clearview-single-vision");
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const types = blocks.flatMap((b) => [JSON.parse(b)].flat().map((x: { "@type"?: string }) => x["@type"]));
    expect(types).toContain("Product");
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /ClearView Single Vision/);
  });

  test("private files need a valid signed token", async ({ request }) => {
    expect((await request.get("/api/files/signed")).status()).toBe(403);
    expect((await request.get("/api/files/signed?token=forged.token")).status()).toBe(403);
    // Nothing from private storage is ever served from a public path.
    expect((await request.get("/storage/private/prescriptions")).status()).toBe(404);
  });

  test("the retention job refuses requests without the cron secret or the Vercel scheduler", async ({ request }) => {
    const res = await request.get("/api/cron/prescription-retention");
    expect([401, 503]).toContain(res.status());
    // Forged scheduler headers are refused when not running on Vercel.
    const forged = await request.post("/api/cron/prescription-retention", {
      headers: { "ce-specversion": "1.0", "ce-type": "com.vercel.schedule.v1beta", "ce-id": "x", "ce-source": "x" },
    });
    expect(forged.status()).toBe(404);
  });

  test("anonymous visitors cannot open the admin panel", async ({ page }) => {
    await page.goto("/admin/orders");
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.getByRole("heading", { name: "Staff sign in" })).toBeVisible();
  });
});

test.describe("light and dark mode", () => {
  test.use({ colorScheme: "dark" });

  test("follows the device setting and remembers the visitor's choice", async ({ page }) => {
    const html = page.locator("html");
    await page.goto("/");
    await expect(html).toHaveClass(/(^|\s)dark(\s|$)/);
    await page.getByRole("button", { name: "Switch between light and dark mode" }).click();
    await expect(html).not.toHaveClass(/(^|\s)dark(\s|$)/);
    await page.reload();
    await expect(html).not.toHaveClass(/(^|\s)dark(\s|$)/);
    // The black header keeps its brand look in both themes.
    // #101010 (browsers may report it as rgb or as oklab with lightness ≈ 0.17)
    await expect(page.getByRole("banner")).toHaveCSS("background-color", /^(rgba?\(16, 16, 16|oklab\(0\.17)/);
  });
});
