import type { Metadata } from "next";
import { Power, PowerOff, Trash2 } from "lucide-react";
import { ActionButton } from "@/components/admin/client";
import { LensOptionDialog, PricingRuleDialog } from "@/components/admin/catalog-lens-dialogs";
import { PricePreview } from "@/components/admin/catalog-price-preview";
import { DataTable, PageHeader, type Column } from "@/components/admin/ui";
import { Badge, Card, CardHeader } from "@/components/ui/misc";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { getPreviewProducts } from "@/lib/services/admin/catalog";
import { LENS_TYPE_LABELS } from "@/lib/services/catalog";
import { deleteLensOption, deletePricingRule, runPricePreview, saveLensOption, savePricingRule, setLensOptionActive, setPricingRuleActive } from "./actions";

export const metadata: Metadata = { title: "Lens Configurations" };

async function getData() {
  const [options, rules, brands, previewProducts] = await Promise.all([
    db.lensOption.findMany({ orderBy: [{ kind: "asc" }, { sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { products: true, pricingRules: true } } } }),
    db.pricingRule.findMany({ orderBy: [{ isActive: "desc" }, { priority: "desc" }, { name: "asc" }], include: { brand: { select: { name: true } }, lensOption: { select: { name: true } } } }),
    db.brand.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    getPreviewProducts(),
  ]);
  return { options, rules, brands, previewProducts };
}
type Data = Awaited<ReturnType<typeof getData>>;

function signedINR(paise: number) {
  if (paise === 0) return "Included";
  return paise > 0 ? `+${formatINR(paise)}` : `−${formatINR(-paise)}`;
}

export default async function LensConfigurationsPage() {
  await requireStaff("catalog:write");
  const { options, rules, brands, previewProducts } = await getData();

  const brandChoices = brands.map((b) => ({ value: b.id, label: b.name }));
  const lensTypeChoices = Object.entries(LENS_TYPE_LABELS).map(([value, label]) => ({ value, label }));
  const optionChoices = options.map((o) => ({ value: o.id, label: `${o.kind === "INDEX" ? "Index" : "Coating"} · ${o.name}${o.isActive ? "" : " (inactive)"}` }));

  const optionColumns: Column<Data["options"][number]>[] = [
    { key: "kind", header: "Type", cell: (o) => <Badge tone={o.kind === "INDEX" ? "dark" : "gold"}>{o.kind === "INDEX" ? "Index" : "Coating"}</Badge> },
    {
      key: "name",
      header: "Option",
      cell: (o) => (
        <div className="min-w-[180px]">
          <p className="font-semibold text-ink">
            {o.name} <span className="font-mono text-[12px] font-normal text-muted">{o.code}</span>
          </p>
          {o.description && <p className="line-clamp-1 max-w-xs text-[12px] text-muted">{o.description}</p>}
        </div>
      ),
    },
    { key: "index", header: "Index", align: "right", cell: (o) => (o.indexValue !== null ? o.indexValue.toFixed(2) : "—") },
    { key: "price", header: "Default surcharge", align: "right", cell: (o) => <span className="whitespace-nowrap tabular-nums">{signedINR(o.defaultPriceDelta)}</span> },
    { key: "usage", header: "Used by", cell: (o) => <span className="whitespace-nowrap text-[13px]">{o._count.products} products{o._count.pricingRules ? ` · ${o._count.pricingRules} rules` : ""}</span> },
    { key: "status", header: "Status", cell: (o) => (o.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="warning">Inactive</Badge>) },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (o) => {
        const inUse = o._count.products > 0 || o._count.pricingRules > 0;
        return (
          <div className="flex justify-end gap-1">
            <LensOptionDialog
              action={saveLensOption.bind(null, o.id)}
              option={{ id: o.id, kind: o.kind, code: o.code, name: o.name, description: o.description ?? "", indexValue: o.indexValue, defaultPriceDelta: o.defaultPriceDelta, isActive: o.isActive, sortOrder: o.sortOrder }}
            />
            <ActionButton size="icon-sm" variant="ghost" action={setLensOptionActive.bind(null, o.id, !o.isActive)} aria-label={o.isActive ? `Deactivate ${o.name}` : `Activate ${o.name}`} title={o.isActive ? "Deactivate" : "Activate"}>
              {o.isActive ? <PowerOff /> : <Power />}
            </ActionButton>
            <ActionButton
              size="icon-sm"
              variant="ghost"
              aria-label={`Delete ${o.name}`}
              title={inUse ? "In use — deactivate instead" : "Delete"}
              action={deleteLensOption.bind(null, o.id)}
              confirm={{
                title: `Delete “${o.name}”?`,
                description: inUse ? "This option is in use and cannot be deleted. Deactivate it instead to hide it from customers." : "This cannot be undone.",
                confirmLabel: "Delete option",
                destructive: true,
              }}
            >
              <Trash2 className={inUse ? "text-muted/50" : "text-danger"} />
            </ActionButton>
          </div>
        );
      },
    },
  ];

  const ruleColumns: Column<Data["rules"][number]>[] = [
    {
      key: "name",
      header: "Rule",
      cell: (r) => (
        <div className="min-w-[180px]">
          <p className="font-semibold text-ink">{r.name}</p>
          {r.description && <p className="line-clamp-1 max-w-xs text-[12px] text-muted">{r.description}</p>}
        </div>
      ),
    },
    {
      key: "conditions",
      header: "Applies when",
      cell: (r) => {
        const conds = [
          r.brand ? `Brand: ${r.brand.name}` : null,
          r.lensType ? `Type: ${LENS_TYPE_LABELS[r.lensType]}` : null,
          r.lensOption ? `Option: ${r.lensOption.name}` : null,
          r.minAbsSph !== null ? `|SPH| ≥ ${r.minAbsSph.toFixed(2)}` : null,
          r.minAbsCyl !== null ? `|CYL| ≥ ${r.minAbsCyl.toFixed(2)}` : null,
        ].filter(Boolean);
        return conds.length ? (
          <div className="flex max-w-xs flex-wrap gap-1">
            {conds.map((c) => (
              <Badge key={c} tone="neutral">
                {c}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="text-[13px] text-muted">Every order line</span>
        );
      },
    },
    {
      key: "adjustment",
      header: "Adjustment",
      align: "right",
      cell: (r) => (
        <span className="whitespace-nowrap font-medium tabular-nums">
          {r.adjustmentType === "PERCENT" ? `${r.adjustmentValue > 0 ? "+" : r.adjustmentValue < 0 ? "−" : ""}${Math.abs(r.adjustmentValue)}%` : r.adjustmentValue === 0 ? "—" : signedINR(r.adjustmentValue)}
        </span>
      ),
    },
    { key: "quote", header: "Confirmation", cell: (r) => (r.requiresQuote ? <Badge tone="warning">Team confirms price</Badge> : <span className="text-muted">—</span>) },
    { key: "priority", header: "Priority", align: "right", cell: (r) => r.priority },
    { key: "status", header: "Status", cell: (r) => (r.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="warning">Inactive</Badge>) },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (r) => (
        <div className="flex justify-end gap-1">
          <PricingRuleDialog
            action={savePricingRule.bind(null, r.id)}
            brands={brandChoices}
            lensTypes={lensTypeChoices}
            lensOptions={optionChoices}
            rule={{
              id: r.id,
              name: r.name,
              description: r.description ?? "",
              isActive: r.isActive,
              priority: r.priority,
              brandId: r.brandId,
              lensType: r.lensType,
              lensOptionId: r.lensOptionId,
              minAbsSph: r.minAbsSph,
              minAbsCyl: r.minAbsCyl,
              adjustmentType: r.adjustmentType,
              adjustmentValue: r.adjustmentValue,
              requiresQuote: r.requiresQuote,
            }}
          />
          <ActionButton size="icon-sm" variant="ghost" action={setPricingRuleActive.bind(null, r.id, !r.isActive)} aria-label={r.isActive ? `Deactivate ${r.name}` : `Activate ${r.name}`} title={r.isActive ? "Deactivate" : "Activate"}>
            {r.isActive ? <PowerOff /> : <Power />}
          </ActionButton>
          <ActionButton
            size="icon-sm"
            variant="ghost"
            aria-label={`Delete ${r.name}`}
            title="Delete"
            action={deletePricingRule.bind(null, r.id)}
            confirm={{ title: `Delete rule “${r.name}”?`, description: "Prices of existing orders are not affected. New carts are priced without this rule.", confirmLabel: "Delete rule", destructive: true }}
          >
            <Trash2 className="text-danger" />
          </ActionButton>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Lens Configurations" description="Lens index and coating options, automatic pricing rules, and a live price calculator." />

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink">Lens options</h2>
            <p className="text-[13px] text-muted">Offered per product on the product page. Surcharges can be overridden per product.</p>
          </div>
          <LensOptionDialog action={saveLensOption.bind(null, null)} />
        </div>
        <DataTable columns={optionColumns} rows={options} rowKey={(o) => o.id} empty="No lens options yet." />
      </section>

      <section className="mt-10 space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink">Pricing rules</h2>
            <p className="text-[13px] text-muted">Applied automatically on top of the product and option price, on the server, for every cart and order.</p>
          </div>
          <PricingRuleDialog action={savePricingRule.bind(null, null)} brands={brandChoices} lensTypes={lensTypeChoices} lensOptions={optionChoices} />
        </div>
        <DataTable columns={ruleColumns} rows={rules} rowKey={(r) => r.id} empty="No pricing rules yet." />
      </section>

      <Card className="mt-10">
        <CardHeader title="Price preview" description="Runs the checkout pricing engine against current products, options and active rules." />
        <PricePreview products={previewProducts} action={runPricePreview} />
      </Card>
    </>
  );
}
