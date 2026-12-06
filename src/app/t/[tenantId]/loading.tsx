import PageLoader from "@/components/PageLoader";

export default function TenantLoading() {
  return (
    <div className="space-y-4">
      <PageLoader label="Loading workspace…" compact />
      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <div className="card h-72 bg-slate-100 animate-shimmer" />
        <div className="card h-72 bg-slate-100 animate-shimmer" />
      </div>
    </div>
  );
}
