/**
 * DEVELOPMENT-ONLY demo data: staff accounts for every role, customers, prescriptions, orders and
 * reviews so the dashboard and reports have something realistic to show.
 *
 *   npm run db:seed:demo
 *
 * Refuses to run when NODE_ENV=production or when DATABASE_URL does not point at localhost.
 * All demo emails use the reserved .test domain.
 */
import { config } from "dotenv";
config({ path: process.env.DOTENV_CONFIG_PATH ?? ".env.local", quiet: true });
config({ quiet: true });

import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../src/generated/prisma/client";
import { pgPoolConfig } from "../src/lib/db-config";
import type { OrderStatus, PrescriptionStatus, UserRole } from "../src/generated/prisma/enums";

const url = process.env.DATABASE_URL ?? "";
if (process.env.NODE_ENV === "production" || !/localhost|127\.0\.0\.1/.test(url)) {
  if (!process.argv.includes("--force")) {
    console.error("Refusing to seed demo data outside a local development database.");
    process.exit(1);
  }
}

const db = new PrismaClient({ adapter: new PrismaPg(pgPoolConfig(url)) });
export const DEMO_PASSWORD = "ClearView@Demo2026";

let seed = 42;
function rand() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}
const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]!;
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const code = (n: number) => Array.from({ length: n }, () => ALPHA[Math.floor(rand() * ALPHA.length)]).join("");

async function createUser(email: string, name: string, role: UserRole, phone: string | null, createdAt?: Date) {
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return existing;
  const id = randomUUID();
  const user = await db.user.create({ data: { id, email, name, role, phone, emailVerified: true, createdAt } });
  await db.account.create({ data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: await hashPassword(DEMO_PASSWORD) } });
  return user;
}

const FIRST = ["Aarav", "Ananya", "Vivaan", "Diya", "Kabir", "Ishita", "Reyansh", "Saanvi", "Arjun", "Meera", "Rohan", "Aditi", "Zoya", "Faiz", "Neha", "Siddharth"];
const LAST = ["Srivastava", "Mishra", "Verma", "Khan", "Tiwari", "Agarwal", "Saxena", "Rastogi", "Siddiqui", "Pandey", "Shukla", "Kapoor"];
const AREAS = ["Gomti Nagar", "Hazratganj", "Aliganj", "Indira Nagar", "Mahanagar", "Aminabad", "Alambagh", "Jankipuram", "Vikas Nagar", "Rajajipuram"];
const PINS = ["226010", "226001", "226024", "226016", "226006", "226018", "226005", "226021", "226022", "226017"];

async function main() {
  const staff: [string, string, UserRole][] = [
    ["owner@clearview.test", "Store Owner", "SUPER_ADMIN"],
    ["admin@clearview.test", "Priya Admin", "ADMIN"],
    ["orders@clearview.test", "Rahul Orders", "ORDER_MANAGER"],
    ["optician@clearview.test", "Dr. Kavya (Optometrist)", "PRESCRIPTION_VERIFIER"],
    ["products@clearview.test", "Imran Products", "PRODUCT_MANAGER"],
  ];
  const staffUsers = [];
  for (const [email, name, role] of staff) staffUsers.push(await createUser(email, name, role, null));
  const verifier = staffUsers[3]!;

  if ((await db.order.count()) > 0) {
    console.log("Demo orders already exist – staff accounts ensured, skipping the rest.");
    return printLogins(staff);
  }

  const products = await db.product.findMany({ include: { lensOptions: { include: { lensOption: true } }, images: true, brand: true } });
  if (products.length === 0) throw new Error("Run `npm run db:seed` first.");

  const customers = [];
  for (let i = 0; i < 16; i++) {
    const name = `${FIRST[i % FIRST.length]} ${pick(LAST)}`;
    const created = new Date(Date.now() - Math.floor(rand() * 200) * 86400000);
    const user = await createUser(`customer${i + 1}@clearview.test`, name, "CUSTOMER", `9${String(100000000 + Math.floor(rand() * 899999999)).slice(0, 9)}`, created);
    const areaIdx = Math.floor(rand() * AREAS.length);
    await db.address.create({
      data: { userId: user.id, fullName: name, phone: user.phone!, line1: `${10 + Math.floor(rand() * 400)}, ${AREAS[areaIdx]}`, city: "Lucknow", state: "Uttar Pradesh", pincode: PINS[areaIdx]!, isDefault: true, label: "Home" },
    });
    customers.push(user);
  }

  const statuses: OrderStatus[] = ["DELIVERED", "DELIVERED", "DELIVERED", "DELIVERED", "SHIPPED", "LENS_PREPARATION", "QUALITY_CHECK", "PRESCRIPTION_UNDER_REVIEW", "PRESCRIPTION_PENDING", "PAYMENT_PENDING", "CANCELLED", "PROCESSING", "OUT_FOR_DELIVERY", "READY_FOR_DISPATCH"];

  for (let i = 0; i < 46; i++) {
    const customer = pick(customers);
    const address = await db.address.findFirst({ where: { userId: customer.id } });
    const product = pick(products);
    const index = product.lensOptions.filter((o) => o.lensOption.kind === "INDEX");
    const coating = product.lensOptions.filter((o) => o.lensOption.kind === "COATING");
    const idx = index.length ? pick(index) : null;
    const coat = coating.length ? pick(coating) : null;
    const delta = (o: typeof idx) => (o ? (o.priceDelta ?? o.lensOption.defaultPriceDelta) : 0);
    const unit = (product.salePrice ?? product.regularPrice) + delta(idx) + delta(coat);
    const qty = rand() > 0.85 ? 2 : 1;
    const subtotal = unit * qty;
    const shipping = subtotal >= 199900 ? 0 : 9900;
    const total = subtotal + shipping;
    const daysAgo = Math.floor(rand() * 180);
    const createdAt = new Date(Date.now() - daysAgo * 86400000 - Math.floor(rand() * 86400000));
    const status: OrderStatus = daysAgo > 20 ? (rand() > 0.12 ? "DELIVERED" : "CANCELLED") : pick(statuses);
    const method = rand() > 0.45 ? "RAZORPAY" : "COD";
    const paid = status !== "PAYMENT_PENDING" && status !== "CANCELLED" && (method === "RAZORPAY" || status === "DELIVERED");

    const rxStatus: PrescriptionStatus =
      status === "PRESCRIPTION_PENDING" ? "REQUIRES_CORRECTION" : status === "PRESCRIPTION_UNDER_REVIEW" ? "UNDER_REVIEW" : status === "PAYMENT_PENDING" ? "PENDING" : "VERIFIED";
    const sph = -Math.round(rand() * 16) * 0.25;
    const rx = await db.prescription.create({
      data: {
        reference: `RX-${code(7)}`,
        userId: customer.id,
        customerName: customer.name,
        phone: customer.phone!,
        email: customer.email,
        source: "MANUAL",
        rightSph: sph,
        rightCyl: rand() > 0.5 ? -0.5 : null,
        rightAxis: rand() > 0.5 ? 90 : null,
        leftSph: sph - 0.25,
        pd: 62,
        consentAt: createdAt,
        retainUntil: new Date(createdAt.getTime() + 730 * 86400000),
        status: rxStatus,
        verifiedAt: rxStatus === "VERIFIED" ? createdAt : null,
        assignedToId: rxStatus !== "PENDING" ? verifier.id : null,
        customerMessage: rxStatus === "REQUIRES_CORRECTION" ? "Please upload a clearer photo – the left eye CYL value is not readable." : null,
        createdAt,
        reviews: {
          create: [
            { toStatus: "PENDING", internalNote: "Submitted by customer", createdAt },
            ...(rxStatus !== "PENDING" ? [{ fromStatus: "PENDING" as const, toStatus: rxStatus, reviewerId: verifier.id, createdAt }] : []),
          ],
        },
      },
    });
    // Fix: the second eye CYL/AXIS consistency for demo data
    if (rx.rightCyl === null && rx.rightAxis !== null) await db.prescription.update({ where: { id: rx.id }, data: { rightAxis: null } });

    const orderNumber = `CV${createdAt.toISOString().slice(2, 10).replace(/-/g, "")}-${code(5)}`;
    await db.order.create({
      data: {
        orderNumber,
        userId: customer.id,
        status,
        paymentStatus: paid ? "PAID" : status === "CANCELLED" && method === "RAZORPAY" ? "FAILED" : "PENDING",
        paymentMethod: method,
        subtotal,
        shippingFee: shipping,
        taxIncluded: Math.round((total * 5) / 105),
        total,
        shipName: customer.name,
        shipPhone: customer.phone!,
        shipEmail: customer.email,
        shipLine1: address!.line1,
        shipCity: "Lucknow",
        shipState: "Uttar Pradesh",
        shipPincode: address!.pincode,
        paidAt: paid ? createdAt : null,
        deliveredAt: status === "DELIVERED" ? new Date(createdAt.getTime() + 5 * 86400000) : null,
        cancelledAt: status === "CANCELLED" ? new Date(createdAt.getTime() + 86400000) : null,
        createdAt,
        items: {
          create: [
            {
              productId: product.id,
              productName: product.name,
              productSku: product.sku,
              productSlug: product.slug,
              brandName: product.brand.name,
              lensType: product.lensType,
              indexLabel: idx?.lensOption.name ?? null,
              coatingLabel: coat?.lensOption.name ?? null,
              imageUrl: product.images[0]?.url ?? null,
              unitPrice: unit,
              quantity: qty,
              lineTotal: unit * qty,
              priceBreakdown: [],
              prescriptionMode: "ATTACHED",
              prescriptionId: rx.id,
              createdAt,
            },
          ],
        },
        statusHistory: { create: [{ toStatus: method === "RAZORPAY" ? "PAYMENT_PENDING" : "PRESCRIPTION_UNDER_REVIEW", note: "Order placed", createdAt }, ...(status !== "PAYMENT_PENDING" ? [{ toStatus: status, createdAt: new Date(createdAt.getTime() + 3600000) }] : [])] },
        payments: {
          create: [
            {
              provider: method,
              amount: total,
              status: paid ? "CAPTURED" : status === "CANCELLED" && method === "RAZORPAY" ? "FAILED" : "CREATED",
              providerOrderId: method === "RAZORPAY" ? `order_demo${code(10)}` : null,
              providerPaymentId: method === "RAZORPAY" && paid ? `pay_demo${code(10)}` : null,
              method: method === "RAZORPAY" ? pick(["upi", "card", "netbanking"]) : null,
              verifiedAt: paid ? createdAt : null,
              createdAt,
            },
          ],
        },
        shipment: ["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"].includes(status) ? { create: { carrier: "ClearView Local Delivery", trackingNumber: `LKO${code(8)}`, status: status === "DELIVERED" ? "DELIVERED" : "SHIPPED", shippedAt: new Date(createdAt.getTime() + 3 * 86400000) } } : undefined,
      },
    });
  }

  const reviewTexts = [
    ["Crystal clear", "Very sharp vision and the team explained everything on WhatsApp."],
    ["Great fitting", "Lenses were fitted perfectly into my old frame. Delivered in three days."],
    ["Worth it", "The thin index made a huge difference for my high power."],
    ["Smooth progressive", "Took me two days to adapt – now I can read and drive with one pair."],
  ];
  for (const product of products.slice(0, 8)) {
    for (let k = 0; k < 2; k++) {
      const c = customers[(products.indexOf(product) * 2 + k) % customers.length]!;
      const [title, body] = pick(reviewTexts);
      await db.review.upsert({
        where: { productId_userId: { productId: product.id, userId: c.id } },
        update: {},
        create: { productId: product.id, userId: c.id, authorName: c.name.split(" ")[0]!, rating: rand() > 0.3 ? 5 : 4, title, body, status: "APPROVED", isVerifiedPurchase: true },
      });
    }
  }

  await db.enquiry.create({ data: { type: "CALLBACK", name: "Walk-in enquiry", phone: "9000000000", message: "Not sure whether I need progressive lenses.", configuration: { lensType: "NOT_SURE" } } });
  console.log("✓ Demo data seeded (16 customers, 46 orders, reviews)");
  printLogins(staff);
}

function printLogins(staff: [string, string, UserRole][]) {
  console.log(`\nDemo logins (password: ${DEMO_PASSWORD}) – development only:`);
  for (const [email, , role] of staff) console.log(`  ${role.padEnd(22)} ${email}`);
  console.log("  CUSTOMER               customer1@clearview.test");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
