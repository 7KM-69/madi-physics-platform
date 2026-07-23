/**
 * Shared authenticated shell. The concrete chrome (student header vs. admin
 * header) is chosen by the nested route-group layouts — `(student)/layout.tsx`
 * and `admin/layout.tsx` — so the two areas never bleed into each other.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-[100dvh] flex-1 flex-col">{children}</div>;
}
