"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Bookmark, Check, FileText, Glasses, Headset, Monitor, RotateCcw, ScanEye, ShoppingBag, Sparkles, Sun, BookOpen, Clock, Upload } from "lucide-react";
import { cn, formatDate, imageFit } from "@/lib/utils";
import { formatINR } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form";
import { PrescriptionForm, type PrescriptionDefaults } from "@/components/shared/prescription-form";
import { FINDER_BUDGET, FINDER_POWER, FINDER_USAGE, type FinderAnswers, type Recommendation } from "@/lib/finder/recommend";
import { recommendLensesAction, saveConfigurationAction } from "@/lib/actions/finder";
import { addToCartAction } from "@/lib/actions/cart";
import { EnquiryForm } from "./enquiry-form";

type LensTypeChoice = FinderAnswers["lensType"] | "NOT_SURE";
type Draft = { lensType: LensTypeChoice | null; usage: FinderAnswers["usage"]; power: FinderAnswers["power"] | null; brand: string; budget: FinderAnswers["budget"] | null };
type RxState = { mode: "later" } | { mode: "saved"; id: string; label: string } | { mode: "new" };
type Saved = { id: string; reference: string; label: string; createdAt: string };

const STEPS = ["Lens type", "Daily use", "Your power", "Brand & budget", "Prescription"];

const TYPE_CHOICES: { value: LensTypeChoice; title: string; text: string; icon: typeof Glasses }[] = [
  { value: "SINGLE_VISION", title: "Single vision", text: "One power – for distance or for reading", icon: Glasses },
  { value: "PROGRESSIVE", title: "Progressive", text: "Distance, computer & reading in one lens", icon: ScanEye },
  { value: "OFFICE_DIGITAL", title: "Office / digital", text: "Relaxed vision for screens and desk work", icon: Monitor },
  { value: "NOT_SURE", title: "Not sure", text: "Talk to a lens expert – we'll call you", icon: Headset },
];
const USAGE_ICONS = { screens: Monitor, outdoor: Sun, reading: BookOpen, general: Clock };

function ChoiceCard({ selected, onClick, title, text, icon: Icon, multi }: { selected: boolean; onClick: () => void; title: string; text?: string; icon?: typeof Glasses; multi?: boolean }) {
  return (
    <button
      type="button"
      role={multi ? "checkbox" : "radio"}
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        "group relative flex w-full items-start gap-4 rounded-[var(--radius-lg)] border bg-white p-5 text-left transition",
        selected ? "border-ink shadow-[0_0_0_1px_var(--color-ink)]" : "border-line hover:border-line-strong hover:shadow-soft",
      )}
    >
      {Icon && (
        <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-full border transition", selected ? "border-ink bg-ink text-gold" : "border-line text-gold-deep")}>
          <Icon className="size-5" />
        </span>
      )}
      <span className="flex-1">
        <span className="block font-display font-bold text-ink">{title}</span>
        {text && <span className="mt-0.5 block text-[13px] leading-snug text-muted">{text}</span>}
      </span>
      <span className={cn("mt-1 flex size-5 shrink-0 items-center justify-center border transition", multi ? "rounded" : "rounded-full", selected ? "border-ink bg-ink text-gold" : "border-line-strong")}>
        {selected && <Check className="size-3" />}
      </span>
    </button>
  );
}

export function LensFinder({
  initialType,
  brands,
  user,
  savedPrescriptions,
}: {
  initialType: LensTypeChoice | null;
  brands: { slug: string; name: string }[];
  user: { signedIn: boolean; defaults?: PrescriptionDefaults };
  savedPrescriptions: Saved[];
}) {
  const router = useRouter();
  const [step, setStep] = React.useState(initialType && initialType !== "NOT_SURE" ? 1 : 0);
  const [draft, setDraft] = React.useState<Draft>({ lensType: initialType, usage: [], power: null, brand: "any", budget: null });
  const [rx, setRx] = React.useState<RxState>({ mode: "later" });
  const [newRxId, setNewRxId] = React.useState<string | null>(null);
  const [results, setResults] = React.useState<Recommendation[] | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const topRef = React.useRef<HTMLDivElement>(null);

  const notSure = draft.lensType === "NOT_SURE";

  function go(n: number) {
    setStep(n);
    setError(null);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const canNext = [
    !!draft.lensType && !notSure,
    draft.usage.length > 0,
    !!draft.power,
    !!draft.budget,
    rx.mode !== "new" || !!newRxId,
  ][step];

  async function finish() {
    if (!draft.lensType || notSure || !draft.power || !draft.budget) return;
    setLoading(true);
    setError(null);
    const res = await recommendLensesAction({ lensType: draft.lensType, usage: draft.usage, power: draft.power, brand: draft.brand, budget: draft.budget });
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setResults(res.data ?? []);
    go(5);
  }

  const prescriptionId = rx.mode === "saved" ? rx.id : rx.mode === "new" ? newRxId : null;

  async function addToCart(r: Recommendation, buyNow = false) {
    setBusy(`${buyNow ? "buy" : "cart"}-${r.productId}`);
    const res = await addToCartAction({ productId: r.productId, indexOptionId: r.indexOptionId, coatingOptionId: r.coatingOptionId, quantity: 1, prescriptionId });
    setBusy(null);
    if (!res.ok) return void toast.error(res.error);
    if (buyNow) return router.push("/checkout");
    toast.success("Added to cart", { action: { label: "View cart", onClick: () => router.push("/cart") } });
  }

  async function save(r: Recommendation) {
    setBusy(`save-${r.productId}`);
    const res = await saveConfigurationAction({ productId: r.productId, indexOptionId: r.indexOptionId, coatingOptionId: r.coatingOptionId });
    setBusy(null);
    if (res.ok) toast.success(res.message ?? "Saved");
    else toast.error(res.error);
  }

  function reset() {
    setDraft({ lensType: null, usage: [], power: null, brand: "any", budget: null });
    setRx({ mode: "later" });
    setResults(null);
    go(0);
  }

  const detailHref = (r: Recommendation) => {
    const p = new URLSearchParams();
    if (r.indexCode) p.set("index", r.indexCode);
    if (r.coatingCode) p.set("coating", r.coatingCode);
    return `/lenses/${r.slug}?${p.toString()}`;
  };

  return (
    <div ref={topRef} className="scroll-mt-28">
      {/* Progress */}
      <ol className="mb-8 grid grid-cols-5 gap-2" aria-label="Lens finder progress">
        {STEPS.map((label, i) => {
          const done = step > i;
          const current = step === i;
          return (
            <li key={label} className="min-w-0">
              <div className={cn("h-1 rounded-full transition", done || current ? "bg-gold" : "bg-line")} />
              <p className={cn("mt-2 truncate text-[11px] font-semibold uppercase tracking-[0.12em]", current ? "text-ink" : done ? "text-gold-deep" : "text-muted")} aria-current={current ? "step" : undefined}>
                <span className="sm:hidden">{i + 1}</span>
                <span className="hidden sm:inline">
                  {i + 1}. {label}
                </span>
              </p>
            </li>
          );
        })}
      </ol>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }}>
          {step === 0 && (
            <section aria-labelledby="q1">
              <h2 id="q1" className="text-2xl font-bold">What do you need your lenses for?</h2>
              <p className="mt-1 text-sm text-muted">Check your prescription: an “ADD” value usually means progressive or office lenses.</p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-labelledby="q1">
                {TYPE_CHOICES.map((c) => (
                  <ChoiceCard key={c.value} selected={draft.lensType === c.value} onClick={() => setDraft((d) => ({ ...d, lensType: c.value }))} title={c.title} text={c.text} icon={c.icon} />
                ))}
              </div>
              {notSure && (
                <div className="mt-6 rounded-[var(--radius-xl)] border border-line bg-cream p-6">
                  <p className="font-display text-lg font-bold">Get expert help</p>
                  <p className="mb-5 mt-1 text-sm text-muted">Leave your number – a lens expert will call you to understand your needs and recommend the right lens.</p>
                  <EnquiryForm type="CALLBACK" defaults={{ name: user.defaults?.customerName, phone: user.defaults?.phone, email: user.defaults?.email }} hidden={{ finder: JSON.stringify({ step: "lens-type", choice: "not-sure" }) }} />
                </div>
              )}
            </section>
          )}

          {step === 1 && (
            <section aria-labelledby="q2">
              <h2 id="q2" className="text-2xl font-bold">How will you use them most?</h2>
              <p className="mt-1 text-sm text-muted">Choose all that apply.</p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {(Object.keys(FINDER_USAGE) as (keyof typeof FINDER_USAGE)[]).map((k) => (
                  <ChoiceCard
                    key={k}
                    multi
                    selected={draft.usage.includes(k)}
                    onClick={() => setDraft((d) => ({ ...d, usage: d.usage.includes(k) ? d.usage.filter((u) => u !== k) : [...d.usage, k] }))}
                    title={FINDER_USAGE[k]}
                    icon={USAGE_ICONS[k]}
                  />
                ))}
              </div>
            </section>
          )}

          {step === 2 && (
            <section aria-labelledby="q3">
              <h2 id="q3" className="text-2xl font-bold">How strong is your power?</h2>
              <p className="mt-1 text-sm text-muted">Look at the highest SPH or CYL value on your prescription (ignore the + or − sign). This only helps us suggest a lens thickness – an optician verifies your actual prescription.</p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-labelledby="q3">
                {(Object.keys(FINDER_POWER) as (keyof typeof FINDER_POWER)[]).map((k) => (
                  <ChoiceCard key={k} selected={draft.power === k} onClick={() => setDraft((d) => ({ ...d, power: k }))} title={FINDER_POWER[k]} />
                ))}
              </div>
            </section>
          )}

          {step === 3 && (
            <section aria-labelledby="q4" className="space-y-8">
              <div>
                <h2 id="q4" className="text-2xl font-bold">Any brand preference?</h2>
                <div className="mt-5 flex flex-wrap gap-2" role="radiogroup" aria-labelledby="q4">
                  {[{ slug: "any", name: "No preference" }, ...brands].map((b) => (
                    <button
                      key={b.slug}
                      type="button"
                      role="radio"
                      aria-checked={draft.brand === b.slug}
                      onClick={() => setDraft((d) => ({ ...d, brand: b.slug }))}
                      className={cn("rounded-full border px-5 py-2.5 text-sm font-semibold transition", draft.brand === b.slug ? "border-ink bg-ink text-white" : "border-line text-ink-3 hover:border-ink")}
                    >
                      {b.name}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="text-xl font-bold" id="q4b">
                  What&apos;s your budget?
                </h3>
                <div className="mt-5 grid gap-3 sm:grid-cols-3" role="radiogroup" aria-labelledby="q4b">
                  {(Object.keys(FINDER_BUDGET) as (keyof typeof FINDER_BUDGET)[]).map((k) => (
                    <ChoiceCard
                      key={k}
                      selected={draft.budget === k}
                      onClick={() => setDraft((d) => ({ ...d, budget: k }))}
                      title={FINDER_BUDGET[k]}
                      text={k === "value" ? "Great lenses at honest prices" : k === "balanced" ? "The best mix of quality and price" : "Top brands and best coatings"}
                    />
                  ))}
                </div>
              </div>
            </section>
          )}

          {step === 4 && (
            <section aria-labelledby="q5">
              <h2 id="q5" className="text-2xl font-bold">Your prescription</h2>
              <p className="mt-1 text-sm text-muted">Add it now to attach it to your lenses, or add it after ordering. Production starts only after an optician verifies it.</p>
              <div className="mt-6 grid gap-3" role="radiogroup" aria-labelledby="q5">
                {savedPrescriptions.map((p) => (
                  <ChoiceCard key={p.id} selected={rx.mode === "saved" && rx.id === p.id} onClick={() => setRx({ mode: "saved", id: p.id, label: p.label })} title={p.label} text={`${p.reference} · saved ${formatDate(p.createdAt)}`} icon={FileText} />
                ))}
                {user.signedIn ? (
                  <ChoiceCard selected={rx.mode === "new"} onClick={() => setRx({ mode: "new" })} title="Upload or enter a new prescription" text="Photo, PDF, or type in your power" icon={Upload} />
                ) : (
                  <div className="rounded-[var(--radius-lg)] border border-dashed border-line-strong p-5 text-sm text-muted">
                    <Link href="/login?next=/lens-finder" className="font-semibold text-ink underline underline-offset-2">
                      Sign in
                    </Link>{" "}
                    to upload your prescription now. You can also continue and add it after ordering.
                  </div>
                )}
                <ChoiceCard selected={rx.mode === "later"} onClick={() => setRx({ mode: "later" })} title="Add it later" text="Upload from your cart or order page" icon={Clock} />
              </div>
              {rx.mode === "new" && (
                <div className="mt-6 rounded-[var(--radius-xl)] border border-line p-5 sm:p-6">
                  {newRxId ? (
                    <FormAlert tone="success">Prescription saved and will be attached to your lenses.</FormAlert>
                  ) : (
                    <PrescriptionForm
                      defaults={user.defaults}
                      submitLabel="Save prescription"
                      onSaved={(saved) => {
                        setNewRxId(saved.id);
                        toast.success("Prescription saved");
                      }}
                    />
                  )}
                </div>
              )}
            </section>
          )}

          {step === 5 && results && (
            <section aria-labelledby="results">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="eyebrow text-gold-deep">Your recommendation</p>
                  <h2 id="results" className="mt-2 text-2xl font-bold sm:text-3xl">
                    {results.length ? "Lenses we recommend for you" : "No exact match found"}
                  </h2>
                  {prescriptionId && <p className="mt-1 text-sm text-success">Your prescription will be attached when you add a lens to the cart.</p>}
                </div>
                <Button type="button" variant="ghost" onClick={reset}>
                  <RotateCcw /> Start again
                </Button>
              </div>

              {results.length === 0 ? (
                <div className="mt-6 rounded-[var(--radius-xl)] border border-line bg-cream p-6">
                  <p className="text-sm text-muted">We don&apos;t have a lens matching all your answers online right now. Leave your number and our expert will help.</p>
                  <div className="mt-5">
                    <EnquiryForm type="CALLBACK" defaults={{ name: user.defaults?.customerName, phone: user.defaults?.phone, email: user.defaults?.email }} hidden={{ finder: JSON.stringify(draft) }} />
                  </div>
                </div>
              ) : (
                <ul className="mt-6 space-y-4">
                  {results.map((r, i) => (
                    <li key={r.productId} className={cn("grid gap-5 rounded-[var(--radius-xl)] border bg-white p-5 sm:grid-cols-[160px_1fr] sm:p-6", i === 0 ? "border-gold shadow-gold" : "border-line")}>
                      <div className="relative aspect-[4/3] overflow-hidden rounded-[var(--radius-lg)] bg-cream sm:aspect-square">
                        {r.imageUrl && <Image src={r.imageUrl} alt="" fill sizes="160px" className={imageFit(r.imageUrl, "p-3")} />}
                        {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-gold px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-ink">Best match</span>}
                      </div>
                      <div className="flex flex-col">
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-deep">{r.brandName}</p>
                        <h3 className="mt-1 text-lg font-bold">{r.name}</h3>
                        <p className="mt-1 text-sm text-ink-3">{[r.indexName, r.coatingName].filter(Boolean).join(" · ")}</p>
                        <ul className="mt-3 space-y-1">
                          {r.reasons.map((reason) => (
                            <li key={reason} className="flex items-start gap-2 text-[13px] text-muted">
                              <Sparkles className="mt-0.5 size-3.5 shrink-0 text-gold-deep" /> {reason}
                            </li>
                          ))}
                        </ul>
                        <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-t border-line pt-4">
                          <p>
                            <span className="font-display text-2xl font-extrabold">{formatINR(r.unitPrice)}</span>
                            {r.compareAtPrice && <s className="ml-2 text-sm text-muted">{formatINR(r.compareAtPrice)}</s>}
                            <span className="block text-xs text-muted">per pair, incl. taxes</span>
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <Button asChild variant="outline" size="sm">
                              <Link href={detailHref(r)}>Customise</Link>
                            </Button>
                            {user.signedIn && (
                              <Button type="button" variant="ghost" size="sm" onClick={() => save(r)} loading={busy === `save-${r.productId}`} disabled={!!busy}>
                                <Bookmark /> Save
                              </Button>
                            )}
                            <Button type="button" size="sm" onClick={() => addToCart(r)} loading={busy === `cart-${r.productId}`} disabled={!!busy}>
                              <ShoppingBag /> Add to cart
                            </Button>
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-6 text-xs leading-relaxed text-muted">
                Recommendations are based only on your answers and are not medical advice. Your prescription is checked by a qualified optician before any lens is made, and we&apos;ll contact you if a different lens would suit you better.
              </p>
            </section>
          )}
        </motion.div>
      </AnimatePresence>

      {error && (
        <div className="mt-6">
          <FormAlert>{error}</FormAlert>
        </div>
      )}

      {step < 5 && (
        <div className="mt-10 flex items-center justify-between gap-3 border-t border-line pt-6">
          <Button type="button" variant="ghost" onClick={() => go(step - 1)} disabled={step === 0}>
            <ArrowLeft /> Back
          </Button>
          {!(step === 0 && notSure) &&
            (step === 4 ? (
              <Button type="button" variant="gold" size="lg" onClick={finish} loading={loading} disabled={!canNext}>
                See my lenses <ArrowRight />
              </Button>
            ) : (
              <Button type="button" size="lg" onClick={() => go(step + 1)} disabled={!canNext}>
                Next <ArrowRight />
              </Button>
            ))}
        </div>
      )}
    </div>
  );
}
