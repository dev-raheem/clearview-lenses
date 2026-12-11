"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Bookmark, Check, FileText, Info, MessageCircle, Minus, Plus, ShieldCheck, ShoppingBag, Upload, Zap } from "lucide-react";
import { calculateUnitPrice, ConfigurationError, type PricingProduct, type PricingRuleInput, type PrescriptionPowers } from "@/lib/pricing/engine";
import { formatINR } from "@/lib/money";
import { cn, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { FormAlert } from "@/components/ui/form";
import { PrescriptionForm, type PrescriptionDefaults } from "@/components/shared/prescription-form";
import { addToCartAction } from "@/lib/actions/cart";
import { saveConfigurationAction } from "@/lib/actions/finder";
import { EnquiryForm } from "./enquiry-form";

export type ConfiguratorOption = { lensOptionId: string; kind: "INDEX" | "COATING"; code: string; name: string; description: string | null; delta: number; isDefault: boolean };
export type SavedRx = { id: string; reference: string; status: string; label: string; createdAt: string; powers: PrescriptionPowers };

type Props = {
  product: { id: string; name: string; slug: string; outOfStock: boolean; requiresPrescription: boolean };
  pricing: PricingProduct;
  options: ConfiguratorOption[];
  rules: PricingRuleInput[];
  initial: { indexOptionId: string | null; coatingOptionId: string | null };
  user: { signedIn: boolean; defaults?: PrescriptionDefaults };
  savedPrescriptions: SavedRx[];
  whatsappUrl: string | null;
};

type RxChoice = { mode: "later" } | { mode: "saved"; id: string };

function OptionCard({ option, selected, onSelect, base, name }: { option: ConfiguratorOption; selected: boolean; onSelect: () => void; base: number; name: string }) {
  const diff = option.delta - base;
  return (
    <label
      className={cn(
        "relative flex cursor-pointer flex-col rounded-[var(--radius-md)] border bg-white p-3.5 transition",
        selected ? "border-ink shadow-[0_0_0_1px_var(--color-ink)]" : "border-line hover:border-line-strong",
      )}
    >
      <input type="radio" name={name} className="sr-only" checked={selected} onChange={onSelect} />
      <span className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold text-ink">{option.name}</span>
        {selected && (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-ink text-gold">
            <Check className="size-3" />
          </span>
        )}
      </span>
      {option.description && <span className="mt-1 text-xs leading-snug text-muted">{option.description}</span>}
      <span className={cn("mt-2 text-xs font-semibold", diff > 0 ? "text-ink-3" : "text-success")}>{diff === 0 ? "Included" : diff > 0 ? `+ ${formatINR(diff)}` : `− ${formatINR(-diff)}`}</span>
    </label>
  );
}

export function ProductConfigurator({ product, pricing, options, rules, initial, user, savedPrescriptions, whatsappUrl }: Props) {
  const router = useRouter();
  const indexOptions = options.filter((o) => o.kind === "INDEX");
  const coatingOptions = options.filter((o) => o.kind === "COATING");
  const validId = (list: ConfiguratorOption[], id: string | null) => (id && list.some((o) => o.lensOptionId === id) ? id : null);

  const [indexId, setIndexId] = React.useState<string | null>(validId(indexOptions, initial.indexOptionId));
  const [coatingId, setCoatingId] = React.useState<string | null>(validId(coatingOptions, initial.coatingOptionId));
  const [qty, setQty] = React.useState(1);
  const [rx, setRx] = React.useState<RxChoice>({ mode: "later" });
  const [rxDialog, setRxDialog] = React.useState(false);
  const [quoteDialog, setQuoteDialog] = React.useState(false);
  const [pending, setPending] = React.useState<"cart" | "buy" | "save" | null>(null);

  const selectedRx = rx.mode === "saved" ? savedPrescriptions.find((p) => p.id === rx.id) ?? null : null;

  const price = React.useMemo(() => {
    try {
      return calculateUnitPrice(pricing, { indexOptionId: indexId, coatingOptionId: coatingId }, rules, selectedRx?.powers ?? null);
    } catch (e) {
      if (e instanceof ConfigurationError) return null;
      throw e;
    }
  }, [pricing, indexId, coatingId, rules, selectedRx]);

  const effectiveIndex = price?.index?.lensOptionId ?? indexId;
  const effectiveCoating = price?.coating?.lensOptionId ?? coatingId;
  const minDelta = (list: ConfiguratorOption[]) => (list.length ? Math.min(...list.map((o) => o.delta)) : 0);

  // Keep the URL shareable (?index=&coating=) without adding history entries. Keyed on the codes
  // (not the option arrays, which are new objects after every server refresh) and skipped when the
  // URL already matches, so a refresh never replaces the URL while the shopper is navigating away.
  const indexCode = indexOptions.find((o) => o.lensOptionId === effectiveIndex)?.code;
  const coatingCode = coatingOptions.find((o) => o.lensOptionId === effectiveCoating)?.code;
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (indexCode) params.set("index", indexCode);
    if (coatingCode) params.set("coating", coatingCode);
    const qs = params.toString();
    if (qs === window.location.search.replace(/^\?/, "")) return;
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [indexCode, coatingCode]);

  async function add(buyNow: boolean) {
    setPending(buyNow ? "buy" : "cart");
    const result = await addToCartAction({
      productId: product.id,
      indexOptionId: effectiveIndex,
      coatingOptionId: effectiveCoating,
      quantity: qty,
      prescriptionId: rx.mode === "saved" ? rx.id : null,
    });
    setPending(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    if (buyNow) {
      router.push("/checkout");
      return;
    }
    toast.success("Added to cart", {
      description: rx.mode === "later" && product.requiresPrescription ? "You can add your prescription in the cart or after ordering." : undefined,
      action: { label: "View cart", onClick: () => router.push("/cart") },
    });
  }

  async function save() {
    setPending("save");
    const result = await saveConfigurationAction({ productId: product.id, indexOptionId: effectiveIndex, coatingOptionId: effectiveCoating });
    setPending(null);
    if (result.ok) toast.success(result.message ?? "Saved");
    else toast.error(result.error);
  }

  const total = price ? price.unitPrice * qty : 0;
  const needsQuote = !!price?.requiresQuote;

  return (
    <div className="space-y-7">
      {/* Price */}
      <div className="rounded-[var(--radius-lg)] border border-line bg-cream p-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-muted">Price per pair</p>
            <p className="mt-1 flex items-baseline gap-2.5">
              <span className="font-display text-3xl font-extrabold text-ink" data-testid="unit-price">
                {price ? formatINR(price.unitPrice) : "—"}
              </span>
              {price?.compareAtPrice && <s className="text-sm text-muted">{formatINR(price.compareAtPrice)}</s>}
            </p>
          </div>
          {price?.compareAtPrice && <span className="rounded-full bg-gold px-2.5 py-1 text-[11px] font-bold uppercase text-ink">Save {formatINR(price.compareAtPrice - price.unitPrice)}</span>}
        </div>
        {price && price.lines.length > 1 && (
          <dl className="mt-4 space-y-1 border-t border-line pt-3 text-xs text-muted">
            {price.lines.map((l, i) => (
              <div key={`${l.label}-${i}`} className="flex justify-between">
                <dt>{l.label}</dt>
                <dd>{l.amount < 0 ? `− ${formatINR(-l.amount)}` : formatINR(l.amount)}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="mt-3 text-[11.5px] text-muted">Inclusive of taxes. Lenses are made to order for your prescription.</p>
      </div>

      {indexOptions.length > 0 && (
        <fieldset>
          <legend className="mb-3 flex w-full items-center justify-between">
            <span className="font-display text-[15px] font-bold text-ink">1. Lens thickness (index)</span>
            <span className="text-xs text-muted">Higher powers → thinner index</span>
          </legend>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {indexOptions.map((o) => (
              <OptionCard key={o.lensOptionId} name="index" option={o} base={minDelta(indexOptions)} selected={effectiveIndex === o.lensOptionId} onSelect={() => setIndexId(o.lensOptionId)} />
            ))}
          </div>
        </fieldset>
      )}

      {coatingOptions.length > 0 && (
        <fieldset>
          <legend className="mb-3 font-display text-[15px] font-bold text-ink">2. Coating</legend>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {coatingOptions.map((o) => (
              <OptionCard key={o.lensOptionId} name="coating" option={o} base={minDelta(coatingOptions)} selected={effectiveCoating === o.lensOptionId} onSelect={() => setCoatingId(o.lensOptionId)} />
            ))}
          </div>
        </fieldset>
      )}

      {/* Prescription */}
      {product.requiresPrescription && (
        <fieldset>
          <legend className="mb-3 font-display text-[15px] font-bold text-ink">3. Your prescription</legend>
          <div className="space-y-2.5">
            {savedPrescriptions.map((p) => (
              <label
                key={p.id}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border p-3.5 transition",
                  rx.mode === "saved" && rx.id === p.id ? "border-ink shadow-[0_0_0_1px_var(--color-ink)]" : "border-line hover:border-line-strong",
                )}
              >
                <input type="radio" name="rx" checked={rx.mode === "saved" && rx.id === p.id} onChange={() => setRx({ mode: "saved", id: p.id })} className="size-4 accent-[var(--color-ink)]" />
                <FileText className="size-4 text-gold-deep" />
                <span className="flex-1 text-sm">
                  <span className="font-semibold text-ink">{p.label}</span>
                  <span className="block text-xs text-muted">
                    {p.reference} · {formatDate(p.createdAt)} · {p.status.replace(/_/g, " ").toLowerCase()}
                  </span>
                </span>
              </label>
            ))}
            <label className={cn("flex cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border p-3.5 transition", rx.mode === "later" ? "border-ink shadow-[0_0_0_1px_var(--color-ink)]" : "border-line hover:border-line-strong")}>
              <input type="radio" name="rx" checked={rx.mode === "later"} onChange={() => setRx({ mode: "later" })} className="size-4 accent-[var(--color-ink)]" />
              <span className="text-sm">
                <span className="font-semibold text-ink">Add prescription later</span>
                <span className="block text-xs text-muted">Upload it from your cart or order page – we won&apos;t start making your lenses until it&apos;s verified.</span>
              </span>
            </label>
            {user.signedIn ? (
              <Button type="button" variant="outline" className="w-full" onClick={() => setRxDialog(true)}>
                <Upload /> Upload or enter a new prescription
              </Button>
            ) : (
              <p className="rounded-[var(--radius-md)] border border-dashed border-line-strong p-3.5 text-xs text-muted">
                <Link href={`/login?next=/lenses/${product.slug}`} className="font-semibold text-ink underline underline-offset-2">
                  Sign in
                </Link>{" "}
                to upload your prescription now, or add it after ordering.
              </p>
            )}
          </div>
          <p className="mt-3 flex items-start gap-2 text-[11.5px] leading-relaxed text-muted">
            <ShieldCheck className="mt-px size-3.5 shrink-0 text-success" />
            Prescriptions are stored privately and every one is checked by a qualified optician before production. We never interpret prescriptions automatically.
          </p>
        </fieldset>
      )}

      {needsQuote && (
        <FormAlert tone="warning">
          <span className="font-semibold">Price confirmation needed.</span> {price!.quoteReasons.join(". ")}. Our optician will confirm the right lens and price for your prescription.
        </FormAlert>
      )}
      {!price && <FormAlert tone="danger">This combination is not available. Please choose another option.</FormAlert>}

      {/* Quantity + actions */}
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-ink-3" id="qty-label">
            Pairs
          </span>
          <div className="flex h-11 items-center rounded-full border border-line" role="group" aria-labelledby="qty-label">
            <button type="button" className="flex size-11 items-center justify-center text-ink disabled:opacity-30" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease quantity">
              <Minus className="size-4" />
            </button>
            <span className="w-8 text-center text-sm font-semibold tabular-nums" aria-live="polite">
              {qty}
            </span>
            <button type="button" className="flex size-11 items-center justify-center text-ink disabled:opacity-30" onClick={() => setQty((q) => Math.min(10, q + 1))} disabled={qty >= 10} aria-label="Increase quantity">
              <Plus className="size-4" />
            </button>
          </div>
          {price && qty > 1 && <span className="text-sm text-muted">Total {formatINR(total)}</span>}
        </div>

        {product.outOfStock ? (
          <FormAlert tone="warning">This lens is currently out of stock. Contact us for availability.</FormAlert>
        ) : needsQuote ? (
          <Button type="button" variant="gold" size="lg" className="w-full" onClick={() => setQuoteDialog(true)}>
            Request a price confirmation
          </Button>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Button type="button" size="lg" onClick={() => add(false)} loading={pending === "cart"} disabled={!price || pending !== null} data-testid="add-to-cart">
              <ShoppingBag /> Add to cart
            </Button>
            <Button type="button" variant="gold" size="lg" onClick={() => add(true)} loading={pending === "buy"} disabled={!price || pending !== null}>
              <Zap /> Buy now
            </Button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
          {user.signedIn && (
            <button type="button" onClick={save} disabled={pending !== null} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-3 hover:text-ink disabled:opacity-50">
              <Bookmark className="size-4" /> {pending === "save" ? "Saving…" : "Save configuration"}
            </button>
          )}
          {whatsappUrl && (
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#128C7E] hover:underline">
              <MessageCircle className="size-4" /> Ask on WhatsApp
            </a>
          )}
          <button type="button" onClick={() => setQuoteDialog(true)} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-3 hover:text-ink">
            <Info className="size-4" /> Request a callback
          </button>
        </div>
      </div>

      <Dialog open={rxDialog} onOpenChange={setRxDialog}>
        <DialogContent title="Add your prescription" description="Upload a clear photo/PDF or type in your power. An optician verifies it before production." className="max-w-2xl">
          <PrescriptionForm
            defaults={user.defaults}
            submitLabel="Save & use this prescription"
            onSaved={(saved) => {
              setRxDialog(false);
              // Selected right away; it shows in the list once the server re-renders (router.refresh).
              setRx({ mode: "saved", id: saved.id });
              toast.success("Prescription saved");
              router.refresh();
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={quoteDialog} onOpenChange={setQuoteDialog}>
        <DialogContent title={needsQuote ? "Request a price confirmation" : "Request a callback"} description="Leave your number and our lens expert will call you.">
          <EnquiryForm
            type={needsQuote ? "QUOTE" : "CALLBACK"}
            defaults={{ name: user.defaults?.customerName, phone: user.defaults?.phone, email: user.defaults?.email }}
            hidden={{
              productId: product.id,
              ...(effectiveIndex ? { indexOptionId: effectiveIndex } : {}),
              ...(effectiveCoating ? { coatingOptionId: effectiveCoating } : {}),
              ...(rx.mode === "saved" ? { prescriptionId: rx.id } : {}),
            }}
            onDone={() => setQuoteDialog(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
