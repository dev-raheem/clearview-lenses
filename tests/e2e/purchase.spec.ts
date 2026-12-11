import { expect, test } from "@playwright/test";
import { CUSTOMER_STATE, rupees } from "./helpers";

test.use({ storageState: CUSTOMER_STATE });

test("a signed-in customer configures lenses, checks out with COD and tracks the order", async ({ page, browser }) => {
  // Configure: 1.60 index + blue protection, prescription later, two pairs.
  await page.goto("/lenses/clearview-single-vision");
  await page.getByRole("radio", { name: /^1\.60/ }).check({ force: true });
  await page.getByRole("radio", { name: /Blue/ }).first().check({ force: true });
  const unit = rupees(await page.getByTestId("unit-price").textContent());
  expect(unit).toBe(2899); // ₹1,499 + ₹800 (1.60) + ₹600 (blue) from the seeded price list
  await page.getByRole("button", { name: "Increase quantity" }).click();
  await page.getByTestId("add-to-cart").click();
  await expect(page.getByRole("link", { name: "Cart, 2 items" })).toBeVisible();

  // Cart: the server-priced subtotal matches.
  await page.goto("/cart");
  await expect(page.getByTestId("cart-line")).toHaveCount(1);
  await expect(page.getByTestId("summary-subtotal")).toContainText("5,798");
  await page.getByTestId("checkout-link").click();

  // Checkout with a Lucknow address and cash on delivery.
  await expect(page).toHaveURL(/\/checkout$/);
  const form = page.getByRole("main");
  await form.getByLabel("Full name").fill("Asha Verma");
  await form.getByLabel("Mobile number").fill("9876543210");
  await form.getByLabel("House / flat, street").fill("12 Hazratganj Road");
  await form.getByLabel(/^City/).fill("Lucknow");
  await form.getByLabel("PIN code").fill("226001");
  await form.getByLabel(/^State/).selectOption("Uttar Pradesh");
  await page.getByRole("radio", { name: /Cash on Delivery/ }).check();
  await page.getByTestId("place-order").click();

  await expect(page).toHaveURL(/\/account\/orders\/[A-Z0-9-]+\?placed=1/);
  await expect(page.getByText("Thank you – your order has been placed.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Cart, 0 items" })).toBeVisible();
  const orderNumber = decodeURIComponent(new URL(page.url()).pathname.split("/").pop()!);
  expect(orderNumber).toMatch(/^CV/);

  // The cart is emptied after the order is placed.
  await page.goto("/cart");
  await expect(page.getByTestId("cart-line")).toHaveCount(0);

  // Anyone with the order number and the checkout phone can track it – without signing in.
  const guest = await browser.newContext();
  const track = await guest.newPage();
  await track.goto("/track-order");
  await track.getByRole("main").getByLabel("Order number").fill(orderNumber);
  await track.getByRole("main").getByLabel("Email or mobile used at checkout").fill("9876543210");
  await track.getByRole("button", { name: /track/i }).click();
  await expect(track.getByRole("heading", { name: orderNumber })).toBeVisible();

  // A wrong contact detail reveals nothing.
  await track.getByRole("main").getByLabel("Email or mobile used at checkout").fill("9000000000");
  await track.getByRole("button", { name: /track/i }).click();
  await expect(track.getByRole("alert")).toBeVisible();
  await guest.close();
});

test("a customer cannot see someone else's order", async ({ page }) => {
  await page.goto("/account/orders/CV000000-NOPE1");
  await expect(page.getByRole("heading", { name: "This page is out of focus" })).toBeVisible();
});

test("customers are refused at the admin panel", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login\?error=not_staff/);
});
