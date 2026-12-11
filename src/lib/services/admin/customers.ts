import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { UserFacingError } from "@/lib/actions/result";
import { revenueWhere } from "@/lib/services/admin/reports";
import { firstParam, pageParam, PAGE_SIZE, type SearchParamsRecord } from "@/lib/services/admin/orders";
import type { Prisma } from "@/generated/prisma/client";
import { EnquiryStatus, EnquiryType } from "@/generated/prisma/enums";

/* ---------------------------------------------------------------- customers */

export type CustomerFilters = { q: string; active?: boolean; page: number };

export function parseCustomerFilters(sp: SearchParamsRecord): CustomerFilters {
  const active = firstParam(sp, "active");
  return { q: firstParam(sp, "q").slice(0, 100), active: active === "yes" ? true : active === "no" ? false : undefined, page: pageParam(sp) };
}

export async function listCustomers(f: CustomerFilters, opts: { includeContactSearch: boolean }) {
  const search: Prisma.UserWhereInput[] = [{ name: { contains: f.q, mode: "insensitive" } }];
  if (opts.includeContactSearch) search.push({ email: { contains: f.q, mode: "insensitive" } }, { phone: { contains: f.q } });
  const where: Prisma.UserWhereInput = {
    role: "CUSTOMER",
    ...(f.active === undefined ? {} : { isActive: f.active }),
    ...(f.q ? { OR: search } : {}),
  };
  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, name: true, email: true, phone: true, isActive: true, createdAt: true, lastLoginAt: true, _count: { select: { orders: true } } },
    }),
  ]);
  const spent = users.length
    ? await db.order.groupBy({ by: ["userId"], where: { ...revenueWhere(), userId: { in: users.map((u) => u.id) } }, _sum: { total: true } })
    : [];
  const spentBy = new Map(spent.map((s) => [s.userId, s._sum.total ?? 0]));
  return {
    rows: users.map((u) => ({ ...u, totalSpent: spentBy.get(u.id) ?? 0 })),
    total,
    page: f.page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function getCustomerDetail(id: string) {
  const customer = await db.user.findFirst({
    where: { id, role: "CUSTOMER" },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      phone: true,
      isActive: true,
      marketingOptIn: true,
      createdAt: true,
      lastLoginAt: true,
      addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] },
      orders: {
        orderBy: { createdAt: "desc" },
        take: 50,
        select: { id: true, orderNumber: true, total: true, status: true, paymentStatus: true, paymentMethod: true, createdAt: true, _count: { select: { items: true } } },
      },
      // Reference and status only – prescription values are never loaded here.
      prescriptions: { orderBy: { createdAt: "desc" }, take: 50, select: { id: true, reference: true, status: true, source: true, createdAt: true } },
      customerNotesAbout: { orderBy: { createdAt: "desc" }, select: { id: true, body: true, createdAt: true, author: { select: { name: true } } } },
      _count: { select: { orders: true, enquiries: true } },
    },
  });
  if (!customer) return null;
  const spent = await db.order.aggregate({ where: { ...revenueWhere(), userId: customer.id }, _sum: { total: true }, _count: true });
  return { ...customer, totalSpent: spent._sum.total ?? 0, paidOrders: spent._count };
}

export type CustomerDetail = NonNullable<Awaited<ReturnType<typeof getCustomerDetail>>>;

export async function addCustomerNote(input: { customerId: string; body: string; actorId: string; ip: string | null }) {
  const customer = await db.user.findFirst({ where: { id: input.customerId, role: "CUSTOMER" }, select: { id: true } });
  if (!customer) throw new UserFacingError("Customer not found.");
  await db.$transaction(async (tx) => {
    const note = await tx.customerNote.create({ data: { customerId: customer.id, authorId: input.actorId, body: input.body } });
    await audit({ actorId: input.actorId, action: "customer.note_added", entityType: "user", entityId: customer.id, metadata: { noteId: note.id, length: input.body.length }, ipAddress: input.ip }, tx);
  });
  return customer;
}

export async function deleteCustomerNote(input: { noteId: string; actorId: string; ip: string | null }) {
  const note = await db.customerNote.findUnique({ where: { id: input.noteId }, select: { id: true, customerId: true } });
  if (!note) throw new UserFacingError("That note no longer exists.");
  await db.$transaction(async (tx) => {
    await tx.customerNote.delete({ where: { id: note.id } });
    await audit({ actorId: input.actorId, action: "customer.note_deleted", entityType: "user", entityId: note.customerId, metadata: { noteId: note.id }, ipAddress: input.ip }, tx);
  });
  return note;
}

/* ---------------------------------------------------------------- enquiries */

export type EnquiryFilters = { q: string; type?: EnquiryType; status?: EnquiryStatus; page: number };

export function parseEnquiryFilters(sp: SearchParamsRecord): EnquiryFilters {
  const type = firstParam(sp, "type");
  const status = firstParam(sp, "status");
  return {
    q: firstParam(sp, "q").slice(0, 100),
    type: (Object.values(EnquiryType) as string[]).includes(type) ? (type as EnquiryType) : undefined,
    status: (Object.values(EnquiryStatus) as string[]).includes(status) ? (status as EnquiryStatus) : undefined,
    page: pageParam(sp),
  };
}

export async function listEnquiries(f: EnquiryFilters) {
  const where: Prisma.EnquiryWhereInput = {
    ...(f.type ? { type: f.type } : {}),
    ...(f.status ? { status: f.status } : {}),
    ...(f.q
      ? {
          OR: [
            { name: { contains: f.q, mode: "insensitive" } },
            { email: { contains: f.q, mode: "insensitive" } },
            { phone: { contains: f.q } },
            { message: { contains: f.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [total, rows, open] = await Promise.all([
    db.enquiry.count({ where }),
    db.enquiry.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        product: { select: { name: true, slug: true } },
        prescription: { select: { id: true, reference: true, status: true } },
        user: { select: { id: true } },
      },
    }),
    db.enquiry.groupBy({ by: ["status"], _count: { _all: true }, orderBy: { status: "asc" } }),
  ]);
  const counts = Object.fromEntries(open.map((o) => [o.status, o._count._all])) as Partial<Record<EnquiryStatus, number>>;

  // Resolve lens option ids saved with quote requests to their names in one query.
  const optionIds = new Set<string>();
  for (const r of rows) {
    const cfg = readConfiguration(r.configuration);
    if (cfg.indexOptionId) optionIds.add(cfg.indexOptionId);
    if (cfg.coatingOptionId) optionIds.add(cfg.coatingOptionId);
  }
  const options = optionIds.size ? await db.lensOption.findMany({ where: { id: { in: [...optionIds] } }, select: { id: true, name: true } }) : [];
  const optionNames = new Map(options.map((o) => [o.id, o.name]));

  return {
    rows: rows.map((r) => {
      const cfg = readConfiguration(r.configuration);
      return {
        ...r,
        configuration: undefined,
        lensIndex: cfg.indexOptionId ? (optionNames.get(cfg.indexOptionId) ?? "Option no longer available") : null,
        lensCoating: cfg.coatingOptionId ? (optionNames.get(cfg.coatingOptionId) ?? "Option no longer available") : null,
        finder: cfg.finder,
      };
    }),
    total,
    page: f.page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    counts,
  };
}

const FINDER_LABELS: Record<string, string> = { lensType: "Lens type", usage: "Daily use", power: "Power range", brand: "Brand", budget: "Budget", step: "Step", choice: "Choice" };

/**
 * Enquiry configuration is customer-submitted JSON. Only whitelisted lens-finder keys with short
 * text values are surfaced; anything else (including any accidental prescription data) is dropped.
 */
function readConfiguration(value: Prisma.JsonValue | null): { indexOptionId: string | null; coatingOptionId: string | null; finder: { label: string; value: string }[] } {
  const empty = { indexOptionId: null, coatingOptionId: null, finder: [] };
  if (!value || typeof value !== "object" || Array.isArray(value)) return empty;
  const obj = value as Record<string, unknown>;
  const id = (v: unknown) => (typeof v === "string" && v.length <= 64 ? v : null);
  const finder: { label: string; value: string }[] = [];
  const raw = obj.finder;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const [key, label] of Object.entries(FINDER_LABELS)) {
      const v = (raw as Record<string, unknown>)[key];
      const text = typeof v === "string" ? v : Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").join(", ") : null;
      if (text && text.length <= 120 && text !== "any") finder.push({ label, value: text.replace(/_/g, " ").toLowerCase() });
    }
  }
  return { indexOptionId: id(obj.indexOptionId), coatingOptionId: id(obj.coatingOptionId), finder };
}

export async function updateEnquiryStatus(input: { enquiryId: string; status: EnquiryStatus; actorId: string; ip: string | null }) {
  const enquiry = await db.enquiry.findUnique({ where: { id: input.enquiryId }, select: { id: true, status: true, type: true } });
  if (!enquiry) throw new UserFacingError("Enquiry not found.");
  if (enquiry.status === input.status) return enquiry;
  await db.$transaction(async (tx) => {
    await tx.enquiry.update({ where: { id: enquiry.id }, data: { status: input.status } });
    await audit({ actorId: input.actorId, action: "enquiry.status_changed", entityType: "enquiry", entityId: enquiry.id, metadata: { type: enquiry.type, from: enquiry.status, to: input.status }, ipAddress: input.ip }, tx);
  });
  return enquiry;
}
