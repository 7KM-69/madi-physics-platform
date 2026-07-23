import { Reveal } from "@/lib/motion/Reveal";
import { MonthsManager } from "@/components/admin/MonthsManager";
import { requireAdminPage } from "@/app/_data/session";
import { getAdminMonths } from "@/app/_data/admin";

export const dynamic = "force-dynamic";

export default async function AdminMonthsPage() {
  await requireAdminPage();
  const months = await getAdminMonths();

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
      <Reveal className="flex flex-col gap-2 border-b border-hairline pb-8">
        <span className="text-[0.8rem] font-medium text-ink-3">لوحة المعلّم</span>
        <h1 className="font-display text-4xl font-bold text-ink">الأشهر</h1>
        <p className="max-w-xl text-[0.95rem] leading-relaxed text-ink-2">
          كلّ أشهر السنة موجودة. افتح الشهر ليطلب الطلاب الوصول إليه، أو أغلقه مؤقتاً. تُرفع المحاضرات لكلّ شهر على حِدة.
        </p>
      </Reveal>

      <MonthsManager months={months} />
    </div>
  );
}
