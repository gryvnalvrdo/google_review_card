export default function AdminLoading() {
  return (
    <div className="space-y-5">
      <div className="h-7 w-48 animate-pulse rounded-lg bg-surface" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4">
        <div className="h-28 animate-pulse rounded-2xl border border-hairline bg-surface" />
        <div className="h-28 animate-pulse rounded-2xl border border-hairline bg-surface" />
        <div className="col-span-2 h-28 animate-pulse rounded-2xl border border-hairline bg-surface md:col-span-1" />
      </div>
      <div className="space-y-3 rounded-2xl border border-hairline bg-surface p-5">
        <div className="h-5 w-40 animate-pulse rounded bg-elevated/60" />
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-14 animate-pulse rounded-xl border border-hairline bg-elevated/40" />
        ))}
      </div>
    </div>
  );
}
