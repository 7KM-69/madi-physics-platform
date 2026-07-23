import { Reveal } from "@/lib/motion/Reveal";
import { MonthCard } from "@/components/student/MonthCard";
import { requireStudentPage } from "@/app/_data/session";
import { getStudentDashboard } from "@/app/_data/student";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireStudentPage();
  const { months, stats } = await getStudentDashboard(user.id);

  const cards = [
    { value: stats.approved, label: "أشهر مفتوحة" },
    { value: stats.pending, label: "طلبات قيد المراجعة" },
    { value: stats.lectures, label: "محاضرة متاحة لك" },
  ];

  const firstName = user.full_name.split(" ").slice(0, 2).join(" ");

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
      <Reveal className="flex flex-col gap-6 border-b border-hairline pb-8">
        <div className="flex flex-col gap-2">
          <span className="text-[0.82rem] font-medium text-ink-3">أهلاً، {firstName}</span>
          <h1 className="font-display text-4xl font-bold text-ink">أشهر المادّة</h1>
          <p className="max-w-xl text-[0.95rem] leading-relaxed text-ink-2">
            اطلب الوصول إلى الشهر الذي تدرسه، وتابع محاضرات الأشهر المفتوحة. تبقى أشهرك السابقة مفتوحة دائماً.
          </p>
        </div>
        <dl className="flex flex-wrap gap-x-10 gap-y-4">
          {cards.map((s) => (
            <div key={s.label} className="flex flex-col">
              <dt className="order-2 text-[0.8rem] text-ink-3">{s.label}</dt>
              <dd className="num order-1 text-2xl font-bold text-ink tabular">{s.value}</dd>
            </div>
          ))}
        </dl>
      </Reveal>

      <Reveal stagger className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {months.map((m) => (
          <MonthCard key={m.id} month={m} />
        ))}
      </Reveal>
    </div>
  );
}
