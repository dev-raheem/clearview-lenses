import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, MessageSquareText } from "lucide-react";
import { DetailList, PageHeader, Pagination, PrescriptionStatusBadge } from "@/components/admin/ui";
import { FilterBar } from "@/components/admin/client";
import { ContactLinks } from "@/components/admin/ops-contact";
import { ENQUIRY_STATUS_LABELS, ENQUIRY_TYPE_LABELS, EnquiryStatusBadge } from "@/components/admin/ops-badges";
import { Badge, EmptyState, Skeleton } from "@/components/ui/misc";
import { requireStaff } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { listEnquiries, parseEnquiryFilters, type EnquiryFilters } from "@/lib/services/admin/customers";
import { getSettings } from "@/lib/services/settings";
import { cn, formatDateTime, maskEmail, maskPhone } from "@/lib/utils";
import type { EnquiryStatus } from "@/generated/prisma/enums";
import { EnquiryStatusControl } from "./enquiry-status";

export const metadata: Metadata = { title: "Enquiries" };

const STATUS_ORDER: EnquiryStatus[] = ["NEW", "CONTACTED", "QUOTED", "CLOSED"];

export default async function EnquiriesPage({ searchParams }: PageProps<"/admin/enquiries">) {
  const user = await requireStaff("enquiries:manage");
  const sp = await searchParams;
  const filters = parseEnquiryFilters(sp);
  const access = { pii: can(user.role, "customers:pii"), rxRead: can(user.role, "prescriptions:read"), customers: can(user.role, "customers:read"), rxStatus: can(user.role, "prescriptions:status") || can(user.role, "prescriptions:read") };

  return (
    <>
      <PageHeader title="Enquiries" description="Quote requests, callback requests and contact-form messages from the storefront." />
      <Suspense fallback={<Skeleton className="mb-4 h-11" />}>
        <FilterBar
          searchPlaceholder="Search name, phone, email or message"
          filters={[
            { name: "type", label: "Type", options: Object.entries(ENQUIRY_TYPE_LABELS).map(([value, label]) => ({ value, label })) },
            { name: "status", label: "Status", options: Object.entries(ENQUIRY_STATUS_LABELS).map(([value, label]) => ({ value, label })) },
          ]}
        />
      </Suspense>
      <Suspense key={JSON.stringify(filters)} fallback={<Skeleton className="h-[480px] rounded-[var(--radius-lg)]" />}>
        <EnquiryList filters={filters} access={access} searchParams={sp} />
      </Suspense>
    </>
  );
}

async function EnquiryList({
  filters,
  access,
  searchParams,
}: {
  filters: EnquiryFilters;
  access: { pii: boolean; rxRead: boolean; customers: boolean; rxStatus: boolean };
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const [{ rows, total, page, pageCount, counts }, settings] = await Promise.all([listEnquiries(filters), getSettings()]);
  const filtered = Boolean(filters.q || filters.type || filters.status);

  return (
    <>
      <nav aria-label="Enquiries by status" className="mb-4 flex flex-wrap gap-2">
        {STATUS_ORDER.map((s) => {
          const active = filters.status === s;
          const params = new URLSearchParams();
          if (filters.type) params.set("type", filters.type);
          if (filters.q) params.set("q", filters.q);
          if (!active) params.set("status", s);
          const qs = params.toString();
          return (
            <Link
              key={s}
              href={qs ? `/admin/enquiries?${qs}` : "/admin/enquiries"}
              aria-current={active ? "true" : undefined}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition",
                active ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-ink",
              )}
            >
              {ENQUIRY_STATUS_LABELS[s]}
              <span className={cn("tabular-nums", active ? "text-gold" : "text-muted")}>{counts[s] ?? 0}</span>
            </Link>
          );
        })}
      </nav>

      {rows.length === 0 ? (
        <EmptyState icon={<MessageSquareText />} title={filtered ? "No enquiries match these filters" : "No enquiries yet"} description={filtered ? "Try clearing a filter." : "Quote and callback requests from the storefront will appear here."} />
      ) : (
        <ul className="space-y-3">
          {rows.map((e) => (
            <li key={e.id}>
              <details className="group overflow-hidden rounded-[var(--radius-lg)] border border-line bg-white open:shadow-[0_10px_30px_rgb(16_16_16/0.05)]">
                <summary className="flex cursor-pointer list-none flex-col gap-2 px-5 py-4 hover:bg-cream/40 sm:flex-row sm:items-center sm:justify-between [&::-webkit-details-marker]:hidden">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">{e.name}</span>
                      <Badge>{ENQUIRY_TYPE_LABELS[e.type]}</Badge>
                      <EnquiryStatusBadge status={e.status} />
                    </div>
                    <p className="mt-1 truncate text-[13px] text-muted">
                      {e.product ? `${e.product.name} · ` : ""}
                      {e.message ?? "No message"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 text-[12.5px] text-muted">
                    {formatDateTime(e.createdAt)}
                    <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden />
                  </div>
                </summary>
                <div className="grid gap-6 border-t border-line px-5 py-5 lg:grid-cols-[minmax(0,1fr)_320px]">
                  <div className="min-w-0 space-y-4">
                    {e.message && (
                      <div>
                        <p className="text-[11.5px] font-semibold uppercase tracking-wider text-muted">Message</p>
                        <p className="mt-1 whitespace-pre-line text-sm text-ink-3">{e.message}</p>
                      </div>
                    )}
                    {(e.product || e.lensIndex || e.lensCoating || e.finder.length > 0 || e.prescription) && (
                      <DetailList
                        items={[
                          ...(e.product
                            ? [
                                {
                                  label: "Product",
                                  value: (
                                    <Link href={`/lenses/${e.product.slug}`} target="_blank" rel="noopener noreferrer" className="text-gold-deep hover:underline">
                                      {e.product.name}
                                    </Link>
                                  ),
                                },
                              ]
                            : []),
                          ...(e.lensIndex ? [{ label: "Lens index", value: e.lensIndex }] : []),
                          ...(e.lensCoating ? [{ label: "Coating", value: e.lensCoating }] : []),
                          ...e.finder.map((f) => ({ label: f.label, value: <span className="capitalize">{f.value}</span> })),
                          ...(e.prescription && access.rxStatus
                            ? [
                                {
                                  label: "Prescription",
                                  value: (
                                    <span className="inline-flex items-center gap-2">
                                      {access.rxRead ? (
                                        <Link href={`/admin/prescriptions/${e.prescription.id}`} className="font-mono text-[12.5px] hover:underline">
                                          {e.prescription.reference}
                                        </Link>
                                      ) : (
                                        <span className="font-mono text-[12.5px]">{e.prescription.reference}</span>
                                      )}
                                      <PrescriptionStatusBadge status={e.prescription.status} />
                                    </span>
                                  ),
                                },
                              ]
                            : []),
                        ]}
                      />
                    )}
                  </div>
                  <div className="space-y-4">
                    <DetailList
                      items={[
                        { label: "Phone", value: access.pii ? e.phone : maskPhone(e.phone) },
                        { label: "Email", value: e.email ? <span className="break-all">{access.pii ? e.email : maskEmail(e.email)}</span> : "—" },
                        {
                          label: "Account",
                          value: e.user ? (
                            access.customers ? (
                              <Link href={`/admin/customers/${e.user.id}`} className="text-gold-deep hover:underline">
                                View customer
                              </Link>
                            ) : (
                              "Registered"
                            )
                          ) : (
                            "Guest"
                          ),
                        },
                      ]}
                    />
                    {access.pii && <ContactLinks phone={e.phone} email={e.email} whatsappMessage={`Hello from ${settings.businessName}, regarding your ${e.type === "QUOTE" ? "lens quote request" : "enquiry"}.`} />}
                    <div>
                      <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-wider text-muted">Status</p>
                      <EnquiryStatusControl enquiryId={e.id} current={e.status} />
                    </div>
                  </div>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} pageCount={pageCount} total={total} basePath="/admin/enquiries" searchParams={searchParams} />
    </>
  );
}
