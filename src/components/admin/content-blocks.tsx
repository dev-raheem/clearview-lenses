"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from "lucide-react";
import { ActionButton, ImageUploader, SubmitButton, useFormAction } from "@/components/admin/client";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FieldError, FieldHint, Input, Label, NativeSelect, Textarea } from "@/components/ui/form";
import type { ActionResult } from "@/lib/actions/result";
import type { ContentData, ContentKey } from "@/lib/services/content";

type FormActionFn = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;
type Keyed<T> = { id: string; value: T };
type CategoryOption = { slug: string; name: string; isActive: boolean };

const keyed = <T,>(items: T[]): Keyed<T>[] => items.map((value, i) => ({ id: `i${i}`, value }));
const newId = () => `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const BlockCtx = React.createContext<{ scope: string; err: (path: string) => string | undefined }>({ scope: "", err: () => undefined });

function TextField({
  label,
  path,
  value,
  onChange,
  max,
  multiline,
  hint,
  placeholder,
  className,
}: {
  label: string;
  path: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
  multiline?: boolean;
  hint?: string;
  placeholder?: string;
  className?: string;
}) {
  const { scope, err } = React.useContext(BlockCtx);
  return (
    <Field label={label} name={`${scope}-${path}`} error={err(path)} hint={hint ?? `${value.length}/${max}`} className={className}>
      {(p) =>
        multiline ? (
          <Textarea {...p} name={undefined} value={value} onChange={(e) => onChange(e.target.value)} maxLength={max} rows={2} placeholder={placeholder} />
        ) : (
          <Input {...p} name={undefined} value={value} onChange={(e) => onChange(e.target.value)} maxLength={max} placeholder={placeholder} />
        )
      }
    </Field>
  );
}

/** Ordered list with add / remove / reorder controls. */
function ListEditor<T>({
  label,
  items,
  onChange,
  max,
  create,
  addLabel,
  render,
  hint,
  canAdd = true,
}: {
  label: string;
  items: Keyed<T>[];
  onChange: (items: Keyed<T>[]) => void;
  max: number;
  create: () => T;
  addLabel: string;
  render: (value: T, index: number, update: (v: T) => void) => React.ReactNode;
  hint?: string;
  canAdd?: boolean;
}) {
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    onChange(next);
  };
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <Label className="mb-0">{label}</Label>
        <span className="text-[12px] text-muted">
          {items.length}/{max}
        </span>
      </div>
      <div className="space-y-3">
        {items.map((item, i) => (
          <div key={item.id} className="flex gap-2 rounded-[var(--radius-md)] border border-line bg-cream/40 p-3">
            <div className="min-w-0 flex-1">{render(item.value, i, (v) => onChange(items.map((x) => (x.id === item.id ? { ...x, value: v } : x))))}</div>
            <div className="flex shrink-0 flex-col gap-1">
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label="Move up">
                <ArrowUp />
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => move(i, i + 1)} disabled={i === items.length - 1} aria-label="Move down">
                <ArrowDown />
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" className="text-danger" onClick={() => onChange(items.filter((x) => x.id !== item.id))} aria-label="Remove">
                <Trash2 />
              </Button>
            </div>
          </div>
        ))}
      </div>
      {canAdd && items.length < max && (
        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => onChange([...items, { id: newId(), value: create() }])}>
          <Plus /> {addLabel}
        </Button>
      )}
      <FieldHint>{hint}</FieldHint>
    </div>
  );
}

function StringList({ label, path, items, onChange, max, itemMax, addLabel, placeholder }: { label: string; path: string; items: Keyed<string>[]; onChange: (v: Keyed<string>[]) => void; max: number; itemMax: number; addLabel: string; placeholder?: string }) {
  const { err } = React.useContext(BlockCtx);
  return (
    <ListEditor
      label={label}
      items={items}
      onChange={onChange}
      max={max}
      create={() => ""}
      addLabel={addLabel}
      render={(value, i, update) => (
        <>
          <Input value={value} onChange={(e) => update(e.target.value)} maxLength={itemMax} placeholder={placeholder} aria-label={`${label} ${i + 1}`} aria-invalid={err(`${path}.${i}`) ? true : undefined} />
          <FieldError>{err(`${path}.${i}`)}</FieldError>
        </>
      )}
    />
  );
}

// ───────────── Block editors ─────────────

function AnnouncementEditor({ initial }: { initial: ContentData<"announcement"> }) {
  const [items, setItems] = React.useState(keyed(initial.items));
  const [showTrackOrder, setTrack] = React.useState(initial.showTrackOrder);
  const [showHelp, setHelp] = React.useState(initial.showHelp);
  const data: ContentData<"announcement"> = { items: items.map((i) => i.value), showTrackOrder, showHelp };
  return (
    <>
      <input type="hidden" name="data" value={JSON.stringify(data)} />
      <StringList label="Rotating messages" path="items" items={items} onChange={setItems} max={6} itemMax={60} addLabel="Add message" placeholder="e.g. Fast local delivery" />
      <div className="flex flex-wrap gap-6">
        <Checkbox checked={showTrackOrder} onChange={(e) => setTrack(e.target.checked)} label="Show “Track order” link" />
        <Checkbox checked={showHelp} onChange={(e) => setHelp(e.target.checked)} label="Show “Help” link" />
      </div>
    </>
  );
}

function HeroEditor({ initial }: { initial: ContentData<"hero"> }) {
  const [d, setD] = React.useState(initial);
  const [points, setPoints] = React.useState(keyed(initial.trustPoints));
  const set = (k: keyof ContentData<"hero">) => (v: string) => setD((x) => ({ ...x, [k]: v }));
  const data: ContentData<"hero"> = { ...d, trustPoints: points.map((p) => p.value) };
  return (
    <>
      <input type="hidden" name="data" value={JSON.stringify(data)} />
      <TextField label="Eyebrow" path="eyebrow" value={d.eyebrow} onChange={set("eyebrow")} max={80} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Headline – line 1" path="titleLine1" value={d.titleLine1} onChange={set("titleLine1")} max={60} />
        <TextField label="Headline – line 2 (gold)" path="titleLine2" value={d.titleLine2} onChange={set("titleLine2")} max={60} />
      </div>
      <TextField label="Subtitle" path="subtitle" value={d.subtitle} onChange={set("subtitle")} max={200} multiline />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Primary button label" path="primaryCtaLabel" value={d.primaryCtaLabel} onChange={set("primaryCtaLabel")} max={40} />
        <TextField label="Primary button link" path="primaryCtaHref" value={d.primaryCtaHref} onChange={set("primaryCtaHref")} max={200} hint="A site path like /lenses or an https:// URL" />
        <TextField label="Secondary button label" path="secondaryCtaLabel" value={d.secondaryCtaLabel} onChange={set("secondaryCtaLabel")} max={40} />
        <TextField label="Secondary button link" path="secondaryCtaHref" value={d.secondaryCtaHref} onChange={set("secondaryCtaHref")} max={200} hint="A site path like /upload-prescription" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Hero image</Label>
          <ImageUploader name="img:imageUrl" initial={d.imageUrl ? [d.imageUrl] : []} multiple={false} scope="content" />
        </div>
        <TextField label="Image description (alt text)" path="imageAlt" value={d.imageAlt} onChange={set("imageAlt")} max={160} hint="Describe the image for screen readers and SEO" multiline />
      </div>
      <StringList label="Trust points" path="trustPoints" items={points} onChange={setPoints} max={4} itemMax={50} addLabel="Add trust point" placeholder="Only claims you can actually fulfil" />
    </>
  );
}

function BrandCardsEditor({ initial }: { initial: ContentData<"brandCards"> }) {
  type Card = ContentData<"brandCards">["cards"][number];
  const [title, setTitle] = React.useState(initial.title);
  const [subtitle, setSubtitle] = React.useState(initial.subtitle);
  const [cards, setCards] = React.useState(keyed(initial.cards));
  const data: ContentData<"brandCards"> = { title, subtitle, cards: cards.map((c) => c.value) };
  return (
    <>
      <input type="hidden" name="data" value={JSON.stringify(data)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Section title" path="title" value={title} onChange={setTitle} max={80} />
        <TextField label="Section subtitle" path="subtitle" value={subtitle} onChange={setSubtitle} max={200} />
      </div>
      <ListEditor<Card>
        label="Brand cards"
        items={cards}
        onChange={setCards}
        max={4}
        addLabel="Add card"
        create={() => ({ title: "", eyebrow: "", line1: "", line2: "", imageUrl: "", href: "" })}
        hint="Three cards fit best on the homepage."
        render={(c, i, update) => {
          const id = cards[i]?.id ?? String(i);
          return (
            <div className="grid gap-3 sm:grid-cols-[auto_1fr]">
              <div>
                <Label>Image</Label>
                <ImageUploader key={id} name={`img:cards.${i}.imageUrl`} initial={c.imageUrl ? [c.imageUrl] : []} multiple={false} scope="content" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="Title" path={`cards.${i}.title`} value={c.title} onChange={(v) => update({ ...c, title: v })} max={40} />
                <TextField label="Eyebrow" path={`cards.${i}.eyebrow`} value={c.eyebrow} onChange={(v) => update({ ...c, eyebrow: v })} max={60} />
                <TextField label="Line 1" path={`cards.${i}.line1`} value={c.line1} onChange={(v) => update({ ...c, line1: v })} max={80} />
                <TextField label="Line 2" path={`cards.${i}.line2`} value={c.line2} onChange={(v) => update({ ...c, line2: v })} max={80} />
                <TextField label="Link" path={`cards.${i}.href`} value={c.href} onChange={(v) => update({ ...c, href: v })} max={200} hint="e.g. /brands/zeiss" className="sm:col-span-2" />
              </div>
            </div>
          );
        }}
      />
    </>
  );
}

function TitleSubtitleEditor({ initial }: { initial: ContentData<"lensFinder"> }) {
  const [d, setD] = React.useState(initial);
  return (
    <>
      <input type="hidden" name="data" value={JSON.stringify(d)} />
      <TextField label="Title" path="title" value={d.title} onChange={(v) => setD({ ...d, title: v })} max={80} />
      <TextField label="Subtitle" path="subtitle" value={d.subtitle} onChange={(v) => setD({ ...d, subtitle: v })} max={200} multiline />
    </>
  );
}

function StepsEditor({ initial, listKey, itemLabel }: { initial: { title: string; subtitle: string } & Record<string, unknown>; listKey: "steps" | "features"; itemLabel: string }) {
  type Item = { title: string; description: string };
  const [title, setTitle] = React.useState(initial.title);
  const [subtitle, setSubtitle] = React.useState(initial.subtitle);
  const [items, setItems] = React.useState(keyed((initial[listKey] as Item[]) ?? []));
  const data = { title, subtitle, [listKey]: items.map((i) => i.value) };
  return (
    <>
      <input type="hidden" name="data" value={JSON.stringify(data)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Section title" path="title" value={title} onChange={setTitle} max={80} />
        <TextField label="Section subtitle" path="subtitle" value={subtitle} onChange={setSubtitle} max={200} />
      </div>
      <ListEditor<Item>
        label={`${itemLabel}s`}
        items={items}
        onChange={setItems}
        max={6}
        addLabel={`Add ${itemLabel.toLowerCase()}`}
        create={() => ({ title: "", description: "" })}
        render={(it, i, update) => (
          <div className="grid gap-3">
            <TextField label={`${itemLabel} ${i + 1} title`} path={`${listKey}.${i}.title`} value={it.title} onChange={(v) => update({ ...it, title: v })} max={60} />
            <TextField label="Description" path={`${listKey}.${i}.description`} value={it.description} onChange={(v) => update({ ...it, description: v })} max={200} multiline />
          </div>
        )}
      />
    </>
  );
}

function CategoriesEditor({ initial, categories }: { initial: ContentData<"categories">; categories: CategoryOption[] }) {
  const [title, setTitle] = React.useState(initial.title);
  const [subtitle, setSubtitle] = React.useState(initial.subtitle);
  const [slugs, setSlugs] = React.useState(keyed(initial.categorySlugs));
  const [pick, setPick] = React.useState("");
  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  const available = categories.filter((c) => !slugs.some((s) => s.value === c.slug));
  const data: ContentData<"categories"> = { title, subtitle, categorySlugs: slugs.map((s) => s.value) };
  return (
    <>
      <input type="hidden" name="data" value={JSON.stringify(data)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Section title" path="title" value={title} onChange={setTitle} max={80} />
        <TextField label="Section subtitle" path="subtitle" value={subtitle} onChange={setSubtitle} max={200} />
      </div>
      <ListEditor<string>
        label="Categories shown (in order)"
        items={slugs}
        onChange={setSlugs}
        max={8}
        addLabel="Add"
        canAdd={false}
        create={() => ""}
        render={(slug) => {
          const c = bySlug.get(slug);
          return (
            <div className="flex min-h-8 flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold text-ink">{c?.name ?? slug}</span>
              <span className="font-mono text-[12px] text-muted">/{slug}</span>
              {!c && <span className="text-[12px] text-danger">Category not found – it will be skipped</span>}
              {c && !c.isActive && <span className="text-[12px] text-warning">Inactive – hidden on the storefront</span>}
            </div>
          );
        }}
      />
      {slugs.length < 8 && available.length > 0 && (
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <NativeSelect value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Category to add">
              <option value="">Choose a category to add…</option>
              {available.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                  {c.isActive ? "" : " (inactive)"}
                </option>
              ))}
            </NativeSelect>
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={!pick}
            onClick={() => {
              setSlugs((s) => [...s.filter((x) => x.value !== ""), { id: newId(), value: pick }]);
              setPick("");
            }}
          >
            <Plus /> Add category
          </Button>
        </div>
      )}
    </>
  );
}

/** Editor for one homepage section. State lives in the client; the server validates with the section's schema. */
export function ContentBlockEditor({
  blockKey,
  initial,
  customized,
  saveAction,
  resetAction,
  categories = [],
}: {
  blockKey: ContentKey;
  initial: unknown;
  customized: boolean;
  saveAction: FormActionFn;
  resetAction: () => Promise<ActionResult>;
  categories?: CategoryOption[];
}) {
  const { formAction, fieldError } = useFormAction(saveAction);
  const ctx = React.useMemo(() => ({ scope: blockKey, err: fieldError }), [blockKey, fieldError]);

  let body: React.ReactNode;
  switch (blockKey) {
    case "announcement":
      body = <AnnouncementEditor initial={initial as ContentData<"announcement">} />;
      break;
    case "hero":
      body = <HeroEditor initial={initial as ContentData<"hero">} />;
      break;
    case "brandCards":
      body = <BrandCardsEditor initial={initial as ContentData<"brandCards">} />;
      break;
    case "lensFinder":
      body = <TitleSubtitleEditor initial={initial as ContentData<"lensFinder">} />;
      break;
    case "howItWorks":
      body = <StepsEditor initial={initial as ContentData<"howItWorks">} listKey="steps" itemLabel="Step" />;
      break;
    case "whyChooseUs":
      body = <StepsEditor initial={initial as ContentData<"whyChooseUs">} listKey="features" itemLabel="Feature" />;
      break;
    case "categories":
      body = <CategoriesEditor initial={initial as ContentData<"categories">} categories={categories} />;
      break;
  }

  return (
    <BlockCtx.Provider value={ctx}>
      <form action={formAction} className="space-y-5">
        {body}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
          {customized && (
            <ActionButton
              action={resetAction}
              variant="ghost"
              size="sm"
              confirm={{ title: "Reset this section?", description: "Your changes to this section are removed and the default content is shown again.", confirmLabel: "Reset", destructive: true }}
            >
              <RotateCcw /> Reset to default
            </ActionButton>
          )}
          <SubmitButton>Save section</SubmitButton>
        </div>
      </form>
    </BlockCtx.Provider>
  );
}
