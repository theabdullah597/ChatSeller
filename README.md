# ChatSeller

ChatSeller is a mobile-first SaaS shop assistant for small businesses that sell through WhatsApp. This repository is being built phase by phase. **Phase 1 is implemented:** Next.js setup, Supabase email/Google auth, business onboarding, profile display, and the complete initial database/RLS schema. Later integrations are described below but are not claimed as implemented yet.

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
    login/                       # Email/password and Google login/signup
      login-form.tsx
    onboarding/business/         # Business profile setup
    globals.css
    layout.tsx
    page.tsx                     # Public landing page
  lib/supabase/
    client.ts                    # Browser Supabase client
    server.ts                    # Server Component/Route Handler client
  proxy.ts                       # Refresh Supabase auth cookies (Next.js 16)
supabase/
  migrations/
    202612020001_initial_schema.sql
README.md
```

Planned folders as the later phases are implemented: `src/app/dashboard/{products,faqs,inbox,orders,customers,analytics,billing,admin}`, `src/app/api/{webhooks,whatsapp}`, `src/lib/{ai,whatsapp,validation}`, and `src/components/`.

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

Copy `.env.example` to `.env.local`.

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

Phase 1 does not yet read or require the server-only WhatsApp, Gemini, Supabase secret, or cron variables.

## Phase 1: local setup and test

1. Create a Supabase project and copy its project URL and publishable key from **Project Settings → API Keys**.
2. In Supabase **SQL Editor**, run the full migration from `supabase/migrations/202612020001_initial_schema.sql`.
3. In Supabase **Authentication → URL Configuration**, set the local site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` to the redirect allow list.
4. For Google login, enable the Google provider under Supabase **Authentication → Providers** and configure the OAuth client/redirect URI shown by Supabase. Email/password works without Google.
5. Copy `.env.example` to `.env.local`; fill `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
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
   npm run build
   ```

For production, also test that unauthenticated users are redirected from the dashboard, invalid business types/profile values are rejected by the database function, and Google/email confirmation callbacks return to `/dashboard`.

## WhatsApp Cloud API credentials (used in Phase 3)

1. Create a Meta developer app with the business use case and add the **WhatsApp** product.
2. Use **WhatsApp → API Setup** to select a Business Portfolio/WABA and a test sender. Add your own number as a test recipient.
3. Record the **Phone Number ID** and **WhatsApp Business Account ID**. The temporary access token shown in API Setup is for testing only.
4. For a live number, create a Meta Business System User, assign the WABA and phone number, and grant the required WhatsApp messaging/management permissions. Generate a long-lived token and store it as a business credential through the app’s encrypted server-side path; do not put it in `.env.local` or browser code.
5. Once the webhook phase exists, expose the local Next.js app with `ngrok http 3000`, register the HTTPS callback URL ending in `/api/webhooks/whatsapp` in Meta’s Webhooks configuration, and enter the same `WHATSAPP_VERIFY_TOKEN`. Subscribe to the WhatsApp `messages` field. Keep the Meta app secret on the server for signature verification.

The webhook endpoint, token encryption/decryption code, message send flow, and ngrok integration are **not implemented in Phase 1**.

## Vercel deployment

1. Push the project to a private GitHub repository and import it into Vercel.
2. Set the project root to the repository root and use Vercel’s Next.js defaults.
3. In Vercel Project → Settings → Environment Variables, set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `APP_BASE_URL` for the relevant environments. Add later-phase server secrets only after those integrations are implemented.
4. In Supabase Auth URL Configuration, set the production site URL and add the Vercel deployment URL and custom domain callback `/auth/callback`.
5. Apply the migration to the intended Supabase project before deploying. Keep production and preview databases/credentials separate.
6. Deploy, then test email signup/confirmation, sign-in/sign-out, profile creation, RLS isolation using a second account, and the deployed build logs.
7. Add a custom domain and update Supabase’s redirect allow list. Never put the Supabase secret key, WhatsApp tokens, Gemini key, or encryption key in a `NEXT_PUBLIC_` variable.

## Planned phases

1. **Phase 1 — Setup, database, auth, business profile:** implemented here.
2. **Phase 2 — Catalog:** product/variant CRUD, private image upload, CSV import, FAQs.
3. **Phase 3 — WhatsApp and AI:** signed webhook, idempotent inbound handling, knowledge-grounded short replies, media capture, rate/spam controls.
4. **Phase 4 — Orders:** confirmation flow, stock updates, order management, CSV export.
5. **Phase 5 — Inbox:** human takeover, owner replies, filters, dashboard and analytics.
6. **Phase 6 — Billing:** plan limits, usage, payment proof review, super-admin area.
7. **Phase 7 — Automation:** opt-out-aware follow-ups, template broadcasts, daily summaries.
8. **Phase 8 — Launch readiness:** landing page expansion, privacy/terms/data deletion, accessibility, security review, deployment hardening.

## Phase 1 limitations

The landing page and auth/onboarding are usable, but this phase does not connect a WhatsApp number, send/receive messages, or implement AI, products, orders, billing, admin, privacy/terms, or automated summaries. Database tables are present for the product roadmap; their UI and workflows will be implemented in their named phases. No live Supabase credentials were supplied, so cloud auth, SQL execution, and end-to-end account isolation must be exercised in your Supabase project using the checklist above.
