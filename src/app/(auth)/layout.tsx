import Link from "next/link";
import { Brand } from "@/components/layout/Brand";
import { AtomIcon } from "@/components/ui/icons";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-[100dvh] flex-1 lg:grid-cols-[1fr_1.05fr]">
      {/* form column */}
      <div className="flex flex-col px-5 py-8 sm:px-10">
        <div className="mb-auto">
          <Brand />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          {children}
        </div>
        <p className="mx-auto w-full max-w-sm text-[0.76rem] text-ink-3">
          بالمتابعة أنت توافق على أن هذه منصّة تعليمية خاصّة بطلاب الأستاذ خالد ماضي.
        </p>
      </div>

      {/* brand panel */}
      <aside className="relative hidden overflow-hidden bg-brand lg:block">
        <div className="graph-paper pointer-events-none absolute inset-0 opacity-[0.16]" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-24 -start-24 h-80 w-80 rounded-full bg-white/5 blur-3xl" aria-hidden="true" />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/12 text-white">
            <AtomIcon size={26} />
          </span>
          <div className="max-w-md">
            <p className="font-display text-[2.1rem] font-bold leading-[1.3]">
              «الفيزياء تُفهم بالتدرّج. درسٌ فوق درس، وشهرٌ بعد شهر.»
            </p>
            <p className="mt-5 text-[0.9rem] text-white/70">الأستاذ خالد ماضي — معلّم الفيزياء</p>
          </div>
          <div className="flex items-center gap-6 text-[0.82rem] text-white/70">
            <Link href="/" className="hover:text-white">الصفحة الرئيسية</Link>
            <span className="num tabular">١٢ شهراً · منهاج كامل</span>
          </div>
        </div>
      </aside>
    </div>
  );
}
