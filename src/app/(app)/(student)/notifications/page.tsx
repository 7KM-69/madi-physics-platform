import { Reveal } from "@/lib/motion/Reveal";
import { NotificationList } from "@/components/student/NotificationList";
import { requireStudentPage } from "@/app/_data/session";
import { getNotifications } from "@/app/_data/student";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const user = await requireStudentPage();
  const items = await getNotifications(user.id);

  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-10 md:py-14">
      <Reveal className="flex flex-col gap-2 border-b border-hairline pb-8">
        <span className="text-[0.8rem] font-medium text-ink-3">حسابك</span>
        <h1 className="font-display text-4xl font-bold text-ink">الإشعارات</h1>
        <p className="max-w-xl text-[0.95rem] leading-relaxed text-ink-2">
          قرارات طلباتك، وكلّ محاضرة جديدة تُنشر في الأشهر التي اشتركت بها.
        </p>
      </Reveal>

      <Reveal className="mt-8">
        <NotificationList items={items} />
      </Reveal>
    </div>
  );
}
