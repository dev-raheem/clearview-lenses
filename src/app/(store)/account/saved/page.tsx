import type { Metadata } from "next";
import Link from "next/link";
import { Bookmark } from "lucide-react";
import { AccountHeader } from "@/components/account/ui";
import { Thumb } from "@/components/account/thumb";
import { DeleteSavedConfigurationButton } from "@/components/account/saved-config-delete";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Saved lenses" };

export default async function SavedLensesPage() {
  const user = await requireUser("/account/saved");
  const saved = await db.savedConfiguration.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      createdAt: true,
      product: { select: { slug: true, name: true, isActive: true, images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } } },
      indexOption: { select: { code: true, name: true } },
      coatingOption: { select: { code: true, name: true } },
    },
  });

  return (
    <div>
      <AccountHeader title="Saved lenses" description="Lens configurations you saved while browsing. Prices are confirmed when you configure and buy." />
      {saved.length === 0 ? (
        <EmptyState
          icon={<Bookmark />}
          title="Nothing saved yet"
          description="Lens configurations you save while shopping – with your choice of index and coating – appear here."
          action={
            <Button asChild>
              <Link href="/lenses">Browse lenses</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {saved.map((s) => {
            const params = new URLSearchParams();
            if (s.indexOption) params.set("index", s.indexOption.code);
            if (s.coatingOption) params.set("coating", s.coatingOption.code);
            const qs = params.toString();
            const href = `/lenses/${s.product.slug}${qs ? `?${qs}` : ""}`;
            const image = s.product.images[0]?.url;
            return (
              <li key={s.id} className="flex flex-col rounded-[var(--radius-lg)] border border-line bg-white p-5">
                <div className="flex gap-4">
                  <Thumb src={image} className="size-16" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{s.name}</p>
                    <p className="mt-0.5 truncate text-[13px] text-ink-3">{s.product.name}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {s.indexOption && <Badge>Index {s.indexOption.name}</Badge>}
                      {s.coatingOption && <Badge>{s.coatingOption.name}</Badge>}
                      {!s.product.isActive && <Badge tone="warning">No longer available</Badge>}
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <span className="text-[12px] text-muted">Saved {formatDate(s.createdAt)}</span>
                  <div className="flex gap-1.5">
                    <DeleteSavedConfigurationButton id={s.id} name={s.name} />
                    {s.product.isActive && (
                      <Button asChild size="sm">
                        <Link href={href}>Configure &amp; buy</Link>
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
