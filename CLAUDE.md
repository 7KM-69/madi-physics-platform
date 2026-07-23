# Physics Lectures Platform (working title)

An educational platform to organize distribution of the user's father's physics lectures to
students, replacing the current chaotic process (a Zoom lecture manually shared with students,
no real system, real risk of leaks). Subscription is monthly: a student pays for access to one
month's content (~8 lectures/month, each lecture = one video + one PDF).

## MVP Scope

- Single subject (Physics), single teacher (Admin = the father). **Do not** design for
  multi-tenant / multiple teachers or subjects — don't add that complexity before it's
  actually needed.
- No automated payment gateway. Payment is manual bank transfer/wallet, activated via admin
  approval.
- No native mobile app. Responsive web only.
- **AI Chatbot (via n8n) is deferred to a later phase (Phase 2)** — it will answer a
  student's questions based on the content of the lecture they're currently viewing. Do not
  build it now, but when designing the `lectures` table, leave room to add a
  transcript/summary field later without a painful migration. Do not actually create that
  field now if it's unused.

## Users & Roles

- **Student**: self-registers (email + password). The account is created immediately, but
  content access stays locked until a request for a specific month's access is approved.
- **Admin (the father)**: single higher-privilege user. Uploads lectures (video + PDF) per
  month, and approves/rejects students' month-access requests.
- No "assistant/secretary" role in the MVP.

## Monthly Subscription Flow (the core of this project)

1. Student logs in and requests access to a specific month (`month_access_requests`:
   student_id, month_id, status: pending/approved/rejected, requested_at, decided_at,
   decided_by).
2. The request shows up in the admin dashboard with a simple, fast UI — approve or reject in
   one click. The admin confirms the transfer outside the system (WhatsApp/call), then
   approves.
3. Once approved, the student sees that month's lectures in their dashboard. Previously
   approved months stay accessible (no automatic expiry unless requested later).
4. Do not build a payment gateway or payment webhook in the MVP — this is an intentional
   decision, not an oversight.

## Content Structure & Dashboard

- The student dashboard is organized into **Months** → each month contains **Lectures** →
  each lecture has one video + one (or more) PDF file.
- A month is visible to a student only if they have an `approved` access request for it.
- Lectures within a month are ordered by sequence number / upload date.

## Video (leak protection)

- Hosting: **Bunny Stream** (or Mux as an alternative) — playback via signed URLs/tokens with
  limited validity, never a permanent direct link.
- **Admin video upload**: direct browser-to-Bunny upload (TUS resumable upload) from the admin
  dashboard — video bytes **never pass through the Next.js server**, only metadata (title,
  month, lecture number) is stored on our side along with `bunny_video_id`. This keeps the
  upload experience simple for the father and keeps the site lightweight.
- Student playback uses the embedded Bunny player with a short-lived token generated
  server-side when the lecture page loads (no permanent links stored in the frontend).

## PDF Files

- Stored in Supabase Storage (private bucket, not public).
- Displayed only inside the platform via an embedded PDF viewer, **no download button**.
- A dynamic watermark bearing the current student's name/email is stamped on every page at
  view time (either stamped on request or as a viewer overlay — the exact technical approach
  is left to implementation, but the watermark must actually be tied to the student's identity
  to be a real deterrent).

## Notifications

When a new lecture is uploaded, subscribed students for that month receive:
- An in-app notification.
- An email (simple email service, e.g. Resend).

No SMS/WhatsApp notifications needed in the MVP.

## Tech Stack

- **Next.js (App Router) + Supabase** — same stack as the user's previous project (JAMR),
  where there's already experience and specialized agents (database-architect,
  backend-architect) that know this pattern.
- Supabase: Postgres + Auth (email/password) + Storage (PDFs) + **RLS is mandatory** on every
  table containing student data (never rely on frontend filtering alone).
- Video lives entirely outside Supabase (Bunny Stream) — no video files are ever stored on
  our side.
- Email: Resend or similar.
- No need for a complex caching/queue layer at this scale (under 100 students) — don't design
  for infrastructure bigger than the actual need.

## Visual Identity

- Arabic only, fully RTL — no need for English support or a language switcher.
- Simple, calm design, classic educational tone (not loud/commercial). Should suit a physics
  subject for a student audience.
- Simplicity for the admin (the father) is an explicit design priority, especially on the
  lecture-upload page.

### Mandatory design standards (acceptance criteria, not wishes)

- **Must never look AI-generated / templated.** No generic slop: no identical single-shadow
  cards, no purple/blue gradients, no random emoji icons, no repeated left-text/right-image
  layout, no default framework spacing. Editorial layout with intentional visual rhythm, real
  typographic scale contrast, premium detailing. Gate this through the `design-taste-frontend`
  and `high-end-visual-design` skills.
- **Animation on most elements.** Scroll-reveal entrances, page transitions, micro-interactions
  on buttons/cards/fields, motion feedback on state changes (approve/reject/upload/load). Use
  GSAP + ScrollTrigger, always respecting `prefers-reduced-motion`. Motion serves clarity and
  stays consistent — never decorative noise.
- **Professional, unusual fonts.** Choose a professional, non-cliché Arabic typeface (avoid the
  default Cairo/Tajawal if a finer editorial/display Arabic family fits) plus a complementary
  Latin face for numerals and physics symbols. Document the choice and the rationale.

## Frontend Build Workflow

- When building/iterating on the frontend, **take a screenshot after finishing each
  self-contained section/component** (e.g. after the lecture card, after the month dashboard
  layout, after the PDF viewer screen) — not just once at the very end.
- Save screenshots to a dedicated local folder (e.g. `docs/screenshots/`) named after the
  section (e.g. `month-dashboard.png`, `lecture-card.png`) so it's easy to see progress and
  pinpoint exactly what needs to change, without re-reviewing the whole app each time.
- Use the actual running dev server in a browser for these screenshots, not a static mockup —
  per the general rule of testing real UI changes before reporting a section done.

## Implementation Decisions (settled — build to these)

- **This is the permanent production version, not a throwaway MVP.** Deliver a complete,
  polished, usable-from-day-one product. Quality and craft are acceptance criteria. Later
  changes will be small refinements, never a rebuild.
- **Multiple PDFs per lecture** from the start (a `lecture_pdfs` one-to-many table, not a single
  column).
- **Admin can fully edit and delete lectures** (and their PDFs/video metadata) from the admin
  panel — not just create.
- **All months exist by default but locked** (`months.is_open_for_requests`). A student can
  request access to a month even before its lectures are uploaded; the teacher adds lectures
  gradually through the year. Empty/locked months are shown but not openable.
- **Mock-provider strategy** while no Bunny/Resend/Supabase accounts exist yet: build behind
  `lib/video/provider.ts` and `lib/email/provider.ts` interfaces with `MockProvider`
  implementations toggled by `VIDEO_PROVIDER` / `EMAIL_PROVIDER` env vars, so build work is
  never blocked on account creation.
- **Admin bootstrap is manual SQL**: there is no admin-signup UI by design. After the father's
  first normal signup, promote him with `update profiles set role='admin' where email='...'`.

## Living Document

This file is the first thing every teammate reads. It is updated after each phase with new
decisions and lessons learned, so the same mistake isn't repeated across layers. Deeper
cross-layer lessons are also logged by `qa-orchestrator` to `team-protocol.md`.

## Intentional Decisions (do not reopen without a reason)

- No automated payment gateway, no mobile app, no multi-teacher/multi-subject support, no
  chatbot — all of these are deliberately deferred or excluded from this version, not
  forgotten.

## Implementation Log — Phase 3 complete (UI wired to live Supabase)

The DB, backend (12 API routes + providers), and UI are built AND wired to a real Supabase
project. The core loop is verified end-to-end against the live DB (student signs up → requests
an open month → admin approves via the atomic RPC → student sees it unlock, with an in-app
notification). `tsc --noEmit` is clean.

**Live infra & connection facts**
- Supabase project ref `detficzxayzozpdrweid`, region **eu-west-1**. Secrets live in `.env.local`
  (gitignored). The app talks to Supabase over HTTPS via `supabase-js`.
- This project uses the **new Supabase key format**: `sb_publishable_…` (as
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`) and `sb_secret_…` (as `SUPABASE_SERVICE_ROLE_KEY`). Both work
  with `@supabase/ssr`/`supabase-js` and the auth admin API.
- **Running raw SQL / migrations**: the direct host `db.<ref>.supabase.co` does NOT resolve
  publicly (IPv6-only). Use the **session pooler** over IPv4:
  `postgresql://postgres.detficzxayzozpdrweid:<db-password>@aws-0-eu-west-1.pooler.supabase.com:5432/postgres`.
- Env var names follow the code, not the original plan: `EMAIL_FROM` (not EMAIL_FROM_ADDRESS)
  and `BUNNY_STREAM_CDN_HOSTNAME` (server-only, no NEXT_PUBLIC_ prefix).

**Architecture the wiring settled on**
- Server components read via the RLS-scoped session client through a small data layer in
  `src/app/_data/` (`session.ts` guards, `student.ts`, `admin.ts` queries). Pages call these;
  they never query Supabase inline. Mutations always go through the API routes via
  `apiFetch` (`src/components/api.ts`), which returns `{ok}|{ok:false,code,error}` — switch on
  `code`, never the message.
- The mock layer (`src/lib/mock/*`) is DELETED; nothing references it. UI view-models
  (`AdminQueueItem`, `AdminMonthCard`, `AdminLectureItem`) are the seam that decouples
  components from DB column names, so real snake_case columns flow in without renaming drift.
- Publish flow (admin lecture upload): `POST /api/admin/videos` (reserve, get ticket) →
  browser TUS to Bunny **only when `tusEndpoint` is non-null** (real Bunny; in mock it's null so
  bytes are skipped and a mock videoId is used) → `POST /api/admin/lectures/{workingId}/pdfs`
  per file (returns `storage_path`) → `POST /api/admin/lectures` with `bunny_video_id` + `pdfs[]`.

**Seed & bootstrap**
- The 12 months are seeded (`supabase/seed.sql`) for year 2026 with **Gregorian Arabic** names
  (يناير…ديسمبر — NOT the Levantine كانون/شباط naming, per user request), all
  `is_open_for_requests=false`. `formatDate` in `src/lib/format.ts` uses the same Gregorian set.
- Admin bootstrap stays manual SQL: `update public.profiles set role='admin' where email='…';`.

**Known open items / refinements (non-blocking, deferred on purpose)**
- **Email confirmation**: new Supabase projects have "Confirm email" ON by default. Real student
  signups will need to confirm via Supabase's built-in (rate-limited) auth email until a custom
  SMTP/Resend sender is configured. Decide before go-live whether to disable confirmation or wire
  SMTP.
- **PDF-set reconcile in `PATCH /lectures/[id]` is not transactional** (supabase-js limitation);
  ordered additive-first/destructive-last. A single-statement RPC would be strictly better —
  a job for `database-architect`.
- **Deleting a month/lecture**: per-lecture DELETE cleans its PDF bytes; deleting a whole MONTH
  orphans its PDF bytes in storage (acceptable at this scale). The video provider has no
  `deleteVideo`, so a lecture delete drops `bunny_video_id` metadata but not the remote Bunny
  asset — add `deleteVideo` when Bunny is connected.
- **Video is LIVE on Bunny Stream** (`VIDEO_PROVIDER=bunny`, library **709663**, CDN
  `vz-2c4b0ea0-c72.b-cdn.net`; keys in `.env.local`). Verified end-to-end through the real admin
  form: browser→Bunny TUS upload succeeds, the lecture stores a real Bunny GUID, and the
  student player renders the token-authenticated Bunny **iframe** (`LectureVideo` handles both
  `kind:"mp4"` mock and `kind:"iframe"` bunny). The signature algorithms in `src/lib/video/bunny.ts`
  (TUS `sha256(libraryId+apiKey+expiration+videoId)`, embed `sha256(tokenAuthKey+videoId+expires)`)
  are now confirmed against the live account — the file's "unverified" caveat is resolved.
  Token Authentication is enabled on the library (leak protection). Note: no `deleteVideo` on the
  provider yet, so deleting a lecture drops the metadata but not the remote Bunny asset.
- **Email is still `mock`** (`EMAIL_PROVIDER=mock`). Resend is pending an account + verified
  sending domain; the Resend code path exists but is unexercised.

## UI enhancement round (post-launch polish)

- **Edit-lecture dialog now ADDS media**, not just removes: `LectureManager` uploads a new/replacement
  video (real Bunny TUS) and new PDFs via a shared client helper `src/components/upload.ts`
  (`uploadVideo`/`uploadPdf`), reused by `LectureUploadForm`. New PDFs go into the PATCH `pdfs[]`
  as `{storage_path,file_name,sort_order}` (insert); kept ones as `{id,sort_order}`.
- **Student PDF viewer** (`LecturePdfs`): zoom (−/%/+) by widening the iframe so the page re-renders
  crisply with no re-fetch/re-watermark, plus a fullscreen toggle. Native PDF chrome stays hidden
  (`#toolbar=0`) so there's no download button.
- **Video speed + quality**: provided natively by the Bunny embed player's settings gear (the default
  control set includes `settings` → quality + playback speed). No app code needed; it's a Bunny
  library Player setting if a control ever needs toggling.
- **Dark mode**: full theming in `globals.css` — dark values override the `@theme` custom properties
  under `:root[data-theme="dark"]` (+ a `prefers-color-scheme` fallback), so every Tailwind color
  utility re-themes automatically. Accent lifted to `#34a0a3` so white button text (≥3:1) and
  accent-on-dark text (≥4.5:1) both pass. `ThemeToggle` (in both headers) flips `data-theme` +
  persists to localStorage; an inline script in the root layout sets it before first paint (no flash).
  `suppressHydrationWarning` on `<html>`/`<body>`. Skeleton + graph-paper have dark overrides.
- **Admin greeting bug fixed**: `full_name` may already contain an honorific ("الأستاذ خالد ماضي"),
  so `"أستاذ " + split(" ")[0]` rendered "أستاذ الأستاذ". Now strips a leading honorific first.

## LESSON — never purge broadly on shared infra

A test-cleanup script listed the WHOLE `lecture-pdfs` bucket and removed every object — which
deleted a **real user-uploaded lecture's** PDF bytes, not just the test files. Row-scoped deletes
(`where month_id = <test month>`) were safe; the storage purge was not. **Rule:** cleanup must delete
only objects whose paths you created this session (track them explicitly), never "everything under
the prefix". The DB is the user's production data from the moment they start using the platform.
