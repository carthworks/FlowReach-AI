import PageLoader from "@/components/PageLoader";

export default function DashboardLoading() {
  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <PageLoader label="Loading clients & insights…" compact />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card h-20 bg-slate-100 animate-shimmer" />
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card h-28 bg-slate-100 animate-shimmer" />
        ))}
      </div>
    </div>
  );
}
