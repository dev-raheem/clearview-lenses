"use client";

import * as React from "react";
import { Calculator } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormAlert, Input, Label, NativeSelect } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";
import type { ActionResult } from "@/lib/actions/result";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";

type PreviewProduct = { id: string; name: string; brand: string; options: { id: string; kind: "INDEX" | "COATING"; name: string; isDefault: boolean }[] };
type PreviewResult = {
  unitPrice: number;
  compareAtPrice: number | null;
  lines: { kind: "base" | "option" | "rule"; label: string; amount: number }[];
  index: string | null;
  coating: string | null;
  requiresQuote: boolean;
  quoteReasons: string[];
};
type PreviewInput = { productId: string; indexOptionId: string | null; coatingOptionId: string | null; sph: string; cyl: string };

/** Admin price calculator: the server runs the same pricing engine as checkout, on fresh data. */
export function PricePreview({ products, action }: { products: PreviewProduct[]; action: (input: PreviewInput) => Promise<ActionResult<PreviewResult>> }) {
  const [productId, setProductId] = React.useState(products[0]?.id ?? "");
  const [indexId, setIndexId] = React.useState("");
  const [coatingId, setCoatingId] = React.useState("");
  const [sph, setSph] = React.useState("");
  const [cyl, setCyl] = React.useState("");
  const [result, setResult] = React.useState<PreviewResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();

  const product = products.find((p) => p.id === productId);
  const brands = Array.from(new Set(products.map((p) => p.brand)));
  const indexOptions = product?.options.filter((o) => o.kind === "INDEX") ?? [];
  const coatingOptions = product?.options.filter((o) => o.kind === "COATING") ?? [];

  const calculate = () =>
    start(async () => {
      setError(null);
      const res = await action({ productId, indexOptionId: indexId || null, coatingOptionId: coatingId || null, sph, cyl });
      if (res.ok && res.data) setResult(res.data);
      else {
        setResult(null);
        setError(res.ok ? "No result" : res.error);
      }
    });

  if (products.length === 0) return <p className="p-5 text-sm text-muted">Add a product to preview prices.</p>;

  return (
    <div className="grid gap-5 p-5 lg:grid-cols-2">
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          calculate();
        }}
      >
        <div className="sm:col-span-2">
          <Label htmlFor="pp-product">Product</Label>
          <NativeSelect
            id="pp-product"
            value={productId}
            onChange={(e) => {
              setProductId(e.target.value);
              setIndexId("");
              setCoatingId("");
              setResult(null);
            }}
          >
            {brands.map((b) => (
              <optgroup key={b} label={b}>
                {products
                  .filter((p) => p.brand === b)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="pp-index">Lens index</Label>
          <NativeSelect id="pp-index" value={indexId} onChange={(e) => setIndexId(e.target.value)} disabled={indexOptions.length === 0}>
            <option value="">{indexOptions.length ? "Product default" : "None offered"}</option>
            {indexOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
                {o.isDefault ? " (default)" : ""}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="pp-coating">Coating</Label>
          <NativeSelect id="pp-coating" value={coatingId} onChange={(e) => setCoatingId(e.target.value)} disabled={coatingOptions.length === 0}>
            <option value="">{coatingOptions.length ? "Product default" : "None offered"}</option>
            {coatingOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
                {o.isDefault ? " (default)" : ""}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="pp-sph">SPH (optional)</Label>
          <Input id="pp-sph" type="number" step={0.25} min={-30} max={30} inputMode="decimal" value={sph} onChange={(e) => setSph(e.target.value)} placeholder="e.g. -6.50" />
        </div>
        <div>
          <Label htmlFor="pp-cyl">CYL (optional)</Label>
          <Input id="pp-cyl" type="number" step={0.25} min={-10} max={10} inputMode="decimal" value={cyl} onChange={(e) => setCyl(e.target.value)} placeholder="e.g. -2.00" />
        </div>
        <p className="text-[12px] text-muted sm:col-span-2">Powers are applied to both eyes. This is a pricing simulation only — it does not interpret any customer prescription.</p>
        <div className="sm:col-span-2">
          <Button type="submit" loading={pending} disabled={!productId}>
            <Calculator /> Calculate price
          </Button>
        </div>
      </form>

      <div aria-live="polite" className="rounded-[var(--radius-md)] border border-line bg-cream/40 p-4">
        {error && <FormAlert>{error}</FormAlert>}
        {!error && !result && <p className="text-sm text-muted">Choose a configuration and calculate to see the exact price a customer would pay per pair.</p>}
        {result && (
          <div className={cn("space-y-3", pending && "opacity-60")}>
            <p className="text-[13px] text-muted">
              {result.index ?? "No index"} · {result.coating ?? "No coating"}
            </p>
            <dl className="divide-y divide-line text-sm">
              {result.lines.map((l, i) => (
                <div key={i} className="flex items-center justify-between gap-3 py-1.5">
                  <dt className="text-ink-3">
                    {l.label}
                    {l.kind === "rule" && (
                      <Badge tone="info" className="ml-2">
                        Rule
                      </Badge>
                    )}
                  </dt>
                  <dd className={cn("font-medium tabular-nums", l.amount < 0 ? "text-success" : "text-ink")}>
                    {l.kind !== "base" && l.amount > 0 ? "+" : ""}
                    {l.amount < 0 ? `−${formatINR(-l.amount)}` : formatINR(l.amount)}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="flex items-baseline justify-between border-t border-line-strong pt-3">
              <span className="font-semibold text-ink">Price per pair</span>
              <span className="text-xl font-bold text-ink tabular-nums">
                {result.compareAtPrice !== null && <span className="mr-2 text-sm font-normal text-muted line-through">{formatINR(result.compareAtPrice)}</span>}
                {formatINR(result.unitPrice)}
              </span>
            </div>
            {result.requiresQuote && (
              <FormAlert tone="warning">
                Needs team price confirmation: {result.quoteReasons.join("; ")}
              </FormAlert>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
