import { describe, expect, it } from "vitest";
import { assignableRoles, can, isStaffRole, PERMISSIONS, ROLE_PERMISSIONS } from "@/lib/auth/permissions";
import { canTransition, customerStepIndex, ORDER_TRANSITIONS, prescriptionDrivenStatus, transitionBlocker } from "@/lib/orders/status";

describe("role permissions", () => {
  it("gives customers no staff permissions", () => {
    expect(isStaffRole("CUSTOMER")).toBe(false);
    for (const p of PERMISSIONS) expect(can("CUSTOMER", p)).toBe(false);
    expect(can(null, "dashboard:view")).toBe(false);
  });

  it("gives super admins everything", () => {
    for (const p of PERMISSIONS) expect(can("SUPER_ADMIN", p)).toBe(true);
  });

  it("keeps prescription contents and files away from general admins", () => {
    expect(can("ADMIN", "prescriptions:status")).toBe(true);
    expect(can("ADMIN", "prescriptions:read")).toBe(false);
    expect(can("ADMIN", "prescriptions:files")).toBe(false);
    expect(can("ADMIN", "staff:manage")).toBe(false);
  });

  it("scopes specialist roles", () => {
    expect(can("PRESCRIPTION_VERIFIER", "prescriptions:files")).toBe(true);
    expect(can("PRESCRIPTION_VERIFIER", "orders:write")).toBe(false);
    expect(can("PRODUCT_MANAGER", "products:write")).toBe(true);
    expect(can("PRODUCT_MANAGER", "customers:pii")).toBe(false);
    expect(can("ORDER_MANAGER", "orders:write")).toBe(true);
    expect(can("ORDER_MANAGER", "prescriptions:files")).toBe(false);
    expect(can("ORDER_MANAGER", "settings:write")).toBe(false);
  });

  it("only lets super admins assign roles", () => {
    expect(assignableRoles("SUPER_ADMIN")).toContain("ADMIN");
    expect(assignableRoles("ADMIN")).toEqual([]);
    expect(Object.keys(ROLE_PERMISSIONS)).toContain("CUSTOMER");
  });
});

describe("order state machine", () => {
  const cod = { paymentMethod: "COD" as const, paymentStatus: "PENDING" as const };

  it("defines transitions for every status and none out of REFUNDED", () => {
    expect(ORDER_TRANSITIONS.REFUNDED).toEqual([]);
    expect(canTransition("DELIVERED", "PROCESSING")).toBe(false);
    expect(canTransition("SHIPPED", "DELIVERED")).toBe(true);
  });

  it("blocks production until every prescription is verified", () => {
    expect(transitionBlocker("PRESCRIPTION_PENDING", "PRESCRIPTION_VERIFIED", { ...cod, itemPrescriptions: ["VERIFIED", null] })).toMatch(/Verify every prescription/);
    expect(transitionBlocker("PRESCRIPTION_VERIFIED", "PROCESSING", { ...cod, itemPrescriptions: ["UNDER_REVIEW"] })).toMatch(/verified by an optician/);
    expect(transitionBlocker("PRESCRIPTION_VERIFIED", "PROCESSING", { ...cod, itemPrescriptions: ["VERIFIED"] })).toBeNull();
  });

  it("blocks production of unpaid online orders and manual PAID marking", () => {
    const online = { paymentMethod: "RAZORPAY" as const, paymentStatus: "PENDING" as const, itemPrescriptions: [] };
    expect(transitionBlocker("PRESCRIPTION_VERIFIED", "PROCESSING", online)).toMatch(/payment/i);
    expect(transitionBlocker("PAYMENT_PENDING", "PAID", online)).toMatch(/automatically/);
    expect(transitionBlocker("PRESCRIPTION_VERIFIED", "PROCESSING", { ...online, paymentStatus: "PAID" })).toBeNull();
  });

  it("only refunds paid orders", () => {
    expect(transitionBlocker("CANCELLED", "REFUNDED", { ...cod, itemPrescriptions: [] })).toMatch(/paid/);
    expect(transitionBlocker("CANCELLED", "REFUNDED", { ...cod, paymentStatus: "PAID", itemPrescriptions: [] })).toBeNull();
  });

  it("derives the prescription stage", () => {
    expect(prescriptionDrivenStatus([])).toBe("PROCESSING");
    expect(prescriptionDrivenStatus([null])).toBe("PRESCRIPTION_PENDING");
    expect(prescriptionDrivenStatus(["REQUIRES_CORRECTION", "VERIFIED"])).toBe("PRESCRIPTION_PENDING");
    expect(prescriptionDrivenStatus(["PENDING", "VERIFIED"])).toBe("PRESCRIPTION_UNDER_REVIEW");
    expect(prescriptionDrivenStatus(["VERIFIED", "VERIFIED"])).toBe("PRESCRIPTION_VERIFIED");
  });

  it("maps statuses to the customer timeline", () => {
    expect(customerStepIndex("PAYMENT_PENDING", "PENDING", "RAZORPAY")).toBe(0);
    expect(customerStepIndex("PRESCRIPTION_PENDING", "PENDING", "COD")).toBe(1);
    expect(customerStepIndex("SHIPPED", "PAID", "RAZORPAY")).toBe(4);
    expect(customerStepIndex("CANCELLED", "PENDING", "COD")).toBe(-1);
  });
});
