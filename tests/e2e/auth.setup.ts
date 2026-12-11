import { writeFileSync } from "node:fs";
import { expect, test as setup } from "@playwright/test";
import { ADMIN_STATE, CUSTOMER_CREDENTIALS, CUSTOMER_STATE, DEMO_PASSWORD, newCustomer } from "./helpers";

/** Registers a brand-new customer through the real sign-up form and keeps the session. */
setup("register a customer", async ({ page }) => {
  const c = newCustomer();
  await page.goto("/register");
  const form = page.getByRole("main");
  await form.getByLabel("Full name").fill(c.name);
  await form.getByLabel(/^Email/).fill(c.email);
  await form.getByLabel("Mobile number").fill(c.phone);
  await form.getByLabel(/^Password/).fill(c.password);
  await form.getByLabel("Confirm password").fill(c.password);
  await form.getByRole("button", { name: /create account/i }).click();
  await expect(page).not.toHaveURL(/\/register/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { name: "Hello, Asha" })).toBeVisible();
  await page.context().storageState({ path: CUSTOMER_STATE });
  writeFileSync(CUSTOMER_CREDENTIALS, JSON.stringify({ email: c.email, password: c.password }));
});

/** Signs in as the demo SUPER_ADMIN through the staff login page. */
setup("sign in as store owner", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill("owner@clearview.test");
  await page.getByLabel("Password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.context().storageState({ path: ADMIN_STATE });
});
