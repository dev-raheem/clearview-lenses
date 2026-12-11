import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { ADMIN_STATE, CUSTOMER_CREDENTIALS, DEMO_PASSWORD } from "./helpers";

test.describe("signed in as the store owner", () => {
  test.use({ storageState: ADMIN_STATE });

  test("dashboard and core modules load", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();
    for (const [path, heading] of [
      ["/admin/orders", /Orders/],
      ["/admin/prescriptions", /Prescriptions/],
      ["/admin/products", /Products/],
      ["/admin/staff", /Staff/],
      ["/admin/settings", /Settings/],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    }
  });

  test("opens an order and shows its audit trail", async ({ page }) => {
    await page.goto("/admin/orders");
    const firstOrder = page.getByRole("main").getByRole("link", { name: /^CV\d/ }).first();
    await expect(firstOrder).toBeVisible();
    await firstOrder.click();
    await expect(page).toHaveURL(/\/admin\/orders\/[^/]+$/);
    await expect(page.getByText(/status history|timeline/i).first()).toBeVisible();
  });
});

test.describe("role-based access", () => {
  test("a customer account is refused at the staff login", async ({ page }) => {
    const customer = JSON.parse(readFileSync(CUSTOMER_CREDENTIALS, "utf8")) as { email: string; password: string };
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill(customer.email);
    await page.getByLabel("Password").fill(customer.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("This account does not have admin access.")).toBeVisible();
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("an order manager cannot manage staff", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill("orders@clearview.test");
    await page.getByLabel("Password").fill(DEMO_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/admin/staff");
    await expect(page).toHaveURL(/\/admin\/access-denied/);
    await expect(page.getByRole("heading", { name: "You don't have access to this area" })).toBeVisible();
  });
});
