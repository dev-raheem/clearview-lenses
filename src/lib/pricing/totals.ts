export type TotalsSettings = {
  shippingFee: number;
  freeShippingThreshold: number | null;
  taxRate: number;
  pricesIncludeTax: boolean;
};

export type OrderTotals = {
  subtotal: number;
  discount: number;
  shippingFee: number;
  /** GST amount. Included in `total` either way; when prices include tax it is already part of the subtotal. */
  tax: number;
  total: number;
  freeShippingRemaining: number | null;
};

export function calculateTotals(lines: { unitPrice: number; quantity: number }[], discount: number, settings: TotalsSettings): OrderTotals {
  const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  const safeDiscount = Math.max(0, Math.min(discount, subtotal));
  const merchandise = subtotal - safeDiscount;

  let shippingFee = 0;
  let freeShippingRemaining: number | null = null;
  if (subtotal > 0) {
    const qualifiesForFree = settings.freeShippingThreshold !== null && merchandise >= settings.freeShippingThreshold;
    shippingFee = qualifiesForFree ? 0 : Math.max(0, settings.shippingFee);
    if (settings.freeShippingThreshold !== null && !qualifiesForFree && settings.shippingFee > 0) {
      freeShippingRemaining = settings.freeShippingThreshold - merchandise;
    }
  }

  const taxable = merchandise + shippingFee;
  const rate = Math.max(0, settings.taxRate);
  let tax: number;
  let total: number;
  if (settings.pricesIncludeTax) {
    tax = Math.round((taxable * rate) / (100 + rate));
    total = taxable;
  } else {
    tax = Math.round((taxable * rate) / 100);
    total = taxable + tax;
  }

  return { subtotal, discount: safeDiscount, shippingFee, tax, total, freeShippingRemaining };
}
