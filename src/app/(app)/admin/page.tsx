import Link from "next/link";
import { Reveal } from "@/lib/motion/Reveal";
import { buttonClass } from "@/components/ui/Button";
import { StatePill } from "@/components/ui/StatePill";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  CalendarIcon,
  ChevronLeftIcon,
  ClockIcon,
  LayersIcon,
  ShieldCheckIcon,
  UploadIcon,
  UserIcon,
} from "@/components/ui/icons";
import { timeAgo, formatDate } from "@/lib/format";
import { requireAdminPage } from "@/app/_data/session";
import { getAdminDashboard } from "@/app/_data/admin";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const teacher = await requireAdminPage();
  const { stats, pendingCount, pendingPreview } = await getAdminDashboard();

  // Strip a leading honorific from the stored name so we never render the
  // doubled "أستاذ الأستاذ" when full_name is e.g. "الأستاذ خالد ماضي".
  const bareName = teacher.full_name.replace(/^\s*(ال)?(أستاذ|استاذ)\s+/u, "").trim();
  const firstName = (bareName || teacher.full_name).split(/\s+/)[0];

  const cards = [
    { value: stats.students, label: "طالب مسجَّل", icon: UserIcon },
    { value: stats.openMonths, label: "شهر مفتوح للطلب", icon: CalendarIcon },
    { value: stats.publishedLectures, label: "محاضرة منشورة", icon: LayersIcon },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
      {/* Greeting */}
      <Reveal className="flex flex-col gap-3 border-b border-hairline pb-8">
        <div className="flex items-center gap-2 text-[0.8rem] font-medium text-ink-3">
          <ShieldCheckIcon size={16} className="text-brand" />
          لوحة المعلّم
          <span aria-hidden className="text-hairline-strong">
            ·
          </span>
          <span className="num tabular">{formatDate(new Date().toISOString())}</span>
        </div>
        <h1 className="font-display text-4xl font-bold text-ink">
          أهلاً أستاذ {firstName}
        </h1>
        <p className="max-w-xl text-[0.95rem] leading-relaxed text-ink-2">
          هنا تتابع طلبات الطلاب وتفتح الأشهر وترفع المحاضرات. ابدأ من الطلبات التي تنتظر قرارك.
        </p>
      </Reveal>

      <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Triage — the single job of this page */}
        <Reveal className="lg:col-span-7">
          <section className="graph-paper-fine relative flex h-full flex-col overflow-hidden rounded-xl border border-brand/25 bg-surface">
            <span
              aria-hidden
              className="num pointer-events-none absolute -top-6 start-4 select-none text-[7rem] font-bold leading-none text-brand/[0.06] tabular"
            >
              {String(pendingCount).padStart(2, "0")}
            </span>
            <div className="relative flex items-start justify-between gap-4 border-b border-hairline px-6 pb-5 pt-6">
              <div className="flex flex-col gap-1">
                <h2 className="font-display text-2xl font-bold text-ink">
                  طلبات بانتظار قرارك
                </h2>
                <p className="text-[0.85rem] text-ink-2">
                  وافِق أو ارفض بعد تأكيد التحويل خارج المنصّة.
                </p>
              </div>
              {pendingCount > 0 && (
                <StatePill tone="pending" icon={<ClockIcon size={13} />}>
                  <span className="num tabular">{pendingCount}</span> قيد الانتظار
                </StatePill>
              )}
            </div>

            {pendingPreview.length === 0 ? (
              <div className="relative px-6 py-10">
                <EmptyState
                  tone="neutral"
                  icon={<ShieldCheckIcon size={26} />}
                  title="لا طلبات معلّقة"
                  description="تمّت مراجعة كلّ الطلبات. سيظهر أي طلب جديد هنا فور وصوله."
                />
              </div>
            ) : (
              <>
                <ul className="relative divide-y divide-hairline">
                  {pendingPreview.map((r) => (
                    <li key={r.id} className="flex items-center gap-4 px-6 py-4">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-paper-sunk text-[0.8rem] font-semibold text-ink-2">
                        {r.studentName.slice(0, 1)}
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-[0.9rem] font-semibold text-ink">
                          {r.studentName}
                        </span>
                        <span className="truncate text-[0.78rem] text-ink-3">
                          طلب الوصول إلى شهر {r.monthName}
                        </span>
                      </div>
                      <span className="num shrink-0 text-[0.72rem] text-ink-3 tabular">
                        {timeAgo(r.requestedAt)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="relative mt-auto border-t border-hairline p-4">
                  <Link
                    href="/admin/requests"
                    className={buttonClass("primary", "md", "w-full justify-between")}
                  >
                    <span className="inline-flex items-center gap-2">
                      <UserIcon size={18} />
                      مراجعة الطابور كاملاً
                    </span>
                    <ChevronLeftIcon size={18} />
                  </Link>
                </div>
              </>
            )}
          </section>
        </Reveal>

        {/* Right rail — measures + quick actions */}
        <Reveal delay={0.08} className="lg:col-span-5">
          <div className="flex h-full flex-col gap-5">
            <div className="grid grid-cols-3 gap-3">
              {cards.map((s) => (
                <div
                  key={s.label}
                  className="flex flex-col gap-2 rounded-lg border border-hairline bg-surface p-4"
                >
                  <s.icon size={18} className="text-ink-3" />
                  <span className="num text-2xl font-bold text-ink tabular">
                    {s.value}
                  </span>
                  <span className="text-[0.72rem] leading-tight text-ink-3">
                    {s.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-1 flex-col gap-3 rounded-xl border border-hairline bg-surface-2 p-5">
              <h2 className="font-display text-lg font-bold text-ink">إجراءات سريعة</h2>
              <Link
                href="/admin/lectures/new"
                className="group flex items-center gap-3 rounded-lg border border-brand/20 bg-brand-tint px-4 py-3.5 transition-colors hover:bg-brand hover:text-white"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-md bg-surface text-brand transition-colors group-hover:bg-white/15 group-hover:text-white">
                  <UploadIcon size={18} />
                </span>
                <span className="flex flex-1 flex-col">
                  <span className="text-[0.9rem] font-semibold text-brand-ink transition-colors group-hover:text-white">
                    رفع محاضرة جديدة
                  </span>
                  <span className="text-[0.74rem] text-brand transition-colors group-hover:text-white/80">
                    فيديو وملفات لشهرٍ محدَّد
                  </span>
                </span>
                <ChevronLeftIcon
                  size={18}
                  className="text-brand transition-transform group-hover:-translate-x-0.5 group-hover:text-white"
                />
              </Link>
              <Link
                href="/admin/months"
                className="group flex items-center gap-3 rounded-lg border border-hairline bg-surface px-4 py-3.5 transition-colors hover:border-hairline-strong"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-md bg-paper-sunk text-ink-2">
                  <CalendarIcon size={18} />
                </span>
                <span className="flex flex-1 flex-col">
                  <span className="text-[0.9rem] font-semibold text-ink">
                    إدارة الأشهر
                  </span>
                  <span className="text-[0.74rem] text-ink-3">
                    افتح شهراً للطلب أو أغلقه
                  </span>
                </span>
                <ChevronLeftIcon
                  size={18}
                  className="text-ink-3 transition-transform group-hover:-translate-x-0.5 group-hover:text-ink"
                />
              </Link>
            </div>
          </div>
        </Reveal>
      </div>
    </div>
  );
}
