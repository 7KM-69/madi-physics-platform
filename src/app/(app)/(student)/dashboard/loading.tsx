export default function DashboardLoading() {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-hairline pb-8">
        <div className="skeleton h-4 w-32 rounded" />
        <div className="skeleton h-10 w-56 rounded-md" />
        <div className="skeleton h-4 w-full max-w-md rounded" />
        <div className="mt-2 flex flex-wrap gap-8">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <div className="skeleton h-7 w-10 rounded" />
              <div className="skeleton h-3 w-24 rounded" />
            </div>
          ))}
        </div>
      </div>

      {/* Month grid */}
      <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-4 rounded-lg border border-hairline bg-surface p-5">
            <div className="flex items-start justify-between">
              <div className="flex flex-col gap-2">
                <div className="skeleton h-3 w-14 rounded" />
                <div className="skeleton h-7 w-28 rounded-md" />
              </div>
              <div className="skeleton h-6 w-20 rounded-full" />
            </div>
            <div className="skeleton h-4 w-32 rounded" />
            <div className="mt-2 border-t border-hairline pt-4">
              <div className="skeleton h-9 w-full rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
