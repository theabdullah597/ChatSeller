# ChatSeller project progress

This file is the phase-by-phase source of truth for implementation status. Update it when work in a phase changes, and record verification and external setup still needed before marking that phase complete.

## Status overview

| Phase | Scope | Status |
|---|---|---|
| 1 | Project setup, database, auth, business profile | Implemented; local checks pass; Supabase cloud setup not verified |
| 2 | Product catalog and FAQs | Implemented locally; live Supabase/storage/RLS behavior not verified |
| 3 | WhatsApp webhook and Gemini AI replies | Not started |
| 4 | Order-taking flow and orders page | Not started |
| 5 | Inbox, human takeover, dashboard analytics | Not started |
| 6 | Plans, usage limits, manual billing, Super Admin panel | Not started |
| 7 | Follow-ups, broadcasts, daily summary | Not started |
| 8 | Landing page, polish, security review, deployment | Not started |

## Phase 1 — Setup, database, auth, business profile

**Implemented**

- Next.js App Router, TypeScript, Tailwind CSS, Supabase SSR clients, and session refresh proxy.
- Email/password and Google OAuth entry points with callback handling.
- Business onboarding form and dashboard/profile view.
- Initial SQL schema for the planned product, conversation, order, usage, billing, and admin features.
- Business membership RLS, business-scoped foreign keys, private product-image storage policies, and server-only WhatsApp token ciphertext storage.
- Current Supabase key configuration: `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for browser/session clients. `SUPABASE_SECRET_KEY` is reserved for later trusted server-only operations.

**Verification**

- `npm run typecheck` — passed.
- `npm run lint` — passed.
- `npm run build` — passed.
- `npm audit --omit=dev` — passed with 0 vulnerabilities.

**External setup still needed**

- Apply `supabase/migrations/202612020001_initial_schema.sql` to the intended Supabase project.
- Configure Supabase Auth email and optional Google provider settings.
- Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to `.env.local`.
- Test real sign-up, callback, business creation, and tenant isolation with separate Supabase accounts.
- Local config variable names and publishable-key format are present, but the Supabase Auth health check failed DNS resolution in the current environment; live login is still unverified. Confirm reachability from the user's machine.
- Google OAuth requires configuring Google Cloud credentials and enabling the Google provider in Supabase; exact steps are in `README.md`.

## Phase 2 — Product catalog and FAQs

**Status:** Implemented locally; verify against the configured Supabase project before treating it as production-ready.

**Implemented**

- Product create, edit, delete, active/inactive state, price/currency/category/description, and private photo uploads (JPEG/PNG/WebP; 5 MB each, up to 5 photos).
- Product variant create, edit, delete, active/inactive state, SKU, size/color, and non-negative stock.
- CSV template download and CSV import with quoted-field support, product grouping for variant rows, validation, a 2 MB / 500-row cap, and explicit partial-failure reporting.
- FAQ create, edit, activate/deactivate, and delete.
- Dashboard low-stock list for active variants with five or fewer in stock.
- Focused CSV parser tests in `src/lib/catalog/csv.test.ts`.

**Verification**

- `npm test` — 3 CSV parser tests passed.
- `npm run typecheck` — passed.
- `npm run lint` — passed.
- `npm run build` — passed.

**External setup and acceptance checks**

- Apply the initial migration; Phase 2 does not need another SQL migration.
- Test product/FAQ CRUD and private image uploads with an authenticated business in Supabase.
- Test tenant isolation for product/variant/FAQ queries and business-folder image access using a second account.
- Confirm low-stock alerts update when variant stock is edited.

**Known scope:** CSV is supported (not Excel). CSV imports can partially succeed if Supabase rejects an individual product or its variants; the UI reports imported groups and failures. Stock alerts use a fixed threshold of five items.

## Phase 3 — WhatsApp webhook and Gemini AI replies

**Status:** Not started.

**Planned deliverables:** WhatsApp connection setup, signed/idempotent webhook, message storage, Gemini client using `GEMINI_API_KEY` and `GEMINI_MODEL`, product/FAQ-grounded replies, media capture, rate/spam limits, and 24-hour/template handling.

**External credentials to prepare:** Meta app secret, app-generated webhook verify token, supported pinned Graph API version, 32-byte base64 encryption key, and Gemini API key. See the credential guide in `README.md`.

## Phase 4 — Order-taking flow and orders page

**Status:** Not started.

**Planned deliverables:** guided order details collection, confirmation summary, order persistence, payment verification state, stock handling, status updates, customer notification, and CSV export.

## Phase 5 — Inbox, human takeover, dashboard analytics

**Status:** Not started.

**Planned deliverables:** conversation list/detail, manual replies, pause/resume bot, needs-human and order filters, customer list, dashboard metrics, and analytics.

## Phase 6 — Plans, usage, manual billing, Super Admin

**Status:** Not started.

**Planned deliverables:** configurable plans, usage enforcement and warnings, payment-proof upload/review, subscription activation, admin business overview, platform metrics, and audit history.

## Phase 7 — Follow-ups, broadcasts, daily summary

**Status:** Not started.

**Planned deliverables:** consent/opt-out-aware follow-ups, approved WhatsApp template broadcasts, scheduled jobs, and daily business summaries.

## Phase 8 — Landing page, polish, security review, deployment

**Status:** Not started.

**Planned deliverables:** full landing/pricing/FAQ content, English/Urdu and RTL support, privacy and terms pages, data deletion, accessibility and reliability checks, security review, and Vercel release guide/checklist.

## Progress update rule

At the end of each implementation phase, update that phase's status, list what was actually delivered, record commands and test outcomes, and list remaining external setup or known limitations. Do not mark a phase complete solely because its UI exists if its database integration or acceptance checks have not been verified.
