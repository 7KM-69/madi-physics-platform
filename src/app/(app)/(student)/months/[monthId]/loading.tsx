export default function MonthLoading() {
  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-10 md:py-14">
      <div className="flex flex-col gap-4 border-b border-hairline pb-8">
        <div className="skeleton h-4 w-20 rounded" />
        <div className="skeleton h-10 w-48 rounded-md" />
      </div>
      <div className="mt-8 overflow-hidden rounded-xl border border-hairline bg-surface">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 border-b border-hairline px-5 py-4 last:border-b-0">
            <div className="skeleton h-11 w-11 shrink-0 rounded-md" />
            <div className="flex flex-1 flex-col gap-2">
              <div className="skeleton h-4 w-2/3 rounded" />
              <div className="skeleton h-3 w-24 rounded" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
