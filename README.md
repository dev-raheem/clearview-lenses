# ClearView Lenses

**See Better. Live Better.** – an online store for prescription spectacle lenses, built for an optical business in Lucknow, India (prices in ₹ INR).

Customers choose lenses (brand, index, coating), upload or type their prescription, and pay online with Razorpay or with cash on delivery. A qualified optician checks every prescription before the lenses are made. Staff run the store from a separate admin panel, and each staff role only sees what it needs.

**Live:** https://clearview-lenses.vercel.app (Vercel, functions in Mumbai; Supabase Postgres and private storage in Mumbai)

- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) – putting the store live (Vercel, Supabase, Razorpay, Resend) and the launch checklist
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – how it works inside: security model, order lifecycle, payments, prescriptions, caching

---

## Features

**Storefront**
- Black-and-champagne-gold design, responsive from 320px phones to wide screens, checked on mobile, tablet and laptop.
- **Light and dark mode.** It follows the device setting until the visitor picks one with the sun/moon switch (header, phone menu, admin bar). The choice is remembered, and there is no flash on load.
- Animations: the hero photo zooms slowly, info cards float, a lens-type ticker scrolls, sections fade up as you scroll, grids appear item by item, and cards and photos lift on hover. People who turn on "reduce motion" on their device get only a gentle fade.
- Placeholder photos (free [Unsplash License](https://unsplash.com/license), credited in [public/images/photos/CREDITS.md](public/images/photos/CREDITS.md)). Replace them with your own in the admin panel.
- Homepage sections: hero, trust badges, brands, lens finder, featured lenses, how it works, categories, reviews. Only real, approved reviews are shown.
- Lens catalogue with search, filters (brand, category, lens type, index, coating, price) and sorting. Brand and category pages.
- Product page with a configurator. Picking a lens index and coating updates the price live, and the price breakdown is shown. The link is shareable (`?index=1.67&coating=BLUE`).
- 5-step **lens finder** (lens type → usage → power → brand and budget → prescription) that recommends up to three lenses.
- Prescription options: upload a JPG/PNG/PDF, type in the values, reuse a saved prescription, or add it after ordering.
- Cart with configuration changes and coupons. Checkout with saved addresses, a serviceable-PIN check, **Razorpay** or **cash on delivery**.
- Customer account: orders with a status timeline, prescriptions, addresses, saved lens configurations, profile and password.
- Order tracking without signing in, using the order number plus the email or mobile number from checkout.
- Help page with FAQ, contact form, callback and quote requests, newsletter sign-up.
- WhatsApp click-to-chat and call buttons. Messages never contain prescription or personal data.
- SEO: per-page metadata, Open Graph, `sitemap.xml`, `robots.txt`, JSON-LD (Optician, Product, FAQ).

**Admin panel (`/admin`)**
- Dashboard, reports and analytics with CSV export.
- Products, categories, brands, lens configurations (index/coating options and pricing rules).
- Orders (status changes with history, notes, WhatsApp to the customer), payments, shipping.
- Coupons and discounts, customers, prescriptions (verification queue), reviews (moderation), enquiries.
- Homepage content and banners, CMS pages (About and legal pages, in a safe Markdown subset).
- Staff (invitation only), store settings, audit log.
- **5 staff roles** with least-privilege permissions: Super Admin, Admin, Order Manager, Prescription Verifier, Product Manager. There is no public admin sign-up.

**Security and privacy**
- Prescriptions are kept in **private storage** and opened only through **60-second signed URLs**. Only the customer who owns a prescription and staff with the prescription-file permission can open it, and every view is audited.
- Uploads are limited to 4 MB, and the file type is detected from the file's actual content.
- Prices, discounts and totals are always **recalculated on the server**. A payment counts as paid only after its Razorpay signature has been verified and the payment has been checked with the Razorpay API, or after a signed webhook. Webhooks are de-duplicated and safe to replay.
- Every admin page, server action and API route checks the user's role on the server.
- Rate limits on sign-in, checkout and forms. Security headers. An audit trail for staff actions.
- Prescription retention: a daily job deletes expired prescription files and values. Prescriptions linked to open orders are kept.

## Tech stack

| Area | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Cache Components, Server Actions), React 19, TypeScript |
| Styling | Tailwind CSS 4, Radix UI primitives, lucide icons, Inter + Manrope |
| Database | PostgreSQL with Prisma 7 (`@prisma/adapter-pg`) |
| Auth | Better Auth (email + password, database sessions) |
| Payments | Razorpay (REST API + Checkout.js), cash on delivery |
| Storage | Local disk (development) or Supabase Storage (production) |
| Email | Resend (production) or a local dev mailbox |
| Tests | Vitest (unit + integration against a real test database), Playwright (end to end) |

## Requirements

- Node.js 22 or newer
- PostgreSQL 15 or newer (local install, Docker or Supabase)

## Installation (local development)

```bash
# 1. Install dependencies (also generates the Prisma client)
npm install

# 2. Create two local databases: one for development, one for tests
createdb clearview_dev
createdb clearview_test

# 3. Configure environment variables
cp .env.example .env.local
#    Then edit .env.local: set DATABASE_URL and generate the two secrets:
#    openssl rand -base64 48   → BETTER_AUTH_SECRET
#    openssl rand -base64 48   → FILE_SIGNING_SECRET

# 4. Create the tables and load data
npx prisma migrate deploy   # apply migrations
npm run db:seed             # reference data: settings, brands, categories, lens options, products, pages
npm run db:seed:demo        # DEVELOPMENT ONLY: staff accounts for every role, customers, orders, prescriptions

# 5. Start the app
npm run dev                 # http://localhost:3000
```

The demo seed refuses to run when `NODE_ENV=production` or when the database is not on localhost. It creates these accounts, all with the password `ClearView@Demo2026`:

| Account | Role |
|---|---|
| owner@clearview.test | Super Admin |
| admin@clearview.test | Admin |
| orders@clearview.test | Order Manager |
| optician@clearview.test | Prescription Verifier |
| products@clearview.test | Product Manager |

Staff sign in at `/admin/login`. Customers register at `/register`.

In development, emails are not sent. They are saved locally and shown at **`/dev/mailbox`**, which returns 404 in production.

## Database setup

- The schema is in [prisma/schema.prisma](prisma/schema.prisma), and migrations are in [prisma/migrations/](prisma/migrations/).
- `prisma.config.ts` reads `DATABASE_URL` from `.env.local`, or from the file named in `DOTENV_CONFIG_PATH`.
- `npm run db:migrate` creates a new migration after a schema change (development). `npm run db:deploy` applies migrations (CI and production).
- `npm run db:seed` is idempotent. It only creates rows that don't exist yet and never overwrites your edits.
  - **Production-safe mode** is used automatically for any database that is not on `localhost`, or when `NODE_ENV=production`. Force a mode with `SEED_MODE=production` or `SEED_MODE=demo`; the seed prints which mode it used. In this mode it creates structure only: brands, categories, lens options, pricing rules and settings. The sample products are created **hidden** with sample prices. Warranty, returns, trust badges and contact details are left **empty or switched off**. Coupons are **not** created, and About/legal pages are created as **unpublished drafts**. Nothing appears on the live site until the owner has reviewed it and switched it on.
- `npm run db:reset` wipes the development database and re-seeds it, including demo data.

## Environment variables

All variables are documented in [.env.example](.env.example). Summary:

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `DATABASE_SSL_CA` | for Supabase | Provider's root CA (PEM); connections are then fully certificate-verified |
| `NEXT_PUBLIC_SITE_URL` | yes | Public URL, no trailing slash (links, SEO, emails) |
| `BETTER_AUTH_URL` | yes | Same as the site URL |
| `BETTER_AUTH_SECRET` | yes | Session signing secret, 32+ characters |
| `FILE_SIGNING_SECRET` | yes | Signs private file links, 32+ characters |
| `REQUIRE_EMAIL_VERIFICATION` | no | `true` blocks sign-in until the email is verified (enable once email works) |
| `STORAGE_DRIVER` | yes | `local` (development) or `supabase` (production) |
| `STORAGE_LOCAL_ROOT` | local only | Folder for local files (default `./storage`) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | supabase only | Server-side storage access. Never exposed to the browser |
| `SUPABASE_PRIVATE_BUCKET`, `SUPABASE_PUBLIC_BUCKET` | supabase only | Private bucket for prescriptions, public bucket for product images |
| `EMAIL_PROVIDER` | yes | `console` (dev mailbox) or `resend` |
| `RESEND_API_KEY`, `EMAIL_FROM` | resend only | Resend API key and a sender on your verified domain |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | for online payment | Leave empty to disable online payment. COD still works |
| `CRON_SECRET` | other hosts only | Bearer token for running the prescription-retention job outside Vercel (on Vercel the job is private and needs no secret) |
| `SUPER_ADMIN_PASSWORD` | no | Only read by `npm run admin:create` |

Only `NEXT_PUBLIC_SITE_URL` reaches the browser. Every other variable is server-only.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 3000 |
| `npm run build` / `npm start` | Production build / serve the build |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript checks |
| `npm run db:migrate` | Create and apply a migration (development) |
| `npm run db:deploy` | Apply pending migrations (CI and production) |
| `npm run db:seed` | Reference data (safe in production, see above) |
| `npm run db:seed:demo` | Demo staff, customers and orders (local only) |
| `npm run db:reset` | Wipe and re-seed the development database |
| `npm run admin:create -- --email … --name "…"` | Create the first Super Admin |
| `npm run art:generate` | Regenerate the SVG lens artwork in `public/images` |
| `npm test` | All Vitest tests (unit + integration) |
| `npm run test:unit` / `npm run test:integration` | One Vitest group |
| `npm run test:e2e` | Playwright end-to-end tests |
| `npm run cf:build` / `cf:preview` / `cf:deploy` | Cloudflare Workers build, local preview and deploy (experimental, see limitations) |

## Admin setup

There is no public admin registration. To create the first account:

```bash
npm run admin:create -- --email owner@yourstore.in --name "Store Owner"
```

- If `SUPER_ADMIN_PASSWORD` is set, it is used. Otherwise a strong password is generated and **printed once**, so store it in a password manager.
- If a customer account with that email already exists, add `--promote` to turn it into a Super Admin.
- Sign in at `/admin/login`. Other staff are invited from **Admin › Staff**. They receive an email link (valid for a limited time) to set their password, and their role is fixed by the invitation.

Before launch, go through the **launch checklist** in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#launch-checklist).

## Testing

You need `.env.test` (it is git-ignored). Its `DATABASE_URL` **must contain "test"**, otherwise the tests refuse to run:

```dotenv
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/clearview_test"
NEXT_PUBLIC_SITE_URL="http://localhost:3100"
BETTER_AUTH_URL="http://localhost:3100"
BETTER_AUTH_SECRET="test-secret-at-least-32-characters-long-xxxxx"
FILE_SIGNING_SECRET="test-file-secret-at-least-32-characters-xxxxx"
STORAGE_DRIVER="local"
STORAGE_LOCAL_ROOT="./storage-test"
EMAIL_PROVIDER="console"
```

- **Unit tests** (`tests/unit`): pricing engine, coupons and totals, validation, permissions and order status, security helpers (Razorpay signatures, signed tokens, file sniffing, WhatsApp links), Markdown renderer, lens finder.
- **Integration tests** (`tests/integration`): run the real services against the test database. They cover cart pricing and ownership, checkout, coupons and the COD limit; Razorpay checkout, webhooks, replays, forged signatures and refunds (with a mocked Razorpay API); and prescription storage, signed-file access, review transitions, order status sync, retention, the cron secret and the Vercel schedule entry point.
- **End-to-end tests** (`tests/e2e`): Playwright migrates and seeds the test database, then builds and serves the app on port 3100. They cover:
  - registration and staff sign-in;
  - catalogue filters and search;
  - live configurator price and the cart;
  - full COD checkout and order tracking;
  - SEO files and structured data;
  - private-file and admin access control;
  - role-based access denial;
  - mobile layout.

The end-to-end run writes its build to `.next`, so run `npm run build` again before `npm start`. First-time setup: `npx playwright install chromium`.

Current status: **109 Vitest tests and 25 Playwright tests pass.**

## Folder structure

```
prisma/
  schema.prisma            database schema (39 models)
  migrations/              SQL migrations
  seed.ts                  reference data (production-safe)
scripts/
  create-super-admin.ts    first admin account
  seed-demo.ts             local demo data
  generate-lens-art.mjs    product artwork
src/
  proxy.ts                 fast redirect for signed-out visitors (real checks happen on the server)
  app/
    (store)/               storefront: home, lenses, brands, categories, lens-finder, cart,
                           checkout, account/*, help, track-order, legal, auth pages
    admin/
      login/, invite/      staff sign-in and invitation acceptance
      (panel)/             the 19 admin sections
    api/
      auth/[...all]        Better Auth
      webhooks/razorpay    Razorpay webhook (signature-verified, de-duplicated)
      files/signed         serves private files for a valid signed token (local storage)
      prescriptions/       prescription upload and file access
      cron/prescription-retention   daily retention job (private Vercel Schedule; CRON_SECRET elsewhere)
      admin/               media upload, report export
      health               database health check
    dev/mailbox            development email viewer (404 in production)
    sitemap.ts, robots.ts
  components/
    store/, account/, admin/, shared/, ui/
  lib/
    auth/                  Better Auth config, session helpers, permission matrix
    services/              business logic (catalog, cart, orders, payments, prescriptions, admin/*)
    actions/               server actions (validation + rate limit → services)
    pricing/               pure pricing engine shared by browser and server
    payments/razorpay.ts   Razorpay REST client and signature checks
    storage/               local / Supabase storage drivers
    security/              rate limiting, signed tokens, file sniffing, origin checks
    email/                 templates and delivery (Resend / dev mailbox)
    finder/                lens finder recommendations
    orders/status.ts       order status rules and labels
    validation/            zod schemas
tests/
  unit/, integration/, e2e/, support/
vercel.json                daily prescription-retention schedule (private function target)
```

## Known limitations

1. **Integrations have not been tested with real accounts.** Razorpay, Resend and Supabase Storage are fully built, but no live credentials were available. Razorpay is covered by integration tests that mock its API, while the in-browser Checkout.js popup has not been exercised. Test each one in its test/sandbox mode before launch (see [DEPLOYMENT.md](docs/DEPLOYMENT.md)).
2. **Refunds are issued in the Razorpay dashboard.** The store records them automatically from the `refund.processed` webhook, but has no "refund" button of its own.
3. **Shipping has no courier integration.** Staff enter the courier name, tracking number and tracking link by hand.
4. **Prescriptions are never read automatically.** Every prescription is checked by a person with the Prescription Verifier role. This is deliberate.
5. **Unknown product, brand or category URLs show the 404 page with HTTP status 200** and a `noindex` tag. Under Cache Components, a not-found result inside a streamed page cannot change the status code once streaming has started. Search engines will not index these pages.
6. During `npm run dev`, admin and account pages log **"instant navigation" warnings**. This is a development-only check and does not affect the production build.
7. **The page editor has no live preview.** CMS pages use a safe Markdown subset (headings, paragraphs, lists, bold, italic, links).
8. **Replaced product images are not removed from storage.** Remove them in the Supabase dashboard if storage space matters.
9. **The retention schedule's function name is unconfirmed until the first deploy.** The job is a private Vercel Schedule (`function` target). Its name follows Vercel's Next.js example but could not be checked without the Vercel CLI. A mismatch makes the deployment fail rather than skip the job. Vercel Schedules is also in beta and must be enabled for your team. See [DEPLOYMENT.md](docs/DEPLOYMENT.md#5-scheduled-prescription-retention).
10. **Rate limits are stored in PostgreSQL.** That suits one store. Very high traffic would call for a dedicated store such as Redis.
11. **Local file storage only works on a single server.** On Vercel the filesystem is temporary, so `STORAGE_DRIVER=supabase` is required.
12. **Cloudflare Workers is prepared but does not work yet.** Pages built with Cache Components hang in the Workers runtime until the OpenNext adapter supports them. See [DEPLOYMENT.md](docs/DEPLOYMENT.md#cloudflare-workers-prepared-not-usable-yet).
