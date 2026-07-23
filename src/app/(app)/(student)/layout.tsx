import { StudentHeader } from "@/components/layout/StudentHeader";
import { Footer } from "@/components/layout/Footer";
import { requireStudentPage } from "@/app/_data/session";
import { getUnreadCount } from "@/app/_data/student";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireStudentPage();
  const unread = await getUnreadCount(user.id);
  return (
    <>
      <StudentHeader studentName={user.full_name} unread={unread} />
      <main className="flex-1">{children}</main>
      <Footer />
    </>
  );
}
