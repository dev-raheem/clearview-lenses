# Deployment guide

This guide puts ClearView Lenses live on **Vercel** with these services:

- **Supabase** for PostgreSQL and file storage
- **Razorpay** for online payments
- **Resend** for email

Other hosts work too. The app is a standard Next.js 16 Node.js server (`npm run build && npm start`), as long as it has PostgreSQL and S3-like private storage. The storage driver here targets Supabase.

> **Status:** each integration is implemented but has **not** been tested with real credentials. Use test/sandbox mode first, and work through [Verify each integration](#verify-each-integration) before taking real orders.

---

## 1. Supabase (database and storage)

> **Quickest path:** with the project linked (`vercel link`), run `vercel integration add supabase --billing-plan free --meta region=bom1`. It creates the database in Mumbai and adds the `POSTGRES_*` and `SUPABASE_*` variables to the project; copy `POSTGRES_URL` into `DATABASE_URL`. The steps below are the manual alternative.

1. Create a project. Pick the **Mumbai (ap-south-1)** region, close to Lucknow customers.
2. Under **Project Settings › Database › Connection string**, copy two URLs:
   - **Transaction pooler** (port 6543). The app uses this one: it goes into `DATABASE_URL` on Vercel.
   - **Session pooler or direct connection** (port 5432). Use it for migrations and seeding from your machine. Migrations need a session connection.
3. Under **Storage**, create two buckets:
   - `prescriptions`: **Private**. Do not add public policies. The app reaches it only with the server-side service-role key and hands out 60-second signed links.
   - `media`: **Public**. Product and banner images go here.
4. Under **Project Settings › API**, copy the project URL (`SUPABASE_URL`) and the **service_role** key (`SUPABASE_SERVICE_ROLE_KEY`). The service_role key bypasses all access rules: put it only in Vercel's server environment variables, never in code or in a `NEXT_PUBLIC_` variable.
5. Turn on backups that suit your plan. Point-in-time recovery is recommended once orders are live.

### Create the tables, reference data and first admin

Run these from your machine with the **session or direct** URL:

```bash
export DATABASE_URL="postgresql://postgres.xxxx:PASSWORD@aws-0-ap-south-1.pooler.supabase.com:5432/postgres"

npx prisma migrate deploy
npm run db:seed          # production-safe for any non-local database (prints the mode it used)
npm run admin:create -- --email owner@yourstore.in --name "Store Owner"
```

`admin:create` prints a generated password once, unless `SUPER_ADMIN_PASSWORD` is set. Store it in a password manager.

**Never run `npm run db:seed:demo` against production.** It refuses non-local databases anyway.

Run `npx prisma migrate deploy` again whenever a new release contains migrations, before or as part of deploying it.

## 2. Vercel

1. Import the Git repository. Vercel detects Next.js. Leave the build command as `npm run build`. `postinstall` generates the Prisma client.
2. **Settings › General › Node.js version**: 22.x or newer.
3. **Settings › Functions › Region**: Mumbai (`bom1`), next to the database.
4. **Settings › Environment Variables** (Production, and Preview if you use it):

| Variable | Value |
|---|---|
| `DATABASE_URL` | Supabase **transaction pooler** URL (port 6543) |
| `DATABASE_SSL_CA` | Supabase's root CA certificate ([prod-ca-2021.crt](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt)). Without it, node-postgres rejects Supabase's certificate ("self-signed certificate in certificate chain"); with it, every connection is fully verified |
| `NEXT_PUBLIC_SITE_URL` | `https://www.yourstore.in` (no trailing slash) |
| `BETTER_AUTH_URL` | Same as above |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 48` |
| `FILE_SIGNING_SECRET` | `openssl rand -base64 48` (a different value) |
| `STORAGE_DRIVER` | `supabase` |
| `SUPABASE_URL` | `https://xxxx.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key |
| `SUPABASE_PRIVATE_BUCKET` | `prescriptions` |
| `SUPABASE_PUBLIC_BUCKET` | `media` |
| `EMAIL_PROVIDER` | `resend` (`console` until Resend is set up; production then skips emails and logs a warning) |
| `RESEND_API_KEY` | from Resend |
| `EMAIL_FROM` | `ClearView Lenses <orders@yourstore.in>` |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | start with `rzp_test_…` keys |
| `RAZORPAY_WEBHOOK_SECRET` | the secret you set on the webhook (step 4) |
| `CRON_SECRET` | not needed on Vercel (the retention job is private); only for running it from another host |
| `REQUIRE_EMAIL_VERIFICATION` | `false` until email works, then `true` |

5. **The database must be reachable during the build.** Product, brand, category and legal pages are pre-rendered from the database at build time.
6. Deploy, then add your domain under **Settings › Domains**. If the final URL differs from what you entered in step 4, update `NEXT_PUBLIC_SITE_URL` and `BETTER_AUTH_URL` and redeploy.
7. Check `https://your-domain/api/health`. It returns `{"status":"ok"}` when the database is reachable, and status 503 otherwise.

`STORAGE_DRIVER=local` must not be used on Vercel: the filesystem there is temporary and not shared between instances.

## 3. Resend (email)

1. Add your domain in Resend and create the DNS records it shows (SPF, DKIM, and optionally DMARC) at your DNS provider. Wait until Resend reports the domain as verified.
2. Create an API key with sending access and set `RESEND_API_KEY`, `EMAIL_FROM` (an address on the verified domain) and `EMAIL_PROVIDER=resend`. Redeploy.
3. The store sends these emails:
   - welcome, email verification, password reset;
   - order confirmation, payment received, shipped, delivered, cancelled;
   - prescription received, needs correction, verified;
   - staff invitation.

   Every email is recorded in the `notification` database table with its status (SENT, FAILED or SKIPPED) and any error message.
4. Once a test email arrives, set `REQUIRE_EMAIL_VERIFICATION=true`, so new customers must verify their email before signing in.

## 4. Razorpay (online payments)

1. Complete Razorpay account activation (KYC). Until then, use **Test Mode** keys only.
2. **Settings › API Keys**: generate keys and set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. Only the key ID is ever sent to the browser.
3. **Settings › Webhooks › Add new webhook**:
   - URL: `https://your-domain/api/webhooks/razorpay`
   - Secret: a long random string, which also goes into `RAZORPAY_WEBHOOK_SECRET`
   - Active events: `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`
4. Redeploy. In **Admin › Settings**, make sure online payment is enabled.

How payment works: the server creates the Razorpay order for the server-calculated total. After Checkout.js returns, the server checks the signature, fetches the payment from Razorpay, captures it if it is only authorised, and checks the amount. Only then is the order marked paid. The webhook does the same independently, so an order is still marked paid if the customer closes the tab. Duplicate webhook deliveries are ignored.

**Refunds** are issued from the Razorpay dashboard. The `refund.processed` webhook updates the order and payment status in the store.

Switch to **Live Mode** keys only after the test run in [Verify each integration](#verify-each-integration). The live webhook has its own secret: create it in Live Mode and update `RAZORPAY_WEBHOOK_SECRET`.

## 5. Scheduled prescription retention

`vercel.json` defines a daily Vercel Schedule at 02:30 IST that calls a **private function**:

```json
"functions": {
  "src/app/api/cron/prescription-retention/route.ts": { "experimentalTriggers": [{ "type": "schedule/v1beta" }] }
},
"schedules": {
  "prescription-retention": { "schedule": "30 2 * * *", "timezone": "Asia/Kolkata", "function": "api/cron/prescription-retention" }
}
```

- The job deletes the files and clears the power values of prescriptions whose retention period has ended. The period is **Admin › Settings › Prescription retention days**, 730 by default. Prescriptions linked to orders that are still open are kept. The job is safe to run more than once.
- The `schedule/v1beta` trigger gives the function **no public URL**: only Vercel's scheduler can invoke it, so no secret is needed. As a second safeguard, the scheduled entry point is refused when the app is not running on Vercel, and limited to a few runs per hour.
- **Vercel Schedules is in beta.** Deploying a `schedules` entry or a `schedule/v1beta` trigger fails unless Schedules is enabled for your Vercel team.
- **Check the first deployment.** The function name `api/cron/prescription-retention` follows Vercel's Next.js example (`app/api/cleanup/route.ts` → `api/cleanup`), but it could not be confirmed here, because that needs the Vercel CLI and a linked project. If it does not match the build output, Vercel **fails the deployment** rather than skipping the job. To check beforehand, run `vercel build` and look for `.vercel/output/functions/api/cron/prescription-retention.func`.
- New schedules are active in Production and inactive in Preview.
- To run it now: **Vercel › Project › Schedules › prescription-retention › Run Schedule**, or `vercel schedules invoke prescription-retention`. Run history is under `vercel schedules executions list prescription-retention`.
- **Other hosts:** set `CRON_SECRET` and call `GET /api/cron/prescription-retention` daily with the header `Authorization: Bearer <CRON_SECRET>`, from any scheduler (cron, GitHub Actions, and so on). Without `CRON_SECRET` set, that endpoint refuses every call with status 503.

## Cloudflare Workers (prepared, not usable yet)

The repository holds a ready Cloudflare configuration, using the OpenNext adapter:
- `wrangler.jsonc`
- `open-next.config.ts`
- `cloudflare/worker.ts`, which adds the daily retention cron
- `npm run cf:build`, `cf:preview` and `cf:deploy`
- a database client that opens one connection per request on Workers, as Cloudflare requires

**It does not work yet.** I tested it on 12 Dec 2026 with `@opennextjs/cloudflare` 1.21.0 and Next.js 16.5.1:

- The build succeeds at 4.3 MiB compressed. That needs the **Workers Paid** plan: the free plan's limit is 3 MiB, and its 10 ms CPU allowance per request is too small for page rendering and password hashing.
- API routes, the sitemap and image optimisation work in Cloudflare's runtime.
- **Every page that uses Cache Components hangs.** Next.js reports *"cannot guarantee that Cache Components will run as expected due to the current runtime's implementation of `setTimeout()`"*, and OpenNext lists Cache Components as not fully supported ([tracking PR](https://github.com/opennextjs/opennextjs-cloudflare/pull/1318)).

Once OpenNext supports Cache Components, finishing the setup needs:
- an R2 or KV incremental cache plus a tag cache (see the [OpenNext caching guide](https://opennext.js.org/cloudflare/caching));
- a Hyperdrive binding named `HYPERDRIVE`, pointing at the Supabase database;
- the variables in section 2, set in the Cloudflare dashboard;
- `npm run cf:deploy`.

Until then, deploy on Vercel (above), or on any host that runs `npm run build && npm start` with Node.js 22+.

## Verify each integration

Do these in Razorpay **Test Mode**, with real email delivery:

1. Register a customer with your own email address. The verification email arrives, and the link signs you in.
2. Upload a prescription photo. It appears in **Admin › Prescriptions**.
   - Sign in as a Prescription Verifier and open the file. The link stops working after about a minute.
   - An Admin or Order Manager **cannot** open the file.
3. Place an order with **Razorpay** and pay with a test UPI ID or card. The order becomes Paid, and the confirmation and payment emails arrive. **Razorpay › Webhooks** shows a 200 response.
4. Start a payment, then close the popup. The order stays "Payment pending", and the customer can pay later from the order page.
5. Refund the test payment in Razorpay. The order shows Refunded after the webhook arrives.
6. Place a **cash on delivery** order. Move it through the stages in **Admin › Orders** and check the customer emails and the order timeline.
7. Run the retention job from **Vercel › Schedules › Run Schedule** (see above). The run shows as successful in the schedule's history.
8. Open `https://your-domain/sitemap.xml` and `/robots.txt`, then submit the sitemap in Google Search Console.

## Launch checklist

The production seed leaves claims and contact details **empty** on purpose. Fill in or switch on only what the business can actually honour.

**Admin › Settings**
- [ ] Business name, phone, WhatsApp number (with country code, e.g. `91XXXXXXXXXX`), email, address, GSTIN
- [ ] Serviceable PIN code prefixes (default `226`, `227`) and service locations
- [ ] GST rate and whether prices include tax, shipping fee, free-shipping threshold
- [ ] Cash on delivery on/off and its maximum order value; online payment on/off
- [ ] Warranty (months and text) and returns/remake policy: **only if you offer them**. They appear on product pages and in the FAQ.
- [ ] Trust badges: switch on only the ones that are true (e.g. "Secure checkout" only once Razorpay is live)
- [ ] Prescription retention period
- [ ] Social links (shown only when filled in)

**Content**
- [ ] **Admin › Pages**: review the About, Privacy, Terms and Returns drafts (ideally with a lawyer), then **publish** them. Footer and menu links appear once a page is published.
- [ ] **Admin › Homepage**: hero text, announcement bar, banners

**Catalogue**
- [ ] **Admin › Products**: the sample products are **hidden** and have **sample prices**. Set real prices, upload real photos, then activate each one. Delete the ones you don't sell.
- [ ] **Admin › Lens Configurations**: index/coating options, price add-ons, and pricing rules (e.g. a surcharge or "quote required" for high powers)
- [ ] **Admin › Coupons**: create real offers, if any

**Team and security**
- [ ] Invite staff from **Admin › Staff** with the narrowest role each person needs
- [ ] The Super Admin password is stored safely, and there are no other Super Admins than needed
- [ ] `REQUIRE_EMAIL_VERIFICATION=true` once email works
- [ ] Razorpay switched to Live keys with a live webhook secret
- [ ] Database backups enabled

## Operating the store

- **Logs:** Vercel › Deployments › Functions / Logs. Email failures, webhook problems and skipped emails are logged with masked email addresses. Prescription values are never logged.
- **Audit:** **Admin › Audit Log** records staff sign-ins (and refused ones), prescription reviews and file views, payments, and changes to settings, staff, catalogue, coupons and content. Order status changes are kept in each order's status history, with the staff member who made them.
- **Health:** `/api/health` for uptime monitoring.
- **Updates:** apply migrations (`npx prisma migrate deploy` with the session URL), then deploy.
