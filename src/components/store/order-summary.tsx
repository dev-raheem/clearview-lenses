import { formatINR } from "@/lib/money";
import type { OrderTotals } from "@/lib/pricing/totals";

export function OrderSummaryRows({ totals, taxRate, pricesIncludeTax }: { totals: OrderTotals; taxRate: number; pricesIncludeTax: boolean }) {
  return (
    <dl className="space-y-2.5 text-sm">
      <div className="flex justify-between">
        <dt className="text-muted">Subtotal</dt>
        <dd className="font-medium text-ink" data-testid="summary-subtotal">
          {formatINR(totals.subtotal)}
        </dd>
      </div>
      {totals.discount > 0 && (
        <div className="flex justify-between text-success">
          <dt>Discount</dt>
          <dd className="font-medium">− {formatINR(totals.discount)}</dd>
        </div>
      )}
      <div className="flex justify-between">
        <dt className="text-muted">Delivery</dt>
        <dd className="font-medium text-ink">{totals.shippingFee === 0 ? "Free" : formatINR(totals.shippingFee)}</dd>
      </div>
      {!pricesIncludeTax && totals.tax > 0 && (
        <div className="flex justify-between">
          <dt className="text-muted">GST ({taxRate}%)</dt>
          <dd className="font-medium text-ink">{formatINR(totals.tax)}</dd>
        </div>
      )}
      <div className="flex items-baseline justify-between border-t border-line pt-3">
        <dt className="font-display font-bold text-ink">Total</dt>
        <dd className="font-display text-xl font-extrabold text-ink" data-testid="summary-total">
          {formatINR(totals.total)}
        </dd>
      </div>
      {pricesIncludeTax && totals.tax > 0 && <p className="text-right text-[11.5px] text-muted">Includes {formatINR(totals.tax)} GST ({taxRate}%)</p>}
      {totals.freeShippingRemaining !== null && totals.freeShippingRemaining > 0 && (
        <p className="rounded-[var(--radius-md)] bg-gold-soft px-3 py-2 text-xs text-ink-3">Add {formatINR(totals.freeShippingRemaining)} more for free delivery.</p>
      )}
    </dl>
  );
}
