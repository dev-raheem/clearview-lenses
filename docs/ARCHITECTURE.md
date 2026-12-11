# Architecture

How ClearView Lenses is put together, and why. This guide is for developers who will maintain the code. For setup, see the [README](../README.md); for going live, see [DEPLOYMENT.md](DEPLOYMENT.md).

## Overview

One Next.js 16 App Router application serves both the storefront and the admin panel. Requests flow like this:

```
Browser ──► proxy.ts (fast redirect if no session cookie; not a security boundary)
        ──► Server Components (pages)          read through  lib/services/*  ──► Prisma ──► PostgreSQL
        ──► Server Actions (lib/actions/*)     validate → authorise → rate-limit → services
        ──► Route Handlers (app/api/*)         webhooks, uploads, signed files, cron, health
                                                         │
                       Razorpay REST · Supabase Storage · Resend  (server-side only)
```

- **`lib/services/*`** holds all business logic: catalogue, cart, orders, payments, prescriptions, and `admin/*`. Services take an explicit actor (`CurrentUser`) and enforce permissions themselves, so every entry point (page, action, API route, test) gets the same checks.
- **`lib/actions/*`** are thin Server Actions. Each one parses `FormData` with zod, calls `authorizeUser()` or `requireStaff(permission)`, applies a rate limit, calls a service, and returns an `ActionResult`. Only errors raised as `UserFacingError` are shown to users. Anything else becomes a generic message.
- **`lib/auth/session.ts`** is the data access layer for identity: `getCurrentUser`, `requireUser`, `requireStaff(permission)`, `authorizeUser`.

## Authentication and roles

- **Better Auth** handles email and password sign-in, with sessions stored in PostgreSQL (14-day expiry). Cookies are `Secure` in production. Passwords must be 8–128 characters. Password resets revoke all other sessions.
- `role` and `isActive` are extra user fields that cannot be set from the browser (`input: false`). Customers register as `CUSTOMER`. Staff exist only through:
  - `npm run admin:create`, for the first Super Admin;
  - an invitation from a Super Admin. The invitation carries the role and an expiry.
- The admin login signs in, then calls `checkStaffAccess()`. Non-staff accounts are signed out immediately, and the refusal is audited.
- **Permissions** live in [src/lib/auth/permissions.ts](../src/lib/auth/permissions.ts), the single source of truth. The UI uses it only to hide controls. Every admin page calls `requireStaff(permission)`, and every service checks `can(role, permission)` again.

| Permission area | Super Admin | Admin | Order Manager | Prescription Verifier | Product Manager |
|---|:-:|:-:|:-:|:-:|:-:|
| Dashboard | ✓ | ✓ | ✓ | ✓ | ✓ |
| Reports | ✓ | ✓ | | | |
| Products & catalogue | ✓ | ✓ | read | | ✓ |
| Orders | ✓ | ✓ | ✓ | read | |
| Customers (incl. contact details) | ✓ | ✓ | ✓ | | |
| Prescription **status** | ✓ | ✓ | ✓ | ✓ | |
| Prescription **values, files, review** | ✓ | | | ✓ | |
| Payments (view) | ✓ | ✓ | ✓ | | |
| Coupons, shipping, settings | ✓ | ✓ | | | |
| Reviews & content | ✓ | ✓ | | | ✓ |
| Enquiries | ✓ | ✓ | ✓ | | |
| Staff management | ✓ | | | | |
| Audit log | ✓ | ✓ | | | |

Admins run the business but cannot see prescription values or files. Medical data is limited to verifiers and the Super Admin.

## Money and pricing

- All amounts are **integer paise** (₹1 = 100). `lib/money.ts` formats them for display.
- [src/lib/pricing/engine.ts](../src/lib/pricing/engine.ts) is pure, with no I/O, and is shared by the browser (live configurator price) and the server. A unit price is calculated in this order:
  1. the product's base price (the sale price if set);
  2. plus the selected **index** and **coating** add-ons (a per-product override, otherwise the option's default);
  3. plus any matching active **pricing rules**. A rule can match on brand, lens type, selected option, and a minimum absolute SPH or CYL in either eye. It adds a fixed amount or a percentage, or marks the line **quote required**.
- [src/lib/pricing/totals.ts](../src/lib/pricing/totals.ts) adds the coupon discount, shipping (with a free-shipping threshold) and GST. GST is either included in prices or added on top, set in Settings.
- **The server never trusts a price from the browser.** The cart is re-priced from the database on every read, and `placeOrder` recalculates everything inside the order transaction. It also rechecks:
  - option validity;
  - prescription ownership;
  - serviceable PIN code;
  - COD availability and the COD maximum;
  - coupon rules (minimum order, per-user limit, dates).

## Order lifecycle

Statuses and the allowed transitions are defined in [src/lib/orders/status.ts](../src/lib/orders/status.ts) (`ORDER_TRANSITIONS`). Every change writes an `OrderStatusHistory` row recording who made it.

```
COD:       PENDING ─► PRESCRIPTION_* ─► PROCESSING ─► LENS_PREPARATION ─► QUALITY_CHECK
Online:    PAYMENT_PENDING ─► PAID ─► PRESCRIPTION_* ─► …                ─► READY_FOR_DISPATCH
                                                                          ─► SHIPPED ─► OUT_FOR_DELIVERY ─► DELIVERED
Any open stage ─► CANCELLED;  DELIVERED ─► RETURNED;  paid orders ─► REFUNDED (via Razorpay webhook)
```

- **Prescription stages are derived automatically** from the prescriptions on the order's items:
  - any item without a prescription, or with one needing correction or rejected → `PRESCRIPTION_PENDING`, waiting on the customer;
  - all prescriptions verified → `PRESCRIPTION_VERIFIED`;
  - otherwise → `PRESCRIPTION_UNDER_REVIEW`, waiting on the store.
- The derived stage is recalculated whenever a prescription is reviewed, attached or corrected, and whenever an online order is paid. An online order does not enter the prescription stages until it is paid.
- **Placing an order is idempotent.** The checkout form carries a random idempotency key, so a double submit or a retry returns the same order. The cart is emptied in the same transaction.

## Payments (Razorpay)

```
placeOrder ──► order PAYMENT_PENDING
startRazorpayCheckout ──► POST /v1/orders (amount = server total) ──► Payment row (providerOrderId)
Checkout.js in the browser ──► razorpay_payment_id + signature
confirmRazorpayCheckout:
    HMAC-SHA256(order_id|payment_id, key_secret) == signature   (timing-safe)
    GET /v1/payments/:id ── order_id matches ── capture if "authorized"
    applyCapturedPayment(amount from Razorpay)
Webhook /api/webhooks/razorpay:
    raw body ≤ 256 KB · HMAC(raw body, webhook_secret) == X-Razorpay-Signature
    de-duplicate by X-Razorpay-Event-Id (WebhookEvent unique row)
    payment.captured / order.paid ──► applyCapturedPayment
    payment.failed ──► record failure     refund.processed ──► mark refunded
```

- `applyCapturedPayment` is **idempotent and safe under concurrent calls**. In one transaction it compares the amount with the stored server amount (a mismatch is audited and refused), then flips the payment to `CAPTURED` with a conditional update. Only the call that actually flips the payment updates the order and sends emails. The checkout callback and the webhook can arrive in any order, any number of times.
- The webhook returns 500 on unexpected errors, so Razorpay retries.
- Only `RAZORPAY_KEY_ID` reaches the browser.

## Prescriptions

- **Input:** a manual entry, an upload, or both.
  - Uploads must be at most 4 MB. The file type is detected from its magic bytes, and only JPG, PNG and PDF are accepted. The file's own name and MIME type are not trusted.
  - Explicit consent is required and recorded (`consentAt`).
- **Storage:** files go to the **private** bucket under `prescriptions/<userId>/<timestamp>-<random>.<ext>`. Storage keys are validated against path traversal. A file is never placed under a public path.
- **Access:** `getPrescriptionFileUrl` allows only the owner or staff with `prescriptions:files`. It issues a **60-second** link and audits each view or download.
  - Supabase storage uses Supabase's own signed URLs.
  - Local storage uses an HMAC token served by `/api/files/signed`, with `no-store`, `nosniff` and `noindex`, plus a sandboxed CSP for images.
- **Review:** a state machine (`REVIEW_TRANSITIONS`): PENDING → UNDER_REVIEW → VERIFIED, or REQUIRES_CORRECTION / REJECTED.
  - Correction and rejection require a message to the customer.
  - A manual prescription cannot be verified without power values.
  - Every step is recorded in `PrescriptionReview`. The customer is emailed when the prescription is verified, needs correction or is rejected.
  - Customers can edit a prescription only while it is PENDING or REQUIRES_CORRECTION.
- **No automatic interpretation:** nothing reads prescription images or recommends powers. A person verifies every prescription.
- **Retention:** after `retainUntil` (consent date plus the retention days in Settings), the daily job deletes the file and clears the power values, except for prescriptions on open orders. On Vercel it runs as a private Vercel Schedule. Elsewhere it is called with `CRON_SECRET`.
- **Privacy:** prescription values never appear in logs, audit metadata, emails or WhatsApp links. WhatsApp messages contain only an order number or a generic text.

## Caching and rendering

The app uses **Cache Components** (`cacheComponents: true`):

- Catalogue, settings, content and pages are read through `'use cache'` functions tagged `catalog`, `settings`, `content` and `pages`. They live for hours. Admin Server Actions call `updateTag(...)` after each change, so the storefront updates immediately.
- Anything that depends on the visitor sits inside `<Suspense>` and is streamed into a pre-rendered static shell. That includes the cart count, account menu, cart, checkout, account pages and configurator prescriptions.
- Product, brand, category and legal pages are pre-rendered at build time with `generateStaticParams`, so the database must be reachable during the build. When there is nothing to pre-render, the list returns a `__none__` placeholder.
- After a cart change, actions call `refresh()` to re-render dynamic parts of the current page. Checkout instead calls `refresh()` followed by `redirect()` to the order page. Re-rendering `/checkout` with an empty cart would bounce the customer to `/cart`.

## Security measures (summary)

| Concern | Measure |
|---|---|
| Authorisation | Server-side role checks in every page, action, service and API route; `proxy.ts` is only a convenience |
| Admin exposure | No public admin sign-up; invitation-only staff; `noindex` on `/admin` and `/account`; disallowed in robots.txt |
| Price tampering | Prices recomputed from the database at cart read and order creation |
| Payment spoofing | Signature verification, a server-side Razorpay lookup, an amount check, signed webhooks, de-duplication |
| Medical data | Private bucket, 60-second signed links, a separate verifier permission, audited views, retention purge |
| Uploads | Size limits (4 MB prescriptions, 5 MB images), magic-byte sniffing, randomised keys, `nosniff`; product images must be JPG, PNG or WebP (never SVG) |
| Abuse | PostgreSQL-backed rate limits (sign-in and sign-up via Better Auth; checkout 10/10 min; payment start 20/10 min; prescription uploads 20/hour; lens finder 40/min; enquiry, review, newsletter and tracking forms per IP) |
| Browser | `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, strict referrer policy, permissions policy, HSTS in production |
| Secrets | Only `NEXT_PUBLIC_SITE_URL` is public; the Supabase service key, Razorpay secrets and auth secrets are server-only |
| Accountability | `AuditLog` for staff actions, sign-ins, payments and prescription access; `OrderStatusHistory` for orders |
| Order tracking | Needs both the order number **and** the checkout email or phone; a mismatch reveals nothing |

## Data model (main tables)

- **Identity:** `User` (role, isActive), `Session`, `Account`, `Verification`, `StaffInvitation`, `Address`, `CustomerNote`
- **Catalogue:**
  - `Brand`, `Category`, `Product` (base/sale price, power range, SEO), `ProductImage`;
  - `LensOption` (INDEX or COATING), `ProductLensOption` (per-product add-on), `PricingRule`, `SavedConfiguration`;
  - `Review`
- **Prescriptions:** `Prescription` (values, file key, status, consent, retention), `PrescriptionReview`
- **Commerce:**
  - `Cart` and `CartItem`, for a guest cookie or a user;
  - `Order`, holding snapshots of address and totals;
  - `OrderItem`, holding snapshots of product, options and price;
  - `OrderStatusHistory`, `OrderNote`;
  - `Payment`, `WebhookEvent`, `Shipment`;
  - `Coupon`, `CouponRedemption`
- **Content and operations:** `StoreSettings` (single row), `ContentBlock`, `Banner`, `Page`, `Enquiry`, `NewsletterSubscriber`, `Notification`, `AuditLog`, `RateLimitBucket`

Orders store **snapshots** (names, option labels, prices, address), so later catalogue or price edits never change past orders.

## Testing strategy

- **Unit tests:** pure logic, including pricing, totals, coupons, validation, permissions, order and prescription state machines, signatures and tokens, file sniffing, Markdown and the lens finder.
- **Integration tests:** real services against a dedicated PostgreSQL test database, with Next.js request APIs (`cookies`, `headers`, cache) and the session replaced by small in-memory fakes ([tests/support/next-mocks.ts](../tests/support/next-mocks.ts)). Razorpay is replaced by a fake `fetch`. These tests cover the security-critical paths end to end: ownership, idempotency, replay, forged signatures, amount mismatch, file access and retention.
- **End-to-end tests:** Playwright against a production build. These cover customer journeys, admin access control and the mobile layout. Signed-in sessions are created once, through the real registration and staff login forms.
