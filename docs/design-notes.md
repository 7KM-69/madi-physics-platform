# Design notes — منصّة الأستاذ خالد ماضي التعليمية

The rationale behind the visual system. This documents *why*, so later work extends the
system instead of drifting from it. The tokens themselves live in `src/app/globals.css`;
the type wiring is in `src/app/layout.tsx`.

## The concept: "ink & blueprint"

The product is one physics teacher's lecture library for secondary-school students. The brief
forbids the 2026 AI-slop tells (purple/blue gradients, cream backgrounds, identical drop-shadow
cards, emoji icons, template spacing). The direction answers that with a **scholarly,
lab-notebook** register: dark ink on cool paper, a faint graph-paper motif for the physics
association, and warmth carried by the *typography and mono numerals* rather than by a beige
background.

## Palette

- **Paper** `#f4f6f6` — a cool, faintly-green grey, deliberately **not** cream. Cream is the
  common AI "warm" default; a cool paper reads as scientific and keeps the page calm.
- **Ink** `#1b2a31` with two softer greys (`#52646b`, `#7d8d93`) — text hierarchy without
  reaching for pure black, which would feel harsh against the low-contrast paper.
- **Brand — deep teal-slate** `#1e5f63`. Chosen precisely because it sits *away* from navy,
  AI-purple and brass. It is serious and instrument-like, not commercial. Used sparingly: the
  atom mark, primary actions, the "open/approved" state, and hairline accents.
- **Semantic pairs** (bg + fg) for the four workflow states — `pending` (amber), `approved`
  (green), `rejected` (clay-red), `locked` (slate). Each is muted and editorial, never a loud
  UI-kit chip. These map 1:1 to the `month_access_requests.status` values so a colour always
  means the same thing across student and admin surfaces.
- Contrast: ink-on-paper and every state fg-on-bg pair clear AA for body text; the brand at
  `#1e5f63` on white passes AA for the button/label sizes it is used at.

## Type system — a real contrast axis, not two similar sans

Three families on distinct registers, so hierarchy comes from *voice*, not just size:

- **Amiri** (`--font-display`) — a classic Naskh book face. Headings only. It gives the
  platform its editorial "soul" and an unmistakably Arabic, scholarly feel that Cairo/Tajawal
  (the defaults the brief warns against) would not.
- **IBM Plex Sans Arabic** (`--font-sans`) — a humanist-geometric sans for all UI, body and
  labels. Engineered and legible at small sizes; the workhorse.
- **IBM Plex Mono** (`--font-mono`, via `.num`/`.tabular`) — every numeral, lecture sequence,
  duration, count and email. This is the "lab instrument" register and, practically, it keeps
  numbers **identical in every language** (we never route through `Intl.NumberFormat('ar')`,
  which would silently emit Arabic-Indic digits in one language only — see `lib/format.ts`).

The pairing is intentional contrast: Naskh display / humanist sans / mono — never two sans that
look almost the same.

## Space, shape, shadow

- Spacing follows a consistent scale; sections breathe (`py-10 md:py-14`, generous card
  padding). Cramped spacing is the loudest amateur tell, so the layout errs open.
- One radius system (`--radius-sm…xl`), one shadow system tinted to ink and kept
  ultra-diffuse (`--shadow-card/lift/pop`). No hard grey box-shadows.
- **Graph-paper** backdrops (`.graph-paper`, `.graph-paper-fine`) appear at whisper-faint
  opacity on empty states, the upload dropzone and the admin triage panel — the blueprint
  motif that ties the brand to physics without shouting.
- Editorial signatures that keep screens from looking templated: an oversized ghost sequence
  numeral bleeding off the top of every month/lecture card, asymmetric admin-dashboard grid
  (7/5 split) instead of three equal feature cards.

## Motion

GSAP + ScrollTrigger, centralised in `src/lib/motion/`. Principles:

- **Reveal** — scroll-in entrances (fade + 16px rise, staggered for grids). Crucially the SSR
  markup renders *fully visible*; the hidden start state is applied client-side only when motion
  is allowed, so a failed script or a reduced-motion user never sees a blank section.
- **PageTransition** — a gentle enter on every navigation, mounted from `app/template.tsx`.
- **Micro-interactions** — buttons press (`active:scale-[0.98]`), cards lift on hover, the
  request-queue decision pops its result pill in, the delete confirm and publish success use
  `popIn`, upload progress bars animate their width, the months switch animates its knob.
- **`prefers-reduced-motion` is honoured everywhere**: the media query in `globals.css`
  collapses all animation to near-instant, `Reveal`/`PageTransition` skip their tweens, and
  every decorative animation is gated behind `motion-safe:`.

## Admin surface — simplicity is the priority

The admin is the teacher (non-technical). The whole admin area is built around *one job per
screen*: the dashboard opens straight onto "requests waiting for your decision"; the queue is
one-click approve/reject with clear, coloured feedback and an explicit already-decided (409)
recovery path; the upload form is three numbered steps with a publish button that stays locked
until every upload finishes, so there is no way to publish a half-uploaded lecture.

## RTL

The document is `dir="rtl"`, and layout uses logical properties throughout (`ps-*`, `pe-*`,
`start-*`, `end-*`, `border-s`, `inset-inline-start`) so the interface is genuinely mirrored,
not merely translated. Icons that imply direction (the "enter"/back chevrons) point the correct
way for RTL.
