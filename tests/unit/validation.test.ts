import { describe, expect, it } from "vitest";
import { manualPrescriptionSchema, prescriptionDetailsSchema, prescriptionInputFromForm } from "@/lib/validation/prescription";
import { addressSchema, checkoutSchema, indianMobile } from "@/lib/validation/address";

const base = {
  customerName: "Asha Verma",
  phone: "98765 43210",
  email: "Asha@Example.com",
  right: { sph: "-2.25", cyl: "-0.75", axis: "180", add: "" },
  left: { sph: "-2.00", cyl: "", axis: "", add: "" },
  pd: "63",
  pdRight: "",
  pdLeft: "",
  prescriptionDate: "2026-01-15",
  notes: "",
  consent: true,
};

describe("prescription validation", () => {
  it("accepts a valid manual prescription and normalises values", () => {
    const r = manualPrescriptionSchema.safeParse(base);
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.right).toEqual({ sph: -2.25, cyl: -0.75, axis: 180, add: null });
    expect(r.data.email).toBe("asha@example.com");
    expect(r.data.phone).toBe("9876543210");
  });

  it("accepts plano and a leading + sign", () => {
    const r = manualPrescriptionSchema.safeParse({ ...base, right: { sph: "plano", cyl: "", axis: "", add: "" }, left: { sph: "+1.50", cyl: "", axis: "", add: "+2.00" } });
    expect(r.success).toBe(true);
    if (r.success) expect([r.data.right.sph, r.data.left.sph, r.data.left.add]).toEqual([0, 1.5, 2]);
  });

  it.each([
    ["SPH not in 0.25 steps", { right: { sph: "-2.10", cyl: "", axis: "", add: "" } }],
    ["SPH out of range", { right: { sph: "-25", cyl: "", axis: "", add: "" } }],
    ["CYL without AXIS", { right: { sph: "-1", cyl: "-1", axis: "", add: "" } }],
    ["AXIS without CYL", { right: { sph: "-1", cyl: "", axis: "90", add: "" } }],
    ["AXIS above 180", { right: { sph: "-1", cyl: "-1", axis: "181", add: "" } }],
    ["ADD too high", { right: { sph: "-1", cyl: "", axis: "", add: "4.50" } }],
    ["PD out of range", { pd: "95" }],
    ["only one monocular PD", { pdRight: "31.5", pdLeft: "" }],
    ["future date", { prescriptionDate: "2999-01-01" }],
    ["no consent", { consent: false }],
    ["invalid phone", { phone: "12345" }],
  ])("rejects %s", (_label, patch) => {
    expect(manualPrescriptionSchema.safeParse({ ...base, ...patch }).success).toBe(false);
  });

  it("requires SPH for both eyes only for manual entry (uploads may omit values)", () => {
    const empty = { ...base, right: { sph: "", cyl: "", axis: "", add: "" }, left: { sph: "", cyl: "", axis: "", add: "" } };
    expect(manualPrescriptionSchema.safeParse(empty).success).toBe(false);
    expect(prescriptionDetailsSchema.safeParse(empty).success).toBe(true);
  });

  it("reads the flat form field names", () => {
    const fd = new FormData();
    fd.set("customerName", "A");
    fd.set("rightSph", "-1.00");
    fd.set("leftAxis", "90");
    const v = prescriptionInputFromForm(fd);
    expect(v.right.sph).toBe("-1.00");
    expect(v.left.axis).toBe("90");
  });
});

describe("address & checkout validation", () => {
  const address = { fullName: "Asha Verma", phone: "+91 98765-43210", line1: "12 Hazratganj Road", city: "Lucknow", state: "Uttar Pradesh", pincode: "226001" };

  it("normalises Indian mobile numbers", () => {
    expect(indianMobile.parse("+91 98765 43210")).toBe("9876543210");
    expect(indianMobile.parse("09876543210")).toBe("9876543210");
    expect(indianMobile.safeParse("5876543210").success).toBe(false);
  });

  it("validates addresses", () => {
    expect(addressSchema.safeParse(address).success).toBe(true);
    expect(addressSchema.safeParse({ ...address, pincode: "022600" }).success).toBe(false);
    expect(addressSchema.safeParse({ ...address, state: "Atlantis" }).success).toBe(false);
  });

  it("requires a payment method and an idempotency key at checkout", () => {
    const ok = checkoutSchema.safeParse({ ...address, email: "a@b.in", paymentMethod: "COD", idempotencyKey: "0123456789abcdef" });
    expect(ok.success).toBe(true);
    expect(checkoutSchema.safeParse({ ...address, email: "a@b.in", paymentMethod: "CARD", idempotencyKey: "0123456789abcdef" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...address, email: "a@b.in", paymentMethod: "COD", idempotencyKey: "short" }).success).toBe(false);
  });
});
