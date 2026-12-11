/** All monetary values in the system are integer paise. */

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

const inrPrecise = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(paise: number, opts: { precise?: boolean } = {}): string {
  const rupees = paise / 100;
  if (opts.precise || !Number.isInteger(rupees)) return inrPrecise.format(rupees);
  return inr.format(rupees);
}

export function rupeesToPaise(rupees: number | string): number {
  const n = typeof rupees === "string" ? Number(rupees) : rupees;
  if (!Number.isFinite(n)) throw new Error("Invalid amount");
  return Math.round(n * 100);
}

export function paiseToRupees(paise: number): number {
  return paise / 100;
}
