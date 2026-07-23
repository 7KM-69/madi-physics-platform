import Link from "next/link";
import { notFound } from "next/navigation";
import { Reveal } from "@/lib/motion/Reveal";
import { LectureManager } from "@/components/admin/LectureManager";
import { StatePill } from "@/components/ui/StatePill";
import { ChevronRightIcon } from "@/components/ui/icons";
import { requireAdminPage } from "@/app/_data/session";
import { getAdminMonthLectures } from "@/app/_data/admin";

export const dynamic = "force-dynamic";

export default async function AdminMonthLecturesPage({
  params,
}: {
  params: Promise<{ monthId: string }>;
}) {
  await requireAdminPage();
  const { monthId } = await params;
  const view = await getAdminMonthLectures(monthId);
  if (!view) notFound();

  const { month, lectures } = view;
  const publishedCount = lectures.filter((l) => l.published).length;

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-10 md:py-14">
      <Reveal className="flex flex-col gap-4 border-b border-hairline pb-8">
        <Link
          href="/admin/months"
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
          <div className="flex items-center gap-2">
            <StatePill tone={month.isOpen ? "brand" : "locked"}>
              {month.isOpen ? "مفتوح للطلب" : "مغلق"}
            </StatePill>
            <StatePill tone="neutral">
              <span className="num tabular">{publishedCount}</span> منشورة
            </StatePill>
          </div>
        </div>
      </Reveal>

      <LectureManager monthName={month.displayName} lectures={lectures} />
    </div>
  );
}
