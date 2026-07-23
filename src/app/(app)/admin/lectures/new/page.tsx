import Link from "next/link";
import { Reveal } from "@/lib/motion/Reveal";
import { LectureUploadForm } from "@/components/admin/LectureUploadForm";
import { ChevronRightIcon } from "@/components/ui/icons";
import { requireAdminPage } from "@/app/_data/session";
import { getAdminMonthOptions } from "@/app/_data/admin";

export const dynamic = "force-dynamic";

export default async function NewLecturePage() {
  await requireAdminPage();
  const months = await getAdminMonthOptions();

  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-10 md:py-14">
      <Reveal className="flex flex-col gap-3 border-b border-hairline pb-8">
        <Link
          href="/admin"
          className="inline-flex w-fit items-center gap-1.5 text-[0.82rem] font-medium text-ink-2 hover:text-brand"
        >
          <ChevronRightIcon size={16} />
          لوحة التحكم
        </Link>
        <h1 className="font-display text-4xl font-bold text-ink">رفع محاضرة</h1>
        <p className="max-w-xl text-[0.95rem] leading-relaxed text-ink-2">
          ثلاث خطوات: التفاصيل، الفيديو، ثم الملفات. زرّ النشر يبقى مقفلاً حتى يكتمل رفع كلّ شيء.
        </p>
      </Reveal>

      <LectureUploadForm months={months} />
    </div>
  );
}
