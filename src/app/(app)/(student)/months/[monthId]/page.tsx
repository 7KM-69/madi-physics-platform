import Link from "next/link";
import { notFound } from "next/navigation";
import { Reveal } from "@/lib/motion/Reveal";
import { LectureRow } from "@/components/student/LectureRow";
import { EmptyState } from "@/components/ui/EmptyState";
import { buttonClass } from "@/components/ui/Button";
import { StatePill } from "@/components/ui/StatePill";
import {
  BookOpenIcon,
  ChevronRightIcon,
  ClockIcon,
  LockIcon,
} from "@/components/ui/icons";
import { requireStudentPage } from "@/app/_data/session";
import { getStudentMonth } from "@/app/_data/student";

export const dynamic = "force-dynamic";

export default async function MonthPage({
  params,
}: {
  params: Promise<{ monthId: string }>;
}) {
  const { monthId } = await params;
  const user = await requireStudentPage();
  const data = await getStudentMonth(user.id, monthId);
  if (!data) notFound();

  const { month, state, lectures } = data;
  const approved = state === "approved";

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-10 md:py-14">
      <Reveal className="flex flex-col gap-5 border-b border-hairline pb-8">
        <Link
          href="/dashboard"
          className="inline-flex w-fit items-center gap-1.5 text-[0.82rem] font-medium text-ink-2 hover:text-brand"
        >
          <ChevronRightIcon size={16} />
          كلّ الأشهر
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-[0.8rem] font-medium text-ink-3">الشهر {month.monthNumber}</span>
            <h1 className="font-display text-4xl font-bold text-ink">{month.displayName}</h1>
          </div>
          {approved ? (
            <StatePill tone="approved">
              <span className="num tabular">{lectures.length}</span> محاضرة
            </StatePill>
          ) : null}
        </div>
      </Reveal>

      <div className="mt-8">
        {!approved ? (
          <Reveal>
            {state === "pending" ? (
              <EmptyState
                tone="pending"
                icon={<ClockIcon size={28} />}
                title="طلبك قيد المراجعة"
                description="سيراجع الأستاذ طلبك قريباً. ستُفتح محاضرات هذا الشهر فور الموافقة، وسيصلك إشعار."
                action={
                  <Link href="/dashboard" className={buttonClass("secondary", "sm")}>
                    العودة إلى الأشهر
                  </Link>
                }
              />
            ) : (
              <EmptyState
                tone="locked"
                icon={<LockIcon size={28} />}
                title="لا تملك وصولاً إلى هذا الشهر"
                description="اطلب الوصول من صفحة الأشهر. بعد موافقة الأستاذ ستظهر هنا كلّ محاضرات الشهر."
                action={
                  <Link href="/dashboard" className={buttonClass("primary", "sm")}>
                    اطلب الوصول
                  </Link>
                }
              />
            )}
          </Reveal>
        ) : lectures.length === 0 ? (
          <Reveal>
            <EmptyState
              icon={<BookOpenIcon size={28} />}
              title="لم تُضَف محاضرات بعد"
              description="اشتراكك في هذا الشهر مفعّل. يرفع الأستاذ المحاضرات تِباعاً، وسيصلك إشعار مع كلّ محاضرة جديدة."
            />
          </Reveal>
        ) : (
          <Reveal
            as="ol"
            stagger
            className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-surface"
          >
            {lectures.map((l) => (
              <li key={l.id}>
                <LectureRow lecture={l} />
              </li>
            ))}
          </Reveal>
        )}
      </div>
    </div>
  );
}
