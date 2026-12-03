# ChatSeller

ChatSeller is a mobile-first SaaS shop assistant for small businesses that sell through WhatsApp. This repository is being built phase by phase. **Phases 1 and 2 are implemented locally:** project setup, Supabase email/Google auth, business onboarding, product/variant catalog, private product photos, CSV import, FAQs, and low-stock alerts. WhatsApp and AI integrations are not implemented yet.

Track implementation status, verification, and remaining external setup in [`PROGRESS.md`](./PROGRESS.md). Update it at the end of each phase.

## Project structure

```text
package.json
tsconfig.json
.env.example
PROGRESS.md
src/
  app/
    auth/callback/route.ts       # OAuth/email confirmation callback
    auth/signout/route.ts        # Sign out
    dashboard/                   # Business workspace and profile
      business/[id]/products/    # Products, variants, stock, and CSV import
      business/[id]/faqs/        # FAQ management
    login/                       # Email/password and Google login/signup
      login-form.tsx
    onboarding/business/         # Business profile setup
    globals.css
    layout.tsx
    page.tsx                     # Public landing page
  lib/supabase/
    client.ts                    # Browser Supabase client
    server.ts                    # Server Component/Route Handler client
  lib/catalog/
    csv.ts                       # CSV parser and catalog validation
    csv.test.ts                  # Focused CSV parser tests
  proxy.ts                       # Refresh Supabase auth cookies (Next.js 16)
supabase/
  migrations/
    202612020001_initial_schema.sql
README.md
```

Planned folders as the later phases are implemented: `src/app/dashboard/{inbox,orders,customers,analytics,billing,admin}`, `src/app/api/{webhooks,whatsapp}`, `src/lib/{ai,whatsapp,validation}`, and `src/components/`.

## Complete database schema

The full SQL definition is in [`supabase/migrations/202612020001_initial_schema.sql`](./supabase/migrations/202612020001_initial_schema.sql). It creates the following tables and core relationships:

- `users`: mirrors Supabase Auth users; includes the platform-admin flag.
- `businesses`, `business_memberships`, `business_settings`: business profiles, multi-user access, delivery/policy/payment settings, and bot preferences.
- `whatsapp_connections`: business WhatsApp identifiers and encrypted access-token bytes. Browser roles receive no table privileges; server-side encryption is required before writing tokens.
- `products`, `product_variants`, `faqs`: product catalog, size/color stock, and business FAQs.
- `customers`, `conversations`, `messages`: per-business customer threads, takeover state, media metadata, and provider-message idempotency.
- `orders`, `order_items`: customer, delivery, payment, status, item snapshots, and currency/price data.
- `plans`, `subscriptions`, `usage_logs`: configurable plans, billing periods, and per-message/token cost tracking.
- `payment_proofs`, `broadcasts`, `audit_logs`: manual payment review, campaign metadata, and administrative/business audit records.

The migration includes indexes, checks, foreign keys (including composite business-scoping constraints), updated-at triggers, a user-profile trigger, private product-image storage bucket policies, and RLS. Business rows are visible only to members; all business-scoped data uses the business membership helper. Business creation is a single authenticated database function, so a client cannot create an orphaned business or assign itself to someone else’s business. Platform admin status must only be granted by a trusted operator.

Apply `supabase/migrations/202612020001_initial_schema.sql` in the Supabase SQL Editor. Do not edit an applied migration or re-run a modified schema against production data; add a new forward-only migration instead.

## Environment variables

Use `.env.local` for local secrets. It is ignored by Git. If it does not exist, copy `.env.example` once; otherwise edit your existing `.env.local` without overwriting its values.

| Variable | Needed when | Where it comes from |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Phase 1 | Supabase project URL, Project Settings → API Keys |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Phase 1 | Supabase **Publishable key** (`sb_publishable_...`), Project Settings → API Keys |
| `SUPABASE_SECRET_KEY` | Later trusted server-side jobs/admin operations | Supabase **Secret key** (`sb_secret_...`), Project Settings → API Keys; server-only and bypasses RLS |
| `APP_BASE_URL` | Later callback/webhook/template URLs | Your local or deployed application origin |
| `WHATSAPP_APP_SECRET` | Phase 3 webhook signature verification | Meta for Developers → your app → **App settings → Basic → App secret** |
| `WHATSAPP_VERIFY_TOKEN` | Phase 3 webhook subscription handshake | A random string you generate; enter the exact same value in Meta's webhook setup |
| `WHATSAPP_API_VERSION` | Phase 3 WhatsApp Cloud API requests | Pin a currently supported Graph API version from Meta's Graph API changelog, e.g. the `vNN.0` format |
| `WHATSAPP_ACCESS_TOKEN_ENCRYPTION_KEY` | Phase 3 storing business WhatsApp tokens | Generate 32 cryptographically random bytes and base64 encode them; store in hosting secrets |
| `GEMINI_API_KEY` | Phase 3 AI replies | Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey) |
| `GEMINI_MODEL` | Phase 3 AI replies | A supported Gemini model identifier available to your API key |
| `CRON_SECRET` | Scheduled jobs | A random secret you generate for cron endpoint authentication |

Only the two `NEXT_PUBLIC_` values are intentionally exposed to the browser. Supabase's publishable key is designed for browser use and still relies on the user's session and RLS for data access. The Supabase secret key is highly privileged, bypasses RLS, and must never be exposed to a browser. OAuth provider credentials are configured in Supabase Auth and Google Cloud Console, not in this app’s frontend environment.

Supabase dashboard instructions: open **Project Settings → API Keys** (in some dashboard layouts shown as **Settings → API Keys**). Copy **Project URL** and the **Publishable key** into the two `NEXT_PUBLIC_` entries. You do not need to configure the Supabase secret key for Phase 1; add it only when a later server-only feature actually needs privileged access. If an older tutorial calls the values `anon` and `service_role`, those are the legacy key names; use the current publishable/secret pair in this project.

Generate a cryptographically random encryption key in PowerShell:

```powershell
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$bytes = New-Object byte[] 32
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes)
$rng.Dispose()
```

Use the output for `WHATSAPP_ACCESS_TOKEN_ENCRYPTION_KEY`; generate independent random values for the verify/cron secrets. To make a verify token in PowerShell, generate 32 random bytes and use the hexadecimal output:

```powershell
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$bytes = New-Object byte[] 32
$rng.GetBytes($bytes)
[BitConverter]::ToString($bytes).Replace("-", "").ToLowerInvariant()
$rng.Dispose()
```

### Getting the WhatsApp values

- **`WHATSAPP_APP_SECRET`** — In [Meta for Developers](https://developers.facebook.com/apps/), select your app, open **App settings → Basic**, and reveal/copy **App secret**. This is different from the WhatsApp access token. Keep it server-only; it is used later to validate webhook request signatures.
- **`WHATSAPP_VERIFY_TOKEN`** — Meta does not issue this value. Generate your own random string with the command above. Later, enter the same exact string in `.env.local`/Vercel and the Meta webhook configuration. The webhook uses it for the one-time callback verification handshake.
- **`WHATSAPP_API_VERSION`** — This is a version label, not a credential. Check Meta's [Graph API changelog](https://developers.facebook.com/docs/graph-api/changelog/) when implementing the integration, then pin a version Meta currently supports in the `vNN.0` format. Do not copy a version number from an old tutorial.
- **`WHATSAPP_ACCESS_TOKEN_ENCRYPTION_KEY`** — Generate 32 random bytes with the first PowerShell command above and base64 encode them. It is an app-owned encryption key, not a Meta value. Keep a secure backup: losing it means previously encrypted WhatsApp tokens cannot be decrypted.
- **`GEMINI_API_KEY`** — Create/copy a key from [Google AI Studio API keys](https://aistudio.google.com/apikey). Keep it server-only; never add a `NEXT_PUBLIC_` prefix.

Phase 1 and Phase 2 do not yet read or require the server-only WhatsApp, Gemini, Supabase secret, or cron variables.

## Phase 1: local setup and test

Use Node.js 22.6 or newer and npm.

1. Create a Supabase project and copy its project URL and publishable key from **Project Settings → API Keys**.
2. In Supabase **SQL Editor**, open `supabase/migrations/202612020001_initial_schema.sql`, paste its full contents, and run it. This creates the tables, RLS policies, and private `product-images` bucket used by the app.
3. In Supabase **Authentication → URL Configuration**, set the local site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` to the redirect allow list.
4. To enable Google login:
   - In Google Cloud Console, configure the OAuth consent screen. While the app is in testing mode, add your Google account as a test user.
   - Create an OAuth client ID of type **Web application**.
   - In the OAuth client, add `http://localhost:3000` as an authorized JavaScript origin. Add your production app origin after deployment.
   - For its authorized redirect URI, use the exact callback URL displayed for Google in Supabase **Authentication → Providers → Google**. This is the Supabase project callback (usually `https://<project-ref>.supabase.co/auth/v1/callback`), not the app's `/auth/callback` URL.
   - Copy the Google client ID and client secret into the Google provider settings in Supabase, enable the provider, and save.
   - Keep `http://localhost:3000/auth/callback` in Supabase's redirect allow list. Add the production app callback there after deployment.
   - The login page's **Continue with Google** button uses this provider. Email/password sign-in works independently.
5. If you do not already have `.env.local`, copy `.env.example` to it. Fill `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Do not overwrite an existing `.env.local` that contains your keys.
6. Install dependencies and start the app:

   ```powershell
   npm install
   npm run dev
   ```

7. Open `http://localhost:3000`, choose **Start your free trial**, create an account, and confirm the email if Supabase email confirmation is enabled. Then sign in.
8. Complete the business profile form. The dashboard should show the business; open its profile to verify that saved details and policies persisted.
9. In Supabase Table Editor, verify the `users`, `businesses`, `business_memberships`, and `business_settings` rows. With a second account, confirm the first account’s business cannot be read through the authenticated API.
10. Run project checks:

   ```powershell
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

### Troubleshooting Supabase login

- If login says it could not reach Supabase / `Failed to fetch`, confirm that `NEXT_PUBLIC_SUPABASE_URL` is the project URL and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is the publishable key from that **same** Supabase project. Do not use the secret key in the browser.
- Confirm the Supabase project is active and your computer can reach it. You can open `https://<project-ref>.supabase.co/auth/v1/health` in a browser; a successful response confirms the Auth endpoint is reachable.
- After editing `.env.local`, stop and restart `npm run dev`. Next.js reads these public environment variables when the dev server starts.
- If email/password returns an authentication error rather than a fetch error, verify the account exists and confirm its email if email confirmation is enabled.
- If Google login reports that the provider is unsupported, enable Google in Supabase **Authentication → Providers**. If Google reports a redirect URI mismatch, compare the Google Cloud authorized redirect URI with the exact callback URL shown by Supabase. The app callback (`/auth/callback`) must separately be allowed in Supabase URL Configuration.
- Do not paste or share your Supabase keys, Google client secret, or `.env.local` contents when troubleshooting.

### Troubleshooting hydration warnings

If the mismatch specifically names an unexpected `katalonextensionid` attribute on `<html>`, the Katalon browser extension injected it before React loaded. The root layout suppresses attribute warnings on that one element; for a clean browser test, disable the extension for localhost or use a clean browser profile. This does not suppress hydration warnings inside the app's page content.

## Phase 2: catalog and FAQ test

Phase 2 uses the existing `products`, `product_variants`, and `faqs` tables, storage bucket, and RLS policies from the initial migration; **no additional database migration is needed**. Make sure that migration has already been applied.

1. Sign in, open the business profile, and choose **Manage products**.
2. Create a product with a price and currency. Add one or more JPEG, PNG, or WebP photos (maximum 5 MB each), then edit it, toggle its active state by editing, and delete it.
3. Add, edit, deactivate, and delete variants. Verify that size/color/SKU and stock changes persist after a reload.
4. Verify the dashboard displays active variants with five or fewer items as low-stock alerts and links to the product catalog.
5. Download the CSV template. Fill `name` and `price`; optional columns are `description`, `currency` (defaults to PKR), `category`, `size`, `color`, `stock_quantity`, `sku`, and `is_active`. Use multiple rows with the same product fields to define its variants. Upload the CSV and confirm products/variants appear. Invalid files are rejected with row-specific messages; a database failure may leave already imported products in place, which the UI reports.
6. Open **Manage FAQs** and test add/edit/activate/deactivate/delete, then reload to verify persistence.
7. Test a second business account: it must not be able to read or change the first business’s products, images, variants, or FAQs.
8. Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build`.

For production, also test that unauthenticated users are redirected from the dashboard, invalid business types/profile values are rejected by the database function, and Google/email confirmation callbacks return to `/dashboard`.

## WhatsApp Cloud API credentials (used in Phase 3)

1. Create a Meta developer app with the business use case and add the **WhatsApp** product.
2. Use **WhatsApp → API Setup** to select a Business Portfolio/WABA and a test sender. Add your own number as a test recipient.
3. Record the **Phone Number ID** and **WhatsApp Business Account ID**. The temporary access token shown in API Setup is for testing only.
4. For a live number, create a Meta Business System User, assign the WABA and phone number, and grant the required WhatsApp messaging/management permissions. Generate a long-lived token and store it as a business credential through the app’s encrypted server-side path; do not put it in `.env.local` or browser code.
5. Once the webhook phase exists, expose the local Next.js app with `ngrok http 3000`, register the HTTPS callback URL ending in `/api/webhooks/whatsapp` in Meta’s Webhooks configuration, and enter the same `WHATSAPP_VERIFY_TOKEN`. Subscribe to the WhatsApp `messages` field. Keep the Meta app secret on the server for signature verification.

The webhook endpoint, token encryption/decryption code, message send flow, and ngrok integration are **not implemented yet**.

## Vercel deployment

1. Push the project to a private GitHub repository and import it into Vercel.
2. Set the project root to the repository root and use Vercel’s Next.js defaults.
3. In Vercel Project → Settings → Environment Variables, set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `APP_BASE_URL` for the relevant environments. Add later-phase server secrets only after those integrations are implemented.
4. In Supabase Auth URL Configuration, set the production site URL and add the Vercel deployment URL and custom domain callback `/auth/callback`.
5. Apply the migration to the intended Supabase project before deploying. Keep production and preview databases/credentials separate.
6. Deploy, then test email signup/confirmation, sign-in/sign-out, profile creation, RLS isolation using a second account, and the deployed build logs.
7. Add a custom domain and update Supabase’s redirect allow list. Never put the Supabase secret key, WhatsApp tokens, Gemini key, or encryption key in a `NEXT_PUBLIC_` variable.

## Planned phases

1. **Phase 1 — Setup, database, auth, business profile:** implemented; live Supabase account/RLS test remains external.
2. **Phase 2 — Catalog:** product/variant CRUD, private image upload, CSV import, FAQ CRUD, low-stock alerts implemented locally; live Supabase storage/RLS tests remain external.
3. **Phase 3 — WhatsApp and AI:** signed webhook, idempotent inbound handling, knowledge-grounded short replies, media capture, rate/spam controls.
4. **Phase 4 — Orders:** confirmation flow, stock updates, order management, CSV export.
5. **Phase 5 — Inbox:** human takeover, owner replies, filters, dashboard and analytics.
6. **Phase 6 — Billing:** plan limits, usage, payment proof review, super-admin area.
7. **Phase 7 — Automation:** opt-out-aware follow-ups, template broadcasts, daily summaries.
8. **Phase 8 — Launch readiness:** landing page expansion, privacy/terms/data deletion, accessibility, security review, deployment hardening.

## Current limitations

The landing page and auth/onboarding are usable. The catalog depends on the initial Supabase migration and its private storage bucket being applied. WhatsApp, Gemini replies, orders, billing, admin, privacy/terms, and automated summaries are still pending their named phases. Exercise cloud auth, SQL, storage uploads, and end-to-end tenant isolation in your Supabase project using the checklists above.
