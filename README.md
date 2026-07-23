<div align="center">

# منصة الأستاذ خالد ماضي · Madi Physics Platform

**A monthly-subscription platform for distributing a physics teacher's lectures — without the leaks.**
Arabic-only, fully right-to-left, and wired to a real Postgres access-control ledger.

Next.js 16 · TypeScript · GSAP · Supabase · Tailwind v4 · Bunny Stream

![Hero](docs/preview/hero.png)

</div>

---

## What this is

A real, production-intended platform built for a secondary-school physics teacher (the author's
father). It replaces a chaotic distribution process — a Zoom recording handed around manually,
with a real risk of leaks — with an organized, month-by-month subscription.

A student signs up, **requests access to a specific month**, and the teacher approves it in one
click after confirming the (offline) payment. The month's lectures then unlock — each a **protected
video plus one or more watermarked PDFs**. There is no payment gateway by design; the money moves
outside the system and the admin's approval is the switch.

The interesting problems here were not the pages. They were the **seams**: keeping video bytes off
the server, tying every PDF page to the student looking at it, and making a one-click approval safe
under a double click.

## Preview

| Student — the monthly dashboard | A lecture — video + watermarked PDFs |
|---|---|
| ![Student dashboard](docs/preview/student-dashboard.png) | ![Lecture](docs/preview/lecture.png) |

| Admin — the one-click requests queue | Admin — direct-to-Bunny lecture upload |
|---|---|
| ![Requests queue](docs/preview/admin-requests.png) | ![Lecture upload](docs/preview/admin-upload.png) |

| In-platform PDF viewer (zoom, no download) | Full dark theme |
|---|---|
| ![PDF viewer](docs/preview/pdf-zoom.png) | ![Dark mode](docs/preview/admin-dark.png) |

## Features

- **Monthly access model.** Every month of the year exists but stays locked; a student requests one,
  the admin approves or rejects it, and approved months stay open. The request is deduplicated by a
  **partial unique index** — one live request per student per month, but a fresh request is allowed
  after a rejection.
- **Real RTL, Arabic-only.** `<html lang="ar" dir="rtl">`; layout is built on logical properties
  (`ms-*`/`me-*`/`start`/`end`) so direction is a flip, not a rewrite. Every horizontal animation
  inverts its axis.
- **Leak-resistant video.** Hosted on **Bunny Stream**. The teacher's browser uploads straight to
  Bunny over resumable **TUS** — the bytes never pass through the Next.js server. Students play
  through a **short-lived, token-signed** embed URL, never a permanent link.
- **Identity-bound PDFs.** Files live in a **private** Supabase bucket with zero client access. Each
  page is stamped at view time with **the requesting student's own name and email** (`pdf-lib`),
  streamed inline with no download button, zoom, and fullscreen.
- **A calm, editorial design.** A deliberate "ink & blueprint" teal-slate system on cool paper — not
  the warm-cream AI default. Display Naskh (Amiri) for headings, a humanist sans (IBM Plex Sans
  Arabic) for UI, and a mono (IBM Plex Mono) for numerals and physics symbols.
- **Motion that serves state.** GSAP + ScrollTrigger scroll-reveals and micro-interactions, every one
  with a `prefers-reduced-motion` alternative.
- **Full dark mode.** Every color token re-themes under `:root[data-theme="dark"]`; the toggle
  persists and is applied before first paint (no flash).
- **Accessibility.** AA contrast, visible focus rings, semantic HTML, keyboard navigation.

## The parts worth reading

**The approval is atomic — a database function, not application code.** A decision goes through the
`decide_month_access_request` RPC: a single guarded `UPDATE … WHERE status = 'pending' RETURNING *`.
The first click flips the row; a second click (or a simultaneous approve **and** reject) matches zero
rows, the RPC returns `NULL`, and the API maps that to **`409 ALREADY_DECIDED`**. Nothing
double-decides, with no application-level lock.

**Video bytes never touch the server.** `POST /api/admin/videos` reserves a video on Bunny with the
server-only API key and hands the browser a **signed TUS ticket**; the upload streams
browser→Bunny directly. Playback mints an embed token signed `SHA256(tokenAuthKey + videoId +
expires)` server-side, valid for two hours. The signing keys are read only in `server-only` modules
and never reach the client.

**The PDF watermark is the deterrent, and it is tied to identity.** The view route re-checks access
server-side (defense in depth, since it uses the service role and bypasses RLS by design), fetches
the private bytes, stamps **the caller's own** name/email on every page, and streams it inline —
`#toolbar=0`, no download affordance. "No download" is a deterrent, not DRM; the realistic goal is to
make casual leaking harder and **attributable**.

**RLS on every table, plus column grants.** Students read and write only their own rows; a student
**cannot** raise their own role to admin or flip anyone else's notification — RLS can't restrict a
column, so those are **column-level grants**. `profiles` rows are created by a Postgres trigger on
`auth.users`; there is **no admin-signup UI** — the first user is promoted with one SQL statement.

**Provider seams — the whole app runs with zero external accounts.** Video and email sit behind
`VIDEO_PROVIDER` / `EMAIL_PROVIDER` toggles with `mock` implementations, so the build is never
blocked on a Bunny or Resend account. The real Bunny path is live and verified against the account;
email is still on the mock sender.

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router, React Server Components) |
| Language | TypeScript — `tsc --noEmit` clean; external data is *parsed* with Zod, never asserted |
| Styling | Tailwind CSS v4 (`@theme`) over CSS custom properties |
| Motion | GSAP + ScrollTrigger, `prefers-reduced-motion` honoured |
| Backend | Supabase — Postgres, Auth, RLS, `SECURITY DEFINER` RPCs, private Storage |
| Video | Bunny Stream — resumable TUS upload, token-signed playback |
| Documents | `pdf-lib` — per-student page watermarking |
| Email | Resend (behind a mock-able provider) |
| Type | Amiri · IBM Plex Sans Arabic · IBM Plex Mono |
| Tooling | Playwright (screenshots), ESLint |

## Getting started

**Prerequisites:** Node.js 20+, npm, and a free Supabase project. Bunny Stream + Resend are optional —
the app runs fully on mock providers without them.

```bash
git clone https://github.com/7KM-69/madi-physics-platform.git
cd madi-physics-platform
npm install
```

### 1. Configure the environment

```bash
cp .env.example .env.local
```

Fill in from your Supabase dashboard (**Project Settings → API**):

```ini
NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-or-publishable-key>
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-secret-key>   # server-only, never NEXT_PUBLIC
VIDEO_PROVIDER=mock   # or `bunny` with the BUNNY_STREAM_* keys filled in
EMAIL_PROVIDER=mock   # or `resend` with RESEND_API_KEY + EMAIL_FROM
```

### 2. Set up the database

In the Supabase **SQL Editor**, run these in order:

```
supabase/migrations/0001_schema.sql
supabase/migrations/0002_rls.sql
supabase/migrations/0003_functions.sql
supabase/migrations/0004_storage.sql
supabase/seed.sql
```

`docs/contracts/db-contract.md` is the authoritative schema reference — every column and every RPC
parameter, character-for-character. `supabase-js` binds RPC arguments **by name**, so a mistyped key
fails silently at runtime with no type error; never reconstruct a name from memory.

### 3. Promote the teacher to admin

There is no admin-signup screen by design. After the teacher's first normal signup:

```sql
update public.profiles set role = 'admin' where email = 'teacher@example.com';
```

### 4. Run it

```bash
npm run dev          # http://localhost:3000
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |

## Project structure

```
src/
  app/
    (auth)/            # Sign up · log in · reset password
    (app)/(student)/   # Months dashboard, a month's lectures, the lecture page
    (app)/admin/       # Requests queue, months, lecture upload + edit/delete
    api/               # Route handlers — the only service-role call sites
    _data/             # Server-side, RLS-scoped read queries (session/student/admin)
  components/          # UI kit, layout chrome, student + admin components
  lib/
    supabase/          # Session + service Supabase factories
    video/             # Provider interface + Bunny + mock
    email/             # Provider interface + Resend + mock
    pdf/               # Per-student watermarking
    motion/            # GSAP helpers, scroll-reveal, page transitions
  middleware.ts        # Supabase SSR session refresh
supabase/
  migrations/          # Schema · RLS · functions · storage
  seed.sql             # The twelve months (Gregorian Arabic names)
docs/
  contracts/           # db-contract.md · api-contract.md — the cross-layer seams
  preview/             # Screenshots used in this README
```

## A note on protection

"No download button" and a watermark are **deterrents, not DRM** — a browser can always screenshot or
screen-record. The realistic goal is to make casual leaking harder and **attributable to a specific
student**, not impossible. That framing is deliberate.

## Licence

Released under the [MIT Licence](LICENSE). The platform's name and Arabic copy are the author's own.
