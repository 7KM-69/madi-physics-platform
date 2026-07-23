import { Reveal } from "@/lib/motion/Reveal";
import { RequestQueue } from "@/components/admin/RequestQueue";
import { requireAdminPage } from "@/app/_data/session";
import { getAdminRequests } from "@/app/_data/admin";

export const dynamic = "force-dynamic";

export default async function AdminRequestsPage() {
  await requireAdminPage();
  const { pending, history } = await getAdminRequests();

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-10 md:py-14">
      <Reveal className="flex flex-col gap-2 border-b border-hairline pb-8">
        <span className="text-[0.8rem] font-medium text-ink-3">لوحة المعلّم</span>
        <h1 className="font-display text-4xl font-bold text-ink">طلبات الوصول</h1>
        <p className="max-w-xl text-[0.95rem] leading-relaxed text-ink-2">
          كلّ طلب يعني طالباً ينتظر فتح شهر. أكِّد التحويل خارج المنصّة، ثم وافِق أو ارفض بضغطة واحدة.
        </p>
      </Reveal>

      <RequestQueue pending={pending} history={history} />
    </div>
  );
}
