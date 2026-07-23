import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-hairline bg-paper">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-5 py-6 text-[0.8rem] text-ink-3 sm:flex-row">
        <p>© 2026 منصّة الأستاذ خالد ماضي التعليمية</p>
        <div className="flex items-center gap-4">
          <Link href="/dashboard" className="hover:text-ink-2">الأشهر</Link>
          <Link href="/notifications" className="hover:text-ink-2">الإشعارات</Link>
          <span className="num tabular text-ink-3">الفيزياء</span>
        </div>
      </div>
    </footer>
  );
}
