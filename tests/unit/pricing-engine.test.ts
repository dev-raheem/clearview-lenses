import { describe, expect, it } from "vitest";
import { calculateUnitPrice, ConfigurationError, isWithinProductRange, maxAbs, resolveSelection, startingPrice } from "@/lib/pricing/engine";
import { makeProduct, makeRule, rupees } from "../support/fixtures";

describe("pricing engine", () => {
  it("uses the default options when nothing is selected", () => {
    const r = calculateUnitPrice(makeProduct(), {}, []);
    expect(r.index?.code).toBe("1.50");
    expect(r.coating?.code).toBe("BASIC_AR");
    expect(r.unitPrice).toBe(rupees(1499));
    expect(r.compareAtPrice).toBeNull();
    expect(r.requiresQuote).toBe(false);
  });

  it("adds option deltas, preferring the product-specific override", () => {
    const r = calculateUnitPrice(makeProduct(), { indexOptionId: "idx-167", coatingOptionId: "coat-blue" }, []);
    // 1499 + 2000 (product override, not the 1800 default) + 600
    expect(r.unitPrice).toBe(rupees(1499 + 2000 + 600));
    expect(r.lines.map((l) => l.label)).toEqual(["Lens pair", "1.67 Extra Thin", "Blue Protection"]);
  });

  it("applies the sale price and reports the compare-at price", () => {
    const r = calculateUnitPrice(makeProduct({ salePrice: rupees(1299) }), { indexOptionId: "idx-160" }, []);
    expect(r.unitPrice).toBe(rupees(1299 + 800));
    expect(r.compareAtPrice).toBe(rupees(1499 + 800));
  });

  it("ignores a sale price that is not lower than the regular price", () => {
    const r = calculateUnitPrice(makeProduct({ salePrice: rupees(1999) }), {}, []);
    expect(r.unitPrice).toBe(rupees(1499));
    expect(r.compareAtPrice).toBeNull();
  });

  it("rejects options that are inactive or belong to another product", () => {
    expect(() => calculateUnitPrice(makeProduct(), { indexOptionId: "idx-174" }, [])).toThrow(ConfigurationError);
    expect(() => calculateUnitPrice(makeProduct(), { coatingOptionId: "does-not-exist" }, [])).toThrow(ConfigurationError);
  });

  it("rejects a requested option kind the product does not offer", () => {
    const product = makeProduct({ options: makeProduct().options.filter((o) => o.kind === "INDEX") });
    expect(() => resolveSelection(product, { coatingOptionId: "coat-ar" })).toThrow(ConfigurationError);
    expect(resolveSelection(product, {}).coating).toBeNull();
  });

  it("applies fixed and percentage rules in priority order", () => {
    const rules = [
      makeRule({ id: "a", name: "Brand surcharge", brandId: "brand-cv", adjustmentType: "FIXED", adjustmentValue: rupees(100), priority: 1 }),
      makeRule({ id: "b", name: "Festive 10% off", adjustmentType: "PERCENT", adjustmentValue: -10, priority: 5 }),
      makeRule({ id: "c", name: "Other brand", brandId: "brand-zeiss", adjustmentValue: rupees(999) }),
    ];
    const r = calculateUnitPrice(makeProduct(), {}, rules);
    // percent is computed on the pre-rule subtotal (1499)
    expect(r.unitPrice).toBe(rupees(1499) - Math.round(rupees(1499) * 0.1) + rupees(100));
    expect(r.lines.filter((l) => l.kind === "rule").map((l) => l.label)).toEqual(["Festive 10% off", "Brand surcharge"]);
  });

  it("applies option-specific rules only when that option is selected", () => {
    const rules = [makeRule({ lensOptionId: "coat-blue", adjustmentValue: rupees(50) })];
    expect(calculateUnitPrice(makeProduct(), {}, rules).unitPrice).toBe(rupees(1499));
    expect(calculateUnitPrice(makeProduct(), { coatingOptionId: "coat-blue" }, rules).unitPrice).toBe(rupees(1499 + 600 + 50));
  });

  it("applies prescription-complexity rules only once powers are known", () => {
    const rules = [makeRule({ name: "High power", minAbsSph: 6, adjustmentValue: rupees(700) })];
    const product = makeProduct();
    expect(calculateUnitPrice(product, {}, rules).unitPrice).toBe(rupees(1499));
    expect(calculateUnitPrice(product, {}, rules, { rightSph: -6.5, leftSph: -5, rightCyl: null, leftCyl: null }).unitPrice).toBe(rupees(1499 + 700));
    expect(calculateUnitPrice(product, {}, rules, { rightSph: -2, leftSph: -1.5, rightCyl: null, leftCyl: null }).unitPrice).toBe(rupees(1499));
  });

  it("flags quote-only rules and out-of-range prescriptions", () => {
    const quote = makeRule({ name: "Very high cylinder", minAbsCyl: 3, requiresQuote: true });
    const r1 = calculateUnitPrice(makeProduct(), {}, [quote], { rightSph: -1, leftSph: -1, rightCyl: -3.5, leftCyl: 0 });
    expect(r1.requiresQuote).toBe(true);
    expect(r1.quoteReasons).toContain("Very high cylinder");

    const r2 = calculateUnitPrice(makeProduct(), {}, [], { rightSph: -12, leftSph: -11, rightCyl: null, leftCyl: null });
    expect(r2.requiresQuote).toBe(true);
  });

  it("never returns a negative price", () => {
    const r = calculateUnitPrice(makeProduct(), {}, [makeRule({ adjustmentValue: -rupees(99999) })]);
    expect(r.unitPrice).toBe(0);
  });

  it("checks product power ranges", () => {
    const p = makeProduct();
    expect(isWithinProductRange(p, null)).toBe(true);
    expect(isWithinProductRange(p, { rightSph: 8, leftSph: -10, rightCyl: -4, leftCyl: 4 })).toBe(true);
    expect(isWithinProductRange(p, { rightSph: 8.25, leftSph: 0, rightCyl: null, leftCyl: null })).toBe(false);
    expect(isWithinProductRange(p, { rightSph: 0, leftSph: 0, rightCyl: -4.25, leftCyl: null })).toBe(false);
  });

  it("computes the starting price from the cheapest active options", () => {
    expect(startingPrice(makeProduct())).toBe(rupees(1499));
    expect(startingPrice(makeProduct({ salePrice: rupees(1000) }))).toBe(rupees(1000));
    expect(maxAbs(-3, null, 2.5, undefined)).toBe(3);
  });
});
