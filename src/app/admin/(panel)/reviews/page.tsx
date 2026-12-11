import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BadgeCheck, Check, RotateCcw, Star, Trash2, X } from "lucide-react";
import { ActionButton, FilterBar } from "@/components/admin/client";
import { PageHeader, Pagination } from "@/components/admin/ui";
import { Badge, Card, EmptyState } from "@/components/ui/misc";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { cn, formatDateTime } from "@/lib/utils";
import { deleteReview, moderateReview } from "./actions";

export const metadata: Metadata = { title: "Reviews" };

const PAGE_SIZE = 20;
const TABS = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "all", label: "All" },
] as const;
const STATUS_TONE = { PENDING: "warning", APPROVED: "success", REJECTED: "danger" } as const;

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

export default async function ReviewsPage(props: PageProps<"/admin/reviews">) {
  await requireStaff("reviews:moderate");
  const sp = await props.searchParams;
  const statusParam = one(sp.status);
  const status = TABS.some((t) => t.value === statusParam) ? (statusParam as (typeof TABS)[number]["value"]) : "PENDING";
  const productId = one(sp.product) || undefined;
  const rating = Number(one(sp.rating));
  const q = one(sp.q)?.trim().slice(0, 100) || undefined;

  const where: Prisma.ReviewWhereInput = {
    ...(status !== "all" ? { status } : {}),
    ...(productId ? { productId } : {}),
    ...(rating >= 1 && rating <= 5 ? { rating } : {}),
    ...(q ? { OR: [{ authorName: { contains: q, mode: "insensitive" } }, { title: { contains: q, mode: "insensitive" } }, { body: { contains: q, mode: "insensitive" } }] } : {}),
  };

  const [total, counts, products] = await Promise.all([
    db.review.count({ where }),
    db.review.groupBy({ by: ["status"], _count: { _all: true } }),
    db.product.findMany({ where: { reviews: { some: {} } }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, parseInt(one(sp.page) ?? "1", 10) || 1), pageCount);
  const reviews = await db.review.findMany({
    where,
    orderBy: { createdAt: status === "PENDING" ? "asc" : "desc" },
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    include: { product: { select: { id: true, name: true, slug: true } } },
  });
  const countFor = (s: string) => (s === "all" ? counts.reduce((n, c) => n + c._count._all, 0) : (counts.find((c) => c.status === s)?._count._all ?? 0));

  const tabHref = (value: string) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (k !== "status" && k !== "page" && typeof v === "string" && v) params.set(k, v);
    if (value !== "PENDING") params.set("status", value);
    const qs = params.toString();
    return qs ? `/admin/reviews?${qs}` : "/admin/reviews";
  };

  return (
    <>
      <PageHeader title="Reviews" description="Customer reviews are published only after approval. Pending reviews are listed oldest first." />

      <nav aria-label="Review status" className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.value}
            href={tabHref(t.value)}
            aria-current={status === t.value ? "page" : undefined}
            className={cn("inline-flex h-9 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition", status === t.value ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-3 hover:border-ink")}
          >
            {t.label}
            <span className={cn("rounded-full px-1.5 text-[11px]", status === t.value ? "bg-white/15" : "bg-cream")}>{countFor(t.value)}</span>
          </Link>
        ))}
      </nav>

      <Suspense>
        <FilterBar
          searchPlaceholder="Search reviewer, title or text…"
          filters={[
            { name: "product", label: "Product", options: products.map((p) => ({ value: p.id, label: p.name })) },
            { name: "rating", label: "Rating", options: [5, 4, 3, 2, 1].map((r) => ({ value: String(r), label: `${r} star${r === 1 ? "" : "s"}` })) },
          ]}
        />
      </Suspense>

      {reviews.length === 0 ? (
        <EmptyState icon={<Star />} title={status === "PENDING" ? "No reviews awaiting moderation" : "No reviews found"} description="Reviews submitted by customers will appear here." />
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <Card key={r.id} className="p-5">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex text-gold" aria-label={`${r.rating} out of 5 stars`}>
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className={cn("size-4", i < r.rating ? "fill-gold" : "fill-transparent text-line-strong")} aria-hidden />
                      ))}
                    </span>
                    <Badge tone={STATUS_TONE[r.status]}>{r.status.charAt(0) + r.status.slice(1).toLowerCase()}</Badge>
                    {r.isVerifiedPurchase && (
                      <Badge tone="info">
                        <BadgeCheck className="size-3" aria-hidden /> Verified purchase
                      </Badge>
                    )}
                  </div>
                  {r.title && <h3 className="mt-2 font-semibold text-ink">{r.title}</h3>}
                  <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink-3">{r.body}</p>
                  <p className="mt-3 text-[12.5px] text-muted">
                    {r.authorName} on{" "}
                    <Link href={`/admin/products/${r.product.id}`} className="font-medium text-ink hover:underline">
                      {r.product.name}
                    </Link>{" "}
                    · {formatDateTime(r.createdAt)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2 md:justify-end">
                  {r.status !== "APPROVED" && (
                    <ActionButton size="sm" variant="primary" action={moderateReview.bind(null, r.id, "APPROVED")}>
                      <Check /> Approve
                    </ActionButton>
                  )}
                  {r.status !== "REJECTED" && (
                    <ActionButton size="sm" variant="outline" action={moderateReview.bind(null, r.id, "REJECTED")}>
                      <X /> Reject
                    </ActionButton>
                  )}
                  {r.status !== "PENDING" && (
                    <ActionButton size="sm" variant="ghost" action={moderateReview.bind(null, r.id, "PENDING")} title="Move back to pending">
                      <RotateCcw /> Pending
                    </ActionButton>
                  )}
                  <ActionButton
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Delete review"
                    title="Delete"
                    action={deleteReview.bind(null, r.id)}
                    confirm={{ title: "Delete this review?", description: "The review is removed permanently. Rejecting keeps a record instead.", confirmLabel: "Delete review", destructive: true }}
                  >
                    <Trash2 className="text-danger" />
                  </ActionButton>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Pagination page={page} pageCount={pageCount} total={total} basePath="/admin/reviews" searchParams={sp} />
    </>
  );
}
