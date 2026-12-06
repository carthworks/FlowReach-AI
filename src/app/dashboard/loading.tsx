export default function DashboardLoading() {
  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <div className="h-10 w-64 rounded-xl bg-slate-200 animate-shimmer" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card h-24 bg-slate-100 animate-shimmer" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="card h-64 bg-slate-100 animate-shimmer" />
        <div className="card h-64 bg-slate-100 animate-shimmer" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card h-32 bg-slate-100 animate-shimmer" />
        ))}
      </div>
    </div>
  );
}
