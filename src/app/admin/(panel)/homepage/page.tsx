import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, ExternalLink, ImageOff, Star } from "lucide-react";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatDateTime, formatDate } from "@/lib/utils";
import { CONTENT_KEYS, listBanners, listFeaturedProducts, loadContentBlocks } from "@/lib/services/admin/content";
import type { ContentKey } from "@/lib/services/content";
import { PageHeader } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/client";
import { ContentBlockEditor } from "@/components/admin/content-blocks";
import { BannerDialog, type BannerFormValues } from "@/components/admin/content-banner-form";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardHeader, EmptyState } from "@/components/ui/misc";
import { createBannerAction, deleteBannerAction, resetContentBlockAction, saveContentBlockAction, setBannerActiveAction, updateBannerAction } from "./actions";

export const metadata: Metadata = { title: "Banners & Homepage" };

const BLOCK_INFO: Record<ContentKey, { title: string; description: string }> = {
  announcement: { title: "Announcement bar", description: "Short rotating messages shown above the header on every page." },
  hero: { title: "Hero", description: "Headline, buttons, image and trust points at the top of the homepage." },
  brandCards: { title: "Brand cards", description: "The “Choose your lens” cards linking to each brand." },
  lensFinder: { title: "Lens finder", description: "Heading for the guided lens finder section." },
  howItWorks: { title: "How it works", description: "The step-by-step ordering process." },
  whyChooseUs: { title: "Why choose us", description: "Reasons to buy. Only list promises the business actually keeps." },
  categories: { title: "Popular categories", description: "Which categories appear on the homepage, and in what order." },
};

/** Banner dates are edited in store time (IST, UTC+05:30). */
function toIstInput(d: Date | null): string {
  if (!d) return "";
  return new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 16);
}

function bannerState(b: { isActive: boolean; startsAt: Date | null; endsAt: Date | null }, now: Date) {
  if (!b.isActive) return { label: "Hidden", tone: "neutral" as const };
  if (b.endsAt && b.endsAt <= now) return { label: "Ended", tone: "neutral" as const };
  if (b.startsAt && b.startsAt > now) return { label: "Scheduled", tone: "info" as const };
  return { label: "Live", tone: "success" as const };
}

export default async function HomepageContentPage() {
  await requireStaff("content:write");
  const [blocks, banners, categories, featured] = await Promise.all([
    loadContentBlocks(),
    listBanners(),
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { slug: true, name: true, isActive: true } }),
    listFeaturedProducts(),
  ]);
  const now = new Date();

  return (
    <>
      <PageHeader
        title="Banners & Homepage"
        description="Edit what customers see on the homepage. Changes go live as soon as you save."
        actions={
          <Button asChild variant="outline">
            <Link href="/" target="_blank" rel="noopener noreferrer">
              <ExternalLink /> View storefront
            </Link>
          </Button>
        }
      />

      <div className="space-y-8">
        <Card>
          <CardHeader title="Promotional banners" description="Shown on the homepage while active and within their schedule." action={<BannerDialog action={createBannerAction} idPrefix="new-banner" />} />
          {banners.length === 0 ? (
            <EmptyState title="No banners yet" description="Add a banner to promote an offer, a new lens range or a seasonal message." className="py-10" />
          ) : (
            <ul className="divide-y divide-line">
              {banners.map((b) => {
                const state = bannerState(b, now);
                const initial: BannerFormValues = {
                  title: b.title,
                  subtitle: b.subtitle,
                  imageUrl: b.imageUrl,
                  linkUrl: b.linkUrl,
                  linkLabel: b.linkLabel,
                  isActive: b.isActive,
                  sortOrder: b.sortOrder,
                  startsAt: toIstInput(b.startsAt),
                  endsAt: toIstInput(b.endsAt),
                };
                return (
                  <li key={b.id} className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-4">
                      <div className="flex h-16 w-28 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-md)] border border-line bg-cream">
                        {b.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={b.imageUrl} alt="" className="size-full object-cover" />
                        ) : (
                          <ImageOff className="size-5 text-muted" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate font-semibold text-ink">{b.title}</p>
                          <Badge tone={state.tone}>{state.label}</Badge>
                        </div>
                        {b.subtitle && <p className="truncate text-sm text-muted">{b.subtitle}</p>}
                        <p className="mt-0.5 text-[12.5px] text-muted">
                          {b.startsAt || b.endsAt ? `${b.startsAt ? formatDateTime(b.startsAt) : "Now"} → ${b.endsAt ? formatDateTime(b.endsAt) : "No end"}` : "Always on"} · Order {b.sortOrder}
                          {b.linkUrl && <> · Links to <span className="font-mono">{b.linkUrl}</span></>}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <BannerDialog action={updateBannerAction.bind(null, b.id)} initial={initial} idPrefix={`banner-${b.id}`} />
                      <ActionButton action={setBannerActiveAction.bind(null, b.id, !b.isActive)} variant="outline" size="sm">
                        {b.isActive ? "Hide" : "Activate"}
                      </ActionButton>
                      <ActionButton
                        action={deleteBannerAction.bind(null, b.id)}
                        variant="ghost"
                        size="sm"
                        className="text-danger"
                        confirm={{ title: "Delete this banner?", description: `“${b.title}” will be removed permanently.`, confirmLabel: "Delete", destructive: true }}
                      >
                        Delete
                      </ActionButton>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <section>
          <h2 className="mb-1 text-lg font-bold text-ink">Homepage sections</h2>
          <p className="mb-4 text-sm text-muted">Each section falls back to its default content until you save your own. Only publish claims the business can actually fulfil.</p>
          <div className="space-y-3">
            {CONTENT_KEYS.map((key) => {
              const block = blocks[key];
              return (
                <details key={key} className="group rounded-[var(--radius-lg)] border border-line bg-white open:shadow-sm">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 [&::-webkit-details-marker]:hidden">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[15px] font-semibold text-ink">{BLOCK_INFO[key].title}</h3>
                        {block.customized ? <Badge tone="gold">Customised</Badge> : <Badge tone="neutral">Default</Badge>}
                      </div>
                      <p className="mt-0.5 text-[13px] text-muted">
                        {BLOCK_INFO[key].description}
                        {block.updatedAt && ` · Updated ${formatDate(block.updatedAt)}`}
                      </p>
                    </div>
                    <ChevronDown className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="border-t border-line px-5 py-5">
                    <ContentBlockEditor
                      key={`${key}-${block.updatedAt?.toISOString() ?? "default"}`}
                      blockKey={key}
                      initial={block.data}
                      customized={block.customized}
                      saveAction={saveContentBlockAction.bind(null, key)}
                      resetAction={resetContentBlockAction.bind(null, key)}
                      categories={key === "categories" ? categories : undefined}
                    />
                  </div>
                </details>
              );
            })}
          </div>
        </section>

        <Card>
          <CardHeader
            title="Featured products"
            description="Products marked as featured appear in the homepage product carousel. Change this on each product."
            action={
              <Button asChild variant="outline" size="sm">
                <Link href="/admin/products">Manage products</Link>
              </Button>
            }
          />
          {featured.length === 0 ? (
            <EmptyState icon={<Star />} title="No featured products" description="Open a product and tick “Featured” to show it on the homepage." className="py-10" />
          ) : (
            <ul className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-3">
              {featured.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/products/${p.id}`} className="flex items-center gap-3 rounded-[var(--radius-md)] border border-line p-3 transition hover:border-ink">
                    <div className="size-12 shrink-0 overflow-hidden rounded-[var(--radius-sm,6px)] bg-cream">
                      {p.images[0] && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.images[0].url} alt="" className="size-full object-cover" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{p.name}</p>
                      <p className="text-[12.5px] text-muted">
                        {p.brand.name}
                        {!p.isActive && " · Inactive (hidden)"}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
