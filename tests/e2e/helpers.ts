import { randomUUID } from "node:crypto";

export const CUSTOMER_STATE = "tests/e2e/.auth/customer.json";
export const ADMIN_STATE = "tests/e2e/.auth/admin.json";
/** Email and password of the customer registered by auth.setup.ts (test database only). */
export const CUSTOMER_CREDENTIALS = "tests/e2e/.auth/customer-credentials.json";
/** Password of the development demo accounts created by scripts/seed-demo.ts. */
export const DEMO_PASSWORD = "ClearView@Demo2026";

export function newCustomer() {
  const id = randomUUID().slice(0, 8);
  return { name: "Asha Verma", email: `e2e-${id}@clearview.test`, phone: "9876543210", password: `Lens-${id}-Pass1` };
}

/** "₹2,899" → 2899 */
export function rupees(text: string | null) {
  return Number((text ?? "").replace(/[^\d.]/g, ""));
}
