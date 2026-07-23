import Link from "next/link";
import { AdminHeader } from "@/components/layout/AdminHeader";
import { requireAdminPage } from "@/app/_data/session";
import { getPendingCount } from "@/app/_data/admin";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdminPage();
  const pendingCount = await getPendingCount();
  return (
    <>
      <AdminHeader pendingCount={pendingCount} />
      <main className="flex-1">{children}</main>
      <footer className="border-t border-hairline bg-paper">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-5 py-6 text-[0.8rem] text-ink-3 sm:flex-row">
          <p>© 2026 لوحة المعلّم · منصّة الأستاذ خالد ماضي</p>
          <div className="flex items-center gap-4">
            <Link href="/admin/requests" className="hover:text-ink-2">
              طلبات الوصول
            </Link>
            <Link href="/admin/months" className="hover:text-ink-2">
              الأشهر
            </Link>
            <span className="num tabular text-ink-3">الفيزياء</span>
          </div>
        </div>
      </footer>
    </>
  );
}
